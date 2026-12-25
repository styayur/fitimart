# Preflight R08-EVIDENCE — 高频 Feed 导入复核材料

性质：**供独立复核的证据包**，不等同 R08 通过验收。
本轮实跑：`npm test` 83/83（含 R08 相关确定性测试）；对 JSON 路径的一处计数缺陷做了最小修复（DEFECT-REGISTER D01）。

## 1. 解析/导入上限的源码契约

| 关注点 | 位置 | 值/行为 |
| --- | --- | --- |
| 默认解析上限 | `lib/feed/parser.ts:244` `DEFAULT_PARSE_LIMIT` | 200 |
| 绝对上限 | `parser.ts:246` `MAX_PARSE_LIMIT` | 500（`Math.min(maxItems, MAX_PARSE_LIMIT)`） |
| 响应体上限 | `parser.ts:251` | 6 MiB，超出 `OVERSIZED` |
| 截断标记 | `parser.ts:257,278` | `truncated = total > limit`，`totalParsed = total` |
| 截断→状态降级 | `feed-service.ts:261` | 截断或非直连 → DEGRADED |
| 条目身份 | `url.ts:112 stableFeedItemKey` = canonicalizeUrl(feedUrl) + identifier | 同源去重键 |
| 历史条目保留 | `feed-service.ts:258,287` `retainedItems` | 本次响应未含的既有 item 不被删除 |

## 2. 任务 E02 样本矩阵 → 当前覆盖

| 样本 | 预期行为 | 覆盖位置 | 本轮结果 |
| --- | --- | --- | --- |
| 40 条 | 全量导入、未截断 | 语义等同 ≤200（`feed-parse-limits.test.mjs`） | 由既有阈值逻辑覆盖，未单列 |
| 200 条（=默认） | `items=200, truncated=false` | `feed-parse-limits.test.mjs:39`（bigRss 200） | pass |
| 250 条 | `items=200, truncated=true, totalParsed=250` | `feed-parse-limits.test.mjs:32,54`（RSS+JSON） | pass |
| 500/600 条（RSS） | ceiling 500、totalParsed=真实(600)、truncated=true | `feed-parse-limits.test.mjs:44` | pass |
| 600 条（JSON） | 同上（修复前失真） | **新增** `feed-parse-limits.test.mjs` | pass（D01 修复后） |
| 重复条目 | 同 identifier 只导入一次 | `feed-dedupe.test.mjs`、`feed-services.test.mjs:66`（dedup） | pass |
| 乱序条目 | 稳定键不受顺序影响 | `url.ts stableFeedItemKey` + `feed-service` map 合并 | 代码可证，未单列专测 |
| 缺失时间 | 无 date 仍产出稳定键（stableHash/URL 回退） | `parser.ts:90` + `feed-parser-compat.test.mjs:120` | pass |
| 连续更新 | 同 identifier 变更标记 UPDATED、不重复 | `feed-parser-compat.test.mjs:134` | pass |
| 历史条目保留 | 本次未含的既有 item 不删除 | `feed-service.ts:258,287` | 代码可证，浏览器级见 Q03 历史证据 |

## 3. 本轮修复（D01）

- 问题：JSON 路径在应用 `limit` 前先 `slice(0,500)`，使 >500 条 JSON Feed 的 `totalParsed` 恒为 ≤500、并在 `maxItems≥500` 时漏标 `truncated`。
- 修复：移除预裁，统一由 `parseFeed` 依 `limit` 计算，行为与 RSS/Atom 对齐、与 `docs/RSS.md:36` 契约一致。
- 验证：新增 `bigJson(600)` 在默认(200)与 ceiling(999→500) 下均断言 `totalParsed===600`、`truncated===true`。

## 4. 待独立复核的缺口

- "乱序条目""历史条目保留（本次响应缺项不删）"目前为**代码可证 + 既有相关断言**，未见单列专测；建议后续 Agent 补两条确定性测试固化。
- 高频真实导入的浏览器级证据依赖 Q03 三引擎 report（beta.2/RTM.md），本轮未复跑。
- 内容身份模型层面的跨来源关联/聚合（R07）不属 R08 修复范围，保持交后续 Agent。
