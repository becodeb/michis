// Hash navigation with a depth counter in history.state, so the in-app back button and the
// phone's back button walk the same stack (home is the root at depth 0).
// Also holds cross-screen transient state (links opened at launch).
export const pending = { invite: null, challenge: null, playChallenge: null };
const depth = () => (history.state && history.state.d) || 0;
const fire = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

/** Open a screen. `replace` swaps the current entry (e.g. level -> next level) instead of stacking it. */
export const go = (hash, { replace = false } = {}) => {
  if (location.hash === hash) { fire(); return; }
  if (replace) history.replaceState({ d: depth() }, '', hash);
  else history.pushState({ d: depth() + 1 }, '', hash);
  fire();
};

/** Go to whatever screen is behind this one, or to `fallback` when the app was opened right here. */
export const back = (fallback = '#/home') => {
  if (depth() > 0) history.back();
  else go(fallback, { replace: true });
};
