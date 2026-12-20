![Header](https://raw.githubusercontent.com/OpenUwU/.github/refs/heads/main/header.jpg)

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-3178C6.svg?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript"/>
  <img src="https://img.shields.io/badge/Node.js-339933.svg?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js"/>
</p>

<p align="center">
  <img src="https://img.shields.io/github/stars/openUwU/assistant-chawn?style=for-the-badge" alt="Stars"/>
  <img src="https://img.shields.io/github/issues/openUwU/assistant-chawn?style=for-the-badge" alt="Issues"/>
</p>

# Ui 

A  Discord bot written in TypeScript for **Node.js**. Designed primarily as a **user-installable** application (`ApplicationIntegrationType.UserInstall` by default) usable from servers, Bot DMs, and private channels/GDMs. Server-installed bot actions (proactive DMs) are an explicit opt-in.

## Features

- **User-install by default:** Works in Bot DMs, private channels/GDMs, and servers without joining a server. Server installation is opt-in for proactive-DM features.
- **85 Slash Commands:** Organized across `crypto`, `fun`, `info`, `roleplay`, and `utility`.
- **Full EN & ES Localization:** Bilingual responses, UI components, and Discord slash command/option/choice localizations (`es-ES`, `es-419`), persisted per user via atomic multi-file JSON (`data/db/users.json`).
- **Static Website (`web/`)**

## Installation, context & response model

- **Default install type:** commands are registered with `integration_types: [USER_INSTALL]` and contexts `[GUILD, BOT_DM, PRIVATE_CHANNEL]`. Server installation is opt-in: set `ENABLE_GUILD_INSTALL=true` to add `GUILD_INSTALL` to every command and install the bot in a server (required when server-installed bot actions are needed).
- **Gateway intents:** `intents: 0`. `INTERACTION_CREATE` is not intent-gated, so slash commands, components, modals, and autocomplete work without guild/member/message events.
- **Interaction authorization & context matrix:** each interaction reads `context`, `app_permissions`, and `authorizing_integration_owners` to expose the authorizing installation/user identity and enforce command context/install policy.
  - `context`: `GUILD` (server channel), `BOT_DM` (the bot's DM), and `PRIVATE_CHANNEL` (DMs/GDMs with other users). Commands are currently deployed for all three contexts.
  - `integration_types`: `USER_INSTALL` by default; `GUILD_INSTALL` is added to every command when `ENABLE_GUILD_INSTALL=true`. Server installs are required for bot capabilities such as proactive DMs.
  - Components embed and verify the invoking user ID in their `custom_id` state and reject clicks from other users.
- **Permission-safe replies:** in `GUILD` and `PRIVATE_CHANNEL` contexts, if the app lacks Send Messages in `app_permissions`, non-ephemeral replies/deferrals automatically fall back to ephemeral. A permission error on an initial response is also retried ephemerally where possible.
- **Follow-ups:** user-install-only interactions are capped at 5 follow-up messages per interaction; the 6th is rejected with a logged warning before an API request. Prefer `editReply` over new follow-ups.
- **Proactive DMs & reminders:** Discord limits user-installed apps to responding to interactions, so outbound DMs are only supported when the bot is server-installed (`bot` scope). Enable `ENABLE_GUILD_INSTALL=true`, install the bot in a server, and use a shared surface for the user. In the default user-install-only mode `/config setup` reports that proactive DMs are unavailable and `/reminder set` returns a clear configuration error instead of creating reminders that cannot be delivered; the reminder scheduler also skips delivery and logs once. All `sendDM` payloads pass through the shared message sanitizer (2000-character content, V2 component/text caps, `allowed_mentions` default `{ parse: [] }`).
- **Single-process assumption:** interaction state, cooldown, and overflow `custom_id` payloads live in process memory; restarts lose outstanding overflow references (logged and counted as cache misses). Fatal gateway closes terminate the process so a supervisor can restart it.

## Prerequisites

- **Node.js** `>= 22.0.0` 
- A Discord application/token ([Discord Developer Portal](https://discord.com/developers/applications)) with **User Install** enabled

## Setup

```bash
git clone https://github.com/openUwU/assistant-chawn.git
cd assistant-chawn
npm install
```

Create a `.env` file in the project root (see `.env.example`):

```env
DISCORD_TOKEN=
OWNER_IDS=

# Optional
BRAND_COLOR=0xe4e4e7
ERROR_COLOR=0xed4245
DEBUG=false
ENABLE_GUILD_INSTALL=false # Set true to add GUILD_INSTALL to deployed commands
```

| Variable        | Description                                    | Required |
| --------------- | ---------------------------------------------- | -------- |
| `DISCORD_TOKEN` | Discord bot token                              | Yes      |
| `OWNER_IDS`     | Comma-separated user IDs treated as bot owners | No       |
| `BRAND_COLOR`   | Hex int used for default container accent      | No       |
| `ERROR_COLOR`   | Hex int used for error container accent        | No       |
| `DEBUG`         | When `true`, enables debug-level logs          | No       |
| `ENABLE_GUILD_INSTALL` | When `true`, deploys commands for `GUILD_INSTALL` as well as `USER_INSTALL` (for server-installed proactive DMs) | No |

## Running

```bash
npm run dev          # hot-reload via tsx
npm run build        # format, lint, generate meta & web data, compile tsc to dist/
npm start            # run compiled Node.js build (node dist/index.js)
npm run start:lowram # run with V8 heap capped (--max-old-space-size=64 --max-semi-space-size=2)
npm run build:web    # regenerate web/commands-data.js only
```

## Docker Compose

```bash
docker compose up -d --build
docker compose logs -f
```

## systemd Service

```bash
sudo useradd --system --no-create-home ui
sudo mkdir -p /opt/assistant-chawn
sudo cp -r dist data package.json .env /opt/assistant-chawn/
sudo chown -R ui:ui /opt/assistant-chawn
sudo cp systemd/ui-bot.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ui-bot
```

## License

See [LICENSE](./LICENSE). Hosting a public instance of this bot without permission is prohibited. Do not remove or modify the project credits.

## Credits

Maintained by [The OpenUwU Project](https://github.com/OpenUwU), created by [bre4d777](https://github.com/bre4d777) and collaborators.

<p align="center">
  <a href="https://discord.gg/Ez4gCJQDxB">Support Server</a>
</p>
