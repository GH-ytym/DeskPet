# 咫尺 0.3.0-preview.5 · 和线团玩

[互动短片](demo/deskpet-play.mp4) · [体验指南](windows-guide.md) · [窗边小窝的设计](interface.md)

## 不打开面板就可以做什么

| 鼠标操作 | 线团的回应 |
| --- | --- |
| 轻点脸、身体上部 | 眨眼，抬爪打招呼 |
| 戳肚子 | 先稍微蹲下，再举起两只爪子向上弹 |
| 连点三下 | 在原地转一整圈 |
| 在额头从左到右再划回来，不按鼠标 | 眯眼蹭手、摆尾、冒出爱心。按住移走仍是拖拽 |
| 拖动毛线球 | 转头看球。甩球与点停的规则不变 |
| 右键线团 | 玩一局扑蝶。每只可轻点，也可以拖着逗它，松手后扑向落点，三只集满三朵花 |
| 暂时不操作 | 看球、伸懒腰、蜷起打盹，时长有变化。专注时只休息 |

扑蝶也可从小窝的「一起扑蝶」开始。上方提示条可以退出；一只蝴蝶 20 秒没有操作会收起。需要让位时直接结束，不要求用户完成。只在当前客户端演出，不发送摸头事件、分数、坐标或礼物，不计算七日灯，不写入备忘。没有开机养成任务。配对后，只有线团在的一侧能玩。开启系统减少动效时用静态姿势和花朵提示替代转圈、跳跃与位移。

## 交互依据和实现

对照 [VPet](https://github.com/LorisYounger/VPet/tree/dfd3f9f277fdde040f467b147d9f6f6f5e851f41) 的[触摸区与鼠标往返检测](https://github.com/LorisYounger/VPet/blob/dfd3f9f277fdde040f467b147d9f6f6f5e851f41/VPet-Simulator.Core/Display/Main.xaml.cs#L212)、[头部与身体动作](https://github.com/LorisYounger/VPet/blob/dfd3f9f277fdde040f467b147d9f6f6f5e851f41/VPet-Simulator.Core/Display/MainDisplay.cs#L158)、[空闲调度](https://github.com/LorisYounger/VPet/blob/dfd3f9f277fdde040f467b147d9f6f6f5e851f41/VPet-Simulator.Core/Display/MainLogic.cs#L541)。这里沿用原模型和既有窗口，不引入对方的角色、动作帧、音频或代码。

主要文件位于 `apps/desktop/src/renderer/`：

- `play-motion.ts`：手势阈值、短时连点、空闲动作时序、落点和扑跳曲线。使用单调时钟，不持久化鼠标轨迹。
- `butterfly.ts`：蝴蝶插图、捕获与释放、每轮目标和进度；仅蝴蝶及退出条新增命中区。没有覆盖整张桌面的透明接收层。
- `companion.ts`：将注视、歪头、睁闭眼、手腕和尾巴动作叠加到 Three.js 骨骼。没有重导 GLB。
- `stage.ts`：让输入、礼物、球和小游戏共享现有渲染循环。扑跳只改变屏幕表现，不提交 place。隐藏、切换房间、改变窗口宽度、球与礼物开始运动时退出游戏。

## 本机验证

- `npm run check`；`npm test` 60/60，含连续抚摸与抖动、点击组合、睡醒打断、左右两端和狭窄窗口的落点测试。
- `npm run test:play`：Edge 实际加载本版渲染器，隔离接口模拟未配对状态，测试拖动、三次扑蝶、回到原位、取消捕获、隐藏、专注、超时、减少动效和传球抢占。检查无发件或存档调用。短片使用同样的本机舞台和自动鼠标输入，按可控时间采帧，另加指针、底色与字幕，1120 × 780、20 fps、14.55 秒，无声。不是系统桌面录屏。
- `npm run test:layout`：61 个布局状态通过；`npm run test:stage` 舞台、缺图兜底和星轨回归通过。
- 开发版和 Windows 目录版运行 desktop、window：配对后 A 玩扑蝶、B 无蝴蝶与入口，退出后七日灯仍为零；另验球、分享、专注、重连和 100% / 150% 缩放模拟输入。开发版 care-form 授权回归通过。
- 归档逐项校验 95 个文件。分发 ZIP 经 test:portable 在含中文和空格的路径解压，Trial.cmd 双开、关一窗保活、两窗均退出后释放服务通过。SHA-256：`69fdc9fcdc108371521b8c95f844bb79d4689c5f8bd886bbddb8f3a2adf81eab`。

以上为单机验证，不替代后置的[物理双机验收](device-acceptance.md)。
