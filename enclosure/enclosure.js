// NOMIDI enclosure, Teenage-Engineering-ish: chamfered edges, a fine split line,
// exposed screws, small debossed lowercase labels.
// Case (bottom) + top shell (front panel with openings for knobs, faders,
// 7-segment displays, LEDs and printed button caps). 4 M3 socket head cap screws
// (ISO 4762) go through top shell, PCB and case; hex nuts sit in traps in the case underside.
// Shared by the browser mock-up (mockup.js) and the STL export (export-stl.mjs).
// Units: mm. Frame: Eagle board coordinates, x = right, y = back, z = up,
// z = 0 is the underside of the case floor.

export const defaults = {
  pcbT: 1.6,          // PCB thickness
  clearance: 0.5,     // gap between PCB edge and wall
  wall: 3,            // wall thickness
  floor: 2.5,         // floor thickness
  gap: 18,            // PCB underside -> floor top (length of the old standoffs)
  chamfer: 1,         // outer edge chamfers
  ledge: 3,           // shelf under the PCB edge (nearest lead is 6.8 mm in)
  bossD: 9,           // corner screw bosses
  nutAF: 5.7,         // M3 hex nut trap, across flats (nut 5.5 + 0.2)
  nutDepth: 4,        // minimum trap depth from the case underside (nut is 2.4 thick), see screwPlan()
  postD: 6,           // support posts under the middle of the PCB (top)
  postBaseD: 11,      // (bottom, conical for printing)
  // Teensy micro-USB, right wall. Teensy hangs under the PCB on its header pins.
  teensyDrop: 2.5,    // PCB underside -> Teensy board (2.5 = soldered on plain headers, 8.5 = in sockets)
  usbW: 12, usbH: 9,  // opening for the micro-USB plug overmold
  // Ethernet kit board (PJRC), held in a cradle on the floor, jack through the right wall
  ethY: 172,          // jack centre
  ethPad: 2,          // board raised on a rim (jack pins stick out 3.15 mm below)
  ethPocket: 1.5,     // floor pocket under the board for the pins
  vents: true,        // slots in the back wall behind the Teensy
  labels: true,       // debossed "usb" / "eth" / "nomidi"
  labelDepth: 0.5,
  feetD: 12, feetDepth: 1, feetInset: 20, // recesses for stick-on rubber feet
  // top shell / front panel
  panelGap: 8.5,      // PCB top -> panel underside (7-segment displays are 8 mm tall)
  panelT: 2.5,        // panel thickness
  knobHoleD: 9,       // pot knobs pass through (knob Ø ~7.2)
  ledHoleD: 3.4,      // 3 mm LEDs shine through
  segClear: 0.3,      // around the 12.2 x 17.3 displays
  faderSlotW: 3,      // slot for the fader lever
  columnD: 8,         // screw columns pressing the PCB down at its corner holes
  screwD: 3.4, screwHeadD: 6.2, screwHeadDepth: 3.2, // M3 socket head (ISO 4762, head Ø5.5 x 3), sunk flush; length: screwPlan()
  // Omron B3F tact switches: optional press-fit caps on the 3.5 mm round actuator
  switchTop: 7.3,     // PCB top -> actuator top (MEASURE; B3F-1000 4.3, -1050 7.3, -1070 9.5)
  caps: true,         // false: actuator pokes through a small hole, no caps
  actuatorHoleD: 4.4, // panel hole without caps
  capHoleD: 6.5, capD: 6,
  capAbove: 1.5,      // cap top above the panel
  capPocketD: 3.9,    // pocket over the actuator ...
  capRibD: 3.3,       // ... with 4 crush ribs pressing on it (press fit)
  capPocketMax: 2.5,  // max. pocket depth
};

