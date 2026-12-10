// Curl's landing page: the app's own Curl (web/companion.js) and his wardrobe (wear/wear.js), unchanged, in a paper studio.
// He stays the hero. Each screen of scroll is a chapter: the camera moves on him, the big word behind him changes, the
// studio changes colour, he does that chapter's move and wears its clothes. He turns toward your pointer; a tap on him
// is the app's own reaction. He is lit by the room he is in and his own light lies on its floor; with the lights off
// (the switch in the top bar, or ?lights=off) every room is the same night and he is the lamp.
import * as THREE from "three";
import { Companion, Stage } from "../../nith-design-system/companion/web/companion.js";
import { Wardrobe } from "../../nith-design-system/companion/wear/wear.js";

const WEB = "../../nith-design-system/companion/web/", WEAR = "../../nith-design-system/companion/wear/";   // from this page, so it works at any address
const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const PAPER = "#e8e4dd", INK = "#121417", SNOW = "#f3f1ec";
const NIGHT = "#070b12", MOON = "#e9f6f8", LAMP = "#45d9f5";   // lights off: the room, the big word in his light; his light (--lamp in studio.css)
let lightsOn = new URLSearchParams(location.search).get("lights") !== "off";
if (!lightsOn) document.documentElement.style.cssText = `--bg: ${NIGHT}; --ink: ${SNOW}`;   // the loader in the dark too

// ---- the chapters, in the order of the page's sections ---------------------------------------------------------------
// pose (m: on a phone): [how much of the screen's height he takes, where his middle sits across, and down, how far he
// stands turned (+ toward the right)]. wear: what he has on ("look": the look picked in the wardrobe).
const PYJAMAS = ["jumpsuit_pyjama_stars", "hat_nightcap"];
const CHAPTERS = [
  { id: "top", bg: PAPER, word: ["CURL", INK], clip: "hello", pose: [0.62, 0.49, 0.56, 0], m: [0.4, 0.5, 0.42, 0] },
  { id: "meet", bg: "#efece6", word: ["HELLO.", "#0aa5c4"], clip: "hello", pose: [0.92, 0.64, 0.57, -0.3], m: [0.46, 0.5, 0.4, 0] },
  { id: "does", bg: "#e6e4ef", pose: [0.72, 0.38, 0.56, 0.25], m: [0.38, 0.5, 0.38, 0] },
  { id: "wardrobe", pose: [0.7, 0.62, 0.56, -0.25], m: [0.38, 0.5, 0.38, 0] },
  { id: "night", bg: "#070a12", dark: true, word: ["DREAMING", "#1b2850"], clip: "sleep", wear: PYJAMAS, pose: [0.56, 0.43, 0.56, 0.12], m: [0.32, 0.56, 0.4, 0] },
  { id: "yours", bg: "#0a1820", dark: true, word: ["YOURS.", "#18c4d8"], clip: "nod", wear: "look", pose: [0.8, 0.62, 0.56, -0.28], m: [0.4, 0.5, 0.4, 0] },
  { id: "get", bg: PAPER, word: ["CURL", INK], clip: "hello", wear: "look", pose: [0.48, 0.5, 0.41, 0], m: [0.34, 0.5, 0.38, 0] },
];
const LAST = CHAPTERS.length - 1;
const ACT_COLOUR = "#6b4ff0", ACT_EVERY = 4.6, LOOK_EVERY = 3.6;   // ACT_EVERY is also the bar's time in studio.css (.acts li.on::after)

// The wardrobe's looks: the pieces, the app's tile for the look, the studio's colour and the word behind him.
const LOOKS = [
  { name: "Street", tile: "hoodie_black", wear: ["hoodie_black", "hat_capcurl"], bg: "#d8dbde", word: ["STREET", INK] },
  { name: "Varsity", tile: "top_varsity", wear: ["top_varsity", "headphones_black"], bg: "#f1dfd1", word: ["VARSITY", "#d8452e"] },
  { name: "Dino", tile: "onesie_dino", wear: ["onesie_dino"], bg: "#dcebd4", word: ["ROAR.", "#2a9a55"] },
  { name: "Outside", tile: "hat_beanie", wear: ["hat_beanie", "bag_backpack", "glasses_aviator"], bg: "#f2e2bf", word: ["OUTSIDE", "#e0811b"] },
  { name: "Sharp", tile: "jacket_tux", wear: ["jacket_tux", "glasses_aviator"], bg: "#14161a", dark: true, word: ["SHARP.", SNOW] },
];

