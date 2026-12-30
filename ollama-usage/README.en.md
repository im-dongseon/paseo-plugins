# ollama-usage

Ollama Cloud usage in [Paseo](https://paseo.sh)'s Usage list: the 5-hour session window and the 7-day weekly window, each with the reset time Ollama reports.

```
Session   8.7% used · resets 12-02 04:00Z
Weekly   15.1% used · resets 12-07 00:00Z
```

한국어: [README.md](README.md)

## How it works

A Paseo usage source. On refresh it reads the Ollama Cloud API key from `OLLAMA_API_KEY` first, falling back to `~/.local/share/opencode/auth.json` (or `$XDG_DATA_HOME/opencode/auth.json`), and calls `GET https://ollama.com/api/balance`. The key is never stored, logged, or returned; only a hash identifies the account. Paseo caches usage reports for five minutes.

Credit plans (monthly USD allowance) have no session or weekly windows; the plugin then shows the remaining included credit instead.

## Install

```bash
git clone https://github.com/im-dongseon/paseo-plugins.git
paseo plugin install "$PWD/paseo-plugins/ollama-usage"
```

Requires Paseo 0.11 or later and either `OLLAMA_API_KEY` in the daemon environment or an Ollama Cloud login in OpenCode.

## Notes

- `GET ollama.com/api/balance` is documented at <https://docs.ollama.com/api/balance>.
- Local models do not count toward either window.
