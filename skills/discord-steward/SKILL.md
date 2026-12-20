---
name: discord-steward
description: Best practices and Discord REST API quirks for safely administering Discord servers with the discord-steward MCP tools (roles, channels, permissions, forums, embeds, and Community Onboarding).
---

# Discord Steward

Use this guide whenever you manage a Discord server through the `discord-steward` MCP server tools.

## 1. Always Discover State First

- Start by calling `discord_list_guilds` to confirm which server(s) the bot can access and retrieve the target `guild_id`.
- Call `discord_get_guild_overview` before creating, editing, reordering, or deleting anything so you have exact role IDs, channel IDs, category parents, hierarchy positions, and decoded permission overwrites.
- Never guess IDs or overwrite existing permissions blindly.

## 2. Respect Role Hierarchy

- Even when the bot holds `ADMINISTRATOR`, Discord forbids modifying, deleting, or reordering roles positioned **above** the bot's own highest role.
- If a role edit or reorder fails with HTTP `403`, check the role `position` values from `discord_get_guild_overview` and ask the user to drag the bot's role higher in *Server Settings → Roles*.

## 3. Two-Step Forum `REQUIRE_TAG` Configuration

- Discord validates `REQUIRE_TAG` (`flags: 16`) against a forum's *already-saved* tags before applying new tags sent in the same `PATCH` request, which causes HTTP `400 (error code 40066)`.
- Always configure forums in **two sequential `discord_edit_channel` calls**:
  1. Set `topic` (post guidelines), `available_tags`, and layout options first.
  2. Send a second `discord_edit_channel` call with `flags: 16` only after at least one tag exists.
- When creating or editing forum posts (`discord_create_forum_post`, `discord_edit_thread`), look up exact tag IDs from `available_tags` returned by `discord_get_guild_overview` before passing `applied_tags`.
- To pin a forum post, pass `flags: 2` (`PINNED`) to `discord_edit_thread`.

## 4. Community Onboarding Emojis

- When passing prompt options to `discord_set_onboarding`, specify Unicode emojis with `emoji_name` (a string, e.g. `"⛵"`), **not** an `emoji` object (`{ name: ... }`), which Discord silently strips.
- Verify that every role and channel referenced by Onboarding prompts/defaults actually exists and that Community mode is enabled on the server.

## 5. Least-Privilege & HTTP `403` Handling

- `ADMINISTRATOR` is not required; each tool relies on standard Discord permissions (`VIEW_CHANNEL`, `READ_MESSAGE_HISTORY`, `SEND_MESSAGES`, `EMBED_LINKS`, `MANAGE_MESSAGES`, `MANAGE_CHANNELS`, `MANAGE_ROLES`, `MANAGE_GUILD`).
- If a call returns HTTP `403 Missing Permissions`, **do not retry in a loop**. Report the failing action and the exact Discord permission (or private-channel `VIEW_CHANNEL` grant) needed so the user can fix it.
- Remember that under `MANAGE_ROLES` without `ADMINISTRATOR`, the bot can only grant or deny permissions that it holds itself.

## 6. Safety Before Destructive Actions

- Respect runtime safety flags: `DISCORD_READ_ONLY=true` restricts calls to read-only inspection tools, and `DISCORD_ALLOW_DESTRUCTIVE=false` blocks delete operations (`discord_delete_role`, `discord_delete_channel`, `discord_delete_channel_permission`, `discord_delete_message`). If a tool call is blocked by either flag, explain the active safety mode to the user instead of retrying.
- Before calling `discord_delete_role`, `discord_delete_channel`, or `discord_delete_message`, clearly summarize the exact target name, ID, and impact and ask the user for confirmation unless they explicitly requested deleting that exact item.
- When editing live rules, info embeds, or changelogs, prefer updating the existing bot message in place with `discord_edit_message` rather than spamming duplicate messages.
- Treat webhook URLs returned by `discord_create_webhook` or `discord_list_webhooks` (`include_url: true`) as secrets — never paste webhook tokens into public channels, issues, or repos.
- Never print, echo, or commit `DISCORD_BOT_TOKEN` or `.env` contents.
