# Preflight DEFECT-REGISTER — 缺陷登记

仅登记本轮以证据可定位的问题；未核验的猜测不写入"已确认"。分级对应 REVIEW-QUEUE 的 P0–P3。

## D01 · JSON Feed 超 500 条时截断计数失真（已修复）

- 严重度：P2（正确性/文档契约一致性，非崩溃）
- 位置：`lib/feed/parser.ts` `parseJsonFeed`
- 现象：`parseJsonFeed` 在 `parseFeed` 应用 `limit` 之前先 `document.items.slice(0, 500)`，随后 `parseFeed` 以"已被裁到 ≤500"的数组长度计算 `totalParsed` 与 `truncated`。当源 JSON Feed 条目数 >500：
  - `totalParsed` 恒被低估为 500（真实数更大）；
  - 当调用方 `maxItems≥500` 时，`truncated` 会被判为 `false`，即"静默丢弃"超出部分而不报截断。
- 与契约冲突：`docs/RSS.md:36` 声明"每次刷新最多解析 200（上限 500），源超出即标记 truncated"。RSS/Atom 路径行为正确（先解析全量再切片），仅 JSON 路径不一致。
- 生产可达性：`FeedService.refresh` 不传 `maxItems`（默认 200），故典型刷新仍会报 truncated=true，但 `totalParsed` 仍低估；`lib/feed/discovery.ts:51` 以 `maxItems:3` 调用，同样低估 total。
- 修复：移除 `parseJsonFeed` 内的 `slice(0, 500)` 预裁，交由 `parseFeed` 统一按 `limit` 计算，使 JSON 与 RSS/Atom 语义一致。6 MiB 响应体上限（parser.ts:251）仍是真正的 DoS 边界，去掉计数预裁不改变内存/工作负载特征（与已验收的 RSS 路径一致）。
- 回归测试：`tests/feed-parse-limits.test.mjs` 新增 `bigJson(600)` 在 `maxItems:999`（ceiling）与默认（200）下均断言 `totalParsed===600`、`truncated===true`。
- 状态：VERIFIED_LOCAL（`npm test` 83/83、`npm run verify` exit 0）。

## D02 · `tests/live-feeds.spec.py` 的 READY 断言与产品状态模型不符（测试设计缺陷，未改产品）

- 严重度：P1（阻断 Q04 的正确判定，属测试设计而非产品缺陷）
- 位置：`tests/live-feeds.spec.py:54` vs `lib/feed/feed-service.ts:261`
- 现象：live 脚本要求每张订阅卡在超时内出现 `badge[data-status="READY"]`。但产品按设计：凡经公共代理回退取回（`result.proxyId !== "direct"`）或未截断以外原因的降级，标记 **DEGRADED**，而**非** READY。实测上游 `hnrss.org`、`github.blog`、`daringfireball.net` 当日均不回 `Access-Control-Allow-Origin`，浏览器直连被 CORS 阻断，产品正确地走代理回退 → DEGRADED。于是脚本以 READY 为唯一通过条件而失败。
- 判定：这是"第三方缺少 CORS 响应头被当作唯一失败条件"的测试设计问题，**不是产品缺陷**。产品回退链路当前可用（见 LIVE-FEEDS-DIAGNOSTICS.md）。
- 本轮处理：
  - 保留原失败记录口径，未删除断言、未放宽门禁、未将 Q04 判为 PASS。
  - 新增确定性产品测试 `a feed served via public proxy fallback is DEGRADED by design`（feed-services.test.mjs），把"代理回退=DEGRADED 且正常导入"固化为契约，供后续 Agent 修订 live 脚本时对齐。
  - 修订建议见 LIVE-FEEDS-DIAGNOSTICS.md §5（交后续独立 Agent 定 Q04 关闭方式）。
- 状态：REVIEW_REQUIRED（Q04 最终资格判断交后续 Agent）。

## D03 · "自定义随机范围" 无实现（需求缺口，非代码缺陷）

- 严重度：P3（对外承诺与实际能力口径需对齐）
- 位置：`lib/money.ts:9-12`（`MIN/MAX_RANDOM_INITIAL_CREDIT` 为常量）；`components/dashboard/settings-panel.tsx:113`（仅提供 random/fixed 模式与固定额度输入）
- 现象：随机模式上下限硬编码，无用户可配置的随机区间入口。固定模式仅接受单一额度，非区间。
- 判定：MISSING（该功能不存在）。不属于本轮可低成本补齐的范围（涉及模型/校验/UI/迁移），应交由后续 Agent 决定"补齐"还是"从需求清单移除/改述"。
- 状态：MISSING / REVIEW_REQUIRED。

## 已核验为"无缺陷"的项（负面结果，同样记录）

- i18n en/zh 键位：232=232，无缺失/重复（C04 相关）。
- 产品代码：无 `console.log/debug/warn`、无 TODO/FIXME/XXX（Phase H）。
- lint：0 警告（C02）；typecheck：0 错误。
- 版本身份：pkg/lock/version.ts/CHANGELOG 一致（C01/C03）。
- OPML 导入、备份导入、URL 安全、HTML 消毒、DTD 拒绝：见 R11-EVIDENCE.md，未发现可低成本修复的明确缺陷。

## 明确留给后续独立 Agent（不在本轮动刀）

- 内容身份模型重构、复杂网络策略、数据库结构变更（R07/R08 深水区）。
- C05/R08/R11/G10 的"独立复核"本身（本轮仅备料，不冒充审核）。
- RC/Stable 发行资格判断。
