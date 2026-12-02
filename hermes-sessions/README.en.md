# Hermes sessions (Paseo plugin)

Version `0.1.0` · Requires Paseo `>=0.17.3`

Browses the Hermes gateway's **Discord and Telegram conversations read-only** inside the Paseo UI, and passes a transcript to a new session as its first prompt so the conversation can continue.

- A `Hermes sessions` item at the top of the sidebar opens the list and full-text screens.
- Source filter (all · Discord · Telegram), with title, last activity, and message count.
- **Continue this conversation** on the full-text screen: wraps the transcript as a seed, creates a new Paseo agent, and opens it immediately. The provider and working directory are resolved automatically, so it takes one step with no input (use `Advanced` only to change them).
- Design: [design.md](design.md) · Issue: [#80](https://github.com/im-dongseon/homelab/issues/80)

한국어: [README.md](README.md)

## Install

```bash
cd ~/dev/paseo-plugins/hermes-sessions
npm install                     # devDependencies for typecheck and tests
npm run typecheck

paseo plugin install "$PWD"     # directory install (the working copy is the installation)
paseo plugin ls                 # expect STATUS=running
```

If it is already installed, edit the source at the same path and apply the change with:

```bash
paseo plugin reload paseo-hermes-sessions
```

## Verify

```bash
npm run typecheck
node --test tests/              # SQLite fixture plus a read-only smoke run on the real state.db
```

The tests build a temporary SQLite fixture to check the list, full-text, and seed rules, then read `~/.hermes/state.db` once, read-only.

## How it works

- Data: `$HERMES_HOME/state.db` (`~/.hermes`) and `profiles/*/state.db`. It runs `sqlite3 -readonly -json` with an absolute path and never writes to the originals.
- `sqlite3 -json` emits 0x00–0x1F control characters as `\uXXXX` but drops the backslash, so text columns are read with `hex()` and restored as UTF-8.
- Values go through a Zod contract and a server-side regular-expression re-check (two layers). The sqlite3 CLI has no bind parameters.
- Seed modes: `auto` (everything up to 40 messages, otherwise the most recent 40) / `recent` / `full`. Budget: 4,000 characters per message and 60,000 in total. Quote boundaries use a nonce that changes per call, and boundary strings and `### ` lines in the body are neutralised.

## Limitations

- Paseo cannot take over the gateway session itself (ACP `session/load`, `resume`, and `fork` are all refused by the Hermes runtime guard). "Continue" moves the transcript into a new session instead.
- The original session's model, tool state, and compaction summary are not copied.
- With several profiles, list entries carry a profile label.

## Remove

```bash
paseo plugin remove paseo-hermes-sessions
```

There are no saved settings, so removing the plugin loses no data.
