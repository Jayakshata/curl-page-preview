
















import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const WEB = "../web/";
const MODELS = "./models/";


const PAL = globalThis.homeLight                       
  ? { fill: 0xfbfbf9, floor: 0xf3f3f0, ink: 0x101013, dim: 0x2e2e33, faint: 0x6e6d68, accent: 0x0097ad,
      gridDot: 0xb9b7b0, gridCross: 0x9d9b94, sky: 0xf6f6f3 }   
  : { fill: 0x101010, floor: 0x0d0d0d, ink: 0xd9d8d4, dim: 0x8a8881, faint: 0x514f4a, accent: 0x00e5ff,
      gridDot: 0x3a3934, gridCross: 0x55534c, sky: 0x0a0a0a };
const TONE = { ink: [PAL.ink, 0.68], dim: [PAL.dim, 0.55], faint: [PAL.faint, 0.5], accent: [PAL.accent, 0.85] };

const LIFT = globalThis.homeLight ? 1.45 : 1;
const GLOW = new THREE.Color(PAL.accent).multiplyScalar(1.8);   

const HER_M = 1.15;
const S = 0.3 / HER_M;

const FILL = new THREE.MeshBasicMaterial({ color: PAL.fill, side: THREE.DoubleSide,
  polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
const KEPT_FILL = new THREE.MeshBasicMaterial({ color: PAL.accent, transparent: true, opacity: 0.14, depthWrite: false,
  side: THREE.DoubleSide });
const KEPT_LINE = new THREE.LineBasicMaterial({ color: GLOW.clone(), transparent: true });
const lineMats = new Map();
function lineMat(color, opacity) {
  const key = `${color.isColor ? color.toArray().join(",") : color}|${opacity}`;
  if (!lineMats.has(key)) lineMats.set(key, new THREE.LineBasicMaterial({ color, transparent: true, opacity: Math.min(1, opacity * LIFT) }));
  return lineMats.get(key);
}
const lineOf = (tone, opacity) => (tone === "kept" ? KEPT_LINE : lineMat(TONE[tone][0], opacity ?? TONE[tone][1]));


function bare(geometry, matrix) {
  const src = geometry.getAttribute("position");
  const xyz = new Float32Array(src.count * 3);
  for (let i = 0; i < src.count; i++) xyz.set([src.getX(i), src.getY(i), src.getZ(i)], i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(xyz, 3));
  g.setIndex(geometry.index ? Array.from(geometry.index.array) : [...Array(src.count).keys()]);
  if (matrix) g.applyMatrix4(matrix);
  return g;
}

const edgesOf = (geometry, angle) => new THREE.EdgesGeometry(mergeVertices(geometry, 1e-4), angle);
function segs(flat, material) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(flat, 3));
  return new THREE.LineSegments(g, material);
}

function bp(geometry, tone = "dim", opacity, angle = 20) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geometry, tone === "kept" ? KEPT_FILL : FILL),
        new THREE.LineSegments(edgesOf(bare(geometry), angle), lineOf(tone, opacity)));
  return g;
}



let SHAPES = [];
function box(x, y, z, w, h, d, tone = "dim", opacity = 0.5, rotation) {
  SHAPES.push({ geometry: new THREE.BoxGeometry(w, h, d), at: [x, y, z], rotation, tone, opacity });
}
function cyl(x, y, z, r, h, sides = 12, tone = "dim", opacity = 0.5, rotation, rTop = r) {
  SHAPES.push({ geometry: new THREE.CylinderGeometry(rTop, r, h, sides), at: [x, y, z], rotation, tone, opacity });
}
function drawShapes(parent) {
  const shapes = SHAPES;
  SHAPES = [];
  if (!shapes.length) return parent;
  const fills = [], lines = new Map();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  for (const s of shapes) {
    m.compose(new THREE.Vector3(...s.at), q.setFromEuler(new THREE.Euler(...(s.rotation || [0, 0, 0]))), one);
    const g = bare(s.geometry, m);
    fills.push(g);
    const mat = lineOf(s.tone, s.opacity);
    if (!lines.has(mat)) lines.set(mat, []);
    lines.get(mat).push(edgesOf(g, 20));
  }
  parent.add(new THREE.Mesh(mergeGeometries(fills), shapes[0].tone === "kept" ? KEPT_FILL : FILL));
  for (const [mat, list] of lines) parent.add(new THREE.LineSegments(mergeGeometries(list), mat));
  return parent;
}

function drawn(build) {
  const waiting = SHAPES;
  SHAPES = [];
  build();
  const group = drawShapes(new THREE.Group());
  SHAPES = waiting;
  return group;
}



