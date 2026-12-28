# Rotation Board

A static volleyball positioning board for **5-1** and **6-2** offenses. Set up a
roster and lineup, then step through all six rotations in three views:

- **Home** — logical rotational positions with overlap rules.
- **Serve receive** — two formations (Option 1 / Option 2).
- **Service** — the serving formation, with the middle blocker centered at the
  net, pins staggered around her, and the zone-1 server behind the baseline.

Front-row players are drawn as squares and back-row players as circles. Dotted
lines mark side-to-side overlap pairs, solid lines mark front-to-back pairs, and
overlap lines are hidden on the Service view. The middle blocker serves in
rotations 3 and 6; otherwise the libero replaces the back-row middle.

The app is plain HTML, CSS, and JavaScript. There is no build step, no backend,
and no database. Roster, lineups, and settings are saved in the browser's
`localStorage`.

## Features

- Roster with player names and jersey numbers.
- Multiple named lineups per offense — create, duplicate, rename, delete, and
  switch between them without losing assignments.
- Ad-hoc substitutions — tap an on-court player to swap in a bench player, then
  save the change to an existing or new lineup, or discard it.
- 6-2 pair substitution — seven players are active at a time; use **Sub 6-2**
  at any time (or confirm it in the Next flow before rotation 4) to bring in the
  waiting setter/right-side pair.
- 5-1 lineup: OH1, OH2, MB1, MB2, S1, RS1, L.
- 6-2 lineup: OH1, OH2, MB1, MB2, S1, S2, RS1, RS2, L.
- Six rotations with Home, Serve receive, and Service views.
- Main Next flow: Service → Serve receive → next rotation Service.
- Board view (one rotation) and All Rotations view (all six at once).
- Hideable Team Setup / Roster sidebar, with a mobile drawer.
- Touch-friendly Back / Next rotation buttons and arrow-key navigation.
- JSON export and import for backups and moving between devices.
- Installable as a PWA with offline support.
- Responsive layout with iOS safe-area handling and print styling.

## Run locally (desktop)

No dependencies or build step are required. From the project folder:

```sh
cd /Users/pting/dev/vballrotations
python3 -m http.server 8123
```

Then open <http://localhost:8123/> in a browser.

> Use a local server rather than double-clicking `index.html`. Opening the file
> directly with `file://` mostly works, but the service worker and offline
> caching only register on `http://` or `https://`.

If port 8123 is busy, use another port (for example `8124`) and open the
matching URL.

## Run on iPhone or iPad

The app is a website, not an App Store app. On iOS, install it to the Home
Screen from **Safari** so it opens full-screen like a native app.

Remember that `localhost` on the phone means the phone itself, not your Mac.
The phone must reach the app over your network or the internet.

### Option A — Same Wi-Fi (quickest)

1. Stay on the same Wi-Fi network as the Mac.
2. Start the server from the project folder, listening on all interfaces:

   ```sh
   cd /Users/pting/dev/vballrotations
   python3 -m http.server 8123 --bind 0.0.0.0
   ```

3. Find the Mac's local IP address:

   ```sh
   ipconfig getifaddr en0   # Wi-Fi; try en1 if this prints nothing
   ```

   It looks like `192.168.1.42`.

