# Ollama Cloud 사용량

Shows Ollama Cloud's usage windows in Paseo's Usage list.

## What it shows

- **Session** — usage of the 5-hour window, with the reset time Ollama reports.
- **Weekly** — usage of the 7-day window, with its reset time.
- On credit plans (monthly USD allowance instead of windows), the remaining included credit.

Ollama reports how much of each window is used and when it resets, so both values come straight from the provider. Nothing is estimated locally.

## How it works

The plugin registers a usage source with the Paseo daemon. On refresh it reads the Ollama Cloud API key from `OLLAMA_API_KEY` first, falling back to OpenCode's `~/.local/share/opencode/auth.json` (or `$XDG_DATA_HOME/opencode/auth.json`), and calls `GET https://ollama.com/api/balance` with that key. The key is never copied, logged, or returned; only a hash of it is used as the account identifier.

Paseo caches usage reports for five minutes. The Ollama endpoint allows ten requests per minute per user, so this stays well inside the limit.

## Setup

Provide `OLLAMA_API_KEY` to the Paseo daemon environment (for example via OpenBao / `bao-env-exec`), or sign in to Ollama Cloud once with OpenCode so `auth.json` holds an `ollama-cloud` key. No key is stored by the plugin itself.

## Limits

- The endpoint is documented at `docs.ollama.com/api/balance`, but it is the one the Ollama settings page uses; a change there can break the reading until the plugin is updated.
- Only the two windows (or the credit balance) are reported. Per-model breakdown is not part of this response.
- Local models do not count toward either window.
