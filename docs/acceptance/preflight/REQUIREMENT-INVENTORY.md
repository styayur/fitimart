# Preflight REQUIREMENT-INVENTORY — 遗留需求盘点

口径：**"源码存在某函数/按钮" ≠ "功能通过验收"**。状态含义：
- VERIFIED_LOCAL：本轮实跑了确定性验证（`npm test`/`typecheck`/`lint`/`build`/i18n/代码走查）。
- PRESENT：实现存在，其浏览器级/端到端证据依赖历史 report，本轮未复跑。
- PARTIAL：部分实现/存在证据缺口。
- MISSING：无实现。
- REVIEW_REQUIRED：需独立复核。

本轮基线：`npm test` 83/83、`typecheck` 0、`lint` 0、`verify` exit 0、i18n 232=232。

## 工程基础

| 需求 | 源码位置 | 测试位置 | 实际检查结果 | 遗留问题 | 建议后续处理 |
| --- | --- | --- | --- | --- | --- |
| 随机初始财富 | `lib/money.ts:93`、`lib/storage.ts:61` | `wallet-storage.test.mjs:52,68,80,98` | VERIFIED_LOCAL（+E01 边界） | 浏览器端到端未复跑 | 后续 Agent 复跑 test:browser 或独立复核 |
| 固定财富模式 | `lib/services/wallet-service.ts:12-18`、`settings-panel.tsx:113-114` | `wallet-storage.test.mjs:7` | VERIFIED_LOCAL | — | — |
| 自定义随机范围 | `lib/money.ts:9-12`（常量） | 无 | MISSING（见 DEFECT D03） | 无用户可配置区间 | 后续 Agent 决定补齐或改述需求 |
| 钱包重置 | `lib/storage.ts:100` `resetWalletToInitial` | `wallet-storage.test.mjs:18,98` | VERIFIED_LOCAL | 浏览器级重置依赖历史 | 独立复核 |
| 本地化金额输入 | `lib/money.ts:44` `parseAmountToAtomic` | `money-commerce.test.mjs:78` | VERIFIED_LOCAL（多 locale） | — | — |
| 跨标签页同步 | `lib/tab-sync.ts`、`lib/storage.ts` | `check_browser.py`（历史） | PRESENT | 本轮未复跑浏览器 | 复跑三引擎或独立复核 |
| 数据迁移 | `lib/storage.ts:209,354` | `feed-services.test.mjs:147`、`wallet-storage.test.mjs:87` | VERIFIED_LOCAL | 迁移中断浏览器级依赖历史 | 独立复核 |
| 备份导入导出 | `lib/storage.ts:336-348,468` | `wallet-storage.test.mjs:41` | VERIFIED_LOCAL | — | — |
| 静态预览 | `scripts/serve-static.mjs` | `npm run build`→`out/` | VERIFIED_LOCAL（build exit 0） | — | — |
| 统一验收命令 | `package.json` verify/verify:full | `npm run verify` | VERIFIED_LOCAL（verify exit 0） | test:browser 本机需 uv（运行命令见 [HANDOFF 第 11 节](HANDOFF.md)） | 非仓库缺陷 |

## RSS

