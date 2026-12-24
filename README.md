# FocusFlow 轻专注 — 全栈微信小程序

一个基于 **原生微信小程序 + Node.js + SQLite** 的极简全栈开源项目（零第三方 npm 依赖，开箱即用），包含**番茄专注计时器 + 每日待办 + 7 天数据统计**，并支持离线本地缓存兜底。

## 技术架构

- **前端（`miniprogram/`）**：原生微信小程序（WXML / WXSS / JS）、Canvas 2D 圆形进度环、自动登录鉴权与离线降级。
- **后端（`server/`）**：Node.js（>= 22.5）原生 `http` + 内置 `node:sqlite` 持久化 + HMAC-SHA256 Token 鉴权（预留微信 `jscode2session` 对接）。

## 目录结构

```text
focusflow-miniprogram/
├── miniprogram/                 # 微信小程序前端
│   ├── app.js                   # 启动静默登录与全局状态
│   ├── app.json                 # 页面路由与 TabBar 配置
│   ├── utils/
│   │   ├── api.js               # REST API 封装（含 Token 续期与离线降级）
│   │   └── storage.js           # 本地缓存兜底
│   └── pages/
│       ├── index/               # 番茄专注计时器
│       ├── tasks/               # 每日待办清单
│       └── stats/               # 专注统计与近 7 天趋势图
├── server/                      # Node.js + SQLite 后端服务
│   ├── package.json
│   ├── src/
│   │   ├── index.js             # 服务入口（默认监听 3000 端口）
│   │   ├── app.js               # 路由与业务逻辑
│   │   ├── db.js                # SQLite 表结构初始化
│   │   └── auth.js              # Token 签发/校验与微信登录解析
│   └── test/
│       └── api.test.js          # 自动化接口集成测试
├── project.config.json          # 微信开发者工具配置（miniprogramRoot: miniprogram/）
├── LICENSE                      # MIT License
└── README.md
```

## 后端接口一览

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/health` | 健康检查 |
| `POST` | `/api/auth/login` | 登录并获取 Bearer Token |
| `GET` | `/api/tasks` | 获取当前用户待办列表 |
| `POST` | `/api/tasks` | 新增待办 |
| `PATCH` | `/api/tasks/:id` | 更新待办状态/内容 |
| `DELETE` | `/api/tasks/:id` | 删除指定待办 |
| `DELETE` | `/api/tasks?done=1` | 清除已完成待办 |
| `GET` | `/api/records` | 获取最近专注记录 |
| `POST` | `/api/records` | 提交专注/休息记录并累计待办番茄数 |
| `DELETE` | `/api/records` | 清空历史记录 |
| `GET` | `/api/stats` | 获取累计/今日时长及近 7 天趋势数据 |

## 快速开始

### 1. 克隆仓库

```bash
git clone https://github.com/1iu-cell/focusflow-miniprogram.git
cd focusflow-miniprogram
```

### 2. 启动后端服务（需要 Node.js >= 22.5）

```bash
cd server
npm test    # 运行自动化集成测试
npm start   # 启动后端服务，默认地址 http://localhost:3000
```

> 可选环境变量：`PORT`（默认 `3000`）、`AUTH_SECRET`（生产环境请修改）、`WX_APPID` 与 `WX_SECRET`（配置后自动走微信 `jscode2session` 获取真实 `openid`）。

### 3. 启动微信小程序前端

1. 打开 **微信开发者工具**，选择 **导入项目**，目录选择仓库根目录 `focusflow-miniprogram`。
2. 在右上角 **详情 -> 本地设置** 中勾选 **「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」**。
3. 点击 **编译** 即可联调全栈功能（若未启动后端，小程序也会自动降级到本地缓存模式运行）。

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
