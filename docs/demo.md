# 咫尺 · 演示

[桌宠与关怀 Agent](demo/deskpet-story.mp4) · [一分钟版](demo/deskpet-tour.mp4) · [30 秒双窗版](demo/deskpet-30s.mp4)

## RC3 · 桌宠与关怀 Agent

这段视频使用 Windows 打包版的两个测试窗口。约 0–20 秒展示抚摸、拎起与扑蝶；20–50 秒传球、专注收件和碰爪；50–66 秒是同次录制的四张关怀步骤截图；66–82 秒是星结好运、反向传球和空窝送食盒的连续双窗片段。结尾展示明信片、启动器和未生成邀请码的配对页。不是双机同框录像。

演示脚本在小雨的窗口选中「阿禾下周三面试，前一天晚上八点提醒我」，对原生确认框只接受与这段合成输入完全匹配的提示。通过真实 IPC 请求本机 Ollama，由 Qwen2.5 7B 摘录候选、本机规则核验日期。为演示到期流程，脚本在表单中将提醒改到当天接下来的整分钟，保留事件日，勾选伙伴关怀并保存。实际等待后点击建议；剪辑省略等待，不改时钟或数据库。确认前检查没有发件，确认后检查阿禾只收到星结礼物、档案没有测试备忘原文。

```powershell
# 使用下文的 FFmpeg 配置；要求本机已有 Ollama 与 qwen2.5:7b，不会下载权重
npm run package:win
$env:PACKAGED='1'
node scripts/capture-demo.mjs --story
```

使用独立 Ollama 回环端口，禁用云端，结束后关闭这次启动的实例。请在本地时间 08:00–21:55 之间开始，留出预热、录制和到期时间。主屏可用区域至少 1120 × 680，缩放 100%。如模型不可用、候选不可靠、没有到期或投递错误，录制失败，不使用预设结果代替。输出 `release/DeskPet-story.mp4`。已有完整的本次采集目录时，可用 `node scripts/render-story.mjs .data/demo-实际编号` 重新剪辑，不引用旧版视频。

## 团队离线体验手册

在干净的 `feature/mj` 已提交版本上，准备同一版 `release/DeskPet.manifest.json`、仓库外同级目录的 `DeskPet-版本-Windows-x64.zip` 与 `.zip.sha256`，以及用 `npm run design:window` 生成的 `release/DeskPet-Window/` 内七个文件（直接压成 `DeskPet-版本-design.zip`，不套目录）。用 Python 3.11+ 运行 `python scripts/delivery/assemble.py`。工具逐项核对 Windows 清单、包内说明、设计预览与源码快照，不覆盖已有交付目录。

复制整个 `DeskPet-delivery-版本` 文件夹给队友，双击其中的 `START-HERE.html`。页面使用相对路径，本地播放，切勿只复制 HTML。先校验文件，再分别复制 `review/` 的两份空表做私网和 WSS 实测。校验清单是交付时的文件快照，不是签名或双机通过证明。

## RC2 · 一分钟版

完整版来自 Windows 目录版 0.3.0-rc.2，时长 59 秒。使用两个本机测试档案。片头是小窝截图；第 3 秒起为连续轻抚、拎起放下、转圈和扑蝶的桌角实录；第 20 秒起为下面的双窗段落；最后 9 秒展示该档案中实际填写提醒、打开七日明信片的两幅界面截图，以及独立启动器首页。无声、无外部素材。所有输入使用 Playwright 自动操作，只采集本次运行的应用窗口。

```powershell
# 生成完整短片，使用下方相同的 FFmpeg 环境。
npm run demo:record -- --tour
```

使用打包版时先执行 `npm run package:win`，再设置 `$env:PACKAGED='1'`。仅目录版在结尾展示图形启动器；源码版省略这一屏。完整片段输出到 `release/DeskPet-tour.mp4`。剪辑时间由采集时间戳决定，重新录制时总时长略有变化。仅改后期时，依次对同一份完整采集目录执行 `node scripts/render-demo.mjs .data/demo-实际编号` 和 `node scripts/demo-tour.mjs .data/demo-实际编号`。

## 30 秒双窗：大的那一半，留给你

[播放或下载 MP4](demo/deskpet-30s.mp4) · [体验说明](windows-guide.md) · [双机记录表](device-acceptance.md)

[![分食演示](screenshots/split-demo.png)](demo/deskpet-30s.mp4)

这是**同一台电脑上的两个真实 Electron 客户端**，使用两个隔离档案、同一个本地 WebSocket 服务和临时 SQLite 数据库。只采集这两个应用的舞台，后期加背景、字幕、分界线并排合成。没有采集用户桌面、配对过程、键盘内容或系统声音。不是两台电脑同框拍摄，也不能用它判断跨机延迟。

## 现场怎么讲

1. **0–7 秒**：小雨点球，阿禾在球滚动时点停。等线团追过来，摸一下它。这时小雨那边只剩一个空窝。
2. **7–14 秒**：小雨开专注。阿禾在那边点一次「大的给小雨」，线团掂量两半，带着大块回来。专注期间先把礼物合在食盒里。
3. **14–22 秒**：小雨结束专注再收下。阿禾不知道她什么时候查看，也不用等回复。
4. **22–30 秒**：两人各自点一下心形。只有双方都想起了对方，才出现碰爪星轨。

两分钟版本后半段请直接操作产品：打开「关怀」，写“下周三面试，提前两天晚上八点二十分提醒我”，核对提醒与事件日。展示为什么必须自己确认、哪些信息不会交给对方。若想展示到期建议，请在演示前通过正常界面准备一条真实到期的测试提醒，尊重 08:00–22:00 静默规则。不要临时改系统时间或数据库。最后从「生活手记 → 近七天」预览可带走的明信片。

## 用同一程序重录

在 Windows 交互桌面上，主屏可用区域至少 1120 × 480，Node.js 22.14+，需要支持 H.264 编码的 FFmpeg。安装好依赖后，在仓库根目录运行：

```powershell
# 若 ffmpeg 已在 PATH 中，无需设置 FFMPEG
$env:FFMPEG = 'C:\tools\ffmpeg.exe'
npm run demo:record
```

- 用 Playwright 操作两份新档案，确认屏幕上的核对词一致后配对。录制期间不要操作测试窗口。无需外部模型或第二台机器。
- 产物为 `release/DeskPet-demo.mp4`，1280 × 720，30 秒无声视频。视频输出 30 fps；源帧来自窗口重绘，静止画面会复用最近一帧，并非恒定采集 30 fps。
- 脚本在本机忽略目录 `.data/demo-*/` 中留下测试档案、帧和时间线。不要提交或发送该目录。若只改字幕或 FFmpeg 路径，可运行 `node scripts/render-demo.mjs .data/demo-实际编号` 重新合成。
- 用打包版重录需先执行 `npm run package:win`，再在同一会话设置 `$env:PACKAGED='1'` 后运行 `node scripts/capture-demo.mjs`。脚本仍用 Node 托管本机服务；独立的 ZIP 启动验证见本版检查。
