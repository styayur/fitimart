# beta.2 Baseline Audit — v0.2.0-beta.1 真实交付状态

审计时间：2026-12-24（UTC+8 本地）。所有结论均为本轮独立核验，不采信上一轮施工报告。

## 1. 仓库与提交身份

| 项目 | 值 | 核验方式 |
| --- | --- | --- |
| 远端 main | `a8d459166b765694d00dc7922aad31c6be3e7bfc`（PR #64 squash 合并） | `git ls-remote origin refs/heads/main` |
| 本地 main | `dddbff2800c4e50d6b654c1cb8f75335f85cc15b`，ahead 4 | `git status -sb`、`git log --left-right` |
| 本地/远端树差异 | **无**（`git diff --stat origin/main..main` 为空） | 同上 |
| 分叉原因 | 远端 PR 采用 squash 合并，本地保留了原始提交与合并提交；内容等价、哈希不同 | `git log` 对比 |
| 标签 `v0.2.0-beta.1` | 附注标签对象 `2481154bf35ebe22c72cf48f4c29eed8eb021fb6` → 提交 `dddbff2` | `git cat-file -p`、`git ls-remote --tags` |
| 标签与远端 main 关系 | **beta.1 标签提交不在远端 main 历史上**（`dddbff2` 是本地合并提交） | `git ls-remote`、release.yml 校验步骤 |

结论：本地 main 与远端 main 内容一致，但 beta.1 标签指向的提交从未进入远端 main。这是发行身份的真实缺陷之一（见 §4）。

## 2. GitHub Release 与 Actions

| 项目 | 值 | 核验方式 |
| --- | --- | --- |
| Release `v0.2.0-beta.1 — Circulation` | Prerelease，2026-12-23T17:08:54Z 发布，targetCommitish=main，**assets 为空** | `gh release view` |
| release.yml 对 beta.1 标签的运行 | run 51390461289 **failure**（2026-12-23T17:08:48Z，headSha=dddbff2） | `gh run list --workflow=release.yml` |
| 失败原因（推断，未取日志逐行） | release.yml 要求标签提交是 origin/main 的祖先；beta.1 标签提交不满足 | `.github/workflows/release.yml` "Verify tagged source is on main" |
| Pages 部署 run 51389964060 | success，workflow_dispatch，headSha=`a8d4591`，2026-12-23T17:06:28Z→17:07:34Z | `gh run view` |
| 生产站点 | https://styayur.github.io/fitimart/ HTTP 200（69,578 字节 HTML） | `curl -D -` |
| 生产与发行一致性 | 生产部署自 `a8d4591`，其树与 beta.1 标签提交 `dddbff2` 完全一致 → **生产内容等于 beta.1 内容** | 树对比 + 部署 SHA |

## 3. PR #62 / #63 / #64 实际变更

| PR | 合并时间 | 实际文件与规模 | 结论 |
| --- | --- | --- | --- |
| #62 `feat/alpha4-refinement` | 2026-12-23T16:53Z | 15 文件：CHANGELOG、README×2、marketplace-provider、docs×3、feed-service、parser、money、tab-sync、package.json、serve-static、测试、types/feed | 工具链/解析上限/金额解析/跨标签页同步确有实现 |
| #63 `feat/rss-circulation-enhancements` | 2026-12-23T16:59Z | **仅 2 文件 +45/-1**：feed-manager 健康汇总与批量刷新、storefront.css | RSS "Circulation" 实际交付远小于完整订阅生命周期 |
| #64 `feat/ui-interaction-refinement` | 2026-12-23T17:05Z | **仅 1 文件 +24/-1**：storefront.css（过渡、按压缩放、卡片悬浮、focus-visible） | UI 施工仅动画与局部样式，无结构性整合 |

## 4. 此前发现问题的独立核验结论

1. **主线 package.json 仍显示 0.2.0-alpha.4** — 属实。`package.json` version=`0.2.0-alpha.4`；`package-lock.json` 更旧，为 `0.2.0-alpha.3`。beta.1 发行未更新版本身份。
2. **CHANGELOG 缺少 beta.1 章节** — 属实。最新条目为 `0.2.0-alpha.4 — Refinement`，无 beta.1。
3. **npm run verify 未包含浏览器验收** — 属实。verify=`test && typecheck && lint && build`；浏览器验收仅在 CI 内单独步骤。
4. **RSS Circulation 交付范围小于原计划** — 属实（见 §3 #63：仅汇总统计与批量刷新）。
5. **UI 施工仅动画及局部样式** — 属实（见 §3 #64：纯 CSS）。
6. **多浏览器、真实联网、账本压力测试缺完整证据** — 属实。CI 仅 Chromium；`docs/evidence/live-feeds.json` 为 2026-11-07 旧证据；无 1,000+ 订单账本压测记录。

## 5. 本地门禁基线（本轮实测）

| 命令 | 结果 |
| --- | --- |
| `npm test` | 30/30 通过 |
| `npm run typecheck` | 通过 |
| `npm run lint` | 0 错误，**2 条既有警告**（marketplace-provider.tsx:196、:416 `react-hooks/exhaustive-deps` 缺少 `setState` 依赖） |
| `npm run build` | 本轮未单独重跑（CI 与生产部署已验证同树构建） |

## 6. 现有能力快照（源码定位）

- 存储：`lib/storage.ts`（schema v2、字段级写入、revision 乐观并发、`navigator.locks` 初始化锁、迁移预写+复核）。
- 跨标签页：`lib/tab-sync.ts`（BroadcastChannel 仅通知）、provider 内 stale 横幅 + 重新载入。
- 金额：`lib/money.ts`（BigInt 原子单位、对数均匀随机财富、区域设置解析、精确格式化）。
- Feed：`lib/feed/parser.ts`（RSS/Atom/JSON Feed、200/500 上限、截断标记）、`proxy-service.ts`（direct→cors-dev→cors-tools→custom、超时、大小限制、缓存恢复、429/Retry-After）、`feed-service.ts`（订阅、刷新、退避、去重）。
- 结算：`lib/services/order-service.ts` + provider `purchase()`（单一结算路径、防重入锁）。
- UI：首页/storefront、marketplace 筛选排序、feeds 管理、settings、library、cart/checkout、收藏、概念。

## 7. 保护性约束

- 不删除、不改写 `v0.2.0-beta.1` 标签与既有 Release。
- 不覆盖本地未提交工作（本轮开始时工作树干净）。
- 不 force-push；主干合并走 PR + 仓库自动 squash 路径。