<div align="center">

[English](./README.md) · [简体中文](./README.zh-CN.md)

# gpro-hub

**一个本地优先的工作台与 58 工具 MCP 服务器，统一整合所有 Google AI Pro 权益。**

原生桌面应用（macOS / Windows / Linux）、观察优先 Web 界面、结构化 CLI 与 stdio MCP 服务器——自带桌面端 OAuth 客户端，零中转服务器，零 CASA 审核。

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Node >= 20](https://img.shields.io/badge/node-%3E%3D20-339933.svg)](./package.json)
[![Version 0.1.5](https://img.shields.io/badge/version-0.1.5-111318.svg)](./package.json)
[![CI](https://github.com/Kaiji-Z/gpro-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/Kaiji-Z/gpro-hub/actions/workflows/ci.yml)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-10B981.svg)](./CONTRIBUTING.md)

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/home-light.png" alt="gpro-hub 首页浅色模式" />
      <br /><sub><b>首页（浅色模式）</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/home-dark.png" alt="gpro-hub 首页深色模式" />
      <br /><sub><b>首页（深色模式）</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/home-light-zh.png" alt="gpro-hub 简体中文界面" />
      <br /><sub><b>简体中文（双语界面）</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/antigravity-dark.png" alt="Antigravity 双池额度与云端代理页面" />
      <br /><sub><b>Antigravity 额度与云端编程</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/agent-surface-dark.png" alt="Agent 能力总表（58 项能力）" />
      <br /><sub><b>Agent 能力总表（58 项能力）</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/setup-wizard-light.png" alt="3 分钟 Google 桌面端 OAuth 连接向导" />
      <br /><sub><b>3 分钟连接向导</b></sub>
    </td>
  </tr>
</table>

</div>

---

## 为什么选择 `gpro-hub`？

- **为 Agent 优先设计** — 全部 58 项能力统一暴露在结构化 CLI（`--json`、`--dry-run`）、stdio MCP 服务器与 [`skills/gpro-hub/SKILL.md`](./skills/gpro-hub/SKILL.md) 中，均由同一份类型注册表（`AGENT_SURFACE_REGISTRY`）驱动。
- **面向人类的观察优先界面** — 清爽克制的原生桌面应用与本地 Web 仪表盘，用于查看额度、邮件、日程、文件与链接；交互控件仅保留真正需要人工亲手操作的步骤（OAuth 授权、政策勾选、Chrome 跳转与 API Key 创建）。
- **零密钥窥探的 3 分钟 AI 代配** — 自带免费 Google Cloud 桌面端 OAuth 客户端（免绑卡、无中转服务器、无需 CASA 审核）；繁琐的控制台表单可交给 AI 助理代填，登录、政策同意、下载 JSON 与盲导入（`0600`）始终掌握在你本人手中。

---

## 核心功能

| 领域 | 能力说明 |
| --- | --- |
| **Gmail（默认草稿 + 显式确认发送）** | 搜索/读取邮件与附件；创建、回复、回复全部、转发、修改与回收草稿；归档、标记已读与标签管理（需 `gmail.modify`）。默认仅草稿：唯一发送路径为 `gmail send <draftId> --confirm-send` / `gpro_gmail_send`（`confirmSend: true`），只发送已有草稿，且必须仅在 Owner 明确指示时调用。 |
| **Calendar 与 Meet** | 列出/查看/推荐时间/创建/更新/删除日程，回复邀请（`接受`/`拒绝`/`待定`），支持通过 Calendar `conferenceData`（`--meet`）附加会议链接，也支持独立调用 Meet REST v2 创建会议空间。 |
| **Drive（5 TB）** | 查看 5 TB 存储配额明细、搜索/列出文件、以文本读取/导出（Docs/Sheets/Slides/PDF）、上传（可选 `--convert`）、下载原件、新建目录、移动文件、按角色分享，并一键初始化 4 个标准目录（`00_Inbox`、`01_DeepResearch`、`02_Flow_Media`、`03_Archives`）。 |
| **Docs 文档** | 以清爽 Markdown 读取 Google 文档（含评论与待处理建议）、新建文档到指定云盘目录、追加文本/Markdown、按精确文本替换（`--suggest` 以评论提出修改建议），以及在精确引用上添加评论。 |
| **Sheets 表格** | 创建电子表格、按 A1 区间读取数据、以 CSV 或二维 JSON 数组写入、追加数据行，并按 key 列 upsert（含 `--dry-run` 预览）。 |
| **Slides 幻灯片** | 直接从 Markdown 大纲（`#` / `##` 标题与列表）生成演示文稿，并读取每页正文与演讲者备注。 |
| **Tasks 待办** | 通过 CLI、MCP 或流水线列出、新增与勾选完成 Google 待办任务。 |
| **Contacts 通讯录** | 只读搜索联系人，并列出未来 N 天（默认 30 天）即将到来的生日。 |
| **Gemini Notebook（v1）** | 对接官方 `notebook.googleapis.com/v1` API，列出/新建知识库并导入网页、YouTube 或 Markdown 来源，随后一键打开 Chrome 生成播客音频。 |
| **Antigravity** | 读取实时 5h 与周双池额度（`agy /usage`）、列出可用模型与配额池映射、检查 Remote Control 守护状态，并安全处理云端代理任务。 |
| **Flow Studio** | 本地记录每日 50 积分打卡与连续天数，在 `~/.gpro-hub/flow-hotfolder/` 生成 Veo 3 Markdown 提示词包，并一键打开 Chrome Flow 页面。 |
| **场景流水线** | 中英双语每日 AI Pro 早报、**Docs → Gemini Notebook** 深度研究桥接，以及基于双池余量的 Antigravity 选模建议。 |

<details>
<summary><b>美区与网页专属权益（10 个一键 Chrome 深链接）</b></summary>

Google AI Pro 订阅还包含以下暂未开放公开 API 的网页端权益，`gpro-hub` 在首页以 Chrome 直达卡片统一展示：

| 权益 | 分类 | 说明 | 链接 |
| --- | --- | --- | --- |
| **Playground 实验场** | 创意 | Google Labs 创意实验空间（美区） | [playground.google](https://playground.google) |
| **Dreambeans** | 创意 | 个性化每日 AI 灵感卡片（美区） | [labs.google](https://labs.google) |
| **Google Earth 中的 Gemini** | 浏览器 | 在 Google Earth 网页端进行地理空间问答（美区） | [earth.google.com](https://earth.google.com/web/) |
| **Chrome Auto browse** | 浏览器 | Chrome 144+ 多步自动浏览代理（美区） | [chrome/ai-innovations](https://www.google.com/chrome/ai-innovations/) |
| **Google AI Studio** | 开发者 | 模型调试台与人工管理的 Gemini API Key | [aistudio.google.com](https://aistudio.google.com) |
| **Google Colab** | 开发者 | 云端 Jupyter GPU 笔记本（每月 200 CCU 算力） | [colab.research.google.com](https://colab.research.google.com) |
| **Google Vids** | 创意 | AI 视频脚本与演示剪辑工具 | [vids.google.com](https://vids.google.com) |
| **Flow Music（Plus）** | 创意 | 每月 10,000 积分（约 2,000 首）与商业授权 | [flowmusic.app](https://flowmusic.app) |
| **Google AI 积分中心** | 积分 | 跨创作工具通用的月度 AI 积分余额与充值记录 | [one.google.com/ai/credits](https://one.google.com/ai/credits) |
| **Google 开发者计划** | 开发者 | 会员福利、学习额度与云/Gemini 生态资源 | [developers.google.com/program](https://developers.google.com/program) |

</details>

---

## 快速开始

> **环境要求：** 运行 CLI、MCP 服务器与 Web 界面需要 Node.js `>= 20` 与 pnpm `>= 10`。桌面安装包不依赖任何外部环境——它内置了独立的 Node.js 运行时。仅在从源码构建桌面应用时才需要 Rust 及对应平台 SDK。

### (a) 5 秒启动 Demo 演示模式

```bash
git clone https://github.com/Kaiji-Z/gpro-hub.git
cd gpro-hub
pnpm install
pnpm start:demo
```

也可以直接用 CLI 体验内置演示数据（无需 Google 账号）：

```bash
node packages/cli/dist/cli.js radar --demo --json
node packages/cli/dist/cli.js scenario morning-brief --demo --lang zh
node packages/cli/dist/cli.js gmail draft --demo --to you@example.com --subject "你好" --body "草稿预览" --dry-run
```

### (b) 3 分钟连接你的真实 Google 账号

全程无需绑卡、无需开通结算，所有凭据仅保存在 `~/.gpro-hub/`。

1. **创建免费 Google Cloud 项目**：打开 [console.cloud.google.com/projectcreate](https://console.cloud.google.com/projectcreate)，项目名称填 `gpro-hub`（生成形如 `your-project-123456` 的项目 ID），跳过免费试用或结算弹窗。
2. **一键开启 API**：通过 [enableflow 批量开启链接](https://console.cloud.google.com/apis/enableflow?apiid=gmail.googleapis.com,calendar-json.googleapis.com,drive.googleapis.com,docs.googleapis.com,sheets.googleapis.com,slides.googleapis.com,tasks.googleapis.com,people.googleapis.com,meet.googleapis.com) 启用 9 个核心 API，再按需启用 [`notebook.googleapis.com`](https://console.cloud.google.com/apis/enableflow?apiid=notebook.googleapis.com)。
3. **配置 OAuth 同意屏幕**：在 [Google Auth Overview](https://console.cloud.google.com/auth/overview) 选择 **外部 / External**，填入应用名 `gpro-hub` 与本人邮箱并亲手勾选用户数据政策；随后在 [Audience](https://console.cloud.google.com/auth/audience) 点击 **发布应用 / Publish app**（避免测试模式 7 天过期），或在 **Test users** 中添加自己的 Gmail。
4. **创建桌面端客户端并下载 JSON**：前往 [Create Client](https://console.cloud.google.com/auth/clients/create) 选择 **桌面应用 / Desktop app**，点击 **Download JSON → OK** 保存到 `~/Downloads`。
5. **盲导入凭证**（避免任何 AI 读取原始密钥内容）：

   ```bash
   node packages/cli/dist/cli.js setup import-downloads --json
   ```

   该命令会把 `~/Downloads` 中最新的 `client_secret*.json` 移入 `~/.gpro-hub/`（`0600`），删除下载目录副本，并仅输出脱敏元数据。
6. **在 Chrome 完成授权**：打开应用内「3 分钟连接向导」发起本地 `127.0.0.1` 回环授权（启用 PKCE `S256` 与 CSRF `state` 校验）。

<details>
<summary><b>零密钥窥探 AI 代配提示词（可直接复制）</b></summary>

```text
请帮我用零密钥窥探方式安全配置 gpro-hub（严格遵守隐私边界）：
1. 若浏览器登录态失效，请停下来让我亲手原生登录 Google；不要索要或记录密码。
2. 创建免费 Google Cloud 项目 gpro-hub（跳过结算/试用提示），用 enableflow 一次性开启 9 个核心 API（gmail, calendar-json, drive, docs, sheets, slides, tasks, people, meet）以及免费的 notebook.googleapis.com。
3. 填写 OAuth 同意屏幕前 3 步，到「我同意 Google API 服务：用户数据政策」复选框时停下来由我本人勾选；若发布应用要求品牌链接，改为在 Audience -> Test users 添加我自己的 Gmail。
4. 创建「桌面应用 / Desktop app」客户端（如出现 AI-powered agent 勾选框请勾选）。切勿截图或读取弹窗里的 client_secret！停下来让我亲手点「Download JSON -> OK」。
5. 我下载完成后，请运行 `gpro-hub setup import-downloads --json` 盲导入并清理下载目录，再调用本地授权接口帮我打开 Chrome 同意页，停在最终「允许 / Allow」按钮前由我本人确认。
```

</details>

### (c) 安装桌面应用（macOS · Windows · Linux）

每个 [GitHub Release](https://github.com/Kaiji-Z/gpro-hub/releases) 都会附带全平台安装包，每个安装包均内置独立的 Node.js 运行时与本地边车服务器——无需安装 Node.js 或任何额外配置：

| 平台 | 安装包 | 说明 |
| --- | --- | --- |
| macOS Apple Silicon | `gpro-hub_<ver>_aarch64.dmg` | 未签名 / ad-hoc 签名：首次启动请右键应用 → **打开**（或执行 `xattr -d com.apple.quarantine /Applications/gpro-hub.app`）。 |
| macOS Intel | `gpro-hub_<ver>_x64.dmg` | 同上。 |
| Windows x64 | `gpro-hub_<ver>_x64-setup.exe` | 按用户安装的 NSIS 包（无需管理员权限）。代码签名前 SmartScreen 可能弹窗提醒。 |
| Linux x64 | `gpro-hub_<ver>_amd64.AppImage` · `.deb` | AppImage 需要 webkit2gtk 4.1（Debian/Ubuntu 为 `libwebkit2gtk-4.1-0`，Fedora 为 `webkit2gtk4.1`）。 |

安装包旁附有 `SHA256SUMS-<platform>.txt`。所有产物由 [`.github/workflows/desktop-release.yml`](./.github/workflows/desktop-release.yml) 在每次推送 `v*` 标签时自动构建。

也可以自行构建桌面应用（macOS 需要 Rust 与 Xcode Command Line Tools，其他平台见 [Tauri 环境要求](https://v2.tauri.app/start/prerequisites/)）：

```bash
pnpm build:release   # 内置官方 Node.js 运行时，产出当前平台的安装包
open apps/desktop/src-tauri/target/release/bundle/macos/gpro-hub.app   # macOS
```

`pnpm build:desktop` 构建更快、不内置运行时，运行时回退到系统 Node.js（`>= 20`）。

### (d) 接入 Claude Code / Cursor / OpenCode / Antigravity MCP

将以下配置加入客户端的 MCP 配置中（把 `~/path/to/gpro-hub` 替换为实际克隆目录；连接真实账号后去掉 `"--demo"`）：

```json
{
  "mcpServers": {
    "gpro-hub": {
      "command": "node",
      "args": ["~/path/to/gpro-hub/packages/cli/dist/cli.js", "mcp", "--demo"]
    }
  }
}
```

配合 [`skills/gpro-hub/SKILL.md`](./skills/gpro-hub/SKILL.md) 使用，可让 Agent 自动遵守 Gmail 默认草稿与显式确认发送规则、`--dry-run` 预览、确认门禁与 `needs_reauth` 引导流程。

---

## Agent 能力总表（58 工具）

本表由 [`packages/core/src/surfaceRegistry.ts`](./packages/core/src/surfaceRegistry.ts) 中的 `AGENT_SURFACE_REGISTRY` 自动生成（修改注册表后运行 `pnpm gen:readme`）。

> **说明：** 在 `agy <= 1.6.5` 上，`antigravity remote-run` / `gpro_antigravity_remote_run` 因官方 `--remote-agent` 暂不支持 `--print`，会返回 `status: "unsupported"`，附带脱敏后的 `promptFile`、手动命令（`agy --remote-agent --model <id>`）与 `https://antigravity.google.com/` 网页入口。

<details>
<summary><b>展开按领域分组的全部 58 项能力</b></summary>

<!-- surface:start -->
| 领域 | 能力 | CLI 命令 | MCP 工具 | 需人工步骤 |
| --- | --- | --- | --- | --- |
| **核心 / 雷达** | Pro 雷达健康与额度总览 | `gpro-hub radar --json` | `gpro_radar` | — |
| **Antigravity** | Antigravity 5h 与周额度池 | `gpro-hub usage --json` | `gpro_antigravity_usage` | — |
|  | 列出可用 Antigravity 模型 | `gpro-hub antigravity models --json` | `gpro_antigravity_models` | — |
|  | 检查 Remote Control 守护状态 | `gpro-hub antigravity remote-status --json` | `gpro_antigravity_remote_status` | — |
|  | 派发 Antigravity 云端代理任务 | `gpro-hub antigravity remote-run --prompt-file <path> [--model <id>] [--timeout-s <n>]` | `gpro_antigravity_remote_run` | 在终端运行 agy --remote-agent 或打开 https://antigravity.google.com/ 手动提交，直至 agy 支持 print 模式 |
| **Gmail（默认草稿 + 显式确认发送）** | 搜索 Gmail 邮件（只读） | `gpro-hub gmail search [query] --json` | `gpro_gmail_search` | — |
|  | 读取 Gmail 邮件正文 | `gpro-hub gmail read <id> --json` | `gpro_gmail_read` | — |
|  | 创建 Gmail 草稿、回复或转发（默认仅草稿） | `gpro-hub gmail draft (--to <a> --subject <s> \| --reply-to <id> [--reply-all] \| --forward <id> --to <a>) --body <b> [--dry-run]` | `gpro_gmail_create_draft` | 由本人在 Gmail 审核后发送，或明确确认 gmail send |
|  | 修改或替换已有 Gmail 草稿 | `gpro-hub gmail update-draft <draftId> [--to <a>] [--subject <s>] --body <b> [--dry-run]` | `gpro_gmail_update_draft` | — |
|  | 将 Gmail 草稿移入回收站（可恢复） | `gpro-hub gmail trash-draft <draftId> [--dry-run]` | `gpro_gmail_trash_draft` | 需重新授权 gmail.modify 权限 |
|  | 发送已有 Gmail 草稿（仅 Owner 明确指示后） | `gpro-hub gmail send <draftId> --confirm-send [--dry-run]` | `gpro_gmail_send` | 须由 Owner 明确指示发送并传入 --confirm-send / confirmSend: true |
|  | 归档 Gmail 邮件（移出收件箱） | `gpro-hub gmail archive <ids...> [--dry-run]` | `gpro_gmail_archive` | 需重新授权 gmail.modify 权限 |
|  | 将 Gmail 邮件标记为已读 | `gpro-hub gmail mark-read <ids...> [--dry-run]` | `gpro_gmail_mark_read` | 需重新授权 gmail.modify 权限 |
|  | 为 Gmail 邮件增删标签 | `gpro-hub gmail label <ids...> [--add <label>] [--remove <label>] [--dry-run]` | `gpro_gmail_label` | 需重新授权 gmail.modify 权限 |
| **日历** | 列出近期日历日程 | `gpro-hub calendar list --days 7 --json` | `gpro_calendar_list` | — |
|  | 创建日历日程（可选 --meet 附会议） | `gpro-hub calendar create --summary <t> --start <iso> --end <iso> [--meet] [--dry-run]` | `gpro_calendar_create` | — |
|  | 查看日历日程详情 | `gpro-hub calendar get <eventId> --json` | `gpro_calendar_get` | — |
|  | 通过 freeBusy 推荐会议空档 | `gpro-hub calendar suggest-time --with <emails...> --duration <minutes> --json` | `gpro_calendar_suggest_time` | — |
|  | 更新日历日程字段 | `gpro-hub calendar update <eventId> [--summary <t>] [--start <iso>] [--end <iso>] [--description <d>] [--location <l>] [--attendees <emails>] [--dry-run]` | `gpro_calendar_update` | — |
|  | 删除日历日程 | `gpro-hub calendar delete <eventId> [--dry-run]` | `gpro_calendar_delete` | — |
|  | 回复日历邀请（接受/拒绝/待定） | `gpro-hub calendar respond <eventId> --response accepted\|declined\|tentative [--dry-run]` | `gpro_calendar_respond` | — |
| **Meet 会议** | 创建独立 Google Meet 会议链接 | `gpro-hub meet create [--title <t>] [--dry-run]` | `gpro_meet_create` | 需重新授权 meetings.space.created 权限 |
| **Drive（5 TB）** | 查看 Drive 5TB 存储配额 | `gpro-hub drive quota --json` | `gpro_drive_quota` | — |
|  | 搜索 Google 云盘文件 | `gpro-hub drive search <query> --json` | `gpro_drive_search` | — |
|  | 初始化 4 个标准云盘目录 | `gpro-hub drive init-folders [--dry-run]` | `gpro_drive_init_folders` | — |
|  | 列出云盘文件或文件夹内容 | `gpro-hub drive list [folderId] --json` | `gpro_drive_list` | — |
|  | 以文本读取/导出云盘文件或下载原件 | `gpro-hub drive read <fileId> [--download <outPath>] --json` | `gpro_drive_read` | — |
|  | 上传本地文件到云盘（可选 --convert） | `gpro-hub drive upload <localPath> [--folder <id>] [--convert] [--dry-run]` | `gpro_drive_upload` | — |
|  | 新建云盘文件夹 | `gpro-hub drive mkdir <name> [--parent <folderId>] [--dry-run]` | `gpro_drive_mkdir` | — |
|  | 将云盘文件移动到其他文件夹 | `gpro-hub drive move <fileId> <folderId> [--dry-run]` | `gpro_drive_move` | — |
|  | 分享云盘文件（阅读/评论/编辑） | `gpro-hub drive share <fileId> --with <emails...> --role reader\|commenter\|writer [--dry-run]` | `gpro_drive_share` | — |
| **Docs 文档** | 以 Markdown 读取 Google 文档（含评论与待处理建议） | `gpro-hub docs read <documentId> --json` | `gpro_docs_read` | — |
|  | 新建 Google 文档 | `gpro-hub docs create --title <t> [--content <c>] [--dry-run]` | `gpro_docs_create` | — |
|  | 向 Google 文档追加文本/Markdown | `gpro-hub docs append <documentId> --content <text>\|--content-file <path\|-> [--dry-run]` | `gpro_docs_append` | — |
|  | 按精确文本替换 Google 文档内容（可选 --suggest 评论建议） | `gpro-hub docs replace <documentId> --pairs-file <json\|-> [--suggest] [--dry-run]` | `gpro_docs_replace` | — |
|  | 在 Google 文档的精确引用上添加评论 | `gpro-hub docs comment <documentId> --on <quote> --body <text> [--dry-run]` | `gpro_docs_comment` | — |
| **Sheets 表格** | 读取 Google 表格区间 | `gpro-hub sheets read <spreadsheetId> --range <A1:C10> --json` | `gpro_sheets_read` | 需重新授权 spreadsheets 权限 |
|  | 写入 Google 表格数据 | `gpro-hub sheets write <spreadsheetId> --range <A1:B2> --values-file <path\|csv> [--dry-run]` | `gpro_sheets_write` | 需重新授权 spreadsheets 权限 |
|  | 新建 Google 电子表格 | `gpro-hub sheets create --title <t> [--dry-run]` | `gpro_sheets_create` | 需重新授权 spreadsheets 权限 |
|  | 向 Google 表格追加数据行 | `gpro-hub sheets append <spreadsheetId> --range <A1> --values <json>\|--values-file <path\|-> [--dry-run]` | `gpro_sheets_append` | 需重新授权 spreadsheets 权限 |
|  | 按 key 列更新或追加 Google 表格行 | `gpro-hub sheets upsert <spreadsheetId> --key <column> --values <json>\|--values-file <path\|-> [--dry-run]` | `gpro_sheets_upsert` | 需重新授权 spreadsheets 权限 |
| **Slides 幻灯片** | 从 Markdown 大纲新建幻灯片 | `gpro-hub slides create --title <t> --outline-file <path> [--dry-run]` | `gpro_slides_create` | 需重新授权 presentations 权限 |
|  | 读取 Google 幻灯片正文 | `gpro-hub slides read <presentationId> --json` | `gpro_slides_read` | 需重新授权 presentations 权限 |
| **Tasks 待办** | 列出 Google 待办任务 | `gpro-hub tasks list --json` | `gpro_tasks_list` | — |
|  | 新建 Google 待办任务 | `gpro-hub tasks add <title> [--dry-run]` | `gpro_tasks_create` | — |
|  | 切换待办完成状态 | `gpro-hub tasks toggle <id> --completed [--dry-run]` | `gpro_tasks_toggle` | — |
| **通讯录** | 搜索 Google 通讯录（只读） | `gpro-hub people search <query> --json` | `gpro_people_search` | 若缺少 contacts.readonly 请重新授权 |
|  | 列出近期联系人出生日期 | `gpro-hub people birthdays --days 30 --json` | `gpro_people_birthdays` | 若缺少 contacts.readonly 请重新授权 |
| **Gemini Notebook** | 列出 Gemini Notebook 知识库（v1） | `gpro-hub notebook list --json` | `gpro_notebook_list` | — |
|  | 新建 Gemini Notebook 知识库 | `gpro-hub notebook create --title <t> [--dry-run]` | `gpro_notebook_create` | — |
|  | 添加网页或 YouTube 到知识库 | `gpro-hub notebook add-url <id> <url> [--dry-run]` | `gpro_notebook_add_url` | 去 Chrome 生成播客音频 |
|  | 添加文字或 Markdown 到知识库 | `gpro-hub notebook add-text <id> --title <t> --content <c> [--dry-run]` | `gpro_notebook_add_text` | 去 Chrome 生成播客音频 |
| **Flow 创意工坊** | 查看 Flow 每日 50 积分状态 | `gpro-hub flow status --json` | `gpro_flow_status` | — |
|  | 记录本地 Flow 每日打卡 | `gpro-hub flow checkin [--note <n>] [--dry-run]` | `gpro_flow_checkin` | 在 Chrome Flow 页面生成视频 |
|  | 生成 Veo 3 提示词包到本地热目录 | `gpro-hub flow pack --title <t> --prompt <p> [--ratio 16:9] [--dry-run]` | `gpro_flow_create_pack` | 复制提示词到 Chrome Flow 生成 |
| **场景流水线** | 生成今日 AI Pro 早报 | `gpro-hub scenario morning-brief --lang en\|zh --json` | `gpro_scenario_morning_brief` | — |
|  | Google 文档桥接至 Gemini Notebook | `gpro-hub scenario deep-research --doc <documentId> [--notebook <id>] [--dry-run]` | `gpro_scenario_deep_research_to_notebook` | 去 Chrome 生成播客音频 |
|  | 按实时双池额度生成选模建议 | `gpro-hub scenario quota-plan --lang en\|zh --json` | `gpro_scenario_quota_plan` | — |
<!-- surface:end -->

</details>

---

## 安全与隐私

- **本地保险箱权限** — `~/.gpro-hub/` 强制 `0700`；`config.json`、`client_secret.json`、`tokens.json`、`flow_state.json` 均以 `0600` 原子写入。状态接口与日志严禁回显明文密钥。
- **零 CASA 与回环 OAuth** — 使用你自己的桌面端 OAuth 客户端（`installed`），令牌永不经过第三方服务器。本地 HTTP API 仅监听 `127.0.0.1`，OAuth 回调启用 CSRF `state` 与 `S256` PKCE。
- **Gmail 默认草稿 + 显式双重确认发送** — 创建/修改草稿、回复、转发、回收草稿以及归档/标记已读/标签操作都不会发信。唯一发信路径为 `gpro-hub gmail send <draftId> --confirm-send` / `gpro_gmail_send`（`confirmSend: true`），只发送已有草稿、支持 `--dry-run`，未显式确认时一律拒绝（CLI 非零退出，MCP 返回错误）；Agent 仅在 Owner 明确指示时才可发送。
- **写操作可预览与确认门禁** — 变更类 CLI / MCP 能力均支持 `--dry-run` / `dryRun: true`；`gpro_antigravity_remote_run` 需显式传入 `confirm: true` 并在执行前汇报所消耗的额度池（详见 [`skills/gpro-hub/SKILL.md`](./skills/gpro-hub/SKILL.md)）。
- **无浏览器爬虫、无遥测** — 对无公开 API 的产品（Flow、Deep Research 网页端、Notebook Audio Overview、美区实验室应用）统一使用本地热文件夹、Docs 桥接与浏览器深链接，零统计上报。
- **自动识别系统代理与回环绕过** — 自动读取 macOS `scutil --proxy`、Windows Internet Settings 注册表及 `GPRO_HUB_PROXY` / `HTTPS_PROXY` / `HTTP_PROXY`，强制绕过 `127.0.0.1,localhost,::1`，内置 20 秒超时保护。

| AI Agent 可以做的事 | 必须由人类亲自完成的事 |
| --- | --- |
| 读取额度、邮件、日历、Drive、Docs、Sheets、Slides、Tasks、通讯录与知识库 | 原生登录 Google 账号（永不索要密码） |
| 创建/回复/转发/修改/归档/标签 Gmail 草稿（默认草稿，支持 `--dry-run`）、日程、文档、表格、幻灯片、待办与 Flow 提示词包 | 审核草稿；明确指示并确认 Gmail 发送（`--confirm-send` / `confirmSend: true`） |
| 执行 `gpro-hub setup import-downloads --json` 盲导入凭证 | 勾选用户数据政策、点击 **Download JSON → OK** 与最终 **允许 / Allow** |
| 将 Google Docs 桥接进 Gemini Notebook，准备 `promptFile` / `manualCommand` | 在网页端生成播客音频、在 Flow 领取/生成视频、在 AI Studio 创建 API Key |

---

## 架构总览

```mermaid
flowchart LR
    subgraph Clients["Unified Surfaces"]
        Desktop["Desktop App (Tauri 2 · macOS / Windows / Linux)"]
        Web["Observe-First Web UI (React 19 + Tailwind v4)"]
        CLI["CLI (gpro-hub)"]
        MCP["MCP Server (stdio, 58 tools)"]
    end

    subgraph Local["127.0.0.1 Local Runtime"]
        Server["@gpro-hub/server (Hono, 127.0.0.1)"]
        Core["@gpro-hub/core (Pure TS Services + Surface Registry)"]
        Vault["~/.gpro-hub/ (0700 dir, 0600 JSON secrets)"]
        Hotfolder["~/.gpro-hub/flow-hotfolder/"]
    end

    subgraph Official["Official APIs & Safe Bridges"]
        Google["Gmail (Draft-First) · Calendar · Meet · Drive · Docs · Sheets · Slides · Tasks · People"]
        Notebook["Gemini Notebook API (v1)"]
        Agy["Local agy CLI (/usage, models, remote-control, --remote-agent)"]
        Chrome["Chrome Deep Links (Flow · Gemini Notebook · Deep Research · Remote Agents · US Labs)"]
    end

    Desktop --> Server
    Web --> Server
    CLI --> Core
    MCP --> Core
    Server --> Core
    Core --> Vault
    Core --> Hotfolder
    Core --> Google
    Core --> Notebook
    Core --> Agy
    Desktop -.-> Chrome
```

### 仓库结构

- [`packages/core`](./packages/core) — `@gpro-hub/core`：本地保险箱（`0700`/`0600`）、OAuth PKCE 与 `needs_reauth` 检测、代理探测、官方 Google API 与 Gemini Notebook `v1` 客户端、`agy` 集成、`AGENT_SURFACE_REGISTRY`、Flow 热文件夹、Demo 模式与流水线编排。
- [`packages/server`](./packages/server) — `@gpro-hub/server`：严格绑定 `127.0.0.1` 的 Hono HTTP API、静态前端托管与 Tauri 边车就绪握手。
- [`packages/cli`](./packages/cli) — `@gpro-hub/cli`：`gpro-hub` CLI（`--demo`、`--json`、`--dry-run`）与 58 工具 stdio MCP 服务器。
- [`apps/web`](./apps/web) — `@gpro-hub/web`：React 19 + Tailwind v4 观察优先双语工作台。
- [`apps/desktop`](./apps/desktop) — `@gpro-hub/desktop`：面向 macOS、Windows 与 Linux 的 Tauri 2（Rust）桌面壳，通过 `esbuild` 打包独立服务端边车，并内置官方 Node.js 运行时，安装包无需系统 Node 即可运行。
- [`skills/gpro-hub/SKILL.md`](./skills/gpro-hub/SKILL.md) — 通用 Agent Skill 与安全协议。
- [`PRODUCT.md`](./PRODUCT.md) · [`DESIGN.md`](./DESIGN.md) · [`docs/ui-control-inventory.md`](./docs/ui-control-inventory.md) — 产品定位、设计规范与界面控件清单。

---

## 路线图

- [x] **Workspace 能力补齐** — 58 工具注册表：Gmail 回复/回复全部/转发/修改/回收草稿/归档/已读/标签与显式确认发送、Calendar 详情/推荐时间/更新/删除/回复邀请、Drive 列出/读取/上传/建目录/移动/分享、Docs 追加/替换/评论及评论与待处理建议读取、Sheets 追加/upsert。
- [x] **v0.1.5** — 跨平台桌面安装包（macOS / Windows / Linux，内置 Node.js 运行时）、Windows 系统代理识别、安全的 `.cmd` CLI 调用。
- [x] **v0.1.4** — 36 工具统一 CLI / MCP / `SKILL.md` 注册表、观察优先双语界面、Sheets / Slides / 通讯录 / Meet API、Gemini Notebook v1、Antigravity 额度与模型列表、零密钥盲导入、演示截图与 CI。
- [ ] 待上游 `agy` 支持 print 模式后，原生打通 `agy --remote-agent --print` 调用。
- [x] 跨平台桌面安装包：macOS（Apple Silicon + Intel）、Windows 与 Linux，由 GitHub Actions 自动构建并附在每个 Release 中。
- [ ] 签名与公证的 macOS `.dmg` 安装包及 Homebrew Tap。
- [ ] 多账号本地保险箱配置（`--profile`）。

---

## 常见问题（FAQ）

<details>
<summary><b>为什么测试模式下 Google OAuth 令牌每 7 天会过期？</b></summary>

当「外部 / External」OAuth 同意屏幕停留在 **Testing** 状态时，Google 会默认让 refresh token 在 7 天后失效。在 [Audience](https://console.cloud.google.com/auth/audience) 点击 **发布应用 / Publish app → Confirm** 即可让个人桌面端令牌持续自动续期；若发布时要求填写品牌链接，可继续把自己的 Gmail 放在 **Test users** 中并在到期时重新授权。

</details>

<details>
<summary><b>为什么不需要 Gemini API Key？</b></summary>

`gpro-hub` 使用你自己的桌面端 OAuth 令牌直连官方 Google Workspace 与 Gemini Notebook `v1` API，并通过本机 `agy` CLI 读取 Antigravity 额度与模型列表。只有当你需要在外部脚本中单独调用 Gemini Developer API 时，才需要前往 Google AI Studio 创建 API Key。

</details>

<details>
<summary><b>不抓 Cookie 的前提下，Google Flow 每日 50 积分怎么用？</b></summary>

Google Flow 目前没有公开 API 来领取积分或提交视频渲染。`gpro-hub` 不做脆弱的浏览器爬虫，而是通过本地打卡记录连续天数、在 `~/.gpro-hub/flow-hotfolder/prompts/` 生成可直接复制的 Veo 3 提示词包，并提供一键打开 Chrome Flow 页面的快捷入口。

</details>

<details>
<summary><b>为什么 <code>antigravity remote-run</code> 当前会返回 <code>status: "unsupported"</code>？</b></summary>

在 `agy <= 1.6.5` 版本中，官方 `agy` CLI 暂不支持把 `--remote-agent` 与 `--print` 组合使用。与其用脆弱的 PTY 去模拟交互式终端，`gpro-hub` 选择返回结构化的 `status: "unsupported"` 结果，附带脱敏 `promptFile`、可直接执行的 `manualCommand`（`agy --remote-agent --model <id>`）与 `https://antigravity.google.com/` 网页入口，方便人类接力提交。

</details>

---

## 参与贡献

欢迎提交 PR 或反馈问题——请参阅 [`CONTRIBUTING.md`](./CONTRIBUTING.md) 了解开发环境配置、必跑检查（`pnpm build`、`pnpm typecheck`、`pnpm test`、`pnpm gen:readme`）、提交规范与安全漏洞上报方式。

---

## 开源协议与免责声明

本项目基于 [MIT 协议](./LICENSE) 开源。

> **免责声明：** Google、Google AI Pro、Gemini、NotebookLM、Google Flow、Antigravity、Gmail、Google Calendar、Google Meet、Google Drive、Google Docs、Google Sheets、Google Slides、Google Tasks 与 Google Contacts 均为 Google LLC 的商标。`gpro-hub` 是独立的开源项目，与 Google LLC 不存在任何隶属、背书或赞助关系。
