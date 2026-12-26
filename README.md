# 咫尺 · Within Reach

两台电脑共同养一只叫「线团」的小貂。把球甩到另一块屏幕上，或轻点一次，把一根红薯的大半送过去。对方专注时，先把热气留在食盒里。

Windows x64 双端 0.3.0-preview.5，Electron + TypeScript + Blender + Three.js + WebSocket + SQLite。**目前是可运行的开发版本，不是公网多租户服务。**

[观看 30 秒本机双窗口实录](docs/demo/deskpet-30s.mp4) · [演示脚本](docs/demo.md)

## 直接体验（免 Node）

Windows x64 测试包完整解压后：单机双开用 **Trial.cmd**；两台电脑在可信私网，由 A 打开 **Host.cmd** 选择网卡，B 打开 **Join.cmd** 输入 A 显示的地址。两端再用一次性配对码确认。不要直接双击 DeskPet.exe。团队有 WSS 时也可在两端 Join。

[Windows 指南](docs/windows-guide.md) · [上版 RC2 基线](docs/release-check.md) · [双机验收表](docs/device-acceptance.md) · [加密中继部署](deploy/README.md)

### 和线团玩 · preview.5

[看 15 秒互动演示](docs/demo/deskpet-play.mp4) · [操作、实现与验证](docs/preview-5.md)

[![线团伸爪扑蝶](docs/screenshots/butterfly.png)](docs/demo/deskpet-play.mp4)

- 在头顶左右轻划，不用按键就能让它眯眼蹭手。点脸挥爪、戳肚子弹起、连点三次转圈。
- 右键线团或点「一起扑蝶」，点一下蝴蝶就能玩。也能拖着蝴蝶逗它，松手再扑。三朵花开完就回窝，单人也能体验。
- 串门的位置、传球和送礼依然由共享世界决定。扑蝶只是本地演出，不会移动另一边的宠物或自动发消息。

### 窗边小窝 · preview.4

![窗边小窝 · 初见和七日灯设计稿](docs/screenshots/window-design.png)

- 点窗边的小灯，回看那一天。七盏灯从左到右代表最近七天，最右边是今天。当天有本机收发记录就亮一盏，小苗随点亮的天数开花，不需要打卡。
- 「关怀」写“明天去看展”，可以直接选当天的 09:00 或 20:00，核对后再确认保存。
- [设计对照和 Figma 桌面插件使用方法](docs/interface.md) · [本版验证记录](docs/preview-4.md)

### 小窝的一天

本机时间的晴日、晚霞和月光，会在小窝的同一扇窗外交替出现。配对后可以直接从小窝分食、点心形或传球。想把这一周留住，到 **生活手记 → 近七天 → 制作明信片**，先预览再保存。只有三项本地统计，不带昵称、备忘或星轨。

<img src="docs/screenshots/paired.png" alt="窗边小窝的三个互动入口" width="350"> <img src="docs/screenshots/postcard-preview.png" alt="七日明信片预览" width="350">

[界面设计与导出规范](docs/interface.md) · [上版交付检查](docs/preview-3.md) · [复现 30 秒演示](docs/demo.md)

### 刚好想你

**点一下桌角的心，不会打断另一边。** 两人都在 10 分钟内点过心形，桌角才会亮起双星，飞向彼此、碰爪、画出心形。没有单方面的等待、催促或未回应记录。专注时不播放，之后可从「生活手记」回看。匹配后有 10 分钟静默期。

