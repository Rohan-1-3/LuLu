# Speech model test, no training

**Question:** is Whisper Base (77 MB), which the app now uses, worth its size over Whisper Tiny (41 MB) on your voice and phone?

Background is in `reports/LuLu model choice and tuning.md`. Its first three steps are already in the app: number parsing, WebAssembly and the iPhone header.

`tools/compare-models.mjs` runs both models with the app's own settings, parser and place list, then scores the four fields. Its scoring was checked with made-up transcripts. The part that runs the models has not been run yet.

## 1. Set up the computer, once

```powershell
winget install Gyan.FFmpeg
```

```powershell
npm install --no-save @huggingface/transformers@3.8.1
```

Open a new terminal afterwards, so it finds FFmpeg.

## 2. Record 20 clips on your phone

- Use the phone's voice recorder, one clip per row. Speak as you would to LuLu; don't read the row out.
- Say the dish and place names as written, and the price the way it is shown.
- Record 1 to 10 somewhere quiet and 11 to 20 somewhere noisy.
- Name the files `01.m4a` to `20.m4a`. Keep them in `D:\CodingAndWork\LuLu-clips`, outside the project, so your voice never reaches GitHub.

| # | What I ate | Where | Say the price as | Rating | Also say |
|---|---|---|---|---|---|
| 01 | chicken momo | Himalayan Java | four fifty | 8 | a bit too spicy |
| 02 | buff momo | Bota Momo | two twenty | 7 | |
| 03 | thukpa | Yangling Tibetan Restaurant | three hundred fifty rupees | 9 | |
| 04 | chicken sekuwa | Bajeko Sekuwa | twelve hundred | 8 | |
| 05 | margherita pizza | Roadhouse Cafe | nine fifty | 6 | start with the place |
| 06 | dal bhat | Newa Lahana | six hundred | don't say | |
| 07 | falafel | OR2K | seven eighty | 8 | |
| 08 | chatamari | Honacha | one eighty | 10 | |
| 09 | jhol momo | don't say | three hundred | 7 | |
| 10 | chowmein | Trisara | eight fifty | 5 | |
| 11 | laphing | don't say | one twenty | 9 | |
| 12 | cappuccino | Himalayan Java | don't say | 8 | |
| 13 | burger | Roadhouse Cafe | four hundred, no, four fifty | 7 | |
| 14 | samay baji | Newa Lahana | five fifty | 9 | it was yesterday |
| 15 | croissant | Pumpernickel Bakery | four eighty | don't say | |
| 16 | pizza | Fire and Ice Pizzeria | eleven hundred | 8 | |
| 17 | sukuti | Bajeko Sekuwa | seven hundred | 4 | you waited two hours |
| 18 | momo | Bota Momo | nine hundred | 7 | there were three of you |
| 19 | don't say | Trisara | don't say | 9 | |
| 20 | thali | Himalayan Java | six fifty | 8 | start with the rating |

## 3. Run it

```powershell
node tools/compare-models.mjs D:\CodingAndWork\LuLu-clips
```

The first run downloads both models, about 120 MB. Your clips stay on the computer. For each clip it prints what each model heard and which fields came out wrong or missed, then one table.

Perfect transcripts score 20 of 20. Anything lower is mishearing, or wording the parser doesn't know. The printed transcript shows which.

## 4. Decide

| Result | Do |
|---|---|
| Base gets more clips fully right, with no more wrong fields than Tiny | Keep Base, and go to step 5 |
| Level, or Tiny is ahead | Go back to Tiny. It is half the download. |
| Both often miss the same dish | Add it to the dish list in `public/speech.js`. Still no training. |
| Both miss most fields | Score Peel Listen 1 on the same clips before thinking about training |

Twenty clips only show a big difference. That is enough to pick what to try next, not to prove a winner.

To score Peel or any other model, save its transcripts in the clips folder as `peel.json`, in the form `{ "01": "what it heard" }`, and run step 3 again.

## 5. Time it on the phone

Log one meal to load the model, then say rows 1 to 5 and time each from the end of speech to the filled form. LuLu waits 2.5 seconds for silence unless you tap Done.

**Keep Base if** each takes about 5 seconds or less after you tap Done, the page never reloads itself, and it still works in flight mode. The 5 seconds is a suggestion; use your own patience.

To go back to Tiny, undo the model name, revision and sizes in `cloudflare/models.js`, `public/ai.worker.js` and `tests/worker.test.js`, and raise the version numbers in `public/ai.js` and `public/sw.js`.

## Left out on purpose

- **The form model.** It can't be tested without training. The parser stands in for it, and these clips will show whether it is needed at all.
- **Moonshine.** Its own paper puts it level with Whisper Base, and the app's library version may not run it properly.
- **The 100-clip locked test.** It is only worth recording if this test leads to training or a close call.
