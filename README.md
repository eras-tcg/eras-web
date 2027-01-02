# ErasWeb

Front Angular de ERAS (reemplazo del front Vue). **Estado y cómo retomar:** [`docs/HANDOFF.md`](docs/HANDOFF.md) · plan: [`docs/PLAN_MIGRACION_FRONT_ANGULAR.md`](docs/PLAN_MIGRACION_FRONT_ANGULAR.md) · paridad: [`docs/PARIDAD.md`](docs/PARIDAD.md).

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.2.4.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Modo solo sin conexión (offline game against the bot)

"Jugar" → **Modo solo sin conexión** plays against the bot entirely in the browser: eras-server's own engine
(rules and bot, Kotlin/JS) runs in a Web Worker and answers the board's actions with the same messages the server
would push, so the board and `GameStore` are the same as online. The option is always listed and moves to the top
(with a notice) when the browser is offline or the server cannot be reached.

- **How it is wired** (`src/app/data-access/simulator`): `GameStore` talks to a `GameTransport` — `StompTransport`
  (online, unchanged) or `LocalTransport`, which drives `engine.worker.ts` through `LocalEngine` (one worker per visit,
  cards installed once). `OfflineGame` builds the game: the starter decks (`/engine/starter-decks.json`) and the
  player's own decks, loaded in this visit or kept on the device (`local-decks.ts`, mapped as the server's `DeckLoader`
  does). The room is always `local`; `RoomsApi.createLocal()`/`get('local')` describe it without the server.
- **Not available offline:** manual (editor) actions, ranked and sharing the room. Rewards and the match history come once connected (below).

- **Going on with a game** (2.27, `offline-match.ts`): the worker tells each step (`progress`) and the page keeps the
  game in course in IndexedDB (`offline-match:<userId>:game`, its configuration, once; `:steps`, each action with the
  bot's moves). After a reload the board goes on by itself, and "Jugar" shows **Continuar partida**: the engine plays
  the steps again (`replaySteps`) and the board joins the room to get its state. Only with the same engine build and
  the same cards (`canResume`): after an update it cannot, and the player is told. Leaving the game, or its end, drops it.
- **A game that will not count** is told before playing (`offline-rewards.ts`, with the collection kept on the device),
  and a refused one says why in the notice.

### Everything but online play without the connection (2.27)

In the installed app and in the browser, with no network or with the server out of reach:

- **Cards, editions, collection, deckboxes and decks** are read from the device (`offline-library.ts`, the whole
  catalog, kept after each load with the connection). `worksFromDevice` (`core/server/server-access.ts`) lists the
  screens that prefer the server but open without it: the cards, a deck, the deck builder.
- **Saving and deleting decks** (`data-access/decks/pending-decks-rules.ts`, pure, and `pending-decks.ts`): kept in
  IndexedDB (`pending-decks:<userId>`, one change per deck) and shown over the server's decks; `OfflineLibrarySync`
  sends them each time the server can be reached, before the games. A new deck has a `local-…` id until then. Nothing is
  overwritten: a deck that also changed elsewhere stays and the player's becomes "… (copia)"; a creation whose answer
  was lost is found by its `createdAt` instead of made twice. Refused, it stays on the device with the reason in "Mazos".
- **A deck being edited** is kept in `localStorage` on each change (`deck-draft-storage.ts`) until saved or discarded:
  closing ERAS loses nothing, and the builder offers to discard what it recovered.
- **Preferences** changed without the server win over the account's and are sent (`preference-sync.ts`).
- **A card whose picture is not on the device** shows its name (`eras-card-face`).
- **Still needs the server:** online and ranked games, the shop and packs, crafting, claiming missions, deckboxes'
  changes, public decks, rankings, administration.

### Offline games and rewards (2.6)

A game of Modo solo sin conexión that reaches its end counts, once the player connects, exactly as a game against the
server's bot (casual: never ranked): for the missions and the progression as a game against a player (but the welcome
step "Tu primera partida", which asks for a game against another player), and only if the server, playing it again
with the same engine, gets the same game. Every such game counts (no daily cap); the deck it recorded counts if it is
legal and the player owns its cards, even if the saved deck was edited or deleted since.

