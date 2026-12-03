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
- Open question: does "existing workout" also mean today's workout while it's
  in progress, or only the saved routine?

## 3. No way back after tapping Done on a warm-up checklist by mistake

Done on a checklist block finishes the whole block, even with items still
unticked, and moves on. A finished checklist can't be reopened. Logged lift
sets can be fixed by tapping their row, but checklists can't.

- Fix: an Undo toast after Done.
- Fix: be able to reopen a finished checklist from the workout list.
- Consider: when items are still unticked, label the button "Skip the rest"
  or ask first, so Done can't be read as "done with this item".
