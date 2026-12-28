// The brand. Vehicles seen from above, parked tight like the puzzle; the roof arrow is a house.
// Lettering is drawn here as strokes on one grid (no font): arches, square ends, one weight.
export const INK = '#0b1026', SUN = '#ffb716', RED = '#e2382c', BLUE = '#2f62e0', MILK = '#fff6e2';
const G = { // 60 x 80 cell, stroke centre lines
  L: 'M9 0V57Q9 71 23 71H52', A: 'M9 80V28Q9 9 30 9T51 28V80M9 52H51', S: 'M52 9H26Q9 9 9 24.500T26 40H35Q51 40 51 55.500T34 71H7', T: 'M0 9H60M30 9V80',
  B: 'M9 9H31Q48 9 48 24T31 39H9M31 39Q52 39 52 55T32 71H9V0', U: 'M9 0V52Q9 71 30 71T51 52V0', H: 'M9 0V80M51 0V80M9 41H51', O: 'M30 9Q51 9 51 29V51Q51 71 30 71T9 51V29Q9 9 30 9Z', M: 'M9 80V26Q9 9 24.500 9T40 26V80M40 26Q40 9 55.500 9T71 26V80', E: 'M54 9H25Q9 9 9 25V55Q9 71 25 71H54M9 40H46',
};
const W = { L: 52, T: 60, M: 80, E: 54 }, wid = (c) => W[c] || 60;
const word = (t, x, y, s, col, gap = 12) => { let o = ''; for (const c of t) { o += `<path d="${G[c]}" transform="translate(${x} ${y}) scale(${s})"/>`; x += (wid(c) + gap) * s; } return `<g fill="none" stroke="${col}" stroke-width="18" stroke-linejoin="miter">${o}</g>`; };
/** Arrow and house at once, pointing up, about 34 wide around 0,0. */
export const HOME = 'M0-22L20-2V3H9V22H3.500V11H-3.500V22H-9V3H-20V-2L-12-10V-19H-6.500V-15.500Z';
/** The same mark for vehicle roofs in play: no chimney, heavier head, so direction reads at a glance. */
export const ROOFMARK = 'M0-23L22-1V5H10V22H3V13H-3V22H-10V5H-22V-1Z';
/** A vehicle from above, nose to the right, w x h. */
const car = (w, h, col, deep, glass = 24) => {
  const r = h * .2, wh = (x) => `<rect x="${x}" y="-5" width="30" height="${h + 10}" rx="5" fill="${INK}"/>`, n = w - glass - 20;
  return `${wh(w * .13)}${wh(w * .76)}<path d="M${n + 6}-9h9l5 12h-14zM${n + 6} ${h + 9}h9l5-12h-14z" fill="${deep}"/>
  <path d="M8 0H${w - r * 1.6}Q${w} 0 ${w} ${r * 1.7}V${h - r * 1.7}Q${w} ${h} ${w - r * 1.6} ${h}H8Q0 ${h} 0 ${h - 8}V8Q0 0 8 0Z" fill="${col}"/>
  <path d="M8 ${h}Q0 ${h} 0 ${h - 8}V${h - 15}Q0 ${h - 7} 8 ${h - 7}H${w - r * 1.6}Q${w} ${h - 7} ${w} ${h - r * 1.7 - 7}V${h - r * 1.7}Q${w} ${h} ${w - r * 1.6} ${h}Z" fill="${deep}"/>
  <path d="M${n} 9H${n + glass * .62}Q${n + glass} ${h / 2} ${n + glass * .62} ${h - 13}H${n}Q${n + 7} ${h / 2} ${n} 9Z" fill="${INK}"/><path d="M${n + 5} 14h${glass * .42}l3 12h-${glass * .42}z" fill="#8fb0ff"/>
  <path d="M${w - 13} 7l8 9v9l-10-12zM${w - 13} ${h - 13}l8-8v-9l-10 12z" fill="${MILK}"/>`;
};
const g = (cls, x, y, b) => `<g transform="translate(${x} ${y})"><g class="${cls}">${b}</g></g>`;
export const bus = () => `<svg class="busmark" viewBox="-8 -14 396 132" aria-hidden="true">${car(376, 104, SUN, '#d97f00', 32)}${word('BUS', 22, 15, .92, INK)}<g transform="translate(276 52) rotate(90) scale(1.6)"><path d="${HOME}" fill="${INK}"/></g></svg>`;
export const logo = () => `<svg class="logo" viewBox="-8 -14 416 318" role="img" aria-label="Last Bus Home">
${g('v v1', 14, 4, car(290, 80, RED, '#a61c18') + word('LAST', 18, 13, .68, MILK, 11))}
${g('v v2', 0, 98, car(400, 104, SUN, '#d97f00', 32) + word('BUS', 24, 15, .92, INK) + `<g transform="translate(289 48.500) rotate(90) scale(1.8)"><path d="${HOME}" fill="${INK}"/></g>`)}
${g('v v3', 82, 216, `<g transform="translate(316 0) scale(-1 1)">${car(316, 80, BLUE, '#1a3da6')}</g>` + word('HOME', 62, 13, .68, MILK, 11))}</svg>`;