// The hero: for each suggestion, the room of his house it goes in and what he says back; anything else you type gets
// OTHER. He promises nothing the app may not do: he says what he kept. The big word and its colour for each moment.
const REPLIES = {
  "Mum's birthday is Friday.": ["the living room", "Friday, Mum's birthday. Written down."],
  "I'm off sugar this month.": ["the kitchen", "No sugar till the month ends. Written down."],
  "Badminton on Saturdays.": ["the gym", "Saturdays are for badminton. Written down."],
};
const OTHER = ["his house", "Written down. You can read it any time."];
const FLOW = { listening: ["LISTENING", "#0aa5c4"], thinking: ["THINKING", "#7357f6"], kept: ["KEPT.", "#10a765"], erased: ["ERASED.", INK, "#b9b6b0"] };

let stage = null, curl = null, wardrobe = null;              // set once he has loaded (the page still reads without him)
let here = -1;                                               // the chapter he is in
let round = null;                                            // the timer that takes the acts or the looks round

// ---- the big word ------------------------------------------------------------------------------------------------
const poster = $("poster");
const narrow = () => innerWidth <= 820;
let shown = null;
function fit(el) {
  el.style.fontSize = "100px";
  el.style.fontSize = Math.min((100 * innerWidth * (narrow() ? 0.92 : 0.95)) / el.scrollWidth, innerHeight * (narrow() ? 0.2 : 0.42)) + "px";
}
function word(text, colour) {
  if (dark && colour === INK) colour = MOON;
  if (shown && shown.dataset.key === text + colour) return;
  const el = document.createElement("div");
  el.className = "word";
  el.dataset.key = text + colour;
  el.style.color = colour;
  for (const ch of text) el.append(Object.assign(document.createElement("span"), { textContent: ch }));
  poster.append(el);
  fit(el);
  const old = shown;
  shown = el;
  [...el.children].forEach((s, i) =>                         // the new word rises once the old one is on its way out
    s.animate([{ transform: "translateY(105%)" }, { transform: "none" }], { duration: still ? 0 : 1000, delay: still ? 0 : (old ? 300 : 120) + i * 40, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" }));
  if (!old) return;
  const out = [...old.children].map((s, i) =>
    s.animate([{ transform: "none" }, { transform: "translateY(-105%)" }], { duration: still ? 0 : 480, delay: still ? 0 : i * 18, easing: "cubic-bezier(.7,0,.84,0)", fill: "forwards" }));
  out[out.length - 1].onfinish = () => old.remove();
}

// The studio for a chapter or a look: its colour, light or dark, and the word. Lights off: every light room is the night.
let dark = false, asked = null, lit = "";
function scene(bg, isDark, w) {
  asked = [bg, isDark, w];
  if (!lightsOn && !isDark) { bg = NIGHT; isDark = true; }
  dark = !!isDark;
  const css = document.documentElement.style;
  css.setProperty("--bg", bg);
  css.setProperty("--ink", dark ? SNOW : INK);
  document.body.classList.toggle("dark", dark);
  const key = dark ? "dark" : bg;                            // dark rooms are all lit the same way: by him
  if (curl && key !== lit) { lit = key; relight(bg); }
  word(...w);
}

// He is lit by the room he stands in. The app's stage knows two rooms, navy and white; here every chapter has its own
// colour, so a light room's colour comes up off the floor onto him and into his shadow. A dark room keeps the app's
// lamps. How strong his own glow and his shadow are, by day and in the dark, is eased in frame().
let LAMPS = null, EDGE = 0, pool = null, contact = null;
function relight(bg) {
  const c = new THREE.Color(bg);
  const sky = { ...LAMPS.sky, low: c.clone().multiplyScalar(0.35).toArray(), high: new THREE.Color(1, 1, 1).lerp(c, 0.25).toArray() };
  stage.studio = dark ? LAMPS : { ...LAMPS, sky };
  stage.setBackground(dark ? "navy" : "white");
  contact.material.color.copy(stage.floor.material.color.copy(c.multiplyScalar(0.05)));   // a shadow is the room's colour, darker
}
const wear = (list) => wardrobe && wardrobe.show(list.map((id) => ({ id })));

// ---- 00 · the hero: tell him something ----------------------------------------------------------------------------
const card = $("card");
for (let i = 0; i < 36; i++) {
  const bar = document.createElement("i");
  bar.style.setProperty("--h", (0.25 + Math.random() * 0.75).toFixed(2));
  bar.style.setProperty("--d", (0.18 + Math.random() * 0.3).toFixed(2) + "s");
  $("wave").append(bar);
}
let clock = null;
function cardState(state, label) {
  card.dataset.state = state;
  $("cardState").textContent = label;
  document.documentElement.style.setProperty("--accent", FLOW[state][2] || FLOW[state][1]);
}
let run = 0, touched = false;
async function tell(text) {
  text = text.trim().replace(/\s+/g, " ").slice(0, 90);
  if (!text || here !== 0) return;
  const id = ++run;
  const wait = (s) => new Promise((go) => setTimeout(go, s * 1000)).then(() => { if (id !== run) throw "newer"; });
  const said = /[.!?]$/.test(text) ? text : text + ".";
  const [kind, reply] = REPLIES[said] || OTHER;

  document.body.classList.add("telling");
  card.hidden = false;
  requestAnimationFrame(() => card.classList.add("on"));
  card.querySelectorAll(".steps li").forEach((li) => li.classList.remove("done"));
  $("cardReply").classList.remove("on");
  $("cardSaid").classList.remove("gone");
  $("erase").hidden = true;
  $("cardKind").textContent = kind;
  $("cardSaid").textContent = "";
  const from = performance.now();
  clearInterval(clock);
  clock = setInterval(() => { $("cardTime").textContent = "00:" + String(Math.floor((performance.now() - from) / 1000)).padStart(2, "0"); }, 250);
  try {
    cardState("listening", "Listening");
    word(FLOW.listening[0], FLOW.listening[1]);
    curl?.be("follow");                                      // his listening move, eyes on you
    for (let i = 1; i <= said.length; i++) { $("cardSaid").textContent = said.slice(0, i); await wait(1.3 / said.length); }
    await wait(0.9);
    card.querySelector('[data-step="heard"]').classList.add("done");
    cardState("thinking", "Thinking");
    word(FLOW.thinking[0], FLOW.thinking[1]);
    curl?.be("think");
    await wait(1.1);
    card.querySelector('[data-step="placed"]').classList.add("done");
    await wait(1.0);
    card.querySelector('[data-step="kept"]').classList.add("done");
    cardState("kept", "Kept");
    word(FLOW.kept[0], FLOW.kept[1]);
    curl?.be("idle");
    curl?.play("nod");
    curl?.showFace("joy", 2.4);
    $("cardReply").textContent = reply;
    $("cardReply").classList.add("on");
    $("erase").hidden = false;                               // what he keeps is yours to erase: try it
    clearInterval(clock);
    await wait(7);
    word(...CHAPTERS[0].word);
    document.querySelectorAll(".chips .on").forEach((b) => b.classList.remove("on"));
  } catch (newer) { /* a newer telling, or another chapter, took over */ }
}
$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  touched = true;
  tell($("say").value);
  $("say").value = "";
});
$("chips").addEventListener("click", (e) => {
  const chip = e.target.closest("button");
  if (!chip) return;
  touched = true;
  document.querySelectorAll(".chips .on").forEach((b) => b.classList.remove("on"));
  chip.classList.add("on");
  tell(chip.textContent);
});
$("say").addEventListener("focus", () => (touched = true));
$("erase").addEventListener("click", () => {
  const id = ++run;                                          // the telling ends here
  $("erase").hidden = true;
  cardState("erased", "Erased");
  word(FLOW.erased[0], FLOW.erased[1]);
  $("cardSaid").classList.add("gone");
  card.querySelectorAll(".steps li").forEach((li) => li.classList.remove("done"));
  $("cardReply").textContent = "Gone. I don't know it any more.";
  curl?.be("idle");
  curl?.play("nod");
  document.querySelectorAll(".chips .on").forEach((b) => b.classList.remove("on"));
  setTimeout(() => { if (id === run && here === 0) word(...CHAPTERS[0].word); }, 3600);
});

// ---- 02 · what he does: one line open at a time, going round until you pick one -----------------------------------------
const acts = [...document.querySelectorAll("#acts li")];
let actAt = 0;
function act(i, mine) {
  actAt = i;
  acts.forEach((li, n) => li.classList.toggle("on", n === i));
  const { clip, word: w } = acts[i].firstElementChild.dataset;
  scene(CHAPTERS[2].bg, false, [w, ACT_COLOUR]);
  curl?.be(clip);
  clearTimeout(round);
  if (mine) $("acts").classList.add("held");
  else if (!$("acts").classList.contains("held")) round = setTimeout(() => here === 2 && act((i + 1) % acts.length), ACT_EVERY * 1000);
}
acts.forEach((li, i) => li.firstElementChild.addEventListener("click", () => act(i, true)));

// ---- 03 · his wardrobe: the app's own tiles, one look on at a time ------------------------------------------------------
let look = 0, picked = false;
function dress(i, mine) {
  look = i;
  const L = LOOKS[i];
  [...$("looks").children].forEach((b, n) => { b.classList.toggle("on", n === i); b.setAttribute("aria-pressed", n === i); });
  scene(L.bg, L.dark, L.word);
  wear(L.wear);
  curl?.be("idle");
  curl?.play("hop");                                         // a little hop into the new clothes
  clearTimeout(round);
  if (mine) picked = true;
  else if (!picked) round = setTimeout(() => here === 3 && dress((i + 1) % LOOKS.length), LOOK_EVERY * 1000);
}
LOOKS.forEach((L, i) => {
  const b = Object.assign(document.createElement("button"), { type: "button" });
  b.append(Object.assign(new Image(), { src: `${WEAR}app-tiles/${L.tile}.png`, alt: "" }), L.name);
  b.addEventListener("click", () => dress(i, true));
  $("looks").append(b);
});

// ---- the light switch: off, and he is the lamp -----------------------------------------------------------------------
$("lights").setAttribute("aria-pressed", lightsOn);
$("lights").addEventListener("click", (e) => {
  lightsOn = !lightsOn;
  e.currentTarget.setAttribute("aria-pressed", lightsOn);
  if (asked) scene(...asked);
});

// ---- arriving at a chapter ---------------------------------------------------------------------------------------
const panes = [...document.querySelectorAll(".pane")], ticks = [...$("rail").children];
function arrive(k) {
  here = k;
  run++;                                                     // a telling in the hero stops where it is
  document.documentElement.style.removeProperty("--accent");
  clearInterval(clock);
  clearTimeout(round);
  document.body.classList.remove("telling");
  card.classList.remove("on");
  document.querySelectorAll(".chips .on").forEach((b) => b.classList.remove("on"));
  const c = CHAPTERS[k];
  if (c.id === "does") act(actAt);
  else if (c.id === "wardrobe") dress(look);
  else {
    scene(c.bg, c.dark, c.word);
    curl?.be(c.clip);
  }
  if (c.id !== "wardrobe") wear(c.wear === "look" ? LOOKS[look].wear : c.wear || []);
}

// ---- he looks toward your pointer; a tap on him is the app's own reaction ---------------------------------------------
const canvas = $("stage");
const aim = { x: 0, y: 0 }, now = { x: 0, y: 0 };
addEventListener("pointermove", (e) => { aim.x = (e.clientX / innerWidth) * 2 - 1; aim.y = (e.clientY / innerHeight) * 2 - 1; });
document.documentElement.addEventListener("pointerleave", () => { aim.x = aim.y = 0; });
addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") aim.x = aim.y = 0; });   // a finger lifted: he looks ahead again
let press = null;
canvas.addEventListener("pointerdown", (e) => {
  const hit = curl && stage.pick(e.clientX, e.clientY);
  if (!hit) return;
  touched = true;
  press = { hit, timer: setTimeout(() => { curl.cuddle(); press = null; }, 550) };   // press and hold: a cuddle
});
addEventListener("pointerup", () => {
  if (!press) return;
  clearTimeout(press.timer);
  curl.tap(press.hit);                                       // curl → boing, arm → a wave, face → surprised, body → a poke
  press = null;
});
addEventListener("pointercancel", () => { if (press) clearTimeout(press.timer); press = null; });   // the touch became a scroll
let hovered = 0;
canvas.addEventListener("pointermove", (e) => {
  if (!curl || performance.now() - hovered < 80) return;
  hovered = performance.now();
  canvas.style.cursor = stage.pick(e.clientX, e.clientY) ? "pointer" : "";
});

// ---- every frame: where the scroll is, the chapter's pane, the camera on him -------------------------------------------
const pose = [...CHAPTERS[0].pose], want = [0, 0, 0, 0], middle = new THREE.Vector3();
const spots = [document.querySelector(".studio"), document.querySelector(".shade")];
let follow = 1, pane = -2, near = -1, since = 0, pushed = 0, last = performance.now(), night = 0, spot = "";
const foot = document.querySelector(".foot");
const ease = (u) => u * u * (3 - 2 * u);
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min((t - last) / 1000, 0.1);
  last = t;
  const p = Math.max(0, Math.min(scrollY / panes[0].parentElement.offsetHeight, LAST));
  const k = Math.round(p);
  const on = Math.abs(p - k) < 0.32 ? k : -1;                // between two chapters no pane is up
  if (on !== pane) {
    pane = on;
    panes.forEach((el, i) => { el.classList.toggle("on", i === on); el.inert = i !== on; });
  }
  if (k !== near) { near = k; since = t; ticks.forEach((a, i) => a.classList.toggle("on", i === k)); }
  if (near !== here && (t - since > 140 || here < 0)) arrive(near);   // once the scroll has settled on it for a moment
  const over = Math.max(0, Math.round(innerHeight - foot.getBoundingClientRect().top));   // the footer pushes the last screen up, like a page
  if (over !== pushed) document.documentElement.style.setProperty("--over", (pushed = over) + "px");
  if (!curl) return;

  const a = Math.floor(p), b = Math.min(a + 1, LAST), u = ease(p - a), key = narrow() ? "m" : "pose";
  const glide = still ? 1 : 1 - Math.exp(-5 * dt), drift = still ? 1 : 1 - Math.exp(-3 * dt);
  for (let i = 0; i < 4; i++) {
    want[i] = CHAPTERS[a][key][i] + (CHAPTERS[b][key][i] - CHAPTERS[a][key][i]) * u;
    pose[i] += (want[i] - pose[i]) * glide;
  }
  now.x += (aim.x - now.x) * drift;
  now.y += (aim.y - now.y) * drift;
  follow += ((CHAPTERS[near].clip === "sleep" || still ? 0 : 1) - follow) * drift;   // asleep, he does not look round
  curl.root.rotation.set(now.y * 0.1 * follow, pose[3] + now.x * 0.5 * follow, 0);

  const [fill, x, y] = pose, H = stage.H, cam = stage.camera;
  night += ((dark ? 1 : 0) - night) * drift;                 // his own light: all of it in the dark, a hint by day (as a lamp's is)
  curl.pearl.uRim.value.y = EDGE * (0.3 + 0.7 * night);      // the cyan at his outline
  stage.final.uniforms.uHaze.value = 0.2 + 0.8 * night;      // the halo round him
  pool.material.opacity = (0.08 + 0.26 * night) * Math.min(curl.glow, 1.4);   // his light on the floor, as bright as his curl is
  pool.scale.setScalar((1.1 + 0.6 * night) * H);
  contact.material.opacity = 0.58 - 0.3 * night;             // in the dark he throws less of a shadow
  stage.floor.material.opacity = 0.22 - 0.1 * night;
  const d = H / fill / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));    // far enough that he takes that much of the screen
  const pan = still ? 0 : now.x * 0.03, tilt = 0.07 - (still ? 0 : now.y * 0.02);   // the camera drifts a little with your pointer
  middle.set(0, 0.5 * H, 0);
  cam.position.set(Math.sin(pan) * Math.cos(tilt) * d, middle.y + Math.sin(tilt) * d, Math.cos(pan) * Math.cos(tilt) * d);
  cam.lookAt(middle);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  cam.setViewOffset(w, h, (0.5 - x) * w, (0.5 - y) * h, w, h);                  // slide the picture so his middle sits at (x, y)
  const at = `--hx: ${Math.round(x * w)}px; --hy: ${Math.round(y * h) - pushed}px; --hr: ${Math.round((fill * h) / 2)}px`;
  if (at !== spot) spots.forEach((el) => (el.style.cssText = spot = at));        // the room's light and its shade stay on him
  poster.style.translate = `${-now.x * 14}px ${-now.y * 6 - pushed}px`;
  wardrobe.step(dt);
  stage.render(dt);
}
addEventListener("resize", () => { if (stage) stage.resize(); if (shown) fit(shown); });

