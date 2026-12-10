




import { BackSide, BufferAttribute, BufferGeometry, FrontSide, Group, Matrix4, Mesh, MeshStandardMaterial, QuadraticBezierCurve3, Skeleton, TubeGeometry, Vector2, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export class Wardrobe {
  constructor(companion, folder = "./") {
    this.companion = companion;
    this.folder = folder;
    this.worn = {};           
    this.floating = [];       
    this.hanging = [];        
    this.queue = Promise.resolve();
    
    
    
    this.tucked = 1;
    const curl = companion.bones && companion.bones.curl_1;
    if (curl) {
      const draw = curl.updateMatrix, size = new Vector3(), wardrobe = this;
      curl.updateMatrix = function () {
        size.copy(this.scale);
        this.scale.multiplyScalar(wardrobe.tucked);
        draw.call(this);
        this.scale.copy(size);
      };
    }
  }

  
  static kindOf(name) { return name.split("_")[0]; }

  
  show(list) {
    const items = Array.isArray(list) ? list : [];
    const next = () => this._show(items);
    this.queue = this.queue.then(next, next);             
    return this.queue;
  }

  async _show(list) {
    const want = new Map(list.filter((w) => w && typeof w.id === "string").map((w) => [Wardrobe.kindOf(w.id), w]));
    for (const kind of Object.keys(this.worn)) if (want.get(kind)?.id !== this.worn[kind].name) this.takeOff(kind);
    for (const [kind, w] of want) {
      if (!this.worn[kind]) {
        try { await this.putOn(w.id); } catch (problem) { console.warn(`could not put on ${w.id}: ${problem?.message || problem}`); continue; }
      }
      this.tint(w.id, w.colour || null);
    }
  }

  async putOn(name) {
    const kind = Wardrobe.kindOf(name);
    const piece = await this._load(name);
    if (this.worn[kind]) this._drop(this.worn[kind].piece);
    this.worn[kind] = { name, piece };
    return piece;
  }

  takeOff(kind) {
    if (!this.worn[kind]) return;
    this._drop(this.worn[kind].piece);
    delete this.worn[kind];
  }

  
  
  tint(name, hex) {
    const now = this.worn[Wardrobe.kindOf(name)];
    if (!now || now.name !== name) return;
    const meshes = [];
    now.piece.traverse((o) => o.isMesh && meshes.push(o));
    if (now.piece.userData.also) now.piece.userData.also.traverse((o) => o.isMesh && meshes.push(o));
    const lenses = meshes.filter((o) => /^Lens/.test(o.material.name));
    for (const o of lenses.length ? lenses : meshes) {
      const m = o.material;
      if (!m.userData.built) m.userData.built = { color: m.color.clone(), emissive: m.emissive ? m.emissive.clone() : null };
      if (hex) {
        m.color.set(hex);
        if (m.emissive && lenses.length) m.emissive.set(hex).multiplyScalar(0.28);
      } else {
        m.color.copy(m.userData.built.color);
        if (m.emissive && m.userData.built.emissive) m.emissive.copy(m.userData.built.emissive);
      }
    }
  }

  
  step(dt) {
    for (const f of this.floating) sway(f, dt);
    for (const h of this.hanging) flutter(h, dt);
    const want = Object.values(this.worn).some((w) => w.piece.userData && w.piece.userData.tuck) ? 0.02 : 1;
    this.tucked += (want - this.tucked) * Math.min(1, dt * 14);
  }

  
  
  
  
  
  async _load(name) {
    const { companion } = this;
    const scene = (await new GLTFLoader().loadAsync(`${this.folder}${name}.glb`)).scene;
    const cloth = [];
    scene.traverse((o) => o.isSkinnedMesh && cloth.push(o));
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = false;
      if (o.material.transparent) o.material.depthWrite = false;   
    });
    if (cloth.length) {
      const piece = new Group();
      for (const mesh of cloth) {
        mesh.bind(new Skeleton(mesh.skeleton.bones.map((b) => companion.bones[b.name]), mesh.skeleton.boneInverses), mesh.bindMatrix);
        mesh.material.alphaToCoverage = true;                
        piece.add(mesh);
      }
      companion.body.parent.add(piece);
      return piece;
    }
    const piece = scene.children[0];
    if (piece.userData.string) return this._floatFrom(piece);
    const skeleton = companion.body.skeleton;
    const bone = companion.bones[piece.userData.bone];
    piece.updateMatrix();
    piece.matrix.premultiply(skeleton.boneInverses[skeleton.bones.indexOf(bone)]);
    piece.matrix.decompose(piece.position, piece.quaternion, piece.scale);
    bone.add(piece);
    if (piece.userData.cloth) piece.userData.also = await this._hangFrom(piece.userData.cloth);   
    return piece;
  }

  _drop(piece) {
    piece.removeFromParent();
    const i = this.floating.findIndex((f) => f.group === piece);
    if (i >= 0) this.floating.splice(i, 1);
    if (piece.userData.also) {
      piece.userData.also.removeFromParent();
      const j = this.hanging.findIndex((h) => h.group === piece.userData.also);
      if (j >= 0) this.hanging.splice(j, 1);
    }
  }

  
  
  
  async _hangFrom(file) {
    const { companion } = this;
    const spec = await fetch(`${this.folder}${file}`).then((r) => r.json());
    const { rows, cols } = spec;
    const n = rows * cols;
    const pos = new Float32Array(spec.points);
    const old = new Float32Array(pos);
    const rest = new Float32Array(pos);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(pos, 3));
    const index = [];
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
        index.push(a, b, d, b, e, d);
      }
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const group = new Group();
    const outside = new Mesh(geometry, new MeshStandardMaterial({ color: spec.colour, roughness: 0.85, side: FrontSide }));
    const inside = new Mesh(geometry, new MeshStandardMaterial({ color: spec.inside || spec.colour, roughness: 0.9, side: BackSide }));
    for (const m of [outside, inside]) {
      m.castShadow = true;
      m.frustumCulled = false;
      group.add(m);
    }
    companion.root.add(group);
    
    const links = [];
    const at = (r, c) => r * cols + c;
    const stitch = (i, j) => links.push([i, j, Math.hypot(rest[3 * i] - rest[3 * j], rest[3 * i + 1] - rest[3 * j + 1], rest[3 * i + 2] - rest[3 * j + 2])]);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        if (c + 1 < cols) stitch(at(r, c), at(r, c + 1));
        if (r + 1 < rows) stitch(at(r, c), at(r + 1, c));
        if (c + 1 < cols && r + 1 < rows) { stitch(at(r, c), at(r + 1, c + 1)); stitch(at(r, c + 1), at(r + 1, c)); }
        if (c + 2 < cols) stitch(at(r, c), at(r, c + 2));
        if (r + 2 < rows) stitch(at(r, c), at(r + 2, c));
      }
    const skeleton = companion.body.skeleton;
    const carry = (name) => ({ bone: companion.bones[name], inverse: skeleton.boneInverses[skeleton.bones.indexOf(companion.bones[name])], now: new Matrix4() });
    const bodies = spec.bodies.map(([bone, x, y, z, r]) => ({ ...carry(bone), at: new Vector3(x, y, z), r }));
    this.hanging.push({ group, geometry, pos, old, rest, n, links, sewn: carry(spec.bone), pinned: spec.pinned_rows * cols, bodies, wind: spec.wind || 1, time: Math.random() * 10 });
    return group;
  }

  
  _floatFrom(piece) {
    const { companion } = this;
    const group = new Group();
    const cord = new Mesh(new TubeGeometry(new QuadraticBezierCurve3(new Vector3(), new Vector3(), new Vector3()), 12, 0.001, 5),
      new MeshStandardMaterial({ color: 0xb8303c, roughness: 0.6 }));
    cord.frustumCulled = false;
    group.add(piece, cord);
    companion.root.add(group);
    this.floating.push({ companion, group, piece, cord, anchor: piece.userData.anchor, length: piece.userData.string * companion.height,
      tilt: new Vector2(), rate: new Vector2(), hand: null, speed: null, time: Math.random() * 10 });
    return group;
  }
}

