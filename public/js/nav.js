// Navigation helpers and cross-screen transient state (links opened at launch).
export const pending = { invite: null, challenge: null, playChallenge: null };
export const go = (hash) => { if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = hash; };
