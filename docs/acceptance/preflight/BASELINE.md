<a id="preflight-baseline--独立施工基线"></a>

# Fitimart 预检基线 · 0.2.0-beta.2

审计时间：2026-12-25（UTC）。下文的 main 指预检开始时的提交。第 4 节列出加入四项回归测试后的结果，详见[测试记录](TEST-RESULTS.md)。

## 1. 仓库与提交身份

| 项目 | 值 | 核验方式 |
| --- | --- | --- |
| 本地 HEAD | `63c7d8dead3f8f73c2b291647a30950156ff3c67` | `git rev-parse HEAD` |
| 远端 origin/main | `63c7d8dead3f8f73c2b291647a30950156ff3c67`（与本地一致） | `git fetch` 后 `git rev-parse origin/main` |
| 本地/远端差异 | ahead 0 / behind 0，工作树干净（本轮改动前） | `git rev-list --left-right --count`、`git status --short` |
| 分支 | `main` | `git rev-parse --abbrev-ref HEAD` |
| 未提交改动 | 无（本轮开始前） | `git status` |
| 开放 PR | 无 | `gh pr list --state open` 返回空 |
| 开放 Issue | 无 | `gh issue list --state open` 返回空 |

结论：本轮起点为一个**内容一致的干净基线**，本地与远端 main 同哈希，无遗留未提交工作，无在途 PR/Issue。上一轮遗留的"本地 main 与远端分叉"问题（见 beta.2/BASELINE.md §1）已在此前收敛，本次 `fetch` 后两侧同哈希。

## 2. 版本与发行身份

| 项目 | 值 | 核验方式 |
| --- | --- | --- |
| `package.json` version | `0.2.0-beta.2` | `node -e require` |
| `package-lock.json` version | `0.2.0-beta.2`（顶层与 packages 一致） | `grep '"version"'` |
| `lib/version.ts` `APP_VERSION` | `0.2.0-beta.2` | 直接读取 |
| CHANGELOG 最新条目 | `0.2.0-beta.2 — Consolidation`，并回溯记录 `beta.1`（含身份缺口披露） | 直接读取 |
| `npm run check:version` 一致性 | 四处一致（见 §4 门禁） | 随 verify 执行 |

发行身份自洽，不存在上一轮记录的 package/lock 漂移问题（该问题已在 beta.2 修复，见 CHANGELOG 与 beta.2/RTM.md C01 行）。

## 3. GitHub Release 与 Actions

| 项目 | 值 | 核验方式 |
| --- | --- | --- |
| Release `v0.2.0-beta.2` | 附注标签、**prerelease=true**、published 2026-12-24T23:57:42Z、author github-actions[bot] | `gh release view v0.2.0-beta.2` |
| Release 资产 | `fitimart-v0.2.0-beta.2-pages.tar.gz` 与 `.sha256` | 同上 |
| `v0.2.0-beta.2` 标签所指提交 | `017c242363dbce3d561cba568057eef51ad45f26` | `git rev-list -n1 v0.2.0-beta.2` |
| Publish 工作流 | run 51690007260 success（tag push 触发，"Publish Fitimart release"） | `gh run list` |
| Pages 部署 run | **51691169002 success**，workflow_dispatch，main，1m21s，2026-12-25T00:05:56Z | `gh run list` |
| CodeQL（main push） | run 51691106344 success | 同上 |
| Post-merge dispatch | run 51691101505 success | 同上 |

Pages run 51691169002 与上一轮报告一致，且为最新一次成功部署。

## 4. 本地门禁基线（本轮实测）

环境：Windows 10.0.26300，Git Bash，Node 由 fnm 提供。

| 命令 | 结果 | 备注 |
| --- | --- | --- |
| `npm test` | **83/83 通过** | 基线 79 + 本轮新增 4 项确定性测试（见 TEST-RESULTS.md） |
| `npm run typecheck` | exit 0，无错误 | `tsc --noEmit` |
| `npm run lint` | exit 0，**无警告** | 上一轮记录的 2 条 exhaustive-deps 警告已消失（beta.2 已修复） |
| `npm run check:version` | 版本身份一致（随 verify） | — |
| `npm run build` | 静态导出（见 verify 结果） | Next.js 16.5.1 Turbopack |
| i18n en/zh 键位对齐 | 232 = 232，无缺失、无重复 | `node` 解析 `lib/i18n.ts` |
| 产品代码调试输出/TODO | 无 `console.log/debug/warn`、无 TODO/FIXME/XXX | `grep` 扫描 app/lib/components |

## 5. beta.2 标签 → 当前 main 的差异

| 维度 | 差异 | 结论 |
| --- | --- | --- |
| 产品源码 | 无 | 标签后无源码变化 |
| 测试 | 无 | 标签后无测试变化 |
| 构建配置 | 无 | — |
| 依赖 | 无 | — |
| 文档 | `docs/acceptance/beta.2/RTM.md` +8/-2 | 仅验收矩阵记录 |
| 验收证据 | 同上（RTM 属证据类） | — |

`git diff --stat v0.2.0-beta.2..HEAD` 仅一个文件。

**关键判定：`v0.2.0-beta.2` 标签之后到当前 main（`63c7d8d`）不存在任何产品行为变化**，仅有一次验收文档（RTM）补记（对应提交 63c7d8d "Record beta.2 tag and prerelease publication evidence (#67)"）。因此本轮预施工的独立基线在运行语义上等价于已发布的 beta.2 发行，可安全作为 RC.1 的接续起点。

## 6. 已有验收文档索引

- `docs/acceptance/beta.2/RTM.md` — 需求追踪矩阵（本轮逐项复核的输入）。
- `docs/acceptance/beta.2/BASELINE.md` — beta.2 施工起点的 beta.1 真实交付审计。
- `docs/evidence/beta.2-performance.md` — Q06 beta.1→beta.2 性能对比。
- `docs/evidence/{live-feeds,offline-browser,pages-subpath}.json`、`live-feeds.png`、`purchase-celebration.png`、`offline-browser.json` — 历史原始证据。

## 7. 保护性约束遵守情况

- 未修改、未删除 `v0.2.0-beta.2` 标签与既有 Release 资产。
- 本轮开始前工作树干净，未覆盖任何未提交工作。
- 未 force-push；主干变更走特性分支 + PR + 仓库自动 squash 路径。
- 本轮不创建 rc.1 / Stable 标签，不改写历史发行。
