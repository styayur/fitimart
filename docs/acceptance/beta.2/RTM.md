# beta.2 Requirements Traceability Matrix

状态口径：VERIFIED_EXISTING（原有实现已独立验证）/ IMPLEMENTED_VERIFIED（本轮实现并验收）/ PARTIAL / FAILED / BLOCKED / NOT_APPLICABLE。
证据必须绑定产生它的提交与命令输出；"存在按钮/文档声称/编译通过/CI 绿/HTTP 200/截图/上一轮报告"均不构成完成。

## 本轮证据基线（提交 d3edfc4，2026-12-24，工作树干净）

以下命令输出均在本机于 d3edfc4 树实测，各表格行按此绑定：

- `npm run check:version` → `Version identity consistent: 0.2.0-beta.2`
- `npm test` → 75/75 通过（10 个 .test.mjs 套件；下一提交引入 tests/ledger-perf.test.mjs 后为 79/79，对应 C04 行）
- `npm run typecheck`、`npm run lint`（exit 0，无警告）、`npm run build`（静态导出成功）
- `npm run test:browser`（FITIMART_BROWSER=chromium|firefox|webkit 各一轮）→ `work/dependency-browser/report-{chromium,firefox,webkit}.json` 均 `ok=true`、13/13 检查、`remote=[]`、`pageerrors=[]`；视口循环 320/390/768/1280；含 OPML 回环、批量管理、429/500/代理不可用/恢复、迁移中断、跨标签拒绝结算、离线横幅、Storefront/Compact 双模式场景（初测于 d3edfc4 为 12/12，双模式检查段随 U02 收口提交补入后三引擎重跑均 13/13）
- 对 d3edfc4 构建产物运行 `scripts/check_a11y.py` → `A11Y OK: all keyboard/accessibility checks passed`（exit 0；320px reflow `scrollWidth=320/320`，仅在 d3edfc4 的 CSS 修复后可达成）

## PR #65 CI 反馈补记（head da811d0，2026-12-24，修复随本提交）

- CI run 51602296697 `verify` 在 "Offline browser acceptance (WebKit)" 失败：scripts/check_browser.py:297 `AssertionError: overflow 320 settings/`；Chromium/Firefox 同断言通过。
- 根因：`.form-field`（grid label）内初始财富 `<select>` 的最长选项文本（约 43 字符）在 WebKit 中把固有宽度计入祖先滚动溢出；对控件本身设 `min-width: 0` 或 `overflow: hidden` 均无效，仅切断 label 溢出传播可解。CI 固定 playwright==1.63.0（Linux WebKit）复现，本机最新 WebKit 构建不复现，故初测漏检。
- 修复：app/globals.css `.form-field` 增加 `contain: layout`（不裁剪绘制，实测保留焦点环与原生弹层，弹层打开后文档 scrollWidth 不变）。
- 复验（本机，head 同 da811d0 + 本修复，out/ 重建）：pin 1.63.0 WebKit 溢出探针修复前 369>320 → 修复后 320=320；`FITIMART_BROWSER=webkit uv run --with playwright==1.63.0 python -I scripts/check_browser.py` PASS 13/13（report-webkit.json ok=true）；chromium 全量 `check_browser.py` PASS；`scripts/check_visual.py` VISUAL OK 33 截图 42 检查 0 失败。

## 合并与 Pages 上线复验（squash 提交 9dc5059，2026-12-24）

- PR #65 全部检查绿后由维护者授权 squash 合并（auto-merge 机器人因本 PR 触及 `.github/workflows/` 依 trust_root 策略拒绝代持启用，属预期行为，非门禁失败）。
- 合并触发 "Deploy Fitimart to GitHub Pages" run 51617810930 success；Post-merge dispatch 仅为缺省兜底（本次 push 事件已直接触发部署，其 skipped 无缺口）。
- 主干 push CI run 51617810931：首次尝试在 check_browser.py:98 旧档案迁移等待处 WebKit `wait_for_function` 30s 超时（与已修复的 320px 溢出处不同）；重跑第二次尝试全绿（success）。记录为 CI 偶发抖动，未放宽任何断言或超时。
- 线上实测（Chromium，styayur.github.io/fitimart，部署完成后）：/settings/ 水合后渲染 "Version 0.2.0-beta.2"；/marketplace/ Storefront→Compact 切换互换栅格且 URL 持久化 view=compact；/feeds/ 发现卡片可见；pageerrors 为空。C01 的 Pages 环节就此闭合；Tag/Release 仍待发行授权。

