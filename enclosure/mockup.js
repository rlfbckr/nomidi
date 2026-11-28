import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import GUI from 'three/addons/libs/lil-gui.module.min.js';
import Module from 'manifold-3d';
import { Font } from 'three/addons/loaders/FontLoader.js';
import {
  buildEnclosure, buildTop, buildButtonCap, capZ, capPocket, capsNeeded, flipForPrint, screwPlan, toSTL, defaults, derived, ETH,
} from './enclosure.js';

const board = await (await fetch('./board.json')).json();
const font = new Font(await (await fetch('./fonts/droid_sans_mono_regular.typeface.json')).json());
const wasm = await Module();
wasm.setup();

const W = board.outline.w, H = board.outline.h;

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.localClippingEnabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b1d21);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(-150, -250, 400);
scene.add(sun);

const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 1, 5000);
camera.up.set(0, 0, 1); // Eagle frame: z up
camera.position.set(W / 2 + 230, -260, 300);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(W / 2, H / 2, 10);
controls.update();

const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: 0x8d9096, roughness: 1 }));
ground.position.set(W / 2, H / 2, -0.05);
scene.add(ground);

const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), H / 2); // keeps y < H/2
const clipped = []; // materials that follow the cutaway toggle
const mat = (color, extra = {}) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
  clipped.push(m);
  return m;
};

// ---------- PCB mock-up (z = 0 is the PCB underside) ----------
const M = {
  pcb: mat(0x111214, { roughness: 0.4 }),
  potBody: mat(0x9a9ca0, { metalness: 0.6 }),
  fader: mat(0x9b9da3),
  faderSlot: mat(0x161616),
  btnBody: mat(0x1a1a1a),
  resistor: mat(0x3d7fc6),
  chip: mat(0x202020),
  teensy: mat(0x1f6b3a),
  metal: mat(0xc8c8c8, { metalness: 0.9, roughness: 0.3 }),
  ledOff: mat(0xf4f4f4, { roughness: 0.2 }),
  segBody: mat(0xd2d2d0),
};
const knobMat = {
  white: mat(0xf2f2f2), yellow: mat(0xf2cf1c), pink: mat(0xf0207e),
  blue: mat(0x2f6fd0), cream: mat(0xeee6cc), orange: mat(0xf08c1e), red: mat(0xe02020),
};

function boxAt(group, material, w, d, h, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, d, h), material);
  m.position.set(x, y, z + h / 2);
  group.add(m);
  return m;
}
function cylAt(group, material, r, h, x, y, z, seg = 24) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), material);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z + h / 2);
  group.add(m);
  return m;
}

