# Product

<!-- impeccable:product-schema 1 -->

Decisions, assumptions and the model research brief are in `docs/DECISIONS.md`.

## Platform

web

## Users

A couple who eat out together, treated as one user on one phone. They log a meal either at the table, often in dim light and noise, or later at home. They speak English that may be accented.

## Product Purpose

LuLu records meals with as little effort as possible: open it, tap Log Meal, talk, check the filled form, save. It succeeds when logging takes less effort than typing.

## Positioning

You say one sentence and it becomes a complete meal entry, on the phone itself. No account, and no audio or transcript is sent anywhere.

## Capabilities and Constraints

- Fields: what I ate, where, price, date, rating out of 10, notes, photo, receipt. Nothing else.
- Date defaults to today and can be changed. Rating is a wheel on mobile. Photo and receipt are stored images only.
- Log Meal is the highlighted main action and starts listening.
- Backup stays. There is no settings window.
- English only for now.
- Installable web app in plain HTML, CSS and JavaScript with no build step. It works offline after the models are downloaded.
- Designed for phones first. Larger screens come later.
- Prices are in Nepali rupees (Rs).
- Assumed, not confirmed: the list of past meals stays, all fields except photo and receipt are required, and places are matched to a bundled OpenStreetMap list.

## Brand Commitments

- Name: LuLu.
- The previous look (orange on cream) and the noodle bowl icon are both being replaced.

## Evidence on Hand

No real meal entries, photos or recordings are available. Sample meals in designs must be labelled as samples.

## Product Principles

1. Speaking comes first. Typing is always possible.
2. The user checks everything before it is saved.
3. A blank field is better than a wrong one.
4. If a feature does not help log a meal, leave it out.