// PJRC Ethernet kit: board 27.4 x 19.1 (OSH Park), Link-PP LPJ4012AHNL jack 15.93 W x 13.30 H x 21.25 D,
// jack front overhangs the board edge by ~3 mm.
export const ETH = { boardL: 27.4, boardW: 19.1, jackW: 15.93, jackH: 13.3, jackD: 21.25, overhang: 3 };
// Teensy 4.1 on the board underside (Eagle: x 125.1..186.1, y 186.1..203.8), USB end at +x
export const TEENSY = { x0: 125, x1: 186, y0: 186, y1: 204, usbY: 194.9, usbH: 2.8 };

// Spots on the PCB underside with >= 5 mm to the nearest through-hole lead
// (checked against board.json pads by export-stl.mjs).
export const supportPosts = [[94, 108], [44, 107], [148, 105], [99, 40], [50, 40], [148, 40], [100, 156]];

export function derived(p, board) {
  const pcbBottom = p.floor + p.gap;
  const wallTop = pcbBottom + p.pcbT;
  const trayOut = p.clearance + p.wall;
  const ethBoardZ = p.floor + p.ethPad;
  const W = board?.outline.w ?? 0;
  return {
    pcbBottom, pcbTop: wallTop, wallTop, trayOut,
    outerX: W + trayOut,
    ethBoardZ, ethJackTop: ethBoardZ + p.pcbT + ETH.jackH,
    ethFront: W + p.clearance, // board front edge rests against the wall inside
    usbZ: pcbBottom - p.teensyDrop - p.pcbT - TEENSY.usbH / 2,
    panelUnder: wallTop + p.panelGap,
    panelTop: wallTop + p.panelGap + p.panelT,
  };
}

// Board outline grown by d (negative shrinks), as a CrossSection.
function grown(wasm, board, d) {
  const { w: W, h: H, r: R } = board.outline;
  const r = Math.max(R + d, 0.5);
  return wasm.CrossSection.square([W + 2 * d - 2 * r, H + 2 * d - 2 * r]).translate([r - d, r - d]).offset(r, 'Round');
}

// Convex outline extruded from z0 to z1 with a chamfer `cb` at the bottom and `ct` at the top.
function chamferedSlab(wasm, board, d, z0, z1, cb, ct) {
  const slab = (dd, za, zb) => grown(wasm, board, dd).extrude(zb - za).translate([0, 0, za]);
  return wasm.Manifold.hull([
    slab(d - cb, z0, z0 + 0.01), slab(d, z0 + cb, z1 - ct), slab(d - ct, z1 - 0.01, z1),
  ]);
}

const box = (wasm, x0, y0, z0, x1, y1, z1) => wasm.Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]);

// Text as a CrossSection (font: three.js Font), baseline-left at the origin, or centred.
function text(wasm, font, str, size, center = false) {
  const contours = [];
  for (const shape of font.generateShapes(str, size)) {
    const { shape: outer, holes } = shape.extractPoints(6);
    contours.push(outer.map((v) => [v.x, v.y]));
    for (const h of holes) contours.push(h.map((v) => [v.x, v.y]));
  }
  let cs = wasm.CrossSection.ofPolygons(contours, 'EvenOdd');
  if (center) {
    const { min, max } = cs.bounds();
    cs = cs.translate([-(min[0] + max[0]) / 2, -(min[1] + max[1]) / 2]);
  }
  return cs;
}

// Text debossed into the right wall outer face, reading left->right when looking at that side.
function rightWallLabel(wasm, font, str, size, y, z, outerX, depth) {
  return text(wasm, font, str, size, true).extrude(depth + 1)
    .rotate([90, 0, 90]) // text x -> +y, text y -> +z, extrusion -> +x
    .translate([outerX - depth, y, z]);
}

