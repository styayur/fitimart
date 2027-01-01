# Localization and machine translation

Fitimart separates interface localization from content translation.

## Interface localization

- Supported interface languages: English (`en`) and Simplified Chinese (`zh`, HTML locale `zh-CN`).
- Resolution order: explicit `?lang=` override, saved preference, browser `navigator.languages`/`navigator.language`, then English fallback.
- The language selector offers browser-language mode, English, and Simplified Chinese.
- The explicit choice is stored under `fitimart-language`; the old `mini-market-language` key is read and then retired.
- Dates, numbers, currency presentation, empty states, errors, and accessibility labels use the active interface locale where implemented.

## Content translation

Content translation is optional and independent of interface translation. The pause deadlines and automatic retry described below were added [after v0.3.0](../CHANGELOG.md).

- Provider interface: `TranslationProvider` in `lib/translation/translation-service.ts`.
- Current provider: **MyMemory**.
- Endpoint: `https://api.mymemory.translated.net/get`
- Authentication: none for the anonymous endpoint.
- CORS: verified in Chromium on 2026-11-07.
- Free anonymous limit: **5,000 characters/day** per MyMemory's published usage limits.
- No email address or secret API key is embedded.
- Translation is user-triggered by default: a per-item control translates one item at a time, and loading a product or feed list never batch-translates.
- Optional automatic translation exists (`showMachineTranslations`, off by default). When enabled, content shown on a page is translated as it is displayed; requests are still deduplicated, cached, and rate-limited, and the original stays readable. A paused request shows the earliest retry time.
- Original content is always retained.
- Successful translations are cached in IndexedDB and remain available during a pause.
- HTTP 429 pauses MyMemory requests across items and reloads. The browser stores only the deadline in local storage, using memory if storage is unavailable. It respects a readable Retry-After delay or date. If the header is missing or hidden, it waits a day for quota limits and one minute for HTTP 503. Other transient failures pause the same request for 30 seconds.
- Manual controls become available when the pause expires. With automatic translation enabled, a displayed item can retry once after the pause. Leaving the page cancels that timer.
- Text is split into at most ten chunks of up to 450 characters. Word boundaries are preferred when the full text still fits.
- Text longer than 4,500 characters is refused with a clear message instead of being silently truncated.
- A failure or unsupported pair shows the original text and a non-blocking error.
- Per-item controls allow switching back to the original.
- The settings panel shows the current service state: active (provider, anonymous limit, cache location) or disabled.

Sources:

- API specification: <https://mymemory.translated.net/doc/spec.php>
- Usage limits: <https://mymemory.translated.net/doc/usagelimits.php>
- Terms and privacy: <https://mymemory.translated.net/terms-and-conditions>

## Privacy

Submitting an item description or title to MyMemory sends that text to a third-party service. Only use the optional translation control on public content. Do not translate confidential text.

## Coverage

MyMemory determines available language pairs and machine-translation quality. Fitimart does not claim literal support for every human language. The current UI exposes English and Simplified Chinese targets; source language metadata comes from the feed and may be missing or inaccurate.

## Live acceptance

On 2026-11-07, the browser acceptance run translated a live feed item in the Fitimart UI through MyMemory and rendered the translated label. This is a point-in-time result and not a quota or uptime guarantee.
