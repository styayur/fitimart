# 0.2.0 需求追踪

原状态取自 [beta.2 RTM](../beta.2/RTM.md) 最后一列。结论针对已测产品与测试能力。发行身份、最终提交和公开包另按 S01–S13 逐项签核。G01 与 G10 沿用原义。旧表未单列 G02–G09，以下为本轮映射。

| ID | 需求 | 原验收状态 | 独立复核结果 | 源码位置 | 测试位置 | 证据 | 最终状态 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C01 | 发行身份统一（package/lock/CHANGELOG/UI/构建/Tag/Release/Pages） | IMPLEMENTED_VERIFIED | 包、锁、界面与变更日志一致。S11另验归档 | [源](../../../lib/version.ts) | [测](../../../scripts/check-version.mjs) | [RELEASE-CHECKLIST](RELEASE-CHECKLIST.md) | IMPLEMENTED_VERIFIED |
| C02 | 统一验收工具链（dev/build/preview/verify/verify:full/test:browser/test:live） | IMPLEMENTED_VERIFIED | 静态导出、离线三引擎和子路径可复现 | [源](../../../package.json) | [测](../../../.github/workflows/ci.yml) | [BASELINE](BASELINE.md) | VERIFIED_EXISTING |
| C03 | 存储与跨标签页一致性 | IMPLEMENTED_VERIFIED | 双页写入、通知失效和竞争事务 | [源](../../../lib/storage.ts) | [测](../../../scripts/check_storage.cjs) | [FAULT-INJECTION](FAULT-INJECTION.md) | IMPLEMENTED_VERIFIED |
| C04 | 账本性能（100/1k/5k/10k） | IMPLEMENTED_VERIFIED | 四档完整账单往返后结算 | [源](../../../lib/commerce.ts) | [测](../../../scripts/check_storage.cjs) | [MIGRATION-RESULTS](MIGRATION-RESULTS.md) | VERIFIED_EXISTING |
| C05 | 随机初始财富 | 待复核 | 纠正重置单位、补上下限、确定性分位和单次初始化 | [源](../../../lib/money.ts) | [测](../../../scripts/check_storage.cjs) | [MIGRATION-RESULTS](MIGRATION-RESULTS.md) | IMPLEMENTED_VERIFIED |
| C06 | 金额与货币语义 | IMPLEMENTED_VERIFIED | 分组输入、精确到微美元、币种快照 | [源](../../../lib/format.ts) | [测](../../../tests/money-commerce.test.mjs) | [MIGRATION-RESULTS](MIGRATION-RESULTS.md) | IMPLEMENTED_VERIFIED |
| R01 | Feed 自动发现 | IMPLEMENTED_VERIFIED | HTML备选源发现及订阅 | [源](../../../lib/feed/discovery.ts) | [测](../../../tests/feed-discovery-opml.test.mjs) | [FAULT-INJECTION](FAULT-INJECTION.md) | VERIFIED_EXISTING |
| R02 | OPML 导入导出 | IMPLEMENTED_VERIFIED | OPML往返、重复处理、拒绝超限 | [源](../../../lib/feed/opml.ts) | [测](../../../scripts/check_browser.py) | [SECURITY-REVIEW](SECURITY-REVIEW.md) | VERIFIED_EXISTING |
| R03 | 订阅管理 | IMPLEMENTED_VERIFIED | 批选、暂停、恢复、刷新、移除及分类价格 | [源](../../../components/feed/feed-manager.tsx) | [测](../../../scripts/check_browser.py) | [FAULT-INJECTION](FAULT-INJECTION.md) | IMPLEMENTED_VERIFIED |
| R04 | 完整健康状态模型 | IMPLEMENTED_VERIFIED | 真实路径与状态、退避、过期缓存 | [源](../../../lib/feed/feed-service.ts) | [测](../../../scripts/check_browser.py) | [LIVE-FEEDS](LIVE-FEEDS.md) | IMPLEMENTED_VERIFIED |
| R05 | HTTP 与代理可靠性 | IMPLEMENTED_VERIFIED | 条件请求、304、限流及回退 | [源](../../../lib/feed/proxy-service.ts) | [测](../../../tests/feed-services.test.mjs) | [FAULT-INJECTION](FAULT-INJECTION.md) | IMPLEMENTED_VERIFIED |
| R06 | 解析兼容性 | IMPLEMENTED_VERIFIED | RSS、Atom、JSON及兼容样本 | [源](../../../lib/feed/parser.ts) | [测](../../../tests/feed-parser-compat.test.mjs) | [LIVE-FEEDS](LIVE-FEEDS.md) | IMPLEMENTED_VERIFIED |
| R07 | 去重与内容身份 | IMPLEMENTED_VERIFIED | 同源去重、跨源关联保留来源 | [源](../../../lib/feed/dedupe.ts) | [测](../../../tests/feed-dedupe.test.mjs) | [LIVE-FEEDS](LIVE-FEEDS.md) | VERIFIED_EXISTING |
| R08 | 导入上限与截断提示 | 待复核 | 未见优先、缺失日期、乱序、取消、分页与归档 | [源](../../../lib/feed/parser.ts) | [测](../../../tests/feed-parse-limits.test.mjs) | [INDEPENDENT-AUDIT](INDEPENDENT-AUDIT.md) | IMPLEMENTED_VERIFIED |
| R09 | 归档与检索 | IMPLEMENTED_VERIFIED | 保留历史内容并按来源日期状态检索 | [源](../../../lib/library/collection.ts) | [测](../../../tests/library-collection.test.mjs) | [INDEPENDENT-AUDIT](INDEPENDENT-AUDIT.md) | IMPLEMENTED_VERIFIED |
| R10 | 按需翻译 | IMPLEMENTED_VERIFIED | 翻译、切回原文、失败隔离 | [源](../../../lib/translation/translation-service.ts) | [测](../../../tests/translation-service.test.mjs) | [LIVE-FEEDS](LIVE-FEEDS.md) | IMPLEMENTED_VERIFIED |
| R11 | 安全与隐私 | 待复核 | 地址、DOM、隐私、文件及备份 | [源](../../../lib/feed/url.ts) | [测](../../../tests/feed-services.test.mjs) | [SECURITY-REVIEW](SECURITY-REVIEW.md) | IMPLEMENTED_VERIFIED |
| U01 | 统一视觉语言 | IMPLEMENTED_VERIFIED | 浅色层次、菜单和手机语言选择器 | [源](../../../app/storefront.css) | [测](../../../scripts/check_visual.py) | [INDEPENDENT-AUDIT](INDEPENDENT-AUDIT.md) | IMPLEMENTED_VERIFIED |
| U02 | Storefront 与 Compact 双模式 | IMPLEMENTED_VERIFIED | 切换并刷新保留紧凑列表 | [源](../../../components/marketplace/marketplace-browser.tsx) | [测](../../../scripts/check_browser.py) | [INDEPENDENT-AUDIT](INDEPENDENT-AUDIT.md) | VERIFIED_EXISTING |
| U03 | 快速购买 | IMPLEMENTED_VERIFIED | 一键购保留袋、批量结算、防二次扣款 | [源](../../../lib/services/order-service.ts) | [测](../../../tests/money-commerce.test.mjs) | [FAULT-INJECTION](FAULT-INJECTION.md) | IMPLEMENTED_VERIFIED |
| U04 | 钱包体验（紧凑金额/展开精确/复制/统计） | IMPLEMENTED_VERIFIED | 复制精确余额与下载收据 | [源](../../../components/dashboard/dashboard-stats.tsx) | [测](../../../scripts/check_assurance.py) | [MIGRATION-RESULTS](MIGRATION-RESULTS.md) | IMPLEMENTED_VERIFIED |
| U05 | 个人收藏库 | IMPLEMENTED_VERIFIED | 已购、心愿、阅读和收据关联 | [源](../../../components/product/library-grid.tsx) | [测](../../../tests/library-collection.test.mjs) | [INDEPENDENT-AUDIT](INDEPENDENT-AUDIT.md) | VERIFIED_EXISTING |
| U06 | 交互反馈（动画可关/不阻塞/不堆积/reduced-motion） | IMPLEMENTED_VERIFIED | 动画开关、减少动态、失败不庆祝 | [源](../../../lib/motion-prefs.ts) | [测](../../../tests/motion-prefs.test.mjs) | [FAULT-INJECTION](FAULT-INJECTION.md) | VERIFIED_EXISTING |
| U07 | 键盘及无障碍 | IMPLEMENTED_VERIFIED | 键盘、焦点、对比度、触控和实时区 | [源](../../../components/layout/navbar.tsx) | [测](../../../scripts/check_a11y.py) | [INDEPENDENT-AUDIT](INDEPENDENT-AUDIT.md) | VERIFIED_EXISTING |
| U08 | 统一状态体验 | IMPLEMENTED_VERIFIED | 离线、空态、恢复、陈旧告警 | [源](../../../components/providers/marketplace-provider.tsx) | [测](../../../scripts/check_browser.py) | [FAULT-INJECTION](FAULT-INJECTION.md) | VERIFIED_EXISTING |
| Q01 | 确定性测试 | IMPLEMENTED_VERIFIED | 93项单测含确定性输入 | [源](../../../package.json) | [测](../../../tests/wallet-storage.test.mjs) | [MIGRATION-RESULTS](MIGRATION-RESULTS.md) | IMPLEMENTED_VERIFIED |
| Q02 | 多浏览器验收 | IMPLEMENTED_VERIFIED | 三个引擎的离线用户流程 | [源](../../../.github/workflows/ci.yml) | [测](../../../scripts/check_browser.py) | [INDEPENDENT-AUDIT](INDEPENDENT-AUDIT.md) | VERIFIED_EXISTING |
| Q03 | 故障注入 | IMPLEMENTED_VERIFIED | 事务、迁移与网络故障 | [源](../../../lib/storage.ts) | [测](../../../scripts/check_storage.cjs) | [FAULT-INJECTION](FAULT-INJECTION.md) | IMPLEMENTED_VERIFIED |
| Q04 | 真实联网验收 | BLOCKED | 纠正契约后真实浏览器复测 | [源](../../../tests/live-feeds.spec.py) | [测](../../../.github/workflows/live-feeds.yml) | [LIVE-FEEDS](LIVE-FEEDS.md) | IMPLEMENTED_VERIFIED |
| Q05 | 视觉验收 | IMPLEMENTED_VERIFIED | 系统截图及人工查看关键画面 | [源](../../../app/storefront.css) | [测](../../../scripts/check_visual.py) | [INDEPENDENT-AUDIT](INDEPENDENT-AUDIT.md) | VERIFIED_EXISTING |
| Q06 | 性能对比 | IMPLEMENTED_VERIFIED | beta.2 与 RC 实包五次冷启动及四档订单 | [源](../../../scripts/check_perf.py) | [测](../../../tests/ledger-perf.test.mjs) | [PERFORMANCE](PERFORMANCE.md) | VERIFIED_EXISTING |

| 原门禁 | 本轮证据范围 |
| --- | --- |
| G01 | 本表 31 项与 S01 |
| G02 | 缺陷登记与 S02 |
| G03 | 金额与结算 S03 |
| G04 | 迁移与恢复 S04 |
| G05 | 真实服务 S05 |
| G06 | 安全与隐私 S06 |
| G07 | 多浏览器及无障碍 S07–08 |
| G08 | 性能与质量 S09–10 |
| G09 | 版本、包及部署 S11、S13 |
| G10 | 独立 Agent、CI 与分支规则 S12 |
