// Small inline SVG badges: flame (streak) and medal.
const NS = 'http://www.w3.org/2000/svg';

function svg(viewBox, html, cls) {
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('class', cls);
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = html;
  return el;
}

export const flameEl = (cls = '') => svg('0 0 24 24',
  '<path d="M12 2c.6 3.2-1.6 4.8-3.2 6.8C7.2 10.7 6 12.4 6 15a6 6 0 0 0 12 0c0-2.2-1-3.8-2.2-5.2-.4 1.5-1.2 2.2-2 2.4.8-3.4.2-7.4-1.8-10.2z" fill="#FF9F43"/><path d="M12 13.2c-.4 1.3-1.8 2-1.8 3.6a1.8 1.8 0 0 0 3.6 0c0-1.5-1-2.2-1.8-3.6z" fill="#FFE08A"/>',
  `flame ${cls}`.trim());

/** A gold medal disc with the level number engraved. */
export const medalEl = (n, cls = '') => {
  const size = String(n).length > 3 ? 11 : String(n).length > 2 ? 14 : 17;
  return svg('0 0 48 56',
    `<path d="M14 2h8l4 14h-8zM34 2h-8l-4 14h8z" fill="#F47C9C"/><circle cx="24" cy="34" r="19" fill="#F0B429"/><circle cx="24" cy="34" r="15" fill="#FFD76A" stroke="#E09A12" stroke-width="2"/>
     <text x="24" y="${34 + size * 0.36}" text-anchor="middle" font-family="Fredoka, ui-rounded, system-ui, sans-serif" font-weight="700" font-size="${size}" fill="#8A5A00">${n}</text>`,
    `medal ${cls}`.trim());
};