const SCALE = { k_bathroom_sink: 1.6, k_bathroom_mirror: 1.7, k_speaker: 1.4, k_laptop: 1.4, k_screen: 1.5,
  k_keyboard: 1.5, k_stool: 1.6, k_bear: 1.5, k_plant_small: 2.6, k_pillow: 1.9, door: 2.05, kettle: 0.8, stove: 1.1,
  car_hatch: 1.2, n_tree_round: 3.2, n_tree_oak: 3.6, n_bush: 3, n_flowers: 1.7, n_rock: 1, n_grass: 1.6, n_fence: 2.6,
  n_lamp_post: 2.4 };
const scaleOf = (model) => SCALE[model] ?? (model.startsWith("k_") ? 2.1 : model.startsWith("f_") ? 0.4 : 1);
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const scenes = new Map(), protos = new Map();
function sceneOf(model) {
  if (!scenes.has(model)) scenes.set(model, loader.loadAsync(MODELS + model + ".glb").then((gltf) => gltf.scene));
  return scenes.get(model);
}

function proto(model, tone) {
  const key = `${model}|${tone}`;
  if (!protos.has(key)) protos.set(key, sceneOf(model).then((scene) => {
    scene.updateMatrixWorld(true);
    const fills = [], edges = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = bare(o.geometry, o.matrixWorld);
      fills.push(g);
      edges.push(edgesOf(g, 24));
    });
    const fill = mergeGeometries(fills);
    fill.computeBoundingBox();
    const group = new THREE.Group();
    group.add(new THREE.Mesh(fill, tone === "kept" ? KEPT_FILL : FILL),
              new THREE.LineSegments(mergeGeometries(edges), lineOf(tone)));
    return { group, box: fill.boundingBox };
  }));
  return protos.get(key);
}


async function prop(parent, model, x, z, { yaw = 0, lift = 0, tone = "dim", scale = 1 } = {}) {
  const { group, box: b } = await proto(model, tone);
  const s = scaleOf(model) * scale;
  const inner = group.clone();
  inner.scale.setScalar(s);
  inner.position.set((-(b.min.x + b.max.x) / 2) * s, -b.min.y * s, (-(b.min.z + b.max.z) / 2) * s);
  const outer = new THREE.Group();
  outer.add(inner);
  outer.position.set(x, lift, z);
  outer.rotation.y = yaw;
  outer.userData.model = model;                             
  parent.add(outer);
  return outer;
}




const WALL_H = 2.7, CUT = 1.05, WALL_T = 0.14;
const E = Math.PI / 2;                                      
const ROOMS = [
  { name: "BEDROOM", x0: -8, x1: -2.5, z0: -12, z1: -7, floor: "planks", label: [-7.75, -7.3] },
  { name: "DRESSING ROOM", x0: -2.5, x1: 0.5, z0: -12, z1: -7, floor: "planks", label: [-2.3, -7.3] },
  { name: "BATHROOM", x0: 0.5, x1: 3.5, z0: -12, z1: -7, floor: "small", label: [0.75, -7.3] },
  { name: "GYM", x0: 3.5, x1: 8, z0: -12, z1: -7, floor: "mats", label: [3.75, -7.3] },
  { name: "", x0: -8, x1: 8, z0: -7, z1: -5, floor: "planks" },
  { name: "STUDY", x0: -8, x1: -3.5, z0: -5, z1: 0, floor: "planks", label: [-7.75, -0.3] },
  { name: "LIVING ROOM", x0: -3.5, x1: 3, z0: -5, z1: 0, floor: "planks", label: [-2.6, -4.75] },
  { name: "KITCHEN", x0: 3, x1: 8, z0: -5, z1: 0, floor: "tiles", label: [3.25, -0.3] },
];


const WALL_PIECES = [];
function wall(along, at, a, b, top, bottom = 0) {
  if (b - a < 0.01) return;
  WALL_PIECES.push(along === "x"
    ? { x0: a, x1: b, z0: at - WALL_T / 2, z1: at + WALL_T / 2, bottom, top }
    : { x0: at - WALL_T / 2, x1: at + WALL_T / 2, z0: a, z1: b, bottom, top });
}

function pieces(parent) {
  return WALL_PIECES.map((w) => {
    const g = new THREE.BoxGeometry(w.x1 - w.x0, w.top - w.bottom, w.z1 - w.z0);
    g.translate((w.x0 + w.x1) / 2, (w.bottom + w.top) / 2, (w.z0 + w.z1) / 2);
    const object = new THREE.Group();
    object.add(new THREE.Mesh(g, FILL.clone()), new THREE.LineSegments(edgesOf(bare(g), 20), lineOf("dim", 0.5).clone()));
    parent.add(object);
    return { ...w, object };
  });
}
const PROPS = [];                                           

