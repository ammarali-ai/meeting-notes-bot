# Discord Setup

## 1. Create the application

1. Go to https://discord.com/developers/applications → **New Application**.
2. Name it `Meeting Notes Bot`.
3. Copy the **Application ID** → `.env` → `DISCORD_CLIENT_ID`.

## 2. Create the bot user

1. Sidebar → **Bot** → Add Bot.
2. **Reset Token** → copy into `.env` → `DISCORD_BOT_TOKEN`.
3. Under **Privileged Gateway Intents**, enable:
   - Server Members Intent
   - Message Content Intent
   (Voice states are not a privileged intent — they come with the default Guilds intent.)

## 3. Invite the bot to your server

Sidebar → **OAuth2 → URL Generator**.

- **Scopes**: `bot`, `applications.commands`
- **Bot Permissions**:
  - View Channels
  - Send Messages
  - Embed Links
  - Read Message History
  - Create Public Threads
  - Send Messages in Threads
  - Connect (for voice state tracking)

Open the generated URL, pick your server, authorize.

## 4. Grab IDs

Enable Developer Mode in Discord (User Settings → Advanced → Developer Mode), then right-click to **Copy ID**:

- Server (Guild) ID → `.env` → `DISCORD_GUILD_ID`
- Channel to route internal errors → `.env` → `DISCORD_ERROR_CHANNEL_ID`

## 5. Test registration

Boot the bot:

```bash
cd discord-bot
npm install
npm run dev
```

The `ready` event auto-registers slash commands. If `DISCORD_GUILD_ID` is
set, commands appear instantly in that guild; otherwise they propagate
globally within ~1 hour.

## 6. Sanity check

In any channel where the bot has access, type `/help`. You should see an
ephemeral help embed.
