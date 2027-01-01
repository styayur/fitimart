<a id="fitimart--assurance-preparation--preflight-施工报告zh-cn"></a>

# Fitimart 0.2.0-beta.2 发布后的预检结果

- Repository：https://github.com/styayur/fitimart
- Baseline：`v0.2.0-beta.2`（标签提交 `017c242`；起始 main `63c7d8d`）
- Task：Assurance Preparation（为 RC.1 → Stable 预备基线，**不创建新标签、不发布 RC/Stable**）
- 报告日期：2026-12-25（UTC）

## 最终状态：`ASSURANCE_PREFLIGHT_READY`

预检修复了 JSON Feed 超过 500 条时的计数错误。这一状态仅表示材料已备齐，仍需独立复核。下文保留当时的测试和待办。后续结论见 [Agora 验收报告](../v0.2.0/REPORT.zh-CN.md)。

## 一、基线结论（Phase A）

- 本地=远端 main `63c7d8d`，工作树干净，无开放 PR/Issue。
- `v0.2.0-beta.2` → main **仅文档差（RTM.md）**，无产品源码/测试/配置/依赖变化 → 运行语义等价于已发布 beta.2。
- 版本身份四处一致；Pages run 51691169002、CodeQL、Post-merge、Publish 工作流均绿。
- 详见 BASELINE.md。

## 二、需求盘点（Phase B）

- 逐项映射源码/测试/结果/遗留/建议，约 22 项 VERIFIED_LOCAL、10 项 PRESENT（浏览器级证据依赖历史、本轮未复跑）、1 项 PARTIAL（归档保留缺专测）、1 项 MISSING（自定义随机范围）。
- 严守"存在函数/按钮 ≠ 通过验收"。详见 REQUIREMENT-INVENTORY.md。

## 三、低成本确定性修复（Phase C）

- **D01 已修复**：`lib/feed/parser.ts` JSON 路径移除先于 `limit` 的 `slice(0,500)` 预裁，使 >500 条 JSON Feed 的 `totalParsed`/`truncated` 与 RSS/Atom 及 `docs/RSS.md:36` 一致；补回归测试。
- C01/C02/C03 现状核验：`verify` exit 0、lint 0 警告、i18n 232=232、版本一致、无调试输出/TODO——**无新缺陷可修**（负面结果记录）。
- C04/C05 RSS：仅 D01 一处明确定位、低风险修复；其余深水区（内容身份/网络策略/DB 结构）交后续 Agent。
- 详见 DEFECT-REGISTER.md、TEST-RESULTS.md。

## 四、Q04 真实联网预诊断（Phase D）

- curl 实测：hnrss/github.blog/daringfireball 当日**均不回 ACAO**；cors-dev（反射 Origin）与 cors.tools（`*`）均 200 且回有效 `<rss>`。
- **真实失败点 = 测试断言错配**：`tests/live-feeds.spec.py:54` 要求 READY，而产品对"代理成功且未截断"标 DEGRADED（`feed-service.ts:261`）。属测试设计缺陷，非产品缺陷。
- 未删断言、未放宽门禁、未判 PASS；给出修订建议（LIVE-FEEDS-DIAGNOSTICS.md §5），新增产品侧确定性契约测试固化 DEGRADED 行为。

## 五、复核材料（Phase E）

- C05-EVIDENCE.md：随机财富算法/范围/转换/初始化/持久化/固定/重置/迁移/并发定位 + 新增边界测试；标注待独立复核缺口。
- R08-EVIDENCE.md：解析/导入上限、去重、缺失时间、连续更新、>500（已修）；标注乱序/保留缺专测。
- R11-EVIDENCE.md：URL/私有地址/XML/DTD/消毒/外链/OPML/备份/代理/翻译边界与测试；标注 DNS-rebinding、mXSS、第三方数据面交独立审计。
- 三项均保持"独立复核待办"，本轮不冒充审核通过。

## 六、测试基础设施（Phase F）

- 复跑命令与环境注记（`uv run --with playwright==1.63.0`、`python -I`、WebKit 版本偏斜）整理于 HANDOFF.md §11。
- 故障注入基础设施已存在（feed 429/500/代理不可用/迁移中断在 check_browser 历史三引擎证据；单测层有 proxy 回退/HTTP 错误/取消测试）。
- 历史迁移样本：`feed-services.test.mjs:147` legacy Mini Market 迁移真实断言；区分真实/合成样本，未伪造历史数据。

## 七、性能与视觉基线（Phase G）

- 新鲜产物确认：本轮 main `out/` = 8,469,611 B（较 beta.2 记录 +2 B，无实质增长）。
- 首载/账本热路径沿用 beta.2 已实测基线（PERFORMANCE-BASELINE.md）。
- 视觉：本轮未复跑浏览器截图（无 UI 改动）；历史 11 页×3 视口 VISUAL OK 见 beta.2/RTM.md Q05。

## 八、仓库整理（Phase H）

- 未删历史验收证据、未删兼容代码、未动远端分支/依赖大版本。
- 负面核验：无孤儿调试输出、无失效 TODO；依赖锁一致（版本对齐）。

## 九、交付物（Phase I）

`docs/acceptance/preflight/`：BASELINE、REQUIREMENT-INVENTORY、DEFECT-REGISTER、LIVE-FEEDS-DIAGNOSTICS、C05/R08/R11-EVIDENCE、TEST-RESULTS、PERFORMANCE-BASELINE、REVIEW-QUEUE、HANDOFF、REPORT.zh-CN。

## 十、约束遵守

- 无大规模重构 / 无后端 / 无真实支付 / 无无关功能 / 不改写历史发行 / 不删有效测试 / 不降门禁 / 不伪造评审 / 不将未执行测试记为通过。
- 保留静态前端、RSS/Atom/JSON Feed、随机初始财富、BigInt 账务、IndexedDB、虚拟消费边界、中英界面、历史数据、MPL-2.0。
- 未创建 rc.1/Stable 标签，未改 beta.2 标签/Stable Latest，未宣称 BETA/STABLE_RELEASED。

## 十一、合并与后续（Phase J）

- [预检 PR #68](https://github.com/styayur/fitimart/pull/68) 合并为 `eb337a0`，未修改工作流。
- [部署记录](../v0.2.0/BASELINE.md)显示 Pages 已部署这一提交，站点仍显示 beta.2。此次部署没有创建新发行。
- 后续接续见 HANDOFF.md。
