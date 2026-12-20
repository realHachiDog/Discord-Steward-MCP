#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const SERVER_NAME = "discord-steward-mcp";
const SERVER_VERSION = "1.3.1";
const MAX_HTTP_BODY_BYTES = 1024 * 1024;
const DISCORD_FETCH_TIMEOUT_MS = 15000;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_BASE = "https://discord.com/api/v10";

function loadEnv() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnv();

const PERM_BITS = {
  CREATE_INSTANT_INVITE: 1n << 0n,
  KICK_MEMBERS: 1n << 1n,
  BAN_MEMBERS: 1n << 2n,
  ADMINISTRATOR: 1n << 3n,
  MANAGE_CHANNELS: 1n << 4n,
  MANAGE_GUILD: 1n << 5n,
  ADD_REACTIONS: 1n << 6n,
  VIEW_AUDIT_LOG: 1n << 7n,
  PRIORITY_SPEAKER: 1n << 8n,
  STREAM: 1n << 9n,
  VIEW_CHANNEL: 1n << 10n,
  SEND_MESSAGES: 1n << 11n,
  SEND_TTS_MESSAGES: 1n << 12n,
  MANAGE_MESSAGES: 1n << 13n,
  EMBED_LINKS: 1n << 14n,
  ATTACH_FILES: 1n << 15n,
  READ_MESSAGE_HISTORY: 1n << 16n,
  MENTION_EVERYONE: 1n << 17n,
  USE_EXTERNAL_EMOJIS: 1n << 18n,
  VIEW_GUILD_INSIGHTS: 1n << 19n,
  CONNECT: 1n << 20n,
  SPEAK: 1n << 21n,
  MUTE_MEMBERS: 1n << 22n,
  DEAFEN_MEMBERS: 1n << 23n,
  MOVE_MEMBERS: 1n << 24n,
  USE_VAD: 1n << 25n,
  CHANGE_NICKNAME: 1n << 26n,
  MANAGE_NICKNAMES: 1n << 27n,
  MANAGE_ROLES: 1n << 28n,
  MANAGE_WEBHOOKS: 1n << 29n,
  MANAGE_GUILD_EXPRESSIONS: 1n << 30n,
  USE_APPLICATION_COMMANDS: 1n << 31n,
  REQUEST_TO_SPEAK: 1n << 32n,
  MANAGE_EVENTS: 1n << 33n,
  MANAGE_THREADS: 1n << 34n,
  CREATE_PUBLIC_THREADS: 1n << 35n,
  CREATE_PRIVATE_THREADS: 1n << 36n,
  USE_EXTERNAL_STICKERS: 1n << 37n,
  SEND_MESSAGES_IN_THREADS: 1n << 38n,
  USE_EMBEDDED_ACTIVITIES: 1n << 39n,
  MODERATE_MEMBERS: 1n << 40n,
  SEND_POLLS: 1n << 49n,
};

function decodePerms(bitStr) {
  let val = 0n;
  try {
    val = BigInt(bitStr ?? "0");
  } catch {
    return [];
  }
  const out = [];
  for (const [name, bit] of Object.entries(PERM_BITS)) {
    if ((val & bit) === bit) out.push(name);
  }
  return out;
}

function encodePerms(perms) {
  if (perms == null) return undefined;
  if (typeof perms === "string" && /^\d+$/.test(perms.trim())) {
    return perms.trim();
  }
  if (!Array.isArray(perms)) {
    throw new Error("Permissions must be an array of permission names or a decimal bitfield string.");
  }
  let val = 0n;
  for (const raw of perms) {
    const key = String(raw).trim().toUpperCase();
    const bit = PERM_BITS[key];
    if (bit === undefined) {
      throw new Error(`Unknown Discord permission: ${raw}`);
    }
    val |= bit;
  }
  return val.toString();
}

function parseColor(color) {
  if (color == null) return undefined;
  if (typeof color === "number" && Number.isFinite(color)) return Math.floor(color);
  const s = String(color).trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(s)) {
    throw new Error(`Invalid hex color: ${color} (expected #RRGGBB or integer)`);
  }
  return parseInt(s, 16);
}

const CHANNEL_TYPES = {
  0: "text",
  2: "voice",
  4: "category",
  5: "announcement",
  13: "stage",
  15: "forum",
};

const CHANNEL_TYPE_NAMES = {
  text: 0,
  voice: 2,
  category: 4,
  announcement: 5,
  stage: 13,
  forum: 15,
};

function parseChannelType(type) {
  if (type == null) return 0;
  if (typeof type === "number") return type;
  const key = String(type).trim().toLowerCase();
  if (CHANNEL_TYPE_NAMES[key] !== undefined) return CHANNEL_TYPE_NAMES[key];
  const n = Number(key);
  if (Number.isInteger(n)) return n;
  throw new Error(`Unknown channel type: ${type}`);
}

