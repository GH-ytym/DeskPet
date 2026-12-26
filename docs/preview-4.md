# 咫尺 0.3.0-preview.4 · 窗边小窝

Windows x64 · 团队体验版。基于 feature/mj，参考主线 a2be2dc。请使用本分支配套的服务和客户端，两套协议不互通。[设计取舍](interface.md) · [体验步骤](windows-guide.md)

## 两个可以试的操作

1. 选「关怀」，写「明天去看展」。选 20:00，切到小窝再回关怀，时刻应保留。改成「明天或后天去看展」，原先推断的时间应撤回。没有点确认，不会新增备忘。
2. 两个测试档案配对后送一次红薯，再回小窝看最右边的灯。点开是今天的收发。再选没有记录的日期，不显示其他天的内容。这里的灯不计私人备忘、碰爪或在线时长。

<img src="screenshots/date-only.png" width="360" alt="只写日期时的两个候选时刻"> <img src="screenshots/day-replay.png" width="360" alt="近七天选中周六的收发回顾">

上图是浏览器布局测试的固定样例，非真实用户数据。

## 验证范围

- `npm run check` 通过；`npm test` 56/56，含周末、跨年、冲突、过去时刻和无时刻不自动补全。
- `npm run test:layout` 61/61：560 × 680 下 23 个状态，400 × 625、320 × 540 各 19 个。包括灯串顺序、鼠标和键盘选灯、按日收起、日期候选、草稿改写与手动时间保护。
- 开发版及 Windows 打包目录版分别运行 desktop、care-form、window 回归。真实回环 WebSocket、Electron 两档案通过配对、碰爪、甩球、分食、收件亮灯、按天回看、改期、断线重连、明信片与解绑；选区授权与 100% / 150% 缩放的模拟输入通过。首次打包测试的自动甩球超时，服务端未收到投球；复测用 CDP 指定 51 ms 轨迹，验证固定手势可完成，未调整实际产品的速度阈值，不代表物理甩动稳定性。
- `npm run package:win` 和 archive-win 归档校验 95 项。对分发 ZIP 跑 `npm run test:portable -- ../DeskPet-0.3.0-preview.4-Windows-x64.zip`，中文路径 Trial.cmd 双开、两次关闭与服务退出通过。SHA-256：`98166c95c17646829bf08ab7c8ae803a6ea061c2e3ac8b4d17bee2f33f9b725a`。
- `npm run design:window` 输出 [初见、开花两张稿](screenshots/window-design.png)。Edge 已渲染，插件经本地模拟 API 检查出 2 个顶层画框、39 个文字节点、10 组操作与导航图层。Figma Starter 接口额度不足，没有在云端写入图层或验证桌面插件的实际渲染。
- [双机联调和签核](device-acceptance.md)仍后置。
