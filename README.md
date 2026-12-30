# LuLu

Say what you ate and LuLu writes it down. It is an installable web app for phones.

Tap **Log Meal** and talk, for example: “I had chicken momo at Himalayan Java for four fifty, eight out of ten. A bit too spicy.” Check the form, then save.

Each meal has what you ate, where, price, date, a rating out of 10 and notes, plus an optional photo and receipt picture. Speech is turned into text on your phone. Recordings are not kept, and nothing you log leaves the phone unless you save a backup.

## Run locally

Install Node.js 22 or later, then run:

```sh
npm ci
npm test
npm run dev
```

Open the localhost URL shown by Wrangler. The microphone needs HTTPS or localhost.

## Good to know

- **First open:** LuLu downloads its speech model behind a loading screen, about 77 MB plus the engine that runs it. After that it works offline.
- **English only** for now. Recording stops after a short silence, when you tap **Done**, or after 45 seconds.
- **Where** is matched to places you logged before and to a bundled list of Kathmandu Valley places. The list © OpenStreetMap contributors, under the [ODbL](https://www.openstreetmap.org/copyright). Refresh it with `node tools/places.mjs`.
- **Backup** saves one file with every meal and picture. Restoring never deletes a meal, and the newer copy wins. Older LuLu backups work too.
- **Meals from the older LuLu** stay. Their 5-star ratings are shown out of 10.
- Browser storage belongs to the site’s address, so keep using the same one.

## Deploy to Cloudflare

There is no build step. Wrangler ships `public/` and the Worker in `cloudflare/`, which passes on the speech model files.

```sh
npm run deploy:check
npx wrangler login
npm run deploy
```

If you once set `GOOGLE_PLACES_KEY` and `PLACES_ACCESS_CODE`, they are no longer used and can be deleted.

## Project notes

- [Decisions and model research brief](docs/DECISIONS.md)
- [Design](docs/superpowers/specs/2026-12-29-simple-voice-log-design.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Plan and status](docs/PLAN.md)
- [The Newar details](docs/design/newar-notes.md)
