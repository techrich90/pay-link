#!/usr/bin/env node
import { parseArgs } from "node:util";
import { createLink, parseLink } from "./link.js";

const USAGE = `Usage:
  pay-link create <address> [--amount 12.5] [--asset CODE:ISSUER] [--memo text | --memo-id number] [--message text]
  pay-link read <link>`;

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      amount: { type: "string" }, asset: { type: "string" }, memo: { type: "string" },
      "memo-id": { type: "string" }, message: { type: "string" },
    },
  });
  const [command, target] = positionals;
  if (command === "create" && target) {
    if (values.memo !== undefined && values["memo-id"] !== undefined) throw new Error("use --memo or --memo-id, not both");
    const [code = "", issuer = ""] = values.asset?.split(":") ?? [];
    console.log(createLink({
      destination: target,
      amount: values.amount,
      asset: values.asset === undefined ? undefined : { code, issuer },
      memo: values.memo !== undefined ? { type: "text", value: values.memo }
        : values["memo-id"] !== undefined ? { type: "id", value: values["memo-id"] } : undefined,
      message: values.message,
    }));
  } else if (command === "read" && target) {
    const { link, warnings } = parseLink(target);
    console.log(`Pay      ${link.amount ?? "any amount"} ${link.asset?.code ?? "XLM"}`);
    if (link.asset) console.log(`Issuer   ${link.asset.issuer}`);
    console.log(`To       ${link.destination}`);
    // JSON quoting keeps control characters in the link away from the terminal.
    if (link.memo) console.log(`Memo     ${JSON.stringify(link.memo.value)}`);
    if (link.message) console.log(`Message  ${JSON.stringify(link.message)}`);
    for (const warning of warnings) console.log(`Warning  ${JSON.stringify(warning).slice(1, -1)}`);
  } else {
    console.error(USAGE);
    process.exitCode = 2;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