export function buildEnclosure(wasm, params, board, font) {
  const p = { ...defaults, ...params };
  const { Manifold } = wasm;
  wasm.setMinCircularAngle(4);
  wasm.setMinCircularEdgeLength(0.4);

  const W = board.outline.w;
  const c = p.clearance;
  const d = derived(p, board);
  const B = (...a) => box(wasm, ...a);

  // shell: chamfered outer minus pocket above the floor
  let body = chamferedSlab(wasm, board, d.trayOut, 0, d.wallTop, p.chamfer, 0.4) // 0.4 top chamfer = split line
    .subtract(grown(wasm, board, c).extrude(d.wallTop).translate([0, 0, p.floor]));
  const parts = [body];
  // shelf under the PCB edge
  parts.push(grown(wasm, board, c).subtract(grown(wasm, board, -p.ledge)).extrude(p.gap).translate([0, 0, p.floor]));
  for (const h of board.holes) parts.push(Manifold.cylinder(p.gap, p.bossD / 2).translate([h.x, h.y, p.floor]));
  for (const [x, y] of supportPosts) {
    parts.push(Manifold.cylinder(p.gap, p.postBaseD / 2, p.postD / 2).translate([x, y, p.floor]));
  }
  body = Manifold.union(parts);

  // Ethernet cradle: shelf removed where the module sits, then rim + side/back walls
  const ey0 = p.ethY - ETH.boardW / 2 - 0.3, ey1 = p.ethY + ETH.boardW / 2 + 0.3;
  const ex1 = d.ethFront, ex0 = ex1 - ETH.boardL - 0.3;
  body = body.subtract(B(W - p.ledge - 1, ey0 - 2, p.floor, ex1 + 0.01, ey1 + 2, d.pcbBottom + 0.01));
  const cradleTop = d.ethBoardZ + p.pcbT + 2;
  const rim = 1.2;
  body = Manifold.union([
    body,
    B(ex0 - 2, ey0 - 2, p.floor - 0.01, ex1, ey1 + 2, cradleTop).subtract(B(ex0, ey0, p.floor, ex1 + 1, ey1, cradleTop + 1)),
    B(ex0, ey0, p.floor - 0.01, ex1, ey1, d.ethBoardZ).subtract(B(ex0 + rim, ey0 + rim, p.floor - 1, ex1 - rim, ey1 - rim, d.ethBoardZ + 1)),
  ]);

  const cuts = [];
  for (const h of board.holes) {
    cuts.push(Manifold.cylinder(d.pcbBottom + 2, p.screwD / 2).translate([h.x, h.y, -1]));
    cuts.push(wasm.CrossSection.circle(p.nutAF / Math.sqrt(3), 6).extrude(screwPlan(p, board).nutDepth + 0.01).translate([h.x, h.y, -0.01]));
  }
  // floor pocket for the jack pins
  cuts.push(B(ex0 + rim, ey0 + rim, p.floor - p.ethPocket, ex1 - rim, ey1 - rim, p.floor + 0.01));
  // jack opening: open to the top, so the module drops in from above
  const jackZ0 = d.ethBoardZ + p.pcbT;
  cuts.push(B(ex1 - 0.01, p.ethY - ETH.jackW / 2 - 0.25, jackZ0 - 0.3, d.outerX + 1, p.ethY + ETH.jackW / 2 + 0.25, d.wallTop + 1));
  // micro-USB plug opening (through shelf and wall)
  cuts.push(B(W - p.ledge - 1, TEENSY.usbY - p.usbW / 2, d.usbZ - p.usbH / 2, d.outerX + 1, TEENSY.usbY + p.usbW / 2, d.usbZ + p.usbH / 2));
  if (p.vents) { // rounded vertical slots through back wall + shelf behind the Teensy
    const H = board.outline.h, r = 1.2;
    const za = p.floor + 3 + r, zb = d.pcbBottom - 3 - r, len = p.ledge + 1 + d.trayOut + 1;
    const rod = (x, z) => Manifold.cylinder(len, r, r, 24).rotate([-90, 0, 0]).translate([x, H - p.ledge - 1, z]);
    for (let x = TEENSY.x0; x <= TEENSY.x1 - 10; x += 5) {
      cuts.push(Manifold.hull([rod(x, za), rod(x, zb)]));
    }
  }
  const ins = p.feetInset;
  for (const [x, y] of [[ins, ins], [W - ins, ins], [ins, board.outline.h - ins], [W - ins, board.outline.h - ins]]) {
    cuts.push(Manifold.cylinder(p.feetDepth + 1, p.feetD / 2).translate([x, y, -1]));
  }
  if (p.labels && font) {
    const below = (zTop) => (p.chamfer + zTop) / 2; // centred between the bottom chamfer and the opening
    cuts.push(rightWallLabel(wasm, font, 'eth', 3.2, p.ethY, below(jackZ0 - 0.3), d.outerX, p.labelDepth));
    cuts.push(rightWallLabel(wasm, font, 'usb', 3.2, TEENSY.usbY, below(d.usbZ - p.usbH / 2), d.outerX, p.labelDepth));
  }
  return body.subtract(Manifold.union(cuts));
}

