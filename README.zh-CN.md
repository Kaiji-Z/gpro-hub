<div align="center">

# gpro-hub

**本地优先的 Google AI Pro 统一桌面工作台与 Agent 工具箱**

一个原生 macOS 桌面应用、Web 界面、结构化 CLI 和 stdio MCP 服务器，把散落的 Google AI Pro 权益整合成一个中枢——**零外部 CLI 依赖地狱、零中转服务器、零 CASA 审核。**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg)](https://www.typescriptlang.org/)
[![Tauri 2](https://img.shields.io/badge/Tauri-2.x-24C8DB.svg)](https://v2.tauri.app/)
[![MCP Ready](https://img.shields.io/badge/MCP-stdio%20server-10B981.svg)](https://modelcontextprotocol.io/)

[English](./README.md) · [简体中文](./README.zh-CN.md)

</div>

---

## 为什么做 `gpro-hub`？

| 15 个散落的 Google 标签页 | 1 个本地指挥中心（`gpro-hub`） |
| --- | --- |
| Gmail、日历、5 TB 网盘、文档、待办、联系人分散各处 | 清晰 Bento **Pro 雷达总览**统一收拢收件箱、日程、待办与 5 TB 空间分布 |
| 每次都要手动敲命令查 Antigravity 5h / 周额度 | 实时 **Antigravity CLI (`/usage`)** 倒计时进度条与日常面板同屏展示 |
| 经常忘记 Google Flow 每日 50 积分，提示词四处丢失 | **Flow 每日打卡 + 本地热文件夹**（`prompts/`、`references/`、`outputs/`）+ 一键打开 Chrome |
| 把 Gemini Deep Research 导出反复复制粘贴进 NotebookLM | **Docs → Gemini Notebook** 桥接，直达 NotebookLM Audio Overview 播客 |
| 切换网页跟踪异步云端编程与模型额度 | 实时 **Antigravity 双池额度** + 智能选模建议 + 一键打开 Remote Agents（替代 2026-12-31 停用的 Jules） |
| 脆弱的 Cookie 抓取和危险的自动发邮件脚本 | **100% 官方合规 API**，Gmail 仅草稿保护，CLI 写操作支持 `--dry-run` |
| 上手前还要装 `gcloud`、`python`、`gws`、`@google/jules` | **纯 TypeScript 内核** + 5 秒即开即玩的 **Demo 演示模式** |

---

## 5 秒体验 Demo 模式

无需创建 Google Cloud 项目，直接体验完整界面、场景工作流、CLI 与 MCP：

```bash
pnpm install
pnpm start:demo
```

或者分别启动各个形态：

```bash
# 全量构建
pnpm build

# 启动 Web 演示工作台（http://127.0.0.1:4776）
node packages/cli/dist/cli.js web --demo

# 构建原生 macOS Tauri 2 桌面应用（.app）
pnpm build:desktop
open apps/desktop/src-tauri/target/release/bundle/macos/gpro-hub.app

# 结构化 JSON CLI
node packages/cli/dist/cli.js radar --demo --json
node packages/cli/dist/cli.js scenario morning-brief --demo --lang zh
```

---

## 接入 Agent（Orca · Claude Code · Cursor · Antigravity）

```json
{
  "mcpServers": {
    "gpro-hub": {
      "command": "node",
      "args": ["/path/to/gpro-hub/packages/cli/dist/cli.js", "mcp", "--demo"]
    }
  }
}
```

配置好 `~/.gpro-hub/` 真实凭据后去掉 `--demo` 即可切至实时模式。通用 Agent Skill 文件位于 [`skills/gpro-hub/SKILL.md`](./skills/gpro-hub/SKILL.md)。

---

## 本地优先安全与零 CASA 机制

- **自带桌面 OAuth 客户端**：只需在自己的 Google Cloud 项目下载桌面端 `client_secret.json`，令牌永不经过第三方服务器，无需 CASA 安全审核。
- **严格权限控制**：`~/.gpro-hub/` 强制 `0700` 目录权限，所有凭据 JSON 均以 `0600` 原子写入，状态接口与日志严禁回显明文密钥。
- **自动识别系统代理**：自动读取 macOS 系统代理（`scutil --proxy`）及 `GPRO_HUB_PROXY` / `HTTPS_PROXY` / `HTTP_PROXY`（强制绕过 `127.0.0.1,localhost,::1` 回环地址），内置 20 秒超时保护，彻底告别 OAuth 回调无限转圈。
- **零密钥窥探 Agent 代配**：支持 `gpro-hub setup import-downloads --json` 或向导一键盲导入——自动搬运 `~/Downloads` 最新 `client_secret*.json` 到 `~/.gpro-hub/`（`0600`）并删除下载副本，仅返回脱敏信息，AI 助理全程不接触密钥明文。
- **仅监听回环地址**：本地 API 严格绑定 `127.0.0.1`（Tauri 桌面应用中使用动态空闲端口 `0`）；OAuth 回调启用 CSRF `state` 与 `S256` PKCE。
- **Gmail 仅草稿安全护栏**：内核与 API 有意**不提供**直接发信接口，所有回复统一保存至草稿箱等待人工确认发送。
- **无非官方爬虫**：Flow、Deep Research 网页端、NotebookLM Audio Overview 统一采用热文件夹、Drive Docs 桥接与系统浏览器深链接。

## 开源协议

[MIT](./LICENSE)