function run(along, at, from, to, height, holes = []) {
  let cursor = from;
  for (const [a, b, sill = 0, head = 2.1] of holes) {
    wall(along, at, cursor, a, height);
    if (sill > 0) {
      wall(along, at, a, b, sill);
      const mid = (a + b) / 2, top = Math.min(head, height);
      if (along === "x") box(mid, (sill + top) / 2, at, 0.04, top - sill, 0.05, "dim", 0.45);
      else box(at, (sill + top) / 2, mid, 0.05, top - sill, 0.04, "dim", 0.45);
    }
    if (head < height) wall(along, at, a, b, height, head);
    cursor = b;
  }
  wall(along, at, cursor, to, height);
}
function shell() {
  
  run("x", -12, -8, 8, WALL_H, [[-6.2, -4.2, 0.95], [1.5, 2.5, 1.6], [5.0, 7.0, 0.95]]);
  run("z", -8, -12, 0, WALL_H, [[-10.5, -8.5, 0.95], [-3.5, -1.5, 0.95]]);
  run("z", 8, -12, 0, WALL_H, [[-10.5, -8.5, 0.95], [-1.5, -0.6, 1.15]]);
  run("x", 0, -8, 8, CUT, [[1.55, 2.65]]);
  
  
  run("x", -7, -8, 8, CUT, [[-5.2, -3.6], [-1.8, -0.2], [1.3, 2.7], [4.85, 6.65]]);
  run("x", -5, -8, -3.5, CUT, [[-6.6, -5.0]]);
  run("x", -5, 3, 8, CUT, [[4.6, 6.6]]);
  
  run("z", -2.5, -12, -7, WALL_H, [[-8.9, -7.5]]);
  run("z", 0.5, -12, -7, WALL_H);
  run("z", 3.5, -12, -7, WALL_H);
  run("z", -3.5, -5, 0, WALL_H);
}


function floors(parent) {
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), new THREE.MeshBasicMaterial({ color: PAL.floor }));
  slab.rotation.x = -Math.PI / 2;
  slab.position.set(0, -0.04, -6);
  parent.add(slab);
  const L = [], y = -0.035;
  for (const r of ROOMS) {
    const step = { planks: 0.2, tiles: 0.6, small: 0.3, mats: 1.0 }[r.floor];
    let row = 0;
    for (let z = r.z0 + step; z < r.z1 - 1e-3; z += step, row++) {
      L.push(r.x0, y, z, r.x1, y, z);
      if (r.floor === "planks") {                           
        for (let x = r.x0 + ((row * 0.53) % 1.3) + 0.2; x < r.x1 - 0.1; x += 1.3) L.push(x, y, z, x, y, z - step);
      }
    }
    if (r.floor !== "planks") for (let x = r.x0 + step; x < r.x1 - 1e-3; x += step) L.push(x, y, r.z0, x, y, r.z1);
  }
  parent.add(segs(L, lineMat(PAL.faint, 0.42)));
  for (const r of ROOMS) if (r.label) label(parent, r.name, ...r.label);
}

function label(parent, text, x, z) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.font = "500 34px 'IBM Plex Mono', Menlo, monospace";
  ctx.letterSpacing = "6px";
  ctx.fillStyle = "#8a8881";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 4, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.3),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(x + 1.2, -0.03, z);
  parent.add(plane);
}

