# LuLu architecture

Plain HTML, CSS and JavaScript modules, with no build step.

| File | Role |
|---|---|
| `public/index.html`, `styles.css`, `app.js` | The screens: home, listening, form and backup |
| `public/speech.js` | Turns a transcript into fields. Model 2 can replace it by returning the same shape |
| `public/places.js`, `places.json` | Matches spoken places and makes map links |
| `public/journal.js` | Old ratings, required fields and reading backups |
| `public/voice.js`, `silence.js` | Recording, loudness and stopping when you do |
| `public/ai.js`, `ai.worker.js` | Runs Whisper Base English in a worker |
| `public/draw.js` | The stitched voice pattern and the pour |
| `public/db.js` | IndexedDB |
| `public/sw.js` | Offline support |
| `cloudflare/worker.js`, `models.js` | Serves the site and passes on pinned model files |
| `tools/places.mjs` | Rebuilds the place list from OpenStreetMap |

**A meal** is stored in the `entries` store of the `lulu` database, version 2, as `{ id, dish, place, price, date, rating, notes, photo, receipt, heard, osm, lat, lng, placeId, createdAt, updatedAt }`. `heard` is the raw transcript, kept as a future training example. Older meals also hold details LuLu no longer shows, such as `ratings`, `type` and `paidBy`. Editing a meal keeps them. The `wishlist` store is no longer shown but is included in backups.

**Listening.** The recorder and a loudness meter share the microphone. The meter draws the stitching and decides when speech has ended, using the room's own noise as its baseline. If no speech was heard, nothing is transcribed, because Whisper can invent words from silence. Leaving the screen by any route ends the recording and releases the microphone.

**Speech model.** Audio is decoded and resampled to 16 kHz mono on the page, then handed to the worker. The model loads behind a loading screen when LuLu opens. If that load fails, the screen offers Continue so you can type meals, and the model loads again while you talk. It runs on the CPU through WebAssembly. WebGPU was tested on 2026-12-29 on a desktop NVIDIA GPU: with these 8-bit weights it took about a minute and returned gibberish, against 1.4 seconds and correct text on the CPU.

**Places.** A spoken name is compared with logged places, then the bundled list, allowing about one wrong letter in five. If several branches share a name, LuLu links to a Google Maps search instead of guessing.

**Offline.** The service worker refreshes the app's own files from the network and falls back to its copies. Runtime files are kept once downloaded, and Transformers.js keeps the model weights.
