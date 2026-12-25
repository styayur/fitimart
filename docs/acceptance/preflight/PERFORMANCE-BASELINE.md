# Preflight PERFORMANCE-BASELINE — 性能基线（复用 + 一处新鲜确认）

性质：为后续 RC/Stable 审计建立可接续基线，不做未证实的性能重构。本轮改动仅 1 行解析器计数 + 4 项单测，无渲染/产物层面影响，故性能主要**继承 beta.2 已实测基线**并补一次新鲜产物确认。

## 1. 产物大小（本轮新鲜实测 vs beta.2 记录）

| 项目 | beta.2 记录 | 本轮 main（`63c7d8d`+preflight） | Δ |
| --- | ---: | ---: | ---: |
| `out/` 总字节 | 8,469,609 B（docs/evidence/beta.2-performance.md） | **8,469,611 B** | +2 B |

测量方法：`npm run build`（Next 16.5.1 Turbopack，静态导出）后，`node` 递归求 `out/` 全部文件字节和（含 Pages 子路径构建产物）。结论：**本轮改动对产物体积无实质影响**，RC 可沿用 beta.2 首载 JS/CSS 分布。

## 2. beta.1 → beta.2 首载分布（继承基线）

| 指标 | beta.1 | beta.2 |
| --- | ---: | ---: |
| First-load JS `/` | 876,375 | 886,102 |
| First-load JS `/marketplace/` | 869,324 | 880,136 |
| First-load JS `/feeds/` | 868,307 | 893,961 |
| First-load CSS（全站） | 77,981 | 82,486 |

来源：`docs/evidence/beta.2-performance.md`（同会话交替冷启 5 样本，`scripts/check_perf.py`）。

## 3. 账本热路径（本轮 `npm test` 实跑，`tests/ledger-perf.test.mjs`）

| 规模 | 操作 | 量级（随本提交历史绑定，见 beta.2/RTM.md C04） |
| --- | --- | --- |
| 10k | normalize | ≈2 ms |
| 10k | 导出+导入 | ≈7 ms |
| 100 | 连续结算 | ≈17 ms |
| 10k | 收据扫描 | ≈2 ms |

100→10k 线性度断言随 `npm test` 通过（83/83 含 ledger-perf 套件）。本轮 `npm test` 全量 `duration_ms≈400–6400`（首跑含模块加载）。

## 4. 环境与方法学（复现口径）

- 硬件/OS：Windows 10.0.26300，本机；Node（fnm 注入）；无真实网络（离线构建/单测）。
- 冷加载/首载 JS：`uv run --with playwright==1.63.0 python scripts/check_perf.py out <label>`（依赖本地 http 静态服务）。
- 建议 RC 基线复跑点：产物大小、三页首载 JS、1k/5k/10k 账本；如需与 beta.2 对比，用隔离 `git worktree` 重建 `v0.2.0-beta.2`（`017c242`）。

## 5. 未在本轮重跑

- 冷加载 timings、FCP：本轮未重跑 Playwright 计时（无产品渲染改动）；沿用 beta.2 表。
- 若后续 Agent 引入 RC 级 UI/逻辑变化，须重新采集首载/FCP，不得沿用本表当作新版本的通过证据。
