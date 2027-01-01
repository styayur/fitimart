# RSS subscriptions

Fitimart imports public RSS 2.0, Atom, and JSON Feed entries as marketplace items. Imported items preserve their source and do not replace curated products or user-created concepts.

## Supported formats

| Format | Common content type | Imported fields |
| --- | --- | --- |
| RSS 2.0 | `application/rss+xml`, `application/xml`, `text/xml` | Channel title/link/language; item GUID or link, title, description/content, publication date, author, categories |
| Atom | `application/atom+xml` | Feed/entry IDs, titles, alternate links, published/updated dates, author names, summary/content, language |
| JSON Feed 1.x | `application/feed+json`, `application/json` | Feed/home URL/language; item ID, URL, title, content/summary, date, authors, tags |

## Subscribe

1. Open **Feeds**.
2. Enter a public `https://` or `http://` feed URL, or discover feeds from a homepage URL: Fitimart reads `<link rel="alternate">` hints first, then probes common feed paths (bounded to 8 probes, up to 20 on request, at most 3 concurrent requests). Discovered candidates are shown with their detected format before you subscribe; nothing is added without your confirmation.
3. Or import an **OPML 2.0** file: it is parsed locally, shown as a preview (accepted feeds, duplicates, and rejected entries with reasons), and no network request is made until you confirm the import. Limits: 2 MiB per file, 200 feeds; oversized files are rejected.
4. Optionally provide a display name, choose a marketplace category, simulated item price, and refresh interval.
5. Add the feed. Fitimart validates the URL, fetches it, checks the content type/size/time limit, parses it, and imports usable entries.
6. Open the entry from the feed manager or filter **Market → Source → Subscribed feeds**.

Subscriptions can be exported back to OPML at any time.

## Deduplication and retention

A stable item key is derived from the canonical feed URL plus, in order of preference:

1. RSS GUID or Atom/JSON Feed item ID.
2. Canonical original item URL.
3. A deterministic hash of title and date.

The same item keeps the same feed-item ID and product ID across refreshes. Previously imported entries remain locally available when they disappear from a publisher's current feed. Raw feed responses are still cached in IndexedDB.

The parser counts all usable entries within a 6 MiB response. It keeps one entry per identifier and returns up to 200 distinct entries by default, with a hard ceiling of 500. If more fit than the limit, unseen entries take priority, then newer timestamps, then publisher order. Repeated refreshes can import previously omitted entries. A missing date does not prevent import.

Health details show local truncation separately from a publisher's next-page link (JSON Feed `next_url`, Atom or RSS `rel="next"`). Without a link, history coverage is unknown. The app retains previously imported items and never promises to recover content the publisher no longer offers.

Items from different subscriptions that share one normalized original URL (tracking parameters, fragments, and ports stripped) are only *associated* — the UI notes how many other subscribed sources carry the same content, while every item keeps its own publisher record. Association does not merge, delete or reattribute items.

## Refresh policy

- Refresh starts only while an app tab is visible or when the user presses Refresh.
- Due feeds are checked every minute, at most two at a time.
- The minimum configured interval is 15 minutes.
- Successful refresh state includes imported, updated, and unchanged counts.
- Failed refresh state includes the error code, message, attempt time, and next backoff time.
- Repeated failures use a 1 minute, 5 minute, 15 minute, then 60 minute backoff, jittered by ±20% to avoid synchronized retry storms.
- Manual Refresh bypasses backoff. A disabled subscription is **PAUSED**: scheduled refreshes skip it without network access until resumed or force-refreshed.
- Direct requests send cached `ETag`/`Last-Modified` validators as conditional headers. A 304 answer is treated as live confirmation: the status stays **READY** unless the local limit applies, the cache age is recorded, and it does not count as cache recovery or a failure. Conditional headers are only sent on the direct adapter — proxies never receive them. When a conditional request fails CORS or returns 400, 403 or 412, the app tries one unconditional direct request.
- A refresh that succeeds through a proxy fallback, or that hits the local import limit, is marked **DEGRADED** with its delivery path (direct, proxy, or cache) shown in the health details.
- Cached valid content is attempted when live fetch fails and is labeled as cache recovery (**STALE**), never presented as a live fetch.
- An in-flight refresh can be cancelled; cancellation is reported as `CANCELLED`, not as a feed failure.

## URL safety

The following are rejected:

- Non-HTTP(S) schemes.
- URLs containing usernames or passwords.
- `localhost`, `.localhost`, `.local`, `.internal`, and `.home.arpa` hostnames.
- Loopback, private, link-local, carrier-grade NAT, documentation/benchmark ranges, multicast, and unspecified IPv4/IPv6 literals.

Browser-side DNS resolution cannot fully prevent DNS rebinding. Do not subscribe to private endpoints even through a public proxy.

## Content safety

- DTD/entity declarations outside CDATA are rejected, in feeds and in OPML files alike.
- OPML import enforces the 2 MiB size cap and the 200-feed cap, validates every `xmlUrl` with the same URL safety rules as manual subscription, and rejects (without importing) entries that fail validation or contain duplicates beyond the cap.
- Feed markup is parsed, dangerous elements are removed, and only textual content is rendered.
- Imported HTML is never injected through `dangerouslySetInnerHTML`.
- Original item links must resolve to safe public HTTP(S) URLs.
- Original links use `rel="noreferrer"` to suppress the referrer. Your browser may still send cookies for the destination site.
- All imported content remains untrusted external data.

## Failure classes

The UI surfaces URL, blocked destination, network/CORS, 404, 429, 5xx, timeout, oversized response, invalid XML, invalid feed, malformed content, proxy failure, cancellation, and unknown errors. The status also shows whether cache recovery was used, whether a 304 confirmation arrived, the delivery path, local truncation, source pagination, consecutive failures, and the next scheduled attempt.

## Live acceptance feeds

On **2026-11-07**, real-browser acceptance passed with:

- <https://hnrss.org/frontpage> (RSS 2.0)
- <https://github.blog/feed/> (RSS 2.0)
- <https://daringfireball.net/feeds/json> (JSON Feed)
- <https://github.com/atom/atom/releases.atom> (Atom)

The Assurance live suite retains those sources and additionally checks direct CORS imports from SSPAI, Rust Blog and jsonfeed.org. See the [acceptance record](acceptance/v0.2.0/LIVE-FEEDS.md) for observed results.
