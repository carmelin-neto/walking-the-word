# Walking the Word

A Scripture-habits web app: read a passage each day, and a picture "garden" grows as you go (sky, air, plants, creatures, land, waters).

**Live app:** https://carmelin-neto.github.io/walking-the-word/

## What it does
- Daily passage with read-aloud, using the device's built-in text-to-speech
- Progress shown as a growing illustrated garden
- Installable on a phone home screen (PWA) and works offline after the first visit (service worker cache)

## How it's built
Plain HTML, CSS and JavaScript with no framework and no build step. Content comes from `data.json`, `passage.json` and the `pictures/` folder.

## Scripture
Psalm 1 comes from [API.Bible](https://api.bible) in three translations: NLT (the default), KJV and AMP. Readers choose one on the About page. `tools/build_passage.py` fetches the text, each publisher's copyright line and the Fair Use (FUMS) token, attaches that translation's study questions from `tools/questions.json`, and writes them into `passage.json`; it stops if a study answer no longer matches the text. The API key is never in the app: the browser only reads `passage.json`, and the app reports Scripture views with API.Bible's FUMS tracker.

API.Bible requires stored text to be refreshed at least every 30 days. The `Refresh passage from API.Bible` workflow runs on the 1st and 15th of each month and needs the repository secret `API_BIBLE_KEY`. To run it by hand: `API_BIBLE_KEY=<key> python3 tools/build_passage.py`.

The app is on API.Bible's free Starter plan, which is strictly non-commercial (no ads, fees, freemium or upsells) and requires the visible "Powered by API.Bible" link.

| File | Purpose |
|---|---|
| `index.html` | App shell |
| `app.js` | App logic and read-aloud |
| `app.css` | Styles |
| `sw.js` | Offline cache |
| `manifest.webmanifest` | Install settings |
| `tools/build_passage.py` | Fetches Psalm 1 from API.Bible into `passage.json` |
| `tools/questions.json` | Study questions for each translation |

## Status
Prototype, in family playtesting.

## Note on read-aloud
Read-aloud relies on the voices installed on the device. If a device has no text-to-speech voices installed, the app stays silent.
