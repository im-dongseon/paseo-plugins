# paseo-plugins

[Paseo](https://paseo.sh) plugins, one folder per plugin. Each folder is a standalone plugin with its own manifest, `package.json`, README, CHANGELOG, and a copy of the license.

한국어: [README.md](README.md)

| Plugin | Version | Requires |
| --- | --- | --- |
| [`pi-telegram-sessions`](pi-telegram-sessions) | 0.1.0 | Paseo >= 0.18.2 |
| [`ollama-usage`](ollama-usage) | 0.1.0 | Paseo >= 0.11.0 |

## pi-telegram-sessions — 0.1.0

Browses the pi Telegram bot's sessions inside Paseo, read-only, and continues a chosen conversation as a seed for a new Paseo agent. Includes date-grouped lists, message timestamps, Markdown replies, and transcript or seed copy.

Requires the pi Telegram session store (`~/.pi/agent/sessions/--home-ubuntu--/`) on the daemon machine. Details in [`pi-telegram-sessions/README.en.md`](pi-telegram-sessions/README.en.md).

```bash
paseo plugin install "$PWD/paseo-plugins/pi-telegram-sessions"
```

## ollama-usage — 0.1.0

Adds Ollama Cloud to Paseo's Usage list: the 5-hour session window and the 7-day weekly window, each with the reset time Ollama reports. On credit plans, where those windows do not exist, it shows the remaining included credit instead.

Reads the Ollama Cloud API key that OpenCode stores in `auth.json` and calls `ollama.com/api/balance`; the key is never stored or returned. Paseo caches usage reports for five minutes. Details in [`ollama-usage/README.en.md`](ollama-usage/README.en.md).

```bash
paseo plugin install "$PWD/paseo-plugins/ollama-usage"
```

## Install

```bash
git clone https://github.com/im-dongseon/paseo-plugins.git
```

Then install the folders you want with the command shown under each plugin. A directory install follows the working copy, so `git pull` plus `paseo plugin reload <id>` picks up changes.

## Add a plugin

Create `plugin-id/` with `paseo plugin init` (or by hand), make sure `npm run typecheck` passes inside it, add a CHANGELOG entry and a LICENSE copy, then add it to the table above.

## License

Apache-2.0. See [LICENSE](LICENSE).