// M3 length for the through-bolts: longest standard length that does not stick out
// of the case bottom. The nut trap is made deep enough that the screw passes 1 mm
// beyond the nut (the nut is pulled up against the trap ceiling).
export const SCREW_LENGTHS = [16, 20, 25, 30, 35, 40, 45, 50];
export function screwPlan(params, board) {
  const p = { ...defaults, ...params };
  const d = derived(p, board);
  const seat = d.panelTop - p.screwHeadDepth;
  const fits = SCREW_LENGTHS.filter((L) => seat - L >= 0.2 && seat - L + 3.4 <= d.pcbBottom - 3);
  const length = fits.length ? Math.max(...fits) : null;
  const tip = length ? seat - length : null;
  return { grip: seat, length, tip, nutDepth: Math.max(p.nutDepth, (tip ?? 0) + 3.4) };
}

// 7-segment display body, fader travel (Alps RS60)
export const SEG = { w: 12.2, d: 17.3, h: 8 };
export const FADER_TRAVEL = 60;

// Top shell in the case frame, sitting on the case rim. Prints upside down.
export function buildTop(wasm, params, board, font) {
  const p = { ...defaults, ...params };
  const { Manifold } = wasm;
  const d = derived(p, board);
  const B = (...a) => box(wasm, ...a);
  const z0 = d.wallTop - 1, through = d.panelTop - z0 + 1;
  const hole = (x, y, dia) => Manifold.cylinder(through, dia / 2).translate([x, y, z0]);
  const elements = (pkg) => board.elements.filter((e) => e.pkg === pkg).sort((a, b) => a.x - b.x || a.y - b.y);

  const shell = chamferedSlab(wasm, board, d.trayOut, d.wallTop, d.panelTop, 0.4, p.chamfer)
    .subtract(grown(wasm, board, p.clearance).extrude(d.panelUnder - z0).translate([0, 0, z0]));
  const columns = board.holes.map((h) => Manifold.cylinder(p.panelGap + 0.01, p.columnD / 2).translate([h.x, h.y, d.wallTop]));
  const top = Manifold.union([shell, ...columns]);

  const cuts = [];
  for (const h of board.holes) {
    cuts.push(hole(h.x, h.y, p.screwD));
    cuts.push(Manifold.cylinder(p.screwHeadDepth + 1, p.screwHeadD / 2).translate([h.x, h.y, d.panelTop - p.screwHeadDepth]));
  }
  for (const e of elements('EVUF')) cuts.push(hole(e.x, e.y, p.knobHoleD));
  for (const e of elements('LED3MM')) cuts.push(hole(e.x, e.y, p.ledHoleD));
  for (const e of elements('B3F-10XX')) cuts.push(hole(e.x, e.y, p.caps ? p.capHoleD : p.actuatorHoleD));
  for (const e of elements('7SEG-13')) {
    const w = SEG.w / 2 + p.segClear, h = SEG.d / 2 + p.segClear;
    cuts.push(B(e.x - w, e.y - h, z0, e.x + w, e.y + h, d.panelTop + 1));
  }
  for (const e of elements('RS6011SP600')) { // rounded slot along the fader travel
    const end = (y) => hole(e.x, y, p.faderSlotW);
    cuts.push(Manifold.hull([end(e.y - FADER_TRAVEL / 2), end(e.y + FADER_TRAVEL / 2)]));
  }
  if (p.labels && font) {
    const deboss = (cs) => cs.extrude(p.labelDepth + 1).translate([0, 0, d.panelTop - p.labelDepth]);
    // channel numbers under the bottom button row
    elements('B3F-10XX').filter((e) => e.y < 50).forEach((e, i) => {
      cuts.push(deboss(text(wasm, font, String(i), 4, true).translate([e.x, 6])));
    });
    cuts.push(deboss(text(wasm, font, 'nomidi', 6).translate([12, 192])));
  }
  return top.subtract(Manifold.union(cuts));
}

