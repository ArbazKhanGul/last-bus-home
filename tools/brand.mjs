// Writes the launcher icon (Android vector) and a preview SVG from the same geometry as the in-game logo.
import { writeFileSync, mkdirSync } from 'node:fs';
import { HOME, INK, SUN, RED, BLUE, MILK, logo } from '../src/logo.js';
// 108 grid; launchers show roughly the middle 72. Bus drives up and out between two parked cars.
const P = [
  // blue, left, facing up. red, right, facing down
  [INK, 'M3 58h3v11h-3zM29 58h3v11h-3zM76 40h3v11h-3zM102 40h3v11h-3z'],
  [BLUE, 'M10 47H25Q31 47 31 54V112H4V54Q4 47 10 47Z'], ['#1a3da6', 'M28 48.500Q31 50 31 54V112H28Z'], [INK, 'M8 60Q17.500 54 27 60L25.500 67H9.500Z'], [MILK, 'M6.500 50.500l4-1.500v2l-3.500 2zM28.500 50.500l-4-1.500v2l3.500 2z'],
  [RED, 'M77 -4H104V71Q104 78 98 78H83Q77 78 77 71Z'], ['#a61c18', 'M101 -4H104V71Q104 75 101 77Z'], [INK, 'M81 64Q90.500 70 100 64L98.500 57H82.500Z'], [MILK, 'M79.500 74l4 2v-2l-3.500 -2zM101.500 74l-4 2v-2l3.500 -2z'],
  // the bus
  [INK, 'M32.5 46 h3 v13 h-3 zM72.5 46 h3 v13 h-3 zM32.5 90 h3 v13 h-3 zM72.5 90 h3 v13 h-3 z'], ['#d97f00', 'M31.5 37 l4 2 v5 l-4 -1.5 zM76.5 37 l-4 2 v5 l4 -1.5 z'],
  [SUN, 'M43 25 H65 Q74 25 74 35 V118 H34 V35 Q34 25 43 25 Z'], ['#d97f00', 'M70.5 27 Q74 29.5 74 35 V118 H70.5 Z'], [INK, 'M38 34 Q53 26 67.5 34 V43 Q53 39.5 38 43 Z'], ['#8fb0ff', 'M41 34.5 l6 -1.7 v5.5 l-6 0.8 z'], [MILK, 'M36.5 30.5 q1.5 -3 5 -3.5 v2 q-3 0.5 -5 3.5 zM71.5 30.5 q-1.5 -3 -5 -3.5 v2 q3 0.5 5 3.5 z'],
];
const home = (s) => HOME.replace(/-?\d*\.?\d+/g, (n) => ` ${+(n * s).toFixed(3)} `);
const hx = 52.5, hy = 66.5, hs = .82;
const res = 'android/app/src/main/res/drawable/', head = '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">\n';
writeFileSync(res + 'ic_fg.xml', head + P.map(([c, d]) => `<path android:fillColor="${c}" android:pathData="${d}"/>`).join('\n') + `\n<group android:translateX="${hx}" android:translateY="${hy}"><path android:fillColor="${INK}" android:pathData="${home(hs)}"/></group>\n</vector>\n`);
const bg = [['#39457a', 'M0 0h108v108h-108z']];
writeFileSync(res + 'ic_bg.xml', head + bg.map(([c, d]) => `<path android:fillColor="${c}" android:pathData="${d}"/>`).join('\n') + '\n</vector>\n');
const inner = [...bg, ...P].map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join('') + `<path fill="${INK}" transform="translate(${hx} ${hy})" d="${home(hs)}"/>`;
mkdirSync('brand', { recursive: true }); writeFileSync('brand/icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72">${inner}</svg>`); writeFileSync('brand/logo.svg', logo().replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
