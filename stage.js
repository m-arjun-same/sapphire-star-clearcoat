/* Sapphire Star — Three.js stage (own code, built to the Clearcoat spec in
   ~/workspace/learning/clearcoat-lumette-engine.md).
   One fixed WebGL scene behind a 1300vh film. Scroll is converted by main.js into a
   paced, lerped progress value; every stage state below is a window function of it,
   exactly as the reference derives its state. Camera rides the reference's own
   14-keyframe landscape/portrait tracks with its cubic-bezier segment easing. */
import * as THREE from "three";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { MeshoptDecoder } from "./vendor/MeshoptDecoder.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

const loadEv = p => dispatchEvent(new CustomEvent("ss-load", { detail: p }));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const prog = (a, b, x) => clamp((x - a) / (b - a));
function bezEase(x) { /* reference segment easing: cubic bezier (.65,.35) solved by Newton steps */
  x = clamp(x); let t = x;
  for (let n = 0; n < 6; n++) { const num = 3 * (1 - t) * (1 - t) * t * .65 + 3 * (1 - t) * t * t * .35 + t * t * t - x, den = 3 * (1 - t) * (1 - t) * .65 + 6 * (1 - t) * t * (.35 - .65) + 3 * t * .65; if (Math.abs(den) < 1e-6) break; t = clamp(t - num / den); }
  return 3 * (1 - t) * t * t + t * t * t;
}
const GLOSS = [[0,38],[.13,38],[.3,41],[.44,52],[.47,52],[.6,91],[.75,94],[1,94]];
const trackVal = (p, tab) => { if (p <= tab[0][0]) return tab[0][1]; for (let i = 1; i < tab.length; i++) if (p <= tab[i][0]) { const [a,b] = tab[i-1], [c,d] = tab[i]; return lerp(b, d, (p - a) / (c - a || 1)); } return tab[tab.length-1][1]; };

const CAM_L = [[0,[5.4,1.15,6.6],[0,.62,0]],[.11,[4.6,1,5.6],[0,.6,0]],[.17,[7.4,1.5,.9],[0,.62,.2]],[.28,[7,1.7,-.6],[0,.6,-.1]],[.36,[3.9,3.4,5.2],[0,.7,.5]],[.43,[3.6,3,4.8],[0,.66,.3]],[.5,[3.1,.95,2.6],[.9,.72,.6]],[.6,[2.9,.9,.2],[.9,.7,-.6]],[.66,[3.6,2.4,5],[0,.72,.8]],[.74,[-3.4,2.1,5.2],[0,.72,.8]],[.8,[1.4,1.7,4.3],[-.55,.8,1.2]],[.88,[-.4,1.55,4.1],[-1.2,.8,.9]],[.94,[-5,.95,5.8],[0,.6,0]],[1,[-5.6,1,6.4],[0,.6,-.1]]];
const CAM_P = [[0,[7,1.55,8.9],[0,.72,0]],[.11,[6.36,1.39,8.06],[0,.7,0]],[.17,[8.8,2.1,3.6],[0,.7,.2]],[.28,[8.4,2.3,-2.6],[0,.7,-.1]],[.36,[5,4.6,6.8],[0,.7,.5]],[.43,[4.6,4.1,6.2],[0,.7,.3]],[.5,[4.4,1.2,3.4],[.9,.72,.4]],[.6,[4.2,1.1,.4],[.9,.7,-.6]],[.66,[5.2,3.2,6.8],[0,.72,.6]],[.74,[-5,2.8,7],[0,.72,.6]],[.8,[1.5,3.4,6],[.1,.55,1]],[.88,[-1.3,3.2,5.8],[-.2,.5,.8]],[.94,[-7,1.44,8.48],[0,.7,0]],[1,[-7.63,1.55,9.12],[0,.7,-.1]]];
function camAt(p, tab) { let r = 1; while (r < tab.length - 1 && p > tab[r][0]) r++; const [pa, ca, ta] = tab[r-1], [pb, cb, tb] = tab[r], u = bezEase(prog(pa, pb, p));
  return { cam: ca.map((v, i) => lerp(v, cb[i], u)), tgt: ta.map((v, i) => lerp(v, tb[i], u)) }; }

const MOODS = {
  dark:  { bg:"#060607", tube:"#FFFFFF", tubeI:2.2, fill:"#3A3A40", fillI:1.1, floor:"#040405", refl:.42 },
  red:   { bg:"#120002", tube:"#FF1424", tubeI:2.6, fill:"#5A0008", fillI:.9,  floor:"#0A0001", refl:.6 },
  flood: { bg:"#ECEBE8", tube:"#FFFFFF", tubeI:2.4, fill:"#FFFFFF", fillI:1.6, floor:"#D2D1CE", refl:.22 },
  blood: { bg:"#5A0007", tube:"#FFD9DC", tubeI:2.2, fill:"#C0000E", fillI:1.2, floor:"#1A0002", refl:.45 } };
