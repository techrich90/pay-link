# pay-link

**Make a Stellar payment link that opens in a wallet. Or check one before you trust it.**

```text
$ node dist/src/cli.js create GA7Q...VSGZ --amount 12.5 --memo "Order 7"
web+stellar:pay?destination=GA7Q...VSGZ&amount=12.5&memo=Order%207&memo_type=MEMO_TEXT
```

It follows [SEP-7](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0007.md), the standard for Stellar payment links.

## Run it

Needs Node.js 22.13 or later.

```sh
npm install && npm run build
node dist/src/cli.js create <address> --amount 5 --message "Thanks!"
node dist/src/cli.js read "web+stellar:pay?..."
```

Put quotes around links, because `&` means something to your shell.

## What it checks

**When it makes a link:** the address checksum, the number of decimal places, the asset code and issuer, and that the memo fits in 28 bytes. An emoji can take four of those.

**When it reads a link,** it also:

- refuses links that repeat a field, since two wallets could pick different values
- warns if the link names a website but nothing proves it came from there
- warns if the signed payment would go to a website instead of the network
- warns about anything it doesn't recognize

## Limits

- It handles `pay` links. SEP-7 also has `tx` links, which carry a whole transaction.
- It doesn't create or check link signatures.
- Hash and return memos aren't supported.

## Tests

```sh
npm test
```