// ---- load him ----------------------------------------------------------------------------------------------------
THREE.DefaultLoadingManager.onProgress = (_, done, total) => {
  $("bar").style.setProperty("--p", done / total);
  $("pct").textContent = Math.round((100 * done) / total);
};
try {
  stage = new Stage(canvas, { background: "white", controls: false });
  const him = await Companion.load(WEB);
  him.sounds = null;                                         // a website stays quiet
  stage.add(him);
  stage._place = () => {};                                   // the camera is placed every frame here, not by the stage
  const H = stage.H, sun = stage.scene.children.find((o) => o.isDirectionalLight && o.castShadow);
  sun.position.set(1.1 * H, 2.6 * H, 0.9 * H);               // the key from the front right: his shadow falls behind him, to the left
  const reach = 3.2 * H;                                     // a wider shadow, and a floor that ends inside it: no edge shows
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  stage.floor.geometry.dispose();
  stage.floor.geometry = new THREE.CircleGeometry(2.6 * H, 64);
  LAMPS = stage.studio;                                      // the app's own lamps
  EDGE = him.pearl.uRim.value.y;
  const soft = document.createElement("canvas");             // on the floor under him: his light, and the dark where he stands
  soft.width = soft.height = 128;
  const pen = soft.getContext("2d"), fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 16; i++) fade.addColorStop(i / 16, `rgba(255,255,255,${(Math.exp(-4.5 * (i / 16) ** 2) * (1 - (i / 16) ** 4)).toFixed(4)})`);
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 128, 128);
  const bell = new THREE.CanvasTexture(soft);
  [pool, contact] = [LAMP, "#000"].map((color, i) => {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ map: bell, color, opacity: 0.58, transparent: true, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = (i - 2) * 0.0002;                      // a hair under the floor that takes his shadow, which is drawn over them
    disc.renderOrder = i - 2;
    stage.scene.add(disc);
    return disc;
  });
  contact.scale.setScalar(0.5 * H);
  wardrobe = new Wardrobe(him, WEAR);
  curl = him;
  for (const id of new Set([...LOOKS.flatMap((L) => L.wear), ...PYJAMAS])) fetch(`${WEAR}${id}.glb`);   // warm the cache
} catch (problem) {
  console.error("Curl could not be shown:", problem);        // no 3D here: the page still reads, without him
}
here = -1;                                                   // arrive again, now that he is here
const first = CHAPTERS[Math.round(Math.min(scrollY / innerHeight, LAST))][narrow() ? "m" : "pose"];
first.forEach((v, i) => (pose[i] = i ? v : v * 0.84));       // he starts a little further off: the camera moves in as he appears
document.body.classList.add("ready");
requestAnimationFrame(frame);

// if nobody does anything, he shows what he does with the first suggestion
setTimeout(() => {
  if (touched || here !== 0 || scrollY > 10) return;
  const chip = document.querySelector(".chips button");
  chip.classList.add("on");
  tell(chip.textContent);
}, 5200);