const ACT_MOODS = ["dark","red","flood","dark","blood","dark","dark"];
for (const k in MOODS) { const m = MOODS[k]; m.bgC = new THREE.Color(m.bg); m.tubeC = new THREE.Color(m.tube); m.fillC = new THREE.Color(m.fill); m.floorC = new THREE.Color(m.floor); }
const ACT_START = [0,.13,.30,.44,.61,.75,.89];

/* derived state — the reference's window functions, re-implemented */
function derive(p) {
  const n = {};
  n.foamApply = bezEase(prog(.155, .245, p));
  n.foam = n.foamApply * (1 - ss(.315, .425, p));
  n.spray = (p > .15 && p < .25) || (p > .31 && p < .43) ? 1 : 0;
  n.rinseSpray = (p > .31 && p < .43) ? 1 : 0;
  n.wet = ss(.31, .35, p) * (1 - ss(.445, .49, p));
  n.correct = prog(.475, .592, p);
  n.barZ = lerp(2.9, -2.9, n.correct);
  n.bar = ss(.455, .475, p) * (1 - ss(.592, .61, p));
  n.coatSweep = prog(.635, .725, p);
  n.coatFlash = ss(.625, .645, p) * (1 - ss(.72, .745, p));
  n.gloss = trackVal(p, GLOSS);
  n.rain = ss(.765, .79, p) * (1 - ss(.87, .895, p));
  n.beads = ss(.775, .83, p) * (1 - ss(.9, .935, p));
  n.headline = clamp(1 - ss(.05, .11, p) + ss(.905, .95, p));
  const u = ss(.882, .892, p), d = ss(.897, .93, p), f = ss(.925, .955, p);
  n.drl = Math.max(p < .892 ? 1 - u : d, f);
  n.dirt = (1 - ss(.30, .44, p) * .6) * (1 - n.correct * .85);
  n.swirl = 1 - n.correct;
  let act = 0; for (let i = 0; i < ACT_START.length; i++) if (p >= ACT_START[i]) act = i;
  n.mood = MOODS[ACT_MOODS[act]];
  const { cam, tgt } = camAt(p, innerWidth / innerHeight < .9 ? CAM_P : CAM_L);
  const lw = ss(.462, .49, p) * (1 - ss(.585, .615, p)); /* correction close-up blend */
  if (lw > 0) { const bc = [3.3, .92, n.barZ + 1.45], bt = [1, .72, n.barZ - .7];
    for (let i = 0; i < 3; i++) { cam[i] = lerp(cam[i], bc[i], lw); tgt[i] = lerp(tgt[i], bt[i], lw); } }
  n.cam = cam; n.tgt = tgt;
  return n;
}

/* ---------- scene ---------- */
const holder = document.getElementById("stage");
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); }
catch (e) { fallback(); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.AGXFilmicToneMapping ?? THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
holder.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color("#060607");
const camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;

const fill = new THREE.DirectionalLight("#3A3A40", 1.1); fill.position.set(4, 6, 3); scene.add(fill);
const ceilLight = new THREE.PointLight("#ffffff", 60, 30, 1.6); ceilLight.position.set(0, 3.4, 0); scene.add(ceilLight);
scene.add(new THREE.AmbientLight("#ffffff", .25));

const floorMat = new THREE.MeshStandardMaterial({ color: "#040405", roughness: .38, metalness: .35, envMapIntensity: .5 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), floorMat);
floor.rotation.x = -Math.PI / 2; scene.add(floor);

/* hex tube ceiling — canvas-drawn hex grid, tinted by the mood's tube colour */
function hexTexture() { const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, 512, 512); g.strokeStyle = "#fff"; g.lineWidth = 10;
  const r = 64, w = Math.sqrt(3) * r;
  for (let row = 0; row < 6; row++) for (let col = 0; col < 6; col++) { const cx = col * w + (row % 2 ? w / 2 : 0), cy = row * 1.5 * r;
    g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 4); return t; }
const ceilMat = new THREE.MeshBasicMaterial({ map: hexTexture(), color: "#ffffff" });
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(13, 17), ceilMat);
ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.5; scene.add(ceil);
const backWall = new THREE.Mesh(new THREE.PlaneGeometry(60, 12), new THREE.MeshStandardMaterial({ color: "#060607", roughness: .95 }));
backWall.position.set(0, 4, -9); scene.add(backWall);

