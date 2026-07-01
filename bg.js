// Ensures exactly one tab for TARGET_PREFIX exists after browser startup,
// and that it has focus. Does not touch session restore or any other tab.

const TARGET_PREFIX = "https://mbogdan0.github.io/simple-pomodoro/";
const TARGET_PATTERN = TARGET_PREFIX + "*";

// Session-restore race: tabs restored from the previous session don't all
// exist the instant onStartup fires - they materialize over the next few
// seconds. Instead of guessing a fixed number of retries (which can miss a
// slow restore and leave a permanent duplicate), we arm a short window and
// react to tab-creation/update events for as long as it's open. Storing the
// deadline in chrome.storage.session (not a plain JS variable) means the
// check survives the service worker being suspended and later woken up by a
// late-arriving straggler tab.
const DEDUPE_WINDOW_MS = 5000;

function isTargetUrl(url) {
  return typeof url === "string" && url.startsWith(TARGET_PREFIX);
}

async function armDedupeWindow() {
  await chrome.storage.session.set({ dedupeUntil: Date.now() + DEDUPE_WINDOW_MS });
}

async function withinDedupeWindow() {
  const { dedupeUntil } = await chrome.storage.session.get("dedupeUntil");
  return typeof dedupeUntil === "number" && Date.now() < dedupeUntil;
}

async function focusTab(tab) {
  await chrome.tabs.update(tab.id, { active: true });
  const win = await chrome.windows.get(tab.windowId);
  const updateProps = { focused: true };
  if (win.state === "minimized") {
    updateProps.state = "normal";
  }
  await chrome.windows.update(tab.windowId, updateProps);
}

// Core routine: query ALL windows for the target URL (global dedup, not
// scoped to one window), keep the first match, close the rest, focus what
// remains. If none exist yet, create one. Safe to call repeatedly/racily -
// tabs.remove on an already-closed tab is swallowed.
async function dedupeAndFocus() {
  const tabs = await chrome.tabs.query({ url: TARGET_PATTERN });

  if (tabs.length === 0) {
    const created = await chrome.tabs.create({ url: TARGET_PREFIX, active: true });
    await focusTab(created);
    return;
  }

  const [keep, ...duplicates] = tabs;
  await Promise.all(
    duplicates.map((t) => chrome.tabs.remove(t.id).catch(() => {}))
  );
  await focusTab(keep);
}

// Trigger: browser startup. Arms the race window, then runs the first pass
// immediately (this alone already handles the common case where all tabs,
// restored or not, are present by the time this fires).
chrome.runtime.onStartup.addListener(() => {
  (async () => {
    await armDedupeWindow();
    await dedupeAndFocus();
  })();
});

// Race mitigation, part 1: a session-restored (or freshly created) tab for
// the target URL can appear after onStartup already ran. tab.url / the
// yet-to-commit tab.pendingUrl are visible here without the "tabs"
// permission because host_permissions already covers this exact URL.
chrome.tabs.onCreated.addListener((tab) => {
  (async () => {
    if (!(await withinDedupeWindow())) return;
    if (!isTargetUrl(tab.url) && !isTargetUrl(tab.pendingUrl)) return;
    await dedupeAndFocus();
  })();
});

// Race mitigation, part 2 (defensive fallback): covers the rare case where
// a restored tab's URL isn't populated yet at the exact onCreated instant
// and only shows up on a subsequent update, still within the same window.
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  (async () => {
    if (!(await withinDedupeWindow())) return;
    if (!isTargetUrl(tab.url)) return;
    await dedupeAndFocus();
  })();
});
