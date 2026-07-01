# Single Pomodoro Tab

Guarantees exactly one tab for `https://mbogdan0.github.io/simple-pomodoro/`
on browser startup and focuses it. Does not touch Chrome's session restore
or any other tab.

## Install (unpacked)

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select this repo's folder (the one containing `manifest.json`).
5. Restart Chrome to test (Cmd+Q / fully quit, not just closing windows).

## Required Chrome setting

Set Chrome's **On startup** option (`chrome://settings/onStartup`) to
**"Continue where you left off"**.

Do **not** use **"Open a specific page"** together with this extension:
that setting makes Chrome itself open its configured page(s) as brand-new
tabs on every launch instead of restoring the previous session. Combined
with this extension you'd get a freshly created tab from Chrome's own
setting *and* whatever the extension manages - fighting each other and
producing duplicates. This extension is designed to complement normal
session restore, not replace it.

## What it does

- On browser startup, finds all tabs whose URL starts with the target URL,
  across all windows.
- Zero found -> creates one, active, and focuses its window.
- One or more found -> keeps the first, closes the rest, makes the
  survivor active, and focuses (un-minimizing if needed) its window.
- For ~5 seconds after startup, also watches for session-restored tabs
  that materialize late and re-runs the same dedup so no straggler
  duplicate is left behind. See comments in `bg.js` for details.

## Verifying the acceptance scenarios

- Open the target URL in 2-3 tabs across 2 windows, fully quit Chrome,
  relaunch -> exactly one tab remains, focused.
- Quit with zero target tabs open, relaunch -> exactly one gets created,
  focused.
- Quit with exactly one target tab open, relaunch -> it's restored/focused
  with no flicker or recreation.
- `chrome://extensions` -> this extension -> "Inspect views: service
  worker" to check the console for errors during the above.