/* 3D headline — canvas texture plane behind the car */
const headCanvas = document.createElement("canvas"); headCanvas.width = 2048; headCanvas.height = 300;
const headMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, depthWrite: false });
const headline = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 1.83), headMat);
headline.position.set(0, 1.05, -7.5); scene.add(headline);
function paintHeadline() { const g = headCanvas.getContext("2d"); g.clearRect(0, 0, 2048, 300);
  g.font = "900 235px Archivo, 'Arial Black', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#F4F3F0";
  try { g.letterSpacing = "-4px"; } catch (e) {}
  g.fillText("SAPPHIRE", 1024, 158);
  headMat.map = new THREE.CanvasTexture(headCanvas); headMat.map.colorSpace = THREE.SRGBColorSpace; headMat.needsUpdate = true; }
if (document.fonts?.ready) document.fonts.ready.then(paintHeadline); paintHeadline();

const dotTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30); grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(.7, "rgba(255,255,255,.85)"); grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();

/* hull-surface point clouds (foam / beads) on the reference ellipsoid */
function hullPoints(count, upperOnly) { const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1), y = Math.cos(v);
    if (upperOnly && y < -.25) { i--; continue; }
    const s = Math.sin(v); pos[i*3] = .98 * s * Math.cos(u); pos[i*3+1] = .54 + .58 * y; pos[i*3+2] = 2.4 * s * Math.sin(u); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); return geo; }
const foamMat = new THREE.PointsMaterial({ color: "#FF8FC0", size: .1, map: dotTex, transparent: true, opacity: 0, depthWrite: false });
const foamPts = new THREE.Points(hullPoints(matchMedia("(pointer: coarse)").matches ? 1000 : 1700, true), foamMat); scene.add(foamPts);
const foamShellMat = new THREE.MeshStandardMaterial({ color: "#FF5FA8", roughness: 1, transparent: true, opacity: 0, depthWrite: false });
const foamShell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), foamShellMat);
foamShell.scale.set(1.0, .6, 2.44); foamShell.position.y = .53; scene.add(foamShell);
const beadMat = new THREE.PointsMaterial({ color: "#DCEEFF", size: .035, map: dotTex, transparent: true, opacity: 0, depthWrite: false });
const beadPts = new THREE.Points(hullPoints(600, true), beadMat); scene.add(beadPts);

/* spray + rain */
function makeRain(count, area, size, color) { const pos = new Float32Array(count * 3), spd = new Float32Array(count);
  for (let i = 0; i < count; i++) { pos[i*3] = (Math.random() * 2 - 1) * area[0]; pos[i*3+1] = Math.random() * 4.2; pos[i*3+2] = (Math.random() * 2 - 1) * area[1]; spd[i] = .5 + Math.random(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color, size, map: dotTex, transparent: true, opacity: 0, depthWrite: false });
  const pts = new THREE.Points(geo, mat); pts.userData = { spd, count }; scene.add(pts); return pts; }
const rainPts = makeRain(matchMedia("(pointer: coarse)").matches ? 500 : 900, [3.2, 4.2], .045, "#BFD8E8");
const sprayPts = makeRain(700, [1, 1], .05, "#FFC4DE");
sprayPts.geometry.attributes.position.array.forEach((_, i, a) => { a[i] = 0; });

/* inspection light bar for the correction act */
const barMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
const bar = new THREE.Mesh(new THREE.BoxGeometry(.06, 2.2, .06), barMat);
bar.position.set(1.6, 1.1, 2.9); bar.visible = false; scene.add(bar);
const barLight = new THREE.PointLight("#ffffff", 0, 8, 1.8); scene.add(barLight);