function requireSnowflake(value, fieldName) {
  const s = String(value ?? "").trim();
  if (!/^\d{15,22}$/.test(s)) {
    throw new Error(`Invalid Discord ${fieldName}: expected a numeric snowflake ID.`);
  }
  return s;
}

function buildEmbed(embed) {
  const e = {};
  if (embed.title) e.title = embed.title;
  if (embed.description) e.description = embed.description;
  if (embed.color !== undefined) e.color = parseColor(embed.color);
  if (embed.footer) e.footer = { text: embed.footer };
  return e;
}

async function discordRequest(method, endpoint, body, retried = false) {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) {
    throw new Error("DISCORD_BOT_TOKEN is not set. Set it via your MCP client's env config or in a local .env file next to index.mjs.");
  }
  const headers = {
    Authorization: `Bot ${token}`,
    "User-Agent": `DiscordStewardMCP (${SERVER_VERSION})`,
  };
  let payload;
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers,
    body: payload,
    signal: AbortSignal.timeout(DISCORD_FETCH_TIMEOUT_MS),
  });
  if (res.status === 429 && !retried) {
    const info = await res.json().catch(() => ({}));
    const waitMs = Math.min(10000, Math.ceil(((info.retry_after ?? 1) + 0.1) * 1000));
    await new Promise((r) => setTimeout(r, waitMs));
    return discordRequest(method, endpoint, body, true);
  }
  if (res.status === 204) return { ok: true };
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const errMsg = data?.message ? `${data.message} (${JSON.stringify(data.errors ?? data.code ?? "")})` : text;
    throw new Error(`Discord API ${method} ${endpoint} failed with HTTP ${res.status}: ${errMsg}`);
  }
  return data;
}

