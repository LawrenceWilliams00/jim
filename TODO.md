# Next: 0.1.1

Noted while using 0.0.2, still open. It ships when there's enough.

1. **"Add an item" in the checklist editor is misaligned.** The + sits above the text's centre line and the pair is
   pushed to the left, unlike "Add an exercise", which is centred. The button is a plain `.ghost` with an inline icon;
   it should use the same centred flex layout as `.ghost.addex`.
   - Same screen: the item rows' boxes don't line up from row to row, because the right-hand chip ("5 min" vs "×1")
     changes width and the other boxes shrink to fit. Long names get cut off ("Bodyweight squa…").

# Done in 0.1.0

The redesign: Iron's layout, with a choice of three themes. Designed on the Round 3 canvas.

1. **Themes.** Settings has Jim (the default: cream to plan, green to train), Night (black and amber) and Iron (warm
   charcoal and ember, slab numbers). The fonts are bundled, so they work offline.
2. **Exercise tabs.** The bars at the top of a workout are now one tab per exercise, each filling as its sets are done.
   Tap them for the workout list, as before.
3. **The set table.** An exercise shows all its sets with the last two times at this rep range in columns, and the
   volume at the bottom. The set you're on still opens in place, under the last one done.
4. **Top set and back-offs are one exercise.** Same lift twice in a row: one tab, one table, sets named Top set and
   Back-off 1, 2, 3 (buttons too: Log top set). Progress counts them as one session, so session counts and est. 1RM are
   right.
5. **Swap on the set screen.** Exercises you've swapped this one for before are listed first. Do this later is gone:
   drag an exercise you haven't started by its grip in the workout list instead.
6. **Start an empty workout** from Today. Add exercises as you go; it doesn't finish by itself. A workout that isn't
   from a routine can be saved as one from the summary.
7. **Log a past workout.** Today's This week strip has the link: pick the day, start time, length and routine, then log
   it with no rest timers. It's filed at that time.
8. **Stuck lifts.** Same weight, a set short of the range two sessions running: the lift's page says so and offers
   Drop about 10% next time, Change the range (2 lower, in every routine with it), or Keep going. The summary links to it.
9. **Smaller things.** Only the latest record is gold on a lift's chart. The backup date on Today shows only once it's
   more than a week old. Today's routine card names a lift once, not once per block.

# Done in 0.0.2

Found while using 0.0.1.

1. **Menus drag down to close.** From the handle or header straight away, from the body when it's scrolled to the
   top. A short pull springs back; a pull that starts on a button doesn't press it. Full-screen editors don't move.
2. **Routines as JSON.** A routine's ••• menu has Copy as JSON and Replace from JSON (same routine, so history and
   plan place stay; Undo puts it back). A plan's ••• menu has Copy as JSON. Saved routines only.
3. **Checklist Done.** The button names the checklist ("Warm-up done"), there's Undo after it, and a finished
   checklist can be reopened from the workout list.
4. **Volume** on a lift's page: kg × reps over working sets, each week's total (total reps for bodyweight lifts),
   with this week shown apart as "so far". The measure you pick for a lift sticks and the Lifts list follows it.
5. **Status bar.** The app pads its top by the status bar's height; the strip takes the screen's colour.
6. **Sorting lifts.** Most done (last 8 weeks), Recent, A–Z, Routine order; remembered; the Progress top 4 follow it.
7. **Bodyweight lifts** with no weight added are measured by most reps, since their est. 1RM falls on a cut.
   Est. 1RM is still on the lift's page, saying it counts bodyweight.
8. **History from the workout list.** Tap an exercise's name for its history, notes and Progress link; Do now is its
   own button. Supersets ask which exercise first.
9. **Warm-ups mid-workout.** Add a warm-up (until the first working set is done); a warm-up is removed rather than
   skipped, with Undo.
