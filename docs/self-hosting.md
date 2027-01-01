# Self-hosted remote access

LucidBot has no hosted account service, so remote access needs one of your own. To run the account
service and Signal, follow [apps/self-host](../apps/self-host/README.md). It needs one computer with
Docker and an HTTPS proxy, and no paid cloud account. This guide tells you how to connect the apps to it.

An account service gives access to a host with a ticket that its own key signs, and only for its own
Signal. Thus your Signal needs your account service, with its own keys.

Do not deploy `apps/auth-api` to Cloudflare with the top level of its `wrangler.jsonc`. Those values
are the ones of OpenBot: its Signal servers, its session webhooks and its administrator sign-in.

## What changes

- Accounts on your service are separate from OpenBot accounts. Each person signs in again.
- Each desktop and phone that connects to a host must use the same service.
- In the [Obsidian plugin](../apps/obsidian-plugin/README.md), open **Account service URL**
  before sign-in. Enter the HTTPS origin of your account service, for example
  `https://api.example.com`. The service supplies the Signal address.
- If you give the addresses at start, invitations are `lucidbot://join` links. Copy a link from the app
  and send it yourself. If the addresses are built in, invitations are `/join` links on your account
  origin. Send these links yourself too: each email goes to the mail catcher, not to the person.
- Only the addresses in `SIGN_IN_ALLOWED_EMAILS` can sign in. Add the address of a person before you
  invite them.
- Hosted servers, the GitHub App, Slack, Discord, the Telegram bot and the iPhone Live Activity relay
  stay off. OpenBot runs them with its own secrets.
- Site hosting stays off: an agent cannot publish a site, and App Studio has no **Share** button. Published pages
  need a site domain on the Public Suffix List, so that one page cannot set cookies for another.
- The other network connections in [PRIVACY.md](../PRIVACY.md) do not change.

In the examples, the account service is `api.example.com` and Signal is `signal.example.com`. Use your
own names.

## Start the app

You can build your addresses into the apps, or give them to the desktop app each time it starts.

To build them in, set these variables for the build. Each value is an origin, without a port or a
path. Build the account service with the same two origins.

| Variable | Example | Used by |
| --- | --- | --- |
| `LUCIDBOT_ACCOUNT_ORIGIN` | `https://api.example.com` | Desktop, Worker, web client, browser extension and Obsidian plugin |
| `LUCIDBOT_SIGNAL_ORIGIN` | `wss://signal.example.com` | The same builds, always with the account origin |
| `EXPO_PUBLIC_LUCIDBOT_ACCOUNT_ORIGIN` | `https://api.example.com` | Phone app |
| `EXPO_PUBLIC_LUCIDBOT_SIGNAL_ORIGIN` | `wss://signal.example.com` | Phone app, always with the account origin |

A build without an account origin uses `https://lucidbot.invalid`, which does not exist. Such a
desktop app needs the variables below, and its texts still name `lucidbot.invalid`. Email sign-in on the phone needs the built-in origin.
Links to agents, plugins, Marketplace items, chats, emails and published pages also need it, and
so do the command for a new server, the app icons in the Marketplace, Godot games in the web client and exported Godot web games. MCP sign-in to TradingView, NoCFO, Found and Meta also needs
it, because these services return only to an `https` address. LucidBot has no Meta app: to connect Meta's
MCP server, add `https://mcp.facebook.com/ads` as an own MCP server, save your own Meta app as its
sign-in app, and add `<account origin>/oauth/mcp-callback` to the redirect addresses of that app.

### Browser extension

The extension is not in the Chrome Web Store. Build it and load it in Chrome.

1. Run `bun install --frozen-lockfile --ignore-scripts` in this repository.
2. Run `bun run --cwd apps/browser-extension build` with the two `LUCIDBOT_` variables of the table.
3. Open `chrome://extensions` and turn on **Developer mode**.
4. Select **Load unpacked** and choose `apps/browser-extension/dist`.
5. Open the side panel and sign in with an email code, or approve the sign-in in the desktop app. The
   sign-in with the web app works only if `BROWSER_EXTENSION_IDS` in `apps/auth-api/wrangler.jsonc` has the
   id that Chrome shows for the extension.

Keep the folder: Chrome loads the extension from there. After a new build, select the reload button of
the extension on the same page.

### Start with other addresses

To give the addresses at start, do these steps on each computer that hosts or connects.

1. If you signed in to another account service before, sign out in the app. Otherwise the app sends the old
   session token to your service.
2. Quit the app. Then start it with the two variables. `OPENBOT_REMOTE_SIGNAL_URL` is the Signal
   address with the path `/v1/signal`.

   macOS:

   ```sh
   OPENBOT_AUTH_API_URL=https://api.example.com \
   OPENBOT_REMOTE_SIGNAL_URL=wss://signal.example.com/v1/signal \
   /Applications/LucidBot.app/Contents/MacOS/LucidBot
   ```

   Linux:

   ```sh
   OPENBOT_AUTH_API_URL=https://api.example.com \
   OPENBOT_REMOTE_SIGNAL_URL=wss://signal.example.com/v1/signal \
   ./LucidBot-<version>-x86_64.AppImage
   ```

   Windows (PowerShell):

   ```powershell
   $env:OPENBOT_AUTH_API_URL = "https://api.example.com"
   $env:OPENBOT_REMOTE_SIGNAL_URL = "wss://signal.example.com/v1/signal"
   & "$env:LOCALAPPDATA\Programs\LucidBot\LucidBot.exe"
   ```

   This is the default install folder. If you chose a different folder in the installer, use it.

3. Sign in with an email address. The code goes to the mail catcher of your service.
4. To connect an iPhone, scan the connection QR code from the desktop app. The phone then uses the
   service of that desktop.

Set the variables each time that you start the app. Without them, the app uses the built-in origin
and sends your session token there. To change the service, sign out first.

The app does not start, and shows an error, if `OPENBOT_REMOTE_SIGNAL_URL` is not a `wss:` URL, has
a user name or password, or is set without `OPENBOT_AUTH_API_URL`.

## Updates

After each LucidBot update, do the steps of the [installation](../apps/self-host/README.md#install) again with
the same version, but keep your settings files:

1. Build the account service with the same two origins.
2. Pull the same version on the server, and copy the new `apps/auth-api/dist` to it.
3. Set `LUCIDBOT_SETTINGS` and `LUCIDBOT_BIND` as before, and run the same `docker compose` command.

The service applies the new database migrations when it starts.
