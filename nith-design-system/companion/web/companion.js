











import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";


const TUNING = {
  lampGain: 1.25,                                            
  glow: { strength: 0.1, radius: 0.0, threshold: 1.2, reach: [1.0, 0.6, 0.25, 0.06, 0.0] },   
  shadow: { dark: 0.3, white: 0.14, blur: 14 },
  folds: 0.5,                                                
  rim: 0.9,                                                  
  glassMirror: 0.3,                                          
  face: 0.55,                                                
  hazeOnWhite: 0.4,                                          
};



class FaceScreen {
  constructor(spec, width = 768) {
    this.spec = spec;
    this.w = width;
    this.h = Math.round((width * spec.screen.height) / spec.screen.width);
    this.size = { eyes: (spec.size && spec.size.eyes) || 1, mouth: (spec.size && spec.size.mouth) || 1 };
    this.canvas = this._blank();
    this.ctx = this.canvas.getContext("2d");
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.flipY = false;                              
    this.texture.anisotropy = 4;
    this.cache = new Map();
    this.shown = "";
  }

  _blank() {
    const canvas = document.createElement("canvas");
    canvas.width = this.w;
    canvas.height = this.h;
    return canvas;
  }

  
  show(eyes, mouth) {
    const pair = Array.isArray(eyes) ? eyes : [eyes, eyes];
    const key = pair[0] + "|" + pair[1] + "|" + mouth;
    if (key === this.shown) return;
    this.shown = key;
    let picture = this.cache.get(key);
    if (!picture) {
      picture = this._paint(pair, mouth);
      this.cache.set(key, picture);
    }
    this.ctx.globalCompositeOperation = "copy";
    this.ctx.drawImage(picture, 0, 0);
    this.texture.needsUpdate = true;
  }

  
  _mask(pair, mouth) {
    const { spec } = this;
    const canvas = this._blank();
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = ctx.strokeStyle = "#fff";
    ctx.lineCap = ctx.lineJoin = "round";
    [-1, 1].forEach((side, i) => {                            
      const eye = spec.eyes[pair[i]];
      const centre = [0.5 + side * spec.eye.dx, spec.eye.v];
      for (const shape of eye.shapes) this._shape(ctx, shape, centre, side === 1 && eye.mirror !== false, this.size.eyes);
    });
    for (const shape of spec.mouths[mouth]) this._shape(ctx, shape, [spec.mouth.u, spec.mouth.v], false, this.size.mouth);
    return canvas;
  }

