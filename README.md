# LuLu

A food journal for two, for meals eaten out. Log what you ate, rate it separately, keep the receipt and price, and open the place in Google or Apple Maps.

Installable web app (PWA). No build step, no dependencies. Data stays in your browser (IndexedDB).

## Run locally

    python3 -m http.server 8080

Open http://localhost:8080. Camera capture needs HTTPS or localhost.

## Deploy (GitHub Pages)

In repository Settings → Pages, select **GitHub Actions** as the build and deployment source. The deployment workflow runs on every push to `master` and can also be started manually from the Actions tab. Open the Pages URL on each phone and use "Add to Home Screen".

## What works now

- Log, edit and delete meals; separate star ratings per person; "eat again" tags
- Dish photo and receipt photo: take a photo or choose a file
- Search, filters (rating 4+, this month, dining out, takeaway, eat again), group by day, place, meal or rating
- Stats: spend by type and payer, average rating, top rated, never again
- Receipt scan: take or choose a receipt photo and the place, total and date are filled in on the phone (Tesseract.js, English). Always check them.
- Open in Maps and Directions links (Apple Maps on iPhone and iPad, Google Maps elsewhere), no API key
- Works offline after the first load
- Export and import JSON to move meals between phones. Ratings from both people merge.

## Next

- Live sync between the two phones (replace `db.js` with a backend adapter)
- Voice notes (Whisper), dish suggestions (CLIP), place suggestions with saved place IDs, map of your own pins

## Notes

`vendor/tesseract` (about 15 MB) holds Tesseract.js, its WebAssembly core and English language data, so scanning works offline and nothing is sent anywhere. See the licence files in that folder.
Receipt dates are read day first (12/03/2026 is 12 March) unless the numbers rule it out.
