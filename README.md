# Discord Steward MCP

Zero-dependency Node.js **Model Context Protocol (MCP)** server and **Antigravity Plugin** for full Discord server management — roles, channels, human-readable permissions, forums, threads, embeds, reactions, webhooks, audit logs, and **Community Onboarding**.

## Highlights

- **Zero-install `npx` launch:** Run directly from GitHub with a single `npx` command — no clone or build step required.
- **Single file, zero dependencies:** Pure Node.js ESM (`index.mjs`), no `node_modules` bloat.
- **Dual transport (stdio + Streamable HTTP):** Works locally in Antigravity / Claude Desktop / Cursor / VS Code **and** over `POST /mcp` (with mandatory Bearer token auth) for browser AI clients like **ChatGPT Web** and **Claude Web**.
- **Human-readable permissions:** Decodes and encodes Discord permission bitfields using `BigInt` (e.g. `VIEW_CHANNEL`, `SEND_MESSAGES`, `MANAGE_THREADS`) instead of raw integers.
- **Real server administration:** Manages roles, categories, channels, per-channel overwrites, Forum guidelines/tags/posts, threads, embeds, reactions, webhooks, audit logs, and Community Onboarding.
- **Built-in safety modes:** Guard production servers with `DISCORD_READ_ONLY=true` and `DISCORD_ALLOW_DESTRUCTIVE=false`.
- **Built-in rate-limit handling:** Automatically retries once on HTTP `429` responses using Discord's `retry_after`.
- **Token-safe by default:** `discord_list_webhooks` hides secret webhook tokens/URLs unless `include_url: true` is explicitly passed.

## Real-World Workflows

Instead of clicking through 20 Discord settings pages, describe the outcome in plain English:

### 1. One-Prompt Server Bootstrap
> *"Create a `#patch-notes` forum with `Release`, `Fix`, and `Docs` tags (require a tag), create a `Moderator` role in `#5865F2` with message/thread management permissions, and turn on Community Onboarding."*

Tool chain: `discord_get_guild_overview` → `discord_create_channel` → `discord_edit_channel` (tags, then `flags: 16`) → `discord_create_role` → `discord_set_onboarding`.

### 2. Audit & Moderation Digest
> *"Check the last 20 audit log entries and summarize who changed roles, channels, or permissions."*

Tool chain: `discord_list_guilds` → `discord_get_audit_log` (`limit: 20`) — works cleanly with **`DISCORD_READ_ONLY=true`**.

### 3. Release / CI Webhook Automation
> *"Create a `GitHub Releases` webhook in `#announcements` and verify the existing webhooks without exposing their URLs."*

Tool chain: `discord_create_webhook` (returns URL once for your CI secret) → `discord_list_webhooks` (`include_url: false` by default).

## What It Does Not Do

- **No persistent Gateway bot daemon:** Pure Discord REST API v10 — no WebSocket session, real-time message listeners, or always-on background process.
- **No voice audio:** Does not stream audio or manage live voice connections.
- **No member kick/ban/timeout moderation:** Focused on server architecture (roles, channels, permissions, forums, threads, embeds, webhooks, onboarding, and audit logs).

## Requirements

- **Node.js 18+** (uses built-in `fetch`, `node:fs`, `node:path`, `node:readline`)
- A **Discord Bot Token**

## Quick Start

### One-Command Launch (`npx`)

```bash
DISCORD_BOT_TOKEN=your_bot_token npx -y github:realHachiDog/Discord-Steward-MCP
```

### Installing with an AI Agent

Paste this into Antigravity, Claude Code, Cursor, or Windsurf:

> Clone `https://github.com/realHachiDog/Discord-Steward-MCP.git`, verify it with `node --check index.mjs`, copy `.env.example` to `.env` (leave the token placeholder for me to fill in), and register `index.mjs` as a stdio MCP server named `discord-steward`.