// 7-segment face texture, same glyphs as the firmware's SevSeg table (bit 0 = A … bit 6 = G)
const GLYPH = { '-': 0b1000000, N: 0b0110111, o: 0b1011100, M: 0b0010101, i: 0b0000100, d: 0b1011110 };
function segTexture(ch) {
  const cv = document.createElement('canvas');
  cv.width = 120; cv.height = 170;
  const g = cv.getContext('2d');
  g.fillStyle = '#d2d2d0'; g.fillRect(0, 0, 120, 170);
  const bits = GLYPH[ch] ?? 0;
  const segs = [ // A B C D E F G as [x, y, w, h]
    [30, 18, 60, 12], [90, 28, 12, 55], [90, 92, 12, 55], [30, 145, 60, 12],
    [18, 92, 12, 55], [18, 28, 12, 55], [30, 81, 60, 12]];
  segs.forEach(([x, y, w, h], i) => {
    g.fillStyle = bits & (1 << i) ? '#ff2a2a' : '#bdbdbb';
    g.fillRect(x, y, w, h);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const actuators = []; // B3F actuator meshes, height follows params.switchTop

function buildPcb() {
  const g = new THREE.Group();
  const { w, h, r } = board.outline;
  const shape = new THREE.Shape();
  shape.moveTo(r, 0); shape.lineTo(w - r, 0); shape.absarc(w - r, r, r, -Math.PI / 2, 0);
  shape.lineTo(w, h - r); shape.absarc(w - r, h - r, r, 0, Math.PI / 2);
  shape.lineTo(r, h); shape.absarc(r, h - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(0, r); shape.absarc(r, r, r, Math.PI, Math.PI * 1.5);
  for (const hole of board.holes) {
    const p = new THREE.Path(); p.absarc(hole.x, hole.y, hole.d / 2, 0, Math.PI * 2, true); shape.holes.push(p);
  }
  g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: defaults.pcbT, bevelEnabled: false, curveSegments: 24 }), M.pcb));

  const top = defaults.pcbT;
  // channel = rank of the x position within the component's row (spacing is 16.51 mm, gap before ch 8)
  const rowXs = {};
  for (const e of board.elements) (rowXs[`${e.pkg}@${e.y}`] ??= []).push(e.x);
  for (const xs of Object.values(rowXs)) xs.sort((a, b) => a - b);
  const channelOf = (e) => rowXs[`${e.pkg}@${e.y}`].indexOf(e.x);
  const text = '--NoMidi--';
  const faderColors = ['blue', 'cream', 'yellow', 'orange', 'blue', 'cream', 'yellow', 'orange', 'red', 'red'];
  const faderPos = [0.15, 0.25, 0.35, 0.45, 0.5, 0.55, 0.65, 0.75, 0.9, 0.9];

  for (const e of board.elements) {
    const bb = board.packages[e.pkg];
    const turned = e.rot === 90 || e.rot === 270;
    const pw = bb.x1 - bb.x0, pd = bb.y1 - bb.y0;
    const [bw, bd] = turned ? [pd, pw] : [pw, pd];
    const ch = channelOf(e);
    switch (e.pkg) {
      case 'EVUF': { // pot body + knob
        const y = e.y - 0.8;
        boxAt(g, M.potBody, 11, 12.4, 7, e.x, y, top);
        const front = e.y < 160;
        const color = front ? (ch >= 8 ? 'pink' : 'yellow') : 'white';
        cylAt(g, knobMat[color], 3.6, 15, e.x, y, top + 7, 28);
        cylAt(g, M.chip, 0.7, 0.3, e.x, y + 2, top + 22, 12); // pointer dot
        break;
      }
      case 'RS6011SP600': { // fader, long axis along y
        boxAt(g, M.fader, 9, 75, 6, e.x, e.y, top);
        boxAt(g, M.faderSlot, 1.6, 62, 0.2, e.x, e.y, top + 6);
        const ky = e.y - 30 + 60 * faderPos[ch];
        const leverTop = top + defaults.panelGap + defaults.panelT + 1.5; // lever must reach above the panel
        boxAt(g, M.metal, 1.2, 1.2, leverTop - top - 6, e.x, ky, top + 6);
        boxAt(g, knobMat[faderColors[ch]], 6, 9, 6, e.x, ky, leverTop);
        break;
      }
      case '7SEG-13': {
        const faceMat = new THREE.MeshStandardMaterial({ map: segTexture(text[ch]), roughness: 0.5 });
        clipped.push(faceMat);
        const mats = [M.segBody, M.segBody, M.segBody, M.segBody, faceMat, M.segBody];
        const m = new THREE.Mesh(new THREE.BoxGeometry(12.2, 17.3, 8), mats);
        m.position.set(e.x, e.y, top + 4);
        g.add(m);
        break;
      }
      case 'B3F-10XX':
        boxAt(g, M.btnBody, 6, 6, 3.5, e.x, e.y, top);
        actuators.push(cylAt(g, M.metal, 1.75, 1, e.x, e.y, top + 3.5, 16)); // resized to switchTop in rebuildCase()
        break;
      case '0207/7': {
        const m = boxAt(g, M.resistor, turned ? 2.2 : 6.2, turned ? 6.2 : 2.2, 2.2, e.x, e.y, top + 0.3);
        m.geometry = new THREE.CapsuleGeometry(1.1, 4, 4, 10);
        m.rotation.set(0, 0, turned ? 0 : Math.PI / 2);
        m.position.z = top + 1.4;
        break;
      }
      case 'LED3MM':
        cylAt(g, M.ledOff, 1.5, 4, e.x, e.y, top, 16);
        break;
      case 'SO24W': case 'SOT23-BEC':
        boxAt(g, M.chip, Math.min(bw, 15.6) * 0.95, bd * 0.95, e.pkg === 'SO24W' ? 2.5 : 1, e.x, e.y, top);
        break;
      case 'TEENSY41': // hangs under the PCB, rebuilt for the header height in rebuildCase()
        teensyElement = e;
        break;
    }
  }
  return g;
}