const TOOLS = [
  {
    name: "discord_list_guilds",
    description: "List all Discord servers (guilds) the bot is currently a member of.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "discord_get_guild_overview",
    description: "Get full overview of a Discord server: metadata, roles (with decoded permission names), and channels (with permission overwrites and forum available_tags IDs).",
    inputSchema: {
      type: "object",
      properties: { guild_id: { type: "string" } },
      required: ["guild_id"],
    },
  },
  {
    name: "discord_create_role",
    description: "Create a new role in a Discord server.",
    inputSchema: {
      type: "object",
      properties: {
        guild_id: { type: "string" },
        name: { type: "string" },
        color: { type: "string", description: "Hex color like #E5B842 or integer string" },
        permissions: { type: "array", items: { type: "string" }, description: "Array of Discord permission names" },
        hoist: { type: "boolean" },
        mentionable: { type: "boolean" },
      },
      required: ["guild_id", "name"],
    },
  },
  {
    name: "discord_edit_role",
    description: "Edit an existing role's name, color, permissions, hoist, or mentionable flags.",
    inputSchema: {
      type: "object",
      properties: {
        guild_id: { type: "string" },
        role_id: { type: "string" },
        name: { type: "string" },
        color: { type: "string" },
        permissions: { type: "array", items: { type: "string" } },
        hoist: { type: "boolean" },
        mentionable: { type: "boolean" },
      },
      required: ["guild_id", "role_id"],
    },
  },
  {
    name: "discord_delete_role",
    description: "Delete a role from a Discord server.",
    inputSchema: {
      type: "object",
      properties: {
        guild_id: { type: "string" },
        role_id: { type: "string" },
      },
      required: ["guild_id", "role_id"],
    },
  },
  {
    name: "discord_reorder_roles",
    description: "Reorder role positions in a Discord server.",
    inputSchema: {
      type: "object",
      properties: {
        guild_id: { type: "string" },
        positions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              position: { type: "integer" },
            },
            required: ["id", "position"],
          },
        },
      },
      required: ["guild_id", "positions"],
    },
  },
  {
    name: "discord_create_channel",
    description: "Create a channel or category in a Discord server (type: text, voice, category, announcement, stage, forum).",
    inputSchema: {
      type: "object",
      properties: {
        guild_id: { type: "string" },
        name: { type: "string" },
        type: { type: "string", description: "text | voice | category | announcement | stage | forum" },
        parent_id: { type: "string" },
        topic: { type: "string" },
        position: { type: "integer" },
      },
      required: ["guild_id", "name"],
    },
  },
  {
    name: "discord_edit_channel",
    description: "Edit a channel's name, topic/guidelines, parent category, position, rate limit, or forum settings (tags, default reaction, sort order, layout, flags).",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string" },
        name: { type: "string" },
        topic: { type: "string" },
        parent_id: { type: ["string", "null"] },
        position: { type: "integer" },
        rate_limit_per_user: { type: "integer" },
        available_tags: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              moderated: { type: "boolean" },
              emoji_name: { type: "string" },
            },
            required: ["name"],
          },
        },
        default_reaction_emoji: {
          type: ["object", "null"],
          properties: {
            emoji_name: { type: "string" },
          },
        },
        default_sort_order: { type: ["integer", "null"], description: "0 = latest activity, 1 = creation date" },
        default_forum_layout: { type: "integer", description: "1 = list view, 2 = gallery view" },
        flags: { type: "integer", description: "16 = REQUIRE_TAG" },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "discord_set_channel_permission",
    description: "Set or update a permission overwrite on a channel or category for a role (type=0) or member (type=1).",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string" },
        target_id: { type: "string", description: "Role ID or User ID" },
        target_type: { type: "integer", description: "0 for role, 1 for member" },
        allow: { type: "array", items: { type: "string" } },
        deny: { type: "array", items: { type: "string" } },
      },
      required: ["channel_id", "target_id"],
    },
  },
  {
    name: "discord_delete_channel",
    description: "Delete a channel or category.",
    inputSchema: {
      type: "object",
      properties: { channel_id: { type: "string" } },
      required: ["channel_id"],
    },
  },
  {
    name: "discord_read_messages",
    description: "Read recent messages from a Discord channel.",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string" },
        limit: { type: "integer", description: "1..100 (default 25)" },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "discord_send_message",
    description: "Send a message (plain text content and/or embed object) to a Discord channel.",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string" },
        content: { type: "string" },
        embed: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            color: { type: "string" },
            footer: { type: "string" },
          },
        },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "discord_edit_message",
    description: "Edit an existing bot message (plain text content and/or embed object).",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string" },
        message_id: { type: "string" },
        content: { type: "string" },
        embed: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            color: { type: "string" },
            footer: { type: "string" },
          },
        },
      },
      required: ["channel_id", "message_id"],
    },
  },
  {
    name: "discord_pin_message",
    description: "Pin a message in a Discord channel.",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string" },
        message_id: { type: "string" },
      },
      required: ["channel_id", "message_id"],
    },
  },
  {
    name: "discord_set_onboarding",
    description: "Configure and enable/disable Discord Community Onboarding prompts and default channels.",
    inputSchema: {
      type: "object",
      properties: {
        guild_id: { type: "string" },
        prompts: { type: "array", items: { type: "object" } },
        default_channel_ids: { type: "array", items: { type: "string" } },
        enabled: { type: "boolean" },
        mode: { type: "integer", description: "0 = ONBOARDING_DEFAULT, 1 = ONBOARDING_ADVANCED" },
      },
      required: ["guild_id", "prompts", "default_channel_ids", "enabled"],
    },
  },
  {
    name: "discord_delete_channel_permission",
    description: "Delete a permission overwrite from a channel or category for a role or member.",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string" },
        target_id: { type: "string", description: "Role ID or User ID" },
      },
      required: ["channel_id", "target_id"],
    },
  },
  {
    name: "discord_delete_message",
    description: "Delete a message from a Discord channel.",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string" },
        message_id: { type: "string" },
      },
      required: ["channel_id", "message_id"],
    },
  },
  {
    name: "discord_unpin_message",
    description: "Unpin a message from a Discord channel.",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string" },
        message_id: { type: "string" },
      },
      required: ["channel_id", "message_id"],
    },
  },
  {
    name: "discord_add_reaction",
    description: "Add a reaction emoji (Unicode emoji or custom name:id) to a message.",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string" },
        message_id: { type: "string" },
        emoji: { type: "string", description: "Unicode emoji (e.g. '✅') or custom 'name:id'" },
      },
      required: ["channel_id", "message_id", "emoji"],
    },
  },
  {
    name: "discord_list_threads",
    description: "List active threads in a server (optionally filtered by channel_id) or archived public threads in a channel/forum.",
    inputSchema: {
      type: "object",
      properties: {
        guild_id: { type: "string", description: "Required for active threads" },
        channel_id: { type: "string", description: "Optional filter for active threads; required when archived=true" },
        archived: { type: "boolean", description: "Set true to fetch archived public threads for channel_id" },
        limit: { type: "integer", description: "1..100 (default 50, used for archived threads)" },
      },
    },
  },
  {
    name: "discord_create_forum_post",
    description: "Create a new forum post (thread with starter message) in a forum channel.",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string", description: "Forum channel ID" },
        name: { type: "string", description: "Post title" },
        content: { type: "string", description: "Starter message text" },
        embed: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            color: { type: "string" },
            footer: { type: "string" },
          },
        },
        applied_tags: { type: "array", items: { type: "string" }, description: "Array of forum tag IDs" },
        auto_archive_duration: { type: "integer", description: "Minutes: 60, 1440, 4320, or 10080" },
      },
      required: ["channel_id", "name"],
    },
  },
  {
    name: "discord_edit_thread",
    description: "Edit a thread or forum post (name, archived, locked, applied_tags, auto_archive_duration, flags such as 2=PINNED, or slowmode).",
    inputSchema: {
      type: "object",
      properties: {
        thread_id: { type: "string" },
        name: { type: "string" },
        archived: { type: "boolean" },
        locked: { type: "boolean" },
        auto_archive_duration: { type: "integer", description: "Minutes: 60, 1440, 4320, or 10080" },
        applied_tags: { type: "array", items: { type: "string" }, description: "Array of forum tag IDs" },
        flags: { type: "integer", description: "2 = PINNED (forum posts only)" },
        rate_limit_per_user: { type: "integer" },
      },
      required: ["thread_id"],
    },
  },
  {
    name: "discord_list_webhooks",
    description: "List webhooks in a specific channel or across an entire server (URLs omitted unless include_url=true).",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string" },
        guild_id: { type: "string" },
        include_url: { type: "boolean", description: "Include secret webhook URLs (default false)" },
      },
    },
  },
  {
    name: "discord_create_webhook",
    description: "Create an incoming webhook in a channel and return its ID and URL.",
    inputSchema: {
      type: "object",
      properties: {
        channel_id: { type: "string" },
        name: { type: "string" },
      },
      required: ["channel_id", "name"],
    },
  },
  {
    name: "discord_get_audit_log",
    description: "Read recent Discord server audit log entries.",
    inputSchema: {
      type: "object",
      properties: {
        guild_id: { type: "string" },
        user_id: { type: "string" },
        action_type: { type: "integer" },
        limit: { type: "integer", description: "1..100 (default 25)" },
      },
      required: ["guild_id"],
    },
  },
];

