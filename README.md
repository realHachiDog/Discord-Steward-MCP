# Discord Steward MCP

Zero-dependency Node.js **Model Context Protocol (MCP)** server for full Discord server management — roles, channels, human-readable permissions, forums, embeds, pinned messages, and **Community Onboarding**.

## Highlights

- **Single file, zero dependencies:** Pure Node.js ESM (`index.mjs`), no `npm install` or `node_modules` required.
- **Human-readable permissions:** Decodes and encodes Discord permission bitfields using `BigInt` (e.g. `VIEW_CHANNEL`, `SEND_MESSAGES`, `MANAGE_THREADS`) instead of raw integers.
- **Real server administration:** Manages roles, categories, channels, per-channel overwrites, Forum guidelines/tags/posts, threads, embeds, reactions, webhooks, audit logs, and Community Onboarding.
- **Built-in rate-limit handling:** Automatically retries once on HTTP `429` responses using Discord's `retry_after`.
- **Works with any stdio MCP client:** Antigravity, Claude Desktop, Cursor, Windsurf, and more.

## Requirements

- **Node.js 18+** (uses built-in `fetch`, `node:fs`, `node:path`, `node:readline`)
- A **Discord Bot Token**

## Quick Start

### Installing with an AI Agent

Paste this into Antigravity, Claude Code, Cursor, or Windsurf:

> Clone `https://github.com/realHachiDog/Discord-Steward-MCP.git`, verify it with `node --check index.mjs`, copy `.env.example` to `.env` (leave the token placeholder for me to fill in), and register `index.mjs` as a stdio MCP server named `discord-steward`.

### 1. Clone the Repository

```bash
git clone https://github.com/realHachiDog/Discord-Steward-MCP.git
cd Discord-Steward-MCP
node --check index.mjs
```

No `npm install` or build step is required.

### 2. Create & Invite a Discord Bot

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) and create a **New Application**.
2. Open the **Bot** tab, copy your **Bot Token**, and (if you want to read message contents) enable **Message Content Intent**.
3. Invite the bot to your server using this URL (replace `YOUR_CLIENT_ID` with your Application ID):

   ```text
   https://discord.com/oauth2/authorize?client_id=YOUR_CLIENT_ID&permissions=8&integration_type=0&scope=bot
   ```

   *(Permission `8` is `Administrator`. You can narrow permissions after initial setup if preferred.)*

### 3. Configure Your Token

Either copy `.env.example` to `.env` next to `index.mjs`:

```bash
cp .env.example .env
```

```env
DISCORD_BOT_TOKEN=your_discord_bot_token_here
```

Or pass `DISCORD_BOT_TOKEN` directly through your MCP client's `env` block.

### 4. Add to Your MCP Client

#### Option A: Antigravity Plugin (Recommended for Antigravity IDE)

This repository doubles as a native **Antigravity Plugin** (`plugin.json`, `mcp_config.json`, `assets/logo.svg`, and the bundled `skills/discord-steward/SKILL.md` guide covering Discord API quirks and safe server administration).

Clone it straight into your Antigravity plugins folder:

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

Add your `DISCORD_BOT_TOKEN` to `.env`, then open **Plugins / Customizations** in Antigravity to enable or disable **Discord Steward** in one click (no need to edit your global `mcp_config.json`).

*(On Windows, if `node` is not in Antigravity's GUI `PATH`, update `"command"` in the plugin's `mcp_config.json` to the full path of `node.exe`, e.g. `C:\\Program Files\\nodejs\\node.exe`.)*

#### Option B: Generic MCP Client (Antigravity / Cursor / Claude Desktop)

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

On Windows, use escaped backslashes and the full path to `node.exe` if `node` is not in your GUI app's `PATH`:

```json
{
  "mcpServers": {
    "discord-steward": {
      "command": "C:\\Program Files\\nodejs\\node.exe",
      "args": ["C:\\path\\to\\Discord-Steward-MCP\\index.mjs"]
    }
  }
}
```

If you prefer not to use a `.env` file, add `"env": { "DISCORD_BOT_TOKEN": "..." }` to the server entry.

## Available Tools (25)

| Tool | Description |
| --- | --- |
| `discord_list_guilds` | List all Discord servers the bot is a member of |
| `discord_get_guild_overview` | Fetch server metadata, roles (decoded permissions), and channels (with overwrites and forum tag IDs) |
| `discord_create_role` | Create a role with hex color, permission names, hoist, and mentionable flags |
| `discord_edit_role` | Update a role's name, color, permissions, hoist, or mentionable flags |
| `discord_delete_role` | Delete a role |
| `discord_reorder_roles` | Reorder role hierarchy positions |
| `discord_create_channel` | Create a `text`, `voice`, `category`, `announcement`, `stage`, or `forum` channel |
| `discord_edit_channel` | Edit name, topic/guidelines, parent, position, slowmode, or forum tags/layout/flags |
| `discord_set_channel_permission` | Set role (`type=0`) or member (`type=1`) allow/deny permission overwrites |
| `discord_delete_channel_permission` | Remove a permission overwrite from a channel or category |
| `discord_delete_channel` | Delete a channel or category |
| `discord_read_messages` | Read recent messages from a channel (1–100) |
| `discord_send_message` | Send plain text and/or a formatted embed |
| `discord_edit_message` | Edit an existing bot message or embed in place |
| `discord_delete_message` | Delete a message from a channel |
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

## Least-Privilege (Non-Admin) Permissions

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

- **Never commit `.env`** or paste your bot token into public issues/repos.
- If a token is ever exposed, reset it immediately under **Bot → Reset Token** in the Discord Developer Portal.
- This server uses the Discord REST API v10 directly and does not open a Gateway connection or run persistently outside your MCP client session.

## License

See [LICENSE](./LICENSE).