  _paint(pair, mouth) {
    const { spec, w, h } = this;
    const [r, g, b] = spec.colour;
    const mask = this._mask(pair, mouth);
    const hot = (c) => Math.round(c + (255 - c) * 0.3);       
    const core = this._blank();
    const cc = core.getContext("2d");
    cc.drawImage(mask, 0, 0);
    cc.globalCompositeOperation = "source-in";
    cc.fillStyle = `rgb(${hot(r)},${hot(g)},${hot(b)})`;
    cc.fillRect(0, 0, w, h);
    const canvas = this._blank();
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";                
    const away = 4 * w;
    for (const [spread, strength] of [[0.045, 0.16], [0.016, 0.42]]) {
      ctx.save();
      ctx.shadowColor = `rgba(${r},${g},${b},${strength})`;
      ctx.shadowBlur = 2 * spread * w;
      ctx.shadowOffsetX = away;
      ctx.drawImage(mask, -away, 0);
      ctx.restore();
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(core, 0, 0);
    return canvas;
  }

  
  _shape(ctx, shape, centre, flip, k) {
    const { w, h } = this;
    const aspect = w / h;
    const at = ([x, y]) => [(centre[0] + (flip ? -x : x) * k) * w, (1 - (centre[1] + y * k * aspect)) * h];
    ctx.globalCompositeOperation = shape.cut ? "destination-out" : "source-over";
    if (shape.w) ctx.lineWidth = shape.w * k * w;
    ctx.beginPath();
    if (shape.t === "line") {
      shape.p.forEach((p, i) => (i ? ctx.lineTo(...at(p)) : ctx.moveTo(...at(p))));
      ctx.stroke();
    } else if (shape.t === "curve") {
      const [p0, c, p1] = shape.p.map(at);
      ctx.moveTo(...p0);
      ctx.quadraticCurveTo(...c, ...p1);
      ctx.stroke();
    } else if (shape.t === "path") {                          
      shape.p.forEach((step, i) => {
        if (i === 0) ctx.moveTo(...at(step));
        else if (step.length === 2) ctx.lineTo(...at(step));
        else ctx.quadraticCurveTo(...at(step.slice(0, 2)), ...at(step.slice(2)));
      });
      if (shape.fill) {
        ctx.closePath();
        ctx.fill();
      }
      if (shape.w) ctx.stroke();
    } else if (shape.t === "ellipse") {
      const [x, y] = at(shape.c);
      ctx.ellipse(x, y, shape.r[0] * k * w, shape.r[1] * k * w, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape.t === "spiral") {
      for (let i = 0; i <= 90; i++) {
        const t = i / 90;
        const a = t * shape.turns * Math.PI * 2;
        const rad = shape.r * (0.12 + 0.88 * t);
        const p = at([shape.c[0] + rad * Math.cos(a), shape.c[1] + rad * Math.sin(a)]);
        i ? ctx.lineTo(...p) : ctx.moveTo(...p);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }
}




function pearlMaterial(material, look, height) {
  const uniforms = {
    uGlow: { value: new THREE.Color().fromArray(look.glow) },
    uStar: { value: new THREE.Color().fromArray(look.stars.colour) },
    uRim: { value: new THREE.Vector2(look.rim_power, look.rim_strength * TUNING.rim) },
    uTip: { value: new THREE.Vector2(look.tip_power, look.tip_strength) },
    uPearl: { value: new THREE.Color().fromArray(look.pearl) },
    uTint: { value: new THREE.Color().fromArray(look.tip_tint) },
    uDark: { value: new THREE.Color().fromArray(look.tip_dark) },
    uSwitch: { value: new THREE.Vector2(look.tip_off, look.tip_on) },   
    uReach: { value: look.glow_reach },
    uTipGlow: { value: 1 },
    uTime: { value: 0 },
  };
  material.userData.uniforms = uniforms;
  material.vertexColors = true;
  material.side = THREE.FrontSide;
  const s = look.stars;
  const f = (n) => Number(n).toFixed(5);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float _ao;\nvarying float vOpen;\nvarying vec3 vRest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvOpen = _ao;\nvRest = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uGlow;
        uniform vec3 uStar;
        uniform vec2 uRim;
        uniform vec2 uTip;
        uniform vec3 uPearl;
        uniform vec3 uTint;
        uniform vec3 uDark;
        uniform vec2 uSwitch;
        uniform float uReach;
        uniform float uTipGlow;
        uniform float uTime;
        varying float vOpen;
        varying vec3 vRest;

        // Blender's own random numbers (the ones behind its Voronoi texture, copied from its shader code), so every
        // point of light sits exactly where the Blender renders have it.
        ivec2 shuffle2(ivec2 v) {
          v = v * 1664525 + 1013904223;
          v.x += v.y * 1664525;
          v.y += v.x * 1664525;
          v = v ^ (v >> 16);
          v.x += v.y * 1664525;
          v.y += v.x * 1664525;
          return v;
        }
        ivec3 shuffle3(ivec3 v) {
          v = v * 1664525 + 1013904223;
          v.x += v.y * v.z;
          v.y += v.z * v.x;
          v.z += v.x * v.y;
          v = v ^ (v >> 16);
          v.x += v.y * v.z;
          v.y += v.z * v.x;
          v.z += v.x * v.y;
          return v;
        }
        vec2 cellPoint(ivec2 k) {
          return vec2(shuffle2(k) & 0x7fffffff) * (1.0 / float(0x7fffffff));
        }
        vec3 cellDice(ivec2 k) {
          return vec3(shuffle3(ivec3(k, 0)) & 0x7fffffff) * (1.0 / float(0x7fffffff));
        }

        // one point of light per cell of a pattern wrapped around the body (seam at the back)
        float pointsOfLight(vec3 rest, float tip) {
          const float H = ${f(height)};
          vec3 b = vec3(rest.x, -rest.z, rest.y);                       // Blender's axes: x to her left, y to her back, z up
          vec3 d = normalize(b - vec3(0.0, 0.0, 0.40 * H));
          vec2 coord = vec2(atan(d.x, -d.y), d.z) * ${f(s.density)};
          vec2 cellCorner = floor(coord);
          vec2 inCell = coord - cellCorner;
          ivec2 cell = ivec2(cellCorner);
          float nearest = 1.0e9;
          ivec2 owner = cell;
          for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
              ivec2 k = cell + ivec2(i, j);
              float dist = distance(vec2(float(i), float(j)) + cellPoint(k), inCell);
              if (dist < nearest) { nearest = dist; owner = k; }
            }
          }
          vec3 dice = cellDice(owner);
          float dotShape = 1.0 - smoothstep(0.0, ${f(s.size)}, nearest);
          float kept = dice.x > 1.0 - ${f(s.share)} ? 1.0 : 0.0;
          float twinkle = 0.82 + 0.18 * sin(uTime * (0.5 + dice.z * 1.2) + dice.z * 40.0);   // a slow, private shimmer each
          float bright = pow(dice.y, 2.6) * ${f(s.brightness)} * twinkle;
          float low = 1.0 - smoothstep(0.45 * H, 0.80 * H, b.z);          // more of them low on the body
          float plain = 1.0 - smoothstep(0.0, 0.10, tip);                 // none where the cyan tint starts
          float trunk = 1.0 - smoothstep(0.27 * H, 0.315 * H, abs(b.x));  // not on the arms
          float aboveFeet = smoothstep(0.09 * H, 0.14 * H, b.z);          // not on the feet
          return dotShape * kept * bright * low * plain * trunk * aboveFeet;
        }`
      )
      .replace(
        "#include <color_fragment>",
        `{
          // her colour: pearl, turning towards the tip's colour: cyan when the curl is on, dark when it is switched off
          // (the colour stored in the file is the "on" one, for viewers that do not run this code)
          float lit = smoothstep(uSwitch.x, uSwitch.y, uTipGlow);
          diffuseColor.rgb *= mix(uPearl, mix(uDark, uTint, lit), pow(clamp(vColor.a, 0.0, 1.0), 1.25));
        }`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        {
          // (clamped: a power of a number a hair below zero is "not a number", which the glow would smear into a black hole)
          float tipAmount = clamp(vColor.a, 0.0, 1.0);
          float open = clamp(vOpen, 0.0, 1.0);
          float lit = smoothstep(uSwitch.x, uSwitch.y, uTipGlow);
          float facing = clamp(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
          float rim = pow(facing, uRim.x) * uRim.y * pow(open, 3.0);      // only at her outline, not inside folds
          rim *= 1.0 - tipAmount * (1.0 - lit);                           // and not on a switched-off tip
          float reach = uTip.x / max(1.0, pow(uTipGlow, uReach));         // the brighter, the further down the curl
          float tipGlow = pow(tipAmount, reach) * uTip.y * uTipGlow * lit;
          totalEmissiveRadiance += uGlow * (rim + tipGlow) + uStar * pointsOfLight(vRest, tipAmount);
        }`
      )
      .replace(
        "#include <aomap_fragment>",
        `#include <aomap_fragment>
        {
          float fold = clamp(vOpen, 0.0, 1.0);                           // folds get less of the surrounding light
          reflectedLight.indirectDiffuse *= mix(1.0, fold, ${f(TUNING.folds)});
          reflectedLight.indirectSpecular *= mix(1.0, fold, ${f(TUNING.folds)});
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= mix(1.0, fold, ${f(TUNING.folds)});
          #endif
        }`
      );
  };
  material.customProgramCacheKey = () => "companion-pearl";
  material.needsUpdate = true;
  return uniforms;
}




