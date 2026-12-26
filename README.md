# 破壁者 · DVWA 侦探卷宗

把 DVWA 的 19 个漏洞模块改编成侦探闯关游戏：在破案中理解漏洞原理、还原攻击手法、补上防线。

- 在线体验（纯静态）：<https://37s2jk2kzgtjpux61rg.traesite.cn/>
- 技术栈：原生 HTML / CSS / JavaScript，无框架、无构建步骤；Python 标准库实现局域网联机房间服务
- 学习门槛：零基础可玩，每步配渐进提示、错因分析与拓展学习

![案卷地图](docs/screenshots/screenshot-01-map.png)

## 游戏简介

雾港数字档案馆的 19 份安全卷宗在一夜之间被改写。你将扮演一位网络安全侦探翻查卷宗：每一案都要先用情报研判看懂漏洞根因，再亲手还原一次破防手法，最后补上防线结案。

19 个卷宗对应 DVWA 的 19 个漏洞模块：

| 分类 | 卷宗 |
| --- | --- |
| 注入 · Injection | SQL 注入、SQL 盲注、命令注入、文件包含、文件上传 |
| 幻术 · Illusion | 反射型 XSS、存储型 XSS、DOM 型 XSS、JavaScript 攻击、CSP 绕过 |
| 身份 · Identity | 暴力破解、弱会话 ID、验证码绕过、CSRF |
| 权限 · Access | 越权访问（BAC）、权限绕过 |
| 禁区 · Vault | 开放重定向、API 漏洞、加密缺陷 |

## 功能亮点

- **三步侦查**：每份卷宗拆成「勘查 → 还原 → 设伏」三步，分别对应原理理解、攻击复现、防御加固
- **新手求助**：渐进式提示、错因分析、逐选项解析，卡住不劝退
- **不会就学**：本卷学习路径、视频与真实 DVWA 对照，学完一键回到当前步骤
- **侦探向导**：Web Speech API 中文虚拟向导语音 + 侦探结案凭证
- **本地存档**：进度保存在浏览器 localStorage，自动评级（S / A / B）
- **局域网联机**：本地启动服务后创建房间，队友输入房间码即可同步进度、共享提示与贡献榜

## 快速开始

### 单机体验

直接用浏览器打开 `index.html` 即可；也可以启动本地服务：

```bash
python server.py
```

然后访问 <http://127.0.0.1:8080>。

### 局域网组队联机

```bash
python server.py --port 8080
```

- 本机打开 `http://127.0.0.1:8080`
- 同一 Wi-Fi / 局域网下的队友打开终端打印的「局域网访问」地址
- 点击游戏顶栏「组队联机」创建房间，把生成的邀请链接 / 房间码发给队友即可

说明：房间数据保存在服务内存中，停止服务后清空；多人模式不可用时自动降级为单人模式。

## 项目截图

| | |
| --- | --- |
| ![案卷学习](docs/screenshots/screenshot-02-case-learning.png) | ![学习弹窗](docs/screenshots/screenshot-03-learning-modal.png) |
| ![侦探向导](docs/screenshots/screenshot-04-coach.png) | ![学习路径](docs/screenshots/screenshot-05-path.png) |

## 目录结构

```text
.
├── index.html              # 单页入口
├── server.py               # 局域网联机房间服务（静态文件 + 房间/进度/在线 API）
├── assets/
│   ├── style.css           # 全局样式
│   ├── app.js              # 主流程：地图、关卡、存档、联机同步
│   ├── data.js             # 卷宗与步骤数据
│   ├── story.js            # 侦探剧情
│   ├── learn.js            # 学习资料
│   ├── learning-path.js    # 学习路径
│   ├── lab.js              # 真实 DVWA 对照
│   ├── coach.js            # 虚拟向导
│   ├── stages/             # 19 份卷宗题目（5 个分类文件）
│   └── coach/              # 向导讲解脚本
└── docs/screenshots/       # 项目截图
```

## 技术说明

- 原生 HTML / CSS / JavaScript，无前端框架与构建步骤
- Web Speech API 实现中文虚拟向导语音
- Canvas 绘制案卷地图
- localStorage 本地存档与 S / A / B 评级
- Python 标准库（`http.server`）实现联机房间服务：房间创建/加入、进度合并、提示同步、在线状态、贡献榜

## 安全边界

本作品是纯本地 / 前端的安全教学模拟，不连接、不扫描、不攻击任何真实目标；如需真实 DVWA 靶场练习，请自行在本机隔离环境部署。
