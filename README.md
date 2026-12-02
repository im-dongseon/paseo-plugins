# paseo-plugins

[Paseo](https://paseo.sh) plugins, one folder per plugin. Each folder is a standalone plugin with its own `paseo-plugin.json` and `package.json`, installed by path.

| Plugin | What it does |
| --- | --- |
| [`ollama-usage`](ollama-usage) | Ollama Cloud session (5h) and weekly (7d) usage with reset times, in Paseo's Usage list |

## Install a plugin

```bash
git clone https://github.com/im-dongseon/paseo-plugins.git
paseo plugin install "$PWD/paseo-plugins/ollama-usage"
```

Each plugin's folder has its own README with setup notes.

## Add a plugin

Create `plugin-id/` with `paseo plugin init` (or by hand), make sure `npm run typecheck` passes inside it, then add a row to the table above.
