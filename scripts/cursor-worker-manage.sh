#!/usr/bin/env bash
# Quick helpers for the Cursor My Machines worker on Linux

set -euo pipefail

ENV_FILE="${HOME}/.config/cursor-worker/env"

load_env() {
  if [[ -f "$ENV_FILE" ]]; then
    # shellcheck disable=SC1090
    source "$ENV_FILE"
  fi
  export PATH="${HOME}/.local/bin:${PATH}"
}

usage() {
  cat <<'EOF'
Usage: ./scripts/cursor-worker-manage.sh <command>

Commands:
  status     Show systemd service status
  start      Start background worker service
  stop       Stop background worker service
  restart    Restart background worker service
  logs       Follow worker logs
  debug      Run Cursor worker preflight diagnostics
  foreground Start worker in foreground (Ctrl+C to stop)
EOF
}

cmd="${1:-}"
if [[ -z "$cmd" || "$cmd" == "-h" || "$cmd" == "--help" ]]; then
  usage
  exit 0
fi

load_env

case "$cmd" in
  status)
    systemctl --user --no-pager status cursor-worker.service
    ;;
  start)
    systemctl --user start cursor-worker.service
    systemctl --user --no-pager status cursor-worker.service
    ;;
  stop)
    systemctl --user stop cursor-worker.service
    ;;
  restart)
    systemctl --user restart cursor-worker.service
    systemctl --user --no-pager status cursor-worker.service
    ;;
  logs)
    journalctl --user -u cursor-worker.service -f
    ;;
  debug)
    agent worker debug
    ;;
  foreground)
    agent worker start \
      --name "${CURSOR_WORKER_NAME:-$(hostname -s)}" \
      --worker-dir "${CURSOR_WORKER_DIR:-$(pwd)}" \
      --verbose
    ;;
  *)
    err() { printf 'Unknown command: %s\n' "$1" >&2; }
    err "$cmd"
    usage
    exit 1
    ;;
esac
