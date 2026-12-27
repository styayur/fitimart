# Fitimart

[v0.3.0 — Axiology](CHANGELOG.md) · [Architecture](docs/ARCHITECTURE.md)

Browse illustrated editions and public feeds, simulate checkout and organize purchases locally. Switch between storefront, gallery and compact views. Open **Worlds** from the menu for independent wallets and pricing. **Lab** runs optional choice sessions with the [Research Kit](research/README.md).

[简体中文](README.zh-CN.md) · [Live demo](https://styayur.github.io/fitimart/) · [Roadmap](https://github.com/styayur/fitimart/issues/25) · [Documentation](docs/ARCHITECTURE.md)

**Fitimart is simulation-only.** It does not process real money, sell real provider access, create cryptocurrency, or grant ownership rights. Public feeds, CORS proxies, and machine translation are third-party best-effort services with their own availability, limits, and privacy policies.

![Axiology storefront](docs/acceptance/v0.3.0/desktop.png)

## Try it

1. Browse **Market**, or open **Feeds** and subscribe to a public RSS, Atom, or JSON Feed.
2. Review imported entries, provenance, source language, and optional machine translation.
3. Choose **Buy now** on an unowned item outside the bag, or add several items to the bag and complete simulated checkout.
4. Inspect the exact receipt, collection, wallet activities, language preference, and economy settings.

A fresh wallet starts with a **random simulated balance between 1,000,000 and 1,000,000,000,000 USD**, drawn once with a log-uniform distribution so every wealth order of magnitude is equally likely. The amount is persisted as an exact integer in six-decimal atomic units and is never re-drawn by refresh, language change, or upgrade. Settings supports a fixed credit or a custom whole-dollar range. Save the range before resetting. Changing the settings alone preserves the current balance. Resetting the current wallet is an explicit, recorded action that stores the previous and new balance.

## Simulation boundary

- Every balance, order, receipt, top-up, and backing is local simulation data.
- No real payment gateway, account, financial instrument, provider entitlement, or conversion rate is involved.
- Changing the display currency never converts the balance or invents an exchange rate.
- Feed content remains attributed to its publisher. A simulated pass does not unlock paid content or real services.
- Public proxy providers and MyMemory may see requested URLs or submitted text under their own policies.

## Development

Use Node.js 24, matching CI:

```sh
git clone https://github.com/styayur/fitimart.git
cd fitimart
npm ci
npm run dev
```

Run the complete local verification:

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

Or run all four in sequence:

```sh
npm run verify
```

Browser acceptance (requires Playwright):

```sh
python -m pip install -r scripts/requirements-browser.txt
python -m playwright install chromium
npm run test:browser
```

Live-service acceptance is intentionally separate and is not used as a deterministic fixture test:

```sh
npm run test:live
```

It tests several public feeds, both configured proxy endpoints, RSS/Atom/JSON Feed import, marketplace creation, and one real MyMemory translation. Results vary with third-party availability and quotas.

### Static export and GitHub Pages

The build is a static export in `out/`. Preview it locally with:

```sh
npm run build
npm start
```

For GitHub Pages subpath preview:

```powershell
$env:NEXT_PUBLIC_BASE_PATH = "/fitimart"
npm run build
npm start
```

The Pages workflow deploys on a push to `main`. Production URL: <https://styayur.github.io/fitimart/>.

See the [change history](CHANGELOG.md) for released versions.

## Architecture

Read [the architecture notes](docs/ARCHITECTURE.md), [RSS guide](docs/RSS.md), [proxy/provider notes](docs/PROXY-PROVIDERS.md), [translation notes](docs/TRANSLATION.md), [currency specification](docs/ECONOMY.md), and [migration report](docs/MIGRATION.md).

## Data, privacy, and migration

- Active state uses IndexedDB `fitimart.market`. Earlier `fitimart-marketplace-v2` data remains a migration source.
- Legacy `mini-market-demo-v1` data is read and migrated without resetting balances, orders, favorites, watched concepts, collections, created concepts, or backings.
- Raw feed responses are cached in IndexedDB; the source build keeps subscriptions and market data in a separate [IndexedDB database](docs/STORAGE.md).
- Feed URL validation blocks credentials, non-HTTP(S) schemes, localhost, private, and internal address literals.
- Feed HTML is reduced to sanitized plain text before rendering. The app never injects imported HTML.
- Export/import is available in **Settings**. JSON never contains raw BigInt values.
- Clearing browser storage removes the local experience. There is no account, cross-device sync, or backend authority.

## Known limitations

- Public proxies and MyMemory have no uptime, latency, quota, or language-coverage guarantee.
- Browser-side DNS rebinding cannot be fully solved by URL validation alone; do not subscribe to private endpoints.
- Feed refresh only runs on demand or while an app tab is visible.
- Refresh imports up to 200 distinct entries by default and keeps earlier items. Health details separate local limits from publisher pagination.
- Interface localization currently ships English and Simplified Chinese; optional content translation depends on MyMemory coverage.
- Cross-tab state synchronization uses BroadcastChannel where available; there is no backend settlement authority or real entitlement delivery.
- Live acceptance results are point-in-time observations, not service commitments.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Report exploitable issues privately. Do not put API keys, private feed URLs, or personal data into public proxy requests.

## License

[Mozilla Public License 2.0](LICENSE). Third-party names and feed content remain subject to their owners' rights and terms.

[Additional AGPL option for selected application files](APPLICATION-LICENSE.md)