// Teensy 4.1 under the PCB: its board top is `drop` below the PCB underside,
// components (chip, micro-USB at +x) face down.
let teensyElement = null;
function buildTeensy(drop) {
  const g = new THREE.Group();
  const e = teensyElement, bb = board.packages[e.pkg];
  const x0 = e.x - bb.x1, x1 = e.x - bb.x0 - 1.3; // mirrored package
  const zb = -drop - 1.6;
  boxAt(g, M.teensy, x1 - x0, 17.8, 1.6, (x0 + x1) / 2, e.y, zb);
  boxAt(g, M.chip, 14, 14, 1.2, e.x + 5, e.y, zb - 1.2);
  boxAt(g, M.metal, 5.6, 7.6, 2.8, x1 - 2.8 + 0.8, e.y, zb - 2.8); // micro USB at +x
  for (const dy of [-7.6, 7.6]) boxAt(g, M.btnBody, x1 - x0 - 4, 2.5, drop, (x0 + x1) / 2, e.y + dy, -drop); // headers
  return g;
}

// PJRC Ethernet kit, local origin = board front edge centre, board underside
function buildEthernet() {
  const g = new THREE.Group();
  boxAt(g, M.teensy, ETH.boardL, ETH.boardW, 1.6, -ETH.boardL / 2, 0, 0);
  boxAt(g, M.metal, ETH.jackD, ETH.jackW, ETH.jackH, ETH.overhang - ETH.jackD / 2, 0, 1.6);
  boxAt(g, M.chip, 0.2, 11.6, 8, ETH.overhang + 0.05, 0, 1.6 + 1.5); // plug hole
  boxAt(g, mat(0x30ff60, { emissive: 0x20c040 }), 0.3, 2.5, 1.6, ETH.overhang + 0.1, -5.5, 1.6 + 0.8);
  boxAt(g, mat(0xffb020, { emissive: 0xc08010 }), 0.3, 2.5, 1.6, ETH.overhang + 0.1, 5.5, 1.6 + 0.8);
  boxAt(g, M.btnBody, 4.5, 6.5, 6, -23, 3.2, 1.6); // ribbon socket
  return g;
}

const pcb = buildPcb();
let teensy = buildTeensy(defaults.teensyDrop);
pcb.add(teensy);
const ethernet = buildEthernet();
scene.add(pcb, ethernet);

// ---------- case, top shell, button caps ----------
const params = {
  ...defaults, showPcb: true, explode: 0, cutaway: false, color: '#cfd0cb', caseOpacity: 1,
  showTop: true, topLift: 0, topOpacity: 1, topColor: '#d6d7d2', capColor: '#ff5a1f', capColor2: '#8c8e8a',
  showScrews: true, screwLift: 0,
};
const caseMat = mat(params.color, { roughness: 0.75, transparent: true });
const topMat = mat(params.topColor, { roughness: 0.7, transparent: true });
const capMat = mat(params.capColor, { roughness: 0.5 });
const capMat2 = mat(params.capColor2, { roughness: 0.5 });
const screwMat = mat(0xb9bcc0, { metalness: 0.9, roughness: 0.3 });
const socketMat = mat(0x222222);
const caseMesh = new THREE.Mesh(new THREE.BufferGeometry(), caseMat);
const topGroup = new THREE.Group(); // top shell + press-fit button caps
const topMesh = new THREE.Mesh(new THREE.BufferGeometry(), topMat);
topGroup.add(topMesh);
const screwGroup = new THREE.Group(); // M3 button-head screws, in case coordinates
const nutGroup = new THREE.Group();   // M3 nuts in the traps under the case
scene.add(caseMesh, topGroup, screwGroup, nutGroup);
let caseManifold = null, topManifold = null, capManifold = null;
let topExtras = [];
const info = document.getElementById('info');

