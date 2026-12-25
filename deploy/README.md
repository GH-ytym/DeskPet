# 双人团队 WSS 部署示例

适合已有 VPN 或受控出口的两台设备。需自备域名、有效证书和一台 Linux 主机。示例不提供公共中继，也不应直接用于开放注册服务。服务端只运行**一个实例**：房间用 SQLite 持久化，实时连接和邀请码存在当前进程中。

## 部署者

1. 在构建机执行 `npm ci`、`npm run build`，仅将 `dist/server.cjs` 上传到主机 `/opt/deskpet/server.cjs`，不要上传桌面档案、开发数据库或模型密钥。
2. 主机使用支持内置 node:sqlite 的 Node.js 22.14+，核对 `/usr/bin/node --version`。预先创建不可登录的系统用户及组 `deskpet`，应用文件由管理员维护、该用户只读。将 [deskpet.service](deskpet.service) 安装到 `/etc/systemd/system/`。数据目录由 systemd 创建。
3. 以管理员权限执行以下命令。健康接口应返回 `within-reach/1`，不对外转发 4186。

   ```sh
   systemctl daemon-reload
   systemctl enable --now deskpet
   curl -fsS http://127.0.0.1:4186/health
   ```

4. 按实际情况替换 [deskpet.nginx.conf](deskpet.nginx.conf) 中的域名、证书路径和示例白名单（192.0.2.0/24 是文档保留网段）。在 Nginx 的 http 块引入配置，先 `nginx -t`，通过后再重载。仅允许受信网段访问 443。代理限制握手和并发；后端按直连 IP 节流，代理后的用户共用同一限额。
5. 两端运行 Join.cmd，输入同一个 `wss://你的域名/world`，不要忽略 TLS 错误。升级前先停止服务，备份整个 `/var/lib/deskpet` 并保留旧版 server.cjs。回滚时停服后成套恢复，再核验健康接口和原配对。不要把备份提交到仓库。

## 验收记录（须两台真实 Windows 电脑）

- 记录版本、A/B 系统和缩放比例、网络类型、时间、步骤与异常；不记录邀请码或设备凭证。局域网 Host / Join 和 WSS 分开记录。
- 不同昵称配对；对方确认前不得进入房间。依次双向抛球，确认同一时刻只有一个线团。检查 100% / 125% / 150% 缩放下的托盘唤出、靠边和拖动。
- A 专注时 B 送红薯，不应自动揭晓；恢复时只收一次。断网再连、重启服务，各自确认原配对和本地记事仍在。
- 解除配对后，两端不应再收到旧房间状态。连续完成 10 轮，记录通过数和每轮失败原因。单机 Trial 和自动化用例不能替代这些结果。
