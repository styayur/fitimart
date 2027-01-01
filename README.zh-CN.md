# Fitimart

[v0.3.0 — Axiology](CHANGELOG.md) · [架构设计](docs/ARCHITECTURE.md)

在商城、画廊和目录间切换，浏览原创作品与公开订阅，模拟结算后在本地整理收藏。菜单中的**平行市场**支持独立钱包与定价。**实验室**提供可选的选择实验，详见[研究工具包](research/README.md)。

[English](README.md) · [在线演示](https://styayur.github.io/fitimart/) · [路线图](https://github.com/styayur/fitimart/issues/25) · [备份与恢复](docs/STORAGE.md)

**Fitimart 仅为模拟。** 它不处理真实资金，不销售真实服务访问权，不创建加密货币，也不授予资产所有权。公共订阅源、CORS 代理和机器翻译均为第三方尽力而为服务，其可用性、限制与隐私政策分别适用。

![Axiology 商城](docs/acceptance/v0.3.0/desktop.png)

## 快速体验

1. 浏览**市场**，或打开**信息来源**，添加一个公开 RSS、Atom 或 JSON Feed。
2. 查看导入条目、来源信息、源语言与可选机器翻译。
3. 在尚未拥有且未加入购物袋的商品详情页选择**立即购买**，或将多个商品加入购物袋后模拟结算。
4. 查看精确收据、收藏库、钱包活动、语言偏好和经济设置。

新钱包会获得一个**介于 1,000,000 到 1,000,000,000,000 USD 之间的随机模拟余额**，采用对数均匀分布，使各财富数量级具有相同抽取概率。该金额以六位小数原子单位中的精确整数持久化，刷新、切换语言或升级版本都不会重新抽取。可设置固定初始额度或自定义整数美元范围。重置前先保存设置，单独保存设置不会更改余额。重置当前钱包是独立的显式操作，并会记录调整前后余额。

## 模拟边界

- 余额、订单、收据、补充与支持记录全部为本地模拟数据。
- 不接入真实支付、金融账户、资产权益或真实服务权限。
- 切换显示货币不会兑换余额，也不会虚构汇率。
- 导入内容的所有权仍归原发布者。模拟通行证不会解锁付费内容或真实服务。
- 刷新时若直连失败，应用可能将订阅地址发给已启用的代理，默认使用 cors.dev。自动刷新也可能触发代理请求，请只订阅公开内容。
- MyMemory 会收到待翻译的文本。在**设置**中开启自动翻译后，查看条目就可能发送文本，无需再次点击。

## 本地开发

使用 Node.js 24（与 CI 一致）：

```powershell
git clone https://github.com/styayur/fitimart.git
cd fitimart
npm ci
npm run dev
```

在本地核对版本，运行单元测试，检查类型和代码规范，最后构建项目。

```powershell
npm run check:version
npm test
npm run typecheck
npm run lint
npm run build
```

也可以用一条命令完成这五项检查。

```powershell
npm run verify
```

浏览器验收（需要 Playwright）：

```powershell
python -m pip install -r scripts/requirements-browser.txt
python -m playwright install chromium
npm run test:browser
```

真实服务验收与确定性 fixture 测试分开运行：

```powershell
npm run test:live
```

该脚本会测试多个独立公共订阅源、两个公共代理端点、RSS/Atom/JSON Feed 导入、RSS 商品进入市场，以及一次真实 MyMemory 翻译。结果会随第三方可用性和额度变化。

### GitHub Pages 子路径

静态导出目录为 `out/`，本地预览：

```powershell
npm run build
npm start
```

带子路径预览：

```powershell
$env:NEXT_PUBLIC_BASE_PATH = "/fitimart"
npm run build
npm start
```

推送到 `main` 后由 Pages 工作流部署。正式地址：<https://styayur.github.io/fitimart/>。

## 架构

详见 [架构说明](docs/ARCHITECTURE.md)、[RSS 指南](docs/RSS.md)、[代理说明](docs/PROXY-PROVIDERS.md)、[翻译说明](docs/TRANSLATION.md)、[货币规范](docs/ECONOMY.md) 和 [迁移报告](docs/MIGRATION.md)。

## 数据、隐私与迁移

- 当前数据保存在 IndexedDB 的 `fitimart.market`，旧键 `fitimart-marketplace-v2` 保留为迁移来源。
- 旧键 `mini-market-demo-v1` 会被安全读取并迁移，余额、订单、交易、收藏、关注概念、收藏库、自建概念和支持记录不会被重置。
- 订阅和已导入条目保存在市场数据库中。原始响应和译文分别缓存在独立的 IndexedDB 数据库中。
- URL 检查会阻止凭据、非 HTTP(S) 协议、localhost、私有与内部地址字面量。
- 导入 HTML 会在渲染前转换为纯文本，绝不注入外部 HTML。
- 重置或降级前，请在**设置**中导出备份并妥善保管。备份包含所有平行市场和个人图片，不含已读标记和缓存。单独导出的市场配置无法恢复订单或订阅。
- 请在独立的浏览器配置中试着恢复备份。清除全部站点数据也可能删除同源的其他应用数据。这里没有账户或跨设备同步功能。

## 已知限制

- 公共代理与 MyMemory 不保证可用性、延迟、额度或语言覆盖。
- 浏览器端无法彻底解决 DNS rebinding；请勿订阅私有端点。
- 订阅刷新仅在用户操作或标签页可见时运行。
- 刷新默认最多导入 200 个不同条目，保留已导入内容。健康详情分别显示本地截断和源端分页。
- 界面目前提供英文与简体中文；内容翻译受 MyMemory 支持范围限制。
- 跨标签页状态同步在支持 BroadcastChannel 的浏览器中可用；没有后端结算权威或真实权益交付。
- 真实服务验收仅为特定时间点的观察结果，不构成服务承诺。

## 参与与安全

请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [SECURITY.md](SECURITY.md)。安全问题请私下报告；不要在公共代理请求中放入 API 密钥、私有订阅 URL 或个人信息。

已发布版本见[变更记录](CHANGELOG.md)。

## 许可证

[Mozilla Public License 2.0](LICENSE)。第三方名称、订阅源及其内容仍受各自权利人与条款约束。

[指定应用文件的 AGPL 许可选项](APPLICATION-LICENSE.md)
