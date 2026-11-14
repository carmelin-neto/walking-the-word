# Walking the Word

A Scripture-habits web app: read a passage each day, and a picture "garden" grows as you go (sky, air, plants, creatures, land, waters).

**Live app:** https://carmelin-neto.github.io/walking-the-word/

## What it does
- Daily passage with read-aloud, using the device's built-in text-to-speech
- Progress shown as a growing illustrated garden
- Installable on a phone home screen (PWA) and works offline after the first visit (service worker cache)

## How it's built
Plain HTML, CSS and JavaScript with no framework and no build step. Content comes from `data.json`, `passage.json` and the `pictures/` folder.

| File | Purpose |
|---|---|
| `index.html` | App shell |
| `app.js` | App logic and read-aloud |
| `app.css` | Styles |
| `sw.js` | Offline cache |
| `manifest.webmanifest` | Install settings |

## Status
Prototype, in family playtesting.

## Note on read-aloud
Read-aloud relies on the voices installed on the device. If a device has no text-to-speech voices installed, the app stays silent.