/* ---------- car ---------- */
let paintMat = null, lampMat = null, carGroup = null, mirrorGroup = null; const mirrorMats = [];
const paintBase = new THREE.Color("#A1000B"), dirtCol = new THREE.Color("#5B5047");
const noiseTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
  g.fillStyle = "#808080"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(${Math.random() > .5 ? 255 : 0},${Math.random() > .5 ? 255 : 0},${Math.random() > .5 ? 255 : 0},.05)`; g.beginPath(); const x = Math.random() * 256, y = Math.random() * 256; g.arc(x, y, 4 + Math.random() * 22, 0, Math.PI * 2); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();

loadEv(.15);
const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
gltfLoader.load("models/mclaren-p1-gtr.glb", gltf => {
  /* McLaren P1 GTR (CC Attribution — OUTPISTON via Get3DModels). Rotate first, then
     measure, then centre — measuring before rotating displaced the old car off-frame. */
  const inner = gltf.scene;
  let box = new THREE.Box3().setFromObject(inner), size = box.getSize(new THREE.Vector3());
  if (size.x > size.z) inner.rotation.y = Math.PI / 2; /* length onto Z, per spec dims */
  carGroup = new THREE.Group(); carGroup.add(inner);
  box = new THREE.Box3().setFromObject(carGroup); size = box.getSize(new THREE.Vector3());
  const k = 4.97 / Math.max(size.x, size.z); carGroup.scale.setScalar(k);
  box = new THREE.Box3().setFromObject(carGroup); const cen = box.getCenter(new THREE.Vector3());
  carGroup.position.sub(new THREE.Vector3(cen.x, box.min.y, cen.z));
  carGroup.traverse(o => { if (!o.isMesh) return; const m = o.material; if (!m) return;
    if (m.name === "Vehicle_Exterior_mm_ext") { m.map = null; m.color = new THREE.Color("#A1000B"); m.clearcoat = 1; m.clearcoatRoughness = .02; m.metalness = .05; m.roughness = .5; m.envMapIntensity = 1.15; m.bumpMap = noiseTex; m.bumpScale = .6; m.needsUpdate = true; paintMat = m; }
    if (m.name === "Vehicle_Exterior_mm_lights") { m.emissive = new THREE.Color("#FFE53D"); lampMat = m; }
  });
  scene.add(carGroup);
  mirrorGroup = new THREE.Group();
  mirrorGroup.add(carGroup.clone(true));
  mirrorGroup.scale.y = -1; /* reflect the whole world transform through the floor plane */
  mirrorGroup.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = .16; o.material.depthWrite = false; mirrorMats.push(o.material); } });
  scene.add(mirrorGroup);
  loadEv(.8);
  loadEv(1);
  dispatchEvent(new Event("ss-ready"));
  setTimeout(captures, 900); /* BA stills are stage self-captures — taken in idle time, never blocking the reveal */
}, xhr => { if (xhr.total) loadEv(.15 + .6 * xhr.loaded / xhr.total); }, () => fallback());

/* BA captures — rendered from the stage itself, like the reference */
function captures() {
  const grab = p => { apply(derive(p), 0); camera.position.set(2.3, .95, 2.3); camera.lookAt(.3, .58, .1); renderer.render(scene, camera);
    const c = document.createElement("canvas"); c.width = 960; c.height = 540;
    c.getContext("2d").drawImage(renderer.domElement, 0, 0, 960, 540); return c.toDataURL("image/jpeg", .82); };
  const before = grab(.46), after = grab(.68);
  dispatchEvent(new CustomEvent("ss-captures", { detail: { before, after } }));
}
function fallback() { /* stage failed: still page, BA from the garage's own detailing photo */
  dispatchEvent(new CustomEvent("ss-captures", { detail: { before: "https://www.sapphirestarauto.com/assets/svc-detailing-sapphire-star.jpg", after: "https://www.sapphirestarauto.com/assets/svc-detailing-sapphire-star.jpg" } }));
  dispatchEvent(new Event("ss-ready"));
}

/* ---------- per-frame apply ---------- */
const cur = { bg: new THREE.Color("#060607"), floor: new THREE.Color("#040405"), tube: new THREE.Color("#fff"), fill: new THREE.Color("#3A3A40") };
const tmpC = new THREE.Color();
let lastMood = null;
function apply(n, dt) {
  camera.position.set(...n.cam); camera.lookAt(...n.tgt);
  cur.bg.lerp(n.mood.bgC, .06); scene.background.copy(cur.bg); backWall.material.color.copy(cur.bg);
  cur.floor.lerp(n.mood.floorC, .06); floorMat.color.copy(cur.floor);
  floorMat.envMapIntensity = .2 + n.mood.refl * .8;
  cur.tube.lerp(n.mood.tubeC, .08);
  ceilMat.color.copy(cur.tube).multiplyScalar(.55 + n.coatFlash * .8);
  ceilLight.color.copy(cur.tube); ceilLight.intensity = 12 * n.mood.tubeI / 2.2;
  cur.fill.lerp(n.mood.fillC, .06); fill.color.copy(cur.fill); fill.intensity = n.mood.fillI;
  headMat.opacity = n.headline * .92;
  { /* backdrop: always centred behind the car on the camera axis, like the reference */
    const dx = -camera.position.x, dz = -camera.position.z, len = Math.hypot(dx, dz) || 1;
    headline.position.set(dx / len * 8.6, innerWidth / innerHeight < .9 ? 1.9 : 1.15, dz / len * 8.6);
    headline.lookAt(camera.position.x, headline.position.y, camera.position.z); }
  if (paintMat) {
    paintMat.color.copy(paintBase).lerp(dirtCol, n.dirt * .2);
    const glossT = (n.gloss - 38) / 56;
    paintMat.roughness = lerp(.42, .06, glossT) * (1 - n.wet * .45);
    paintMat.bumpScale = n.swirl * .5;
    paintMat.envMapIntensity = 1.15 + n.wet * .5 + n.coatFlash * 1.2;
  }
  if (lampMat) lampMat.emissiveIntensity = 5 * n.drl;
  if (mirrorGroup && n.mood !== lastMood) { lastMood = n.mood; const op = .16 * n.mood.refl / .42; for (const m of mirrorMats) m.opacity = op; }
  foamMat.opacity = n.foam * .95;
  foamMat.color.set(n.rinseSpray ? "#FFFFFF" : "#FF8FC0");
  foamShellMat.opacity = n.foam * .26;
  foamShellMat.color.set(n.rinseSpray ? "#F4F3F0" : "#FF5FA8");
  beadMat.opacity = n.beads * .9;
  /* rain fall */
  rainPts.material.opacity = n.rain * .75;
  if (n.rain > 0) { const a = rainPts.geometry.attributes.position, s = rainPts.userData.spd;
    for (let i = 0; i < rainPts.userData.count; i++) { a.array[i*3+1] -= dt * 3.2 * s[i]; if (a.array[i*3+1] < 0) a.array[i*3+1] = 4.2; } a.needsUpdate = true; }
  /* spray from the foam lance nozzle [3.4,1.35,3.6] toward the car */
  sprayPts.material.opacity = n.spray * .8;
  sprayPts.material.color.set(n.rinseSpray ? "#EAF4FF" : "#FFC4DE");
  if (n.spray) { const a = sprayPts.geometry.attributes.position;
    for (let i = 0; i < sprayPts.userData.count; i++) { let x = a.array[i*3], y = a.array[i*3+1], z = a.array[i*3+2];
      if (y === 0 && x === 0) { x = 3.4; y = 1.35; z = 3.6; }
      x += (-x) * dt * 2.4 + (Math.random() - .5) * .05; y += (.6 - y) * dt * 2.4 + (Math.random() - .5) * .05; z += (-z) * dt * 2.4 + (Math.random() - .5) * .05;
      if (Math.abs(x) < .9 && Math.abs(z) < 2.2) { x = 3.4; y = 1.35; z = 3.6; }
      a.array[i*3] = x; a.array[i*3+1] = y; a.array[i*3+2] = z; } a.needsUpdate = true; }
  bar.visible = n.bar > .01; bar.position.z = n.barZ; barMat.color.setScalar(1).multiplyScalar(n.bar * 2);
  barLight.intensity = n.bar * 30; barLight.position.set(1.6, 1.2, n.barZ);
}

function resize() { renderer.setSize(innerWidth, innerHeight);
  camera.fov = innerWidth / innerHeight < .9 ? 40 : 30; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();
let lastT = performance.now(), curP = 0;
if (window.SS) window.SS.registerStage(p => { curP = p; });
/* Quality tiers, as the kits do it: adaptive pixel ratio — if fps stays under 45 the
   DPR steps down (and the floor-mirror clone is dropped at the lowest tier); it steps
   back up when the device has headroom. The design never changes, only the cost. */
const DPR_STEPS = [Math.min(devicePixelRatio || 1, 2), 1.5, 1.25, 1];
let dprTier = matchMedia("(pointer: coarse)").matches ? 1 : 0, fpsFrames = 0, fpsTime = 0;
renderer.setPixelRatio(DPR_STEPS[0]);
(function loop(now) { const dt = Math.min(.05, (now - lastT) / 1000); lastT = now;
  requestAnimationFrame(loop);
  if (document.hidden || (window.SS && window.SS.filmVisible === false)) return; /* after-film sections scroll natively — no WebGL cost */
  apply(derive(curP), dt); renderer.render(scene, camera);
  fpsFrames++; fpsTime += dt;
  if (fpsTime >= 2) { const fps = fpsFrames / fpsTime; fpsFrames = 0; fpsTime = 0;
    if (fps < 45 && dprTier < DPR_STEPS.length - 1) { dprTier++; renderer.setPixelRatio(DPR_STEPS[dprTier]); if (mirrorGroup) mirrorGroup.visible = dprTier < DPR_STEPS.length - 1; }
    else if (fps > 57 && dprTier > 0) { dprTier--; renderer.setPixelRatio(DPR_STEPS[dprTier]); if (mirrorGroup) mirrorGroup.visible = true; } }
})(lastT);
