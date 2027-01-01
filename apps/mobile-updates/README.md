# LucidBot mobile update server

This Worker gives the mobile app its over-the-air updates. The
[self-hosted account service](../self-host/README.md#phone-updates) runs it at
`/_openbot/phone-updates` (`src/self-host.ts`). It answers the [Expo Updates protocol](https://docs.expo.dev/technical-specs/expo-updates-1/), version
1, for the `expo-updates` client in each store binary. It replaces EAS Update: the binaries name
this server in `updates.url` of `apps/mobile/app.config.js`.

How to publish, roll out and take back an update is in
[the mobile README](../mobile/README.md#over-the-air-updates). This file describes the server.

## Routes

| Route | Answer |
| --- | --- |
| `GET /manifest` | The update that the phone must run, as `multipart/mixed` with a signed `manifest` part, or a signed `directive` part that returns the phone to the bundle in its binary. `204` when the phone must keep what it runs. |
| `GET /assets/<hash>` | A bundle or an asset. The name is the SHA-256 of the file, so the answer never changes and has a one-year cache time. A phone that asks for a patch can get one: see [Patches](#patches). |

The phone sends `expo-platform`, `expo-runtime-version` and `expo-channel-name`. One binary is one
combination of these three values, and the server keeps one pointer for each binary.

## Files

The directory `phone` in the updates directory of the server has four kinds of files.
`src/protocol.ts` defines them, and `scripts/mobile-ota-lib.ts` writes them.

| Key | Content |
| --- | --- |
| `assets/<sha256, base64url>` | One file of an update. |
| `patches/<earlier bundle sha256>/<new bundle sha256>` | The difference between two bundles, in the `BSDIFF40` format. |
| `updates/<update id>.json` | The manifest text of one update and its signature. It never changes. |
| `pointers/<channel>/<platform>/<runtime version>.json` | What the phones of one binary get: an update with its rollout percentage and its base update, or the directive of a rollback. It also keeps the last 50 changes. |

A publish writes the files first, then the update, then the patches, then the pointer. So a phone never gets a
manifest whose files are not there.

## Patches

A publish makes a patch from each of the last three different bundles of the same binary
(`scripts/mobile-ota-patch.ts`). It applies each patch again and compares the SHA-256 before it
writes the patch. It writes no patch that is not smaller than the compressed bundle. A patch that
cannot be made does not stop the publish; the summary of the publish names it. The script uses the
`bzip2` command.

`expo-updates` asks for the bundle with `A-IM: bsdiff` and the ID of the update that it runs
(`Expo-Current-Update-ID`). The Worker finds the bundle of that update and answers `226` with
`IM: bsdiff`, `expo-base-update-id` and the patch. When there is no patch, or the server cannot read
it, the phone gets the full bundle. The phone compares the result with the SHA-256 in the
signed manifest. If a patch is damaged, the phone downloads the full bundle.

The first update after a store build is always a full download: the server does not have the bundle
that is in the binary, nor its update ID.

## Security

- **The Worker has no key and no write route.** `scripts/mobile-ota.ts` signs each manifest and
  each directive on your computer with your private key. The
  binary has the certificate (`apps/mobile/certs/certificate.pem`) and refuses a part whose signature
  the certificate does not accept. Thus a person who can write the files on the server
  cannot put new code on a phone. Such a person can stop updates or give a phone an older
  signed update again; a phone does not go back to an update that is older than the one it runs.
- **The phone checks each file.** The signed manifest has the SHA-256 of each file.
- **Request headers stay private.** A request has a random install ID (`EAS-Client-ID`) and, after
  a crash, the last fatal error text of the app (`Expo-Fatal-Error`). The Worker reads neither the
  error text nor any header that it does not need, logs no header, and stores nothing.
- **The server gives no other file.** The Worker can only read the updates directory, and it
  accepts only the routes above. `/_openbot/updates/` does not give the files of `phone`.

## Cache

The server reads the files for each request and keeps none in a cache. A file goes out with a
one-year cache time, because its name is its hash. A patch goes out with `no-store`, so no cache can
give a patch in place of a bundle.

## Rollout

`rolloutBucket` in `src/protocol.ts` gives each install a place from 0 to 99 for each update, from
the install ID and the update ID. An install below the rollout percentage gets the update. The
others get the base update, or nothing. An install keeps its place while the percentage grows, and
each update takes a different part of the installs. A phone that reports the update in
`Expo-Recent-Failed-Update-IDs` does not get it again.

## Checks

```bash
bun run typecheck:updates
bun run test:mobile-ota
```

`test:mobile-ota` (`scripts/mobile-ota-e2e.ts` in this folder) runs the Worker code on a temporary
directory with the real publish commands, then asks for updates as a phone does. It writes
`.openbot-build/mobile-ota-e2e/report.json`.

## Deployment

The build of `apps/self-host` has this Worker, so a new version of the account service also updates
it. The setup of the key, the certificate and the files is in
[the mobile README](../mobile/README.md#one-time-setup-of-over-the-air-updates).

Do not change the address of the account service or the path `/_openbot/phone-updates/manifest`. Each
store binary has the URL, and a binary cannot change it.