async function furnish(house) {
  const all = [];
  const P = (model, x, z, opts) => all.push(prop(house, model, x, z, opts).then((object) => {
    if (!model.includes("rug")) PROPS.push(object);         
    return object;
  }));

  
  P("k_table", -3.075, -2.5, { yaw: E, scale: 0.75 });
  P("k_tv", -3.2, -2.5, { yaw: E, lift: 0.52, tone: "ink" });
  P("k_speaker", -3.2, -3.55, { yaw: E });
  P("k_speaker", -3.2, -1.45, { yaw: E });
  P("k_rug", -1.1, -2.5, { yaw: E, lift: -0.025 });
  P("k_table_coffee", -1.1, -2.5, { yaw: E });
  P("k_sofa", 0.85, -2.5, { yaw: -E, tone: "ink" });
  P("k_lounge_chair", -1.1, -0.55, { yaw: Math.PI });
  P("k_lamp_floor", 1.55, -1.1);
  P("k_lamp_floor", -3.1, -0.4);
  P("k_plant", -3.0, -4.5);
  P("k_plant", 0.2, -0.45);
  P("k_shelf_low", -2.45, -0.335, { yaw: Math.PI, tone: "ink" });
  P("door", 2.1, 0, { tone: "ink" });
  P("k_coat_rack", 2.95, -0.45);

  
  
  const RUN = 7.455;                                        
  P("k_fridge_large", 7.505, -4.385, { yaw: -E, tone: "ink" });
  P("k_kitchen_cabinet", RUN, -3.385, { yaw: -E });
  P("stove", 7.575, -2.66, { yaw: -E, tone: "ink" });
  P("k_hood", 7.63, -2.66, { yaw: -E, lift: 1.78 });
  P("k_kitchen_cabinet", RUN, -1.935, { yaw: -E });
  P("k_kitchen_sink", RUN, -1.035, { yaw: -E });
  P("k_kitchen_upper", 7.7, -3.385, { yaw: -E, lift: 1.6 });
  P("k_kitchen_upper", 7.7, -1.935, { yaw: -E, lift: 1.6 });
  P("k_microwave", 7.55, -3.385, { yaw: -E, lift: 0.945 });
  P("k_coffee_machine", 7.335, -1.935, { yaw: -E, lift: 0.945 });
  P("k_kitchen_cabinet", 4.905, -2.75, { yaw: E, tone: "ink" });
  P("k_stool", 4.13, -2.95, { yaw: E });
  P("k_stool", 4.13, -2.55, { yaw: E });
  P("k_trashcan", 7.62, -0.35, { yaw: -E, scale: 0.6 });

  
  P("k_desk", -7.52, -2.5, { yaw: E, tone: "ink" });
  P("k_chair_desk", -6.75, -2.5, { yaw: -E });
  P("k_screen", -7.72, -2.75, { yaw: E, lift: 0.81 });
  P("k_keyboard", -7.4, -2.75, { yaw: E, lift: 0.81 });
  P("k_plant_small", -7.65, -1.9, { lift: 0.81 });
  P("k_shelf", -3.835, -1.4, { yaw: -E, tone: "ink" });
  P("k_shelf", -3.835, -2.25, { yaw: -E, tone: "ink" });
  P("k_lamp_floor", -7.6, -4.55);
  P("k_plant", -7.5, -0.45);
  P("k_lounge_chair", -5.4, -0.55, { yaw: Math.PI });

  
  P("k_bed_double", -5.25, -10.75, { tone: "ink" });
  P("k_side_table", -6.65, -11.65);
  P("k_side_table", -3.85, -11.65);
  P("k_lamp_floor", -7.6, -11.6);
  P("k_rug", -5.25, -8.6, { lift: -0.025 });
  P("k_lounge_chair", -7.4, -8.0, { yaw: E });
  P("k_plant", -3.0, -11.55);
  P("k_shelf_low", -7.665, -9.9, { yaw: E });

  
  for (const x of [-1.88, -1.04, -0.2]) P("k_wardrobe", x, -11.665, { tone: "ink" });
  P("k_shelf_low", -2.165, -10.6, { yaw: E });
  P("k_rug_round", -1.0, -9.3, { lift: -0.025 });
  P("k_coat_rack", 0.15, -7.45);
  box(-2.41, 0.98, -9.45, 0.04, 1.75, 0.62, "ink", 0.55);                
  for (const z of [-10.5, -8.0]) {                                       
    cyl(0.12, 0.8, z, 0.02, 1.6, 8, "ink", 0.6);
    box(0.12, 0.015, z, 0.4, 0.03, 0.06, "dim", 0.55);
  }
  cyl(0.12, 1.6, -9.25, 0.015, 2.5, 8, "ink", 0.6, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 9; i++) if (i !== 4 && i !== 5) house.add(put(garment(i % 3 ? 0.68 : 0.95, "dim"), 0.12, 1.55, -10.25 + i * 0.26));

  
  P("k_shower", 2.84, -11.32, { tone: "ink" });
  P("k_toilet", 1.07, -11.2, { yaw: E });
  P("k_bathroom_sink", 0.8, -9.6, { yaw: E, tone: "ink" });
  P("k_bathroom_mirror", 0.69, -9.6, { yaw: E, lift: 1.22, tone: "ink" });
  P("k_washer", 3.02, -9.0, { yaw: -E });
  box(3.38, 1.25, -10.1, 0.04, 0.04, 0.8, "dim", 0.5);                   
  box(1.45, -0.03, -9.6, 0.5, 0.02, 0.8, "dim", 0.4);                    

  
  
  for (const build of [() => treadmill(7.0, -11.1), () => bench(4.6, -10.4), () => rack(3.75, 5.95, -11.72)]) {
    const kit = drawn(build);                               
    house.add(kit);
    PROPS.push(kit);
  }
  for (const [z, r] of [[-9.0, 0.12], [-8.6, 0.14], [-8.2, 0.16]]) cyl(3.85, r, z, r, 2 * r, 10, "ink", 0.6);
  for (const x of [4.4, 5.15]) box(x, -0.03, -8.4, 0.7, 0.02, 1.9, "dim", 0.45);
  P("k_box", 3.85, -7.45);

  
  box(-0.75, -0.03, -6.0, 11.5, 0.02, 0.95, "dim", 0.4);
  P("k_side_table", -7.6, -6.0, { yaw: E });
  P("k_plant_small", -7.6, -6.0, { lift: 0.55 });

  shell();
  drawShapes(house);
  await Promise.all(all);
  return pieces(house);
}
function put(object, x, y, z, yaw = 0) {
  object.position.set(x, y, z);
  object.rotation.y = yaw;
  return object;
}