// ISO 4762 M3: head Ø5.5 x 3 with a 2.5 mm hex socket; DIN 934 M3 nut: 5.5 AF x 2.4
function buildScrews(d) {
  for (const g of [screwGroup, nutGroup]) {
    for (const o of [...g.children]) { g.remove(o); o.geometry.dispose(); }
  }
  const plan = screwPlan(params, board);
  const L = plan.length ?? 25;
  const seat = d.panelTop - params.screwHeadDepth;
  for (const h of board.holes) {
    cylAt(screwGroup, screwMat, 1.5, L, h.x, h.y, seat - L, 20);       // shaft
    const head = cylAt(screwGroup, screwMat, 2.75, 3, h.x, h.y, seat, 32);
    head.geometry = new THREE.CylinderGeometry(2.55, 2.75, 3, 32);      // cylinder head, chamfered top edge
    cylAt(screwGroup, socketMat, 2.5 / Math.sqrt(3), 0.05, h.x, h.y, seat + 3, 6); // hex socket
    cylAt(nutGroup, screwMat, 5.5 / Math.sqrt(3), 2.4, h.x, h.y, plan.nutDepth - 2.4, 6);
  }
}

function toGeometry(manifold) {
  const { vertProperties, triVerts, numProp } = manifold.getMesh();
  const pos = new Float32Array(vertProperties.length / numProp * 3);
  for (let i = 0, j = 0; i < vertProperties.length; i += numProp, j += 3) pos.set(vertProperties.subarray(i, i + 3), j);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(triVerts, 1));
  return toCreasedNormals(geo, Math.PI / 6);
}

const dims = (m) => {
  const { min, max } = m.boundingBox();
  return `${(max[0] - min[0]).toFixed(1)} × ${(max[1] - min[1]).toFixed(1)} × ${(max[2] - min[2]).toFixed(1)} mm`;
};

function rebuildCase() {
  const caseParams = Object.fromEntries(Object.keys(defaults).map((k) => [k, params[k]]));
  const t0 = performance.now();
  for (const m of [caseManifold, topManifold, capManifold]) m?.delete();
  caseManifold = buildEnclosure(wasm, caseParams, board, font);
  topManifold = buildTop(wasm, caseParams, board, font);
  capManifold = buildButtonCap(wasm, caseParams);
  for (const [mesh, m] of [[caseMesh, caseManifold], [topMesh, topManifold]]) {
    mesh.geometry.dispose();
    mesh.geometry = toGeometry(m);
  }
  // button caps sitting on their switches, M3 button-head screws in the counterbores
  for (const o of topExtras) { topGroup.remove(o); o.geometry?.dispose(); }
  topExtras = [];
  const d = derived(params, board);
  const capGeo = toGeometry(capManifold);
  if (params.caps) {
    for (const e of board.elements.filter((el) => el.pkg === 'B3F-10XX')) {
      const m = new THREE.Mesh(capGeo, e.y < 50 ? capMat : capMat2);
      m.position.set(e.x, e.y, capZ(caseParams));
      topExtras.push(m);
    }
  }
  const actH = params.switchTop - 3.5;
  for (const a of actuators) {
    a.geometry.dispose();
    a.geometry = new THREE.CylinderGeometry(1.75, 1.75, actH, 16);
    a.position.z = defaults.pcbT + 3.5 + actH / 2;
  }
  buildScrews(d);
  topGroup.add(...topExtras);
  pcb.remove(teensy);
  teensy = buildTeensy(params.teensyDrop);
  pcb.add(teensy);
  const jackGap = d.pcbBottom - d.ethJackTop;
  const btn = params.switchTop - (params.panelGap + params.panelT);
  const btnInfo = params.caps
    ? (capPocket(caseParams) < 1 ? '⚠ buttons too low for press-fit caps' : `press-fit caps ${dims(capManifold)} ×20`)
    : (capsNeeded(caseParams) ? `⚠ no caps, but buttons end ${(-btn).toFixed(1)} mm below the panel top` : `no caps, buttons ${btn.toFixed(1)} mm above the panel`);
  info.textContent =
    `case ${dims(caseManifold)}   top ${dims(topManifold)}   ${btnInfo}   (${(performance.now() - t0).toFixed(0)} ms)\n` +
    (jackGap < 0.5 ? `⚠ ethernet jack hits the PCB (${jackGap.toFixed(1)} mm) – raise "PCB height above floor"\n` : '') +
    `4× M3×${screwPlan(caseParams, board).length ?? '?'} socket head (ISO 4762) through top + PCB + case, nuts in the bottom · top prints upside down · drag to orbit, scroll to zoom`;
  placeParts();
}

