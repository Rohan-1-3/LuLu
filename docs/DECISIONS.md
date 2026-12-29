# LuLu: decisions and model research brief

Written 2026-12-29. This file is self-contained, so a new chat can start the model research from it.

## What LuLu is becoming

A voice-first meal log. Open the app, tap **Log Meal**, talk, check the filled form, save. Nothing else.

There are two projects, in this order:

1. **The simple app**, using the current speech model and a rule-based parser.
2. **The model research**, which can run alongside it. Better models are swapped in when they are ready.

## Decided

- **One user per phone.** A couple who eat together count as one person. No names, accounts, partner or bill split.
- **The whole Settings window goes.**
- **Fields logged:** what I ate, where, price, date, rating out of 10, notes, photo, receipt. Nothing else.
- **Flow:** Log Meal is the highlighted main button. Tapping it starts listening. The form is filled from speech. The user checks, edits and saves. The flow ends.
- **English only** for now, possibly with an accent.
- **Two models at most.** Model 1 turns speech into text. Model 2 maps the text to fields.
- **Receipt scanning (OCR) and dish recognition from photos are removed.** Photo and receipt are only stored.
- **Date** defaults to today and can be changed.
- **Rating** is a wheel on mobile.
- **Backup stays.**
- **App first**, models second.
- **Phones first.** The design is made for phones. Larger screens come later.
- **New look:** Dhaka weave with its woven LL logo, plus quiet Newar details that a Newar person would notice and others would not. The Log Meal button wears the thin orange line of a Patan Haku Patasi. See `docs/design/newar-notes.md` and `docs/design/lulu-prototype.html`.
- **Used in both places:** at the table, often dim and noisy, and later at home.

## Working assumptions

Proposed in the design discussion and not objected to. Change them freely.

- The `*` in the field list means required. Photo and receipt are optional.
- The past meals list stays. Wishlist, Map and Stats go.
- What I ate is one text field, even for several dishes. Price is one total for the meal.
- Rating is a whole number from 1 to 10 and stays blank if it was not spoken. Old 5-star ratings are doubled.
- Notes receive whatever the other fields did not use, or the full transcript if nothing is left.
- Recording stops after a short silence or when the user taps Done. Typing always works instead.
- **Where** is matched against places already logged and a bundled list of OpenStreetMap places in the Kathmandu Valley. A match links to its exact spot. Anything else gets a Google Maps search link made from the name.
- Each saved meal keeps its raw transcript next to the final field values. This stays on the phone and in backups. Audio is not kept.

## Model 1: speech to text

**Goal:** the best transcript of short, accented English meal descriptions that still runs acceptably in a phone browser.

**Today:** `Xenova/whisper-base.en`, 8-bit, since 2026-12-29. On 20 computer-spoken clips in a desktop browser it heard more place names right than Whisper Tiny, and took about 1.4 seconds a clip against 0.8. It has not been tested on a real phone or on the user's voice.

Published 8-bit download sizes, encoder plus merged decoder, checked on Hugging Face on 2026-12-29:

| Model | Size |
|---|---|
| Moonshine Tiny | 28 MB |
| Whisper Tiny (English) | 41 MB |
| Moonshine Base | 63 MB |
| Whisper Base (English) | 77 MB |
| Whisper Small (English) | 249 MB |

**Research questions**

1. How do these compare on the user's own voice, mainly on dish names, place names and numbers?
2. How long does each take to load and to transcribe 10 to 20 seconds of speech on the user's phone?
3. Can the model be steered towards local words such as momo, thukpa and sekuwa, or is it better to correct them afterwards?
4. What is the largest acceptable first download? Not decided.

**Next:** compare Whisper Base with Whisper Tiny on the user's voice. See `docs/MODEL-TEST.md`.

## Model 2: transcript to fields

**This is token classification**, also called named entity recognition or slot filling. The model gives each word a label. It does not classify the whole text and does not write new text, so it cannot invent a dish or price.

Example:

| Words | Label |
|---|---|
| I had | none |
| chicken momo | `ATE` |
| at | none |
| Himalayan Java | `WHERE` |
| for | none |
| four fifty | `PRICE` |
| eight | `RATING` |
| out of ten | none |
| a bit too spicy | `NOTES` |

