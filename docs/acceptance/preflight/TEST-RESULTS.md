# Preflight TEST-RESULTS — 本轮真实执行记录

环境：Windows 10.0.26300，Git Bash，Node（fnm，随 shell 注入），Next.js 16.5.1（Turbopack）。运行时间 2026-12-25。
判定口径：仅记录本机真实执行的命令与其输出；未在本轮重跑的项引用其原始出处并标注"未复跑"。

## 1. 确定性门禁（本轮全部实跑）

| 命令 | 结果 | 证据 |
| --- | --- | --- |
| `npm test` | **83/83 pass，0 fail** | node:test 汇总；79 基线 + 4 本轮新增 |
| `npm run typecheck` | exit 0，无诊断 | `tsc --noEmit` |
| `npm run lint` | exit 0，**0 警告** | `eslint`（此前 2 条 exhaustive-deps 警告已不存在） |
| `npm run check:version` | 版本身份一致 `0.2.0-beta.2` | 随 `npm run verify` |
| `npm run build` | 静态导出成功，全部路由 prerendered（Static/SSG） | 见下 verify 汇总 |
| `npm run verify` | **VERIFY_EXIT=0** | check:version + test + typecheck + lint + build 全链通过 |

`npm run verify` 是本轮唯一权威的确定性验收入口，退出码 0。

## 2. 本轮新增/绑定的确定性测试

| 测试 | 文件 | 覆盖 | 结果 |
| --- | --- | --- | --- |
| JSON Feed >500 条目截断计数正确 | `tests/feed-parse-limits.test.mjs` | R08 缺陷回归（解析器修复） | pass |
| 代理回退 feed → DEGRADED 状态 | `tests/feed-services.test.mjs` | Q04 状态模型（feed-service.ts:261） | pass |
| 随机源越界/非有限值拒绝 | `tests/wallet-storage.test.mjs` | C05 边界 | pass |
| 固定随机源确定性与 draw=0 命中下限 | `tests/wallet-storage.test.mjs` | C05 边界 | pass |

## 3. 静态一致性与代码卫生（本轮实跑）

| 检查 | 方法 | 结果 |
| --- | --- | --- |
| i18n en/zh 键位对齐 | `node` 解析 `lib/i18n.ts` | 232 = 232，无缺失、无重复 |
| 产品代码调试输出 | `grep console.log/debug/warn` app/lib/components | 无 |
| 遗留 TODO/FIXME/XXX | `grep` | 无 |
| 版本元数据一致 | 读取 pkg/lock/version.ts/CHANGELOG | 四处一致 |

## 4. 真实联网诊断（本轮，有限次 curl，见 LIVE-FEEDS-DIAGNOSTICS.md）

| 目标 | 结果 |
| --- | --- |
| `hnrss.org/frontpage` | 200，无 ACAO；经两代理 GET 返回有效 `<rss>` |
| `github.blog/feed/` | 301 → blog.github.com/feed/ 200，无 ACAO |
| `daringfireball.net/feeds/json` | 200，无 ACAO |
| `proxy.cors.dev/<hnrss>` | 200，ACAO 反射 Origin，无 x-cors-error |
| `cors.tools/<hnrss>` | 200，ACAO: * |

## 5. 未在本轮重跑的项（保持原证据绑定，不虚报）

| 命令 | 本轮状态 | 依据 |
| --- | --- | --- |
| `npm run test:browser`（三引擎离线） | 未复跑 | 本机改动仅 1 行解析器计数 + 4 项单测，未触及浏览器端断言路径；三引擎 13/13 历史证据见 beta.2/RTM.md Q02；CI `verify` 覆盖该步骤 |
| `npm run test:a11y` | 未复跑 | 历史 A11Y OK 见 beta.2/RTM.md U07 |
| `npm run test:visual` | 未复跑 | 历史 VISUAL OK 见 beta.2/RTM.md Q05 |
| `python scripts/check_perf.py` | 未复跑 | 改动无渲染/产物层面影响；beta.2 基线见 docs/evidence/beta.2-performance.md |
| `npm run test:live`（真实浏览器） | 未复跑 | 见 LIVE-FEEDS-DIAGNOSTICS.md 的诊断结论（测试设计缺陷，非产品缺陷） |

复跑命令与环境注记见 [HANDOFF 第 11 节](HANDOFF.md)。运行 `test:browser` 需先 `npm run build` 产出 `out/`，并以 `uv run --with playwright==1.63.0 python scripts/check_browser.py` 启动（本机 pip 受 PEP 668 拦截；CI 固定 playwright==1.63.0，本机默认装最新版存在 WebKit 版本偏斜）。
