# Solana Mobile Tools

- **Live counts** cover Seeker Genesis, Saga Genesis, Chapter 2 preorder and the Chapter 2
  Diamond, Emerald and Tanzanite collections.
- **Wallet check** lists the tokens a wallet holds, including Seeker Genesis member numbers.
  Click a token to copy its address.
- **Dupe checker** finds wallets holding more than one Saga Genesis or Chapter 2 preorder token.
  You can also enter another collection address. Copy the addresses or download all results as
  CSV or JSON. Seeker Genesis is off by default, see [Seeker Genesis dupes](#seeker-genesis-dupes).

The site uses plain HTML, CSS and JavaScript modules with no build step or dependencies.

## Run locally

Serve the folder with a static server bound to localhost.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open http://127.0.0.1:8080 and paste a Helius API key under **Settings**. Your browser saves
the key in local storage. Reset removes it.

## Helius key

All lookups go to `https://mainnet.helius-rpc.com`, set in [src/rpc.js](src/rpc.js). Only the key
changes. A free Helius key works.

## Deploy

Publish only `index.html`, `styles.css`, `config.js`, `src/` and `media/`. Everything you publish
is public, so a key in `config.js` is visible to everyone. Only put a key there after restricting
it to your domain in the Helius dashboard.

## How it works

| Token | Type | Count | Dupe checker |
|---|---|---|---|
| Seeker Genesis | Token-2022 group | TokenGroup size | `getProgramAccountsV2`, `getAssetBatch` |
| Saga Genesis | Metaplex collection | `getAssetsByGroup` | `getAssetsByGroup` |
| Chapter 2 preorder | Token-2022 mint | Token supply | `getTokenAccounts` |
| Diamond, Emerald, Tanzanite | Metaplex collections | `getAssetsByGroup` | |

The [token definitions](src/tokens.js) list the group, collection and mint addresses. Seeker
Genesis has one mint per device. Saga Genesis is frozen to each wallet. Chapter 2 preorder
tokens are non-transferable.

The Seeker Genesis wallet check follows the rules in Solana Mobile's
[`@solana-mobile/skr-genesis-token`](https://www.npmjs.com/package/@solana-mobile/skr-genesis-token)
package (Apache-2.0). Both the `TokenGroupMember` and `MetadataPointer` extensions of a held
Token-2022 mint must point to the Seeker Genesis group. Empty token accounts left behind after
a transfer are skipped.

## Seeker Genesis dupes

Off by default. Set `SEEKER_DUPES = true` in `config.js` to add Seeker Genesis to the dupe checker.

Helius does not list Seeker Genesis tokens under their group, so the check works in two steps:

1. `getProgramAccountsV2` lists every Token-2022 mint that is 450 bytes and has the Seeker Genesis
   group at byte 410.
2. `getAssetBatch` looks up the owners, 1,000 mints per call.

Step 1 is slow. Helius scans a slice of all Token-2022 accounts per page and each page only finds a
few Seeker mints, so a full run takes hours and uses a lot of Helius credits.

## Replaces

- Saga-Counter
- saga-dub-checker
- solana-mobile-token-checker
