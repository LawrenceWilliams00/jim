# Next: 0.0.3

Noted while using 0.0.2. Nothing fixed yet; it ships when there's enough.

1. **"Add an item" in the checklist editor is misaligned.** The + sits above the text's centre line and the pair is
   pushed to the left, unlike "Add an exercise", which is centred. The button is a plain `.ghost` with an inline icon;
   it should use the same centred flex layout as `.ghost.addex`.
   - Same screen: the item rows' boxes don't line up from row to row, because the right-hand chip ("5 min" vs "×1")
     changes width and the other boxes shrink to fit. Long names get cut off ("Bodyweight squa…").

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