function flutter(h, dt) {
  const { pos, old, rest, n } = h;
  const v = new Vector3();
  const where = (c) => c.now.multiplyMatrices(c.bone.matrixWorld, c.inverse);   
  h.time += dt;
  const keep = 0.975;                                                           
  const fall = -3.0 * dt * dt;                                                  
  const breeze = Math.max(0, 0.25 + 0.35 * Math.sin(h.time * 0.8) + 0.2 * Math.sin(h.time * 2.1 + 1)) * h.wind * dt * dt;
  for (let i = h.pinned; i < n; i++) {
    const k = 3 * i, x = pos[k], y = pos[k + 1], z = pos[k + 2];
    pos[k] += (x - old[k]) * keep + breeze * 0.3 * Math.sin(h.time * 1.3 + i * 0.21);
    pos[k + 1] += (y - old[k + 1]) * keep + fall;
    pos[k + 2] += (z - old[k + 2]) * keep - breeze;                             
    old[k] = x;
    old[k + 1] = y;
    old[k + 2] = z;
  }
  const sewn = where(h.sewn);
  for (let i = 0; i < h.pinned; i++) {                                         
    v.set(rest[3 * i], rest[3 * i + 1], rest[3 * i + 2]).applyMatrix4(sewn);
    pos[3 * i] = old[3 * i] = v.x;
    pos[3 * i + 1] = old[3 * i + 1] = v.y;
    pos[3 * i + 2] = old[3 * i + 2] = v.z;
  }
  const balls = h.bodies.map((b) => ({ at: b.at.clone().applyMatrix4(where(b)), r: b.r + 0.004 }));
  for (let pass = 0; pass < 6; pass++) {
    for (const [i, j, L] of h.links) {
      const a = 3 * i, b = 3 * j;
      const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
      const d = Math.hypot(dx, dy, dz) || 1e-6;
      const pull = (d - L) / d;
      const wi = i < h.pinned ? 0 : 1, wj = j < h.pinned ? 0 : 1;
      if (!wi && !wj) continue;
      const ti = wi / (wi + wj), tj = wj / (wi + wj);
      pos[a] += dx * pull * ti;
      pos[a + 1] += dy * pull * ti;
      pos[a + 2] += dz * pull * ti;
      pos[b] -= dx * pull * tj;
      pos[b + 1] -= dy * pull * tj;
      pos[b + 2] -= dz * pull * tj;
    }
    for (let i = h.pinned; i < n; i++) {
      const k = 3 * i;
      for (const ball of balls) {
        const dx = pos[k] - ball.at.x, dy = pos[k + 1] - ball.at.y, dz = pos[k + 2] - ball.at.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < ball.r && d > 1e-6) {
          const out = ball.r / d;
          pos[k] = ball.at.x + dx * out;
          pos[k + 1] = ball.at.y + dy * out;
          pos[k + 2] = ball.at.z + dz * out;
        }
      }
      if (pos[k + 1] < 0.004) pos[k + 1] = 0.004;                              
    }
  }
  h.geometry.attributes.position.needsUpdate = true;
  h.geometry.computeVertexNormals();
}

