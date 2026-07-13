# xl

## Cursor 本机 Worker（Linux）

若希望 Cursor Agent 在你的 **本机 Linux** 执行（而非云端虚拟机），见：

- 一键脚本：`scripts/setup-cursor-worker-linux.sh`
- 管理命令：`scripts/cursor-worker-manage.sh`
- 详细说明：`docs/cursor-local-worker-linux.md`

本机快速开始：

```bash
chmod +x scripts/setup-cursor-worker-linux.sh
./scripts/setup-cursor-worker-linux.sh
```

然后在 https://cursor.com/agents 新建任务时，选择你的机器名作为运行环境。