const UP = new THREE.Vector3(0, 1, 0);
const LEFT = new THREE.Vector3(1, 0, 0);                    





function drawAtom(ctx, prop, f, [r, g, b]) {
  const n = ctx.canvas.width;
  const k = n / 384;                                         
  const rad = THREE.MathUtils.degToRad;
  const turn = (2 * Math.PI * f) / prop.loop;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const tilt = rad(prop.tilt);
  const reach = prop.reach;
  const seen = (lean, u) => {                                
    const a = rad(lean);
    const cu = Math.cos(rad(u));
    const su = Math.sin(rad(u));
    const x = reach * (cu * Math.cos(a) - su * Math.sin(a) * Math.cos(tilt));
    const y = reach * (cu * Math.sin(a) + su * Math.cos(a) * Math.cos(tilt));
    const z = reach * su * Math.sin(tilt);
    return [(0.5 + x * c + z * s) * n, (0.5 - y) * n, Math.min(1, Math.max(0, 0.5 + (-x * s + z * c) / (2 * reach)))];
  };
  const ink = (white, alpha) => {
    const mix = (v) => Math.round(v + (255 - v) * white);
    return `rgba(${mix(r)},${mix(g)},${mix(b)},${Math.max(0, Math.min(1, alpha))})`;
  };
  const line = (p0, p1, bright, wide, white) => {            
    for (const [w, a] of [[wide * 3.4, bright * 0.2], [wide, bright]]) {
      ctx.strokeStyle = ink(white, a);
      ctx.lineWidth = w * k;
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.stroke();
    }
  };
  const light = (x, y, size, stops) => {                     
    const paint = ctx.createRadialGradient(x, y, 0, x, y, size);
    for (const [at, white, alpha] of stops) paint.addColorStop(at, ink(white, alpha));
    ctx.fillStyle = paint;
    ctx.fillRect(x - size, y - size, 2 * size, 2 * size);
  };
  const mid = n / 2;
  const streak = (long, thick, bright, upright) => {         
    const paint = upright ? ctx.createLinearGradient(mid, mid - long, mid, mid + long) : ctx.createLinearGradient(mid - long, mid, mid + long, mid);
    for (const [at, share] of [[0, 0.06], [0.2, 0.37], [0.35, 0.78], [0.5, 1], [0.65, 0.78], [0.8, 0.37], [1, 0.06]]) paint.addColorStop(at, ink(0.85, bright * share));
    ctx.fillStyle = paint;
    for (const [share, alpha] of [[0.5, 0.75], [1.2, 0.3], [2.4, 0.12]]) {
      ctx.globalAlpha = alpha;
      if (upright) ctx.fillRect(mid - thick * share, mid - long, 2 * thick * share, 2 * long);
      else ctx.fillRect(mid - long, mid - thick * share, 2 * long, 2 * thick * share);
    }
    ctx.globalAlpha = 1;
  };
  ctx.clearRect(0, 0, n, n);
  ctx.globalCompositeOperation = "lighter";                  
  ctx.lineCap = "round";
  for (const [lean, laps, start] of prop.rings) {
    for (let i = 0; i < 60; i++) {                           
      const p0 = seen(lean, i * 6);
      const p1 = seen(lean, i * 6 + 6);
      const w = (p0[2] + p1[2]) / 2;
      line(p0, p1, 0.16 + 0.5 * w ** 1.4, 1.6 + 1.1 * w, 0.2);
    }
    const head = 360 * (start + (laps * f) / prop.loop);
    for (let i = 0; i < 24; i++) {                           
      const p0 = seen(lean, head - (prop.tail * i) / 24);
      const p1 = seen(lean, head - (prop.tail * (i + 1)) / 24);
      const fade = (1 - i / 24) ** 1.6;
      line(p0, p1, (0.45 + 0.55 * p0[2]) * fade ** 0.8, (1.6 + 7 * fade) * (0.75 + 0.25 * p0[2]), 0.3);
    }
    const p = seen(lean, head);                              
    light(p[0], p[1], (6 + 3.6 * p[2]) * 2.6 * k, [[0, 1, 0.55 + 0.45 * p[2]], [0.38, 0.9, 0.5 + 0.4 * p[2]], [1, 0.2, 0]]);
  }
  light(mid, mid, 0.34 * n, [[0, 1, 1], [0.18, 1, 1], [0.2, 0.5, 0.72], [0.29, 0.3, 0.5], [0.5, 0.1, 0.21], [0.74, 0, 0.08], [1, 0, 0]]);   
  streak(0.6 * n, 0.0065 * n, 0.95 * (0.85 + 0.15 * Math.sin((2 * Math.PI * 5 * f) / prop.loop)), false);
  streak(0.17 * n, 0.0045 * n, 0.5, true);
  ctx.globalCompositeOperation = "source-over";
}