function sway(f, dt) {
  const hand = f.companion.anchor(f.anchor).clone();
  const speed = f.hand ? hand.clone().sub(f.hand).divideScalar(dt) : new Vector3();
  const push = f.speed ? speed.clone().sub(f.speed).divideScalar(dt).clampLength(0, 40) : new Vector3();
  f.hand = hand;
  f.speed = speed;
  f.time += dt;
  const L = f.length, lift = 3.0, drag = 1.4;              
  const breeze = 0.35 * Math.sin(f.time * 0.9) + 0.2 * Math.sin(f.time * 2.3 + 1);
  const ax = -(lift / L) * Math.sin(f.tilt.x) - drag * f.rate.x - (push.x / L) * Math.cos(f.tilt.x) + breeze * 0.4;
  const az = -(lift / L) * Math.sin(f.tilt.y) - drag * f.rate.y - (push.z / L) * Math.cos(f.tilt.y) + breeze * 0.25;
  f.rate.x += ax * dt;
  f.rate.y += az * dt;
  f.tilt.x = Math.max(-1.2, Math.min(1.2, f.tilt.x + f.rate.x * dt));
  f.tilt.y = Math.max(-1.2, Math.min(1.2, f.tilt.y + f.rate.y * dt));
  const dir = new Vector3(Math.sin(f.tilt.x), Math.cos(f.tilt.x) * Math.cos(f.tilt.y), Math.sin(f.tilt.y)).normalize();
  const knot = hand.clone().addScaledVector(dir, L);
  const mid = hand.clone().lerp(knot, 0.5).addScaledVector(new Vector3(dir.z, 0, -dir.x), 0.05 * L * Math.sin(f.time * 1.7));
  
  
  
  
  f.group.updateWorldMatrix(true, false);
  const into = new Matrix4().copy(f.group.matrixWorld).invert();
  const own = (p) => p.clone().applyMatrix4(into);
  f.piece.position.copy(own(knot));
  f.piece.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().transformDirection(into));
  f.cord.geometry.dispose();
  f.cord.geometry = new TubeGeometry(new QuadraticBezierCurve3(own(hand), own(mid), own(knot)), 12, 0.0045 * L, 5);
}
