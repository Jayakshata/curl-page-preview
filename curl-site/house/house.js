// Curl's site, build 4, "His house" (J, 9 Dec 2026). Round 2 (J, 10 Dec): "the door unlocking, and then we go inside
// the house ... from back view to front when he's sitting on the sofa ... using a joystick to play ... he waves at us,
// and we say meet curl ... we follow him to the workspace ... let's see what he can do ... the wardrobe UI on the
// screen itself ... at his work desk he can FaceTime".
// The app's own house (home.js), Curl (companion.js) and his wardrobe (wear.js), unchanged. Each screen of scroll is a
// stop: scroll on and the film's clock runs to it (he walks, hops off the sofa, the camera flies in through the door);
// scroll back and it runs back. When he gets there he turns to you, does his move, the camera drifts in, and that
// stop's words (and its phone, when it has one) come up.
import * as THREE from "three";
import { Companion, Stage } from "../../nith-design-system/companion/web/companion.js";
import { Wardrobe } from "../../nith-design-system/companion/wear/wear.js";
import { WEB, S, E, KEEP, ROOMS, loader, newMemory, buildHome, pathOf, walked, smooth, wrap, headingOf, bp }
  from "../../nith-design-system/companion/home/home.js";

// ---- the tour, in metres (+x east, +z toward the street) ------------------------------------------------------------
// at/lift/face: where he is when the page is on that stop. seg: how the film gets there from the stop before —
// a route he walks, "enter" (the camera flies in through the front door), "orbit" (he stays on the sofa, the camera swings round
// him), "beat" (he stays, the camera moves). from → to: the stop's camera [where, looking at, lens], drifting in.
// shift: where he sits in the frame (+ right of middle). wear: what he has on there ("cycle": the wardrobe's taps).
const SOFA = [0.78, -2.5], DESK = [-6.2, -2.55], KITCHEN = [6.45, -1.55], GYM = [5.75, -8.6];
const DRESS = [-1.0, -8.6], BED = [-4.3, -9.0], SHELF = [-2.2, -1.35], STEP = [2.1, 1.4];
const PYJAMAS = [{ id: "jumpsuit_pyjama_stars" }, { id: "hat_nightcap" }];
const SHARP = [{ id: "jacket_tux" }, { id: "glasses_aviator" }];
const STOPS = [
  { name: "Front door", at: SOFA, lift: 0.42, face: -E, clip: "sit", shift: 0,
    from: [[2.1, 1.25, 4.4], [2.1, 0.78, 0], 27], to: [[2.1, 1.2, 3.7], [2.1, 0.8, 0], 25] },
  { name: "Living room", seg: "enter", dur: 5.2, at: SOFA, lift: 0.42, face: -E, clip: "sit", shift: 0.1,
    via: [[2.1, 1.45, 0.4], [1.0, 1.0, -2.6]],
    from: [[3.6, 1.75, -1.75], [-3.0, 0.8, -2.55], 44], to: [[3.25, 1.62, -2.0], [-3.0, 0.82, -2.55], 39] },
  { name: "Hello", seg: "orbit", dur: 2.8, at: SOFA, lift: 0.42, face: -1.42, clip: "sit", then: ["hello", 1.5], shift: 0.03,
    pivot: [0.6, -2.5], from: [[-2.2, 1.5, -1.85], [0.78, 0.9, -2.5], 46], to: [[-1.95, 1.42, -2.0], [0.78, 0.92, -2.5], 41] },
  { name: "Study", route: [SOFA, [0.2, -2.75], [-0.1, -3.6], [-0.6, -4.6], [-2.5, -5.6], [-5.0, -5.9], [-5.8, -5.2], [-5.8, -4.3], [-6.0, -3.2], DESK],
    face: 1.27, clip: "idea", shift: 0.03,
    from: [[-3.8, 1.55, -1.6], [-6.6, 1.0, -2.6], 50], to: [[-3.9, 1.5, -1.9], [-6.6, 1.02, -2.6], 45] },
  { name: "Talk, type", seg: "beat", dur: 1.6, at: DESK, face: 1.27, clip: "type", shift: 0.03,
    from: [[-3.8, 1.35, -3.35], [-6.4, 0.85, -2.5], 48], to: [[-3.9, 1.3, -3.2], [-6.4, 0.86, -2.5], 44] },
  { name: "Video call", seg: "beat", dur: 1.6, at: DESK, face: 1.53, clip: "talk", shift: 0.03,
    from: [[-3.9, 1.05, -2.4], [-6.2, 0.68, -2.55], 42], to: [[-4.1, 1.0, -2.5], [-6.2, 0.68, -2.55], 38] },
  { name: "Kitchen", route: [DESK, [-5.9, -3.6], [-5.8, -4.6], [-5.0, -5.9], [0, -6.0], [4.4, -6.0], [5.6, -5.0], [5.95, -4.1], [6.45, -2.8], KITCHEN],
    face: -E, clip: "think", shift: 0.17,
    from: [[3.25, 1.5, -0.25], [6.55, 0.8, -1.65], 50], to: [[3.55, 1.42, -0.5], [6.55, 0.8, -1.65], 44] },
  { name: "Gym", route: [KITCHEN, [6.45, -2.8], [5.95, -4.1], [5.75, -5.0], [5.75, -7.0], GYM], face: 0, clip: "excited", shift: -0.17,
    from: [[5.75, 1.05, -4.5], [5.75, 0.9, -8.3], 48], to: [[5.6, 1.0, -4.8], [5.75, 0.9, -8.3], 44] },
  { name: "Dressing room", route: [GYM, [5.75, -7.1], [5.0, -6.1], [1.0, -6.0], [-0.6, -6.2], [-1.0, -7.0], DRESS],
    face: 0, clip: "dance", shift: 0.03, wear: "cycle",
    from: [[-1.0, 1.65, -5.4], [-1.0, 0.65, -8.9], 46], to: [[-0.85, 1.55, -5.8], [-1.0, 0.65, -8.9], 42] },
  { name: "Bedroom", route: [DRESS, [-1.6, -8.25], [-2.5, -8.2], [-3.4, -8.3], BED], face: 0.26, clip: "read", shift: -0.17, wear: PYJAMAS,
    from: [[-3.2, 2.0, -5.2], [-4.8, 0.6, -9.8], 50], to: [[-3.45, 1.9, -5.5], [-4.8, 0.6, -9.8], 46] },
  { name: "Yours", route: [BED, [-4.4, -7.8], [-4.4, -7.0], [-4.0, -6.0], [-2.6, -5.5], [-2.2, -4.0], [-2.2, -2.4], SHELF],
    face: 2.43, clip: "nod", shift: 0.03,
    from: [[-0.35, 1.55, -3.4], [-2.3, 0.75, -1.0], 46], to: [[-0.6, 1.45, -3.1], [-2.3, 0.75, -1.0], 41] },
  { name: "See you", route: [SHELF, [-0.4, -0.95], [1.0, -0.8], [1.85, -0.55], [2.1, 0.2], [2.1, 0.8], STEP],
    face: 0, clip: "hello", shift: 0, wear: SHARP,
    from: [[2.1, 1.15, 4.6], [2.1, 0.45, 1.2], 42], to: [[2.3, 2.2, 6.5], [2.1, -0.4, 0.5], 40] },
];
// the wardrobe's taps at the dressing room: each a look, its tiles lit on the phone
const LOOKS = [
  [{ id: "hoodie_black" }, { id: "hat_capcurl" }],
  [{ id: "top_varsity" }, { id: "headphones_black" }],
  [{ id: "onesie_dino" }],
  [{ id: "hat_beanie" }, { id: "bag_backpack" }, { id: "glasses_aviator" }],
  SHARP,
];
const TILES = ["hoodie_black", "hat_capcurl", "top_varsity", "headphones_black", "onesie_dino", "hat_beanie", "bag_backpack",
               "glasses_aviator", "jacket_tux"];
