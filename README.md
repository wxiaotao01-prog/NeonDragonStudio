# 氖龙工作室 · Neon Dragon Studio

一个在本机运行的 Codex 和 Antigravity 活动看板。回合进行时，龙娘和猫娘坐在工位上敲代码。空闲时，她们会喝茶、吃点心、打盹或玩游戏。

A local, read-only dashboard for Codex and Antigravity, with an offline demo and no runtime packages to install.

![氖龙工作室六个工位，使用虚构的演示数据](docs/preview.jpg)

**角色原设来自 [ZipZipPipe](https://space.bilibili.com/4168597)**，见[《大AI和小AI们》](https://www.bilibili.com/video/BV1tE9XBbErS/)。工位图由本项目参考角色设计，用 AI 重新生成。项目与各品牌及原作者无官方合作关系。

## 先试一下

[下载 ZIP](https://github.com/wxiaotao01-prog/NeonDragonStudio/archive/refs/heads/main.zip) 后完整解压。只想看效果，直接打开 `public/index.html`，无需联网或安装 Node.js。这里的名字和任务全部是示例，适合录屏。

- 点击一个工位查看状态。按 Esc 退出详情。
- 点击「全员演示」让六位成员同时工作。再次点击即可返回。
- 点击「派单记录」查看 Antigravity CLI 的近期会话，支持筛选和搜索。
- 点击底栏署名查看角色来源。右上角可以单独暂停动画。

## 在本机监控

使用 Node.js 24，包含内置 SQLite 支持。无需 API 密钥。Windows 可双击 `start.cmd`，也可以在项目目录执行以下命令。

```sh
node studio.cjs
```

在本机浏览器打开终端打印的完整链接。每次启动会生成新的端口和访问密钥，**请勿分享链接或录制终端**。按 Ctrl+C 停止服务。此版本在 Windows 上测试。

默认每 4 秒刷新一次。程序只监听 `127.0.0.1`，只读本机记录，不发起模型调用，不向外部服务上传会话。页面上的署名链接由你主动点击后打开。

| 来源 | 读取范围 |
| --- | --- |
| Codex | `CODEX_HOME` 或用户目录下的 `.codex` 中的 `state_5.sqlite` 及近期 sessions 日志 |
| Antigravity CLI | `.gemini/antigravity-cli` 下的会话索引、状态和步骤信息 |
| Antigravity 桌面版 | `.gemini/antigravity` 下的会话索引和活动时间 |

默认用临时编号代替真实标识。浏览器收不到对话正文和工作目录。如需在可信环境查看 CLI 任务内容，可手动运行 `node studio.cjs --details`。此时最近 50 个 CLI 会话各最多 60 条用户和助手消息及目录可在浏览器中查看，请勿直播或分享页面。

## 如何理解状态

- 至少显示六个工位，活跃会话多时自动增加。工作状态由最近十分钟的本地事件估算，等待超过两分钟会标注「等待中」。长时间无新事件、日志过大或客户端升级都可能造成遗漏。
- Codex 最多检查 150 个近期会话，每个日志最多向前查找 8 MiB。Antigravity 以运行状态和时间为依据，CLI 部分版本会结合最后一个步骤判断。
- 「已回复」仅表示检测到回复。派单记录只列出 CLI 会话。没有找到数据源时，仍可使用离线演示。
- 若页面显示离线，请检查启动终端是否仍在运行，并从终端重新打开完整链接。

## 维护与许可

使用 `node --test tests/studio.test.cjs` 运行测试。测试使用临时生成的数据。反馈问题时请说明系统、Node.js 版本和复现步骤，隐去密钥、路径和对话内容。

程序代码使用 [MIT 许可证](LICENSE)。**四张角色工位图和含图预览不适用 MIT**。请单独阅读[素材来源与使用说明](ARTWORK.md)。版本变化见[更新记录](CHANGELOG.md)。
