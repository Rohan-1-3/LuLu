# LuLu architecture

Plain HTML, CSS and JavaScript modules. Wrangler is needed for Cloudflare development and deployment. The frontend requires no build step.

| File | Role |
|---|---|
| `public/app.js`, `index.html`, `styles.css` | Journal and forms, capture flow, wishlist, map view, settings and stats |
| `public/db.js`, `journal.js` | IndexedDB stores, atomic backup imports, labels, merge and spending calculations |
| `public/ocr.js`, `receipt.js` | Tesseract worker orchestration, receipt parsing |
| `public/voice.js`, `speech.js` | Microphone recording, audio decoding and resampling, spoken field parsing |
| `public/ai.js`, `ai.worker.js` | Shared worker for Whisper Tiny English and CLIP, on-device WASM inference |
| `public/places.js` | Geolocation, nearby request, and Leaflet view of user-owned pins |
| `public/sw.js`, `manifest.webmanifest` | PWA installation and caching |
| `cloudflare/worker.js`, `wrangler.jsonc` | Static assets plus restricted optional Places API |
| `tests/core.test.js` | Receipt and speech parsing, pin and bill calculations, merge, and Worker routes |

The form makes new entries or updates existing entries in IndexedDB. Schema version two adds a separate wishlist store and keeps the old entries store. Backup version two combines both stores and accepts legacy meal arrays when importing. Imports validate input and commit in one database transaction. Conflicts use the latest entry data and merge per-person ratings using their edit times when available.

Camera and file inputs share one image pipeline. It resizes photos before storing them as JPEG data URLs. Tesseract uses one serialized OCR worker, with local files for English and WebAssembly. Results fill empty place and price inputs. On new meals OCR fills the default date unless you have edited it.

Voice capture stops after 45 seconds or when you tap Stop. Closing the form releases an active microphone or cancels the on-device inference. The main thread decodes and converts audio to 16 kHz mono because browser audio APIs run on the page. The Float32 buffer is transferred to the Web Worker where the speech model executes. Speech and photo classification each have their own worker, so a dish suggestion doesn't unload the speech model. The speech model starts loading when you tap Say it, and when the form opens once voice has worked on that device. Cancelling a job drops its result but keeps the worker and its loaded model. Each worker runs one job at a time and reports progress in the form.

The service worker precaches the app and OCR assets. It uses network-first for the app shell and cache-first for pinned OCR and inference runtime assets. Transformers.js manages its own model cache. The Cloudflare Worker streams the pinned model and runtime files from fixed public sources so the browser can download them from LuLu’s origin. The service worker caches runtime files. Transformers.js caches model weights separately. The service worker leaves other API calls and OpenStreetMap tiles to the network. Keeping the same web origin preserves IndexedDB across updates.

Google Places uses a Cloudflare Worker secret and an access code from Settings. The Worker checks the request origin, validates the bounded request body, rate-limits by IP, sends approximate coordinates, and retrieves IDs, display names and required attributions. Nearby results are transient. Regular views read stored meal fields and the user’s own pins without contacting Google Places.