class Marks {
  constructor(spec, height, folder = "./") {
    this.spec = spec;
    this.props = spec.props || {};                            
    this.folder = folder;                                     
    this.H = height;
    this.group = new THREE.Group();
    this.textures = new Map();
    this.lives = new Map();                                   
    this.sheets = [];
    this.stands = [];                                         
    this.toward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.facing = new THREE.Quaternion();
    this.turn = new THREE.Quaternion();
  }

  
  _live(name, prop, frame) {
    let live = this.lives.get(name);
    if (!live) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 512;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      live = { canvas, texture, frame: null };
      this.lives.set(name, live);
    }
    if (live.frame !== frame) {
      live.frame = frame;
      drawAtom(live.canvas.getContext("2d"), prop, frame, this.spec.colour);
      live.texture.needsUpdate = true;
    }
    return live.texture;
  }

  _canvas() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = this.spec.size;
    return canvas;
  }

  
  _mask(name) {
    const N = this.spec.size;
    const canvas = this._canvas();
    const ctx = canvas.getContext("2d");
    const px = ([x, y]) => [((x + 1) / 2) * N, ((1 - y) / 2) * N];
    const rad = THREE.MathUtils.degToRad;
    ctx.fillStyle = ctx.strokeStyle = "#fff";
    ctx.lineCap = ctx.lineJoin = "round";
    for (const part of this.spec.shapes[name]) {
      if (part.w) ctx.lineWidth = (part.w / 2) * N;
      ctx.beginPath();
      if (part.t === "path") {
        part.p.forEach((step, i) => {
          if (i === 0) ctx.moveTo(...px(step));
          else if (step.length === 2) ctx.lineTo(...px(step));
          else ctx.quadraticCurveTo(...px(step.slice(0, 2)), ...px(step.slice(2)));
        });
        if (part.fill) ctx.fill();
        ctx.stroke();
      } else if (part.t === "ellipse") {
        const [x, y] = px(part.c);
        ctx.ellipse(x, y, (part.r[0] / 2) * N, (part.r[1] / 2) * N, -rad(part.turn || 0), 0, Math.PI * 2);
        ctx.fill();
      } else if (part.t === "arc") {
        const [x, y] = px(part.c);
        ctx.ellipse(x, y, (part.r[0] / 2) * N, (part.r[1] / 2) * N, 0, -rad(part.a[0]), -rad(part.a[1]), true);
        ctx.stroke();
      } else if (part.t === "blob") {                          
        const layer = this._canvas();
        const l = layer.getContext("2d");
        l.fillStyle = "#fff";
        for (const [grow, mode] of [[part.w / 2, "source-over"], [-part.w / 2, "destination-out"]]) {
          l.globalCompositeOperation = mode;
          for (const [cx, cy, r] of part.circles) {
            const [x, y] = px([cx, cy]);
            l.beginPath();
            l.arc(x, y, ((r + grow) / 2) * N, 0, Math.PI * 2);
            l.fill();
          }
        }
        ctx.drawImage(layer, 0, 0);
      }
    }
    return canvas;
  }

  _texture(name, frame = 0) {
    const prop = this.props[name];
    if (prop && prop.live) return this._live(name, prop, frame);
    let texture = this.textures.get(name);
    if (texture) return texture;
    if (prop) {                                               
      texture = new THREE.TextureLoader().load(this.folder + "props/" + prop.file);
      texture.colorSpace = THREE.SRGBColorSpace;
      this.textures.set(name, texture);
      return texture;
    }
    const N = this.spec.size;
    const [r, g, b] = this.spec.colour;
    const hot = (c) => Math.round(c + (255 - c) * 0.3);       
    const mask = this._mask(name);
    const core = this._canvas();
    const cc = core.getContext("2d");
    cc.drawImage(mask, 0, 0);
    cc.globalCompositeOperation = "source-in";
    cc.fillStyle = `rgb(${hot(r)},${hot(g)},${hot(b)})`;
    cc.fillRect(0, 0, N, N);
    const canvas = this._canvas();
    const ctx = canvas.getContext("2d");
    ctx.globalCompositeOperation = "lighter";                
    const away = 4 * N;
    for (const [spread, weight] of this.spec.glow) {
      ctx.save();
      ctx.shadowColor = `rgba(${r},${g},${b},${weight})`;
      ctx.shadowBlur = spread * N;
      ctx.shadowOffsetX = away;
      ctx.drawImage(mask, -away, 0);
      ctx.restore();
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(core, 0, 0);
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.set(name, texture);
    return texture;
  }

  _sheet(index) {
    if (!this.sheets[index]) {
      const material = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false });
      material.color.setScalar(this.spec.strength);          
      const sheet = new THREE.Sprite(material);
      sheet.renderOrder = 5;
      this.group.add(sheet);
      this.sheets[index] = sheet;
    }
    return this.sheets[index];
  }

  _stand(index) {
    if (!this.stands[index]) {
      const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
      const sheet = new THREE.Mesh(this.plane || (this.plane = new THREE.PlaneGeometry(1, 1)), material);
      sheet.renderOrder = 5;
      this.group.add(sheet);
      this.stands[index] = sheet;
    }
    return this.stands[index];
  }

  
  
  show(states, anchorOf, camera, fade, her = null) {
    const H = this.H;
    const rad = THREE.MathUtils.degToRad;
    let used = 0;
    let stood = 0;
    for (const st of states) {
      const alpha = st.a * fade;
      if (alpha <= 0.003) continue;
      const prop = this.props[st.shape];
      const tall = (prop && prop.tall) || 1;                  
      const anchor = anchorOf(st.at);
      let sheet;
      if (st.stand && her) {                                  
        sheet = this._stand(stood++);                         
        her.getWorldQuaternion(this.facing);
        sheet.position.set(st.x * H, st.y * H, st.z * H).applyQuaternion(this.facing).add(anchor);
        sheet.quaternion.copy(this.facing)
          .multiply(this.turn.setFromAxisAngle(UP, rad(st.stand[1])))
          .multiply(this.turn.setFromAxisAngle(LEFT, rad(st.stand[0])))
          .multiply(this.turn.setFromAxisAngle(UP, rad(st.stand[2] + st.r)))
          .multiply(this.turn.setFromAxisAngle(LEFT, -Math.PI / 2));
      } else {
        sheet = this._sheet(used++);
        this.toward.copy(camera.position).sub(anchor).setY(0).normalize();
        this.right.crossVectors(UP, this.toward);
        sheet.position.copy(anchor).addScaledVector(this.right, st.x * H).addScaledVector(UP, st.y * H).addScaledVector(this.toward, st.z * H);
        sheet.material.rotation = rad(st.r);
      }
      sheet.scale.set(st.s * H, st.s * tall * H, 1);
      const map = this._texture(st.shape, st.f);
      if (sheet.material.map !== map) {
        sheet.material.map = map;
        sheet.material.needsUpdate = true;
      }
      sheet.material.color.setScalar((prop && prop.strength) || this.spec.strength);   
      sheet.material.opacity = alpha;
      sheet.visible = true;
    }
    for (let i = used; i < this.sheets.length; i++) this.sheets[i].visible = false;
    for (let i = stood; i < this.stands.length; i++) this.stands[i].visible = false;
  }
}



