# Fitimart v0.2.0 — Agora 正式发行验收

**STABLE_RELEASED** · 2026-12-26 UTC。GitHub [Stable Latest](https://github.com/styayur/fitimart/releases/latest) 指向 [v0.2.0 — Agora](https://github.com/styayur/fitimart/releases/tag/v0.2.0)，非草稿、非预发行。[生产站点](https://styayur.github.io/fitimart/) 已部署并通过发布后真实浏览器验收。许可为 MPL-2.0。

## 版本与发行链

| 发行 | PR 与正式提交 | 验收链 |
| --- | --- | --- |
| [v0.2.0-rc.1 — Assurance](https://github.com/styayur/fitimart/releases/tag/v0.2.0-rc.1) | [#69](https://github.com/styayur/fitimart/pull/69) · [22779504dba10b9a8351954a2654110b13b09db6](https://github.com/styayur/fitimart/commit/22779504dba10b9a8351954a2654110b13b09db6) | [PR CI](https://github.com/styayur/fitimart/actions/runs/51900788401)、[main CI](https://github.com/styayur/fitimart/actions/runs/51902494629)、[发行](https://github.com/styayur/fitimart/actions/runs/51903205006)、[Pages](https://github.com/styayur/fitimart/actions/runs/51901468441) |
| [v0.2.0 — Agora](https://github.com/styayur/fitimart/releases/tag/v0.2.0) | [#70](https://github.com/styayur/fitimart/pull/70) · [dd76ffbba0a0c03eaefd2b7d13d39f0f560fa881](https://github.com/styayur/fitimart/commit/dd76ffbba0a0c03eaefd2b7d13d39f0f560fa881) | [PR CI](https://github.com/styayur/fitimart/actions/runs/51906513492)、[main CI](https://github.com/styayur/fitimart/actions/runs/51907301950)、[CodeQL](https://github.com/styayur/fitimart/actions/runs/51907301281)、[发行](https://github.com/styayur/fitimart/actions/runs/51908069508)、[Pages](https://github.com/styayur/fitimart/actions/runs/51907301925) |

[签核快照](evidence/pretag.json) 在创建 Stable 标签之前记录了 [S01–S13](GATE-STATUS.md)。Pages 在 main 合并后自动部署，因此先部署后打标签。公开下载的两个发行包均有 374 个常规文件，校验文件与实际 SHA-256 以及 GitHub 资产记录一致。预打包与发布工作流独立构建，校验值按各自归档记录。

| 公开资产 | SHA-256 |
| --- | --- |
| [RC](https://github.com/styayur/fitimart/releases/download/v0.2.0-rc.1/fitimart-v0.2.0-rc.1-pages.tar.gz) | b4d8d1b73bd7cfa68a7cb3fd4e4c801f12bbc77014848b0a436fe13edf0bf4d9 |
| [Stable](https://github.com/styayur/fitimart/releases/download/v0.2.0/fitimart-v0.2.0-pages.tar.gz) | aeb1c296fcecfd7990b188978f22edf7ab51f679ddb16842146eadb08093340e |

[发行核验清单](RELEASE-CHECKLIST.md) 记录附注标签对象、回退方法与公开校验文件。[历史比对](evidence/history.json) 确认原 alpha、beta 和 RC 发行均保留。没有待关闭的公开 Issue。

## 独立复核与缺陷

[基线](BASELINE.md) 确认 beta.2 包的 463 个条目包含目录。#67 仅补证据，#68 变更超过 500 项的 JSON Feed 计数逻辑，生产当时仍显示 beta.2。沿用已正确实施的修复，独立补测 RSS、Atom、JSON 的原始总数、字节上限和截断规则。

[31 项需求矩阵](RTM.md) 和 [D01–D18 缺陷登记](DEFECT-REGISTER.md) 分列原验收结果、复现、修正及证据。当前无已确认未关闭的 P0、P1、P2 或 P3 产品缺陷。

- C05 修复重置时美元与原子单位混用及差额比较，支持自定义整数范围。确定性分位、固定模式、重启与双页初始化已复测。
- R08 复核默认 200、最高 500、乱序去重、未见优先、取消、分页提示，以及已购条目与收据保留。修复收藏库和快捷搜索的 RSS 详情 404。
- R11 对 URL、DTD、HTML、损坏备份、代理和翻译隐私做[独立安全复核](SECURITY-REVIEW.md)。未向真实内网或敏感目的地请求。
- Q04 保留原 READY 失败与 429 记录。新断言核对真实响应、请求路径、内容、状态、购买和缓存。最近一次[七源验收](https://github.com/styayur/fitimart/actions/runs/51905827549) 导入 110 项，四个代理源为 DEGRADED，三个直连源为 READY。断网有缓存为 STALE，无缓存为 BACKOFF。MyMemory 限流后重试成功，详见[联网报告](LIVE-FEEDS.md)。
- G10 施工自测之外，两位独立 Agent 检查源码、失败样本、回归结果和 Stable 增量。GitHub 检查独立执行。当前规则要求 0 份正式审批，没有冒称其他 GitHub 身份审批。[审计记录](INDEPENDENT-AUDIT.md) 区分各类证据。

## 实测范围

[历史迁移](MIGRATION-RESULTS.md) 覆盖 Mini Market、早期 localStorage、alpha.1、alpha.3、alpha.4、beta.1 和 beta.2。[事务与故障注入](FAULT-INJECTION.md) 包括双页竞争、配额、事务中止、刷新、重置、恢复及无 Web Locks。三个引擎的存储测试各 30 项。Stable main 通过 93 项单测、类型、Lint、构建和浏览器检查。

公开 RC 和 Stable 包在 Chromium、Firefox、WebKit 各自通过 13 组[用户流程](BROWSER-RESULTS.md)。三源压力测试保留 1,400 项，五种视口共 15 组长标题测试无横向溢出。[性能基准](PERFORMANCE.md) 包含 beta.2 与 RC 冷启动及 100 至 10,000 笔订单。Stable 的[持续测试](SOAK-TEST.md) 运行 91.48 秒，完成 31 单、10 个断网恢复周期、21 次收藏操作，重启与新配置恢复一致。五对原生可见性事件另测，未将模拟事件计作原生事件。

[发布后生产验收](PRODUCTION-ACCEPTANCE.md) 用两个独立配置，通过 HTTPS 直连少数派导入 10 项，核对搜索负样本、25 USD 模拟扣款、收据、收藏、归档、刷新、备份、双语、移动端和离线恢复。无页面、控制台或本域 HTTP 错误。25 个静态资源与发行包逐字节一致，设置页仅 Next 构建标识不同。

## 边界和保留项

真实服务是时间点证据，代理和翻译仍受第三方配额约束。浏览器无法排除 DNS 重绑定或代理内部请求风险。未进行人工读屏、真机或无限期运行认证。早期 WebKit 停滞没有足够日志确定每次根因，随后明确复现的迁移前读取问题已修正并通过完整 CI。固定版本的两个 artifact Action 在 Node 24 上成功运行，仍有 Node 20 弃用警告。