### 1. Create & Invite a Discord Bot

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) and create a **New Application**.
2. Open the **Bot** tab, copy your **Bot Token**, and (only if you want to read other users' message text) enable **Message Content Intent**.
3. Invite the bot to your server using the invite URL below (replace `YOUR_CLIENT_ID` with your Application ID):

   - **Initial full-server bootstrap only (`permissions=8`, `Administrator`)** — narrow permissions afterward once your roles/channels are set up:

     ```text
     https://discord.com/oauth2/authorize?client_id=YOUR_CLIENT_ID&permissions=8&integration_type=0&scope=bot
     ```

   - **Least-privilege alternative (`permissions=93184`)** — read/post/embed/pin only, no `Administrator`. See [Bot Intents & Least-Privilege Permissions](#bot-intents--least-privilege-permissions) for the full breakdown.

### 2. Add to Your MCP Client

#### Option A: Antigravity Plugin (Recommended for Antigravity IDE)

This repository doubles as a native **Antigravity Plugin** (`plugin.json`, `mcp_config.json`, `assets/logo.svg`, and the bundled `skills/discord-steward/SKILL.md` guide covering Discord API quirks and safe server administration).

- **macOS / Linux:**

  ```bash
  git clone https://github.com/realHachiDog/Discord-Steward-MCP.git ~/.gemini/config/plugins/discord-steward
  cd ~/.gemini/config/plugins/discord-steward
  cp .env.example .env
  ```

- **Windows (PowerShell):**

  ```powershell
  git clone https://github.com/realHachiDog/Discord-Steward-MCP.git "$env:USERPROFILE\.gemini\config\plugins\discord-steward"
  cd "$env:USERPROFILE\.gemini\config\plugins\discord-steward"
  Copy-Item .env.example .env
  ```

Add your `DISCORD_BOT_TOKEN` to `.env`, then open **Plugins / Customizations** in Antigravity to toggle **Discord Steward** on or off in one click.

*(On Windows, if `node` is not in Antigravity's GUI `PATH`, update `"command"` in the plugin's `mcp_config.json` to the full path of `node.exe`, e.g. `C:\\Program Files\\nodejs\\node.exe`.)*

#### Option B: Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "discord-steward": {
      "command": "npx",
      "args": ["-y", "github:realHachiDog/Discord-Steward-MCP"],
      "env": {
        "DISCORD_BOT_TOKEN": "your_discord_bot_token_here",
        "DISCORD_ALLOW_DESTRUCTIVE": "false"
      }
    }
  }
}
```

#### Option C: Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "discord-steward": {
      "command": "npx",
      "args": ["-y", "github:realHachiDog/Discord-Steward-MCP"],
      "env": {
        "DISCORD_BOT_TOKEN": "your_discord_bot_token_here",
        "DISCORD_ALLOW_DESTRUCTIVE": "false"
      }
    }
  }
}
```

#### Option D: VS Code (`.vscode/mcp.json`)

```json
{
  "inputs": [
    {
      "id": "discord_bot_token",
      "type": "promptString",
      "description": "Discord Bot Token",
      "password": true
    }
  ],
  "servers": {
    "discord-steward": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "github:realHachiDog/Discord-Steward-MCP"],
      "env": {
        "DISCORD_BOT_TOKEN": "${input:discord_bot_token}",
        "DISCORD_ALLOW_DESTRUCTIVE": "false"
      }
    }
  }
}
```

#### Option E: Local Clone + `.env` (Any Stdio MCP Client)

```bash
git clone https://github.com/realHachiDog/Discord-Steward-MCP.git
cd Discord-Steward-MCP
node --check index.mjs
cp .env.example .env
```

```json
{
  "mcpServers": {
    "discord-steward": {
      "command": "node",
      "args": ["/path/to/Discord-Steward-MCP/index.mjs"]
    }
  }
}
```