function garment(length, tone) {
  const outline = [[-0.06, 0], [-0.2, -0.04], [-0.29, -0.3], [-0.22, -0.33], [-0.17, -0.18], [-0.18, -length],
                   [0.18, -length], [0.17, -0.18], [0.22, -0.33], [0.29, -0.3], [0.2, -0.04], [0.06, 0], [0, -0.07]];
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = bp(new THREE.ShapeGeometry(shape), tone, tone === "kept" ? undefined : 0.5, 1);
  const line = tone === "kept" ? KEPT_LINE : lineMat(PAL.ink, 0.55);
  g.add(segs([-0.2, 0, 0, 0, 0.07, 0, 0, 0.07, 0, 0.2, 0, 0, 0.2, 0, 0, -0.2, 0, 0,
              0, 0.07, 0, 0, 0.1, 0, 0, 0.1, 0, 0.025, 0.115, 0], line));
  return g;                                                 
}

function treadmill(x, z) {                                  
  box(x, 0.11, z, 1.75, 0.16, 0.78, "ink", 0.65);
  box(x - 0.82, 0.62, z - 0.34, 0.05, 1.05, 0.05, "dim", 0.55);
  box(x - 0.82, 0.62, z + 0.34, 0.05, 1.05, 0.05, "dim", 0.55);
  box(x - 0.86, 1.2, z, 0.08, 0.26, 0.62, "ink", 0.65);
  box(x - 0.905, 1.22, z, 0.004, 0.16, 0.36, "accent", 0.85);
  
  box(x - 0.5, 0.6, z - 0.34, 0.66, 0.035, 0.035, "dim", 0.5);
  box(x - 0.5, 0.6, z + 0.34, 0.66, 0.035, 0.035, "dim", 0.5);
}
function bench(bx, bz) {                                    
  const top = 0.46;
  box(bx - 0.3, top - 0.05, bz, 1.3, 0.1, 0.34, "ink", 0.75);
  box(bx - 0.8, (top - 0.1) / 2, bz, 0.06, top - 0.1, 0.3, "dim", 0.55);
  box(bx + 0.25, (top - 0.1) / 2, bz, 0.06, top - 0.1, 0.3, "dim", 0.55);
  for (const dz of [-0.62, 0.62]) {
    box(bx - 0.62, 0.62, bz + dz, 0.06, 1.24, 0.06, "ink", 0.7);
    box(bx - 0.56, 1.1, bz + dz, 0.14, 0.03, 0.05, "ink", 0.7);
  }
  box(bx - 0.62, 0.02, bz, 0.5, 0.04, 1.36, "dim", 0.5);
  cyl(bx - 0.56, 1.14, bz, 0.018, 1.7, 6, "ink", 0.65, [Math.PI / 2, 0, 0]);
}
function rack(x0, x1, z) {                                  
  const mid = (x0 + x1) / 2, n = 5;
  box(mid, 0.3, z, x1 - x0, 0.04, 0.42, "dim", 0.55);
  box(mid, 0.72, z, x1 - x0, 0.04, 0.42, "dim", 0.55);
  for (const x of [x0 + 0.03, x1 - 0.03]) box(x, 0.4, z, 0.05, 0.8, 0.42, "dim", 0.55);
  for (let i = 0; i < n; i++) {
    for (const y of [0.4, 0.82]) {
      const x = x0 + 0.3 + i * ((x1 - x0 - 0.6) / (n - 1));
      const r = 0.055 + (y > 0.5 ? 0.012 : 0.03) + i * 0.004;
      cyl(x, y, z - 0.11, r, 0.08, 10, "ink", 0.6, [Math.PI / 2, 0, 0]);
      cyl(x, y, z + 0.11, r, 0.08, 10, "ink", 0.6, [Math.PI / 2, 0, 0]);
      cyl(x, y, z, 0.018, 0.2, 6, "dim", 0.5, [Math.PI / 2, 0, 0]);
    }
  }
}


