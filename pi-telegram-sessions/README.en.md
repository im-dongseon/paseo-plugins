# pi-telegram-sessions

Browses the pi Telegram bot's sessions inside Paseo, read-only, and continues a chosen conversation as the first prompt of a new Paseo agent.

한국어: [README.md](README.md)

## How it works

- Source: `~/.pi/agent/sessions/--home-ubuntu--/*.jsonl` (the pi Telegram bot's session store). Set `PI_TELEGRAM_SESSIONS_DIR` to use another directory.
- Only files carrying a Telegram marker (a `[telegram]` user message or a `telegram-*` custom message) are listed.
- The session list is grouped by date and shows the title, message count, and last activity time.
- The transcript view shows user and assistant text only (no thinking or tool results) with message timestamps. Assistant replies render as Markdown.
- **Continue this conversation** creates a new agent whose first prompt is the conversation wrapped in a quoted seed block. Defaults: provider `pi`, model `ollama-cloud/deepseek-v4.1-flash:1214`, cwd `/home/ubuntu/scratch/pi`; all editable under advanced settings.
- Copies the whole transcript or the seed to the clipboard.

## Install

```bash
git clone https://github.com/im-dongseon/paseo-plugins.git
paseo plugin install "$PWD/paseo-plugins/pi-telegram-sessions"
```

Requires Paseo 0.18.2 or newer.

## Permissions and limits

- Server code reads only `.jsonl` files in the session directory above. A session id is the file name stem, validated by a strict regex.
- Everything read stays inside the local Paseo daemon and is never sent elsewhere.
- Editing or deleting session files and live subscriptions are not supported.