const LOOK_EVERY = 2.4;

for (const s of STOPS) if (s.route) s.path = pathOf(s.route);
const T = [0];                                               // the film's clock at each stop
for (const s of STOPS.slice(1)) T.push(T[T.length - 1] + (s.path ? s.path.time : s.dur));
const TRAVEL = 1.4, HURRY = 2.6;                             // the film's speed while he goes; when he has stops to pass
const DRIFT = 11;                                            // seconds a stop's camera takes to drift in
const LONG = 9;                                              // a walk longer than this (film seconds) jumps its middle

const segAt = (t) => { let k = 1; while (k < T.length - 1 && t > T[k]) k++; return k; };
// where he is at film time t: x, z, how high (on the sofa), which way the walk goes (null off a walk)
function spotAt(t) {
  const k = segAt(t), s = STOPS[k], before = STOPS[k - 1], u = t - T[k - 1];
  if (s.path) {
    const p = s.path.curve.getPointAt(walked(s.path, u) / s.path.length);
    const heading = u > 0 && u < s.path.time ? headingOf(s.path.curve.getTangentAt(Math.min(Math.max(u / s.path.time, 0.01), 0.99))) : null;
    const off = smooth(u / 0.7);                             // off the sofa: a hop down as the walk sets off
    return { k, x: p.x, z: p.z, y: (before.lift || 0) * (1 - off) + 0.18 * Math.sin(Math.PI * off) * (before.lift ? 1 : 0), heading };
  }
  return { k, x: s.at[0], z: s.at[1], y: s.lift || 0, heading: null };
}
function shotOf(s, d) {                                      // a stop's camera, d from 0 to 1 of its drift
  const e = 1 - (1 - d) ** 3;
  const mix = (a, b) => a.map((v, i) => v + (b[i] - v) * e);
  return { pos: new THREE.Vector3(...mix(s.from[0], s.to[0])), aim: new THREE.Vector3(...mix(s.from[1], s.to[1])),
           lens: s.from[2] + (s.to[2] - s.from[2]) * e, shift: s.shift };
}
// the game's camera behind him (home/film.js's rig): in a back room it stays in that room, else it rides over the walls
function tppOf(spot, heading) {
  const dx = Math.sin(heading), dz = Math.cos(heading);
  let x = Math.min(Math.max(spot.x - dx * 3.6, -7.5), 7.5), y = 2.35;
  const z = Math.min(Math.max(spot.z - dz * 3.6, -11.5), 9);
  if (z < -7.05) {
    const room = spot.z < -7 && ROOMS.find((r) => r.z1 === -7 && spot.x >= r.x0 && spot.x < r.x1);
    if (room) x = Math.min(Math.max(x, room.x0 + 0.3), room.x1 - 0.3);
    else y = 3.3;
  }
  return { pos: new THREE.Vector3(x, y, z), aim: new THREE.Vector3(spot.x + dx * 1.8, 0.45, spot.z + dz * 1.8), lens: 56 };
}
// how far along a line from (ax, az) to (bx, bz) it first enters box r (padded), or -1 (home/app.js)
function crosses(ax, az, bx, bz, r, pad) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dz = bz - az;
  for (const [p, q] of [[-dx, ax - (r.x0 - pad)], [dx, r.x1 + pad - ax], [-dz, az - (r.z0 - pad)], [dz, r.z1 + pad - az]]) {
    if (p === 0) { if (q < 0) return -1; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return -1; if (t > t0) t0 = t; }
    else { if (t < t0) return -1; if (t < t1) t1 = t; }
  }
  return t0;
}
const polar = (p, c) => ({ r: Math.hypot(p.x - c[0], p.z - c[1]), a: Math.atan2(p.x - c[0], p.z - c[1]), y: p.y });