const READ_ONLY_TOOLS = new Set([
  "discord_list_guilds",
  "discord_get_guild_overview",
  "discord_read_messages",
  "discord_list_threads",
  "discord_list_webhooks",
  "discord_get_audit_log",
]);

const DESTRUCTIVE_TOOLS = new Set([
  "discord_delete_role",
  "discord_delete_channel",
  "discord_delete_channel_permission",
  "discord_delete_message",
]);

function parseBoolEnv(name, defaultValue) {
  const raw = process.env[name];
  if (raw == null || raw.trim() === "") return defaultValue;
  const v = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(v)) return true;
  if (["0", "false", "no", "off"].includes(v)) return false;
  return defaultValue;
}

async function handleTool(name, args = {}) {
  const readOnly = parseBoolEnv("DISCORD_READ_ONLY", false);
  const allowDestructive = parseBoolEnv("DISCORD_ALLOW_DESTRUCTIVE", true);

  if (readOnly && !READ_ONLY_TOOLS.has(name)) {
    throw new Error(
      `Blocked by DISCORD_READ_ONLY=true: '${name}' modifies server state. Unset DISCORD_READ_ONLY or set it to false to allow write operations.`
    );
  }
  if (!allowDestructive && DESTRUCTIVE_TOOLS.has(name)) {
    throw new Error(
      `Blocked by DISCORD_ALLOW_DESTRUCTIVE=false: '${name}' is a destructive operation. Set DISCORD_ALLOW_DESTRUCTIVE=true to allow deletions.`
    );
  }

  switch (name) {
    case "discord_list_guilds": {
      const guilds = await discordRequest("GET", "/users/@me/guilds");
      return guilds.map((g) => ({
        id: g.id,
        name: g.name,
        owner: g.owner,
        permissions: decodePerms(g.permissions),
      }));
    }
    case "discord_get_guild_overview": {
      const guildId = requireSnowflake(args.guild_id, "guild_id");
      const [guild, roles, channels] = await Promise.all([
        discordRequest("GET", `/guilds/${guildId}`),
        discordRequest("GET", `/guilds/${guildId}/roles`),
        discordRequest("GET", `/guilds/${guildId}/channels`),
      ]);
      roles.sort((a, b) => b.position - a.position);
      channels.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      return {
        guild: { id: guild.id, name: guild.name, owner_id: guild.owner_id, description: guild.description },
        roles: roles.map((r) => ({
          id: r.id,
          name: r.name,
          position: r.position,
          color: `#${(r.color ?? 0).toString(16).padStart(6, "0").toUpperCase()}`,
          hoist: r.hoist,
          mentionable: r.mentionable,
          managed: r.managed,
          permissions: decodePerms(r.permissions),
        })),
        channels: channels.map((c) => ({
          id: c.id,
          name: c.name,
          type: CHANNEL_TYPES[c.type] ?? c.type,
          parent_id: c.parent_id ?? null,
          position: c.position,
          topic: c.topic ?? null,
          available_tags: c.available_tags?.length
            ? c.available_tags.map((t) => ({
                id: t.id,
                name: t.name,
                emoji_name: t.emoji_name ?? null,
                moderated: Boolean(t.moderated),
              }))
            : undefined,
          permission_overwrites: (c.permission_overwrites ?? []).map((ow) => ({
            id: ow.id,
            type: ow.type === 0 ? "role" : "member",
            allow: decodePerms(ow.allow),
            deny: decodePerms(ow.deny),
          })),
        })),
      };
    }
    case "discord_create_role": {
      const guildId = requireSnowflake(args.guild_id, "guild_id");
      const body = { name: args.name };
      if (args.color !== undefined) body.color = parseColor(args.color);
      if (args.permissions !== undefined) body.permissions = encodePerms(args.permissions);
      if (args.hoist !== undefined) body.hoist = args.hoist;
      if (args.mentionable !== undefined) body.mentionable = args.mentionable;
      const r = await discordRequest("POST", `/guilds/${guildId}/roles`, body);
      return { id: r.id, name: r.name, position: r.position, permissions: decodePerms(r.permissions) };
    }
    case "discord_edit_role": {
      const guildId = requireSnowflake(args.guild_id, "guild_id");
      const roleId = requireSnowflake(args.role_id, "role_id");
      const body = {};
      if (args.name !== undefined) body.name = args.name;
      if (args.color !== undefined) body.color = parseColor(args.color);
      if (args.permissions !== undefined) body.permissions = encodePerms(args.permissions);
      if (args.hoist !== undefined) body.hoist = args.hoist;
      if (args.mentionable !== undefined) body.mentionable = args.mentionable;
      const r = await discordRequest("PATCH", `/guilds/${guildId}/roles/${roleId}`, body);
      return { id: r.id, name: r.name, position: r.position, permissions: decodePerms(r.permissions) };
    }
    case "discord_delete_role": {
      const guildId = requireSnowflake(args.guild_id, "guild_id");
      const roleId = requireSnowflake(args.role_id, "role_id");
      return discordRequest("DELETE", `/guilds/${guildId}/roles/${roleId}`);
    }
    case "discord_reorder_roles": {
      const guildId = requireSnowflake(args.guild_id, "guild_id");
      return discordRequest("PATCH", `/guilds/${guildId}/roles`, args.positions);
    }
    case "discord_create_channel": {
      const guildId = requireSnowflake(args.guild_id, "guild_id");
      const body = { name: args.name, type: parseChannelType(args.type) };
      if (args.parent_id !== undefined) body.parent_id = requireSnowflake(args.parent_id, "parent_id");
      if (args.topic !== undefined) body.topic = args.topic;
      if (args.position !== undefined) body.position = args.position;
      const c = await discordRequest("POST", `/guilds/${guildId}/channels`, body);
      return { id: c.id, name: c.name, type: CHANNEL_TYPES[c.type] ?? c.type, parent_id: c.parent_id ?? null };
    }
    case "discord_edit_channel": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      const body = {};
      if (args.name !== undefined) body.name = args.name;
      if (args.topic !== undefined) body.topic = args.topic;
      if (args.parent_id !== undefined) {
        body.parent_id = args.parent_id === null ? null : requireSnowflake(args.parent_id, "parent_id");
      }
      if (args.position !== undefined) body.position = args.position;
      if (args.rate_limit_per_user !== undefined) body.rate_limit_per_user = args.rate_limit_per_user;
      if (args.available_tags !== undefined) body.available_tags = args.available_tags;
      if (args.default_reaction_emoji !== undefined) body.default_reaction_emoji = args.default_reaction_emoji;
      if (args.default_sort_order !== undefined) body.default_sort_order = args.default_sort_order;
      if (args.default_forum_layout !== undefined) body.default_forum_layout = args.default_forum_layout;
      if (args.flags !== undefined) body.flags = args.flags;
      const c = await discordRequest("PATCH", `/channels/${channelId}`, body);
      return {
        id: c.id,
        name: c.name,
        type: CHANNEL_TYPES[c.type] ?? c.type,
        parent_id: c.parent_id ?? null,
        flags: c.flags ?? 0,
        tags: c.available_tags?.map((t) => t.name) ?? undefined,
      };
    }
    case "discord_set_channel_permission": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      const targetId = requireSnowflake(args.target_id, "target_id");
      const body = {
        type: args.target_type ?? 0,
        allow: encodePerms(args.allow ?? []),
        deny: encodePerms(args.deny ?? []),
      };
      return discordRequest("PUT", `/channels/${channelId}/permissions/${targetId}`, body);
    }
    case "discord_delete_channel": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      return discordRequest("DELETE", `/channels/${channelId}`);
    }
    case "discord_read_messages": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      const limit = Math.max(1, Math.min(100, args.limit ?? 25));
      const msgs = await discordRequest("GET", `/channels/${channelId}/messages?limit=${limit}`);
      return msgs.map((m) => ({
        id: m.id,
        author: m.author?.username,
        bot: Boolean(m.author?.bot),
        timestamp: m.timestamp,
        content: m.content,
        embeds: m.embeds?.length ?? 0,
        pinned: m.pinned,
      }));
    }
    case "discord_send_message": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      if (!args.content && !args.embed) {
        throw new Error("At least content or embed is required to send a message.");
      }
      const body = {};
      if (args.content) body.content = args.content;
      if (args.embed) body.embeds = [buildEmbed(args.embed)];
      const m = await discordRequest("POST", `/channels/${channelId}/messages`, body);
      return { id: m.id, channel_id: m.channel_id };
    }
    case "discord_edit_message": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      const messageId = requireSnowflake(args.message_id, "message_id");
      const body = {};
      if (args.content !== undefined) body.content = args.content;
      if (args.embed) body.embeds = [buildEmbed(args.embed)];
      const m = await discordRequest("PATCH", `/channels/${channelId}/messages/${messageId}`, body);
      return { id: m.id, channel_id: m.channel_id };
    }
    case "discord_pin_message": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      const messageId = requireSnowflake(args.message_id, "message_id");
      return discordRequest("PUT", `/channels/${channelId}/pins/${messageId}`);
    }
    case "discord_set_onboarding": {
      const guildId = requireSnowflake(args.guild_id, "guild_id");
      const body = {
        prompts: args.prompts,
        default_channel_ids: args.default_channel_ids,
        enabled: args.enabled,
        mode: args.mode ?? 0,
      };
      return discordRequest("PUT", `/guilds/${guildId}/onboarding`, body);
    }
    case "discord_delete_channel_permission": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      const targetId = requireSnowflake(args.target_id, "target_id");
      return discordRequest("DELETE", `/channels/${channelId}/permissions/${targetId}`);
    }
    case "discord_delete_message": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      const messageId = requireSnowflake(args.message_id, "message_id");
      return discordRequest("DELETE", `/channels/${channelId}/messages/${messageId}`);
    }
    case "discord_unpin_message": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      const messageId = requireSnowflake(args.message_id, "message_id");
      return discordRequest("DELETE", `/channels/${channelId}/pins/${messageId}`);
    }
    case "discord_add_reaction": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      const messageId = requireSnowflake(args.message_id, "message_id");
      return discordRequest(
        "PUT",
        `/channels/${channelId}/messages/${messageId}/reactions/${encodeURIComponent(args.emoji)}/@me`
      );
    }
    case "discord_list_threads": {
      let threads;
      if (args.archived) {
        if (!args.channel_id) {
          throw new Error("channel_id is required when archived=true.");
        }
        const channelId = requireSnowflake(args.channel_id, "channel_id");
        const limit = Math.max(1, Math.min(100, args.limit ?? 50));
        const data = await discordRequest("GET", `/channels/${channelId}/threads/archived/public?limit=${limit}`);
        threads = data.threads ?? [];
      } else {
        if (!args.guild_id) {
          throw new Error("guild_id is required to list active threads (or pass archived=true with channel_id).");
        }
        const guildId = requireSnowflake(args.guild_id, "guild_id");
        const filterChannelId = args.channel_id !== undefined ? requireSnowflake(args.channel_id, "channel_id") : null;
        const data = await discordRequest("GET", `/guilds/${guildId}/threads/active`);
        threads = data.threads ?? [];
        if (filterChannelId) {
          threads = threads.filter((t) => t.parent_id === filterChannelId);
        }
      }
      return threads.map((t) => ({
        id: t.id,
        name: t.name,
        parent_id: t.parent_id ?? null,
        owner_id: t.owner_id ?? null,
        archived: Boolean(t.thread_metadata?.archived),
        locked: Boolean(t.thread_metadata?.locked),
        applied_tags: t.applied_tags ?? [],
        message_count: t.message_count ?? null,
        archive_timestamp: t.thread_metadata?.archive_timestamp ?? null,
      }));
    }
    case "discord_create_forum_post": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      if (!args.content && !args.embed) {
        throw new Error("At least content or embed is required to create a forum post.");
      }
      const message = {};
      if (args.content) message.content = args.content;
      if (args.embed) message.embeds = [buildEmbed(args.embed)];
      const body = { name: args.name, message };
      if (args.applied_tags !== undefined) body.applied_tags = args.applied_tags;
      if (args.auto_archive_duration !== undefined) body.auto_archive_duration = args.auto_archive_duration;
      const t = await discordRequest("POST", `/channels/${channelId}/threads`, body);
      return {
        id: t.id,
        name: t.name,
        parent_id: t.parent_id ?? null,
        applied_tags: t.applied_tags ?? [],
      };
    }
    case "discord_edit_thread": {
      const threadId = requireSnowflake(args.thread_id, "thread_id");
      const body = {};
      if (args.name !== undefined) body.name = args.name;
      if (args.archived !== undefined) body.archived = args.archived;
      if (args.locked !== undefined) body.locked = args.locked;
      if (args.auto_archive_duration !== undefined) body.auto_archive_duration = args.auto_archive_duration;
      if (args.applied_tags !== undefined) body.applied_tags = args.applied_tags;
      if (args.flags !== undefined) body.flags = args.flags;
      if (args.rate_limit_per_user !== undefined) body.rate_limit_per_user = args.rate_limit_per_user;
      const t = await discordRequest("PATCH", `/channels/${threadId}`, body);
      return {
        id: t.id,
        name: t.name,
        archived: Boolean(t.thread_metadata?.archived),
        locked: Boolean(t.thread_metadata?.locked),
        applied_tags: t.applied_tags ?? [],
        flags: t.flags ?? 0,
      };
    }
    case "discord_list_webhooks": {
      let hooks;
      if (args.channel_id) {
        const channelId = requireSnowflake(args.channel_id, "channel_id");
        hooks = await discordRequest("GET", `/channels/${channelId}/webhooks`);
      } else if (args.guild_id) {
        const guildId = requireSnowflake(args.guild_id, "guild_id");
        hooks = await discordRequest("GET", `/guilds/${guildId}/webhooks`);
      } else {
        throw new Error("Either channel_id or guild_id is required to list webhooks.");
      }
      return hooks.map((w) => {
        const entry = {
          id: w.id,
          name: w.name,
          channel_id: w.channel_id ?? null,
          guild_id: w.guild_id ?? null,
          type: w.type,
          has_token: Boolean(w.token),
        };
        if (args.include_url && w.token) {
          entry.url = w.url ?? `https://discord.com/api/webhooks/${w.id}/${w.token}`;
        }
        return entry;
      });
    }
    case "discord_create_webhook": {
      const channelId = requireSnowflake(args.channel_id, "channel_id");
      const w = await discordRequest("POST", `/channels/${channelId}/webhooks`, { name: args.name });
      return {
        id: w.id,
        name: w.name,
        channel_id: w.channel_id ?? null,
        url: w.url ?? (w.token ? `https://discord.com/api/webhooks/${w.id}/${w.token}` : null),
      };
    }
    case "discord_get_audit_log": {
      const guildId = requireSnowflake(args.guild_id, "guild_id");
      const limit = Math.max(1, Math.min(100, args.limit ?? 25));
      const qs = new URLSearchParams({ limit: String(limit) });
      if (args.user_id !== undefined) qs.set("user_id", requireSnowflake(args.user_id, "user_id"));
      if (args.action_type !== undefined) qs.set("action_type", String(args.action_type));
      const data = await discordRequest("GET", `/guilds/${guildId}/audit-logs?${qs.toString()}`);
      const userMap = new Map((data.users ?? []).map((u) => [u.id, u.username]));
      return {
        entries: (data.audit_log_entries ?? []).map((e) => ({
          id: e.id,
          action_type: e.action_type,
          user_id: e.user_id ?? null,
          user: e.user_id ? (userMap.get(e.user_id) ?? null) : null,
          target_id: e.target_id ?? null,
          reason: e.reason ?? null,
          changes: e.changes ?? [],
        })),
      };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

async function processJsonRpc(req) {
  if (!req || typeof req !== "object") {
    return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } };
  }
  const { id, method, params } = req;
  if (method === "notifications/initialized" || id === undefined) return null;

  try {
    if (method === "initialize") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params?.protocolVersion ?? "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        },
      };
    }
    if (method === "ping") {
      return { jsonrpc: "2.0", id, result: {} };
    }
    if (method === "tools/list") {
      return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
    }
    if (method === "tools/call") {
      const result = await handleTool(params?.name, params?.arguments);
      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] },
      };
    }
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
  } catch (err) {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        isError: true,
        content: [{ type: "text", text: String(err?.message ?? err) }],
      },
    };
  }
}

