# 工程边界与维护手册

## 文件职责

| 路径 | 维护内容 |
| --- | --- |
| packages/protocol/messages.ts | 双端命令、视图、可见状态和本地档案类型 |
| packages/world/simulation.ts | 不访问网络与 DOM 的轨迹计算、单宠状态机、运输选择、归家结算 |
| apps/server/src/main.ts | WebSocket 会话、邀请限时限频与批准、命令串行裁决、收件投影、心跳和定时结算 |
| apps/server/src/storage.ts | Node 内置 SQLite、房间快照、回执唯一约束与事务 |
| apps/desktop/src/main/main.ts | 透明原生窗口、命中穿透、系统托盘与感知、设备令牌、档案保护与网络重连 |
| apps/desktop/src/main/model.ts | 仅在用户授权后请求兼容模型，校验日期候选 |
| apps/desktop/src/main/reminders.ts | 无网络的自然语言时间规则与提醒资格判断 |
| apps/desktop/src/preload/desktop-bridge.ts | 仅暴露固定操作，不暴露 Node 或任意 IPC |
| apps/desktop/src/renderer/main.ts | 按钮动作、配对界面状态、可靠收件与备忘调度 |
| apps/desktop/src/renderer/panels.ts | 小窝、关怀、手记和配对的视图模板，动态文本转义 |
| apps/desktop/src/renderer/stage.ts | 帧更新、输入手势、追球和递送场景、命中区域 |
| apps/desktop/src/renderer/art.ts、style.css | 物件与图标 SVG、动画和交互外观 |
| apps/desktop/assets/thread.svg | 线团的分层原画；构建时同时生成托盘图标 |
| scripts/build.mjs、launch.mjs、package-win.mjs | 编译、进程编排、Windows 目录包 |
| tests/world.test.mjs、server.test.mjs、desktop.smoke.mjs | 纯规则、真服务故障恢复、真实桌面应用验证 |

本版选用 npm 单仓、TypeScript、esbuild、Electron、原生 SVG 和 ws。没有为一颗球增加完整物理引擎或高频同步坐标。早期方案里的 React、PixiJS、Fastify 当前未引入。文件和目录使用英文 kebab-case，类型 PascalCase，变量 camelCase。源文件按决策归属划分；不要把协议、数据库或模型调用写进渲染层。添加协议动作时同步补齐服务器校验、客户处理与失败测试。

## 可见性与恢复

1. 每档案生成独立随机设备凭证，主进程管理连接。服务端只保留凭证摘要。邀请码 5 分钟有效，申请后由发起者批准。邀请码在进程内，重启后需重新邀请。档案名和配对昵称不是登录密码。
2. 房间 A 的横坐标是 [-1,0)，B 是 [0,1]，高度以舞台高度为单位。抛球提交位置和速度，服务端校验后给出时间线；窗口用 ping 估计服务器时钟，跨缝前后同轨迹。落地滚动时可点停。宠物航程内不开放重复操作。只有一侧有实际宠物操作权。
3. 两侧都能发礼物。服务端优先检查相同命令回执；同一事务内确定大小两半、是否随宠物、提交快照及回执。可携带时收球出发，否则发食盒；不会因为对方在忙而更改运输。满 3 分钟的空访按服务端时间归家。
4. 服务端收件投影只给收件者。客户端先保存有效收件，再回传幂等接管确认；专注和阅读结果不广播。已提交但回包丢失的发送短时用原请求 ID 重试。恢复读当前快照，不重放过时抛球。
5. 局部对象以 JSON 快照保存在 SQLite，每个房间单写；设备、房间和回执不以真实家庭信息作标识。明文共享数据对服务端可见，不是端到端加密。私有备忘在本机，只有本人确认的模板进入发件链路。
6. 本版针对少量测试房间，定时扫描房间并结算，未做大规模分片、账号恢复、全网防滥用或多设备成员。正式部署前需做负载、权限、持久备份与证书运维检查。

## 合并前验证

- `npm run check`、`npm test`、`npm run test:desktop`。集成测试使用回环端口 42187，桌面测试使用 42186；可用 TEST_PORT 改写，均用随机独立测试目录。
- Windows 目录版执行 `npm run package:win` 后，在 PowerShell 下执行 `$env:PACKAGED='1'; node tests/desktop.smoke.mjs`。截图保存在 .data，绝不提交档案目录或数据库。
- 手动另验：两台不同 DPI 的真机、断网后重新连入、鼠标从舞台外释放、专注时在别的编辑器连续打字、无障碍降动效、局域网和 TLS 跨网。自动化双开不能替代这些测试。
