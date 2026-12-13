# Jim

A simple gym tracker you install on your phone. You build routines from one shared list of exercises, log sets as you go, rest with a timer, and it suggests next time's weight from your history.

Plain HTML, CSS and JavaScript with no build step. It works offline, and your data stays on the phone. It runs as a website you can install, or as an Android app built from the same code.

## Run it locally

```sh
npm start            # http://localhost:4173
```

## Tests

```sh
npm install
npx playwright install chromium
npm test
```

The tests run on a Pixel 7 profile and at 360 px wide. They cover building a routine, training it, history shared between routines, backup and restore, opening offline, the on-screen keyboard, the back gesture, and real-phone hazards: double taps, typing being interrupted, late buzzes and short screens.

## Put it online with GitHub Pages

1. Create a repo and push this folder to `main`. A free account needs the repo to be public for Pages. Only the code is public, because your workouts never leave your phone.
2. In the repo, go to **Settings → Pages → Build and deployment**. Choose **Deploy from a branch**, then **main** and **/ (root)**, and save.
3. After a minute it's live at `https://<username>.github.io/<repo>/`.

## Install on Android

**The app (recommended):** on the phone, open the repo's **Releases** page on GitHub, download the newest `jim-x.y.z.apk` and open it. Chrome asks once to allow installing apps; say yes. A newer APK installs over the old one and keeps your data.

**Or the website:** open the GitHub Pages URL in Chrome, then go to **⋮ → Install app**. It runs full screen, even without signal.

## The Android app