// ---- screens in the house: his game on the TV, his desk's screen of light ------------------------------------------
function canvasScreen(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, g: canvas.getContext("2d"), texture };
}
// his game: a neon road at night, his ship weaving between blocks, the score running up
function drawGame(g, w, h, time) {
  const horizon = h * 0.46;
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#07021a"); sky.addColorStop(1, "#3a0d4a");
  g.fillStyle = sky; g.fillRect(0, 0, w, horizon);
  g.fillStyle = "#05010d"; g.fillRect(0, horizon, w, h - horizon);
  g.save();                                                  // the sun, striped
  g.beginPath(); g.arc(w / 2, horizon, h * 0.26, Math.PI, 0); g.clip();
  const sun = g.createLinearGradient(0, horizon - h * 0.26, 0, horizon);
  sun.addColorStop(0, "#ffd36b"); sun.addColorStop(1, "#ff3d8b");
  g.fillStyle = sun; g.fillRect(0, 0, w, horizon);
  g.fillStyle = "#3a0d4a";
  for (let i = 0; i < 5; i++) g.fillRect(0, horizon - 10 - i * 13, w, 3 + i * 0.6);
  g.restore();
  g.strokeStyle = "rgba(0, 229, 255, .8)"; g.lineWidth = 2;  // the grid running at you
  for (let i = -10; i <= 10; i++) { g.beginPath(); g.moveTo(w / 2 + i * 14, horizon); g.lineTo(w / 2 + i * 120, h); g.stroke(); }
  const run = (time * 1.6) % 1;
  for (let i = 0; i < 9; i++) {
    const z = (i + run) / 9, y = horizon + (h - horizon) * z * z;
    g.globalAlpha = z; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 3; i++) {                              // blocks coming at him
    const z = ((time * 0.5 + i / 3) % 1), y = horizon + (h - horizon) * z * z, s = 6 + 40 * z * z;
    const lane = [-1, 0.6, -0.2][i], x = w / 2 + lane * 160 * z * z;
    g.fillStyle = "#ff3d8b"; g.shadowColor = "#ff3d8b"; g.shadowBlur = 14;
    g.fillRect(x - s / 2, y - s, s, s);
  }
  const sx = w / 2 + Math.sin(time * 2.3) * 90 + Math.sin(time * 5.1) * 20;   // his ship
  g.fillStyle = "#00e5ff"; g.shadowColor = "#00e5ff"; g.shadowBlur = 18;
  g.beginPath(); g.moveTo(sx, h - 52); g.lineTo(sx - 24, h - 22); g.lineTo(sx + 24, h - 22); g.closePath(); g.fill();
  g.shadowBlur = 0;
  g.fillStyle = "#fff"; g.font = "600 17px Menlo, monospace";
  g.fillText(`SCORE ${String(42100 + Math.floor(time * 137)).padStart(7, "0")}`, 18, 30);
  g.textAlign = "right"; g.fillText("LEVEL 9", w - 18, 30); g.textAlign = "left";
}
function wrapText(g, text, x, y, max, lead) {
  let line = "", n = 0;
  for (const word of text.split(" ")) {
    const next = line ? line + " " + word : word;
    if (g.measureText(next).width > max && line) { g.fillText(line, x, y + n * lead); n++; line = word; } else line = next;
  }
  if (line) g.fillText(line, x, y + n * lead);
  return n + 1;
}
// his desk's screen of light: what it shows at each stop in the study
const REPLY = "Friday! I'll remind you on Thursday, so there's time for a cake.";
function drawDesk(g, w, h, mode, held, time) {
  g.clearRect(0, 0, w, h);
  g.fillStyle = "rgba(0, 30, 40, .55)"; g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(0, 229, 255, .9)"; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = "rgba(0, 229, 255, .8)"; g.font = "500 20px Menlo, monospace";
  g.fillText("CURL · DESK", 34, 46);
  g.textAlign = "right"; g.fillText(["●", "○"][Math.floor(time * 2) % 2] + " LIVE", w - 34, 46); g.textAlign = "left";
  const cursor = Math.floor(time * 2.4) % 2 ? "▍" : "";
  if (mode === "title") {
    const text = "Let's see what he can do.";
    g.fillStyle = "#e9fdff"; g.font = "600 74px -apple-system, Helvetica, sans-serif";
    wrapText(g, text.slice(0, Math.floor(Math.max(0, held - 0.4) * 16)) + cursor, 60, 230, w - 120, 86);
  } else if (mode === "type") {
    g.font = "500 34px -apple-system, Helvetica, sans-serif";
    g.fillStyle = "rgba(0, 229, 255, .22)"; g.fillRect(w - 520, 110, 460, 70);
    g.fillStyle = "#e9fdff"; g.fillText("Mum's birthday is Friday.", w - 495, 156);
    g.fillStyle = "#e9fdff"; g.font = "600 44px -apple-system, Helvetica, sans-serif";
    const typed = REPLY.slice(0, Math.floor(Math.max(0, held - 0.8) * 18));
    wrapText(g, typed + cursor, 60, 270, w - 140, 56);
  } else if (mode === "call") {
    // you, showing him the cake: a camera's view, drawn in his lines
    const bx = 40, by = 80, bw = w * 0.62, bh = h - 120;
    g.fillStyle = "rgba(10, 4, 20, .8)"; g.fillRect(bx, by, bw, bh);
    g.strokeStyle = "#ffd98a"; g.lineWidth = 4;
    const cx = bx + bw / 2, cy = by + bh * 0.66;
    g.strokeRect(cx - 150, cy - 40, 300, 110); g.beginPath(); g.moveTo(cx - 150, cy - 4); g.lineTo(cx + 150, cy - 4); g.stroke();
    for (const dx of [-70, 0, 70]) {
      g.strokeRect(cx + dx - 6, cy - 100, 12, 60);
      g.fillStyle = "#ffb347"; g.shadowColor = "#ffb347"; g.shadowBlur = 20;
      g.beginPath(); g.ellipse(cx + dx, cy - 118 + Math.sin(time * 14 + dx) * 2, 9, 15, 0, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
    }
    g.fillStyle = "#fff"; g.font = "500 20px Menlo, monospace"; g.fillText("YOU · 0:" + String(12 + Math.floor(held)).padStart(2, "0"), bx + 20, by + 36);
    // and him, small, answering
    const px = bx + bw + 30, pw = w - px - 40;
    g.strokeStyle = "rgba(0, 229, 255, .9)"; g.strokeRect(px, by, pw, pw * 1.2);
    g.fillStyle = "#e9fdff"; g.beginPath(); g.ellipse(px + pw / 2, by + pw * 0.62, pw * 0.3, pw * 0.36, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#06141a"; g.fillRect(px + pw * 0.3, by + pw * 0.5, pw * 0.4, pw * 0.24);
    g.fillStyle = "#00e5ff"; g.fillRect(px + pw * 0.38, by + pw * 0.57, 8, 12); g.fillRect(px + pw * 0.58, by + pw * 0.57, 8, 12);
    g.font = "600 30px -apple-system, Helvetica, sans-serif"; g.fillStyle = "#e9fdff";
    wrapText(g, "Chocolate? Good choice.", px, by + pw * 1.2 + 50, pw, 36);
  } else {
    g.fillStyle = "#e9fdff"; g.font = "600 120px -apple-system, Helvetica, sans-serif"; g.fillText("Curl", 60, 300);
    g.font = "500 22px Menlo, monospace"; g.fillStyle = "rgba(0, 229, 255, .8)"; g.fillText("AT HIS DESK", 66, 350);
  }
}

// ---- the page ------------------------------------------------------------------------------------------------------
const canvas = document.getElementById("stage");
const sections = [...document.querySelectorAll(".ch")];
const copies = sections.map((s) => s.querySelector(".copy"));
const phones = sections.map((s) => s.querySelector(".phone"));
const rail = document.querySelector(".rail");
const walking = document.querySelector(".walking");
const walkingTo = document.getElementById("walking-to");
const tagLayer = document.getElementById("tags");
const dip = document.querySelector(".dip");
const phone = matchMedia("(max-width: 760px), (max-aspect-ratio: 4/5)");
const still = matchMedia("(prefers-reduced-motion: reduce)");

STOPS.forEach((s, k) => {
  const li = document.createElement("li");
  li.innerHTML = `<button data-go="${k}">${s.name}</button>`;
  rail.appendChild(li);
});
const railButtons = [...rail.querySelectorAll("button")];
const grid = document.querySelector(".ward-grid");
for (const id of TILES) grid.insertAdjacentHTML("beforeend", `<div data-id="${id}"><img src="../wear/app-tiles/${id}.png" alt=""></div>`);
const tiles = [...grid.children];
// a click goes straight to its stop: the page's own smooth scroll would otherwise walk him through every stop between
let clicked = null;
const go = (k) => { clicked = k; scrollTo({ top: sections[k].offsetTop, behavior: still.matches ? "auto" : "smooth" }); };
document.addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (b) go(Number(b.dataset.go)); });
for (const e of ["scrollend", "wheel", "touchstart", "keydown"]) addEventListener(e, () => { clicked = null; }, { passive: true });
const wanted = () => clicked ?? Math.min(Math.max(Math.round(scrollY / innerHeight), 0), STOPS.length - 1);