// B3F housing is 3.5 mm tall, travel 0.25 mm: the cap stops 0.75 mm above the housing
const B3F_HOUSING = 3.5;
export function capPocket(params) {
  const p = { ...defaults, ...params };
  return Math.max(0, Math.min(p.capPocketMax, p.switchTop - B3F_HOUSING - 0.75));
}
// Does the bare actuator stand clear of the panel top?
export function capsNeeded(params) {
  const p = { ...defaults, ...params };
  return p.switchTop < p.panelGap + p.panelT + 0.5;
}

// Press-fit button cap, in print orientation (pocket on the bed). It is held by
// the 4 crush ribs only and moves freely in its 6.5 mm panel hole.
export function buildButtonCap(wasm, params) {
  const p = { ...defaults, ...params };
  const { Manifold } = wasm;
  const d = derived(p);
  const depth = capPocket(p);
  const height = d.panelTop + p.capAbove - (d.pcbTop + p.switchTop - depth);
  const ch = 0.4;
  const body = Manifold.hull([
    Manifold.cylinder(height - ch, p.capD / 2, p.capD / 2, 48),
    Manifold.cylinder(ch, p.capD / 2, p.capD / 2 - ch, 48).translate([0, 0, height - ch]),
  ]);
  const ribs = [0, 90, 180, 270].map((a) => box(wasm, p.capRibD / 2, -0.3, -0.1, p.capPocketD / 2 + 0.2, 0.3, depth + 0.1).rotate([0, 0, a]));
  const pocket = Manifold.cylinder(depth + 0.01, p.capPocketD / 2, p.capPocketD / 2, 32).translate([0, 0, -0.01])
    .subtract(Manifold.union(ribs));
  return body.subtract(pocket);
}

// z of a button cap (print orientation) when it sits on its switch
export function capZ(params) {
  const p = { ...defaults, ...params };
  return derived(p).pcbTop + p.switchTop - capPocket(p);
}

// Part flipped onto its top face for printing, resting on z = 0.
export function flipForPrint(part) {
  const flipped = part.rotate([180, 0, 0]);
  const { min } = flipped.boundingBox();
  return flipped.translate([-min[0], -min[1], -min[2]]);
}

// Binary STL from a Manifold mesh.
export function toSTL(manifold) {
  const { vertProperties: v, triVerts: t, numProp: n } = manifold.getMesh();
  const tris = t.length / 3;
  const buf = new ArrayBuffer(84 + tris * 50);
  const dv = new DataView(buf);
  new Uint8Array(buf, 0, 80).set(new TextEncoder().encode('NOMIDI (manifold-3d)'));
  dv.setUint32(80, tris, true);
  let o = 84;
  for (let i = 0; i < tris; i++) {
    const a = t[3 * i] * n, b = t[3 * i + 1] * n, cc = t[3 * i + 2] * n;
    const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2];
    const wx = v[cc] - v[a], wy = v[cc + 1] - v[a + 1], wz = v[cc + 2] - v[a + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const len = Math.hypot(nx, ny, nz) || 1;
    for (const val of [nx / len, ny / len, nz / len]) { dv.setFloat32(o, val, true); o += 4; }
    for (const idx of [a, b, cc]) {
      for (let k = 0; k < 3; k++) { dv.setFloat32(o, v[idx + k], true); o += 4; }
    }
    dv.setUint16(o, 0, true); o += 2;
  }
  return buf;
}
