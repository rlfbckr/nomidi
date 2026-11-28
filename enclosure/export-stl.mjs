// node export-stl.mjs  ->  stl/nomidi_case.stl, stl/nomidi_top.stl, stl/nomidi_button_cap.stl (press fit)
// (all in print orientation, no supports needed; print the button cap 20x)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import Module from 'manifold-3d';
import { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import {
  buildEnclosure, buildTop, buildButtonCap, capZ, capPocket, capsNeeded, flipForPrint, screwPlan, toSTL,
  defaults, derived, supportPosts, SEG,
} from './enclosure.js';

const load = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url)));
const board = load('./board.json');
const font = new Font(load('./fonts/droid_sans_mono_regular.typeface.json'));
const wasm = await Module();
wasm.setup();

// support posts must not touch through-hole leads on the PCB underside
for (const [x, y] of supportPosts) {
  const dist = Math.min(...board.pads.map(([px, py]) => Math.hypot(px - x, py - y)));
  if (dist < defaults.postD / 2 + 1.5) throw new Error(`post at ${x},${y} is ${dist.toFixed(1)} mm from a lead`);
}
const d = derived(defaults, board);
if (d.pcbBottom - d.ethJackTop < 0.5) throw new Error(`Ethernet jack top is within 0.5 mm of the PCB underside`);
if (defaults.panelGap < SEG.h + 0.3) throw new Error(`panel underside hits the 7-segment displays`);
const screw = screwPlan(defaults, board);
if (!screw.length) throw new Error(`no standard M3 length fits a ${screw.grip.toFixed(1)} mm grip`);
if (defaults.caps && capPocket(defaults) < 1) throw new Error(`buttons too low for press-fit caps (switchTop ${defaults.switchTop})`);
if (!defaults.caps && capsNeeded(defaults)) throw new Error(`caps off, but the buttons end below the panel top`);

const caseBody = buildEnclosure(wasm, {}, board, font);
const top = buildTop(wasm, {}, board, font);
const cap = buildButtonCap(wasm, {});

// fit checks in assembly position
const overlap = (a, b) => a.intersect(b).volume();
if (overlap(caseBody, top) > 0.01) throw new Error('top shell intersects the case');
for (const e of board.elements.filter((el) => el.pkg === 'B3F-10XX')) {
  if (overlap(top, cap.translate([e.x, e.y, capZ({})])) > 0.01) throw new Error(`button cap at ${e.name} rubs on the panel`);
}

mkdirSync(new URL('./stl/', import.meta.url), { recursive: true });
for (const [file, part] of [['nomidi_case.stl', caseBody], ['nomidi_top.stl', flipForPrint(top)], ['nomidi_button_cap.stl', cap]]) {
  if (part.status() !== 'NoError') throw new Error(`${file}: manifold status ${part.status()}`);
  const { min, max } = part.boundingBox();
  writeFileSync(new URL(`./stl/${file}`, import.meta.url), Buffer.from(toSTL(part)));
  console.log(`stl/${file}: ${(max[0] - min[0]).toFixed(1)} x ${(max[1] - min[1]).toFixed(1)} x ${(max[2] - min[2]).toFixed(1)} mm, ` +
    `${(part.volume() / 1000).toFixed(1)} cm³`);
}
console.log(`checks ok: case/top/caps don't intersect, jack ${(d.pcbBottom - d.ethJackTop).toFixed(1)} mm under PCB, ` +
  `panel ${(defaults.panelGap - SEG.h).toFixed(1)} mm above the displays, ` +
  `screws: 4× M3×${screw.length} socket head ISO 4762 + 4 nuts (tip ${screw.tip.toFixed(1)} mm above the bottom, nut trap ${screw.nutDepth.toFixed(1)} mm deep)`);