4. In **Safari on the iPhone/iPad**, open:

   ```text
   http://192.168.1.42:8123
   ```

   (Use your Mac's actual IP and port.) If macOS asks whether to allow
   incoming connections for Python, choose **Allow**.

5. Add it to the Home Screen (steps below).

With plain `http://` on a LAN address, the app still installs and runs
full-screen, but the browser treats the origin as insecure, so the service
worker will not register and **offline support will not be available**. Use
Option B for a fully offline PWA.

### Option B — HTTPS hosting (recommended for full PWA/offline)

Deploy the static files to any HTTPS static host, for example GitHub Pages,
Netlify, Cloudflare Pages, or Vercel. Then open the HTTPS URL in Safari on the
device and add it to the Home Screen. HTTPS makes the service worker available,
so the app shell is cached and the board opens without a network connection.

### Add to the Home Screen

1. Open the app in **Safari**. (Chrome, Firefox, and other iOS browsers cannot
   add sites to the Home Screen.)
2. Tap the **Share** button (square with an arrow pointing up).
3. Scroll down and tap **Add to Home Screen**.
4. Give it a name, then tap **Add**.
5. Launch it from the new icon on the Home Screen. Because the app includes
   `apple-mobile-web-app-capable`, it opens full-screen without Safari's bars.

If it opens with the Safari address bar, you created a bookmark instead of a
Home Screen app — repeat the steps from Safari.

### Updating and clearing on iOS

- Reopen the app while online to fetch updated files. Navigations are
  network-first, so the latest version is used when available.
- To force a clean reinstall, delete the icon from the Home Screen and add it
  again from Safari.
- To clear saved roster/lineup data, use **Reset all data** in the app's
  "Your data" card. Saved data is stored per browser/device and is not synced.

## Managing lineups

Each offense keeps its own set of named lineups. Use the **Saved lineups**
selector in the Lineup card to switch between them, and the buttons below it to:

- **New** — create an empty lineup for the current offense.
- **Duplicate** — copy the active lineup, including all assignments.
- **Rename** — change the active lineup's name.
- **Delete** — remove the active lineup (each offense keeps at least one).

The 5-1 / 6-2 toggle switches offense groups and remembers the last lineup you
used in each group. Rosters are shared across all lineups.

## Stepping through rotations

The large Next button follows the game sequence. By default it skips Home:
**Service → Serve receive → next rotation Service**, ending with rotation 6
serve receive back to rotation 1 service.

Check **Show Home in Next** in the rotation controls to include Home between
rotations: **Home → Service → Serve receive → next rotation Home**. The Home
tab stays available as a reference either way; starting from Home, Next goes
to that rotation's Service view. The checkbox setting is saved with your data.

In a 6-2, seven players are on court at a time. The lineup card shows the
active seven and the waiting pair. When Next reaches rotation 3 serve receive,
it offers **Sub 6-2** before rotation 4: click Next (or the Sub 6-2 banner
button) again to bring in the waiting setter and right side and advance to
rotation 4 (Home or Service according to the checkbox), or choose **Not yet**
to keep the current pair and continue. The same offer appears at rotation 6
serve receive before rotation 1 when the other pair is ready. If the incoming
pair is not fully assigned, Next keeps the current pair and moves on; use
**Sub 6-2** to pick the incoming players when needed.

**Sub 6-2** is also always available in the rotation controls. Click it at any
time to swap to the other setter/right-side pair, or to choose the incoming
players if their lineup slots are unfilled. Players chosen this way are stored
as temporary substitutions, so the saved lineup is not changed. The pair choice
resets when you switch lineups or offense, load the example team, import a
backup, or reset data.

## Ad-hoc substitutions

Tap any on-court player circle or square, or a player chip below the board, to
open the bench picker. Choose a bench player and the board shows the temporary
change in every rotation and phase without modifying the saved lineup.

A banner above the board lists the temporary changes. Use the × on a change to
undo it, **Save as lineup…** to keep the changes, or **Discard** to return to the
saved lineup. Saving lets you overwrite one of the current offense's lineups or
create a new named lineup.

Loading another lineup, switching offense, importing a backup, loading the
example team, or resetting all data discards any temporary substitutions.

## Data and backups

Everything is stored locally in the browser. Use **Export JSON** in the
"Your data" card to download a backup before clearing browser data or moving
to another device. Every saved lineup for both offenses is included. **Import
JSON** accepts that backup file and replaces the roster, lineups, and settings
after a confirmation prompt. Saved lineups are stored as arrays of named
lineups; older backups that used a single slot map per offense are not imported.

The exported file looks like:

```json
{
  "app": "vball-rotation-board",
  "version": 1,
  "exportedAt": "2026-01-01T00:00:00.000Z",
  "state": {}
}
```

Importing also accepts a raw saved-state object.

## Tests

The logic tests run with macOS's built-in JavaScriptCore — no Node.js needed:

```sh
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc tests/logic.test.js
```

## Project structure

```text
.
├── index.html              App shell, PWA meta tags, layout
├── styles.css              Responsive layout, board styling, safe areas
├── logic.js                Rotation/phase logic and state validation
├── app.js                  UI rendering, events, persistence, PWA setup
├── manifest.webmanifest    PWA metadata and icons
├── sw.js                   Service worker (offline app shell)
├── favicon.svg             Browser favicon
├── icons/                  App icons (192, 512, maskable, Apple touch)
└── tests/
    └── logic.test.js       Rotation and state regression tests
```

## Handy URL parameters

These are useful for demos, screenshots, and quick checks. All are optional:

| Parameter | Values | Example |
| --- | --- | --- |
| `demo` | `1` | `?demo=1` loads the sample team |
| `offense` | `5-1`, `6-2` | `?offense=6-2` |
| `rotation` | `1`–`6` | `?rotation=3` |
| `phase` | `home`, `receive`, `service` | `?phase=service` |
| `option` | `1`, `2` | `?option=2` |
| `view` | `board`, `grid` | `?view=grid` |
| `overlap` | `0` | `?overlap=0` hides overlap lines |

Example: <http://localhost:8123/?demo=1&offense=6-2&rotation=6&phase=service>

## Notes

- No backend, accounts, or analytics. Nothing leaves the device.
- Roster and lineups are not synced between devices; use JSON export/import.
- Print uses the browser's print dialog and is tuned for paper output.
