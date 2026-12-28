# Changelog

## 0.1.0 — 2026-12-28

- First release: browses pi Telegram bot sessions from `~/.pi/agent/sessions/--home-ubuntu--/` in Paseo, read-only.
- Lists sessions grouped by date with message count and relative time; shows user and assistant messages with timestamps.
- Continues a conversation as a seed prompt for a new agent (defaults: provider `pi`, model `ollama-cloud/deepseek-v4.1-flash:1214`, cwd `/home/ubuntu/scratch/pi`).
- Copies the transcript or the seed to the clipboard.
