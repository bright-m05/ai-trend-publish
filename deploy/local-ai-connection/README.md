# 本地AI连接

在安装 Codex 的机器上运行这个独立服务，让 TrendPublish 或支持 OpenAI Chat Completions 协议的客户端调用 Codex。当前支持文字、函数调用和生图。服务复用运行用户已有的 ChatGPT 登录，无需 OpenAI 平台 API Key。

## 启动

准备 Node.js 22 或更新版本，以及支持 App Server 和图片工具的 Codex CLI。用同一个系统用户运行 `codex login status`。如果该用户尚未用 ChatGPT 登录，请先运行 `codex login`。本项目在 Linux、Node.js 22 和 Codex CLI 0.177.4 上实际验证过。

把本目录下载到运行 Codex 的机器，在这个目录执行：

```sh
node bridge.mjs init
node bridge.mjs doctor
node bridge.mjs serve
```

`init` 在当前目录创建 `config.json`，生成一个随机桥接密钥。已有配置会保留。命令最后可加配置文件路径，例如 `node bridge.mjs serve /path/to/config.json`。本地监听时可以在另一个终端运行 `node bridge.mjs test`，用实际请求检查文字连接。

## 在 TrendPublish 配置

在「设置 → 连接 → 新建连接 → 模型与生成」里添加所需连接。

| 分组 | 连接 | 用途 |
| --- | --- | --- |
| 对话与向量模型 | 本地对话 | 对话、写稿和资料工具调用 |
| 联网搜索引擎 | 本地搜索 | 使用 Codex 实时搜索公开网页并返回标题、原文链接和摘要 |
| 图片生成 | 本地生图 | 内容方案或排版流程里的图片生成 |

如果 TrendPublish 与桥接服务在同一网络命名空间，两项连接都使用 `http://127.0.0.1:18081/v1`。桥接密钥填 `config.json` 里的 `token`。如果使用较早的 TrendPublish，可用「OpenAI Compatible」配置文字连接并把默认模型填为 `codex`。生图使用本仓库里的「本地生图」连接器。

如果 TrendPublish 在 Docker 或虚拟机里，将 `host` 改成容器或虚拟机可访问的宿主机地址，并把桥接地址填成该地址加 `:18081/v1`。可以再用 `clients` 限制允许访问的来源 IP。Docker 内部的 `127.0.0.1` 指向当前容器。桥接地址只需在受信任的本机或私有网络内可达。跨机器连接时，两台机器都要能访问该私有网络。

### 使用 Docker Compose 启动带这两个连接器的工作台

在 fork 源码或包含 Docker Compose 的发布压缩包根目录操作。首次部署时把 `.env.example` 复制到 `config/.env`，设置强随机的 `TRENDPUBLISH_API_KEY`，并创建 `data/`。已有安装可以沿用自己的配置和数据目录。

```sh
docker compose -f docker-compose.yml -f deploy/local-ai-connection/compose.yml up -d --build
```

打开 `http://localhost:8000/dashboard/`。如果桥接跑在 Docker 宿主机，容器内可尝试 `http://host.docker.internal:18081/v1`。在 Linux 上，先用 `docker network inspect bridge` 找到宿主机 Docker 网桥地址，并让桥接的 `host` 监听该地址。Compose 补充了 `host.docker.internal` 映射。运行在虚拟机或另一台机器上的 TrendPublish，使用实际可达的桥接地址。

## 配置项

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `host` | `127.0.0.1` | 监听 IP |
| `port` | `18081` | 监听端口 |
| `token` | 初始化时生成 | 客户端发送 `Authorization: Bearer <token>` |
| `clients` | `[]` | 允许的来源 IP。空数组允许所有能连到监听地址且持有密钥的客户端 |
| `codexBin` | 从 PATH 查找 | 可指定 Codex 可执行文件。Windows 支持 `codex.exe` 和 npm 安装的 `@openai/codex/bin/codex.js` |
| `instructionsFile` | 空 | 可选 Markdown 写作规则文件，相对于配置文件目录 |
| `images` | `true` | 是否开启本地生图 |
| `search` | `true` | 是否开放独立的 Codex 联网搜索接口 |

服务使用当前用户的 Codex 登录。每次模型调用使用临时会话。需要开机启动时，用该用户的进程管理器运行 `node bridge.mjs serve`，并指定配置文件的绝对路径。保持配置文件和桥接密钥私有。

## 接口

- `GET /healthz` 检查桥接进程是否在线。
- `GET /v1/models` 返回模型名 `codex`。
- `POST /v1/chat/completions` 接受文字消息、函数定义和函数结果。支持 JSON 以及 SSE 格式。SSE 会在回复完成后发出结果。
- `POST /v1/search` 接受 `query`、可选的 `limit`、`language`、`timeRange` 和 `includeDomains`，返回 `results`。只在搜索请求中开启实时联网。
- `POST /v1/images/generations` 使用模型 `codex`，每次生成一张图，返回 Base64 和图片类型。尺寸和宽高比作为生图提示，实际输出由图片工具决定。能否生图取决于所登录账号的图片能力和额度。