async function garden(parent) {
  const all = [];
  const P = (model, x, z, opts) => all.push(prop(parent, model, x, z, opts));
  const L = [], y = -0.03;
  const rect = (x0, x1, z0, z1) => L.push(x0, y, z0, x1, y, z0, x1, y, z0, x1, y, z1, x1, y, z1, x0, y, z1, x0, y, z1, x0, y, z0);
  rect(-6.3, -3.1, 0.15, 9.2);                                           
  rect(1.6, 2.6, 0.15, 9.2);                                             
  for (let z = 0.75; z < 9.2; z += 0.6) L.push(1.6, y, z, 2.6, y, z);
  L.push(-90, y, 9.2, 90, y, 9.2, -90, y, 15.2, 90, y, 15.2);           
  for (let x = -90; x < 90; x += 3) L.push(x, y, 12.2, x + 1.5, y, 12.2);
  parent.add(segs(L, lineMat(PAL.dim, 0.4)));
  P("car_hatch", -4.7, 4.4, { yaw: Math.PI, tone: "ink" });
  P("n_tree_round", -7.6, 6.2);
  P("n_tree_oak", 7.2, 5.4);
  for (const x of [-7.0, -1.4, 0.4, 4.6, 6.6]) P("n_bush", x, 0.85, { yaw: x });
  for (const [x, z] of [[1.2, 1.6], [3.0, 1.6], [1.2, 3.6], [3.0, 3.6], [1.2, 5.6], [3.0, 5.6]]) P("n_flowers", x, z, { yaw: z });
  for (const [x, z] of [[-1.8, 3.4], [5.0, 3.0], [-8.6, 2.0]]) P("n_grass", x, z, { yaw: x });
  P("n_rock", 5.6, 6.8, { scale: 0.6 });
  P("n_lamp_post", 3.7, 8.5);
  P("n_lamp_post", -9.4, 8.5);
  for (const x of [-7.6, -2.0, 0.3, 3.9, 6.5]) P("n_fence", x, 8.6);
  await Promise.all(all);
}
const ROOFLINE = [
  [0.030, 0.08], [0.025, 0.14], [0.020, 0.11], [0.030, 0.19], [0.015, 0.15], [0.012, 0.26], [0.010, 0.34],
  [0.012, 0.26], [0.020, 0.18], [0.030, 0.23], [0.020, 0.12], [0.035, 0.20], [0.025, 0.15], [0.040, 0.10],
  [0.080, 0.07], [0.200, 0.05],
  [0.040, 0.09], [0.030, 0.16], [0.025, 0.12], [0.020, 0.21], [0.015, 0.28], [0.020, 0.21], [0.030, 0.14],
  [0.025, 0.19], [0.035, 0.24], [0.020, 0.17], [0.030, 0.11], [0.025, 0.18], [0.040, 0.13], [0.041, 0.09],
];
function city(parent) {
  const R = 90, cx = 0, cz = -6, total = ROOFLINE.reduce((sum, [w]) => sum + w, 0);
  const walls = [], lit = [], ground = [];
  for (let lap = 0; lap < 2; lap++) {
    let a = lap * Math.PI + 0.3;
    ROOFLINE.forEach(([w, ht], k) => {
      const a1 = a + (w / total) * Math.PI, top = ht * 120;
      const [x0, z0, x1, z1] = [cx + R * Math.sin(a), cz - R * Math.cos(a), cx + R * Math.sin(a1), cz - R * Math.cos(a1)];
      walls.push(x0, 0, z0, x0, top, z0, x0, top, z0, x1, top, z1, x1, top, z1, x1, 0, z1);
      for (let row = 0; row < 14; row++) {
        const wy = 2.5 + row * 3.1;
        if (wy > top - 2 || (k * 7 + row * 3 + lap) % 5 > 1) continue;
        const m = (a + a1) / 2;
        lit.push(cx + (R - 0.2) * Math.sin(m), wy, cz - (R - 0.2) * Math.cos(m));
      }
      a = a1;
    });
  }
  for (let i = 0; i < 128; i++) {
    const a0 = (i / 128) * Math.PI * 2, a1 = ((i + 1) / 128) * Math.PI * 2;
    ground.push(cx + R * Math.sin(a0), 0, cz - R * Math.cos(a0), cx + R * Math.sin(a1), 0, cz - R * Math.cos(a1));
  }
  parent.add(segs(walls, lineMat(PAL.accent, 0.42)), segs(ground, lineMat(GLOW, 0.5)));
  const points = (flat, material) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(flat, 3));
    return new THREE.Points(g, material);
  };
  parent.add(points(lit, new THREE.PointsMaterial({ color: GLOW, size: 2.2, sizeAttenuation: false })));
  const stars = [];
  for (let i = 0; i < 260; i++) {
    const u = Math.sin(i * 12.9898) * 43758.5453, v = Math.sin(i * 78.233) * 12345.678;
    const a = (u - Math.floor(u)) * Math.PI * 2, up = 0.12 + (v - Math.floor(v)) * 0.8;
    stars.push(cx + 140 * Math.cos(up) * Math.sin(a), 140 * Math.sin(up), cz - 140 * Math.cos(up) * Math.cos(a));
  }
  parent.add(points(stars, new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.7 })));
}

