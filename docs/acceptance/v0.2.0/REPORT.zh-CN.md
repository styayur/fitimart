# Fitimart 0.2.0 验收记录

**RELEASE_CANDIDATE_READY**。此记录对应 Stable 提名时点。[RC](https://github.com/styayur/fitimart/releases/tag/v0.2.0-rc.1) 已公开，Stable 尚待其自身的合并、标签和生产验收。

[基线](BASELINE.md) 确认 beta.2 的 463 个归档条目含目录，常规文件为 374 个。#67 仅补证据，#68 修正超过 500 条时的 JSON Feed 计数，因此部署与标签存在行为差异。保留原有修复并补测三个格式。详见 [31 项追踪表](RTM.md)、[缺陷记录](DEFECT-REGISTER.md) 和 [S01–S13](GATE-STATUS.md)。

- C05 修正美元与原子单位换算、重置差额、范围校验及初始化互斥。历史样本与三浏览器结果见[迁移记录](MIGRATION-RESULTS.md)。
- R08 复核乱序、去重、缺失时间、本地截断、源端分页与已购留存。R11 复核不可信文件、URL、渲染与代理数据边界，详见[安全记录](SECURITY-REVIEW.md)。
- Q04 保留初次 429，后续在真实浏览器核对直连、代理、购买、缓存与失败。见[联网证据](LIVE-FEEDS.md)。
- G10 有两位独立 Agent 的[复核记录](INDEPENDENT-AUDIT.md)。施工自测、GitHub 自动检查和不同身份的正式审批分开记录。仓库要求 0 份正式审批，本轮未取得其他身份审批。
- [故障注入](FAULT-INJECTION.md)、[公开包三浏览器](BROWSER-RESULTS.md)、[性能](PERFORMANCE.md)和[持续测试](SOAK-TEST.md) 均保留原始结果。RC 完成 31 单、10 个断网恢复周期和 5 对原生可见性切换。短期堆内存变化无法证明长期无泄漏。
- [发行记录](RELEASE-CHECKLIST.md) 含 PR、提交、Actions、标签和摘要。[生产验收](PRODUCTION-ACCEPTANCE.md) 核对部署行为和资源字节。

没有确认仍未修复的 P0 至 P3 产品缺陷。已知限制包括公共代理、翻译配额、浏览器对 DNS 重绑定的防护能力和本地存储容量。自动化检查不能代替真实设备或人工读屏验收。发布工作流中两项固定版本的 artifact Action 仍报告 Node 20 运行时弃用提示，运行器实际使用 Node 24。
