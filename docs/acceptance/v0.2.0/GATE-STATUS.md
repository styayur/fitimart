# Gate ledger · Assurance candidate

Pre-tag state. Earlier positive runs are documented in the [independent audit](INDEPENDENT-AUDIT.md). They do not authorize tagging by themselves. [RTM](RTM.md) maps the original G series to this ledger.

| Gate | Scope | Evidence or remaining action | Status |
| --- | --- | --- | --- |
| S01 | Required product behavior | [Matrix](RTM.md) | VERIFIED_EXISTING |
| S02 | Confirmed P0–P2 | [Register](DEFECT-REGISTER.md), D15 and D16 retested on Windows | IMPLEMENTED_VERIFIED |
| S03 | Atomic money and settlement | [Faults](FAULT-INJECTION.md) | IMPLEMENTED_VERIFIED |
| S04 | Migration | [Actual tags](MIGRATION-RESULTS.md) | IMPLEMENTED_VERIFIED |
| S05 | RSS, Atom, JSON and live import | [Real services](LIVE-FEEDS.md) | IMPLEMENTED_VERIFIED |
| S06 | Privacy and hostile input | [Review](SECURITY-REVIEW.md) | IMPLEMENTED_VERIFIED |
| S07 | Browser engines | Public RC export pending | PARTIAL |
| S08 | UI and accessibility | [390px after label fix](evidence/windows-settings-390.png), final visual and keyboard checks pending | PARTIAL |
| S09 | Performance and sustained use | [Local 30 rounds](evidence/windows-soak.json), public RC comparison pending | PARTIAL |
| S10 | Required checks | Verify latest PR and merged head | PARTIAL |
| S11 | Identity and assets | Exact-label negative cases passed, real package pending | PARTIAL |
| S12 | Review and protection | [Independent findings](INDEPENDENT-AUDIT.md), verify PR rules before merge | PARTIAL |
| S13 | Deployment and recovery | Main triggers Pages. Only merge tested previews. Restore by reviewed forward commit to main and redeploy, preserve tags and releases. | VERIFIED_EXISTING |