class Sounds {
  constructor(folder, names) {
    this.on = true;
    this.buffers = new Map();
    this.playing = new Set();
    this.mouths = {};                                         
    this.mouthFps = 12;
    this.voice = null;                                        
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;                                     
    this.ctx = new Context();
    this.out = this.ctx.createGain();
    this.out.gain.value = 0.9;
    this.out.connect(this.ctx.destination);
    const wake = () => this.ctx.state === "suspended" && this.ctx.resume();
    for (const type of ["pointerdown", "keydown", "touchend"]) window.addEventListener(type, wake, { passive: true });
    fetch(folder + "sounds/mouths.json")
      .then((r) => r.json())
      .then((m) => {
        this.mouths = m.lines;
        this.mouthFps = m.fps;
      })
      .catch(() => {});                                       
    this.ready = Promise.all(
      names.map(async (name) => {
        try {
          const data = await fetch(folder + "sounds/" + name + ".mp3").then((r) => r.arrayBuffer());
          this.buffers.set(name, await this.ctx.decodeAudioData(data));
        } catch (problem) {
          console.warn("sound not loaded:", name, problem);
        }
      })
    );
  }

  play(name, gain = 1) {
    const buffer = this.buffers.get(name);
    if (!this.on || !buffer) return null;
    if (this.ctx.state !== "running") {                       
      const asked = performance.now();
      this.ctx.resume().then(() => performance.now() - asked < 400 && this._start(buffer, gain, name));
      return null;
    }
    return this._start(buffer, gain, name);
  }

  _start(buffer, gain, name) {
    const source = this.ctx.createBufferSource();
    const volume = this.ctx.createGain();
    source.buffer = buffer;
    volume.gain.value = gain;
    source.connect(volume).connect(this.out);
    source.start();
    const one = { source, volume, name, began: this.ctx.currentTime, ends: this.ctx.currentTime + buffer.duration };
    this.playing.add(one);
    if (name in this.mouths) this.voice = one;
    source.onended = () => this.playing.delete(one);
    return one;
  }

  
  
  mouth(lead = 0.04) {
    const one = this.voice;
    if (!one || !this.playing.has(one)) return null;
    const track = this.mouths[one.name];
    const i = Math.floor((this.ctx.currentTime - one.began + lead) * this.mouthFps);
    return i < track.length ? track[i] : null;
  }

  
  hush(longerThan = 0.5, seconds = 0.15) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const one of this.playing) {
      if (one.ends - now <= longerThan) continue;
      one.volume.gain.setValueAtTime(one.volume.gain.value, now);
      one.volume.gain.linearRampToValueAtTime(0, now + seconds);
      one.source.stop(now + seconds + 0.02);
      this.playing.delete(one);
    }
  }
}


const SPOKEN = ["small_smile", "talk_small", "talk_open", "talk_wide", "talk_round"];




const WAITS = { wait: ["idle", "listening"], follow: ["listen", "listening"], settle: ["sit", "content"] };