- **Recording** (`engine.worker.ts` with `offline-record.ts`, pure): the worker keeps every body the board sends, in
  order, with the number of moves the bot made after it before the next one (the worker moves the bot between the
  player's actions: that order is the game), and the moment the room reaches its post-game posts `finished` with the
  record: the match's seed and bot level, the player's id, when the room was made and when it ended, the decks the
  actions chose (their card ids, one per copy), the actions, and `LocalMatch.result()` (game number in the room,
  winner, end, turns, and the engine's digest of the game without the clock's times). A rematch's game carries the
  room's actions from the start. Only a signed-in player's games are kept; a game left before its end is not.
- **Kept on the device** (`offline-games.ts`): IndexedDB `eras`/`kv`, key `offline-games:<userId>`, each game with a
  new UUID and the engine's build (`ENGINE_BUILD`); at most 50 per player (the oldest go first); kept across reloads,
  offline starts and signing out (they are the player's, sent when they sign in again).
- **Sent on connecting** (`offline-games-upload.ts`, its own chunk, started by `OfflineLibrarySync`, which DataPrefetch
  makes when the player connects, each time the server can be reached again and after each sync of the library; and when a game ends: before connecting the
  connection gate refuses it at once, nothing reaches the server): `POST /api/simulator/offline-games`
  `{"games": [game]}`, one game per request (the server plays each again). Counted, counted before or refused: dropped
  from the device; left for later by the server (`retry`: busy, or the player's replays of the day spent; never a refusal)
  or not sent (no connection): kept, and sending stops until the next time. A notice sums it up ("2 partidas sin
  conexión registradas · 1 victoria · tus misiones avanzaron"), drawn by the chunk itself with the look of the app's
  notice (importing ConnectionService there would split the first screen's code).
- **What the server checks and grants:** eras-server `eras-engine/README.md`, "Offline games and rewards".
- **Tests:** `offline-record.spec.ts`, `offline-games.spec.ts`, `offline-games-upload.spec.ts`; the installed app's
  e2e (`e2e/pwa/local-first.spec.ts`) plays a game without the connection, connects, and checks the upload's body
  and the device's queue emptied.

### Installable app (PWA) and offline start

The production builds (`production`, `staging`, `aws`) register a service worker, `public/eras-sw.js`: Angular's
`ngsw-worker.js` (configured by `ngsw-config.json`) plus a cache for the card pictures. It is registered once the app
is stable (`registerWhenStable:30000`), or at once when the player turns on "Guardar el juego para jugar sin
conexión" (profile).

- **What it keeps:** on install it downloads the app shell and every chunk (the board, the engine's worker), the fonts,
  icons, card back and `/engine/*.json` (prefetch groups; the engine's `?v=` is ignored for the match). `/images/**`
  is kept as it is used. It never keeps `/api`, `/ws`, `/wake`, the login or anything of the account (no data groups;
  those paths are not navigations either).
- **Card pictures** (another origin, the R2 image host): cross-origin `<img>` requests are answered cache first from
  `eras-card-images-v1` (CORS when the host allows it, otherwise an opaque response; at most 1500, the oldest go
  first; the URLs carry `?v=` so they never go stale). Profile → Preferencias → **Guardar el juego para jugar sin
  conexión** (`features/profile/offline-keep.component.ts`, a device preference `eras-keep-offline`) downloads the
  pictures of the starter decks and of the player's saved decks into that cache at once, then by itself after each
  sync of the library like the installed app (`OfflinePicturesAuto`: not on data saving / mobile data / 2G), with
  the progress and how many are kept. It also asks the browser to keep the storage (`navigator.storage.persist`), as
  installing does; a first visit never asks.
- **Decks for offline:** whenever the player's decks and the card catalog are loaded online they are kept in IndexedDB
  (`eras` / `kv`, key `offline-library:<userId>`: the decks, the whole catalog, the collection and the deckboxes;
  `offline-library-sync.ts`). Modo solo sin conexión offers them after a reload or an offline start. Signing
  out deletes them.
- **Offline start:** the installed app opens without the network on "Jugar" (from the home), without waiting for the
  backend (the AWS warm-up screen is skipped while offline), with a "Sin conexión" notice and the server's modes left
  out. An expired session is kept until the connection is back (and never ends an offline game); it then goes to the
  login as before. Without any session, the login says it needs internet once.
- **`/descargar`** (`features/home/download`): public page with every app (the APK, the Windows installer, iPhone and
  iPad, other computers), this device's first; it needs no session and does not wake the server (`isServerlessPage`).
  Linked from the login. The dialogs below share its guides.
- **Install:** "Jugar" → **Descargar ERAS** gives the app for the device: the APK on Android and the installer on
  Windows when the site publishes them (each with how to install it), otherwise the browser's prompt
  (`beforeinstallprompt`, caught from the start by `index.html`) or, on iPhone/iPad, how to add it (Compartir →
  Agregar a inicio). Hidden once installed, and where nothing can be installed. Manifest:
  `public/manifest.json` (icons in `public/icons`, maskable 192/512).
- **Updates:** the service worker checks for a new version every 5 minutes and when the tab is shown; when it is ready
  the header says "Nueva versión disponible – Recargar" (never over a game's table, never reloading by itself). If
  the service worker lost part of the running version, it asks to reload.
- **Serving:** `ngsw.json`, `ngsw-worker.js`, `eras-sw.js`, `index.html` and the manifest must be revalidated
  (`no-cache`), hashed bundles immutable, JS/JSON compressed (`nginx.*.conf` do it; the AWS deploy is in eras-tcg/infra).
- **Tests:** `npm run e2e:pwa` builds and runs `e2e/pwa` against the production build: online once, then offline and
  reopened, a game with the deck kept on the device, and the install button (and the local-first app, below).

### The installed app: local-first, landscape, full screen (2.5)

"The app" is the site opened from the home screen (`display-mode` standalone or fullscreen, or an iPhone home screen
app: `core/pwa/app-mode.ts`, decided once at start). The browser's tab keeps the site exactly as before.

- **Local-first, the server on demand** (`core/server/server-access.ts`, `connection.ts`, `connection.service.ts`):
  opening the app contacts nothing (no `/api`, no `/wake`: the backend that sleeps stays asleep) and nothing connects by
  itself: only the player does, on the start screen, with "Conectar" or accepting to.
  - **The start screen** (2.28; `core/start/app-start.ts`, `features/start`): what the app opens with, once per visit;
    `startGuard` holds the router meanwhile, so a link opens afterwards. "Jugar" ("Iniciar sesión" with no account): the
    latest version (a reload goes on by itself), the server, the session (`SessionCheck`) and the cards, one bar on the
    same screen, then the hub or the login. "Jugar sin conexión": goes in with the device's copy and asks nothing; with no
    account on the device it says to sign in once. In development, `?app=1` shows the app in a tab (`?app=0` undoes it).
  - **Works before connecting:** the hub (with the editions' artwork kept from the last visit), Jugar, Modo solo sin
    conexión (the engine in a worker, the player's decks kept on the device), the tutorial, the player's decks kept
    on the device (Mazos), the profile's preferences.
  - **Opens with the device's copy, internet or not** (`worksFromDevice`): the cards, a deck's page, the deck builder.
  - **Offers to connect** (`ConnectionService.ask`, `connectionGuard`): Online, Modo solo with the server's bot, the Sala
    de pruebas, ranked/ranking, missions, the shop and the gems, public decks, tierlist, administration: any screen not
    listed in `routeNeedsServer` (new screens need the server by default). They show a small crossed-out cloud.
  - **"Conectar"** (the quick buttons, top right): *Sin conectar* / *Conectando…* / *Conectado* / *Sin internet*.
  - **Connecting:** the existing warm-up (health check, `/wake`, waiting) shown over the app with "Seguir sin
    conexión"; then the stores load (wallet, missions, progression, rank, avatar, collection, the prefetch) and the
    offline library is synced again; an expired session goes to the login, as usual. Connected once, it stays
    connected for the visit (a reload too: `sessionStorage`); opening the app again starts unconnected.
  - **Nothing slips through:** `connectionGateInterceptor` (the first interceptor) answers any `/api` request at once
    with a "Conéctate…" error (status 0, as offline) without sending it; the stores that load by themselves wait for
    `ServerAccess.allowed`; the token's expiry never signs out before connecting.
  - **Up to date** (`data-access/freshness`): while connected, back on the app or the menu, after a game, going online
    and every 10 minutes it looks for a new version, newly published card effects (static files, at most once a minute)
    and the catalog and editions (about 165 KB compressed, at most every 5 minutes), taken only if they changed. Never over
    a game; it does not wake a server that sleeps nor keep it awake with nobody touching the app. Before the online rooms
    the installed app takes a newer version first (`latestVersionGuard`).
  - Offline (no network) everything is as in 2.4: Jugar as landing, "Sin conexión", the decks kept on the device.
- **Landscape and full screen** (`core/pwa/app-screen.ts`): the page asks for both, not the manifest (`display:
  standalone`, no `orientation`): on some Android phones (Xiaomi's HyperOS/MIUI, as reported) an installed app whose
  manifest asks for either never opens from its icon (`core/pwa/manifest.spec.ts`). At runtime, on a phone or tablet (a
  coarse pointer), the first tap asks for full screen (`requestFullscreen`, needs a gesture) and
  `screen.orientation.lock('landscape')`; again after coming back from the background or leaving full screen. No
  "Pantalla completa" buttons there. On a computer (an installed window, the Windows app) full screen is a
  preference of the device in Preferencias (Interfaz, and Pantalla in a game), not a button in the top bar:
  `core/pwa/app-fullscreen.ts` applies it as the app opens (the Windows app through its shell; elsewhere on the first
  tap or key, as browsers need a gesture) and follows it when the player leaves it (Esc, F11). Held upright
  where the lock is refused (iPhone, some browsers): "Gira el teléfono" covers the whole app
  (`RotateOverlayComponent`).
- **A layout that does not jump:** the app's height is `--app-height`, measured on start, on turning the phone and on
  entering/leaving full screen; on a touch screen a shorter window with the same width (Android's bars shown for a
  moment by a swipe, the keyboard) keeps the height (`nextLayoutHeight`). The hub, the board, full-height pages and
  the warm-up use `var(--app-height, 100dvh)` (the browser keeps `100dvh`); `viewport-fit=cover` and
  `env(safe-area-inset-*)` keep content clear of notches.
- **Tests:** `e2e/pwa/start.spec.ts` (the start screen; every screen gone through without the server and with internet:
  zero requests) and `e2e/pwa/local-first.spec.ts` (in `npm run e2e:pwa`, against the AWS build in `dist/eras-web-aws`, which
  `e2e:pwa` builds too; `pwa-server.ts` counts every request reaching the backend and plays a backend that sleeps):
  zero backend requests until the shop or "Conectar" is tapped, then the warm-up and `/wake`; a game against the bot;
  no full screen button; "Gira el teléfono" upright; the layout box unchanged when the window is 48 px shorter; and the
  browser's tab as before.

### The Android app (2.7)

A native Android app (Capacitor 8) around the same Angular code, downloaded from the site as an APK
(`/app/ERAS.apk`; not in Google Play). The site and the PWA are unchanged; on an Android phone "Jugar" offers
the APK (with how to allow installing it) from "Descargar ERAS" once the site publishes
an APK (`core/pwa/android-app.ts` reads `/app/app-update.json`; elsewhere it installs the page).

- **What it is:** `android/` (committed; `npx cap sync android` copies the web build into it), `capacitor.config.ts`
  (appId `com.erastcg.eras`, the page served at `https://localhost` from the APK). The web part is the build
  `capacitor` (`ng build -c capacitor` → `dist/eras-web-capacitor/browser`): the AWS build with
  `environment.capacitor.ts`, whose API, socket and `/wake` are `https://www.erastcg.com/...` by full address (the
  servers allow the origin `https://localhost`: eras-server and eras-users `cors.app-origins`; `/wake` is sent
  `no-cors`, its answer is never read), and without ngsw (the code is in the APK).
- **The installed app's behaviour** (`AppMode` `'app'`, `core/pwa/app-mode.ts`: `isNativeApp()` reads the bridge
  Capacitor puts on the page): local-first, offline games, the card pictures kept automatically; the pictures are
  served by `eras-pictures-sw.js` (the pictures' half of `eras-sw.js`, registered alone there). No "Descargar ERAS",
  no full screen API or orientation lock from the page, no `index.html` version polling.
- **Native screen** (`MainActivity.java`): landscape (`sensorLandscape`), immersive full screen (the bars show for a
  moment over the game on a swipe, see-through, and hide again; re-applied on resume and focus), laid out under the
  cutout, the WebView never resized by the bars (only the keyboard pushes it up). Capacitor's `SystemBars` insets
  handling is off. Back button: closes a dialog, goes back a screen, leaves the app from the hub. Icons and splash:
  `python3 scripts/android-icons.py` (from `public/icons`).
- **Updates without reinstalling** (`core/native`, `@capgo/capacitor-updater` self-hosted: no Capgo cloud, no
  statistics): the site publishes `/app/web-<version>-<build>.zip` (the capacitor build) and `/app/app-update.json`
  (`{version, build, url, sha256, minNativeVersion, apk, apkVersion, apkVersionCode}`, `scripts/app-update.mjs`). The
  app reads the manifest with native HTTP (a file on the CDN: the backend is never woken) on start and, at most hourly,
  on coming back to it; a later `build` is downloaded (the updater checks the SHA-256) and taken as the PWA's new version: by itself on a
  safe screen or with "Nueva versión disponible – Recargar", never over a game. The new web part must start
  (`notifyAppReady`) within 15 s or the updater goes back to the previous one; a deploy is tried twice at most.
  `environment.liveUpdates` turns the live updates off (the APK check stays).
- **Which deploy is later (`build`):** the time of the deployed commit (`git log -1 --format=%ct`), compiled into the web
  part (`ng build --define`, `core/version/app-build.ts`) and written in the manifest. Every deploy reaches the apps
  whether or not the version was raised (a new engine, say); running an old commit again does not. The apps before
  2.26.0 compare `version` alone: any version above theirs takes them to the ones that compare builds.
- **Rolling back:** re-running an earlier deploy puts the site and the PWA back, but the Android apps that already took (or
  downloaded) the later one keep it: they only move forward. To take a change back from them too, revert it with a new
  commit and deploy: a later build, even if the version goes down.
- **When an APK is needed:** native changes (Java, the manifest, `capacitor.config.ts`, plugins, the Capacitor
  version) only reach players with a new APK. The APK's versionName is `package.json`'s version and its versionCode
  is derived (2.7.0 → 20700, MAIN·10000 + FEATURES·100 + FIXES), so every deploy builds a newer APK; installed apps
  ignore it while their versionCode ≥ `android/native-release.json` `minNativeVersion`, and take the web part live.
  After a native change set `minNativeVersion` to the new version's code: older apps then say they no longer update
  by themselves, with "Descargar" (the APK, installed over the app without losing anything), and do not take a web part they cannot run.
- **Releasing:** web-only change → deploy: the APK and the live update are published with the site (the version is for
  people; bump it as usual, FEATURES and FIXES below 100). Native change → the same plus `minNativeVersion`.
- **CI** (`.github/workflows/ci-cd.yml`, job `android`): `ng build -c capacitor`, `npx cap sync android`,
  `./gradlew assembleRelease` (JDK 21, Android SDK), then the zip and the manifest; the job `site` puts them under
  `app/` in the site's artifact (eras-tcg/infra `deploy-site.sh` uploads the APK with its content type and
  invalidates `/app/*`). Signed with the release key from the repository's secrets; without them the APK is signed
  with a debug key, kept only as the run's artifact `ERAS-debug-signed-NOT-FOR-DISTRIBUTION`, and nothing is
  published under `/app` (the site keeps the APK it had).
- **Release key (once, by the owner; never committed):**
  ```bash
  keytool -genkeypair -v -keystore eras-release.jks -alias eras -keyalg RSA -keysize 4096 -validity 10000
  base64 -w0 eras-release.jks > eras-release.jks.b64     # macOS: base64 -i eras-release.jks -o eras-release.jks.b64
  ```
  GitHub → eras-tcg/eras-web → Settings → Secrets and variables → Actions → New repository secret:
  `ANDROID_KEYSTORE_BASE64` (the `.b64` file's content), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`eras`),
  `ANDROID_KEY_PASSWORD` (the same as the keystore's unless another was given). Keep `eras-release.jks` and its
  passwords backed up in two safe places: an APK signed with another key cannot update the installed app (players
  would have to uninstall it, losing what the app keeps on the phone). Delete the `.b64` file afterwards.
- **Locally:** `npx ng build -c capacitor && npx cap sync android && (cd android && ./gradlew assembleDebug)` (Android
  SDK with platform 36, JDK 21) → `android/app/build/outputs/apk/debug/app-debug.apk`; `adb install -r` it.
- **Tests:** `core/native/app-update.spec.ts` (manifest, versions, builds, plan, attempts), `core/native/native-bridge.spec.ts`
  (the whole check, with the plugins faked), `npm run test:scripts` (the published manifest), `core/pwa/app-mode.spec.ts`,
  `core/http/api-config.spec.ts` (the app's environment and build), `core/pwa/android-app.spec.ts`, and the Android
  app's part of `version.service.spec.ts`.

### The Windows app

A Windows program (Electron, `desktop/`) that opens the site in its own window: `https://www.erastcg.com`, the same
code and the same service worker as the browser, so it plays offline and updates like the installed PWA. Downloaded
from the site (`/app/ERAS-Setup.exe`, not in the Microsoft Store). On a Windows PC "Descargar ERAS" gives the
installer (with how to get past SmartScreen) once the site publishes it (`core/pwa/desktop-app.ts` reads `/app/desktop.json`).

- **What it is:** `desktop/main.cjs` (one maximized window, no menu bar, F11 for full screen, the site's
  "Pantalla completa" preference set through `erasDesktop.setFullScreen` and told back with `onFullScreenChange`,
  other sites open in the
  player's browser, a page asking for the connection when the site was never loaded, `desktop/offline.html`) and
  `desktop/preload.cjs`, which sets `window.erasDesktop`: the site then runs as the installed app (`AppMode` `'app'`,
  `isDesktopApp()` in `core/pwa/app-mode.ts`: local-first, offline games, no "Descargar ERAS").
- **Updates:** the site updates itself inside it (ngsw, `VersionService`), so players never reinstall for a web
  change. A new installer is needed only when `desktop/` changes: bump `desktop/package.json`'s version.
- **CI** (job `desktop`, `windows-latest`): `npm ci && npm run dist` in `desktop/` (electron-builder, NSIS one-click
  installer per user, shortcuts on the desktop and the start menu, the icon from `public/icons/icon-512.png`), then
  `desktop.json` (`{version, exe}`); the job `site` puts both under `app/` (eras-tcg/infra `deploy-site.sh` uploads
  the installer as a download).
- **Not code-signed:** Windows SmartScreen warns about an unknown publisher ("Más información" → "Ejecutar de todas
  formas"; the dialog says so). Signing needs a code-signing certificate (yearly cost) and electron-builder's `win`
  signing options with its secrets.
- **Locally:** `cd desktop && npm ci && npm start` (opens the site; `ERAS_URL=http://localhost:4200/` for a local
  build). `npm run dist` builds `desktop/release/ERAS-Setup.exe`; on a PC without Developer Mode extracting
  electron-builder's signing tools fails on symbolic links: add `-c.win.signAndEditExecutable=false` (the exe then
  keeps Electron's icon) or turn Developer Mode on.
- **Tests:** `core/pwa/desktop-app.spec.ts`, `core/pwa/app-mode.spec.ts`.

### Updating the vendored engine

The engine lives in [`vendor/eras-engine`](vendor/eras-engine/README.md) (built from eras-server/eras-engine; the
README there and `BUILD.json` say which commit). eras-web's build only reads that folder. To update it:

```bash
cd ../local-dev/src/eras-server/eras-engine && ./gradlew jsBrowserProductionLibraryDistribution
cd ../../eras-web && npm run engine:update   # copies the package, writes BUILD.json and engine-build.ts
```

The programmed cards also arrive without a deploy: `published-cards.ts` takes the ones published at `/card-data`
(DriveManager's workflow "Publicar cartas") when they are newer than the vendored ones and made for the same engine
(`ENGINE_ID`), keeps them on the device and falls back to `vendor/eras-engine`. Run `engine:update` from a clean
DriveManager checkout: a build with uncommitted changes gets `CARDS_NUMBER = 0` and never takes published cards.

Then update the "Built from" line of `vendor/eras-engine/README.md` and commit the folder with
`src/app/data-access/simulator/engine-build.ts`.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
