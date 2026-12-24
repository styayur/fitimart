# beta.2 Requirements Traceability Matrix

状态口径：VERIFIED_EXISTING（原有实现已独立验证）/ IMPLEMENTED_VERIFIED（本轮实现并验收）/ PARTIAL / FAILED / BLOCKED / NOT_APPLICABLE。
证据必须绑定产生它的提交与命令输出；"存在按钮/文档声称/编译通过/CI 绿/HTTP 200/截图/上一轮报告"均不构成完成。

| ID | 需求 | 基线状态 | 实现位置 | 测试位置 | 验收证据 | 最终状态 |
|---|---|---|---|---|---|---|
| C01 | 发行身份统一（package/lock/CHANGELOG/UI/构建/Tag/Release/Pages） | FAILED（package=alpha.4，lock=alpha.3，CHANGELOG 缺 beta.1，beta.1 标签不在远端 main） | 待本轮修复 | scripts/check-version.mjs | 待 | 待 |
| C02 | 统一验收工具链（dev/build/preview/verify/verify:full/test:browser/test:live） | PARTIAL（缺 verify:full；verify 无浏览器；2 条 lint 警告） | package.json scripts | npm run verify:full | 待 | 待 |
| C03 | 存储与跨标签页一致性 | PARTIAL（通知+stale 重载+初始化锁已有；并发购买/降级/配额场景证据不全） | lib/storage.ts、lib/tab-sync.ts、provider | tests/wallet-storage.test.mjs、check_browser.py | 待 | 待 |
| C04 | 账本性能（100/1k/5k/10k） | FAILED（无压测证据） | 待 | 待 | 待 | 待 |
| C05 | 随机初始财富 | VERIFIED_EXISTING（范围/对数均匀/整数美元/六位小数/一次性持久化/重置记录/固定模式/可注入随机源均有实现与测试） | lib/money.ts、lib/storage.ts | tests/wallet-storage.test.mjs | npm test 30/30（本轮实测） | 待复核 |
| C06 | 金额与货币语义 | PARTIAL（解析/精确格式化已有；紧凑显示缺失） | lib/money.ts、lib/format.ts | tests/money-commerce.test.mjs | 待 | 待 |
| R01 | Feed 自动发现 | FAILED（仅手动 URL） | 待 | 待 | 待 | 待 |
| R02 | OPML 导入导出 | FAILED | 待 | 待 | 待 | 待 |
| R03 | 订阅管理 | PARTIAL（单源：重命名/暂停/删除/间隔已有；批量选择/批量暂停/重复检测反馈缺） | components/feed/feed-manager.tsx、provider | 待 | 待 | 待 |
| R04 | 完整健康状态模型 | PARTIAL（IDLE/REFRESHING/READY/STALE/ERROR/BACKOFF 已有；缺 PAUSED/DEGRADED/FAILED 区分、缓存时间、请求路径） | types/feed.ts、feed-service.ts | 待 | 待 | 待 |
| R05 | HTTP 与代理可靠性 | PARTIAL（超时/取消/大小限制/退避/429/缓存恢复已有；ETag/Last-Modified/304/抖动/并发控制缺） | lib/feed/proxy-service.ts | tests/feed-services.test.mjs | 待 | 待 |
| R06 | 解析兼容性 | PARTIAL（三格式/CDATA/实体/相对链接/缺失 GUID/日期格式已有；变体测试不全） | lib/feed/parser.ts | tests/feed-services.test.mjs、fixtures | 待 | 待 |
| R07 | 去重与内容身份 | PARTIAL（同源 stableKey 去重已有；跨来源关联/聚合缺） | lib/feed/url.ts、feed-service.ts | 待 | 待 | 待 |
| R08 | 导入上限与截断提示 | VERIFIED_EXISTING（默认 200/上限 500/截断标记与提示已有） | lib/feed/parser.ts、feed-service.ts、provider | tests/feed-services.test.mjs、check_browser.py | 待复核 | 待 |
| R09 | 归档与检索 | PARTIAL（library 已有；搜索/来源/分类/时间/已购/收藏筛选缺） | app/library、components/product/library-grid.tsx | 待 | 待 | 待 |
| R10 | 按需翻译 | PARTIAL（用户触发翻译+缓存+原文回退已有；自动翻译开关/并发限制/状态展示待核） | lib/translation/translation-service.ts、translatable-text.tsx | tests/feed-services.test.mjs | 待 | 待 |
| R11 | 安全与隐私 | VERIFIED_EXISTING（URL 校验/私有地址拒绝/DTD 拒绝/HTML 消毒/代理隐私说明已有） | lib/feed/url.ts、sanitize.ts、parser.ts | tests/feed-services.test.mjs | 待复核 | 待 |
| U01 | 统一视觉语言 | PARTIAL（已有基础样式；边框/嵌套/密度待整合） | app/globals.css、storefront.css | 截图检查 | 待 | 待 |
| U02 | Storefront 与 Compact 双模式 | FAILED | 待 | 待 | 待 | 待 |
| U03 | 快速购买 | PARTIAL（加袋/结算/防重入已有；一键购买/批量结算/收据下载入口待核） | provider purchase()、checkout-view | check_browser.py | 待 | 待 |
| U04 | 钱包体验（紧凑金额/展开精确/复制/统计） | PARTIAL（完整金额已有；紧凑显示/复制/统计缺） | navbar、settings | 待 | 待 | 待 |
| U05 | 个人收藏库 | PARTIAL（已购列表已有；检索/筛选/阅读状态/收据关联缺） | library-grid.tsx | 待 | 待 | 待 |
| U06 | 交互反馈（动画可关/不阻塞/不堆积/reduced-motion） | PARTIAL（金币动画+reduced-motion 已有；开关/堆积控制待核） | globals.css、product-card | 待 | 待 | 待 |
| U07 | 键盘及无障碍 | PARTIAL（focus-visible/aria-label 已有；完整导航/对比度/触控目标证据缺） | 全局组件 | check_browser.py、截图 | 待 | 待 |
| U08 | 统一状态体验 | PARTIAL（空态/加载/错误/toast 已有；离线/翻译失败/冲突场景待核） | provider、empty-state、loading-state | 待 | 待 | 待 |
| Q01 | 确定性测试 | PARTIAL（30 项已有；新增行为需补真实断言） | tests/*.test.mjs | npm test | 待 | 待 |
| Q02 | 多浏览器验收 | FAILED（仅 Chromium；视口不全；全流程脚本未覆盖 OPML/批量/多标签异常恢复全场景） | scripts/check_browser.py | 待 | 待 | 待 |
| Q03 | 故障注入 | PARTIAL（配额/重复提交已有；429/500/代理不可用/迁移中断/多标签竞争待补浏览器级证据） | check_browser.py | 待 | 待 | 待 |
| Q04 | 真实联网验收 | FAILED（证据停留在 2026-11-07；本轮未重跑） | tests/live-feeds.spec.py | 待 | 待 | 待 |
| Q05 | 视觉验收 | FAILED（无系统截图与检查记录） | 待 | 待 | 待 | 待 |
| Q06 | 性能对比 | FAILED（无 beta.1/beta.2 对比数据） | 待 | 待 | 待 | 待 |
| G01–G10 | 发行门禁 | 见各单项 | — | — | 待 | 待 |

## 门禁判定规则

- G01 要求所有必需需求为 VERIFIED_EXISTING 或 IMPLEMENTED_VERIFIED。
- G10 独立复审不能由施工方自宣；若仓库要求外部审核而无法获得，保持 BLOCKED 并如实记录。
- 任何 PARTIAL/FAILED/BLOCKED 存在时不得宣称 BETA_RELEASED。