function dialAt(keys, frame, fallback) {
  if (!keys || !keys.length) return fallback;
  if (frame <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (frame <= keys[i][0]) {
      const t = (frame - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
      return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * t;
    }
  }
  return keys[keys.length - 1][1];
}


export class Companion {
  static async load(folder = "./") {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const [gltf, info, faces, marks] = await Promise.all([
      loader.loadAsync(folder + "companion.glb"),
      fetch(folder + "companion.json").then((r) => r.json()),
      fetch(folder + "faces.json").then((r) => r.json()),
      fetch(folder + "marks.json").then((r) => r.json()),
    ]);
    return new Companion(gltf, info, faces, marks, new Sounds(folder, info.sounds || []), folder);
  }

  constructor(gltf, info, faces, marks, sounds = null, folder = "./") {
    this.root = gltf.scene;
    this.sounds = sounds;
    this.heard = -1;          
    this.round = 0;           
    this.repeatSounds = true; 
                              
    this.marks = new Marks(marks, info.height, folder);
    this.camera = null;       
    this.markFade = 1;
    this.info = info;
    this.fps = info.fps;
    this.clips = info.clips;
    this.height = info.height;
    this.faces = faces;
    this.face = new FaceScreen(faces);
    this.openEyes = new Set(faces.blinking.open);            
    this.meshes = [];
    this.bones = {};
    this.root.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isMesh) return;
      o.frustumCulled = false;                               
      o.castShadow = true;
      this.meshes.push(o);
      if (o.material.name === "Pearl") {
        this.body = o;
        this.pearl = pearlMaterial(o.material, info.look, info.height);
      } else if (o.material.name === "Glass") {
        this.screen = o;
        o.material.emissiveMap = this.face.texture;
        o.material.emissive.set(1, 1, 1);
        o.material.emissiveIntensity = info.look.face_strength * TUNING.face;
        o.material.envMapIntensity = TUNING.glassMirror;
        o.castShadow = false;
      }
    });

    this.mixer = new THREE.AnimationMixer(this.root);
    this.actions = {};
    for (const clip of gltf.animations) {
      const cue = this.clips[clip.name];
      if (!cue) continue;
      const action = this.mixer.clipAction(clip);
      action.setLoop(cue.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      action.clampWhenFinished = true;
      this.actions[clip.name] = action;
    }
    
    this.enter = {};
    for (const [name, cue] of Object.entries(this.clips)) if (cue.then) this.enter[cue.then] = name;
    this.mixer.addEventListener("finished", (e) => {
      if (e.action === this.actions[this.current]) {
        this.ended = true;
        this._next();
      }
    });

    this.current = null;      
    this.ended = false;       
    this.want = null;         
    this.busy = false;        
    this.glow = 1;
    this.straight = 0;        
    this.faceOverride = null; 
    this.kept = null;         
    this.flash = null;        
    this.small = null;        
    this.blinks = true;       
    this.nextBlink = 1.5;
    this.blinkLeft = 0;
    this.held = false;        
    this.time = 0;
    this.onChange = null;     
    this._start(info.start, 0);
  }

  
  play(name) {
    if (!this.actions[name]) return;
    if (this.held) {
      this.held = false;
      this.blinks = true;
      this.actions[this.current].paused = false;
    }
    this.want = name;
    this.faceOverride = null;
    this.flash = null;
    if (!this.busy) this._next();
  }

  
  be(name) {
    const [clip, face] = WAITS[name] || [name, null];
    this.kept = face && this.faces.faces[face] ? face : null;
    const small = this.small;
    if (small && this.current === small.name && small.back === clip) return;   
    this.play(clip);
  }

  
  
  aside(name, seconds = 0) {
    const back = this._state();
    const here = this.clips[back];
    const round = this.clips[name] && this.clips[name].loop;
    if (!this.actions[name] || name === back || this.busy || this.held || !here || !here.loop || here.leave) return false;
    if (round && !(seconds > 0)) return false;
    this.play(name);
    if (!round) this.want = back;                             
    this.small = { name, back, until: round ? this.time + seconds : Infinity };
    return true;
  }

  
  showFace(name, seconds) {
    this.flash = this.faces.faces[name] && seconds > 0 ? { name, until: this.time + seconds } : null;
  }

  
  pose(name, frame = 0) {
    this.mixer.stopAllAction();
    const action = this.actions[name];
    action.reset();
    action.play();
    action.paused = true;
    action.time = Math.min(frame, this.clips[name].frames) / this.fps;
    this.current = name;
    this.ended = this.busy = false;
    this.want = null;
    this.held = true;
    this.blinks = false;
    if (this.sounds) this.sounds.hush(0);
    this.mixer.update(0);
  }

  
  
  
  
  speak(track, fps, delay = 0) {
    this.spoken = track ? { track, fps, from: performance.now() / 1000 + delay } : null;
  }

  
  setFace(name) {
    this.faceOverride = name && this.faces.faces[name] ? name : null;
  }

  _state() {
    const cue = this.clips[this.current];
    return this.ended && cue.then ? cue.then : this.current;   
  }

  _next() {
    this.busy = false;
    const want = this.want;
    if (!want) {
      if (this.ended) this._start(this.clips[this.current].then || this.info.start);
      return;
    }
    const here = this._state();
    const leave = this.clips[here] && this.clips[here].leave;
    if (leave && want !== here) {
      this.busy = true;
      return this._start(leave);
    }
    if (want === here && !this.ended) {
      this.want = null;
      return;
    }
    const enter = this.enter[want];
    if (enter && here !== want) {
      this.busy = true;
      return this._start(enter);
    }
    this.want = null;
    this._start(want);
  }

  _start(name, fade = 0.22) {
    const next = this.actions[name];
    const prev = this.actions[this.current];
    next.reset();
    next.play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fade, false);
    } else if (prev === next) {
      next.setEffectiveWeight(1);
    }
    this.current = name;
    this.ended = false;
    this.heard = -1;
    this.round = 0;
    if (this.sounds) this.sounds.hush();
    this.markFade = 0;                                        
    if (this.onChange) this.onChange(name);
  }

  
  anchor(name) {
    const [bone, share, step] = this.marks.spec.anchors[name];
    const H = this.height;
    const point = this._point || (this._point = new THREE.Vector3());
    point.set(step ? step[0] * H : 0, share * this.info.bones[bone] + (step ? step[1] * H : 0), step ? step[2] * H : 0);
    return this.bones[bone].localToWorld(point);
  }

  _markStates(cue, frame) {
    const out = [];
    for (const mark of cue.marks) {
      const keys = mark.keys;                                 
      let t = frame;
      if (cue.loop && t < keys[0][0]) t += cue.frames;        
      if (t < keys[0][0] || t > keys[keys.length - 1][0]) continue;
      for (let i = 1; i < keys.length; i++) {
        if (t <= keys[i][0]) {
          const a = keys[i - 1];
          const b = keys[i];
          const u = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 0;
          const at = (k) => a[k] + (b[k] - a[k]) * u;
          out.push({ shape: mark.shape, at: mark.at, stand: mark.stand, f: frame, x: at(1), y: at(2), z: at(3), s: at(4), r: at(5), a: at(6) });
          break;
        }
      }
    }
    return out;
  }

  
  boneAt(hit) {
    const mesh = hit.object;
    if (!mesh.isSkinnedMesh || !hit.face) return null;
    const index = mesh.geometry.attributes.skinIndex;
    const weight = mesh.geometry.attributes.skinWeight;
    let best = -1;
    let bone = null;
    for (const corner of [hit.face.a, hit.face.b, hit.face.c]) {
      for (let k = 0; k < 4; k++) {
        const w = weight.getComponent(corner, k);
        if (w > best) {
          best = w;
          bone = mesh.skeleton.bones[index.getComponent(corner, k)].name;
        }
      }
    }
    return bone;
  }

  
  tap(hit) {
    if (hit.object === this.screen) return this._react("surprised");
    const bone = this.boneAt(hit) || "body";
    if (bone.startsWith("curl")) return this._react("boing");
    if (bone.startsWith("tail")) return this._react("tail_wag", 2.4);
    if (bone.startsWith("arm")) return this._react("hello");
    if (bone.startsWith("foot")) return this._react("hop");
    return this._react("poke");
  }

  
  cuddle() {
    return this._react("love");
  }

  _react(name, seconds = 0) {
    const state = this._state();
    if (this.busy || (this.clips[state] && this.clips[state].leave)) return null;   
    this.play(name);
    clearTimeout(this._timer);
    if (seconds) this._timer = setTimeout(() => this.current === name && this.play(this.info.start), seconds * 1000);
    return name;
  }

  update(dt) {
    this.time += dt;
    if (this.small && this.current !== this.small.name) this.small = null;   
    if (this.small && this.time >= this.small.until) {        
      const { back } = this.small;
      this.small = null;
      this.play(back);
    }
    this.mixer.update(dt);
    const cue = this.clips[this.current];
    const action = this.actions[this.current];
    const frame = Math.min(action.time * this.fps, cue.frames);

    
    
    let name = this.faceOverride;
    if (!name && this.flash) {
      if (this.time < this.flash.until) name = this.flash.name;
      else this.flash = null;
    }
    if (!name && this.kept && cue.loop && !this.small) name = this.kept;
    if (!name) {
      name = "content";
      for (const [from, face] of cue.faces) if (frame >= from) name = face;
    }
    const face = this.faces.faces[name];
    let eyes = Array.isArray(face.eyes) ? face.eyes : [face.eyes, face.eyes];
    const canBlink = this.blinks && eyes.every((e) => this.openEyes.has(e));
    this.nextBlink -= dt;
    if (canBlink && this.nextBlink <= 0) {
      this.blinkLeft = 0.12;
      this.nextBlink = 2.2 + Math.random() * 3.6;            
    }
    if (this.blinkLeft > 0) {
      this.blinkLeft -= dt;
      if (canBlink) eyes = [this.faces.blinking.eyes, this.faces.blinking.eyes];
    }
    let mouth = face.mouth;
    const open = this.sounds && this.sounds.ctx ? this.sounds.mouth() : null;   
    const said = open !== null && this.faces.talking && this.faces.talking.mouths[mouth];
    if (said) mouth = said[open];
    else if (this.spoken) {                                   
      const s = this.spoken, i = Math.floor((performance.now() / 1000 - s.from + 0.03) * s.fps);   
      if (i >= s.track.length + 1.5 * s.fps) this.spoken = null;
      else mouth = SPOKEN[i >= 0 && i < s.track.length ? +s.track[i] : 0];
    }
    this.face.show(eyes, mouth);

    
    if (this.sounds && !this.held) {
      const wrapped = frame < this.heard;                     
      for (const [at, name, gain, onlyOnce] of cue.sounds || []) {
        const once = onlyOnce || !this.repeatSounds;
        const thisRound = at > this.heard && (wrapped || at <= frame);
        const nextRound = wrapped && at <= frame;
        if ((thisRound && !(once && this.round > 0)) || (nextRound && !once)) this.sounds.play(name, gain);
      }
      if (wrapped) this.round += 1;
      this.heard = frame;
    }

    
    const target = dialAt(cue.glow, frame, 1);
    this.glow = this.held ? target : this.glow + (target - this.glow) * (1 - Math.exp(-dt / 0.09));
    if (this.pearl) {
      this.pearl.uTipGlow.value = this.glow;
      this.pearl.uTime.value = this.time;
    }

    
    const stand = dialAt(cue.straight, frame, 0);
    this.straight = this.held ? stand : this.straight + (stand - this.straight) * (1 - Math.exp(-dt / 0.035));
    const shapes = this.body && this.body.morphTargetDictionary;
    if (shapes && shapes.straight !== undefined) this.body.morphTargetInfluences[shapes.straight] = this.straight;

    
    if (this.camera) {
      this.markFade = this.held ? 1 : Math.min(1, this.markFade + dt / 0.15);
      this.root.updateMatrixWorld(true);
      this.marks.show(this._markStates(cue, frame), (name) => this.anchor(name), this.camera, this.markFade, this.bones.root);
    }
  }
}