The app is the same code in a [Capacitor](https://capacitorjs.com) shell (`android/`, `capacitor.config.json`). On top of the website it:

- saves a backup to **Documents/Jim** after every workout, and once a day when you open it, keeping the last 14. **Backup → Back up now** saves one straight away, and **Share backup** sends one anywhere.
- sends a notification when your rest is up and the phone is locked or you're in another app. Allow notifications when asked. For alerts to the second, allow Jim under **Settings → Apps → Special access → Alarms & reminders**; **Settings** in Jim says whether they're on.
- keeps the screen on during a workout, and buzzes properly.

**Moving your data in from the website:** on the website, **Backup → Download backup**; in the app, **Backup → Restore from a file** and pick that file. The app and the website keep separate data.

**A new version:** on GitHub, **Releases → Draft a new release**, type a new tag like `v0.0.2`, and publish. GitHub Actions builds a signed APK at that version (from the tag) and attaches it to the release; it takes about 5 minutes. To rebuild a release's APK, run the **Android app** workflow by hand with its tag. Also set `version` in `package.json` and `APP_VERSION` in `app.js` to match (a test checks they agree): the website shows it in Settings. Pushes to `main` that touch the app build an APK too, as a check, under the run's artifacts.

**Signing:** every APK is signed with `android/jim-release.p12` so it can install over the last one. That file is encrypted (AES-256); its password is the `JIM_KEYSTORE_PASSWORD` secret under **Settings → Secrets and variables → Actions**. Keep a copy of the password somewhere safe: without it, a new APK can't update the installed app, and you'd have to uninstall it and restore from a backup.

**Building it yourself:** `npm ci && node scripts/build-web.mjs && npx cap sync android`, then open `android/` in Android Studio.

## Plans

A plan is a folder of routines, such as Push Pull Legs. On Today, **New plan** makes one, and in the plan **Add** puts in a new routine, pasted JSON, or one of your other routines. The plan you're using runs Today: **Next up** goes through its routines in order, and other plans and loose routines are listed underneath. Open any plan and tap **Use this plan** to switch. Deleting a plan keeps its routines.

## Paste a routine or a whole plan as JSON

Make a new routine and tap **Paste JSON**, or open a plan and tap **Add → Paste JSON**. **Copy example** puts a sample on the clipboard: give it to an AI chat with your plan, then paste back the answer. **Paste** reads it from the clipboard, and you see what it found before you tap **Done**.

To change a routine you already have, its **•••** menu has **Copy as JSON** (give that to the chat with what you want changed) and **Replace from JSON**, which swaps all its items for the pasted ones. It stays the same routine, so its history and its place in the plan are kept, and **Undo** puts it back. A plan's **•••** menu has **Copy as JSON** for all its routines at once.

One routine:

```json
{
  "name": "Day 1: Heavy bench",
  "items": [
    { "checklist": "Warm-up", "items": [
      { "text": "Bike", "timer": "5 min" },
      { "text": "Wall handstand hold", "timer": "30s", "rounds": 3 },
      "Band pull-aparts | 2 × 15"
    ] },
    { "exercise": "Bench press", "equipment": "barbell", "sets": 1, "reps": "4-6", "rest": "4:00", "warmups": 4 },
    { "exercise": "Bench press", "sets": 3, "reps": "8-10", "rest": "2:30" },
    { "exercise": "Incline dumbbell press", "equipment": "dumbbell", "sets": 3, "reps": "8-12", "rest": 120, "notes": "Bench at 30°" },
    { "superset": [{ "exercise": "Lateral raise", "sets": 3, "reps": "12-15" }, { "exercise": "Triceps pushdown", "sets": 3, "reps": "10-12" }], "rest": 90 }
  ]
}
```

A whole plan is a list of routines: `{ "plan": "Four-day plan", "routines": [ { "name": "Day 1", "items": [ … ] }, { "name": "Day 2", "items": [ … ] } ] }`. A plain list of routines works too. Pasted into a new routine, a plan of several routines becomes a plan of its own.

- **Exercises** are matched to the ones you already have by name, ignoring case. New names are added.
- **`reps`** is a number (`8`) or a range (`"6-8"`, `"6 to 8"`). **`sets`** goes up to 12.
- **`rest`** is seconds (`90`), minutes (`"2 min"`, `3`) or `"2:30"`. Plain numbers of 9 or less count as minutes, as when typing in the editor.
- **`equipment`** is optional: `"barbell"`, `"dumbbell"`, `"machine"` or `"bodyweight"`. `"bar": 15` sets a barbell's bar weight (20 kg if left out). `"step": 5` sets how much it goes up by (2.5 kg if left out).
- **`warmups`** goes from 0 to 4 (none inside a superset). Add `"warmup_mode": "manual"` to set the warm-up weights yourself.
- **A top set, then back-offs:** list the same exercise twice with different rep ranges. The second one skips warm-ups in the workout.
- **`notes`** belong to the exercise, so they show wherever it's used, not just in this routine.
- **Checklist items** are text (`"Name | detail"`), `{ "text", "detail", "rounds" }` to tick off, or a timer: `{ "text", "timer": "30s", "rounds": 3 }`. A timer can be `"30s"`, `"0:45"`, `"5 min"`, `{ "seconds": 45 }`, or a plain number: under 60 is minutes, more is seconds.
- Anything you leave out gets the usual defaults. Code fences, text around the JSON, curly quotes and trailing commas are all fine.

## During a workout

- **The set table:** an exercise shows all its sets, with the last two times you did it at this rep range in columns and the volume underneath. The set you're on opens in place, under the last one done.
- **Equipment busy:** the workout list (tap the exercise tabs at the top) does any exercise now, skips one, or brings it back. Drag an exercise you haven't started by its grip to put it anywhere in the order.
- **What did I do last time?** Tap any exercise's name, on the workout list or at the top of the screen, for its history, notes and a way into its Progress page.
- **Menus** close with a drag down, as well as a tap outside them or the back gesture.
- **Swap for today:** **Swap** at the top of the set screen (or in an exercise's sheet) swaps it for another just for this workout. What you've swapped it for before is listed first. What you've already done of it stays; the routine doesn't change. To change it for good, use **Change** in the routine editor.
- **Add an exercise** at the bottom of the workout list puts an extra one at the end, for today only.
- **Top set, then back-offs:** add the same exercise twice to a routine with different rep ranges (say 1 × 4–6, then 3 × 8–10). In a workout they're one exercise: one tab, one table, with sets named Top set and Back-off 1, 2, 3. The back-offs skip warm-ups, and the first time they start from your est. 1RM.
- **No routine:** **Start an empty workout** on Today, and add exercises as you go. It doesn't finish by itself. The summary can save it as a routine.
- **Forgot to log one:** **Log a past workout** (by This week on Today) takes the day, start time, length and routine, then runs without rest timers. It's filed at that time.
- **Logged by mistake:** tap a logged set (or **Edit** on the rest screen), then **Not done yet**. A set you added and don't want: **Remove**, where Skip was.
- **Warm-ups:** **Add a warm-up** (under the sets, until your first working set) adds one: before you start, the steps are worked out again with one more. A warm-up you don't need is **Remove**d rather than skipped, with **Undo**.
- **Checklists:** the button says what it finishes (**Warm-up done**), and **Undo** brings it back if you tapped it too soon. A finished checklist can also be reopened from the workout list.
- **Timed holds:** a checklist item can be a timer with rounds (3 × 0:30). **Start** runs one round at a time.
- **Forgot to finish:** if you finish a workout more than 45 minutes after your last set, it ends at that set, so the time is right. After 12 hours it's finished for you.

## Starting weights

- Each exercise's history is shared across routines, but weights follow the rep range. When every set hit the top of the range last time, Jim adds the exercise's step; otherwise it repeats last time's weight and reps.
- The first time you do an exercise at a new rep range, Jim starts from your best set at another range: it works out your est. 1RM, then the weight you'd get the top of the new range with, rounded down. 4 reps at 80 kg means 10–12 starts at 62.5 kg, not 80. The set shows what it was worked out from.

## Warm-ups

Warm-ups are worked out from your working weight, the weight of your first working set, not a 1-rep max.

- Barbell lifts start with the empty bar × 10.
- The rest climb in even steps to a last warm-up that depends on the rep range: 85% of the working weight for up to 6 reps, 80% up to 8, 75% up to 12, and 70% above that.
- Reps fall as the weight climbs (6, 4, 3, 2).
- A warm-up never repeats a weight or reaches the working weight, so light lifts get fewer.
- Bodyweight lifts get easy sets.
- While you warm up, the card says what the working sets will be ("then 4, 4, 4, 4 @ 87.5 kg"), and a checklist before a lift ends with the lift's sets.

An exercise's sheet in the routine editor has its **Notes** (the same notes you see during a workout). Its **More** section has an optional **Equipment** setting. **Barbell** adds the bar weight, and Jim guesses the equipment for obvious names such as Bench press and Lat pulldown. **Warm-up weights** can be **Auto**, or **Manual**: you set the weights yourself, and Jim fills in what you did last time.

## Progress and bodyweight

Two tabs along the bottom: **Today** and **Progress**.

- **Bodyweight**: log it from the row at the top of Today, once a day (logging again changes it). Jim shows a smoothed line, the change a week (over up to 4 weeks, once there are 10 days of weigh-ins), and how long to your goal. Tap any weigh-in on the Bodyweight page to change or delete it.
- **Lifts** are measured by estimated 1RM (weight × (1 + reps / 30), the best set each week). Lifts you do for more than 12 reps are measured by your top set instead, since the estimate isn't worth much that high. **Bodyweight** lifts done with no weight added are measured by most reps: their est. 1RM counts your bodyweight that day, so it falls as you lose weight even when you're doing the same reps.
- **Volume** on a lift's page is kg × reps over the working sets, added up for each week (total reps for bodyweight lifts). This week shows apart, as "so far". Whatever you pick on a lift's page is how it shows in the Lifts list from then on.
- **The Lifts list** sorts by **Most done** (sessions in the last 8 weeks, so a lift you've dropped sinks), **Recent**, **A–Z** or **Routine order**. The four on Progress follow the same order.
- This week's point on a lift's line only shows once it beats last week, so a light day early in the week doesn't look like going backwards.
- **This week**: workouts against your plan (one per routine in it), working sets and time, and workouts a week over the last 8 weeks.
- **Records** show on the summary when you finish: a session that beats every earlier one for that lift on its est. 1RM, its heaviest weight, or more reps than ever at that weight or heavier. Your first session with a lift isn't a record. The latest record is the gold dot on a lift's chart.
- The summary shows each lift against last time: the weight if it changed, otherwise the reps.
- **Stuck**: when a lift is at the same weight and a set fell short of the bottom of its range two sessions running, its page says so and offers **Drop** about 10% next time, **Change** the range to 2 lower (in every routine with the lift at that range), or **Keep going**. The summary links to it.
- **Fixing a past workout**: tap it under Recent on Today, then tap a set to change its weight or reps.
- **An exercise's Progress page** opens from its sheet during a workout or in the routine editor, and back returns you there.
- **Waist** (optional, turn on in Settings): a weekly measurement on the Bodyweight page, with its change over about 4 weeks.
- **Settings** (from the bottom of Today): the **Theme** (Jim, the default; Night, black and amber; Iron, warm charcoal and ember), the bodyweight average (**7-day**, or **Weighted**, where recent weigh-ins count most), waist tracking, your goal weight, sound, and backup.

## Your data

- Everything is stored in Chrome's storage for this site on the phone, under the keys `jim.v3` and `jim.v3.sessions`. Uninstalling the app or clearing Chrome's data for the site deletes it.
- To back up, go to **Today → Backup → Download backup**, which saves a JSON file with your weigh-ins and waist measurements too. **Restore from a file** merges a backup in: anything missing is added, and where both copies have an item the newer one wins.
- There's no sync between devices. Use a backup file to move your data across.
- Today shows when you last backed up only once it's more than a week ago (or never, with workouts to lose).
- Once there are 5 workouts since your last backup and it's 2 weeks old (or there's never been one), the summary after a workout says so, with a link to back up.

## Updating

Bump `VERSION` in `sw.js`, then push to `main`. The next time the app opens, it picks up the new version and reloads itself: straight away if you're on Today, otherwise the next time it goes into the background, so a workout is never interrupted. If you forget to bump it, the change still arrives, just one open later. If you add, rename or remove a file, update `FILES` too.

## How it's put together

| File | What it does |
| --- | --- |
| `index.html` | The page shell. |
| `app.css` | All styles, with the colour tokens at the top. |
| `app.js` | State, workout logic, screens and sheets. Every change rebuilds the app's HTML, and buttons call actions through `data-a` attributes mapped in the `A` object. |
| `sw.js` | The offline cache. |
| `manifest.webmanifest`, `icons/` | What Android needs to install it. |
| `fonts/` | Bricolage Grotesque (Jim), Space Grotesk and JetBrains Mono (Night), Source Sans 3 and Zilla Slab (Iron), all under the SIL Open Font License (`fonts/OFL*.txt`). |
| `tests/` | Playwright tests, a fixture, and a small static server. |

## Known limits

- The on-screen keyboard: `interactive-widget=resizes-content` in `index.html` makes Chrome shrink the page instead of covering it. Where a browser only shrinks the visible area, `fitKeyboard()` in `app.js` lifts the sheets instead.
- You won't get an alert when rest ends while the screen is off or you're in another app. During a workout the app keeps the screen awake, so it beeps and buzzes as long as it's open. Lock-screen alerts need a native wrapper, such as Capacitor with its Local Notifications plugin, which is straightforward on Android.
- `localStorage` holds about 5 MB, which is a few years of workouts. If history outgrows that, move sessions to IndexedDB.