function paper(parent) {
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), new THREE.ShaderMaterial({
    uniforms: { uBase: { value: new THREE.Color(PAL.sky) }, uDot: { value: new THREE.Color(PAL.gridDot) },
                uCross: { value: new THREE.Color(PAL.gridCross) } },
    vertexShader: `varying vec2 vWorld;
      void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xz / ${S.toFixed(6)};
                    gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `varying vec2 vWorld; uniform vec3 uBase; uniform vec3 uDot; uniform vec3 uCross;
      void main() {
        vec2 g = abs(fract(vWorld / 2.0 - 0.5) - 0.5) * 2.0;
        float dot_ = 1.0 - smoothstep(0.025, 0.075, length(g));
        vec2 G = abs(fract(vWorld / 16.0 - 0.5) - 0.5) * 16.0;
        float armX = (1.0 - smoothstep(0.0, 0.05, G.y)) * (1.0 - smoothstep(0.42, 0.5, G.x));
        float armZ = (1.0 - smoothstep(0.0, 0.05, G.x)) * (1.0 - smoothstep(0.42, 0.5, G.y));
        float fade = 1.0 - smoothstep(0.35, 1.0, length((vWorld - vec2(0.0, -6.0)) / 95.0));
        vec3 col = mix(uBase, uDot, dot_ * fade);
        col = mix(col, uCross, clamp(armX + armZ, 0.0, 1.0) * fade * 0.9);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(0, -0.06, -6);
  parent.add(plane);
}


const KEEP = [];
function keep(object, anchor, text) {
  KEEP.push({ object, anchor: anchor && new THREE.Vector3(...anchor), text });
  return object;
}
async function memories(house) {
  const P = (model, x, z, opts) => prop(house, model, x, z, { tone: "kept", ...opts });
  
  const cup = keep(await P("f_glass", 7.2, -1.62, { lift: 0.945, scale: 1.7 }), [7.25, 1.5, -1.62], "FILTER COFFEE · LESS SUGAR");
  keep(await P("f_pot", 7.55, -2.66, { lift: 0.94, scale: 1.3 }));
  keep(await P("f_bowl", 4.9, -2.75, { lift: 0.95, scale: 1.4 }), [4.9, 1.45, -2.75], "BIRYANI · FOR FRIENDS");
  keep(house.add(drawn(() => box(7.07, 1.3, -4.25, 0.006, 0.2, 0.16, "kept"))) && null, [7.0, 1.75, -4.25], "MILK · CURD · DOSA BATTER");
  
  keep(house.add(drawn(() => {
    for (const [x, h] of [[-2.72, 0.24], [-2.45, 0.3], [-2.18, 0.2]]) {
      box(x, 0.84 + h / 2, -0.4, h * 0.78, h, 0.02, "kept", undefined, [-0.12, 0, 0]);
      box(x, 0.84 + h * 0.15, -0.36, 0.03, h * 0.3, 0.06, "kept", undefined, [0.5, 0, 0]);
    }
  })) && null, [-2.45, 1.4, -0.4], "FAMILY · 3 PHOTOS");
  
  keep(await P("k_laptop", -7.45, -2.05, { lift: 0.81, yaw: E + 0.4 }), [-7.45, 1.3, -2.05], "YOUR WORK · ROBOTS");
  keep(house.add(drawn(() => {
    for (const [i, turn] of [[0, 0.1], [1, -0.15], [2, 0.3]]) box(-7.6, 0.81 + 0.02 + i * 0.04, -3.0, 0.24, 0.035, 0.17, "kept", undefined, [0, turn, 0]);
  })) && null);
  
  const dream = new THREE.Group();
  dream.add(bp(new THREE.OctahedronGeometry(0.09), "kept"), bp(new THREE.TorusGeometry(0.17, 0.004, 4, 40), "kept"));
  dream.children[1].rotation.x = 1.2;
  keep(house.add(put(dream, -5.25, 1.3, -11.15)) && dream, [-5.25, 1.75, -11.15], "DREAMS · 3 THIS WEEK");
  keep(house.add(drawn(() => box(-3.85, 0.57, -11.65, 0.2, 0.04, 0.15, "kept", undefined, [0, 0.4, 0]))) && null,
       [-3.85, 1.05, -11.65], "SPACE BOOKS · AT NIGHT");
  
  const kurtas = new THREE.Group();
  for (const i of [4, 5]) kurtas.add(put(garment(0.95, "kept"), 0.12, 1.55, -10.25 + i * 0.26));
  keep(house.add(kurtas) && kurtas, [0.12, 1.95, -9.1], "BLUE KURTA · DIWALI");
  
  keep(await P("f_bottle", 0.86, -9.78, { lift: 0.9, scale: 1.2 }), [0.86, 1.4, -9.78], "SUNSCREEN · EVERY MORNING");
  keep(await P("f_bottle", 5.95, -10.5, { scale: 1.6 }), [5.95, 0.8, -10.5], "2 LITRES A DAY");
  
  const steam = [0, 1, 2].map(() => {
    const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: GLOW, transparent: true, opacity: 0.55 }));
    line.geometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(14 * 3), 3));
    house.add(line);
    return line;
  });
  return { cup, steam };
}


