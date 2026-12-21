# Security Policy

## Supported Versions

Security fixes are provided for the **latest published release** of **Discord Steward MCP**.

| Version | Supported |
| --- | --- |
| Latest release (`1.3.x`) | Yes |
| Older releases | No |

## Reporting a Vulnerability

If you discover a security vulnerability (for example, auth bypass in HTTP mode, SSRF/path-traversal via tool inputs, token disclosure, or safety-mode bypass):

1. **Please do not open a public issue** with exploit details.
2. Report it privately using **GitHub Security Advisories** (`Security` tab → *Report a vulnerability*) or contact the repository maintainer directly.
3. Include the version, transport mode (`stdio` or `--http`), reproduction steps, and expected vs. actual behavior — without real bot tokens or webhook secrets.

## Runtime Security Notes

- Always set a strong random **`MCP_AUTH_TOKEN`** when running in Streamable HTTP (`--http` / `MCP_HTTP_PORT`) mode.
- On live community servers, start with **`DISCORD_READ_ONLY=true`** or **`DISCORD_ALLOW_DESTRUCTIVE=false`**.
- `discord_list_webhooks` masks webhook URLs/tokens by default (`include_url: false`).
- If a Discord bot token is ever exposed, reset it immediately under **Bot → Reset Token** in the Discord Developer Portal.
