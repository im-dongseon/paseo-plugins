# Changelog

## 0.1.0 — 2026-12-02

- First release as a standalone plugin in `paseo-plugins`.
- Session (5-hour) and Weekly (7-day) windows from `GET ollama.com/api/balance`, with the reset times Ollama reports.
- Falls back to the remaining monthly included credit on credit plans.
- Reads the Ollama Cloud API key from OpenCode's `auth.json`; only a hash of the key identifies the account.
