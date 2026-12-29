/**
 * Drawings standing in for product photos in mock mode (the sample catalogue has no real
 * photos). Small inline SVGs as data: URLs, so they need no files and never fail to load.
 * Colours here belong to the pictures, not to the interface.
 */
const frame = (body) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="#f6f4ee"/>${body}</svg>`)}`;

const DRAWINGS = {
  /** A cable drum; `sheath` colours the cable. */
  drum: ({ sheath = '#8f9499' }) =>
    `<rect x="26" y="24" width="44" height="48" rx="3" fill="${sheath}"/>${[32, 40, 48, 56, 64].map((x) => `<path d="M${x} 24v48" stroke="#00000033" stroke-width="2"/>`).join('')}<rect x="18" y="16" width="9" height="64" rx="4" fill="#c79a5b"/><rect x="69" y="16" width="9" height="64" rx="4" fill="#c79a5b"/><path d="M70 60c8 4 12 10 12 20" fill="none" stroke="${sheath}" stroke-width="5" stroke-linecap="round"/>`,
  /** Armoured cable end showing its cores. */
  armoured: () =>
    '<rect x="8" y="34" width="52" height="28" rx="4" fill="#26282b"/><rect x="52" y="37" width="18" height="22" fill="#b3b8bd"/><path d="M56 37v22M61 37v22M66 37v22" stroke="#7d8388" stroke-width="1.5"/><path d="M70 42h16" stroke="#8a4b2a" stroke-width="5"/><path d="M70 48h16" stroke="#26282b" stroke-width="5"/><path d="M70 54h16" stroke="#8d8f92" stroke-width="5"/>',
  mcb: ({ accent = '#2f6fb3' }) =>
    `<rect x="32" y="12" width="32" height="72" rx="3" fill="#fff" stroke="#c9c9c4" stroke-width="2"/><rect x="38" y="34" width="20" height="26" rx="2" fill="#e6e6e1"/><rect x="42" y="36" width="12" height="13" rx="2" fill="${accent}"/><circle cx="48" cy="21" r="4" fill="#b3b8bd"/><circle cx="48" cy="75" r="4" fill="#b3b8bd"/>`,
  board: () =>
    '<rect x="10" y="22" width="76" height="52" rx="4" fill="#fff" stroke="#bdbdb8" stroke-width="2"/><rect x="17" y="36" width="62" height="24" rx="2" fill="#e6e6e1"/><rect x="20" y="39" width="9" height="18" fill="#c8402f"/><rect x="31" y="39" width="7" height="18" fill="#2f6fb3"/><rect x="40" y="39" width="7" height="18" fill="#2f6fb3"/><rect x="49" y="39" width="7" height="18" fill="#2f6fb3"/><rect x="58" y="39" width="7" height="18" fill="#2f6fb3"/><rect x="67" y="39" width="9" height="18" fill="#c8402f"/>',
  socket: ({ plate = '#ffffff', insert = '#e6e6e1' }) =>
    `<rect x="8" y="26" width="80" height="44" rx="4" fill="${plate}" stroke="#bdbdb8" stroke-width="2"/>${[28, 68].map((x) => `<rect x="${x - 2}" y="42" width="4" height="8" fill="#26282b"/><rect x="${x - 11}" y="54" width="7" height="4" fill="#26282b"/><rect x="${x + 4}" y="54" width="7" height="4" fill="#26282b"/>`).join('')}<rect x="24" y="31" width="8" height="6" rx="1" fill="${insert}" stroke="#bdbdb8"/><rect x="64" y="31" width="8" height="6" rx="1" fill="${insert}" stroke="#bdbdb8"/>`,
  switch: () =>
    '<rect x="20" y="20" width="56" height="56" rx="4" fill="#fff" stroke="#bdbdb8" stroke-width="2"/><rect x="34" y="36" width="11" height="24" rx="2" fill="#e6e6e1" stroke="#bdbdb8"/><rect x="51" y="36" width="11" height="24" rx="2" fill="#e6e6e1" stroke="#bdbdb8"/>',
  downlight: () =>
    '<circle cx="48" cy="48" r="33" fill="#fff" stroke="#bdbdb8" stroke-width="2"/><circle cx="48" cy="48" r="23" fill="#e6e6e1"/><circle cx="48" cy="48" r="18" fill="#ffe27a"/><circle cx="48" cy="48" r="8" fill="#fff6d0"/>',
  batten: () =>
    '<g transform="rotate(-24 48 48)"><rect x="6" y="38" width="84" height="20" rx="8" fill="#fff" stroke="#bdbdb8" stroke-width="2"/><rect x="14" y="43" width="68" height="10" rx="5" fill="#ffe27a"/></g>',
  bulkhead: () =>
    '<rect x="12" y="28" width="72" height="40" rx="12" fill="#fff" stroke="#bdbdb8" stroke-width="2"/><rect x="20" y="35" width="56" height="26" rx="8" fill="#2e8b57"/><path d="M34 48h22m-7-7 8 7-8 7" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
  connector: ({ ways = 3 }) => {
    const width = 16 * ways;
    const left = 48 - width / 2;
    return `<rect x="${left}" y="38" width="${width}" height="34" rx="4" fill="#d9dde0"/>${Array.from({ length: ways }, (_, i) => `<rect x="${left + 3 + i * 16}" y="24" width="10" height="24" rx="3" fill="#f07d1a"/><circle cx="${left + 8 + i * 16}" cy="62" r="4" fill="#26282b"/>`).join('')}`;
  },
  junction: () =>
    '<circle cx="48" cy="48" r="32" fill="#fff" stroke="#bdbdb8" stroke-width="2"/><circle cx="48" cy="48" r="4" fill="#b3b8bd"/><path d="M48 16v10M48 70v10M16 48h10M70 48h10" stroke="#8f9499" stroke-width="7"/>',
};

/** @param {keyof typeof DRAWINGS} kind @param {object} [options] */
export const productDrawing = (kind, options = {}) => frame(DRAWINGS[kind](options));
