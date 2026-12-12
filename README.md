# LuLu

LuLu is an installable food journal for two people. Log dining out, takeaway and delivery, keep photos and receipts, give separate ratings, plan where to eat, and track your budget and shared bills. The journal, photos, position pins and preferences live in this browser. Export and import to share between phones.

## Run locally

Install Node.js 22 or later, then run these commands from the project folder.

```sh
npm ci
npm test
npm run dev
```

Open the localhost URL shown by Wrangler. To run the journal without the Cloudflare API, use `python3 -m http.server 8080 --directory public` and open `http://localhost:8080`. Camera, microphone and location require HTTPS or localhost.

## Capture a meal

- Tap **Take photo** or **Choose file** under **Receipt**. English OCR reads the place, total and date. You can rerun it with **Scan receipt**. Review the suggested values before saving.
- Tap **Say it**, speak in English, and tap **Stop recording**. For example, say “I ate momo at Corner Café. It cost 450 rupees. Four stars. I would eat it again.” Transcription fills empty fields and adds the words to Notes.
- Add a dish photo and tap **Suggest dish** to compare the photo against the dishes in **Settings**. The result is a shortlist you can tap to use.
- Tap **I’m here** to record a pin. **Map** shows your own saved pins and a list of their places. You can also open external maps by name whenever you log a place.

The service worker caches the app and the bundled OCR engine after the first online visit. Voice and dish suggestions download separate models and cache them on first use. These downloads can be large. Use Wi-Fi and wait for each model to finish once before relying on it offline. OpenStreetMap tiles need internet. Inferences run locally in Web Workers.

## Keep a journal for two

Give each person their own name in Settings and enter the other person’s name for the bill split. Add a monthly budget in Settings. Stats calculates a 50/50 split for bills paid by either of you in the selected range. Other payers are shown as excluded.

**Export backup** includes meals, photos, ratings and the wishlist. The importer also reads older LuLu backups. It merges by record ID, with the newer record winning and separate ratings merged. Names, preferences and the nearby search access code are set independently on each device. Deleting a record is local to the phone where you delete it.

## Cloudflare

There is no frontend build. Wrangler ships the `public/` files and the Worker in `cloudflare/worker.js`. The app can use a `workers.dev` hostname.

```sh
npm run deploy:check
npx wrangler login
npm run deploy
```

For a Git-based Worker build, point Cloudflare at the project folder and use `npm run deploy` as the deploy command. Use the same site URL each time you use LuLu. Browser storage belongs to the URL’s origin.

### Optional Google Maps nearby search

Typing a place name, device location, saved pins and external Maps links work without credentials. To turn on nearby suggestions, enable Places API (New) in Google Cloud, restrict the key to that API, and set a low quota in Google Cloud. The Worker is also rate-limited per IP. Set these two Worker secrets with Wrangler:

```sh
npx wrangler secret put GOOGLE_PLACES_KEY
npx wrangler secret put PLACES_ACCESS_CODE
```

Use a unique, strong value for the access code and enter it in the LuLu settings on each phone. For local API testing, put both secrets in a gitignored `.dev.vars` file at the project root. The optional Google service may require billing. Normal meal logging uses only local storage and the static site.

Nearby search sends approximate coordinates to Google and displays names temporarily. Choosing a result links its place ID. Enter the place name yourself. Personal pins come from your phone’s separate **I’m here** action.

## Project notes

- [Plan and status](docs/PLAN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Cloudflare Workers static assets](https://developers.cloudflare.com/workers/static-assets/)
- [Google Places API terms and attribution](https://developers.google.com/maps/documentation/places/web-service/policies)
