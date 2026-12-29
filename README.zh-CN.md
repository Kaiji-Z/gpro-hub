<div align="center">

# gpro-hub

**本地优先的 Google AI Pro 统一桌面工作台与 Agent 工具箱**

一个原生 macOS 桌面应用、观察优先 Web 界面、结构化 CLI 和 36 工具 stdio MCP 服务器，把散落的 Google AI Pro 权益整合成一个中枢——**零外部 CLI 依赖地狱、零中转服务器、零 CASA 审核。**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg)](https://www.typescriptlang.org/)
[![Tauri 2](https://img.shields.io/badge/Tauri-2.x-24C8DB.svg)](https://v2.tauri.app/)
[![MCP Ready](https://img.shields.io/badge/MCP-36%20tools-10B981.svg)](https://modelcontextprotocol.io/)

[English](./README.md) · [简体中文](./README.zh-CN.md)

</div>

---

## 观察优先原则（Observe-First）

`gpro-hub` 优先为 Agent 设计：所有 Agent 可执行的能力均统一暴露在 CLI、stdio MCP（`36` 个工具）与 `SKILL.md` 中。Web 界面面向人类做状态观察（额度、数据、链接与历史），仅保留确实需要人工亲手操作的控件（OAuth 授权与重新授权、政策复选框、网页专属产品 Chrome 跳转与 API Key 创建）。

## 为什么做 `gpro-hub`？

| 15 个散落的 Google 标签页 | 1 个本地指挥中心（`gpro-hub`） |
| --- | --- |
| Gmail、日历、Meet、5 TB 网盘、文档、表格、幻灯片、待办、联系人分散各处 | 清晰 **Pro 雷达** + **36 个 MCP 工具**统一收拢收件箱、日程、会议、文件与联系人 |
| 每次都要手动敲命令查 Antigravity 5h / 周额度与云端任务 | 实时 **Antigravity CLI** 双池额度、模型列表、守护状态与需确认的 `remote-run` |
| 经常忘记 Google Flow 每日 50 积分，提示词四处丢失 | **Flow 每日打卡 + 本地热文件夹**（`prompts/`、`references/`、`outputs/`）+ 一键打开 Chrome |
| 把 Gemini Deep Research 导出反复复制粘贴进 Gemini Notebook | **Docs → Gemini Notebook** 桥接，直达 Gemini Notebook Audio Overview 播客 |
| 切换网页跟踪异步云端编程与模型额度 | 实时 **Antigravity 双池额度** + 智能选模建议 + 一键打开 Remote Agents（替代 2026-12-31 停用的 Jules） |
| 脆弱的 Cookie 抓取和危险的自动发邮件脚本 | **100% 官方合规 API**，Gmail 仅草稿保护，CLI 写操作支持 `--dry-run` |
| 上手前还要装 `gcloud`、`python`、`gws` | **纯 TypeScript 内核** + 5 秒即开即玩的 **Demo 演示模式** |

---

## Agent 优先能力总表（36 工具）

由单一类型注册表（`packages/core/src/surfaceRegistry.ts`）统一驱动 Web「Agent 能力总表」、`SKILL.md`、CLI 与 MCP：

| 能力 | CLI 命令 | MCP 工具 | 需人工步骤 |
| --- | --- | --- | --- |
| Pro 雷达健康与额度总览 | `gpro-hub radar --json` | `gpro_radar` | — |
| Antigravity 5h 与周额度池 | `gpro-hub usage --json` | `gpro_antigravity_usage` | — |
| 列出可用 Antigravity 模型 | `gpro-hub antigravity models --json` | `gpro_antigravity_models` | — |
| 检查 Remote Control 守护状态 | `gpro-hub antigravity remote-status --json` | `gpro_antigravity_remote_status` | — |
| 派发 Antigravity 云端代理任务 | `gpro-hub antigravity remote-run --prompt-file <path> [--model <id>] [--timeout-s <n>]` | `gpro_antigravity_remote_run` | 在终端运行 agy --remote-agent 或打开 https://antigravity.google.com/ 手动提交，直至 agy 支持 print 模式 |
| 搜索 Gmail 邮件（只读） | `gpro-hub gmail search [query] --json` | `gpro_gmail_search` | — |
| 读取 Gmail 邮件正文 | `gpro-hub gmail read <id> --json` | `gpro_gmail_read` | — |
| 创建 Gmail 草稿（永不发信） | `gpro-hub gmail draft --to <a> --subject <s> --body <b> [--dry-run]` | `gpro_gmail_create_draft` | 由本人在 Gmail 审核后发送 |
| 列出近期日历日程 | `gpro-hub calendar list --days 7 --json` | `gpro_calendar_list` | — |
| 创建日历日程（可选 --meet 附会议） | `gpro-hub calendar create --summary <t> --start <iso> --end <iso> [--meet] [--dry-run]` | `gpro_calendar_create` | — |
| 创建独立 Google Meet 会议链接 | `gpro-hub meet create [--title <t>] [--dry-run]` | `gpro_meet_create` | 需重新授权 meetings.space.created 权限 |
| 查看 Drive 5TB 存储配额 | `gpro-hub drive quota --json` | `gpro_drive_quota` | — |
| 搜索 Google 云盘文件 | `gpro-hub drive search <query> --json` | `gpro_drive_search` | — |
| 初始化 4 个标准云盘目录 | `gpro-hub drive init-folders [--dry-run]` | `gpro_drive_init_folders` | — |
| 以 Markdown 读取 Google 文档 | `gpro-hub docs read <documentId> --json` | `gpro_docs_read` | — |
| 新建 Google 文档 | `gpro-hub docs create --title <t> [--content <c>] [--dry-run]` | `gpro_docs_create` | — |
| 读取 Google 表格区间 | `gpro-hub sheets read <spreadsheetId> --range <A1:C10> --json` | `gpro_sheets_read` | 需重新授权 spreadsheets 权限 |
| 写入 Google 表格数据 | `gpro-hub sheets write <spreadsheetId> --range <A1:B2> --values-file <path\|csv> [--dry-run]` | `gpro_sheets_write` | 需重新授权 spreadsheets 权限 |
| 新建 Google 电子表格 | `gpro-hub sheets create --title <t> [--dry-run]` | `gpro_sheets_create` | 需重新授权 spreadsheets 权限 |
| 从 Markdown 大纲新建幻灯片 | `gpro-hub slides create --title <t> --outline-file <path> [--dry-run]` | `gpro_slides_create` | 需重新授权 presentations 权限 |
| 读取 Google 幻灯片正文 | `gpro-hub slides read <presentationId> --json` | `gpro_slides_read` | 需重新授权 presentations 权限 |
| 列出 Google 待办任务 | `gpro-hub tasks list --json` | `gpro_tasks_list` | — |
| 新建 Google 待办任务 | `gpro-hub tasks add <title> [--dry-run]` | `gpro_tasks_create` | — |
| 切换待办完成状态 | `gpro-hub tasks toggle <id> --completed [--dry-run]` | `gpro_tasks_toggle` | — |
| 搜索 Google 通讯录（只读） | `gpro-hub people search <query> --json` | `gpro_people_search` | 若缺少 contacts.readonly 请重新授权 |
| 列出近期联系人出生日期 | `gpro-hub people birthdays --days 30 --json` | `gpro_people_birthdays` | 若缺少 contacts.readonly 请重新授权 |
| 列出 Gemini Notebook 知识库（v1） | `gpro-hub notebook list --json` | `gpro_notebook_list` | — |
| 新建 Gemini Notebook 知识库 | `gpro-hub notebook create --title <t> [--dry-run]` | `gpro_notebook_create` | — |
| 添加网页或 YouTube 到知识库 | `gpro-hub notebook add-url <id> <url> [--dry-run]` | `gpro_notebook_add_url` | 去 Chrome 生成播客音频 |
| 添加文字或 Markdown 到知识库 | `gpro-hub notebook add-text <id> --title <t> --content <c> [--dry-run]` | `gpro_notebook_add_text` | 去 Chrome 生成播客音频 |
| 查看 Flow 每日 50 积分状态 | `gpro-hub flow status --json` | `gpro_flow_status` | — |
| 记录本地 Flow 每日打卡 | `gpro-hub flow checkin [--note <n>] [--dry-run]` | `gpro_flow_checkin` | 在 Chrome Flow 页面生成视频 |
| 生成 Veo 3 提示词包到本地热目录 | `gpro-hub flow pack --title <t> --prompt <p> [--ratio 16:9] [--dry-run]` | `gpro_flow_create_pack` | 复制提示词到 Chrome Flow 生成 |
| 生成今日 AI Pro 早报 | `gpro-hub scenario morning-brief --lang en\|zh --json` | `gpro_scenario_morning_brief` | — |
| Google 文档桥接至 Gemini Notebook | `gpro-hub scenario deep-research --doc <documentId> [--notebook <id>] [--dry-run]` | `gpro_scenario_deep_research_to_notebook` | 去 Chrome 生成播客音频 |
| 按实时双池额度生成选模建议 | `gpro-hub scenario quota-plan --lang en\|zh --json` | `gpro_scenario_quota_plan` | — |

> 说明：在 `agy <= 1.6.5` 上，`antigravity remote-run` / `gpro_antigravity_remote_run` 因官方暂不支持 `--remote-agent` 搭配 `--print`，会返回 `status: "unsupported"`，附带脱敏后的 `promptFile`、手动命令 `agy --remote-agent --model <id>` 与 `https://antigravity.google.com/` 链接。

---

## 美区与网页专属权益（Chrome 直达）

美区 Google AI Pro 账号包含以下网页端与实验权益，在首页作为一键 Chrome 跳转卡片展示：

- **Playground 实验场**（`https://playground.google`）— Google Labs 创意实验空间
- **Dreambeans**（`https://labs.google`）— 个性化每日 AI 灵感卡片
- **Google Earth 中的 Gemini**（`https://earth.google.com/web/`）— 地理空间问答洞察
- **Chrome Auto browse 自动浏览**（`https://www.google.com/chrome/ai-innovations/`）— Chrome 144+ 多步自动浏览
- **Google AI Studio**（`https://aistudio.google.com`）— 调试台与人工创建的 API 密钥
- **Google Colab**（`https://colab.research.google.com`）— 每月 200 CCU 算力额度
- **Google Vids**（`https://vids.google.com`）— AI 视频脚本与演示剪辑
- **Flow Music Plus**（`https://flowmusic.app`）— 每月 10,000 积分（约 2,000 首）与商业授权
- **Google AI 积分中心**（`https://one.google.com/ai/credits`）— 统一查看与管理月度积分
- **Google 开发者计划**（`https://developers.google.com/program`）— 会员福利与云/Gemini 生态资源

---

## 5 秒体验 Demo 模式

```bash
pnpm install
pnpm start:demo
```

或者分别启动各个形态：

```bash
pnpm build
node packages/cli/dist/cli.js web --demo
pnpm build:desktop
open apps/desktop/src-tauri/target/release/bundle/macos/gpro-hub.app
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
- **自动识别系统代理**：自动读取 macOS 系统代理（`scutil --proxy`）及 `GPRO_HUB_PROXY` / `HTTPS_PROXY` / `HTTP_PROXY`（强制绕过 `127.0.0.1,localhost,::1` 回环地址），内置 20 秒超时保护。
- **零密钥窥探 Agent 代配**：支持 `gpro-hub setup import-downloads --json` 或向导一键盲导入——自动搬运 `~/Downloads` 最新 `client_secret*.json` 到 `~/.gpro-hub/`（`0600`）并删除下载副本，仅返回脱敏信息。
- **仅监听回环地址**：本地 API 严格绑定 `127.0.0.1`（Tauri 桌面应用中使用动态空闲端口 `0`）；OAuth 回调启用 CSRF `state` 与 `S256` PKCE。
- **Gmail 仅草稿安全护栏**：内核与 API 有意**不提供**直接发信接口，所有回复统一保存至草稿箱等待人工确认发送。
- **无非官方爬虫**：Flow、Deep Research 网页端、Gemini Notebook Audio Overview 与美区实验室网页应用统一采用热文件夹、Drive Docs 桥接与系统浏览器深链接。

## 开源协议

[MIT](./LICENSE)
