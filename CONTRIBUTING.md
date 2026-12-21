# Contributing to Discord Steward MCP

Thank you for contributing to **Discord Steward MCP**! Whether you are reporting a bug, proposing a new Discord REST API tool, or improving docs, please follow these guidelines.

## Core Principles

1. **Zero External Dependencies:**
   - Keep `index.mjs` as a single self-contained **Node.js 18+ ESM** file using only built-in `node:*` modules (`node:crypto`, `node:fs`, `node:http`, `node:path`, `node:readline`, `node:url`) and native `fetch`.
   - Do **not** add npm runtime dependencies to `package.json`.

2. **Security & Validation First:**
   - Validate all Discord ID path parameters with `requireSnowflake()`.
   - Classify every new tool accurately in `READ_ONLY_TOOLS` (if read-only) or `DESTRUCTIVE_TOOLS` (if it deletes data).
   - Never expose bot tokens or secret webhook URLs by default (`include_url` must remain opt-in).
   - Keep HTTP mode protected by constant-time `Authorization: Bearer <MCP_AUTH_TOKEN>` verification (`crypto.timingSafeEqual`).

3. **Keep Metadata & Docs in Sync:**
   - When adding or changing tools, flags, or versions, update `package.json`, `plugin.json`, `README.md`, and `skills/discord-steward/SKILL.md` together.
   - Respect the `GPL-3.0-only` license.

## Local Verification

Before opening a pull request:

1. Run syntax validation:
   ```bash
   node --check index.mjs
   ```
2. Verify both **stdio** (`initialize`, `tools/list`, `DISCORD_READ_ONLY=true`, `DISCORD_ALLOW_DESTRUCTIVE=false`) and **Streamable HTTP** (`--http`, `GET /health`, auth `401`, `POST /mcp`).
3. Confirm `plugin.json`, `mcp_config.json`, and `package.json` parse cleanly as valid JSON.
4. Make sure no `.env` files, `DISCORD_BOT_TOKEN`, `MCP_AUTH_TOKEN`, webhook URLs, or personal server IDs appear in your diff.

## Opening a Pull Request

- Keep PRs focused on a single fix, tool group, or documentation improvement.
- Complete the checklist in the PR template and note how you tested your change.

## Reporting Bugs & Suggesting Features

Use the **Issue Templates** under the **Issues** tab so reports include your Node.js version, transport/client setup, safety flags, and reproduction steps. **Never paste real tokens or webhook URLs into public issues.**