// show a stop's words and phone, or hide them
function reveal(k, on) {
  for (const el of [copies[k], phones[k]]) {
    if (!el) continue;
    el.classList.toggle("on", on);
    el.classList.toggle("off", !on);
  }
  const video = phones[k]?.querySelector("video");
  if (video) {
    if (on) { video.currentTime = 0; video.play().catch(() => {}); } else video.pause();
  }
}

const fill = document.getElementById("loader-fill"), pct = document.getElementById("loader-pct");
let shownPct = 0;
THREE.DefaultLoadingManager.onProgress = (_, done, total) => {
  shownPct = Math.max(shownPct, Math.round((done / total) * 96));
  fill.style.transform = `scaleX(${shownPct / 100})`;
  pct.textContent = shownPct;
};

try {
  const json = (name) => fetch(WEB + name).then((r) => r.json());
  const [gltf, info, faces, marks] = await Promise.all([
    loader.loadAsync(WEB + "companion.glb"), json("companion.json"), json("faces.json"), json("marks.json"),
  ]);
  const her = new Companion(gltf, info, faces, marks, null, WEB);   // WEB: where his prop pictures are (the keyboard he types on)
  const stage = new Stage(canvas, { background: "navy", controls: false });
  stage.add(her);
  stage.resize();
  addEventListener("resize", () => stage.resize());
  const sun = stage.scene.children.find((o) => o.isDirectionalLight);
  const { house, liven, blockers } = await buildHome(stage);
  const wardrobe = new Wardrobe(her, "../wear/");
  for (const look of [...LOOKS, PYJAMAS]) for (const w of look) fetch(`../wear/${w.id}.glb`);   // warm the cache
  const RACKET = [GYM[0], 1.25, GYM[1] + 0.55];
  const memory = newMemory(house, RACKET);

  // the front door: the house's own is one piece, so a door that opens takes its place, with a lock of light
  for (const b of blockers) if (b.object.userData.model === "door") b.object.visible = false;
  const lit = (hex, opacity = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(1.8), transparent: true,
    opacity, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const door = new THREE.Group();
  door.position.set(1.55, 0, 0);
  const leafGeometry = new THREE.BoxGeometry(1.1, 2.1, 0.05);
  leafGeometry.translate(0.55, 1.05, 0);
  door.add(bp(leafGeometry, "ink"));
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.04), lit(0x00e5ff, 0.9));
  handle.position.set(0.98, 1.0, 0.05);
  const lockRing = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.068, 48), lit(0x00e5ff, 0.5));
  lockRing.position.set(0.98, 1.28, 0.03);
  const lockArc = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.06, 48, 1, Math.PI / 2, 0), lit(0x00e5ff));
  lockArc.position.copy(lockRing.position);
  door.add(handle, lockRing, lockArc);
  for (const [x, y, w, h] of [[-0.04, 1.1, 0.08, 2.2], [1.14, 1.1, 0.08, 2.2], [0.55, 2.2, 1.26, 0.08]]) {
    const frame = new THREE.BoxGeometry(w, h, 0.12);
    frame.translate(1.55 + x, y, 0);
    house.add(bp(frame, "ink"));
  }
  house.add(door);
  let arcShown = -1;

  // his game on the TV, and the pad in his hands
  const tv = canvasScreen(512, 288);
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.72), new THREE.MeshBasicMaterial({ map: tv.texture, toneMapped: false }));
  tvScreen.position.set(-3.06, 1.03, -2.5);
  tvScreen.rotation.y = E;
  house.add(tvScreen);
  const pearl = new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.32, metalness: 0.05 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x121216, roughness: 0.5 });
  const pad = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.11, 6, 16), pearl);
  body.rotation.z = Math.PI / 2;
  pad.add(body);
  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.06, 6, 12), pearl);
    grip.position.set(side * 0.075, -0.035, 0.01);
    grip.rotation.z = side * 0.5;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 16), dark);
    stick.position.set(side * 0.035, 0.035, 0.012);
    pad.add(grip, stick);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.008, 0.012), lit(0x00e5ff));
  bar.position.set(0, 0.03, -0.04);
  pad.add(bar);
  for (const [x, y, c] of [[0.075, 0.025, 0x47ffb0], [0.095, 0.01, 0xff5c9a], [0.055, 0.01, 0x3a8cff], [0.075, -0.005, 0xffd36b]]) {
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), lit(c));
    button.position.set(x, y, 0.035);
    pad.add(button);
  }
  pad.rotation.order = "YXZ";
  house.add(pad);

  // his desk's screen of light, floating behind his desk
  const desk = canvasScreen(1024, 576);
  const deskScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.84), new THREE.MeshBasicMaterial({ map: desk.texture,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  deskScreen.position.set(-7.42, 1.42, -2.55);
  deskScreen.rotation.y = E;
  house.add(deskScreen);

  // a ring of light at his feet when his clothes change
  const poof = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), lit(0x00e5ff, 0));
  poof.rotation.x = -Math.PI / 2;
  house.add(poof);
  let poofAt = -99;

  // what fades: each wall and piece of furniture that comes between the camera and him
  for (const b of blockers) {
    b.k = 1;
    b.materials = [];
    b.object.traverse((o) => { if (o.material) b.materials.push({ m: o.material, opacity: o.material.opacity, transparent: o.material.transparent }); });
  }
  const fade = (r, k) => {
    r.m.opacity = r.opacity * (r.m.isMeshBasicMaterial ? Math.max(0, (k - 0.08) / 0.92) : k);
    const see = r.transparent || k < 0.999;
    if (r.m.transparent !== see) {
      r.m.transparent = see;
      if (r.m.isMeshBasicMaterial && !r.transparent) r.m.depthWrite = !see;
      r.m.needsUpdate = true;
    }
  };

  const tags = KEEP.filter((k) => k.text).map((k) => ({ anchor: k.anchor, text: k.text }));
  tags.push({ anchor: memory.at.clone().add(new THREE.Vector3(0.45, 0.32, 0)), text: "BADMINTON · SATURDAYS", fresh: true });
  for (const k of tags) {
    k.el = document.createElement("div");
    k.el.className = "tag";
    k.el.innerHTML = `<span>${k.fresh ? "<em>NEW</em>" : ""}${k.text}</span><i></i>`;
    tagLayer.appendChild(k.el);
  }

  // ---- the director: the film's clock runs toward the stop the page is on ---------------------------------------
  let t = T[wanted()];                                       // a reload mid-page starts at that stop
  let here = wanted(), held = 0, base = "", cutting = false, snap = true;
  let drawn = here >= 7 ? 1 : 0, wornKey = "", look = -1;
  const dress = (list, burst) => {
    const key = list.map((w) => w.id).join("+");
    if (key === wornKey) return;
    wornKey = key;
    wardrobe.show(list);
    if (burst) poofAt = performance.now() / 1000;
  };
  const arrive = (k, burst) => {
    here = k;
    held = 0;
    her.play(STOPS[k].clip);
    base = STOPS[k].clip;
    look = -1;
    if (STOPS[k].wear !== "cycle") dress(STOPS[k].wear || [], burst);
  };
  arrive(here, false);
  let turn = STOPS[here].face;
  const cam = { pos: new THREE.Vector3(), aim: new THREE.Vector3(), lens: 45, shift: 0 };
  let tppHeading = 0;
  const v = new THREE.Vector3();

  function step(dt) {
    const goal = wanted();
    const gap = T[goal] - t;
    const moving = Math.abs(gap) > 1e-4;
    let rate = 1;
    if (moving) {
      const k = segAt(t);
      const left = Math.abs(goal - (gap > 0 ? k - 1 : k));
      rate = left > 1 ? HURRY : TRAVEL;
      if (left > 2 && !cutting) {                              // three stops or more away: a cut through black
        cutting = true;
        dip.classList.add("on");
        setTimeout(() => {
          const now = wanted(), from = Math.min(Math.max(now + (t < T[now] ? -1 : 1), 0), STOPS.length - 1);
          if (Math.abs(now - segAt(t)) > 1) { t = T[from]; snap = true; }
          dip.classList.remove("on");
          cutting = false;
        }, 380);
      }
      if (cutting) rate = 0;
      t += Math.sign(gap) * Math.min(Math.abs(gap), dt * rate);
      // a long walk jumps its middle, like a film's cut
      const k2 = segAt(t), s2 = STOPS[k2];
      if (s2.path && s2.path.time > LONG) {
        const a = T[k2 - 1] + 0.32 * s2.path.time, b = T[k2 - 1] + 0.68 * s2.path.time;
        if (t > a && t < b) { t = gap > 0 ? b : a; snap = true; }
      }
      if (here !== -1) { reveal(here, false); here = -1; }
    }
    const spot = spotAt(t);
    const seg = STOPS[spot.k];

    // his clip: a walk on a route, a hop off the sofa (or back to sitting), his move when he gets where you are
    if (Math.abs(T[goal] - t) < 1e-4 && here !== goal) {
      arrive(goal, true);
      reveal(goal, true);
    } else if (here === -1) {
      const want = spot.heading !== null ? "walk" : base;
      if (want !== base) { her.play(want); base = want; }
    }
    if (here !== -1) {
      const then = STOPS[here].then;                         // a second move a moment after the first (he waves)
      if (then && held < then[1] && held + dt >= then[1]) { her.play(then[0]); base = then[0]; }
      held += dt;
    }

    // where he stands and which way he faces: down the walk (backwards on the way back), else as the stop says
    const back = gap < 0;
    const facing = spot.heading !== null && moving ? spot.heading + (back ? Math.PI : 0)
      : here !== -1 ? STOPS[here].face : STOPS[back ? spot.k - 1 : spot.k].face;
    her.root.position.set(spot.x * S, spot.y * S, spot.z * S);
    turn += wrap(facing - turn) * (snap ? 1 : 1 - Math.exp(-dt * (moving ? 9 : 4)));
    her.root.rotation.y = turn;
    her.root.visible = pad.visible = t > T[0] + 1.1;           // behind the locked door, nobody is seen yet
    if (sun) {
      sun.position.set(spot.x * S - 0.1, 0.96 + spot.y * S, spot.z * S + 0.14);
      sun.target.position.set(spot.x * S, 0, spot.z * S);
      sun.target.updateMatrixWorld();
    }

    // the camera's goal
    let g;
    if (here !== -1) g = shotOf(STOPS[here], smooth(held / DRIFT));
    else {
      const u = (t - T[spot.k - 1]) / (T[spot.k] - T[spot.k - 1]);
      const A = shotOf(STOPS[spot.k - 1], 1), B = shotOf(seg, 0);
      if (seg.seg === "enter") {                               // in through the front door, round to behind the sofa
        const e = smooth(Math.min(Math.max((u - 0.12) / 0.88, 0), 1));
        const q = (a, c, b) => new THREE.Vector3(...[0, 1, 2].map((j) => (1 - e) ** 2 * a[j] + 2 * (1 - e) * e * c[j] + e * e * b[j]));
        g = { pos: q(A.pos.toArray(), seg.via[0], B.pos.toArray()), aim: q(A.aim.toArray(), seg.via[1], B.aim.toArray()),
              lens: A.lens + (B.lens - A.lens) * e, shift: B.shift * e };
      } else if (seg.seg === "orbit") {                        // round him, from behind the sofa to in front of him
        const e = smooth(u), a = polar(A.pos, seg.pivot), b = polar(B.pos, seg.pivot);
        const r = a.r + (b.r - a.r) * e + 1.3 * Math.sin(Math.PI * e), ang = a.a + wrap(b.a - a.a) * e;
        g = { pos: new THREE.Vector3(seg.pivot[0] + r * Math.sin(ang), a.y + (b.y - a.y) * e + 0.7 * Math.sin(Math.PI * e), seg.pivot[1] + r * Math.cos(ang)),
              aim: A.aim.clone().lerp(B.aim, e), lens: A.lens + (B.lens - A.lens) * e, shift: A.shift + (B.shift - A.shift) * e };
      } else if (seg.seg === "beat") {
        const e = smooth(u);
        g = { pos: A.pos.lerp(B.pos, e), aim: A.aim.lerp(B.aim, e), lens: A.lens + (B.lens - A.lens) * e, shift: A.shift + (B.shift - A.shift) * e };
      } else {                                                 // a walk: the game's camera behind him, blended in and out
        const t0 = t - T[spot.k - 1], t1 = T[spot.k] - t;
        const w = smooth(t0 / 1.4) * smooth(t1 / 1.4);
        const end = t0 < t1 ? A : B;
        if (spot.heading !== null) tppHeading += wrap(facing - tppHeading) * (snap ? 1 : 1 - Math.exp(-dt * 2.6));
        const tpp = tppOf(spot, tppHeading);
        const c = [spot.x, spot.z], a = polar(end.pos, c), b = polar(tpp.pos, c);
        const r = a.r + (b.r - a.r) * w, ang = a.a + wrap(b.a - a.a) * w;
        g = { pos: new THREE.Vector3(spot.x + r * Math.sin(ang), a.y + (b.y - a.y) * w, spot.z + r * Math.cos(ang)),
              aim: end.aim.clone().lerp(tpp.aim, w), lens: end.lens + (tpp.lens - end.lens) * w, shift: end.shift * (1 - w) };
      }
    }
    if (spot.heading === null || !moving) tppHeading = facing;
    if (phone.matches) { g.shift = 0; g.lens *= 1.3; g.aim.y -= 0.35; }   // a tall screen: him up top, words under
    const ease = snap ? 1 : 1 - Math.exp(-dt * (here !== -1 ? 2.2 : 3.2));
    cam.pos.lerp(g.pos, ease);
    cam.aim.lerp(g.aim, ease);
    cam.lens += (g.lens - cam.lens) * ease;
    cam.shift += (g.shift - cam.shift) * ease;
    snap = false;

    const hand = still.matches ? 0 : 1, clock = performance.now() / 1000;   // a hand on the camera, never quite still
    v.set(Math.sin(clock * 0.37) * 0.025, Math.sin(clock * 0.51 + 1) * 0.018, Math.cos(clock * 0.29) * 0.02).multiplyScalar(hand);
    stage.camera.position.copy(cam.pos).add(v).multiplyScalar(S);
    stage.camera.lookAt(v.copy(cam.aim).multiplyScalar(S));
    stage.camera.fov = cam.lens;
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    stage.camera.setViewOffset(cw, ch, -cam.shift * cw, 0, cw, ch);
    stage.camera.updateProjectionMatrix();

    // walls and furniture between the camera and him turn see-through
    const ex = cam.pos.x, ez = cam.pos.z, flat = Math.hypot(ex - spot.x, ez - spot.z) || 1;
    const hx = spot.x + ((ex - spot.x) / flat) * 0.4, hz = spot.z + ((ez - spot.z) / flat) * 0.4;
    for (const b of blockers) {
      const at = b.top > 0.55 ? crosses(ex, ez, hx, hz, b, 0.45) : -1;
      const over = at >= 0 && b.top > cam.pos.y + (cam.aim.y - cam.pos.y) * at;
      const on = spot.x > b.x0 && spot.x < b.x1 && spot.z > b.z0 && spot.z < b.z1;
      b.k += ((over && !on ? 0.08 : 1) - b.k) * (1 - Math.exp(-dt * 12));
      if (Math.abs(b.k - 1) < 0.002) b.k = 1;
      if (b.k !== b.applied) for (const r of b.materials) fade(r, b.k);
      b.applied = b.k;
    }

    // the door: its lock fills as you scroll in, then it swings open, and stays open
    const unlock = smooth((t - T[0]) / 0.9);
    const arc = Math.round((here === 0 ? 0.12 + 0.08 * Math.sin(clock * 3) : unlock) * 48);
    if (arc !== arcShown) {
      lockArc.geometry.dispose();
      lockArc.geometry = new THREE.RingGeometry(0.045, 0.06, 48, 1, Math.PI / 2, -(arc / 48) * Math.PI * 2);
      arcShown = arc;
    }
    lockRing.material.opacity = 0.35 + 0.65 * unlock;
    lockRing.scale.setScalar(1 + 0.4 * Math.sin(Math.PI * smooth((t - T[0] - 0.7) / 0.5)));
    door.rotation.y = 1.7 * smooth((t - T[0] - 0.9) / 1.4);

    // on the sofa: the game on, the pad in his hands; off it, the pad waits on the seat
    if (t < T[3]) {
      drawGame(tv.g, 512, 288, clock);
      tv.texture.needsUpdate = true;
    }
    tvScreen.visible = t < T[6];
    if (spot.y > 0.3 && !(here === 2 && held > 1.5)) {
      const fx = Math.sin(turn), fz = Math.cos(turn);
      pad.position.set(spot.x + fx * 0.3, spot.y + 0.36 + 0.01 * Math.sin(clock * 9), spot.z + fz * 0.3);
      pad.rotation.set(-0.7 + 0.05 * Math.sin(clock * 7), turn, 0.08 * Math.sin(clock * 3.1));
    } else {
      pad.position.set(0.95, 0.47, -1.95);
      pad.rotation.set(-Math.PI / 2, -E + 0.4, 0);
    }

    // the desk's screen, while he is in the study
    if (t > T[2] && t < T[6] + 2) {
      const mode = here === 3 ? "title" : here === 4 ? "type" : here === 5 ? "call" : "idle";
      drawDesk(desk.g, 1024, 576, mode, held, clock);
      desk.texture.needsUpdate = true;
    }

    // the wardrobe: a tap every few seconds, his look changes, its tiles light
    if (here === 8) {
      const next = Math.floor(Math.max(0, held - 0.9) / LOOK_EVERY) % LOOKS.length;
      if (held > 0.9 && next !== look) {
        look = next;
        dress(LOOKS[look], true);
        const ids = new Set(LOOKS[look].map((w) => w.id));
        tiles.forEach((el) => el.classList.toggle("on", ids.has(el.dataset.id)));
      }
    }
    wardrobe.step(dt);
    const age = clock - poofAt;
    poof.position.set(spot.x, spot.y + 0.02, spot.z);
    poof.scale.setScalar(0.25 + 0.6 * Math.min(age / 0.7, 1));
    poof.material.opacity = age < 0.7 ? 1 - age / 0.7 : 0;

    // the house breathes; the coffee steams while he remembers it; the new memory draws itself in at the gym
    liven(clock, here === 6 ? smooth((held - 0.4) / 0.6) * (1 - smooth((held - 7) / 1)) : 0);
    if (here === 7) drawn = Math.max(drawn, smooth((held - 0.5) / 1.4));
    memory.item.geometry.setDrawRange(0, Math.floor((memory.count * drawn) / 2) * 2);
    memory.group.rotation.y = 0.4 * Math.sin(clock * 0.8);
    memory.group.position.y = RACKET[1] + 0.03 * Math.sin(clock * 1.6);
    memory.ring.scale.setScalar(0.1 + 0.45 * drawn);
    memory.ring.material.opacity = 0.8 * drawn;
    const burst = here === 7 ? Math.min(Math.max((held - 1.8) / 1.1, 0), 1) : 0;
    const sp = memory.sparks.geometry.attributes.position;
    for (let i = 0; i < 24; i++) {
      const a = i * 2.39996, up = (i % 5) / 5;
      sp.setXYZ(i, RACKET[0] + Math.cos(a) * (0.1 + 0.7 * burst), RACKET[1] + 0.3 + (up - 0.3) * 0.8 * burst, RACKET[2] + Math.sin(a) * (0.1 + 0.7 * burst));
    }
    sp.needsUpdate = true;
    memory.sparks.material.opacity = burst > 0 && burst < 1 ? 1 - burst : 0;

    stage.render(dt * Math.max(rate, 1));                     // his moves keep pace with the film's clock

    document.body.classList.toggle("inside", goal > 0);
    railButtons.forEach((b, k) => b.classList.toggle("here", k === goal));
    const to = moving && !cutting ? STOPS[goal].name : "";
    if (to) walkingTo.textContent = (gap > 0 ? "→ " : "← ") + to;
    walking.classList.toggle("on", Boolean(to) && goal > 1);
    placeTags(spot);
  }

  // a tag shows over a thing he keeps when he is near it, never over the words or the phone
  function placeTags(spot) {
    const wpx = canvas.clientWidth, hpx = canvas.clientHeight;
    const box = here !== -1 && phones[here] && !phone.matches ? phones[here].getBoundingClientRect() : null;
    for (const k of tags) {
      let a = smooth((4.2 - Math.hypot(k.anchor.x - spot.x, k.anchor.z - spot.z)) / 1.0) * (here > 1 && here < 11 && (here < 3 || here > 5) ? 1 : 0);   // not over his desk's screen
      if (k.fresh) a *= drawn >= 1 ? 1 : 0;
      if (a > 0.01) {
        v.copy(k.anchor).multiplyScalar(S).project(stage.camera);
        const x = ((v.x + 1) / 2) * wpx, y = ((1 - v.y) / 2) * hpx;
        a *= v.z < 1 && Math.abs(v.x) < 1 ? 1 : 0;
        a *= smooth((y - 90) / 30) * smooth((hpx - 80 - y) / 40);
        const side = STOPS[here]?.shift ?? 0;
        if (!phone.matches && Math.abs(side) > 0.1 && (side > 0 ? x < wpx * 0.5 : x > wpx * 0.5)) a = 0;
        if (box && x > box.left - 140 && x < box.right + 140) a = 0;
        if (a > 0.01) k.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
      k.el.style.opacity = a.toFixed(3);
    }
  }

  step(0);
  stage.render(0);
  if (stage.renderer.compileAsync) await stage.renderer.compileAsync(stage.scene, stage.camera);
  fill.style.transform = "scaleX(1)";
  pct.textContent = 100;
  let prev = performance.now();
  requestAnimationFrame(function loop(now) {
    const dt = Math.min((now - prev) / 1000, 0.05);
    prev = now;
    step(dt);
    requestAnimationFrame(loop);
  });
  setTimeout(() => {
    document.body.classList.add("open");
    if (here !== -1) reveal(here, true);
  }, 350);
  window.curl = { stops: STOPS, T, get t() { return t; }, get here() { return here; } };   // for a test rig
} catch (problem) {
  document.querySelector(".loader-mark").textContent = "Curl could not start: " + (problem?.message ?? problem);
  console.error(problem);
}
