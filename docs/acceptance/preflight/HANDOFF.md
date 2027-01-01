# Fitimart 0.2.0-beta.2 至 RC.1 的测试记录

本文记录 beta.2 发布后、准备 RC.1 时的代码基准、测试结果和当时尚未解决的问题。各项状态均以记录时为准。[后续发行记录](https://github.com/styayur/fitimart/releases)

<a id="1-当前真实-main-sha"></a>

## 1. 测试基准

- 起始 main（测试基准）：`63c7d8dead3f8f73c2b291647a30950156ff3c67`（本地=远端，工作树干净）。
- `v0.2.0-beta.2` 标签提交：`017c242363dbce3d561cba568057eef51ad45f26`。
- beta.2 标签→`63c7d8d` 仅 `docs/acceptance/beta.2/RTM.md` 变化（无产品行为差）。

<a id="2-当前版本与发行身份"></a>

## 2. 当时的版本与发行状态

- 版本：`0.2.0-beta.2`（package.json / package-lock.json / `lib/version.ts` / CHANGELOG 四处一致）。
- Release：`v0.2.0-beta.2` 为 **prerelease**，published 2026-12-24T23:57:42Z，资产 pages.tar.gz(+.sha256)。
- Pages run 51691169002 success；当时的 [Pages 站点](https://styayur.github.io/fitimart/) 展示 beta.2。
- 当时**未**创建 rc.1/Stable 标签，未改 beta.2 标签，未改 Stable Latest。

## 3. 本轮修改与修复

| 文件 | 变更 |
| --- | --- |
| `lib/feed/parser.ts` | 修复 D01：移除 `parseJsonFeed` 中先于 `limit` 的 `slice(0,500)`，使 >500 条 JSON Feed 的 `totalParsed`/`truncated` 与 RSS/Atom 及 `docs/RSS.md:36` 契约一致 |
| `tests/feed-parse-limits.test.mjs` | 新增 `bigJson(600)` ceiling/default 下 `totalParsed===600`、`truncated===true` 回归 |
| `tests/feed-services.test.mjs` | 新增"代理回退 feed = DEGRADED（by design）+ 正常导入"确定性测试 |
| `tests/wallet-storage.test.mjs` | 新增随机源越界/非有限拒绝、固定源确定性与 draw=0 命中 MIN、近上限断言（E01） |
| `docs/acceptance/preflight/*` | 预发布测试记录（12 份文档） |

未改：产品行为面除 D01 外无其他源码改动；未动 package.json/scripts/CI/依赖；未动任何已发布标签或 Release 资产。

## 4. 已执行的测试

- `npm test` 83/83 pass；`npm run typecheck` exit 0；`npm run lint` exit 0（无警告）；`npm run check:version` 一致；`npm run build` 静态导出成功；`npm run verify` **exit 0**。
- i18n en/zh 键位解析比对：232=232。
- 有界真实联网 curl 诊断（见 LIVE-FEEDS-DIAGNOSTICS.md）。

## 5. 可直接复用的证据

- 本目录：BASELINE / REQUIREMENT-INVENTORY / DEFECT-REGISTER / LIVE-FEEDS-DIAGNOSTICS / C05/R08/R11-EVIDENCE / TEST-RESULTS / PERFORMANCE-BASELINE / REVIEW-QUEUE。
- 历史原始证据：`docs/evidence/{offline-browser.json,pages-subpath.json,beta.2-performance.md,live-feeds.json,purchase-celebration.png}`；三引擎 report 在 CI 产物 `work/dependency-browser/`。
- [beta.2 矩阵](../beta.2/RTM.md)适用于第 1 节的起始提交。此后 [#68](https://github.com/styayur/fitimart/pull/68) 修改了第 3 节所述的计数逻辑，验证这一改动应查阅[预检测试结果](TEST-RESULTS.md)。

## 6. 未完成的需求

- C05、R08、R11 的**独立复核**（材料已备，尚无独立结论）。
- Q04 真实联网验收的最终关闭（见 §8）。
- "自定义随机范围" MISSING 的取舍（见 REVIEW-QUEUE P2-1）。
- 归档"本次缺项不删"、乱序条目、请求取消传播等缺单列确定性测试（PARTIAL）。
- G10 独立复审（外部审核，未获得）。

## 7. 待独立复核事项

见 REVIEW-QUEUE.md：P0（DNS-rebinding/消毒 mXSS/备份充分性/第三方数据面）、P1（Q04、C05、R08、R11、跨标签/迁移浏览器证据、G10）、P2（compact/quick-buy/精确复制/键盘/移动端/视觉未复跑）、P3（术语抽检、可选专测）。

## 8. Q04 真实诊断结果（要点）

- 当日实测：hnrss/github.blog/daringfireball 上游均**不回 ACAO**；两个公共代理（cors-dev 反射 Origin、cors.tools 回 `*`）均 200 且回有效 `<rss>`。
- 直连失败后，应用按配置尝试已启用的代理，再尝试缓存。诊断分别探测了 cors.dev 与 cors.tools，后者默认关闭。
- 真实失败点：`tests/live-feeds.spec.py:54` 断言 READY，而产品对"代理成功且未截断"标 **DEGRADED**（`feed-service.ts:261`）→ **测试设计缺陷，非产品缺陷**。
- 本轮未删断言、未放宽门禁、未判 PASS。关闭方式与建议见 LIVE-FEEDS-DIAGNOSTICS.md §5。

## 9. 已知产品缺陷

- D01（已修复，回归测试通过）。
- D03（自定义随机范围 MISSING，属需求缺口，未修复）。
- D02（live 脚本断言错配，产品侧无缺陷，脚本待后续修订）。
- 无本轮新引入缺陷；无 console/TODO 残留；lint/type 全清。

<a id="10-推荐优先施工顺序rc1--assurance"></a>

## 10. RC.1 前的建议顺序

1. P0 安全复核（尤其 DNS-rebinding 与消毒浏览器验证）→ 决定 RC 是否需收紧 URL/消毒。
2. Q04 关闭（P1-1）：按建议修订 live 脚本 + 跑一次真实浏览器，绑定 SHA 记录。
3. 复跑 test:browser 三引擎 + a11y + visual，刷新 RC 基线（P1-5/P2）。
4. C05/R08/R11 独立判定，落 G01 逐项 VERIFIED。
5. D03 取舍决策（补 or 改述）→ 影响 RC 需求清单。
6. G10 独立复审获取。

## 11. 后续测试运行命令

```sh
# 在对应版本的仓库根目录运行，使用该版本要求的 Node.js。
npm run verify          # 确定性全链
npm run verify:full     # verify + 浏览器（CI 口径）

# 浏览器验收（本机 pip 受 PEP668 拦截；CI 固定 1.63.0）
npm run build
FITIMART_BROWSER=chromium uv run --with playwright==1.63.0 python -I scripts/check_browser.py
#   firefox / webkit 各一轮；webkit 须先 python -m playwright install webkit
uv run --with playwright==1.63.0 python -I scripts/check_a11y.py
uv run --with playwright==1.63.0 python -I scripts/check_visual.py

# 真实联网（Q04，谨慎、有界）
npm run test:live
```

## 12. RC 与 Stable 发行前仍需完成的门禁

- G01：所有必需需求达 VERIFIED_EXISTING / IMPLEMENTED_VERIFIED（当时 C05、R08、R11、Q04 仍待复核）。
- G10 要求独立的外部审核，实施者不能代为确认。
- Q04：真实联网验收按修订后脚本闭合并绑定 RC SHA。
- 三引擎离线浏览器验收、a11y、visual、perf 对比在 RC 树上重跑并绑定证据。
- 发行身份：RC/Stable 走 tag→release 工作流（main 祖先校验），Pages 上线复验；不可变标签、勿改写历史发行。
- 约束：不 force-push、不降门禁、不将未执行测试记为 PASS。

## 状态口径提示

当时记录的 **ASSURANCE_PREFLIGHT_READY** 表示低风险问题已处理、材料已整理、PR 已合并。仍有缺陷待处理，发行资格尚未确认。详见 [预检报告](REPORT.zh-CN.md)。