class GlowPass extends UnrealBloomPass {
  constructor(size, { strength, radius, threshold, reach }) {
    super(size, strength, radius, threshold);
    this.compositeMaterial.uniforms.bloomFactors.value = reach;   
  }

  get texture() {
    return this.renderTargetsHorizontal[0].texture;
  }

  render(renderer, writeBuffer, readBuffer) {
    const quad = this._fsQuad;
    renderer.getClearColor(this._oldClearColor);
    const oldAlpha = renderer.getClearAlpha();
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setClearColor(this.clearColor, 0);
    const draw = (material, target) => {
      quad.material = material;
      renderer.setRenderTarget(target);
      renderer.clear();
      quad.render(renderer);
    };
    this.highPassUniforms.tDiffuse.value = readBuffer.texture;
    this.highPassUniforms.luminosityThreshold.value = this.threshold;
    draw(this.materialHighPassFilter, this.renderTargetBright);
    let input = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const blur = this.separableBlurMaterials[i];
      blur.uniforms.colorTexture.value = input.texture;
      blur.uniforms.direction.value = UnrealBloomPass.BlurDirectionX;
      draw(blur, this.renderTargetsHorizontal[i]);
      blur.uniforms.colorTexture.value = this.renderTargetsHorizontal[i].texture;
      blur.uniforms.direction.value = UnrealBloomPass.BlurDirectionY;
      draw(blur, this.renderTargetsVertical[i]);
      input = this.renderTargetsVertical[i];
    }
    this.compositeMaterial.uniforms.bloomStrength.value = this.strength;
    this.compositeMaterial.uniforms.bloomRadius.value = this.radius;
    this.compositeMaterial.uniforms.bloomTintColors.value = this.bloomTintColors;
    draw(this.compositeMaterial, this.renderTargetsHorizontal[0]);
    renderer.setClearColor(this._oldClearColor, oldAlpha);
    renderer.autoClear = oldAutoClear;
  }
}