function placeParts() {
  const d = derived(params, board);
  pcb.position.z = d.pcbBottom + params.explode;
  ethernet.position.set(d.ethFront, params.ethY, d.ethBoardZ);
  pcb.visible = ethernet.visible = params.showPcb;
  caseMat.color.set(params.color);
  caseMat.opacity = params.caseOpacity;
  caseMat.depthWrite = params.caseOpacity >= 1;
  topGroup.visible = params.showTop;
  topGroup.position.z = params.explode + params.topLift;
  screwGroup.visible = nutGroup.visible = params.showScrews;
  screwGroup.position.z = params.explode + params.topLift + params.screwLift;
  nutGroup.position.z = -params.screwLift;
  topMat.color.set(params.topColor);
  topMat.opacity = params.topOpacity;
  topMat.depthWrite = params.topOpacity >= 1;
  capMat.color.set(params.capColor);
  capMat2.color.set(params.capColor2);
  for (const m of clipped) m.clippingPlanes = params.cutaway ? [cutPlane] : [];
}

function download(name, manifold) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([toSTL(manifold)], { type: 'model/stl' }));
  a.download = name;
  a.click();
}

const gui = new GUI({ title: 'NOMIDI enclosure' });
const view = gui.addFolder('View');
view.add(params, 'showPcb').name('show PCB').onChange(placeParts);
view.add(params, 'explode', 0, 80, 1).name('lift PCB + top').onChange(placeParts);
view.add(params, 'showTop').name('show top').onChange(placeParts);
view.add(params, 'topLift', 0, 80, 1).name('lift top').onChange(placeParts);
view.add(params, 'topOpacity', 0.1, 1, 0.05).name('top opacity').onChange(placeParts);
view.add(params, 'cutaway').name('cut in half').onChange(placeParts);
view.add(params, 'showScrews').name('show screws + nuts').onChange(placeParts);
view.add(params, 'screwLift', 0, 60, 1).name('pull screws out').onChange(placeParts);
view.add(params, 'caseOpacity', 0.1, 1, 0.05).name('case opacity').onChange(placeParts);
view.addColor(params, 'color').name('case color').onChange(placeParts);
view.addColor(params, 'topColor').name('top color').onChange(placeParts);
view.addColor(params, 'capColor').name('caps bottom row').onChange(placeParts);
view.addColor(params, 'capColor2').name('caps top row').onChange(placeParts);
const geom = gui.addFolder('Case');
geom.add(params, 'gap', 15, 30, 0.5).name('PCB height above floor');
geom.add(params, 'teensyDrop', 2.5, 12, 0.5).name('Teensy below PCB');
geom.add(params, 'ethY', 160, 175, 0.5).name('ethernet position y');
geom.add(params, 'wall', 2, 6, 0.5);
geom.add(params, 'floor', 1.5, 5, 0.5);
geom.add(params, 'chamfer', 0, 2, 0.25);
geom.add(params, 'clearance', 0.2, 1.5, 0.1);
geom.add(params, 'nutAF', 5.4, 6.2, 0.05).name('nut trap (across flats)');
geom.add(params, 'vents');
geom.add(params, 'labels');
geom.onFinishChange(rebuildCase);
const topF = gui.addFolder('Top + caps');
topF.add(params, 'panelGap', 8.3, 15, 0.1).name('panel above PCB');
topF.add(params, 'panelT', 1.5, 4, 0.25).name('panel thickness');
topF.add(params, 'knobHoleD', 7.5, 14, 0.5).name('knob hole Ø');
topF.add(params, 'faderSlotW', 2, 6, 0.25).name('fader slot width');
topF.add(params, 'ledHoleD', 3, 5.5, 0.1).name('LED hole Ø');
topF.add(params, 'switchTop', 4.3, 14, 0.1).name('button height above PCB');
topF.add(params, 'caps').name('press-fit caps');
topF.add(params, 'capAbove', 0.5, 5, 0.25).name('cap above panel');
topF.onFinishChange(rebuildCase);
gui.add({ c: () => download('nomidi_case.stl', caseManifold) }, 'c').name('⬇ case STL');
gui.add({ c: () => download('nomidi_top.stl', flipForPrint(topManifold)) }, 'c').name('⬇ top STL (print orientation)');
gui.add({ c: () => download('nomidi_button_cap.stl', capManifold) }, 'c').name('⬇ press-fit button cap STL (print 20×)');

rebuildCase();
window.nomidi = { params, rebuildCase, placeParts, camera, controls };

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
