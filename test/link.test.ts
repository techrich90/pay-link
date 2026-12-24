import assert from "node:assert/strict";
import { test } from "node:test";
import { type PayLink, createLink, parseLink } from "../src/link.js";

// Public test address from SEP-23.
const G = "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ";
const full: PayLink = {
  destination: G, amount: "12.5", asset: { code: "USDC", issuer: G },
  memo: { type: "text", value: "Order #7 & tip" }, message: "Thanks, Zoë! 50% off",
};

test("a link survives being written and read", () => {
  assert.deepEqual(parseLink(createLink(full)).link, full);
  assert.deepEqual(parseLink(createLink({ destination: G })).link, { destination: G });
});

test("spaces are written the way SEP-7 asks", () => {
  const link = createLink(full);
  assert.match(link, /memo=Order%20%237%20%26%20tip/);
  assert.ok(!link.includes("+", "web+".length));
});

test("a mistake is caught before the link is made", () => {
  const bad: [Partial<PayLink>, RegExp][] = [
    [{ destination: G.replace("Z", "Y") }, /destination/],
    [{ amount: "0" }, /amount/],
    [{ amount: "0.0000000" }, /amount/],
    [{ amount: "1.12345678" }, /amount/],
    [{ amount: "922337203685.4775808" }, /amount/],
    [{ asset: { code: "US-DC", issuer: G } }, /asset code/],
    [{ asset: { code: "USDC", issuer: "nobody" } }, /issuer/],
    [{ memo: { type: "text", value: "é".repeat(15) } }, /28 bytes/],
    [{ memo: { type: "id", value: "18446744073709551616" } }, /64-bit/],
    [{ message: "x".repeat(301) }, /300/],
  ];
  for (const [change, error] of bad) assert.throws(() => createLink({ ...full, ...change }), error);
});

test("a link that two wallets could read differently is refused", () => {
  assert.throws(() => parseLink(`${createLink(full)}&amount=999`), /more than one amount/);
  assert.throws(() => parseLink(`web+stellar:pay?destination=${G}&asset_code=USDC`), /both a code and an issuer/);
  assert.throws(() => parseLink(`web+stellar:pay?destination=${G}&memo=x&memo_type=MEMO_HASH`), /only text and id/);
  assert.throws(() => parseLink("https://example.com"), /not a Stellar payment link/);
});

test("the payer hears about anything unusual", () => {
  const { warnings } = parseLink(`web+stellar:pay?destination=${G}&origin_domain=shop.example&callback=url%3Ahttps%3A%2F%2Fx.example&odd=1`);
  assert.equal(warnings.length, 4);
  assert.match(warnings.join("\n"), /shop\.example, but[^]*website instead[^]*how much[^]*odd/);
  assert.deepEqual(parseLink(createLink(full)).warnings, []);
});
