# paseo-plugins

[Paseo](https://paseo.sh) plugins, one folder per plugin. Each folder is a standalone plugin with its own `paseo-plugin.json` and `package.json`, installed by path.

| Plugin | Version | What it does |
| --- | --- | --- |
| [`hermes-sessions`](hermes-sessions) | 0.1.0 | Read Hermes Discord·Telegram gateway conversations in Paseo, and continue one as a new agent |
| [`ollama-usage`](ollama-usage) | 0.1.0 | Ollama Cloud session (5h) and weekly (7d) usage with reset times, in Paseo's Usage list |

## Install a plugin

```bash
git clone https://github.com/im-dongseon/paseo-plugins.git

paseo plugin install "$PWD/paseo-plugins/ollama-usage"
paseo plugin install "$PWD/paseo-plugins/hermes-sessions"
```

Each plugin's folder has its own README and CHANGELOG with setup notes.

## Add a plugin

Create `plugin-id/` with `paseo plugin init` (or by hand), make sure `npm run typecheck` passes inside it, add a CHANGELOG entry, then add a row to the table above.

## License

Apache-2.0. See [LICENSE](LICENSE).