function startStdio() {
  const send = (msg) => {
    process.stdout.write(`${JSON.stringify(msg)}\n`);
  };
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let req;
    try {
      req = JSON.parse(trimmed);
    } catch {
      return;
    }
    const resp = await processJsonRpc(req);
    if (resp !== null) send(resp);
  });
}

function verifyBearerToken(authHeader, expectedToken) {
  if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) return false;
  const provided = Buffer.from(authHeader.slice(7).trim(), "utf8");
  const expected = Buffer.from(expectedToken, "utf8");
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(provided, expected);
}

function readHttpBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;
    req.on("data", (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        const err = new Error("Payload Too Large");
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!aborted) resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", (err) => {
      if (!aborted) reject(err);
    });
  });
}

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Mcp-Session-Id");
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body, "utf8"),
    ...extraHeaders,
  });
  res.end(body);
}

function startHttpServer({ host, port }) {
  const authToken = process.env.MCP_AUTH_TOKEN?.trim() ?? "";
  const allowUnauth = parseBoolEnv("MCP_ALLOW_UNAUTHENTICATED", false);

  if (!authToken && !allowUnauth) {
    console.error(
      "Error: MCP_AUTH_TOKEN is required when running in HTTP mode. " +
        "Set MCP_AUTH_TOKEN to a strong random secret (or set MCP_ALLOW_UNAUTHENTICATED=true only on an isolated trusted network)."
    );
    process.exit(1);
  }

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url ?? "/").split("?")[0];

    if (req.method === "GET" && urlPath === "/health") {
      return sendJson(res, 200, {
        status: "ok",
        server: SERVER_NAME,
        version: SERVER_VERSION,
        tools: TOOLS.length,
      });
    }

    if (urlPath === "/mcp") {
      setCorsHeaders(res);

      if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
      }

      if (req.method === "GET") {
        return sendJson(
          res,
          405,
          { error: "Use POST /mcp for Streamable HTTP JSON-RPC requests." },
          { Allow: "POST, OPTIONS" }
        );
      }

      if (req.method !== "POST") {
        return sendJson(res, 405, { error: "Method Not Allowed" }, { Allow: "POST, OPTIONS" });
      }

      if (authToken && !verifyBearerToken(req.headers.authorization, authToken)) {
        return sendJson(res, 401, { error: "Unauthorized" });
      }

      let rawBody;
      try {
        rawBody = await readHttpBody(req, MAX_HTTP_BODY_BYTES);
      } catch (err) {
        if (err?.statusCode === 413) {
          return sendJson(res, 413, { error: "Payload Too Large (max 1 MB)" });
        }
        return sendJson(res, 400, { error: "Failed to read request body" });
      }

      let payload;
      try {
        payload = JSON.parse(rawBody);
      } catch {
        return sendJson(res, 400, {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error" },
        });
      }

      if (Array.isArray(payload)) {
        if (payload.length === 0) {
          return sendJson(res, 400, {
            jsonrpc: "2.0",
            id: null,
            error: { code: -32600, message: "Invalid Request" },
          });
        }
        const responses = [];
        for (const item of payload) {
          const resp = await processJsonRpc(item);
          if (resp !== null) responses.push(resp);
        }
        if (responses.length === 0) {
          res.writeHead(202);
          res.end();
          return;
        }
        return sendJson(res, 200, responses);
      }

      const resp = await processJsonRpc(payload);
      if (resp === null) {
        res.writeHead(202);
        res.end();
        return;
      }
      return sendJson(res, 200, resp);
    }

    return sendJson(res, 404, { error: "Not Found" });
  });

  server.headersTimeout = 10000;
  server.requestTimeout = 30000;

  server.listen(port, host, () => {
    const authLabel = authToken ? "Bearer auth enabled" : "UNAUTHENTICATED";
    console.error(
      `Discord Steward MCP v${SERVER_VERSION} listening on http://${host}:${port}/mcp (${authLabel}, ${TOOLS.length} tools)`
    );
  });
}

function parseCliArgs(argv) {
  let httpMode = Boolean(process.env.MCP_HTTP_PORT);
  let port = process.env.MCP_HTTP_PORT ? Number(process.env.MCP_HTTP_PORT) : 3000;
  let host = process.env.MCP_HTTP_HOST?.trim() || "127.0.0.1";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--http") {
      httpMode = true;
    } else if (arg === "--port" && argv[i + 1] !== undefined) {
      httpMode = true;
      port = Number(argv[++i]);
    } else if (arg.startsWith("--port=")) {
      httpMode = true;
      port = Number(arg.slice("--port=".length));
    } else if (arg === "--host" && argv[i + 1] !== undefined) {
      host = argv[++i];
    } else if (arg.startsWith("--host=")) {
      host = arg.slice("--host=".length);
    }
  }

  if (httpMode && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    console.error(`Error: Invalid HTTP port '${port}'. Must be an integer between 1 and 65535.`);
    process.exit(1);
  }

  return { httpMode, host, port };
}

const { httpMode, host, port } = parseCliArgs(process.argv.slice(2));
if (httpMode) {
  startHttpServer({ host, port });
} else {
  startStdio();
}
