## Summary

<!-- Briefly describe what this PR changes and why. -->

## Checklist

- [ ] **Zero External Dependencies:** Pure Node.js 18+ ESM using built-in `node:*` modules only (`package.json` `dependencies` remains empty).
- [ ] **Syntax & Tests:** Passed `node --check index.mjs` and verified relevant **stdio** / **Streamable HTTP** behavior.
- [ ] **Safety & Validation:** New ID path parameters use `requireSnowflake()`; new tools are properly classified in `READ_ONLY_TOOLS` / `DESTRUCTIVE_TOOLS`.
- [ ] **Docs & Metadata Synced:** Updated `README.md`, `package.json`, `plugin.json`, and `skills/discord-steward/SKILL.md` where applicable.
- [ ] **No Secrets:** No `.env`, bot tokens, `MCP_AUTH_TOKEN`, webhook URLs, or personal server IDs included in the diff.
