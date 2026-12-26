# 工程边界与维护手册

## 文件职责

| 路径 | 维护内容 |
| --- | --- |
| packages/protocol/messages.ts | 双端命令、视图、可见状态和本地档案类型 |
| packages/world/simulation.ts | 不访问网络与 DOM 的轨迹计算、单宠状态机、运输选择、归家结算 |
| apps/server/src/main.ts | WebSocket 会话、邀请限时限频与批准、命令串行裁决、收件投影、心跳和定时结算 |
| apps/server/src/storage.ts | Node 内置 SQLite、房间快照、回执唯一约束与事务 |
| apps/desktop/src/main/main.ts | 透明原生窗口、命中穿透、系统托盘与感知、设备令牌、档案保护与网络重连 |
| apps/desktop/src/main/model.ts | 仅提取授权原文中的短语，限时、校验原文和字段，拒绝模型生成命令 |
| apps/desktop/src/main/reminders.ts | 无网络的自然语言时间、事件日和时区、敏感词、静默窗与提醒资格判断 |
| apps/desktop/src/preload/desktop-bridge.ts | 仅暴露固定操作，不暴露 Node 或任意 IPC |
| apps/desktop/src/renderer/main.ts | 按钮动作、配对界面状态、可靠收件与备忘调度 |
| apps/desktop/src/renderer/panels.ts、panel-elements.ts | 关怀、手记和页面分发；动态文本转义、控件、日期与状态文案 |
| apps/desktop/src/renderer/panel-host.ts、panels.css | 页签键盘导航、焦点与滚动恢复；面板布局、窄屏和组件外观 |
| apps/desktop/src/renderer/home-panel.ts、meadow.ts | 小窝入口状态与三时段矢量场景 |
| apps/desktop/src/renderer/connection-panel.ts | 邀请、申请、校验词与连接诊断视图 |
| apps/desktop/src/renderer/diary-summary.ts、postcard.ts、postcard-preview.ts | 本地日历窗口和时段、纯统计绘图、预览与保存生命周期 |
| apps/server/src/instance-lock.ts | 同数据目录的独占运行保护，先于世界数据库的读写 |
| scripts/capture-demo.mjs、render-demo.mjs | 隔离双开、只采集桌宠舞台；按时间戳制作本机演示视频 |
| tests/portable.smoke.mjs | Windows 体验包校验、解压和 Trial 进程树生命周期 |
| tests/reminder-language.test.mjs | 中文时刻、跨年、提前提醒和纠错表达 |
| scripts/design-board.mjs、tests/layout.preview.mjs | SVG 设计板导出和 Edge 窗口回归 |
| tests/diary-summary.test.mjs、pairing-words.test.mjs、server-instance.test.mjs | 跨年日历窗口、配对隐私和进程互斥 |
| apps/desktop/src/renderer/care-form.ts | 单条草稿和选区预览、模型请求、本机核对和候选过时检测 |
| apps/desktop/src/renderer/delivery-scene.ts | 送出与接收分层、礼盒和本机揭晓时钟、空闲短剧 |
| apps/desktop/src/renderer/world-clock.ts | 共享世界时间与本机提醒分离，低延迟采样和单调推进 |
| apps/desktop/src/renderer/inbox.ts | 过期清理、展示预占和同房间失败回滚 |
| apps/desktop/src/renderer/stage-input.ts | DIP 等比投影、甩球采样与异常处理 |
| apps/desktop/src/renderer/stage-motion.ts、stage.css | 两半动作曲线、交接位置和舞台动效 |
| apps/desktop/src/renderer/stage.ts | 帧更新、输入手势、追球和递送场景、命中区域 |
| apps/desktop/src/renderer/art.ts、style.css | 插画图集与矢量图标、动画和交互外观 |
| apps/desktop/assets/thread.svg | 仅用于生成托盘图标 |
| scripts/build.mjs、launch.mjs、package-win.mjs | 编译、进程编排、Windows 目录包 |
| scripts/launch-options.mjs、archive-win.mjs、archive-win.ps1 | 启动档案隔离、私网地址解析、根据清单压缩与回读 |
| deploy/ | 受控网络反向代理和单实例服务部署示例 |
| tests/care.test.mjs、care-live.mjs、care-local.smoke.mjs | 本机策略和可控 HTTP 响应；可选真实模型测试单独运行 |
| tests/stage.test.mjs、stage.preview.mjs、model.test.mjs | 舞台纯函数、Edge 无头场景、模型骨骼预算 |
| tests/network-recovery.test.mjs、network-clock.cjs | 两向延迟、丢回执、断线重连、仅测试子进程的长时限模拟 |
| tests/window.smoke.mjs、care-form.smoke.mjs、desktop-state.test.mjs | 窗口与透明命中、模型授权回退、时钟与收件边界 |
| tests/launch.test.mjs、wss.loopback.mjs | 启动器和打包、可选本机 TLS 集成 |
| scripts/device-check.mjs、tests/device-check.test.mjs | 双机实测记录表的离线格式与阈值检查 |
| tests/world.test.mjs、server.test.mjs、desktop.smoke.mjs | 纯规则、真服务故障恢复、真实桌面应用验证 |