| 需求 | 源码位置 | 测试位置 | 实际检查结果 | 遗留问题 | 建议后续处理 |
| --- | --- | --- | --- | --- | --- |
| Feed 自动发现 | `lib/feed/discovery.ts` | `feed-discovery-opml.test.mjs` | VERIFIED_LOCAL（单测）；卡片 UI 属 PRESENT | 浏览器发现卡片依赖历史 | 独立复核 UI |
| OPML 导入导出 | `lib/feed/opml.ts` | `feed-discovery-opml.test.mjs`、`check_browser.py` | VERIFIED_LOCAL（回环单测） | 浏览器回环历史证据 | 复跑或独立复核 |
| 订阅分类 | `types/feed.ts`、`components/feed/feed-manager.tsx` | `check_browser.py` | PRESENT | 无独立单测断言分类持久化 | 补确定性测试 |
| 批量订阅管理 | `components/feed/feed-manager.tsx` | `check_browser.py`（批量段） | PRESENT | 本轮未复跑 | 复跑或独立复核 |
| Feed 健康状态 | `feed-service.ts:262`、`types/feed.ts` | `feed-services.test.mjs` | VERIFIED_LOCAL（状态模型，含新 DEGRADED 测试） | PAUSED/DEGRADED 细区分的浏览器徽标历史证据 | 独立复核 |
| 条件请求 | `lib/feed/proxy-service.ts:196-209` | `feed-discovery-opml.test.mjs:29` | VERIFIED_LOCAL（304 回环） | — | — |
| 请求取消 | `proxy-service.ts:185-241`（AbortSignal/CANCELLED） | `check_browser.py` | PRESENT | 无独立单测覆盖取消传播 | 补确定性测试 |
| 代理回退 | `proxy-service.ts:288-335` | `feed-services.test.mjs:98` + 新 DEGRADED 测试 | VERIFIED_LOCAL | Q04 live 见 D02 | 见 LIVE-FEEDS §5 |
| 缓存恢复 | `proxy-service.ts:337-355` | `feed-services.test.mjs:121` | VERIFIED_LOCAL | — | — |
| 高频 Feed 导入 | `parser.ts:244-278` | `feed-parse-limits.test.mjs`（含新增 >500） | VERIFIED_LOCAL（D01 修复） | 乱序/保留缺专测 | 见 R08-EVIDENCE §4 |
| 内容去重 | `feed-service.ts:219-257`、`url.ts:112` | `feed-dedupe.test.mjs`、`feed-services.test.mjs:66` | VERIFIED_LOCAL | 跨来源关联属 R07 深水区 | 交后续 Agent |
| 内容归档 | `feed-service.ts:258,287` `retainedItems` | 部分 | PARTIAL | 本次缺项不删的行为未见单列专测 | 补确定性测试 |
| 搜索与筛选 | `lib/search.ts`、`app/library` | `library-collection.test.mjs` | VERIFIED_LOCAL | — | — |
| 按需翻译 | `lib/translation/translation-service.ts` | `translation-service.test.mjs` | VERIFIED_LOCAL | 真实 MyMemory 属 Q04 live | 交后续 Agent |

## 产品交互

| 需求 | 源码位置 | 测试位置 | 实际检查结果 | 遗留问题 | 建议后续处理 |
| --- | --- | --- | --- | --- | --- |
| 紧凑商品列表 | `components/marketplace/marketplace-browser.tsx`（view=compact） | `check_browser.py`（双模式段） | PRESENT | 本轮未复跑浏览器 | 复跑或独立复核 |
| 一键购买 | `components/product/product-actions.tsx`（quick-add） | `check_browser.py` | PRESENT（原记录） | 当时的按钮只负责加入购物袋 | 独立结算后来才加入，见 [D11](../v0.2.0/DEFECT-REGISTER.md) |
| 批量购买 | `components/providers/marketplace-provider.tsx` | `check_browser.py` | PRESENT | — | 复跑或独立复核 |
| 紧凑钱包余额 | `lib/format.ts` `formatCompactMoney` | `money-commerce.test.mjs:149` | VERIFIED_LOCAL | — | — |
| 精确金额复制 | 钱包卡复制 UI | `check_browser.py` | PRESENT | 无独立单测 | 复跑或独立复核 |
| 个人收藏库 | `lib/library/collection.ts` | `library-collection.test.mjs` | VERIFIED_LOCAL | — | — |
| 阅读状态 | `lib/library/read-status.ts` | `library-collection.test.mjs:68` | VERIFIED_LOCAL | — | — |
| 动画开关 | `lib/motion-prefs.ts` | `motion-prefs.test.mjs:10` | VERIFIED_LOCAL | — | — |
| 键盘操作 | `app/globals.css` focus-visible、各组件 aria | `check_a11y.py` | PRESENT | 本轮未复跑 a11y | 复跑或独立复核 |
| 移动端适配 | `app/storefront.css`（响应式断点） | `check_browser.py`（320/390/768/1280） | PRESENT | 本轮未复跑浏览器 | 复跑或独立复核 |
| 中英文一致性 | `lib/i18n.ts` | 本轮解析比对 | VERIFIED_LOCAL（232=232，无缺失/重复） | 未做语义质量抽检 | 后续 Agent 抽查术语 |

## 汇总

- VERIFIED_LOCAL：约 22 项（本轮确定性验证覆盖）。
- PRESENT：约 10 项（实现存在，浏览器/端到端证据依赖历史，本轮未复跑）。
- PARTIAL：1（内容归档保留行为缺专测）。
- MISSING：1（自定义随机范围）。
- 无本轮实跑判 FAILED 的产品功能。
