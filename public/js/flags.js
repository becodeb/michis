// Internal switches for controlled A/B runs (/diag). The defaults are what the game ships; nothing in the game flips them.
export const flags = {
  bitmaps: true, // marks and cats are rasterised once to bitmaps (false: the old inline SVG, with masks and blur, rastered by the browser)
  punch: true, // the "punch" of a placed cat (a cell thump and a bright film, never a board-sized scale)
  fxDpr: 2, // fx canvas backing store scale: 1, 2 or 0 = the device's own
  particles: 1, // multiplier on sparkle/confetti counts (0 = none)
  adaptive: true, // the fx canvas may drop itself to 1x / 30 fps and perf.js may raise its tier (/diag freezes both so runs stay comparable)
  haptics: true, // false = never vibrate (/diag)
  ambient: null, // 'epic' | 'relax' forces the ambient whatever the setting says (/diag measures the full celebration); null = the setting
};
