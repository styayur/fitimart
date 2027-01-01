# Storage migration report

## Keys

| Purpose | Key |
| --- | --- |
| Active Fitimart state | IndexedDB `fitimart.market`, store `state` |
| Earlier Fitimart source | localStorage `fitimart-marketplace-v2` |
| Legacy Mini Market source | `mini-market-demo-v1` |
| Language preference | `fitimart-language` |
| Legacy language preference | `mini-market-language` |
| Historical migration backups | `fitimart-migration-backup-*` |
| Raw feed cache | IndexedDB `fitimart-feed-cache` |
| Translation cache | IndexedDB `fitimart-translation-cache` |

## Version 1 → version 2 mapping

| Legacy field | Version 2 field |
| --- | --- |
| `credits: number` | `wallet.balanceAtomic: string` |
| order `total` | order `totalAtomic` |
| order `balanceAfter` | order `balanceAfterAtomic` |
| order item `unitPrice` | order item `unitPriceAtomic` |
| transaction `creditsSpent` | transaction `amountAtomic` |
| top-up `amount` | top-up `amountAtomic` |
| backing `credits` | backing `amountAtomic` |
| `conceptBackingTotals` numbers | atomic string values |
| concept `demoPrice` | concept `priceAtomic` |
| concept `backingCredits` | concept `backingAtomic` |
| no currency settings | default USD, precision 2, display pattern `{amount} {currency}` |
| no initial-wealth mode | fixed mode with the stored or default initial credit |
| no feed data | empty versioned feed registry |

## Preserved data

- Wallet balance
- Orders and line-item snapshots
- Transactions
- Top-ups
- Favorites
- Watched concepts
- Library / acquired collection
- User-created concepts
- Concept backings and totals
- Cart items and quantities
- Custom initial-credit settings
- Language preference through the language-specific migration

Wallets created before random initial wealth keep their exact balance and are normalized to fixed mode. Upgrades never re-draw or overwrite existing wallet data.

## Recovery behavior

1. An active IndexedDB revision wins. Otherwise the browser checks the earlier Fitimart key before Mini Market.
2. A prepared migration is verified in a separate transaction before activation. Original localStorage values stay untouched.
3. Corrupt input prevents activation. Keep the original profile and restore a verified backup. The app does not silently reset an unreadable wallet.
4. A full data reset replaces all worlds and requests deletion of feed and translation caches. Migration sources remain. [World and wallet resets](STORAGE.md) have different scopes.

## Export and import

For recovery, export the full JSON backup in Settings. It includes parked worlds and personal images. A world configuration omits orders and subscriptions. This excerpt omits required fields and cannot be imported on its own.

```json
{
  "format": "fitimart-marketplace-export",
  "schemaVersion": 2,
  "exportedAt": "2026-11-07T00:00:00.000Z",
  "state": {
    "schemaVersion": 2,
    "wallet": { "initialized": true, "balanceAtomic": "1000000000000000000" }
  }
}
```

All monetary values remain strings. Import accepts either the wrapped export object or a state object and checks the schema and ledger before asking to replace active data. Optional whole-dollar limits live under economy. Pre-random v2 profiles open in fixed mode.

## Verified migration

Browser acceptance created a legacy profile containing a balance, an order, a transaction, a top-up, a favorite, a watched concept, a library entry, and a backing. After reload, Fitimart created v2 state in IndexedDB and preserved each record as exact atomic values.

Deterministic unit tests also cover migration of user-created concepts and malformed fields.
