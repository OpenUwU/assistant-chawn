<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-3178C6.svg?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript"/>
  <img src="https://img.shields.io/badge/Node.js-339933.svg?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js"/>
    <img src="https://img.shields.io/github/stars/openUwU/assistant-chawn?style=for-the-badge" alt="Stars"/>
  <img src="https://img.shields.io/github/issues/openUwU/assistant-chawn?style=for-the-badge" alt="Issues"/>
  
</p>

# Ui

A Discord bot written in TypeScript for **Node.js**. Designed primarily as a **user-installable** application (`ApplicationIntegrationType.UserInstall` by default) usable from servers, Bot DMs, and private channels/GDMs. Server installation is optional (`ENABLE_GUILD_INSTALL=true`).

## Installation

- **Default install type:** commands are registered with `integration_types: [USER_INSTALL]` and contexts `[GUILD, BOT_DM, PRIVATE_CHANNEL]`. Server installation is optional: enable Guild Install under Installation Contexts in the Developer Portal first, then set `ENABLE_GUILD_INSTALL=true` to add `GUILD_INSTALL` to every command if you also want the bot available to server installations.

## Prerequisites

- **Node.js** `>= 22.0.0`
- A Discord application/token ([Discord Developer Portal](https://discord.com/developers/applications)) with **User Install** enabled. Enable **Guild Install** under Installation Contexts before setting `ENABLE_GUILD_INSTALL=true`.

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

| Variable               | Description                                                                          | Required |
| ---------------------- | ------------------------------------------------------------------------------------ | -------- |
| `DISCORD_TOKEN`        | Discord bot token                                                                    | Yes      |
| `OWNER_IDS`            | Comma-separated user IDs treated as bot owners                                       | No       |
| `BRAND_COLOR`          | Hex int used for default container accent                                            | No       |
| `ERROR_COLOR`          | Hex int used for error container accent                                              | No       |
| `DEBUG`                | When `true`, enables debug-level logs                                                | No       |
| `ENABLE_GUILD_INSTALL` | When `true`, also deploys commands for `GUILD_INSTALL` in addition to `USER_INSTALL` | No       |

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
