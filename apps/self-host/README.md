# Self-hosted account service

This directory runs the LucidBot account service, the Signal server and a mail catcher on one computer. No paid cloud account is necessary.

The account service is the Worker in `apps/auth-api`. `src/serve.ts` runs the built Worker with Miniflare and keeps its database, files and live state as local files in `/data`. Cloudflare calls the local storage of Miniflare experimental, so keep the backups.

## Limits

- Only the addresses in `SIGN_IN_ALLOWED_EMAILS` can sign in. If you remove an address, its open sessions continue until that person signs out.
- Sign-in codes go to the mail catcher on port 8025. Each person who can open it can sign in. Never make this port public.
- There is no TURN server. If a direct connection fails, the apps use the encrypted relay in the Signal server.
- Put an HTTPS proxy with WebSocket support before ports 3100 and 8081. The service answers only for the account host name in `ACCOUNT_HOST`. The proxy must keep `Host`, set `X-Forwarded-Proto`, and set `CF-Connecting-IP` and `X-Forwarded-For` to the address of the client. Let only the proxy connect to these ports.

## Install

1. Build the Worker on a computer with 4 GB of free memory: `bun install --frozen-lockfile --ignore-scripts`, then `LUCIDBOT_ACCOUNT_ORIGIN=https://<account host> LUCIDBOT_SIGNAL_ORIGIN=wss://<Signal host> bun run --cwd apps/self-host build`.
2. Copy the repository and `apps/auth-api/dist` to the server.
3. Make the settings files: `node apps/self-host/src/create-env.ts <directory> <account host> <Signal host> <email,email>`. Keep these files private and keep a copy of them.
4. Set `LUCIDBOT_SETTINGS` to the full path of the settings directory. Set `LUCIDBOT_BIND` to the IPv4 address that the proxy uses.
5. Start: `docker compose -f apps/self-host/compose.yaml up --build --detach --wait`.

## Game engine

The build also downloads the web files of the Godot engine from its GitHub release, checks them, and puts them in `apps/auth-api/dist/engine`. The service gives them at `/_openbot/game-engine/<version>/` to each person who can connect, without sign-in. The web client and exported web games load the engine from there. A game that was exported with an older engine version stops when the new build does not have that version. The service does not start without this directory, so do not copy `dist` from a build that failed.

## Desktop updates

The service gives the files of the `/updates` volume at `/_openbot/updates/<file>` to each person who can connect, without sign-in. It gives only `latest*.yml` and the LucidBot installers, APK files, archives and block maps.

- To supply files, set `LUCIDBOT_UPDATES` to the full path of a directory on the server, each time that you start the containers. Without it, the service uses an empty volume that it cannot write to.
- The service runs as user 1000. That user must be able to read the files.
- Copy the installers first and the `latest*.yml` file last, because the apps read that file to find a new version. Keep the block maps of older versions, so that an app can download only the changed parts.
- The service does not support more than one range in a request. Set `useMultipleRangeRequest: false` in the feed settings of the app, or each update downloads the full file.

The page `/download` lists the installers that are in the directory, the newest first. The download links of the apps open it. Keep the previous installer there too: a person who needs to go back can get it from that page. Name an Android APK `LucidBot-<version>.<build number>-arm64.apk`. The phone installs a newer APK only if it has the same signing key and a higher build number. To go back to an older APK, a person must first uninstall the app, and this deletes the data of the app on the phone.

### macOS

macOS installs an update only if the signature of the new app satisfies the signature rule of the installed app. `bun run dist:mac:own` signs with your own certificate, without an Apple developer account. Run it on a Mac with Rust.

1. Make the signing key one time. Keep both files out of the repository and do not lose the key: without it, each Mac needs a manual install again.

   ```sh
   (umask 077; mkdir -p ~/.config/lucidbot/mac-signing && cd ~/.config/lucidbot/mac-signing &&
   /usr/bin/openssl req -x509 -newkey rsa:2048 -nodes -days 9125 -subj "/CN=LucidBot own build" \
     -addext "basicConstraints=critical,CA:FALSE" -addext "keyUsage=critical,digitalSignature" \
     -addext "extendedKeyUsage=critical,codeSigning" -keyout key.pem -out certificate.pem)
   ```

2. Build. Use a higher `LUCIDBOT_BUILD_NUMBER` (1 to 999) for each build of the same upstream version. Build 2 of 0.98.1 is version 0.98.1002.

   ```sh
   LUCIDBOT_ACCOUNT_ORIGIN=https://account.example.com LUCIDBOT_SIGNAL_ORIGIN=wss://signal.example.com \
     LUCIDBOT_MAC_SIGNING_DIR=~/.config/lucidbot/mac-signing LUCIDBOT_BUILD_NUMBER=1 bun run dist:mac:own
   ```

3. Copy the `LucidBot-*` files of `dist` to the updates directory, then `latest-mac.yml`. A build is for the processor type of the Mac that made it, and the feed has one type at a time.

Apple does not know the certificate, so macOS stops the first start of a downloaded copy. Open **System Settings > Privacy & Security** and select **Open Anyway**. Later updates do not ask again. Because the certificate has no Apple team, this build turns off the macOS check that the app loads only libraries of its own team.

### Linux and Windows

These builds are not signed and are for x64 processors. A Mac can make both: `bun run dist:linux:own` or `bun run dist:win:own`, with the same `LUCIDBOT_ACCOUNT_ORIGIN`, `LUCIDBOT_SIGNAL_ORIGIN` and `LUCIDBOT_BUILD_NUMBER` as above. Rust is not necessary: the two voice libraries come from the release that `tinyasr-runtime.lock.json` and `pokka-runtime.lock.json` name. The workflow `voice-libraries.yml` makes that release when you push a tag `voice-libraries-<number>`.

Each build replaces `dist`. Copy the `LucidBot-*` files to the updates directory, then `latest-linux.yml` or `latest.yml`.

- Make the AppImage executable before you start it. Voice needs glibc 2.34 or newer, for example Debian 12 or Ubuntu 22.04. Remote desktop needs glibc 2.38 or newer, for example Debian 13 or Ubuntu 24.04.
- Windows SmartScreen warns about the installer, because it has no signature. Select **More info > Run anyway**. Because the build names no publisher, later updates are checked only with the hash in `latest.yml`, which the app gets from your account service.

## Phone updates

The service gives over-the-air updates to the phone app at `/_openbot/phone-updates/`, without sign-in. It reads the files from the directory `phone` in the `/updates` volume. Without them, each phone gets the answer that it has no update. The app accepts only an update that your key signed. [The mobile README](../mobile/README.md#over-the-air-updates) tells how to make the key, publish an update and copy the files.

## Check

`src/check.ts` loads the game engine, asks for a phone update, signs in, connects a host and a client through Signal, ends the session and removes the host. It needs `ACCOUNT_URL`, `SIGNAL_URL`, `MAIL_CATCHER_URL`, `CHECK_EMAIL` and `CHECK_SESSION_FILE`. If the session file exists, the check uses that session.

## Backups

The account service saves a backup to `/backups` when the newest one is a day old, and keeps 14. The backups are on the same disk, so copy them to a different computer. To save one now, run `node apps/self-host/src/backup.ts` in the `account` container.

To restore, stop `account`, replace the contents of `/data` with the contents of one backup, and start `account`.
