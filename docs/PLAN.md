# LuLu plan and status

A food journal for two, for meals eaten out. Snap the dish, scan the receipt or say it out loud, review the fields, and save.

| Phase | Implementation |
|---|---|
| 1 | Journal, search, rating and date filters, grouping, meal editing, Apple and Google Maps links |
| 2 | Installable PWA, camera and file inputs for dish and receipt photos, IndexedDB, offline app shell, and JSON backup and import |
| 2b | Postponed in this plan. Sharing is done through backup export and import while the journal remains local |
| 3 | Bundled English Tesseract OCR in a Web Worker, with receipt place, total and date suggestions |
| 4 | Microphone capture and English Whisper transcription in a Web Worker, with suggestions and a transcript in Notes |
| 5 | CLIP suggestions from a dish photo using your editable list of dishes |
| 6 | Device location, a map of your own pins, and optional nearby Google Maps suggestions via Cloudflare |
| 7 | Wishlist, monthly budget, equal bill splitting, date-night tag and filter, place picker, and delivery |

## Data and services

- Journal and wishlist live in IndexedDB. The app has no accounts. Phone sharing uses JSON files. Preferences and the nearby access code are stored separately per phone.
- Cloudflare hosts the PWA and can proxy optional Google Places searches. There is no production journal API or database.
- Saved pins are based on phone geolocation. Nearby suggestions retain the place ID only, plus the place name you personally enter. The map of personal pins uses Leaflet and OpenStreetMap tiles.
- Price and budget use Rs. Receipt date parsing prefers day first, and the OCR and voice models are English-only.
- Bill splitting uses a 50/50 policy and assigns any odd cent to the payer. Only bills attributed to the two names in Settings count toward the settlement.

## Verification

- Six automated tests passed for parsing, ratings merge, split calculation and Cloudflare API request handling.
- Local Cloudflare runtime and deployment dry run passed. Browser tests exercised the old IndexedDB upgrade, offline receipt scan, journal reload, location, pinned markers, wishlist, picker, delivery, budget, bill split, and backup roundtrip. A browser fixture supplied nearby results. Live Google Places requires account credentials.
- Chromium downloaded and ran the pinned Whisper and CLIP models in Web Workers. The simulated microphone fixture filled the price and saved the transcript. Whisper misheard some words. Physical camera and microphone capture and home-screen installation on phones remain unverified.
