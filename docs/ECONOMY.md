# Virtual economy and monetary precision

Fitimart is a simulation. Virtual credit has no cash value, is not convertible, and does not represent a real financial claim.

## Axiology prices

Each world starts with fixed catalog prices. The uniform rule uses a validated integer count of millionths, zero charges nothing, and custom takes an integer 0–1000 percent of base. Seeded random takes 25–200 percent and simulated scarcity 100–300 percent. Simulated heat H is an integer from 0 to 100. Popularity uses 50 + H percent and inverse popularity 150 − H percent. Multiplication precedes integer division and rounds down to an atomic unit. [Source](../lib/value.ts) defines the stable per-ID draws. No inventory, customer or demand measurements enter these rules.

Changing prices or feed prices updates the bag immediately. Review the checkout quote again when its item IDs, prices, quantities or currency change. Pending mutations and stale commits cannot settle an obsolete quote. Orders retain exact unit prices, quantities, amounts, currency and balance snapshots.

## Initial wealth modes

New wallets use one of two modes:

- **Random (default):** an integer USD amount between `1,000,000` and `1,000,000,000,000` inclusive.
- **Fixed:** the user-configured initial credit.

In Settings, save optional inclusive bounds (`randomMinUsd` and `randomMaxUsd`) as whole-dollar strings between 1 and 1,000,000,000,000. Equal endpoints select that amount. Missing fields retain the defaults. Only a confirmed reset applies a new draw to the active wallet. The log-uniform default before whole-dollar rounding follows this distribution.

```text
P(amount <= x) = log(x / 1,000,000) / log(1,000,000,000,000 / 1,000,000)
```

This gives each wealth order of magnitude the same probability. The drawn amount is an integer USD value and is persisted as exact six-decimal atomic units using the existing BigInt string representation. It is generated once when a new wallet is initialized and is never re-drawn by refresh, reopening the page, changing language, or upgrading.

Existing wallets are preserved during migration. A wallet initialized before random mode keeps its exact balance and is treated as fixed so upgrades cannot overwrite user data.

## Atomic representation

- Fixed scale: **6 decimal places**.
- One display unit = `1,000,000` atomic units.
- Every persisted monetary amount is a non-negative integer string.
- Internal arithmetic uses `BigInt`.
- BigInt is never passed to `JSON.stringify`; `.toString()` is applied at every persistence boundary.
- Input is parsed from decimal strings with `parseAmountToAtomic`, which accepts locale-aware thousand separators (comma, period, space, apostrophe) and locale-specific decimal separators. Multi-separator ambiguity and exponent/hex/binary/octal notation are rejected.

Examples:

| Input | Atomic string |
| --- | ---: |
| `0` | `0` |
| `0.01` | `10000` |
| `25` | `25000000` |
| `480.5` | `480500000` |
| `1000000000000` | `1000000000000000000` |

## Covered records

- Wallet balance
- Order line unit prices and totals
- Purchase receipts and post-purchase balances
- Transactions
- Top-ups
- Wallet reset adjustments
- Concept backing records and totals
- Product prices
- RSS subscription item prices

## Display settings

Users can configure:

- Random or fixed initial wealth mode for newly initialized wallets.
- Fixed initial credit used in fixed mode.
- ISO 4217 currency code or a custom virtual unit.
- Display label.
- Display precision from 0 to 6 decimal places.
- A pattern containing `{amount}` and `{currency}`.

Display precision rounds only the presented amount. Accounting remains exact at six decimals. No exchange rate is used.

Changing the currency code, label, precision, or pattern is display-only. It does not convert the wallet balance, historical orders, product prices, or backing totals.

## Initial wealth and reset behavior

- Switching modes or editing initial credit changes the next explicit reset. A new browser profile has its own defaults.
- Editing settings does not overwrite an existing wallet.
- **Reset wallet to initial wealth** is a separate explicit action.
- In random mode, reset draws a new log-uniform amount.
- Reset preserves orders, transactions, favorites, concepts, collections, and backings.
- Reset records both a wallet adjustment with previous and next atomic balances and an `ADJUSTMENT` transaction.

## Serialization and migration

Legacy numeric Mini Market amounts are converted to six-decimal atomic strings on migration. Existing decimal major-unit values are preserved exactly when representable at six decimals. Wallets migrated from a build without initial-wealth mode keep their exact balance and are normalized to fixed mode, so an upgrade never re-draws or overwrites existing user data.

Exports store monetary amounts as integer strings. Other fields keep their JSON types, including numeric quantities and boolean settings. No BigInt parser is required to read the JSON.

## Validated behavior

Automated tests cover random-range bounds, integer atomic units, log-uniform bucket distribution, one-time persistence, migration compatibility for existing balances and custom settings, exact addition/subtraction, multiplication by quantity, display rounding, custom patterns, large balances, insufficient funds, zero-price purchases, mode edits, and explicit wallet reset with recorded balance changes.