function newMemory(house, [x, y, z]) {
  const L = [];
  const oval = (u) => [0.1 * Math.sin(u), 0.37 + 0.125 * Math.cos(u)];
  for (let i = 0; i < 48; i++) {
    const [ax, ay] = oval((i / 48) * Math.PI * 2), [bx, by] = oval(((i + 1) / 48) * Math.PI * 2);
    L.push(ax, ay, 0, bx, by, 0);
  }
  L.push(0, 0.245, 0, 0, 0.15, 0);                                      
  for (const [ax, ay, bx, by] of [[-0.014, 0, 0.014, 0], [0.014, 0, 0.014, 0.15], [0.014, 0.15, -0.014, 0.15], [-0.014, 0.15, -0.014, 0]]) L.push(ax, ay, 0, bx, by, 0);
  for (let k = -3; k <= 3; k++) {                                       
    const sx = k * 0.025, h = 0.125 * Math.sqrt(1 - (sx / 0.1) ** 2);
    L.push(sx, 0.37 - h, 0, sx, 0.37 + h, 0);
  }
  for (let k = -4; k <= 4; k++) {
    const sy = k * 0.026, w = 0.1 * Math.sqrt(1 - (sy / 0.125) ** 2);
    L.push(-w, 0.37 + sy, 0, w, 0.37 + sy, 0);
  }
  for (let i = 0; i < 10; i++) {                                        
    const a = (i / 10) * Math.PI * 2, b = ((i + 1) / 10) * Math.PI * 2;
    L.push(0.15 + 0.035 * Math.cos(a), 0.07, 0.035 * Math.sin(a), 0.15 + 0.035 * Math.cos(b), 0.07, 0.035 * Math.sin(b));
    if (i % 2 === 0) L.push(0.15 + 0.035 * Math.cos(a), 0.07, 0.035 * Math.sin(a), 0.15 + 0.012 * Math.cos(a), 0.012, 0.012 * Math.sin(a));
  }
  const item = segs(L, KEPT_LINE);
  item.geometry.setDrawRange(0, 0);
  const group = new THREE.Group();
  group.add(item);
  group.position.set(x, y, z);
  house.add(group);
  const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos((i / 64) * Math.PI * 2), 0, Math.sin((i / 64) * Math.PI * 2)))),
    new THREE.LineBasicMaterial({ color: GLOW, transparent: true, opacity: 0 }));
  ring.position.set(x, 0.01, z);
  house.add(ring);
  const sparks = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: GLOW, size: 3, sizeAttenuation: false, transparent: true, opacity: 0 }));
  sparks.geometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(24 * 3), 3));
  house.add(sparks);
  return { group, item, ring, sparks, count: L.length / 3, at: new THREE.Vector3(x, y, z) };
}


export const SPEED = 1.2, RAMP = 0.5;                       
export const smooth = (u) => { const v = Math.min(Math.max(u, 0), 1); return v * v * (3 - 2 * v); };
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const headingOf = (d) => Math.atan2(d.x, d.z);

export function pathOf(points, speed = SPEED) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  const length = curve.getLength();
  return { curve, length, speed, time: length / speed + RAMP };
}

export function walked(path, u) {
  const v = path.speed, T = path.time, r = RAMP;
  if (u <= 0) return 0;
  if (u >= T) return path.length;
  if (u < r) return (v * u * u) / (2 * r);
  if (u > T - r) return path.length - (v * (T - u) ** 2) / (2 * r);
  return v * (u - r / 2);
}






export async function buildHome(stage) {
  stage.camera.near = 0.03;
  stage.camera.far = 60;
  stage.floor.position.set(0, 0, -6 * S);                  
  stage.floor.material.depthWrite = false;
  const house = new THREE.Group();
  house.scale.setScalar(S);
  stage.scene.add(house);
  paper(house);
  city(house);
  floors(house);
  const [walls] = await Promise.all([furnish(house), garden(house)]);
  const { cup, steam } = await memories(house);
  house.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const blockers = [...walls, ...PROPS.map((object) => {
    object.traverse((o) => { if (o.material) o.material = o.material.clone(); });
    box.setFromObject(object);
    return { x0: box.min.x / S, x1: box.max.x / S, z0: box.min.z / S, z1: box.max.z / S, top: box.max.y / S, object };
  })];
  const dream = KEEP.find((k) => k.text && k.text.startsWith("DREAMS"));
  const liven = (t, remembering = 0) => {
    KEPT_LINE.color.copy(GLOW).multiplyScalar(0.85 + 0.15 * Math.sin(t * 2.2));
    cup.scale.setScalar(1 + 0.35 * remembering);
    steam.forEach((line, k) => {
      const p = line.geometry.attributes.position;
      for (let j = 0; j < 14; j++) {
        const sy = 0.945 + 0.22 + j * 0.022 * (1 + 0.4 * remembering);
        p.setXYZ(j, 7.2 + 0.012 * Math.sin(t * 2.4 + j * 0.55 + k * 2.1) + (k - 1) * 0.02, sy, -1.62 + 0.008 * Math.cos(t * 1.7 + j * 0.4 + k));
      }
      p.needsUpdate = true;
      line.material.opacity = 0.3 + 0.4 * remembering;
    });
    if (dream) {
      dream.object.rotation.y = t * 0.5;
      dream.object.position.y = 1.3 + 0.04 * Math.sin(t * 1.3);
    }
  };
  return { house, liven, blockers };
}

export { WEB, S, HER_M, E, GLOW, KEPT_LINE, KEEP, ROOMS, loader, newMemory, prop, bp };
