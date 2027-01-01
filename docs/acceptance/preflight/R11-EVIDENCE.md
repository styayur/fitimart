# Preflight R11-EVIDENCE — 安全与隐私边界复核材料

性质：**供独立复核的证据包**，不等同 R11 通过验收，也不宣称独立审计通过。本轮仅整理边界与既有测试覆盖，并执行确定性安全测试。

## 1. 边界清单 → 源码定位 → 测试

| 边界 | 位置 | 行为 | 测试 |
| --- | --- | --- | --- |
| URL 方案限制 | `lib/feed/url.ts:43-52` `assertSafeFeedUrl` | 仅 http/https，否则 INVALID_URL/BLOCKED_URL | `feed-services.test.mjs:57` |
| 凭证禁止 | `url.ts:53-55` | URL 中含 username 或 password → BLOCKED_URL。查询参数中的令牌不会被这项检查识别，请勿提交带密钥的地址 | 同上 |
| 私有/内网/回环地址 | `url.ts:17-41,56-68` | localhost/.local/.internal/.home.arpa、私有 IPv4/IPv6、链路本地、端口 0 全阻断 | 同上 |
| XML DTD/实体拒绝 | `parser.ts:260-262`、`opml.ts:129-131` | 含 `<!doctype`/`<!entity`（CDATA 剥离后）→ 拒绝 | `feed-services.test.mjs:45`（DTD 由 INVALID 覆盖）、OPML 见 `feed-discovery-opml.test.mjs` |
| XML 良构校验 | `parser.ts:263` `XMLValidator.validate` | 非良构 → INVALID_XML | `feed-services.test.mjs:45` |
| HTML 消毒 | `sanitize.ts` | DOMParser 删危险元素/属性、渲染为纯文本；SSR 回退保守去标签 | `feed-services.test.mjs:51` |
| 响应大小上限 | `proxy-service.ts:96-128` `readWithLimit` | 流式 6 MiB 上限，超限 OVERSIZED | `feed-parse-limits` / proxy 断言 |
| 外部链接安全 | `url.ts:86-97` `safeHttpUrl` | 仅允许 http/https，含用户名或密码、命中受限主机规则的链接会被丢弃 | `feed-services.test.mjs:57` |
| OPML 导入 | `opml.ts` | 2 MiB/200 feeds 上限、逐 URL `assertSafeFeedUrl`、无网络解析、去重、拒绝项带原因 | `feed-discovery-opml.test.mjs` |
| 备份导入 | `storage.ts:336-348,468-485` | `validateState` 校验 schema v2、atomic 金额合法、mode 枚举、字段类型；损坏则保留原数据 | `wallet-storage.test.mjs:41`（export/import 往返） |
| 公共代理隐私 | `proxy-service.ts:22-49` | 适配器含 `privacyUrl`/`limits`/数据留存说明；仅 https；`credentials:"omit"`、`referrerPolicy:"no-referrer"` | `feed-services.test.mjs:98`（回退链） |
| 翻译服务 | `lib/translation/translation-service.ts` | 合并窗口/并发上限/超长拒绝/失败回退原文 | `translation-service.test.mjs` |

## 2. 本轮实测

- `npm test` 83/83：含 URL 拒绝、XML/JSON 畸形、HTML 消毒（script/onerror/img/form/secret 全剥离）、代理回退与缓存恢复、备份往返。
- 本轮代码走查未发现可低成本修复的明确安全缺陷（见 DEFECT-REGISTER 负面结果）。

## 3. 未触及 / 交后续独立审计

- 真实私人网络/内网服务：本轮**未访问**，也不应访问。`assertSafeFeedUrl` 的私有地址判定为静态字符串/字面量 IP 判定，未做 DNS 解析后的 IP 复核 → 存在 **DNS 重绑定 / 域名解析到内网 IP** 的理论面（浏览器端由 CORS/网络栈部分缓解，但值得独立评估）。列为 REVIEW_REQUIRED，不自行宣布通过。
- fast-xml-parser 版本相关的安全公告：本轮未做 CVE 扫描专项，依赖安全审计由 CI `npm audit` 与后续 Agent 覆盖。
- 第三方代理与 MyMemory 的数据外泄面（内容经第三方）：产品已在适配器文案披露，但"是否默认启用、用户知情同意流"属产品策略，交后续独立复核。
- HTML 消毒的 mXSS / 变异绕过：当前"渲染为纯文本、永不注入 HTML"是主防线；建议独立 Agent 以真实浏览器验证 DOMParser 分支无脚本执行面。
