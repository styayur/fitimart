# Preflight C05-EVIDENCE — 随机初始财富复核材料

此表记录 beta.2 预检时的证据和待复核项。后续复核发现，初始化会把整美元换算为原子单位，随机重置却漏了这一步。原测试验证了重置记录，无法证明重置金额的单位正确。修复见 [D04](../v0.2.0/DEFECT-REGISTER.md)。
本轮实跑：`npm test` 83/83、`npm run typecheck` 0、`npm run lint` 0、`npm run verify` exit 0。

## 1. 源码定位

| 关注点 | 位置 | 说明 |
| --- | --- | --- |
| 随机算法 | `lib/money.ts:93-110` `randomInitialCreditAtomic` | 以 log10 在 [6,12) 间取指数，`round(10^exponent)`，返回整数美元（未乘 ATOMIC_FACTOR 的字符串） |
| 默认范围 | `lib/money.ts:9-12` | MIN=1,000,000；MAX=1,000,000,000,000（=DEFAULT_INITIAL_CREDIT）；对应 atomic ×10⁶ |
| 随机源可注入 | 参数 `random: () => number = Math.random` | 可测；越界/非有限值 `draw<0 || draw>=1 || !isFinite` 抛 "Invalid random source" |
| 精确金额转换 | `lib/money.ts:4-5,116-150` | BigInt 原子单位、6 位小数、无浮点损失 |
| 首次初始化 | `lib/storage.ts:61`（默认 `initialWealthMode:"random"`）；`createNewWalletMarketplaceState` | 新钱包一次性抽取 |
| 持久化 | `lib/storage.ts`（schema v2、字段级写入） | 抽取结果随钱包落盘 |
| 固定模式 | `lib/services/wallet-service.ts:12-18,87`；`settings-panel.tsx:113-114` | random/fixed 切换；fixed 接受单一额度输入 |
| 重置逻辑 | `lib/storage.ts:100`（`initialWealthMode!=="random"` 直接返回）、`resetWalletToInitial` | random 模式重置重抽；记录 previous/next |
| 迁移逻辑 | `lib/storage.ts:225-293` `normalizeMarketplaceState`；`legacyState` | 旧数据（无 mode/credits）迁移为 fixed，保留旧余额，不重抽 |
| 并发初始化 | `lib/storage.ts`（`navigator.locks` 初始化锁，见 beta.2/RTM.md C03） | 单一持久态 |

## 2. 关键不变量（源码可证）

- I1 随机仅在新钱包初始化时抽一次；已存在钱包不会被重抽（`storage.ts:100` 早退 + 迁移保留）。
- I2 输出为 [1e6, 1e12] 闭区间内整数美元，且 atomic 末 6 位为 `000000`（整数美元）。
- I3 log 均匀：每个数量级近似等概率（分桶测试）。
- I4 非法随机源被拒绝（越界/非有限）。
- I5 迁移的旧钱包转 fixed、保留原余额、不重抽。
- I6 显式重置保留历史并记录 ADJUSTMENT（previous/next）。

## 3. 已执行测试与结果

| 测试 | 文件:行 | 断言 | 结果 |
| --- | --- | --- | --- |
| 范围/整数/atomic 末位（200 次） | `wallet-storage.test.mjs:52` | I2 | pass |
| log 均匀分布（6000 次） | `wallet-storage.test.mjs:68` | I3 | pass |
| 新钱包只抽一次、旧钱包不重抽 | `wallet-storage.test.mjs:80` | I1 | pass |
| random 模式重置重抽并记录 | `wallet-storage.test.mjs:98` | I6 | pass |
| 迁移保留旧余额、转 fixed | `wallet-storage.test.mjs:87-95`、`feed-services.test.mjs:147` | I5 | pass |
| 固定模式改额度不覆盖已有钱包 | `wallet-storage.test.mjs:7` | I1 侧面 | pass |
| **随机源越界/非有限拒绝**（新增） | `wallet-storage.test.mjs`（E01） | I4 | pass |
| **固定源确定性 + draw=0 命中 MIN + 近上限**（新增） | `wallet-storage.test.mjs`（E01） | 确定性/边界 | pass |

## 4. 本轮补充的确定性边界（对应任务 E01 清单）

- 最小值：`randomInitialCreditAtomic(() => 0)` 断言恰等于 `MIN_RANDOM_INITIAL_CREDIT`。✅ 新增
- 最大值附近：`(()=>0.999999)` 断言落在 (9e11, 1e12]。✅ 新增
- 非法范围：`-0.1, 1, 1.5, ±Infinity, NaN` 均抛 "Invalid random source"。✅ 新增
- 固定模式：见 `wallet-storage.test.mjs:7`（既有）。
- 刷新不重新抽取：见 `wallet-storage.test.mjs:80`（既有，I1）。
- 旧余额保留：见迁移测试（既有，I5）。

## 5. 待独立复核的缺口（诚实标注）

- 浏览器端真实"新建钱包→随机额度→刷新仍在"端到端仅历史 report 佐证，本轮未复跑 test:browser。
- `navigator.locks` 并发锁的浏览器级证据依赖历史三引擎 report（beta.2/RTM.md C03）；本轮为 Node 单测并发等价断言。
- "自定义随机范围"无实现（见 DEFECT-REGISTER D03），是否属需求缺口由后续 Agent 裁定。
