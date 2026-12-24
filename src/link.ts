import { StrKey } from "@stellar/stellar-sdk";

const SCHEME = "web+stellar:pay?";
const MAX_AMOUNT = 9223372036854775807n;

export interface PayLink {
  destination: string;
  /** Leave out to let the payer choose, for example for a donation. */
  amount?: string;
  /** Leave out for XLM. */
  asset?: { code: string; issuer: string };
  memo?: { type: "text" | "id"; value: string };
  /** A note shown to the payer. It is not part of the payment. */
  message?: string;
  /** Who the link says made it. Only a signature can prove that. */
  originDomain?: string;
}

export interface ParsedLink {
  link: PayLink;
  /** Things a wallet should tell the payer. */
  warnings: string[];
}

/** Builds a SEP-7 link. Throws if a wallet could misread any part of it. */
export function createLink(link: PayLink): string {
  check(link);
  const params: [string, string | undefined][] = [
    ["destination", link.destination],
    ["amount", link.amount],
    ["asset_code", link.asset?.code],
    ["asset_issuer", link.asset?.issuer],
    ["memo", link.memo?.value],
    ["memo_type", link.memo && { text: "MEMO_TEXT", id: "MEMO_ID" }[link.memo.type]],
    ["msg", link.message],
    ["origin_domain", link.originDomain],
  ];
  // SEP-7 wants spaces as %20, which URLSearchParams would write as "+".
  return SCHEME + params.flatMap(([k, v]) => (v === undefined ? [] : [`${k}=${encodeURIComponent(v)}`])).join("&");
}

/** Reads a SEP-7 payment link from someone else. */
export function parseLink(text: string): ParsedLink {
  const uri = text.trim();
  if (!uri.startsWith(SCHEME)) throw new Error("this is not a Stellar payment link");
  const params = new Map<string, string>();
  for (const pair of uri.slice(SCHEME.length).split("&")) {
    const at = pair.indexOf("=");
    if (at < 1) throw new Error("the link is malformed");
    const key = pair.slice(0, at);
    // Two amounts in one link could make two wallets disagree.
    if (params.has(key)) throw new Error(`the link has more than one ${key}`);
    params.set(key, decodeURIComponent(pair.slice(at + 1)));
  }

  const [code, issuer] = [params.get("asset_code"), params.get("asset_issuer")];
  if ((code === undefined) !== (issuer === undefined)) throw new Error("an asset needs both a code and an issuer");
  const memo = params.get("memo");
  const memoType = { MEMO_TEXT: "text", MEMO_ID: "id" }[params.get("memo_type") ?? "MEMO_TEXT"] as "text" | "id" | undefined;
  if (memo !== undefined && !memoType) throw new Error("only text and id memos are supported");

  const link: PayLink = { destination: params.get("destination") ?? "" };
  if (params.has("amount")) link.amount = params.get("amount");
  if (code !== undefined && issuer !== undefined) link.asset = { code, issuer };
  if (memo !== undefined) link.memo = { type: memoType!, value: memo };
  if (params.has("msg")) link.message = params.get("msg");
  if (params.has("origin_domain")) link.originDomain = params.get("origin_domain");
  check(link);

  const warnings: string[] = [];
  if (link.originDomain) {
    warnings.push(`It claims to come from ${link.originDomain}, but this tool doesn't check the signature.`);
  }
  if (params.has("callback")) warnings.push("It asks the wallet to send the signed payment to a website instead of the network.");
  if (!link.amount) warnings.push("It doesn't say how much to pay.");
  const known = ["destination", "amount", "asset_code", "asset_issuer", "memo", "memo_type", "msg", "origin_domain", "signature", "callback", "network_passphrase"];
  const extra = [...params.keys()].filter((k) => !known.includes(k));
  if (extra.length > 0) warnings.push(`It has parts this tool doesn't know: ${extra.join(", ")}`);
  if (params.has("network_passphrase")) warnings.push(`It is for a specific network: ${params.get("network_passphrase")}`);
  return { link, warnings };
}

function check(link: PayLink): void {
  if (!StrKey.isValidEd25519PublicKey(link.destination) && !StrKey.isValidMed25519PublicKey(link.destination)) {
    throw new Error("the destination is not a valid account address");
  }
  if (link.amount !== undefined) {
    const match = /^(\d+)(?:\.(\d{1,7}))?$/.exec(link.amount);
    const units = match && BigInt(match[1]! + (match[2] ?? "").padEnd(7, "0"));
    if (!units || units > MAX_AMOUNT) throw new Error("the amount must be above zero, with up to 7 decimal places");
  }
  if (link.asset) {
    if (!/^[A-Za-z0-9]{1,12}$/.test(link.asset.code)) throw new Error("an asset code is 1 to 12 letters or digits");
    if (!StrKey.isValidEd25519PublicKey(link.asset.issuer)) throw new Error("the asset issuer is not a valid address");
  }
  if (link.memo) {
    const { type, value } = link.memo;
    if (type === "text" && Buffer.byteLength(value) > 28) throw new Error("a text memo can be at most 28 bytes");
    if (type === "id" && (!/^\d{1,20}$/.test(value) || BigInt(value) >= 2n ** 64n)) throw new Error("an id memo must be a 64-bit number");
  }
  if (link.message !== undefined && link.message.length > 300) throw new Error("the message can be at most 300 characters");
}