class FinalPass extends Pass {
  constructor(glow) {
    super();
    this.uniforms = { tDiffuse: { value: null }, tGlow: { value: glow }, toneMappingExposure: { value: 1 }, uHaze: { value: 1 } };
    this.material = new THREE.RawShaderMaterial({
      name: "CompanionFinal",
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        precision highp float;
        uniform mat4 modelViewMatrix;
        uniform mat4 projectionMatrix;
        attribute vec3 position;
        attribute vec2 uv;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        precision highp float;
        uniform sampler2D tDiffuse;
        uniform sampler2D tGlow;
        uniform float uHaze;
        #include <tonemapping_pars_fragment>
        #include <colorspace_pars_fragment>
        varying vec2 vUv;
        vec3 shown(vec3 light) {
          return sRGBTransferOETF(vec4(NeutralToneMapping(light), 1.0)).rgb;
        }
        void main() {
          vec4 scene = texture2D(tDiffuse, vUv);
          vec3 glow = texture2D(tGlow, vUv).rgb;
          float cover = clamp(scene.a, 0.0, 1.0);                         // how much of this pixel she (or her shadow) covers
          vec3 own = cover > 0.0 ? scene.rgb / cover : vec3(0.0);
          vec3 lit = shown(own + glow);
          vec3 halo = shown(glow);
          float haze = max(halo.r, max(halo.g, halo.b)) * uHaze;          // on a light page the halo is a faint tint
          gl_FragColor = vec4(lit * cover + halo * uHaze * (1.0 - cover), cover + (1.0 - cover) * haze);
        }`,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}




export class Stage {
  constructor(canvas, { background = "navy", controls = true } = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(23.9, 1, 0.05, 20);   
    this.background = background;
    this.companion = null;
    this.clock = new THREE.Clock();
    if (controls) {
      this.controls = new OrbitControls(this.camera, canvas);
      this.controls.enablePan = false;
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.08;
      this.controls.maxPolarAngle = Math.PI * 0.53;           
      this.controls.minPolarAngle = Math.PI * 0.12;
    }
  }

  add(companion) {
    this.companion = companion;
    const { studio, height: H } = companion.info;
    this.H = H;
    this.studio = studio;
    this.scene.add(companion.root, companion.marks.group);
    companion.camera = this.camera;

    
    const sun = new THREE.DirectionalLight(0xffffff, 0.001);  
    sun.position.set(-0.35 * H, 3.2 * H, 0.45 * H);            
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const reach = 1.5 * H;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1 * H, far: 8 * H });
    sun.shadow.radius = TUNING.shadow.blur;
    sun.shadow.blurSamples = 24;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun, sun.target);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(20 * H, 20 * H), new THREE.ShadowMaterial({ opacity: TUNING.shadow.dark }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);

    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.glow = new GlowPass(size.clone(), TUNING.glow);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.glow);
    this.final = new FinalPass(this.glow.texture);
    this.composer.addPass(this.final);

    this.setBackground(this.background);
    this.frame("hero");
    this.resize();
    return this;
  }

  
  _surroundings(panels, rimScale) {
    const { studio } = this;
    const scene = new THREE.Scene();
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(50, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          low: { value: new THREE.Vector3().fromArray(studio.sky.low).multiplyScalar(studio.sky.strength) },
          high: { value: new THREE.Vector3().fromArray(studio.sky.high).multiplyScalar(studio.sky.strength) },
        },
        vertexShader: "varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader:
          "uniform vec3 low; uniform vec3 high; varying vec3 vDir; void main() { float up = smoothstep(-0.45, 0.85, normalize(vDir).y); gl_FragColor = vec4(mix(low, high, up), 1.0); }",
      })
    );
    scene.add(sky);
    if (panels) {
      for (const lamp of studio.lights) {
        const radiance = (lamp.watts / (4 * lamp.size * lamp.size)) * TUNING.lampGain * (lamp.name.startsWith("Rim") ? rimScale : 1);
        const colour = new THREE.Color(lamp.colour[0] * radiance, lamp.colour[1] * radiance, lamp.colour[2] * radiance);
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(lamp.size, lamp.size), new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide }));
        panel.position.fromArray(lamp.position);              
        panel.lookAt(0, 0, 0);
        scene.add(panel);
      }
    }
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const map = pmrem.fromScene(scene, 0, 0.05, 200).texture;
    pmrem.dispose();
    sky.geometry.dispose();
    return map;
  }

  
  
  setBackground(name) {
    this.background = name;
    const dark = name !== "white";
    if (this.scene.environment) this.scene.environment.dispose();
    if (this.glassSky) this.glassSky.dispose();
    this.scene.environment = this._surroundings(true, dark ? 1 : this.studio.rim_on_white);
    this.glassSky = this._surroundings(false, 1);             
    if (this.companion.screen) {
      this.companion.screen.material.envMap = this.glassSky;
      this.companion.screen.material.needsUpdate = true;
    }
    this.floor.material.opacity = dark ? TUNING.shadow.dark : TUNING.shadow.white;
    this.final.uniforms.uHaze.value = dark ? 1 : TUNING.hazeOnWhite;
  }

  
  frame(view = "hero") {
    const H = this.H;
    const dirs = { hero: [0.42, 0.1, 1], front: [0, 0.04, 1], side: [-1, 0.04, 0.02], back: [0, 0.04, -1], "side-back": [-1, 0.1, -0.55], "hero-left": [-0.42, 0.1, 1] };
    this.view = new THREE.Vector3().fromArray(dirs[view] || dirs.hero).normalize();
    this.aim = new THREE.Vector3(0, 0.6 * H, 0);
    this._place();
  }

  _place() {
    const H = this.H;
    const tall = Math.max(1.72 * H, (1.38 * H) / this.camera.aspect);    
    const distance = tall / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.position.copy(this.aim).addScaledVector(this.view, distance);
    this.camera.lookAt(this.aim);
    if (this.controls) {
      this.controls.target.copy(this.aim);
      this.controls.minDistance = distance * 0.55;
      this.controls.maxDistance = distance * 1.6;
      this.controls.update();
    }
  }

  resize() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this._place();
  }

  
  pick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const point = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(point, this.camera);
    for (const mesh of this.companion.meshes) if (mesh.isSkinnedMesh) mesh.computeBoundingSphere();
    return ray.intersectObjects(this.companion.meshes, false)[0] || null;
  }

  render(dt = Math.min(this.clock.getDelta(), 0.1)) {
    if (this.controls) this.controls.update();
    this.companion.update(dt);
    this.composer.render(dt);
  }
}