## 发行环节执行记录（tag v0.2.0-beta.2 → 提交 017c242，2026-12-25，经维护者本人授权）

- 预检：远端无同名标签（不可变标签规则无碰撞）；历史 v0.2.0-* 均为附注标签，本次同样以 `git tag -a` 打在 origin/main 顶端 017c242（满足 release.yml 的 main 祖先校验；实测 `git merge-base --is-ancestor` 对 017c242 通过，而 beta.1 标签所指 dddbff2 因 squash 合并历史现已不在 origin/main 祖先链上）；本机 `npm run check:version` 一致、工作树干净。
- 推送标签触发 "Publish Fitimart release" run 51690007260：build（npm test/typecheck/lint/子路径构建/打包校验和）与 publish（标签 SHA 一致性、`sha256sum --check --strict`、`gh release create --prerelease --generate-notes --verify-tag`）两 job 全绿。
- 公开产物本机复验：下载 `fitimart-v0.2.0-beta.2-pages.tar.gz`（1,556,335 B）与 `.sha256`，校验 OK；归档含 463 个条目（含目录，[后续核对](../v0.2.0/evidence/beta-archive.json)确认常规文件为 374 个）；`settings/index.html` 内嵌 "0.2.0-beta.2" 且资源引用带 `/fitimart/_next/` 子路径前缀（Pages 子路径构建）；Release 为预发行、目标 main、自动生成说明覆盖 #63–#66。

