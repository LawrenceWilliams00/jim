# Next release (v0.0.2)

Found while using v0.0.1. Noted only: none of these are fixed yet.

## 1. Menus can't be dragged down to close

Bottom sheets (menus, pickers, the exercise sheet and so on) only close with
Cancel, Done, a tap outside or the back gesture. There's no swipe-down.

- Fix: drag the sheet down to close it, like Android's own bottom sheets.
  Start the drag from the handle or header, or from the content when it's
  scrolled to the top, so it doesn't fight scrolling inside the sheet.

## 2. Change an existing routine with JSON

The Paste JSON button only shows on an empty routine. Pasting into a routine
adds the new items to the end and never replaces anything. There's no way to
get a routine back out as JSON.

- Fix: "Copy as JSON" on a routine (and on a whole plan), so it can be edited
  in an AI chat.
- Fix: "Replace from JSON" on a routine or plan day, to swap all of its items
  for the pasted ones. Keep the routine's id so its history and plan place stay.
- Scope: saved routines only, not a workout that's in progress.

## 3. No way back after tapping Done on a warm-up checklist by mistake

Done on a checklist block finishes the whole block, even with items still
unticked, and moves on. A finished checklist can't be reopened. Logged lift
sets can be fixed by tapping their row, but checklists can't.

- Fix: an Undo toast after Done.
- Fix: be able to reopen a finished checklist from the workout list.
- Consider: when items are still unticked, label the button "Skip the rest"
  or ask first, so Done can't be read as "done with this item".

## 4. Volume option on an exercise's progress page

Add Volume next to Est. 1RM and Top weight.

- Volume = kg × reps summed over the working sets (warm-ups left out). For
  lifts with no load, total reps instead.
- The weekly line is the week's total, not its best session, with a dot for
  each session. The current week is still filling up, so show it as in
  progress rather than dropping it like the best-of-week line does.
- Why it matters: lateral raise, 1 Dec → 8 Dec. Est. 1RM fell 9.8 → 9.6 → 9.3,
  but volume was 273 → 273 → 280 kg (all at 7 kg). At a fixed weight with high
  reps, est. 1RM mostly tracks the first set; volume shows the total work.
- Consider: Volume as the default view for high-rep lifts (the ones that
  currently default to Est. 1RM with a median of 10–12 reps).
- Not the same as the volume in kg removed from the summary: there it added
  up different lifts. Within one lift the kg are comparable.

## 5. Screens run under the status bar in the Android app

Seen in a screenshot of the Lateral raise page: the title sits under the clock
and icons. The paper screens have no top inset (`.paperscreen` pads 16px and
ignores `env(safe-area-inset-top)`), and the status bar is transparent, so
content scrolls underneath it.

- Seen again on the Progress hub ("This week" under the clock), and on the
  green workout screen (the top bar with the timer and Finish sits under it).
- Fix: pad the top of every screen by the status bar height in the app, and
  keep a solid strip behind the status bar so scrolled content doesn't show
  through. Check the green screens and sheets too.

## 6. Sort the lifts

Lifts on the Progress hub (top 4) and the All lifts page follow routine order
(`liftRank`), so a lift done once can sit above one done nine times.

- Fix: a sort option on All lifts: Most done, Recent, A–Z, Routine order.
  Remember the choice.
- The hub's top 4 use the same sort.
- Watch out: plain "most sessions ever" keeps an old lift you've dropped at
  the top forever. Better: most sessions in the last 8 weeks, with all-time
  as the tiebreak.

## 7. Bodyweight lifts fall as bodyweight falls

Pull-up's est. 1RM counts bodyweight from the weigh-in at the time
(`bwAt`), so while cutting, the same reps score lower. Pull-up showed −1 on
the hub, which can be the scale moving rather than strength.

- Consider: say "counts bodyweight" on the hub row too, or default bodyweight
  lifts to reps (or added weight) so a cut doesn't look like going backwards.

## 8. See an exercise's history from the workout list

In "This workout", an upcoming row is one big Do now button, and done or
current rows don't respond. History is only reachable by tapping the name of
the exercise you're on, so you can't look up Squat while still benching.

- Fix: tapping a row's name opens that exercise's sheet (last time, recent
  sessions, the link to its progress page, notes) on top of the list, with
  back returning to the list. Do now becomes its own button, not the whole row.
- Works for done, current, upcoming and skipped rows, and for each exercise in
  a superset.