未配对时在小窝选「预览碰爪」就能看动效，明确标注本机预览，不需要联机对象。与旧版服务连接时不出现发送入口。详见[实现与隐私边界](docs/engineering.md#双星碰爪)。

<img src="docs/screenshots/moment.png" alt="双星碰爪" width="345"> <img src="docs/screenshots/moment-book.png" alt="在生活手记里回看星轨" width="345">

## 从源码运行

在 Windows 电脑上安装 Node.js 22.14+（已用 22.21 测试），在仓库根目录执行：

```powershell
npm ci
npm run dev:pair
```

第一次可能需要下载 Electron。此命令自动构建、启动本地服务并打开两个独立档案，默认左侧“小雨”、右侧“阿禾”。两端使用真实 WebSocket 和持久数据库，不在窗口之间直接发消息。

1. 两侧点「邀请或加入」。左边生成邀请码，右边输入 8 位码申请，双方核对昵称和两组界面上的中文校验词一致后，左边确认。已经配过对则直接进入。
2. 收起面板，轻点橙色球一键传给对方，或抓住它**向两窗中间的接缝快速甩出**。球落地滚动时点一下可以停住；等小兽追过来，摸摸脑袋或拖动。停稳后可反方向扔回。
3. 小雨点「专注」，阿禾点「大的给小雨」。等约 3 秒，小雨点「结束专注」查看。宠物不在身边时，食盒也能送。
4. 在「关怀」输入“小雨下周三面试，前一天晚上八点提醒我”，点输入框下的「填入 …」或「本机提取时间」，**核对时间后保存**。默认只提醒自己；若要关怀对方，勾选对方昵称并核对事件日。08:00–22:00 每天最多一次主动建议，用户选择「稍后」可再检查。点提示能查看来源，必须再明确确认才会发出，不附原文。生活手记支持今天 / 近七天回顾、打开积压食盒、按需导出本机收发片段。
   - 能识别“下周三面试，提前两天晚上八点二十分提醒我”。时间先预览，点一下才填入。改写未保存的原句会撤销由该句推断的时间，保留手选值。
   - 时间可直接选「10 分钟后」「1 小时后」「明早 9 点」，或输入“半小时后喝水”“一个半小时后出门”后提取。相对时间向上取整到分钟，需要点「确认记下」才生效。
   - 即使配对服务断开，也可查看手记、保存和接收本机提醒。专注时暂不打扰，结束后仅提示当日 6 小时内的到期事项。切换页签或断线重连会保留当前窗口的草稿；退出或切换配对关系会清除未保存的草稿。
5. 托盘左键唤出面板，右键可用键盘打开、隐藏和退出。重开原档案会恢复配对、专注和本机记事。

[Windows 体验包、双机局域网与模型配置](docs/windows-guide.md) · [工程结构与协议](docs/engineering.md)

## 这版能做什么

| 模块 | 已有行为 | 边界 |
| --- | --- | --- |
| 跨设备通信 | 一次性邀请与批准、唯一宠物、双向投掷、追逐与归家、分食、服务重启恢复 | 单房两台设备、主屏边缘的有限舞台；断开服务时不能新发 |
| 桌宠交互 | [原创骨骼模型](docs/art-direction.md)、待机、睡觉、摸头、拖拽、掂量和递送 | 无 WebGL 时使用插画；暂不含换装、涂鸦和完整家园 |
| 自动感知 | 自愿开启粗状态共享：按本机时间与是否离开 5 分钟生成状态，过期自动隐藏 | 不抓取软件、屏幕、打字内容、天气和日历；专注为本机手动开关 |
| 主动关怀 | 到期检查、专注抑制、星结好运或普通分食、稍后 / 略过、选中文字授权模型提取候选，本机核验时间 | 不代发，退出应用时不后台唤醒，不预判对方情绪 |
| 备忘与生活总结 | 中国常用日期表达的本地规则、确认、改期、完成、删除、当日与近七天真实互动计数 | 本机摘要，不是生成式长日记；未配对、本次配对的备忘分开管理 |

## 开发命令

| 命令 | 作用 |
| --- | --- |
| `npm start` | 自动启本地服务和一个常规档案；设置 DESKPET_SERVER 后只连指定服务器 |
| `npm run dev:pair` | 本机双开，实际走网络 |
| `npm run check` | TypeScript 严格检查 |
| `npm test` | 构建、运动与提醒单测、真实双连接及服务重启测试 |
| `npm run test:desktop` | Windows 交互桌面运行双档案、100/150% 缩放窗口及模型授权回归 |
| `npm run build` | 打包到 dist，不发布 |
| `npm run server` | 只运行已构建服务，缺省监听 127.0.0.1:4186 |
| `npm run desktop -- --profile=rain` | 只运行已构建客户端，使用独立本地档案 |
| `npm run package:win` | 当前 Windows 架构的未签名目录版，输出 release/DeskPet |
| `npm run test:layout` | 构建后运行 Edge 多尺寸、三时段、长文本和鼠标命中检查 |
| `npm run design:board` | 从场景源码与参考截图生成 release/DeskPet-UI.svg |
| `npm run test:stage` | 已安装 Edge 的无头舞台回归，使用合成时间线 |
| `npm run test:wss` | OpenSSL + 回环 TLS 中继重跑真服务集成测试，不修改系统证书 |
| `node tests/care-local.smoke.mjs` | 可选：用已安装的 Ollama qwen2.5:7b 测真实桌面选区、候选与保存 |
| `npm run test:care-live` | 仅在明确配置模型后运行，发送三条合成备忘给该模型 |
| `npm run demo:record` | 在独立档案运行本机双窗口并录制 30 秒 MP4，需要 FFmpeg |
| `npm run test:portable -- <ZIP路径>` | 验证本机可信 ZIP 校验值、解压、真实 Trial.cmd 启动和分步退出 |
| `npm run archive:win` | 打包后按清单生成 ZIP 和 SHA-256，并回读验证 |
| `node scripts/device-check.mjs <记录.md>` | 离线检查双机验收表，不代替人工签核 |

## 运行画面

以下来自本机 Windows 双档案测试，不代表两台异地电脑的网络表现。

[离线关怀界面](docs/screenshots/offline-care.png) · [发件确认](docs/screenshots/suggestion.png) · [收到红薯](docs/screenshots/delivery.png)

<img src="docs/screenshots/home.png" alt="初次使用" width="390"> <img src="docs/screenshots/diary.png" alt="收到红薯和本机日记" width="390">