| ID | 需求 | 基线状态 | 实现位置 | 测试位置 | 验收证据 | 最终状态 |
|---|---|---|---|---|---|---|
| C01 | 发行身份统一（package/lock/CHANGELOG/UI/构建/Tag/Release/Pages） | FAILED（package=alpha.4，lock=alpha.3，CHANGELOG 缺 beta.1，beta.1 标签不在远端 main） | 6d4c68e | scripts/check-version.mjs | d3edfc4：check:version 输出一致（见证据基线）；CHANGELOG 含 0.2.0-beta.2 节。Pages 已上线 0.2.0-beta.2（见"合并与 Pages 上线复验"）；Tag v0.2.0-beta.2 与预发行 Release 已发布并复验（见"发行环节执行记录"） | IMPLEMENTED_VERIFIED |
| C02 | 统一验收工具链（dev/build/preview/verify/verify:full/test:browser/test:live） | PARTIAL（缺 verify:full；verify 无浏览器；2 条 lint 警告） | package.json scripts（6d4c68e 补 verify:full 并清除警告） | npm run verify:full | d3edfc4：verify 全链（check:version/test/typecheck/lint/build）与三引擎 test:browser 均实测绿；lint exit 0 无警告 | IMPLEMENTED_VERIFIED |
| C03 | 存储与跨标签页一致性 | PARTIAL（通知+stale 重载+初始化锁已有；并发购买/降级/配额场景证据不全） | lib/storage.ts、lib/tab-sync.ts、provider（9c67047 补场景验收） | tests/wallet-storage.test.mjs、check_browser.py | d3edfc4：npm test 75/75 + 三引擎 report 含跨标签拒绝结算、配额、迁移中断（prepared 状态存活）、离线横幅检查段全绿 | IMPLEMENTED_VERIFIED |
| C04 | 账本性能（100/1k/5k/10k） | FAILED（无压测证据） | 既有实现（lib/commerce.ts 结算、lib/storage.ts 归一化/导入导出、lib/library/collection.ts 收据扫描）；本轮补压测 | tests/ledger-perf.test.mjs | 本机实测（随本提交引入）：10k 下 normalize ≈2ms、导出+导入 ≈7ms、100 笔连续结算 ≈17ms、收据扫描 ≈2ms；100→10k 线性度断言通过，npm test 79/79 | IMPLEMENTED_VERIFIED |
| C05 | 随机初始财富 | VERIFIED_EXISTING（范围/对数均匀/整数美元/六位小数/一次性持久化/重置记录/固定模式/可注入随机源均有实现与测试） | lib/money.ts、lib/storage.ts | tests/wallet-storage.test.mjs | d3edfc4：npm test 75/75（含钱包存储套件随机财富断言）；独立复核仍未完成 | 待复核 |
| C06 | 金额与货币语义 | PARTIAL（解析/精确格式化已有；紧凑显示缺失） | lib/money.ts、lib/format.ts（84d9181 补紧凑显示） | tests/money-commerce.test.mjs | d3edfc4：formatCompactMoney 测试通过 + 三引擎 report 钱包紧凑显示/33 位精确展开断言 | IMPLEMENTED_VERIFIED |
| R01 | Feed 自动发现 | FAILED（仅手动 URL） | 60a04e8/0c8e345：lib/feed/discovery.ts + feed-manager 发现卡片 | tests/feed-discovery-opml.test.mjs | d3edfc4：npm test（发现解析/抓取断言）+ 三引擎 report /feeds 页发现卡片渲染并可操作 | IMPLEMENTED_VERIFIED |
| R02 | OPML 导入导出 | FAILED | 60a04e8：lib/feed/opml.ts + provider | tests/feed-discovery-opml.test.mjs、check_browser.py | d3edfc4：三引擎 report 含 OPML 导出→导入回环检查（导出件 fitimart-subscriptions-export.opml 落盘）+ 单测通过 | IMPLEMENTED_VERIFIED |
| R03 | 订阅管理 | PARTIAL（单源：重命名/暂停/删除/间隔已有；批量选择/批量暂停/重复检测反馈缺） | 0c8e345：feed-manager 批量栏 + 重复检测提示 | check_browser.py（批量段） | d3edfc4：三引擎 report 批量暂停/恢复/刷新/删除检查段全绿（含选择清空时序断言） | IMPLEMENTED_VERIFIED |
| R04 | 完整健康状态模型 | PARTIAL（IDLE/REFRESHING/READY/STALE/ERROR/BACKOFF 已有；缺 PAUSED/DEGRADED/FAILED 区分、缓存时间、请求路径） | types/feed.ts:6（含 PAUSED/DEGRADED）、feed-service.ts | tests/feed-services.test.mjs、check_browser.py | d3edfc4：三引擎 report 故障注入段观察到 BACKOFF/DEGRADED/READY 徽标与恢复；单测通过 | IMPLEMENTED_VERIFIED |
| R05 | HTTP 与代理可靠性 | PARTIAL（超时/取消/大小限制/退避/429/缓存恢复已有；ETag/Last-Modified/304/抖动/并发控制缺） | 60a04e8：lib/feed/proxy-service.ts（ETag/If-None-Match/Last-Modified）、feed-service.ts:57 抖动退避（可注入随机源）、marketplace-provider.tsx:436 并发上限 | tests/feed-discovery-opml.test.mjs:29（304 验证器回环）、tests/feed-services.test.mjs | d3edfc4：npm test 相关断言通过 + 三引擎 report 429/500/代理不可用/恢复浏览器级证据 | IMPLEMENTED_VERIFIED |
| R06 | 解析兼容性 | PARTIAL（三格式/CDATA/实体/相对链接/缺失 GUID/日期格式已有；变体测试不全） | lib/feed/parser.ts（4d0da43 补测试为主） | tests/feed-parser-compat.test.mjs、fixtures | d3edfc4：npm test 确定性解析变体套件通过 | IMPLEMENTED_VERIFIED |
| R07 | 去重与内容身份 | PARTIAL（同源 stableKey 去重已有；跨来源关联/聚合缺） | a8060d5：lib/feed/url.ts、feed-service.ts 跨源关联（不合并来源） | tests/feed-dedupe.test.mjs | d3edfc4：npm test 跨源关联断言通过 | IMPLEMENTED_VERIFIED |
| R08 | 导入上限与截断提示 | VERIFIED_EXISTING（默认 200/上限 500/截断标记与提示已有） | lib/feed/parser.ts、feed-service.ts、provider | tests/feed-parse-limits.test.mjs、check_browser.py | 待复核（独立复审未开始） | 待复核 |
| R09 | 归档与检索 | PARTIAL（library 已有；搜索/来源/分类/时间/已购/收藏筛选缺） | 119fc7f：app/library + lib/library.ts | tests/library-collection.test.mjs、check_browser.py | d3edfc4：npm test 搜索/多维筛选/排序/时间窗断言通过 + 三引擎 report /library 路由加载 | IMPLEMENTED_VERIFIED |
| R10 | 按需翻译 | PARTIAL（用户触发翻译+缓存+原文回退已有；自动翻译开关/并发限制/状态展示待核） | 78ec91b：lib/translation/translation-service.ts（合并窗口/并发上限/状态） | tests/translation-service.test.mjs | d3edfc4：npm test 并发限制与合并、缓存回退断言通过 | IMPLEMENTED_VERIFIED |
| R11 | 安全与隐私 | VERIFIED_EXISTING（URL 校验/私有地址拒绝/DTD 拒绝/HTML 消毒/代理隐私说明已有） | lib/feed/url.ts、sanitize.ts、parser.ts（8d72f22 复核并更新文档） | tests/feed-services.test.mjs、tests/feed-parse-limits.test.mjs | 待复核（独立复审未开始） | 待复核 |
| U01 | 统一视觉语言 | PARTIAL（已有基础样式；边框/嵌套/密度待整合） | f8dced9（统一圆角/克制 hover）+ 后续各提交沿用 | scripts/check_visual.py 系统截图 | 本机实测（随 Q05 收口提交）：11 页 × 3 视口 33 张全页截图 + 42 项地标/溢出/破图/字体检查全绿，人工抽审 home-390、marketplace-compact-1440、feeds-390 版式一致（全页截图中固定头/提示条为截图伪影非布局缺陷） | IMPLEMENTED_VERIFIED |
| U02 | Storefront 与 Compact 双模式 | FAILED | 216943e：marketplace-browser.tsx（?view=compact + market-view-button 切换） | check_browser.py（双模式段，随本提交补入） | 三引擎重跑 report 13/13 含：切换互换 grid-products/grid-products-compact、aria-pressed、URL 持久化（reload 与 ?view=compact 深链）、回切清除参数、320px 无横向溢出 | IMPLEMENTED_VERIFIED |
| U03 | 快速购买 | PARTIAL（加袋/结算/防重入已有；一键购买/批量结算/收据下载入口待核） | 2431058 结算加固；provider purchase()；checkout 收据下载 | check_browser.py | d3edfc4：三引擎 report 重复点击防护、支付失败重试、收据落盘（fitimart-receipt.txt）检查段 | IMPLEMENTED_VERIFIED |
| U04 | 钱包体验（紧凑金额/展开精确/复制/统计） | PARTIAL（完整金额已有；紧凑显示/复制/统计缺） | 84d9181/5267d78：钱包卡紧凑显示+展开+复制；dashboard-stats | check_browser.py | d3edfc4：三引擎 report 钱包断言（与紧凑显示对齐的 5267d78 版本） | IMPLEMENTED_VERIFIED |
| U05 | 个人收藏库 | PARTIAL（已购列表已有；检索/筛选/阅读状态/收据关联缺） | 119fc7f：lib/library.ts + app/library | tests/library-collection.test.mjs:68（归属/收藏/阅读状态/最早收据） | d3edfc4：npm test 通过（含阅读状态 sidecar 回环） | IMPLEMENTED_VERIFIED |
| U06 | 交互反馈（动画可关/不阻塞/不堆积/reduced-motion） | PARTIAL（金币动画+reduced-motion 已有；开关/堆积控制待核） | 78d8fdc：动效偏好开关 + sidecar；provider toast 单槽 3.6s 生命周期 | tests/motion-prefs.test.mjs:10 | d3edfc4：npm test 默认值/回环/降级断言通过 | IMPLEMENTED_VERIFIED |
| U07 | 键盘及无障碍 | PARTIAL（focus-visible/aria-label 已有；完整导航/对比度/触控目标证据缺） | 205391d：scripts/check_a11y.py + WCAG AA 修复 | scripts/check_a11y.py | d3edfc4 构建树实测：A11Y OK exit 0（A–H 段：Tab 导航/焦点可见/对比度/触控/4 视口 reflow/唯一 H1/pageerrors 空） | IMPLEMENTED_VERIFIED |
| U08 | 统一状态体验 | PARTIAL（空态/加载/错误/toast 已有；离线/翻译失败/冲突场景待核） | b49fe02/9c67047：离线横幅 + feed 操作守卫 | check_browser.py | d3edfc4：三引擎 report 离线横幅显示/恢复、多标签冲突拒绝、故障 toast 检查段 | IMPLEMENTED_VERIFIED |
| Q01 | 确定性测试 | PARTIAL（30 项已有；新增行为需补真实断言） | tests/*.test.mjs（10 套件） | npm test | d3edfc4：npm test 75/75 通过，全部本地确定性（fixture/路由拦截，无真实网络） | IMPLEMENTED_VERIFIED |
| Q02 | 多浏览器验收 | FAILED（仅 Chromium；视口不全；全流程脚本未覆盖 OPML/批量/多标签异常恢复全场景） | d3edfc4：check_browser.py 三引擎 + 4 视口全流程；.github/workflows/ci.yml 三引擎步骤 | npm run test:browser | report-chromium/firefox/webkit.json 各 13/13 ok=true、remote=[]、pageerrors=[]（三引擎实测，含双模式段） | IMPLEMENTED_VERIFIED |
| Q03 | 故障注入 | PARTIAL（配额/重复提交已有；429/500/代理不可用/迁移中断/多标签竞争待补浏览器级证据） | d3edfc4：check_browser.py 故障注入与迁移中断上下文段 | npm run test:browser | d3edfc4：三引擎 report 含 429/500/代理不可用→恢复徽标、迁移中断 prepared 存活、跨标签拒绝结算检查段 | IMPLEMENTED_VERIFIED |
| Q04 | 真实联网验收 | FAILED（证据停留在 2026-11-07；本轮未重跑） | tests/live-feeds.spec.py | npm run test:live / live-feeds 工作流 | 本轮（c83df4b 树）两次实跑均在首卡 FAIL：hnrss.org 当日响应缺少 Access-Control-Allow-Origin（curl 表头实测无 CORS 回显，且 TLS 间歇失败），两公共代理可达（200），应用按设计标记 Degraded；外部依赖窗口性故障，不构成实现缺陷，也未放宽断言。待上游恢复后重跑 | BLOCKED |
| Q05 | 视觉验收 | FAILED（无系统截图与检查记录） | 随本提交：scripts/check_visual.py + package.json test:visual + ci.yml 步骤 | npm run test:visual | 本机实测：VISUAL OK，33 截图（11 页 × 1440/768/390）、42 地标检查、0 失败；report 与截图落盘 work/dependency-browser/visual/（CI artifact 已覆盖该目录） | IMPLEMENTED_VERIFIED |
| Q06 | 性能对比 | FAILED（无 beta.1/beta.2 对比数据） | 随本提交：scripts/check_perf.py；beta.1 于 v0.2.0-beta.1（dddbff2）隔离 worktree 构建 | python scripts/check_perf.py | 本机同会话交替实测：产物 +0.83%（8,399,800→8,469,609 B），单页首载 JS +1.1~3.0%；三页 load/FCP 中位数分布重叠（差值在 5 样本噪声区间内）；账本 10k 热路径个位数毫秒；记录见 docs/evidence/beta.2-performance.md | IMPLEMENTED_VERIFIED |
| G01–G10 | 发行门禁 | 见各单项 | — | — | G01 依赖剩余项：Q04（外部上游故障 BLOCKED，待窗口重跑）、C05/R08/R11 独立复核；G10 独立复审未获得 | 待 |

## 门禁判定规则

- G01 要求所有必需需求为 VERIFIED_EXISTING 或 IMPLEMENTED_VERIFIED。
- G10 独立复审不能由施工方自宣；若仓库要求外部审核而无法获得，保持 BLOCKED 并如实记录。
- 任何 PARTIAL/FAILED/BLOCKED 存在时不得宣称 BETA_RELEASED。