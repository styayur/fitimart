# Independent baseline · 2026-12-26 UTC

Fresh remote main and clean checkout agreed on [eb337a0632c23fe25087b1ef5ca36a9b7c735e60](https://github.com/styayur/fitimart/commit/eb337a0632c23fe25087b1ef5ca36a9b7c735e60). At intake there were no open issues or PRs. Remote history was retained. The [rename and RSS roadmap](https://github.com/styayur/fitimart/issues/25) was already closed.

| Scope | Independent observation |
| --- | --- |
| beta.1 | Prerelease dddbff2 outside main ancestry, no attached Pages assets. Its actual tagged modules participate in migration tests. |
| beta.2 | [#65](https://github.com/styayur/fitimart/pull/65) 9dc5059 delivered product and automation changes. [#66](https://github.com/styayur/fitimart/pull/66) 017c242 and [#67](https://github.com/styayur/fitimart/pull/67) 63c7d8d recorded acceptance changes. Annotated object fbf37b25bceedc09f84593de82c7c784116c5ed5 resolves to 017c242363dbce3d561cba568057eef51ad45f26. |
| Public archive | [v0.2.0-beta.2](https://github.com/styayur/fitimart/releases/tag/v0.2.0-beta.2) prerelease. [Downloaded and unpacked](evidence/beta-archive.json), SHA-256 cd0c98ebad8a49541868e5f425aa63b9b57b7b3aef3b684c25bd191f9a630344. The 463 tar entries include directories. There are 374 regular files and 31 distinct checked asset references. |
| Source delta | [#68](https://github.com/styayur/fitimart/pull/68) changes JSON parsing beyond 500 entries and adds regression coverage. No corresponding dependency, static resource or build configuration change. The displayed beta.2 identity therefore covers two different runtime revisions. |
| Production | CI [51799372944](https://github.com/styayur/fitimart/actions/runs/51799372944), CodeQL [51800119627](https://github.com/styayur/fitimart/actions/runs/51800119627) and Pages [51800173981](https://github.com/styayur/fitimart/actions/runs/51800173981) succeeded on eb337a0. Chromium loaded the beta.2 version, compact market and subscriptions in /fitimart/. Actual purchase of an imported 少数派 item survived refresh. Earlier network probe failed body capture and saw translation HTTP 429. This does not certify Q04. |
| Protection | Main rules inspected via GitHub, including rulesets 24222245 and 26763116, squash, resolution of threads and required verify, zero required approvals. No force push, historical replacement or ruleset edits. |

The [preflight handoff](../preflight/HANDOFF.md) and [prior matrix](../beta.2/RTM.md) are historical inputs. The active workflow list and default branch contain no portfolio-gate.yml. No portfolio status is claimed. Treat storage, external data and release workflow changes as high risk, verify exact PR heads and check deployment runs independently. The retired CodeForge integration stays absent.