本版选用 npm 单仓、TypeScript、esbuild、Electron、Three.js、SVG 和 ws。没有为一颗球增加完整物理引擎或高频同步坐标。早期方案里的 React、PixiJS、Fastify 当前未引入。文件和目录使用英文 kebab-case，类型 PascalCase，变量 camelCase。源文件按决策归属划分；不要把协议、数据库或模型调用写进渲染层。添加协议动作时同步补齐服务器校验、客户处理与失败测试。

## 可见性与恢复

1. 每档案生成独立随机设备凭证，主进程管理连接。服务端只保留凭证摘要。邀请码 5 分钟有效，加入申请产生两端一致的中文校验词（request / note 可选字段 checkWords），不保存到数据库，不可作为批准凭证。由发起者核对后按请求 ID 批准，同名另勾选。邀请码在进程内，重启后需重新邀请。档案名和配对昵称不是登录密码。
2. 房间 A 的横坐标是 [-1,0)，B 是 [0,1]，高度以舞台高度为单位。抛球提交位置和速度，服务端校验后给出时间线；单岸宽度相当于三个逻辑高度，两端使用同一个宽高比投影。取松手前约 80 ms 的有效指针样本做最小二乘估速；停顿与异常时间戳不用于甩动。建立连接以服务端快照初始化世界时间，随后主进程实测 RTT，渲染层从最近 18 秒取低延迟样本，以不超过 8% 的速度差调整单调时钟。重连重建锚点；不使用民用时钟计算飞行进度。落地滚动时可点停。宠物航程内不开放重复操作。只有一侧有实际宠物操作权。
3. 两侧都能发礼物。服务端优先检查相同命令回执；同一事务内确定大小两半、是否随宠物、提交快照及回执。可携带时收球出发，否则发食盒；不会因为对方在忙而更改运输。满 3 分钟的空访按服务端时间归家。
4. 服务端收件投影只给收件者。客户端先保存有效收件，再回传幂等接管确认；专注和阅读结果不广播。已提交但回包丢失的发送短时用原请求 ID 重试。恢复读当前快照，不重放过时抛球。
5. 局部对象以 JSON 快照保存在 SQLite，每个房间单写；设备、房间和回执不以真实家庭信息作标识。明文共享数据对服务端可见，不是端到端加密。私有备忘在本机，只有本人确认的模板进入发件链路。
6. 单进程使用独立的 instance-lock.sqlite 独占事务，同目录竞争在迁移前退出（73），进程退出时由系统释放。不是分布式锁，不跨主机共享数据库。单窗异常不会终止 Trial 的另一窗；服务退出仍停止本次会话，避免重连到未知进程。本版针对少量测试房间，定时扫描房间并结算，未做大规模分片、账号恢复、全网防滥用或多设备成员。正式部署前需做负载、权限、持久备份与证书运维检查。

## 本地生命周期

- 桌面主进程将档案与随机令牌加密，写临时文件再替换，退出时等待已排队写入。开发档案与免安装体验包分离；手动指定服务的桌面进程按地址隔离，启动器则预先选择独立档案。切换地址不要拷贝令牌。默认数据路径与旧版本差异见 [Windows 指南](windows-guide.md)。
- 设备先持久化收件，再告诉服务端已接管；投影一次只送一件，客户端未接管会重试。首件可自动揭晓，其余从手记打开。收件保留期 7 天；片段最多保留最近 160 条，不是永久账本。导出为用户选择位置的明文，仅含当前关系的收发时刻和模板描述。解绑时删除共享历史，停用旧配对私人备忘，不复用原建议。
- parseSchedule 同时计算提醒时间与事件日。渲染端一边输入一边本机预览，按分钟刷新。只有明确应用才写入草稿，data-inferred 标识区分程序填入与手选值，切页保留来源。模型调用提交时冻结同一时间基准，用原文、授权选区和返回片段复算比对；请求期间编辑、换页或重试时旧结果不覆盖新表单。
- 保存的备忘文本是用户确认时文本框中的内容。模板不含原文。健康关键词过滤只是额外防护，无法识别所有敏感表达。对外模型默认关闭；可选模型只能摘录五个字段，日期由本机推算，候选不完整请手工纠正。无需模型也可以使用全部互动和关怀流程。
- 个人提醒不受主动建议次数限制。配对关怀需勾选对象；前置祝福只能在事件日之前。每天最多一次主动建议，静默时间为 22:00 到次日 08:00；手动稍后在半小时后重新检查，专注/隐藏不展开。改期会换新 ID，旧建议不再生效。

