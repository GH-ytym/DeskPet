# 咫尺 Windows 使用说明

## 同一台电脑先试玩

完整解压 Windows x64 目录包，双击 **Trial.cmd**，等两个小窝出现。它在本机开启临时服务和两个独立窗口，保留控制台；退出两边的桌宠后服务随之结束。单独双击 DeskPet.exe 不会自动开启服务。

- 左窗点「邀请或加入 → 生成邀请码」，右窗输入数字点「申请加入」，左窗核对昵称确认。配对会保留，重开一般不需要重复此步骤。
- 收起窗口，球从左侧面板的右缘扔出，反过来从右侧面板的左缘扔回。缓慢拖动不一定过界。正在飞行的球不能重新投掷。
- 宠物到访后可以摸头或让它带红薯回去；无操作约 3 分钟自动归家。双方也能直接点绿色分享按钮。每人发送后有 10 秒冷却。
- 开启「专注」后不会自动揭晓；结束专注再收件。「连接」中可自愿共享粗状态，默认不启用。
- 点书本查看生活手记；关怀页可记事、核对提醒时间。到期时点击小提示查看建议。到期超过 6 小时或已跨日不再主动提醒。
- 右键系统托盘的线团图标，可以退出或隐藏。解除配对会删除原关系的本机记录和服务端房间。另一台在下次连接时清理旧关系。
- 这是开发测试目录包，尚未签名；不需要另外安装 Node。不要拆出单个 exe。需换服务时使用新档案，避免混用原档案。

## 两台电脑实际联机

**已下载的体验包**：先在 A 的解压目录中打开 PowerShell，以可信的私人局域网为例：

```powershell
$env:HOST='0.0.0.0'
$env:DATA_DIR="$env:LOCALAPPDATA\WithinReach\lan-server"
$env:ELECTRON_RUN_AS_NODE='1'
.\DeskPet.exe server.cjs
```

保留该终端。用 A 的另一个新终端和 B 的新终端分别执行，替换为 A 的实际局域网 IP，注意不要沿用上面设置过 ELECTRON_RUN_AS_NODE 的终端：

```powershell
.\DeskPet.exe --profile=lan --trusted-lan --server=ws://192.168.1.20:4186/world
```

两端分别打开「连接」，先填写并保存不同昵称，再按上方步骤配对。邀请码发起端位于左岸、桌宠贴屏幕右边，加入端相反。主机仅在可信私网内允许对应端口。`ws://` 不加密，包含设备凭证，不可直接暴露到互联网。

**源代码运行**：各端先 `npm ci` 和 `npm run build`。主机设置 HOST 与 DATA_DIR 后直接 `npm run server`（不用 ELECTRON_RUN_AS_NODE）。两台客户端使用 `npm run desktop -- --profile=lan --trusted-lan --server=ws://192.168.1.20:4186/world`。

**跨网**：由团队部署一份服务端和持久数据目录；在可信 TLS 反向代理后转发 `/world` 的 WebSocket Upgrade，允许长连接、保护访问和限流。两端指定 `--server=wss://你的服务域名/world`，不加 --trusted-lan。`GET /health` 仅用于健康检查。项目不含公共中继或可直接使用的公共域名。

## 可选模型：不配也能运行

在启动客户端的 PowerShell 中设置 `CARE_API_KEY`、`CARE_MODEL` 和可选的 `CARE_BASE_URL`（默认 https://api.openai.com/v1，兼容 chat/completions 的服务根路径，不包含 /chat/completions）。密钥从个人密钥管理工具注入，不写进 Git、截图或前端。重新启动后，关怀页会出现「模型提取」。

只在点击并确认后向所配服务提交该段用户输入和本地时间，不发送关系库、收件情况或历史手记。简单健康关键词会拦截，但不等于可靠脱敏；敏感内容请用本地手填。模型只建议提醒时间，不直接写入或发件。无效输出或 3 秒超时请手工填写。

## 数据位置与恢复

- 桌面端：`%APPDATA%\WithinReach\<profile>\deskpet.bin`，用 Electron safeStorage 保护。本机重装或删除档案会丢失本机身份，先解除旧配对再换机。
- Trial.cmd 服务：`%LOCALAPPDATA%\WithinReach\trial-server\world.sqlite`。源码默认 `.data/world.sqlite`。试用版和源码版服务库不同，避免同一客户端档案混连。不要将数据库提交到仓库。
- 看见“正在重连”：检查地址、证书、端口和服务器进程。若服务是新的空库，请重新配对。不要用同一个 profile 同时启动多份客户端。
