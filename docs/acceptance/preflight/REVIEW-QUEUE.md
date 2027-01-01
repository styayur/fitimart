# Preflight REVIEW-QUEUE — 独立复核队列

按 P0→P3 排序，每项含真实证据、源码位置、建议处理。仅登记"需独立 Agent 定夺"的项；本轮已闭环的低风险修复（D01）不占用复核位。

## P0 — 安全与数据完整性

| ID | 事项 | 证据/位置 | 状态 | 建议处理 |
| --- | --- | --- | --- | --- |
| P0-1 | 私有地址判定为字面量 IP/主机名，未做 DNS 解析后 IP 复核（DNS rebinding / 域名解析到内网 的理论面） | `lib/feed/url.ts:17-68` | REVIEW_REQUIRED | 独立 Agent 评估浏览器端是否足以缓解；若需收紧，考虑连接后 IP 校验或文档化威胁模型边界 |
| P0-2 | HTML 消毒 mXSS / 变异绕过（DOMParser 分支） | `lib/feed/sanitize.ts:31-37` | REVIEW_REQUIRED | 真实浏览器验证渲染为纯文本、无脚本执行面；现有"永不注入 HTML"为主防线 |
| P0-3 | 备份导入损坏处理与字段级校验充分性 | `lib/storage.ts:336-348` | REVIEW_REQUIRED（已有 `validateState`+往返测试） | 独立复核恶意/畸形备份样本；确认 schema 迁移幂等 |
| P0-4 | 第三方代理/MyMemory 数据外泄面与用户知情同意 | `proxy-service.ts:22-49`、`translation-service.ts` | REVIEW_REQUIRED | 产品策略层面复核默认启用与披露文案 |

## P1 — 核心功能与可靠性

| ID | 事项 | 证据/位置 | 状态 | 建议处理 |
| --- | --- | --- | --- | --- |
| P1-1 | Q04 真实联网验收关闭方式（READY vs DEGRADED 断言错配） | `tests/live-feeds.spec.py:54` vs `feed-service.ts:261`；见 LIVE-FEEDS-DIAGNOSTICS.md | REVIEW_REQUIRED | 按 LIVE-FEEDS §5 择一修订，保留历史失败记录，勿放宽产品门禁 |
| P1-2 | C05 随机初始财富独立复核 | `lib/money.ts:93`；`wallet-storage.test.mjs` | 待复核（材料 C05-EVIDENCE.md） | 独立 Agent 判定；关注浏览器端到端与 `navigator.locks` |
| P1-3 | R08 高频 Feed 独立复核（含"本次缺项不删"行为） | `feed-service.ts:258,287`；R08-EVIDENCE.md §4 | 待复核 | 补乱序/保留确定性测试后独立判定 |
| P1-4 | R11 安全边界独立复核 | R11-EVIDENCE.md | 待复核 | 含 P0-1..P0-4 |
| P1-5 | 跨标签页同步 / 迁移中断 / 配额 的浏览器级证据未复跑 | `lib/tab-sync.ts`；beta.2/RTM.md C03/Q03 | PRESENT（历史三引擎证据） | RC 前复跑 test:browser 三引擎或独立复核 |
| P1-6 | G10 独立复审（不得由施工方自宣） | beta.2/RTM.md G01–G10 | BLOCKED（需外部审核） | 后续独立 Agent / 外部审核获得后闭合 |

## P2 — 产品体验与兼容性

| ID | 事项 | 证据/位置 | 状态 | 建议处理 |
| --- | --- | --- | --- | --- |
| P2-1 | "自定义随机范围" 无实现 | DEFECT D03；`lib/money.ts:9-12` | MISSING | 后续 Agent 决定补齐（模型/校验/UI/迁移）或从需求清单改述移除 |
| P2-2 | 紧凑列表/一键购买/批量购买/精确复制 的浏览器级验收未复跑 | `marketplace-browser.tsx`、`product-actions.tsx`；check_browser | PRESENT | RC 门禁复跑 test:browser |
| P2-3 | 键盘/无障碍/移动端 320px 未复跑（含 CI WebKit 版本偏斜风险） | `app/globals.css`、`storefront.css`；check_a11y/check_browser | PRESENT | 用 `playwright==1.63.0` 复跑；见 [beta.2 矩阵的 PR #65 补记](../beta.2/RTM.md) |
| P2-4 | 视觉基线（11 页×3 视口）未复跑 | `check_visual.py`；beta.2/RTM.md Q05 | PRESENT | RC 若改 UI 须重采 |

## P3 — 轻微问题

| ID | 事项 | 位置 | 建议 |
| --- | --- | --- | --- |
| P3-1 | "乱序条目""本次缺项不删"缺单列专测 | `feed-service.ts` | 补两条确定性测试（可选） |
| P3-2 | i18n 键位齐全但语义/术语质量未抽检 | `lib/i18n.ts` | 后续 Agent 抽检 zh 术语一致性 |

## 未列为复核项（本轮已闭环）

- D01（JSON >500 截断计数）：已修复 + 回归测试，随 `verify` exit 0。
- 版本身份一致性、lint 0 警告、i18n 键位对齐、无调试输出：均 VERIFIED_LOCAL，无需复核。
