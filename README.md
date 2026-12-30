# 极光 Aurora

**一个能听、能说、能看懂单张截图的 Windows 桌面虚拟助手。** 打开主窗口可以打字、语音问答或整理笔记，也可以把它缩成一个置顶光球，放在桌面角落。

极光复用这台电脑上已登录的 Codex，应用内无需再填写 API Key。报时、笔记、语音识别与朗读在本机处理。自由问答和读图由本机 Codex 客户端发起，**模型推理可能需要联网**。

![极光主窗口。蓝紫色光球下方有查看屏幕、记一笔和报时入口](docs/images/home.png)

[快速启动](#快速启动) · [操作示例](#操作示例) · [系统架构](#系统架构) · [数据与隐私](#数据与隐私) · [测试与打包](#测试与打包) · [毕业设计](#毕业设计)

## 快速启动

### 使用 Windows 便携版

如果已有 `Aurora-win32-x64.zip`，完整解压后双击文件夹中的 `Aurora.exe`。请保留同目录下的 `resources`、`locales` 和运行库。便携版未签名，仓库只保存源码、测试和文档。

### 从源码运行

准备 Windows 10/11 x64、Git、[Node.js](https://nodejs.org/) 22.18 或更高版本和 npm。克隆私有仓库需要相应的 GitHub 访问权限。

```powershell
git clone https://github.com/hagiehja/aurora-desktop.git
cd aurora-desktop
npm ci
npm start
```

`npm start` 会先执行 TypeScript 检查和 Vite 构建，再启动 Electron。`npm run dev` 仅用于预览网页界面，桌面能力需要 Electron。

- **自由对话和读图**　先在本机登录 Codex，再打开极光的「设置」并点「重新检查 Codex」。顶部的「Codex 已连接」表示客户端已找到且登录检查通过。
- **中文语音**　需要 Windows 中可用的中文语音识别和朗读组件，并允许桌面应用使用麦克风。只有文字需求时可以直接打字。
- **本地模式**　在设置中关闭「使用本机 Codex」并保存，仍然可以报时、记笔记和朗读已有回答。无需额外部署 Python 服务或数据库。

## 操作示例

| 想做什么 | 怎样操作 | 实际行为 |
| --- | --- | --- |
| 语音提问 | 点击光球，或按 `Ctrl + M` 说一句话 | 识别完成后自动处理本轮，语音提问默认朗读回答 |
| 本地报时 | 输入「现在几点了？」 | 从系统时钟读取日期和时间 |
| 记录想法 | 输入 `/note 周五提交开题报告` | 先打开可编辑草稿，点「保存笔记」才写入本机 |
| 解释窗口 | 点「查看屏幕」，选择窗口，核对预览，再输入问题并发送 | 仅将选定的一张图附在本轮请求中 |
| 整理回答 | 点击回答下方的笔记图标 | 可以修改再保存，在「我的笔记」里搜索或导出 Markdown |
| 切到小窗 | 点击右上角悬浮球图标 | 拖动底部手柄移动，点箭头返回主窗口 |

在窗口内按 `Enter` 发送，`Shift + Enter` 换行，`Ctrl + N` 新建对话。按 `Esc` 或再次按 `Ctrl + M` 可停止当前聆听、生成或朗读。

<details>
<summary>查看悬浮球和真实读图联调示例</summary>

<img src="docs/images/mini.png" width="184" alt="桌面悬浮球及展开按钮">

测试程序在内存中绘制了一张左红右蓝的图片。下图是打包版通过本机 Codex 返回的结果，测试没有采集用户桌面。

![Codex 识别测试图后返回红色、蓝色](docs/images/vision.png)

</details>

## 系统架构

极光采用 **Electron 多进程架构**。React 管理用户交互和会话状态。主进程通过预加载脚本提供有限的桌面接口，按需启动 Windows 语音进程和 Codex 客户端。

```mermaid
flowchart TD
    U["用户 · 文字、语音、选图"] --> R["React + TypeScript · 对话与光球"]
    R --> D{"本轮如何处理？"}
    D -->|报时| T["系统时钟"]
    D -->|记事| N["确认笔记"]
    N --> L[("本地存储")]
    R <-->|历史与设置| L
    D -->|一般问题或确认发送的图片| B["preload · IPC 接口"]
    R <-->|语音、窗口与停止| B
    B <--> M["Electron 主进程"]
    M <--> S["Windows System.Speech"]
    M <--> W["窗口枚举与单张截图"]
    M <--> C["本机 codex.exe"]
    C <-->|可能联网| A["模型服务"]
```

同一句开头可以走不同路径。说「帮我记下，周五交报告」，极光会打开本地草稿。说「帮我把报告压缩成三点」，极光会把当前问题和本次对话的近期上下文交给 Codex。这个差异由 [指令分流规则](src/assistant.ts) 决定。

| 模块 | 代码入口 | 主要职责 |
| --- | --- | --- |
| 窗口与形象 | [main.tsx](src/main.tsx) · [Orb.tsx](src/Orb.tsx) | 主界面、悬浮球和待机、聆听、思考、朗读四种状态 |
| 对话控制 | [useAssistant.ts](src/useAssistant.ts) · [assistant.ts](src/assistant.ts) | 指令分流、上下文裁剪、取消旧请求和记录保存 |
| 桌面接口 | [preload.cjs](electron/preload.cjs) · [main.cjs](electron/main.cjs) · [input.cjs](electron/input.cjs) | 校验请求来源及参数，管理窗口、截图和子进程 |
| 模型接入 | [codex.cjs](electron/codex.cjs) | 找到本机程序，检查登录，启动临时只读会话，提取最终回答 |
| 语音接入 | [speech.cjs](electron/speech.cjs) · [windows.ps1](electron/speech/windows.ps1) | 用 Windows 组件识别中文和朗读文本，处理超时及中断 |

## 数据与隐私

- **对话**　应用用 `localStorage` 保留最近 50 个对话，每个最多 60 轮。发给 Codex 的文本仅取当前对话最近至多 8 轮成功的模型问答和新问题，合计不超过 30,000 个 UTF-16 代码单元。
- **图片**　截图或粘贴图片后会先显示预览。发送时会短暂写入本轮临时目录，正常结束或取消后执行清理。历史保留附图标记和问答文字，不保存图片原文。回答中提到的图片内容仍可能进入后续上下文。
- **笔记**　已保存的笔记独立存储，清空对话不会删除它们。需要明确留在本机的文字，请使用「我的笔记」或 `/note`。自然语言和语音识别都有可能误判。本地记录没有应用级加密，请勿保存口令和密钥。
- **模型**　每轮调用 `codex exec`，沿用本机账号和相关配置。极光请求只读沙箱和临时会话，不会接管已打开的 Codex 聊天。停止请求可以阻止迟到的回复写回界面，已经发出的数据无法撤回。

## 测试与打包

在项目根目录执行对应命令。

| 命令 | 用途 |
| --- | --- |
| `npm test` | 测试分流、上下文、进程取消、语音、参数校验和打包白名单 |
| `npm run evaluate` | 离线运行两组中文指令样例，输出混淆矩阵和误判原句 |
| `npm run smoke` | 用独立临时目录启动 Electron，模拟语音、截图和回答，验证交互及重启持久化 |
| `npm run smoke:speech` | 用系统语音合成临时 WAV 并识别回读，不使用麦克风或扬声器 |
| `npm run build` | 类型检查与前端构建 |
| `npm run package:win` | 在 Windows x64 上生成 `artifacts/Aurora-win32-x64.zip` |

如需验证打包后的程序，先执行 `npm run package:win`，再运行以下命令。

```powershell
node tests/desktop.smoke.cjs artifacts/Aurora-win32-x64/Aurora.exe
node tests/windows-speech.smoke.cjs artifacts/Aurora-win32-x64/resources/app
```

<details>
<summary>可选的真实 Codex 联调，会使用当前账号的模型额度</summary>

只在需要联调时设置以下环境变量。测试会提交一道固定算术题和一张程序生成的双色图片。

```powershell
$env:AURORA_TEST_CODEX = '1'
$env:AURORA_TEST_IMAGE = '1'
try {
  npm run smoke
} finally {
  Remove-Item Env:AURORA_TEST_CODEX, Env:AURORA_TEST_IMAGE -ErrorAction SilentlyContinue
}
```

</details>

## 常见问题

**已登录 Codex，仍显示本地模式。** 检查设置中的开关和登录状态。如果电脑上有多个版本，可在启动极光前把 `AURORA_CODEX_PATH` 设为可信的 `codex.exe` 绝对路径。程序不会把 `.ps1` 或 `.cmd` 包装脚本当成原生客户端。

**能够打字，无法语音对话。** 先运行 `npm run smoke:speech` 检查中文语音组件。回读成功后再确认 Windows 的默认输入输出设备、麦克风权限和音量。

**为什么每次问答都要等一下？** 当前版本按轮启动 Codex，取得完整回复后再朗读。它支持手动打断，尚未实现连续双向通话、真人面部建模或口型同步。

## 毕业设计

建议题目为 **《基于 Codex Agent 的多模态桌面虚拟助手设计与实现》**。可以围绕一个可验证的问题展开研究，即怎样让常用指令在本机完成，同时减少误发给模型的请求。

实现重点包括中文指令分流、语音与图像输入、截图确认、上下文管理、取消后的状态一致性，以及虚拟形象的状态反馈。模型推理和语音引擎来自外部组件。答辩时可分别展示项目代码、第三方依赖和实测结果。

[系统设计与时序图](docs/architecture.md) · [实验记录与复现方法](docs/validation.md)

实现参考了 [Electron 进程模型](https://www.electronjs.org/docs/latest/tutorial/process-model)、[窗口采集接口](https://www.electronjs.org/docs/latest/api/desktop-capturer)、[Codex 非交互模式](https://developers.openai.com/codex/noninteractive/)、[Windows 语音识别](https://learn.microsoft.com/zh-cn/dotnet/api/system.speech.recognition.speechrecognitionengine) 和 [语音合成](https://learn.microsoft.com/zh-cn/dotnet/api/system.speech.synthesis.speechsynthesizer)。