**Open choice:** a `NOTES` label, or treat everything left over as notes. Leftovers are simpler and need less labelled data.

**Ordinary code, not the model, handles** turning "four fifty" into 450, turning "yesterday" into a date (this may need a `DATE` label), and matching place names to the list.

**Size target:** 30 to 50 MB. Smaller is fine.

Published 8-bit sizes of possible base models, checked on 2026-12-29:

| Base model | Size | Fits |
|---|---|---|
| ELECTRA Small | 14 MB | Yes |
| MiniLM-L6 (`all-MiniLM-L6-v2`) | 23 MB | Yes |
| MobileBERT | 27 MB | Yes |
| DistilBERT | 68 MB | Over target |
| FLAN-T5 Small (writes text) | 95 MB | Over target |
| GLiNER Small v2.1 (no fine-tuning needed) | 183 MB | Over target |

These are the sizes of the base models. A fine-tuned labelling version should be close, but has not been measured.

**Starting point:** fine-tune MiniLM-L6 and ELECTRA Small, then compare them.

**Score to beat:** the rule-based parser in `public/speech.js` (`parseSpoken`). Ship Model 2 only if it clearly does better on real transcripts. Checked on 2026-12-29, it reads "four fifty" as 54, ignores "eight out of ten", and puts "yesterday" in the place name. The app project fixes these, so compare against the fixed version. Its test cases are in `tests/speech.test.js`.

**Training data**

- Generated sentences covering many phrasings, dishes, places, prices and orders of information.
- Include speech recognition mistakes, missing punctuation, filler words and self-corrections such as "four hundred, no, four fifty".
- Include sentences with missing fields, so the model learns to leave them out.
- Real examples from the user come later. The app will also collect transcript and final value pairs as meals are saved.
- Keep real examples for testing. Do not train on the test set.

**Measure** the share of meals where each field is exactly right, per field, on real transcripts. Also count wrong values separately from blanks, because a wrong value is worse than an empty one.

## What a model must fit into

- Runs in the browser in a Web Worker through Transformers.js 3.8.1, as ONNX files. See `public/ai.worker.js`.
- Runs on WebAssembly with up to 4 threads. WebGPU was removed on 2026-12-29: with 8-bit Whisper Tiny on a desktop NVIDIA GPU it took about a minute and returned gibberish, against 1.4 seconds and correct text on WebAssembly.
- 8-bit (`q8`) weights are what the app loads today.
- Speech input is 16 kHz mono audio as a `Float32Array`, up to 45 seconds. See `public/voice.js`.
- Files are streamed from Hugging Face through the Cloudflare Worker, which only allows listed files at pinned revisions. A new model must be added in `cloudflare/models.js`. That code currently accepts only models owned by `Xenova`, so any other owner needs a small change.
- Works offline after the first download. No audio or transcript leaves the phone.
- Check the licence of every model and dataset before shipping.

**Model 2's contract with the app:** it takes the transcript as a string and returns `{ dish, place, price, rating, day, notes }`, leaving out anything not found. `day` is -1 for yesterday. The parser returns exactly this shape. Keeping it means the model can replace the parser without changing the form.

## Place data

OpenStreetMap, checked on 2026-12-29 for the box 27.60 to 27.80 north and 85.20 to 85.55 east: 2,914 restaurants, 992 cafés, 569 fast-food places and 59 bars with names, about 4,500 in total. Coverage outside the valley was not checked.

The live Nominatim search found "Himalayan Java Thamel" and "Bota Momo Kathmandu", but not "Himalayan Jawa Thamel", "Fire and Ice Pizzeria Kathmandu" or "Roadhouse Cafe Thamel". The full downloaded list does contain Roadhouse Cafe and Fire & Ice Restaurant, so those misses came from the search, not the data. Of 4,534 places, 711 share a name with another. The search service's rules forbid autocomplete and allow at most one request per second, so a bundled list suits LuLu better. The data needs an OpenStreetMap credit under its ODbL licence.

These names are also useful for generating Model 2 training sentences.

## What the research should bring back

1. A recommended Model 1, with accuracy on the user's voice, load time, transcription time and size.
2. A fine-tuned Model 2 as 8-bit ONNX that loads in Transformers.js, with its test scores beside the rule-based parser's.
3. The training and test data, and the script that produced the model.