*(On Windows, use escaped backslashes and the full path to `node.exe` if `node` is not in your GUI app's `PATH`, e.g. `C:\\Program Files\\nodejs\\node.exe`.)*

#### Option F: ChatGPT Web / Claude Web (Streamable HTTP + Tunnel)

No hosted server is required — run the built-in **Streamable HTTP** endpoint (`POST /mcp`) on your own machine with Bearer authentication and expose it through a free tunnel:

1. Start the server locally with a strong random `MCP_AUTH_TOKEN`:

   ```bash
   DISCORD_BOT_TOKEN=your_bot_token \
   MCP_AUTH_TOKEN=replace_with_a_long_random_secret \
   DISCORD_ALLOW_DESTRUCTIVE=false \
   MCP_HTTP_PORT=3000 \
   node index.mjs
   ```

   *(CLI flags also work: `node index.mjs --http --port 3000 --host 127.0.0.1`.)*

2. Expose `http://127.0.0.1:3000` over HTTPS using a tunnel such as Cloudflare Quick Tunnel, ngrok, or ChatGPT's built-in **Tunnel** tab:

   ```bash
   cloudflared tunnel --url http://127.0.0.1:3000
   ```

3. In **ChatGPT → Plugins / Add custom MCP server**, enter:
   - **URL:** `https://<your-tunnel-url>/mcp`
   - **Auth:** Bearer token matching your `MCP_AUTH_TOKEN`
   - **Health check:** `GET https://<your-tunnel-url>/health`

*(HTTP mode refuses to start without `MCP_AUTH_TOKEN` unless you explicitly set `MCP_ALLOW_UNAUTHENTICATED=true` on a trusted private network.)*

- **CORS & binding:** Binds to `127.0.0.1` by default; `OPTIONS /mcp` returns `Access-Control-Allow-Origin: *` for browser MCP clients, while access is gated by constant-time `Authorization: Bearer <MCP_AUTH_TOKEN>`.
- **Limits & retries:** Enforces a `1 MB` JSON body limit (`HTTP 413`) and automatically retries Discord `429` rate limits once (capped at `10s`). There is no built-in HTTP-layer IP rate limiter, so keep `MCP_AUTH_TOKEN` private behind your tunnel or reverse proxy.

## Safety Modes

Protect production communities with two optional environment variables (supported in `.env` or your client's `env` block):

| Variable | Allowed Values | Behavior |
| --- | --- | --- |
| `DISCORD_READ_ONLY` | `true` / `1` / `yes` / `on` (default: `false`) | Allows **only** the 6 read-only tools (`discord_list_guilds`, `discord_get_guild_overview`, `discord_read_messages`, `discord_list_threads`, `discord_list_webhooks`, `discord_get_audit_log`). Every write tool fails immediately with a clear error before calling Discord. |
| `DISCORD_ALLOW_DESTRUCTIVE` | `false` / `0` / `no` / `off` (default: `true`) | Blocks permanent deletions (`discord_delete_role`, `discord_delete_channel`, `discord_delete_channel_permission`, `discord_delete_message`) while keeping creates, edits, pins, reactions, threads, and audit logs enabled. |

## Available Tools (25)

| Tool | Description |
| --- | --- |
| `discord_list_guilds` | List all Discord servers the bot is a member of |
| `discord_get_guild_overview` | Fetch server metadata, roles (decoded permissions), and channels (with overwrites and forum tag IDs) |
| `discord_create_role` | Create a role with hex color, permission names, hoist, and mentionable flags |
| `discord_edit_role` | Update a role's name, color, permissions, hoist, or mentionable flags |
| `discord_delete_role` | Delete a role *(blocked when `DISCORD_ALLOW_DESTRUCTIVE=false`)* |
| `discord_reorder_roles` | Reorder role hierarchy positions |
| `discord_create_channel` | Create a `text`, `voice`, `category`, `announcement`, `stage`, or `forum` channel |
| `discord_edit_channel` | Edit name, topic/guidelines, parent, position, slowmode, or forum tags/layout/flags |
| `discord_set_channel_permission` | Set role (`type=0`) or member (`type=1`) allow/deny permission overwrites |
| `discord_delete_channel_permission` | Remove a permission overwrite from a channel or category *(blocked when `DISCORD_ALLOW_DESTRUCTIVE=false`)* |
| `discord_delete_channel` | Delete a channel or category *(blocked when `DISCORD_ALLOW_DESTRUCTIVE=false`)* |
| `discord_read_messages` | Read recent messages from a channel (1–100) |
| `discord_send_message` | Send plain text and/or a formatted embed |
| `discord_edit_message` | Edit an existing bot message or embed in place |
| `discord_delete_message` | Delete a message from a channel *(blocked when `DISCORD_ALLOW_DESTRUCTIVE=false`)* |
| `discord_pin_message` | Pin a message in a channel |
| `discord_unpin_message` | Unpin a message from a channel |
| `discord_add_reaction` | Add a Unicode or custom (`name:id`) reaction emoji to a message |
| `discord_list_threads` | List active server threads or archived public threads in a channel/forum |
| `discord_create_forum_post` | Create a new forum post with starter text/embed and optional `applied_tags` |
| `discord_edit_thread` | Update a thread/forum post (`name`, `archived`, `locked`, `applied_tags`, `flags`, slowmode) |
| `discord_list_webhooks` | List channel or server webhooks (tokens/URLs omitted unless `include_url=true`) |
| `discord_create_webhook` | Create an incoming webhook in a channel and return its ID and URL |
| `discord_get_audit_log` | Read recent server audit log entries with resolved usernames |
| `discord_set_onboarding` | Configure and enable/disable Discord Community Onboarding prompts & default channels |

## Discord API Tips

- **Role Hierarchy:** Even with `ADMINISTRATOR`, Discord forbids a bot from editing or reordering roles positioned **above** the bot's own highest role. Drag your bot's role higher in *Server Settings → Roles* when managing staff/moderator roles.
- **Forum `REQUIRE_TAG` (flag `16`):** Discord validates `REQUIRE_TAG` against existing tags before applying new tags in the same request. Set `available_tags` first, then send a second `discord_edit_channel` call with `flags: 16`.
- **Onboarding Emojis:** When passing prompt options to `discord_set_onboarding`, use `emoji_name` (e.g. `"⛵"`) rather than an `emoji` object.

## Bot Intents & Least-Privilege Permissions

### Privileged Bot Intents

| Intent | Required? | Notes |
| --- | --- | --- |
| **Presence Intent** | **No** (leave Off) | This server only uses the REST API v10 (no Gateway connection). |
| **Server Members Intent** | **No** (leave Off) | Not needed for any of the 25 tools. |
| **Message Content Intent** | **Optional** | Only needed if you want `discord_read_messages` to return text content from other users' messages. |

### Minimal Permissions (No `Administrator` Required)

`ADMINISTRATOR` is **not required**. Each tool relies solely on Discord's standard API permission checks; if a permission is missing, the tool returns a clean HTTP `403 Missing Permissions` error.

| Action / Tools | Minimal Discord Permissions |
| --- | --- |
| Read messages (`discord_read_messages`) | `VIEW_CHANNEL`, `READ_MESSAGE_HISTORY` *(+ Message Content Intent)* |
| Send / edit messages & embeds (`discord_send_message`, `discord_edit_message`) | `VIEW_CHANNEL`, `SEND_MESSAGES`, `EMBED_LINKS` |
| Pin / unpin / delete other users' messages (`discord_pin_message`, `discord_unpin_message`, `discord_delete_message`) | `MANAGE_MESSAGES` |
| Add reactions (`discord_add_reaction`) | `VIEW_CHANNEL`, `READ_MESSAGE_HISTORY`, `ADD_REACTIONS` |
| List / create / edit threads & forum posts | `CREATE_PUBLIC_THREADS`, `SEND_MESSAGES_IN_THREADS`, `MANAGE_THREADS` |
| Create / edit / delete channels & forums | `MANAGE_CHANNELS` |
| Manage roles & channel overwrites (`discord_set_channel_permission`, `discord_delete_channel_permission`) | `MANAGE_ROLES` |
| List / create webhooks (`discord_list_webhooks`, `discord_create_webhook`) | `MANAGE_WEBHOOKS` |
| Read audit log (`discord_get_audit_log`) | `VIEW_AUDIT_LOG` |
| Configure Community Onboarding (`discord_set_onboarding`) | `MANAGE_GUILD` *(+ `MANAGE_ROLES`, `MANAGE_CHANNELS`)* |

For a minimal read/post/embed/pin-only bot, you can invite it with `permissions=93184`:

```text
https://discord.com/oauth2/authorize?client_id=YOUR_CLIENT_ID&permissions=93184&integration_type=0&scope=bot
```

*(Note: `93184` = `VIEW_CHANNEL` + `SEND_MESSAGES` + `MANAGE_MESSAGES` + `EMBED_LINKS` + `READ_MESSAGE_HISTORY`.)*

**Two non-admin caveats:**
- **Private channels:** Without `ADMINISTRATOR`, the bot can only see and edit private channels where its role is explicitly granted `VIEW_CHANNEL`.
- **Permission granting:** With `MANAGE_ROLES`, the bot can only assign or overwrite permissions that the bot itself possesses (e.g., it must hold `CONNECT`/`SPEAK` to allow them on a voice channel).

## Security Notes

- **Webhook tokens are hidden by default:** `discord_list_webhooks` omits secret webhook URLs/tokens unless you explicitly pass `include_url: true`, preventing accidental token leaks into AI chat transcripts or logs.
- **Never commit `.env`** or paste your bot token (or webhook URLs) into public issues or repositories.
- If a token is ever exposed, reset it immediately under **Bot → Reset Token** in the Discord Developer Portal.
- This server uses the Discord REST API v10 directly and does not open a Gateway connection or run persistently outside your MCP client session.

## Test-Server Checklist

Before connecting to a live community server:

1. **Try on a throwaway sandbox server first** to verify your prompts, forum tags, and role layouts.
2. **Start with safety guards on** (`DISCORD_READ_ONLY=true` for audits, or `DISCORD_ALLOW_DESTRUCTIVE=false` while configuring channels and roles).
3. **Verify role hierarchy:** Drag the bot's role above any role you want it to manage (and below your Owner/Admin role).
4. **Check `.env` hygiene:** Confirm `.env` is ignored by Git and never paste real tokens or webhook URLs into chat prompts.

## License

See [LICENSE](./LICENSE).