## 双星碰爪

- `apps/server/src/moments.ts`：每个房间一个进程内意图。校验当前会话与房间后处理 `wish`，同侧短时去抖，仅不同成员相差小于 10 分钟可匹配。单方不落库、不广播、不改变世界版本；为防重放，在内存中为每侧保留最多 512 条命令摘要，不超过 24 小时。意图不能跨服务重启或解绑。
- 只有成功匹配会存入房间快照（最近一次结果和去重摘要），10 分钟静默冷却。客户端通过可选 `View.wishEnabled` 判断服务能力；只接收 `moment: {id, at}`，不获取另一方单次点击时间、次数、先后、阅读或在线信息。最后一次匹配最长保留 24 小时，解绑删除。
- `apps/desktop/src/renderer/moments.ts`：仅接受当前授权房间的已匹配结果。按本地日历保留最近 7 天、每天最近一条。清除后用最后处理过的匹配 ID 防止重连重复入账；解绑移除记录及去重标记。与礼物收发计数、明文导出隔离。
- `moment-scene.ts` 和同名 CSS：纯表现，不持有宠物或球。仅新鲜结果自动演出，离线重连不补播旧动画。专注、隐藏和正在进行的互动优先。预览、回看、实时三种标题分别表意；支持系统低动效。
- 测试：`tests/moment.test.mjs` 检查匹配、单向不可见、服务重启及与在途礼物并存；`tests/moment-book.test.mjs` 检查回看隔离与过期；`tests/moment-scene.preview.mjs` 检查双侧与降动效；`tests/desktop.smoke.mjs` 使用本机独立测试档案验证真实操作。

## 合并前验证

- `npm run check`、`npm test`、`npm run test:desktop`。集成测试使用回环端口 42187，桌面测试使用 42186；可用 TEST_PORT 改写，均用随机独立测试目录。
- Windows 目录版执行 `npm run package:win` 后，在 PowerShell 下执行 `$env:PACKAGED='1'; npm run test:desktop`，结束后清除该环境变量。截图保存在 .data，绝不提交档案目录或数据库。
- 手动另验：两台不同 DPI 的真机、断网后重新连入、鼠标从舞台外释放、专注时在别的编辑器连续打字、无障碍降动效、局域网和 TLS 跨网。自动化双开不能替代这些测试。


## Windows 图形启动与会话生命周期

无参数打开已打包的 `DeskPet.exe` 时，`main/startup.ts` 判断是否为启动器；已经指定档案、地址、位置或由启动器管理的进程不会再弹出选择窗口。`main/welcome.ts` 负责单实例、窗口和 IPC。`starter/` 只负责静态表单，隔离的 `preload/starter-bridge.ts` 仅暴露枚举网卡、提交启动模式和复制已启动主机地址。普通启动仅使用本机回环。进入建房页后才枚举网卡，提交时重新检查私网地址是否仍在本机可用列表里。

GUI 与 `scripts/launch.mjs` 都使用 `launch-session.mjs`，`launch-options.mjs` 负责精确的端点校验和档案命名。启动页不能指定进程、argv、环境变量或任意剪贴板内容。服务端回报 ready 之前不启动客户端，避免把凭证交给占用端口的其他进程。启动失败留在原页，关闭未就绪的窗口会取消启动。

双开或加入成功后启动窗口销毁；主机模式可在复制地址后关掉卡片。主进程只负责本次会话，最后一个客户端退出时停止自有服务并退出，单个客户端异常不会终止仍健康的另一个窗口。正常关闭入口在各客户端托盘。重复打开 EXE 会重新显示仍在的启动页，或提示到托盘操作；主机地址卡片已关闭时，可通过此提示重新复制地址。启动器没有独立的永久后台服务。
