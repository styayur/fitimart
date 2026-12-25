# Preflight LIVE-FEEDS-DIAGNOSTICS — Q04 真实联网预诊断

目的：定位上一轮 HNRSS 阻断的真实原因，为后续独立 Agent 判断 Q04 关闭方式提供证据。本轮**不将 Q04 改为 PASS、不放宽任何门禁**。

执行方式：本机 `curl` 有界探测（`--max-time` 上限），携带 `Origin: https://styayur.github.io` 以触发 CORS 头回显。时间：2026-12-25（UTC）。未运行完整 Playwright live 脚本（昂贵且触发真实网络），改以"curl 表头/体实测 + 产品源码状态模型"闭合定位，理由见 §4。

## 1. 逐目标观测（curl 实测）

| # | 请求 URL | UTC 日期 | HTTP | ACAO | 携带 Origin | 重定向 | 响应体 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `https://hnrss.org/frontpage` | 2026-12-25 | 200 | **无** | 是 | 无 | `application/xml`，GET 头为 `<rss version="2.0"…>` |
| 2 | `https://github.blog/feed/` | 2026-12-25 | 301 | n/a | 是 | → `https://blog.github.com/feed/` | 见 #3 |
| 3 | `https://blog.github.com/feed/`（#2 目标） | 2026-12-25 | 200 | **无** | 是 | 无 | `application/rss+xml` |
| 4 | `https://daringfireball.net/feeds/json` | 2026-12-25 | 200 | **无** | 是 | 无 | `application/json` |
| 5 | `https://proxy.cors.dev/https://hnrss.org/frontpage` | 2026-12-25 | 200 | `https://styayur.github.io`（反射） | 是 | 无 | GET 返回有效 `<rss>`，**无 x-cors-error** |
| 6 | `https://cors.tools/https://hnrss.org/frontpage` | 2026-12-25 | 200 | `*` | 是 | 无 | GET 返回有效 `<rss>` |

## 2. 六类故障归因

| 类别 | 判定 | 证据 |
| --- | --- | --- |
| 上游不支持 CORS | **成立** | #1/#3/#4 三个真实公开 Feed 均不回 ACAO（携带 Origin 下） |
| 浏览器直连失败 | **推断成立** | 无 ACAO → 浏览器 fetch `mode:cors` 必被阻断；产品 `attempt()` 在 direct 适配器捕获后抛 `code:"CORS"`（proxy-service.ts:233-235） |
| 公共代理不可用 | **不成立（当日）** | #5/#6 两代理均 200 且回 ACAO、GET 返回有效 XML |
| Feed 内容解析失败 | **不成立** | 代理返回体为合法 `<rss 2.0>`，`parseFeed` 可解析（无 DTD/实体） |
| 测试环境故障 | **不成立** | 网络可达、代理可达、证书正常 |
| 产品回退机制缺陷 | **不成立** | 直连失败后 `fetchFeed` 依序试 cors-dev→cors-tools→缓存恢复（proxy-service.ts:288-362），当日应能在 cors-dev 命中成功 |

## 3. 真实失败点：测试断言与产品状态模型不一致

- 产品对"经代理成功取回且未截断"的 feed，状态判为 **DEGRADED**（`feed-service.ts:261`：`degraded = !fromCache && !notModified && (proxyId !== "direct" || truncated)`），`deliveryPath="proxy"`。
- `tests/live-feeds.spec.py:54` 却要求 `badge[data-status="READY"]` 可见。DEGRADED ≠ READY → 断言失败。
- 因此：对 hnrss 这类"上游无 CORS 但代理可回退成功"的 Feed，**产品行为正确、脚本判定错误**。这正是任务描述的"第三方缺 CORS 响应头被当作唯一失败条件"的测试设计问题。

## 4. 本轮为何用 curl 而非全量 Playwright

Q04 关闭争议的核心是"失败是产品缺陷还是外部/测试因素"。该结论只需：(a) 上游是否回 ACAO（curl 表头直接可见）、(b) 代理是否可用（curl 表头+体）、(c) 产品状态模型如何判定（源码可读）。三者本轮均已实证，足以判定"产品回退可用 + 测试断言错配"。完整 Playwright live 跑会重复消耗真实网络且不影响上述判定，故留待后续 Agent 在其门禁窗口执行。

## 5. 给后续独立 Agent 的 Q04 修订建议（不擅自实施）

保留历史失败记录（beta.2/RTM.md Q04 行），并择一或组合：

1. **对齐断言到产品语义**：对已知"无上游 CORS"的公开 Feed（hnrss、github.blog、daringfireball），通过条件从"READY"放宽为"READY 或（DEGRADED 且 `importedCount>0` 且 `deliveryPath='proxy'`）"；对确有 CORS 的 Feed 保留严格 READY 断言以覆盖直连路径。
2. **补一条真·CORS Feed**：引入一个回显 ACAO 的稳定公开 Feed，专门验证 READY（直连成功）路径，使"直连"与"代理回退"两条状态都有独立断言。
3. **失败分类记录**：live 脚本把"上游无 ACAO""代理全不可达""解析失败""超时"分别写入 report，区分外部依赖窗口故障与产品缺陷，避免单一 READY 断言把所有情形压成 FAILED。
4. 本轮已落地的产品侧契约测试：`feed-services.test.mjs` 的 `a feed served via public proxy fallback is DEGRADED by design`，把代理回退=DEGRADED+正常导入固化为确定性证据。

## 6. 约束遵守

- 未删除原门禁、未将 Q04 改为 PASS、未无限等待 HNRSS 恢复、未高频外部请求（每目标一次探测，含 `--max-time` 上限）。
- Q04 最终资格判断保留给后续独立 Agent。
