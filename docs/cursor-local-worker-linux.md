# Cursor 本机 Worker 配置指南（Linux）

让 Cursor Cloud Agent 在你的 **本机 Linux** 上执行命令、读写文件，而不是只在云端虚拟机里跑。

官方文档：[My Machines](https://cursor.com/docs/cloud-agent/my-machines)

## 前提

- Linux（桌面或服务器均可）
- 能访问外网 HTTPS（`api2.cursor.sh`）
- 已安装 `curl`、`git`
- 有 Cursor 账号（与网页 Agent 同一账号）

## 一键配置（推荐）

在你本机终端执行：

```bash
# 1. 克隆仓库（如果还没有）
git clone https://github.com/18679972923-dotcom/xl.git
cd xl

# 2. 拉取最新配置脚本
git pull

# 3. 运行一键安装（会安装 CLI、登录、创建 systemd 服务）
chmod +x scripts/setup-cursor-worker-linux.sh
./scripts/setup-cursor-worker-linux.sh
```

可选：自定义机器名并立即前台启动测试：

```bash
WORKER_NAME=my-linux-pc START_WORKER=1 ./scripts/setup-cursor-worker-linux.sh
```

## 手动配置（逐步）

### 1. 安装 Cursor CLI

```bash
curl https://cursor.com/install -fsS | bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc
source ~/.bashrc
agent --version
```

### 2. 登录

```bash
agent login
agent status
```

### 3. 启动 Worker

在你的项目目录里：

```bash
cd ~/projects/xl
agent worker start --name "my-linux-pc" --worker-dir "$(pwd)" --verbose
```

保持这个进程运行，或改用下面的 systemd 后台服务。

### 4. 在网页使用本机

1. 打开 https://cursor.com/agents
2. 新建任务
3. 在 **环境 / 机器** 下拉框选择 `my-linux-pc`
4. 发送任务

## 后台自启（systemd）

一键脚本会自动创建 `~/.config/systemd/user/cursor-worker.service`。

手动管理：

```bash
./scripts/cursor-worker-manage.sh status
./scripts/cursor-worker-manage.sh start
./scripts/cursor-worker-manage.sh logs
./scripts/cursor-worker-manage.sh debug
```

确保用户服务在登录后可用：

```bash
loginctl enable-linger "$USER"
```

## 验证是否生效

Worker 启动后，在 cursor.com/agents 新建任务，环境选你的机器名，然后发送：

```text
帮我读取本机 CPU、内存、磁盘，并列出当前运行的前 20 个进程
```

如果返回的是你本机的 `hostname`、真实内存大小和进程列表，说明配置成功。

## 常见问题

### 网页里看不到我的机器

- 确认 `agent worker start` 或 systemd 服务正在运行
- 运行 `agent worker debug` 检查认证和网络
- 确认登录账号与网页 Agent 是同一个

### 任务还是跑在云端

- 新建任务时 **必须手动选择** 你的机器名，不要选默认云端环境
- 当前这次对话来自 Web Cloud Agent，无法自动切到你本机

### 防火墙 / 代理

Worker 只需 **出站 HTTPS**，无需开放入站端口。

如需代理：

```bash
export HTTPS_PROXY=http://proxy:port
agent worker start --name my-linux-pc --worker-dir /path/to/repo
```

### 多个项目

每个 git 仓库需要在对应目录单独启动 worker：

```bash
cd /path/to/repo-a && agent worker start --name my-pc-a --worker-dir "$(pwd)"
cd /path/to/repo-b && agent worker start --name my-pc-b --worker-dir "$(pwd)"
```

## 架构说明

```mermaid
flowchart LR
  A[你在 cursor.com/agents 发任务] --> B[Cursor 云端推理]
  B --> C[Worker 本机执行]
  C --> D[终端 / 文件 / 本地 MCP]
  D --> B
```

- **推理**：Cursor 云端
- **执行**：你的 Linux 本机
- **网络**：Worker 主动连 Cursor，无需端口映射
