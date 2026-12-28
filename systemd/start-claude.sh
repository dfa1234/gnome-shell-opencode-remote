#!/usr/bin/env bash
set -euo pipefail

claude="$HOME/.local/bin/claude"
sessions=$("$claude" agents --json)
for pid in $(jq -r '.[] | select(.cwd == env.PWD and .kind == "background" and .name == "repositories") | .pid // empty' <<< "$sessions"); do
    if jq -e '.bridgeSessionId' "$HOME/.claude/sessions/$pid.json" >/dev/null 2>&1; then
        exit 0
    fi
done

exec "$claude" --bg --remote-control repositories --name repositories --permission-mode default
