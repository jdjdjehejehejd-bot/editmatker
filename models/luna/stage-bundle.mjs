// src/lib/vtuber/rig.ts
var EXPRESSION_LABEL = {
  neutral: "\uBB34\uD45C\uC815",
  smile: "\uBBF8\uC18C",
  happy: "\uC6C3\uC74C",
  joy: "\uD65C\uC9DD",
  laugh: "\uD06C\uAC8C \uC6C3\uC74C",
  wink: "\uC719\uD06C",
  surprised: "\uB180\uB78C",
  sad: "\uC2AC\uD514",
  sleepy: "\uC878\uB9BC",
  pout: "\uC090\uCE68",
  shy: "\uBD80\uB044\uB7FC",
  angry: "\uD654\uB0A8",
  tongue: "\uBA54\uB871"
};
var EXPRESSION_ORDER = Object.keys(EXPRESSION_LABEL);
function resolvePart(rig, id, fallback) {
  return id && rig.parts[id] ? id : fallback;
}
function emptyPose() {
  return {
    nodes: {},
    expression: {},
    alpha: {},
    parts: {},
    blink: 0,
    mouthOpen: 0,
    root: { x: 0, y: 0, scale: 1, rot: 0 }
  };
}
function renderScene(ctx, scene) {
  const { rig, atlas, pose, camera, width, height, dpr, flip } = scene;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (scene.clear !== false) ctx.clearRect(0, 0, width, height);
  ctx.lineCap = "round";
  if (flip) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  const nodes = new Map(rig.nodes.map((n) => [n.id, n]));
  const sorted = [...rig.nodes].sort((a, b) => a.z - b.z);
  const world = /* @__PURE__ */ new Map();
  const zero = { a: 0, x: 0, y: 0, sx: 1, sy: 1 };
  for (const node of sorted) {
    const parent = node.parent ? world.get(node.parent) ?? zero : zero;
    const extra = pose.nodes[node.id] || {};
    const lx = node.x + (extra.dx || 0);
    const ly = node.y + (extra.dy || 0);
    const cos = Math.cos(parent.a);
    const sin = Math.sin(parent.a);
    world.set(node.id, {
      a: parent.a + (node.rot || 0) + (extra.rot || 0),
      x: parent.x + lx * parent.sx * cos - ly * parent.sy * sin,
      y: parent.y + lx * parent.sx * sin + ly * parent.sy * cos,
      sx: parent.sx * (extra.sx ?? 1),
      sy: parent.sy * (extra.sy ?? 1)
    });
  }
  void nodes;
  const originX = width / 2 + camera.x;
  const originY = height * 0.98 + camera.y;
  for (const node of sorted) {
    const w = world.get(node.id) ?? zero;
    const partId = pose.parts[node.id] ?? node.part;
    const part = partId ? rig.parts[partId] : void 0;
    if (!part) continue;
    const alpha = pose.alpha[node.id];
    if (alpha === 0) continue;
    ctx.save();
    ctx.translate(originX, originY);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(pose.root.x, pose.root.y);
    ctx.rotate(pose.root.rot);
    ctx.scale(pose.root.scale, pose.root.scale);
    ctx.translate(w.x, w.y);
    ctx.rotate(w.a);
    const base = node.scale ?? 1;
    ctx.scale(w.sx * base, w.sy * base);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha ?? 1));
    if (part.mirror) ctx.scale(-1, 1);
    ctx.drawImage(atlas, part.x, part.y, part.w, part.h, -part.pivot[0], -part.pivot[1], part.w, part.h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// src/lib/vtuber/scenes.ts
var starsCache = /* @__PURE__ */ new Map();
function stars(count) {
  const key = String(count);
  const hit = starsCache.get(key);
  if (hit) return hit;
  const arr = [];
  for (let i = 0; i < count; i++) {
    arr.push({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.9,
      tw: Math.random() * Math.PI * 2,
      sp: 0.5 + Math.random() * 1.6
    });
  }
  starsCache.set(key, arr);
  return arr;
}
function drawScene(ctx, scene, width, height, now) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  if (scene === "transparent") {
    ctx.restore();
    return;
  }
  if (scene === "studio") {
    const g2 = ctx.createLinearGradient(0, 0, 0, height);
    g2.addColorStop(0, "#26233a");
    g2.addColorStop(0.55, "#17151f");
    g2.addColorStop(1, "#0c0b12");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, width, height);
    const spot = ctx.createRadialGradient(width * 0.5, height * 0.18, 10, width * 0.5, height * 0.18, height * 0.85);
    spot.addColorStop(0, "rgba(190,170,255,0.28)");
    spot.addColorStop(0.5, "rgba(140,120,220,0.08)");
    spot.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, width, height);
    ctx.beginPath();
    ctx.ellipse(width / 2, height * 0.965, width * 0.42, height * 0.035, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(150,130,220,0.10)";
    ctx.fill();
    ctx.strokeStyle = "rgba(190,170,255,0.18)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (scene === "moonlight") {
    const g2 = ctx.createLinearGradient(0, 0, 0, height);
    g2.addColorStop(0, "#1b1733");
    g2.addColorStop(0.45, "#2a2350");
    g2.addColorStop(0.8, "#3d3468");
    g2.addColorStop(1, "#241f3e");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, width, height);
    const mx = width * 0.76;
    const my = height * 0.18;
    const mr = Math.min(width, height) * 0.085;
    const halo = ctx.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3.4);
    halo.addColorStop(0, "rgba(226,216,255,0.5)");
    halo.addColorStop(0.4, "rgba(190,175,250,0.16)");
    halo.addColorStop(1, "rgba(190,175,250,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fillStyle = "#efe9ff";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mx - mr * 0.35, my - mr * 0.25, mr * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(198,186,238,0.55)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mx + mr * 0.3, my + mr * 0.3, mr * 0.1, 0, Math.PI * 2);
    ctx.fill();
    for (const s of stars(90)) {
      const a = 0.28 + 0.6 * (0.5 + 0.5 * Math.sin(now * s.sp + s.tw));
      ctx.globalAlpha = a;
      ctx.fillStyle = "#f3efff";
      ctx.beginPath();
      ctx.arc(s.x * width, s.y * height * 0.7, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const side of [0, 1]) {
      const x0 = side ? width * 0.9 : width * 0.1;
      const dir = side ? 1 : -1;
      const cg = ctx.createLinearGradient(x0, 0, x0 + dir * width * 0.1, 0);
      cg.addColorStop(0, "rgba(28,22,52,0.85)");
      cg.addColorStop(1, "rgba(28,22,52,0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0 + dir * width * 0.1, 0);
      ctx.quadraticCurveTo(x0 + dir * width * 0.02, height * 0.5, x0 + dir * width * 0.08, height);
      ctx.lineTo(x0 - dir * width * 0.02, height);
      ctx.closePath();
      ctx.fill();
    }
    const floor = ctx.createLinearGradient(0, height * 0.75, 0, height);
    floor.addColorStop(0, "rgba(206,192,255,0)");
    floor.addColorStop(1, "rgba(206,192,255,0.16)");
    ctx.fillStyle = floor;
    ctx.fillRect(0, height * 0.75, width, height * 0.25);
    ctx.restore();
    return;
  }
  if (scene === "nebula") {
    const g2 = ctx.createLinearGradient(0, 0, width, height);
    g2.addColorStop(0, "#0e0a20");
    g2.addColorStop(0.5, "#1d1440");
    g2.addColorStop(1, "#0b0817");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, width, height);
    const blobs = [
      [0.25, 0.3, 0.5, "rgba(126,92,240,0.35)"],
      [0.75, 0.42, 0.42, "rgba(226,120,210,0.22)"],
      [0.5, 0.72, 0.55, "rgba(92,120,250,0.22)"],
      [0.12, 0.8, 0.3, "rgba(160,120,255,0.18)"]
    ];
    for (const [bx, by, br, color] of blobs) {
      const rg = ctx.createRadialGradient(bx * width, by * height, 0, bx * width, by * height, br * height);
      rg.addColorStop(0, color);
      rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, width, height);
    }
    for (const s of stars(160)) {
      const a = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(now * s.sp + s.tw));
      ctx.globalAlpha = a;
      ctx.fillStyle = s.r > 1.8 ? "#fff6ff" : "#e6ddff";
      ctx.beginPath();
      ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    return;
  }
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, "#05060f");
  g.addColorStop(0.6, "#0b0d22");
  g.addColorStop(1, "#151334");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-0.5);
  const milky = ctx.createLinearGradient(0, -height * 0.28, 0, height * 0.28);
  milky.addColorStop(0, "rgba(160,150,255,0)");
  milky.addColorStop(0.5, "rgba(196,184,255,0.12)");
  milky.addColorStop(1, "rgba(160,150,255,0)");
  ctx.fillStyle = milky;
  ctx.fillRect(-width, -height * 0.3, width * 2, height * 0.6);
  ctx.restore();
  for (const s of stars(240)) {
    const a = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(now * s.sp + s.tw));
    ctx.globalAlpha = a;
    ctx.fillStyle = "#f5f2ff";
    ctx.beginPath();
    ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// src/lib/vtuber/stage.ts
var sparks = [];
function stepSparks(dt, intensity) {
  if (Math.random() < dt * 8 * intensity && sparks.length < 80) {
    sparks.push({
      x: 0.1 + Math.random() * 0.8,
      y: 0.55 + Math.random() * 0.4,
      vx: (Math.random() - 0.5) * 0.02,
      vy: -0.01 - Math.random() * 0.03,
      life: 0,
      max: 2.5 + Math.random() * 3,
      size: 1 + Math.random() * 2.6
    });
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.life += dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.life > s.max) sparks.splice(i, 1);
  }
}
function drawSparks(ctx, width, height) {
  for (const s of sparks) {
    const t = s.life / s.max;
    const alpha = Math.sin(t * Math.PI) * 0.85;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#efe8ff";
    ctx.beginPath();
    ctx.arc(s.x * width, s.y * height, s.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = alpha * 0.4;
    ctx.beginPath();
    ctx.arc(s.x * width, s.y * height, s.size * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
var FALLBACK_FONT = '"Pretendard Variable", "Pretendard", -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
function drawBubble(ctx, bubble, width, height, now) {
  const age = now - bubble.born;
  if (age < 0 || age > bubble.ttl) return;
  const tIn = Math.min(1, age / 0.22);
  const tOut = Math.min(1, Math.max(0, (bubble.ttl - age) / 0.3));
  const pop = tIn * tOut;
  if (pop <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, pop * 1.4);
  const baseX = width * 0.5;
  const baseY = height * 0.13;
  ctx.translate(baseX, baseY - (1 - tIn) * 12);
  const scale = 0.86 + pop * 0.14;
  ctx.scale(scale, scale);
  const font = Math.round(Math.max(15, width * 0.026));
  ctx.font = `600 ${font}px ${FALLBACK_FONT}`;
  const maxW = Math.min(width * 0.78, 620);
  const words = bubble.text.split(/(\s+)/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line + w;
    if (ctx.measureText(test).width > maxW && line.trim()) {
      lines.push(line.trim());
      line = w.trimStart();
    } else {
      line = test;
    }
  }
  if (line.trim()) lines.push(line.trim());
  const shown = lines.slice(-3);
  const lineH = font * 1.34;
  let tw = 0;
  for (const l of shown) tw = Math.max(tw, ctx.measureText(l).width);
  const padX = font * 1.15;
  const padY = font * 0.85;
  const bw = Math.min(maxW + padX * 2, tw + padX * 2);
  const bh = shown.length * lineH + padY * 2;
  const r = Math.min(26, bh / 2);
  ctx.save();
  ctx.shadowColor = "rgba(20,12,40,0.35)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  const bg = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
  bg.addColorStop(0, "rgba(38,30,64,0.92)");
  bg.addColorStop(1, "rgba(24,18,44,0.94)");
  ctx.beginPath();
  roundRect(ctx, -bw / 2, -bh / 2, bw, bh, r);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.restore();
  const border = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
  border.addColorStop(0, "rgba(196,182,255,0.9)");
  border.addColorStop(0.5, "rgba(150,132,226,0.7)");
  border.addColorStop(1, "rgba(196,182,255,0.9)");
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  roundRect(ctx, -bw / 2, -bh / 2, bw, bh, r);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-16, bh / 2 - 2);
  ctx.quadraticCurveTo(-4, bh / 2 + 22, 12, bh / 2 - 2);
  ctx.closePath();
  ctx.fillStyle = "rgba(30,24,52,0.95)";
  ctx.fill();
  ctx.strokeStyle = "rgba(170,152,236,0.75)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-16, bh / 2 - 1);
  ctx.quadraticCurveTo(-4, bh / 2 + 22, 12, bh / 2 - 1);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = bubble.kind === "sing" ? "#e9d8ff" : "#f4f0ff";
  for (let i = 0; i < shown.length; i++) {
    const y = -bh / 2 + padY + lineH * (i + 0.5);
    const reveal = Math.max(0, Math.min(1, (age - 0.05 * i) / 0.12));
    if (reveal < 1) {
      ctx.save();
      ctx.globalAlpha *= reveal;
      ctx.fillText(shown[i], 0, y);
      ctx.restore();
    } else {
      ctx.fillText(shown[i], 0, y);
    }
  }
  ctx.fillStyle = "rgba(214,200,255,0.9)";
  drawStar4(ctx, -bw / 2 - 10, -bh / 2 + 8, 5, 0.3);
  drawStar4(ctx, bw / 2 + 10, bh / 2 - 10, 4, -0.4);
  ctx.restore();
}
function drawStar4(ctx, x, y, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + i * Math.PI / 4 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.28;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawStage(o, dt) {
  const { ctx, width, height, dpr } = o;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (o.scene !== "transparent") {
    drawScene(ctx, o.scene, width, height, o.now);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  renderScene(ctx, {
    rig: o.rig,
    atlas: o.atlas,
    pose: o.pose,
    camera: o.camera,
    width,
    height,
    dpr,
    flip: o.flip,
    clear: false
  });
  ctx.restore();
  ctx.restore();
  stepSparks(dt, o.sparkle);
  drawSparks(ctx, width, height);
  if (o.bubble) drawBubble(ctx, o.bubble, width, height, o.now);
}

// src/lib/vtuber/live.ts
var clamp = (v, a, b) => Math.max(a, Math.min(b, v));
var ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
function createLiveState() {
  return { x: 0, y: 0, headX: 0, headY: 0, headRot: 0, bodyRot: 0, blink: 0, mouthOpen: 0, breath: 0 };
}
var Blinker = class {
  constructor(random = Math.random) {
    this.random = random;
  }
  random;
  next = 2;
  t = 0;
  phase = -1;
  value = 0;
  update(dt) {
    this.t += dt;
    if (this.phase < 0 && this.t >= this.next) {
      this.phase = 0;
      this.t = 0;
    }
    if (this.phase >= 0) {
      const dur = 0.16;
      const p = this.t / dur;
      this.value = p < 0.45 ? ease(p / 0.45) : p < 0.55 ? 1 : 1 - ease(Math.min(1, (p - 0.55) / 0.45));
      if (p >= 1) {
        this.phase = -1;
        this.t = 0;
        this.next = 1.6 + this.random() * 4.2;
        this.value = 0;
      }
    }
  }
  blink() {
    if (this.phase < 0) {
      this.phase = 0;
      this.t = 0;
    }
  }
};
function visemeFor(open, pitch) {
  if (open < 0.08) return "rest";
  if (pitch > 0.68) return open > 0.5 ? "ee" : "ih";
  if (pitch < 0.33) return open > 0.5 ? "ou" : "oh";
  return "aa";
}
function motionPose(motion, t, energy) {
  const e = clamp(energy, 0.35, 1.5);
  const base = { headX: 0, headY: 0, headRot: 0, bodyRot: 0, rootX: 0, rootY: 0, squash: 1, done: true };
  switch (motion) {
    case "greet": {
      const p = clamp(t / 1.2, 0, 1);
      const wave = Math.sin(t * 8) * (1 - p);
      return { ...base, headY: -12 * Math.sin(p * Math.PI), headRot: wave * 0.1, bodyRot: -0.045 * Math.sin(p * Math.PI), done: p >= 1 };
    }
    case "nod": {
      const p = clamp(t / 0.7, 0, 1);
      return { ...base, headY: Math.sin(p * Math.PI) * 15, done: p >= 1 };
    }
    case "shake": {
      const p = clamp(t / 0.8, 0, 1);
      const sway = Math.sin(t * 22) * (1 - p) * 12;
      return { ...base, headX: sway, headRot: sway * 4e-3, done: p >= 1 };
    }
    case "bounce": {
      const p = clamp(t / 0.9, 0, 1);
      const hop = Math.abs(Math.sin(t * Math.PI * 2.4)) * (1 - p) * 24 * e;
      return { ...base, headY: hop * 0.35, rootY: -hop, done: p >= 1 };
    }
    case "sway": {
      const p = clamp(t / 1.5, 0, 1);
      const amp = Math.sin(p * Math.PI);
      return {
        ...base,
        headX: Math.sin(t * 3.6) * 16 * amp,
        headRot: Math.sin(t * 3.6 + 0.5) * 0.1 * amp,
        bodyRot: Math.sin(t * 3.6 + 1.1) * 0.055 * amp,
        done: p >= 1
      };
    }
    case "spin": {
      const p = clamp(t / 1.4, 0, 1);
      return {
        ...base,
        headY: -8 * Math.sin(p * Math.PI),
        bodyRot: (1 - Math.cos(p * Math.PI * 2)) * 0.16,
        rootY: -6 * Math.sin(p * Math.PI),
        done: p >= 1
      };
    }
    case "excite": {
      const p = clamp(t / 1.3, 0, 1);
      const k = Math.sin(p * Math.PI);
      return {
        ...base,
        headX: Math.sin(t * 14) * 7 * k,
        headY: -k * 10,
        headRot: Math.sin(t * 14) * 0.045 * k,
        bodyRot: Math.sin(t * 14 + 1) * 0.045 * k,
        rootY: -Math.abs(Math.sin(t * Math.PI * 3.4)) * 15 * k,
        done: p >= 1
      };
    }
    default:
      return base;
  }
}
function buildPose(rig, live, opts) {
  const { input, now, blink, viseme, motion, breath } = opts;
  const expr = rig.expressions[input.mood] ?? {};
  const baseHeadRot = (expr.headTilt ?? 0) * Math.PI / 180;
  const idleX = Math.sin(now * 0.9) * 5;
  const idleY = Math.sin(now * 1.3 + 1) * 3;
  const headX = clamp(live.x * 24 + idleX, -34, 34) + motion.headX;
  const headY = clamp(live.y * 12 + idleY, -24, 24) + motion.headY;
  const headRot = clamp(live.x * 0.09, -0.15, 0.15) + Math.sin(now * 0.7) * 0.012 + baseHeadRot + motion.headRot;
  const bodyRot = (live.x * 0.03 + Math.sin(now * 0.8 + 0.6) * 8e-3 + motion.bodyRot) * (input.flip ? 1 : 1);
  const breathLift = -breath * 2.2;
  const eyeLpart = resolvePart(rig, blink > 0.55 ? rig.blinkParts[0] : expr.eyeL, "eyeL_open");
  const eyeRpart = resolvePart(rig, blink > 0.55 ? rig.blinkParts[1] : expr.eyeR, "eyeR_open");
  const gazeX = clamp(live.x * 4.4, -5, 5);
  const gazeY = clamp(live.y * 3, -3.5, 3.5);
  const talking = input.voice > 0.07;
  const mouthPart = resolvePart(rig, talking ? rig.visemes[viseme] : expr.mouth, "mouth_neutral");
  const bump = clamp(live.mouthOpen, 0, 1);
  const parts = {
    eyeL: eyeLpart,
    eyeR: eyeRpart,
    mouth: mouthPart,
    browL: resolvePart(rig, expr.browL, "brow"),
    browR: resolvePart(rig, expr.browR, "brow"),
    fronthair: input.hair === "B" ? "fronthairB" : "fronthairA"
  };
  const alpha = {
    blush: expr.blushAlpha ?? 0.35,
    tear: expr.tearAlpha ?? 0
  };
  const blinkSquash = 1 - blink * 0.5;
  const eyeScale = expr.eyeScale ?? 1;
  return {
    nodes: {
      root: { dx: motion.rootX * (input.flip ? -1 : 1) },
      head: { dx: headX, dy: headY, rot: headRot },
      body: { rot: bodyRot * 0.62, dy: breathLift },
      backhair: { rot: -headRot * 0.5 + Math.sin(now * 1.1) * 6e-3, dx: -headX * 0.14, dy: breathLift * 0.5 },
      ahoge: { rot: Math.sin(now * 3.1) * 0.09 + headRot * 0.5 + bump * 0.06 },
      eyeL: { dx: gazeX, dy: gazeY, sy: blinkSquash, sx: 1 + (1 - blink) * (eyeScale - 1) },
      eyeR: { dx: gazeX, dy: gazeY, sy: blinkSquash, sx: 1 + (1 - blink) * (eyeScale - 1) },
      browL: { dy: -gazeY * 0.5, rot: expr.browL === "browWorry" ? -0.06 : 0 },
      browR: { dy: -gazeY * 0.5, rot: expr.browR === "browWorry" ? 0.06 : 0 },
      mouth: {
        dy: gazeY * 0.4,
        sy: talking ? 0.75 + bump * 0.6 : 1,
        sx: talking ? 0.86 + bump * 0.28 : 1
      },
      fronthair: { dx: headX * 0.05 + Math.sin(now * 0.9) * 2, dy: headY * 0.04, rot: headRot * 0.06 },
      ornaments: { dx: headX * 0.05, dy: headY * 0.04, rot: headRot * 0.06 },
      blush: { dy: gazeY * 0.3 },
      tear: { dy: gazeY * 0.4 }
    },
    expression: expr,
    alpha,
    parts,
    blink,
    mouthOpen: live.mouthOpen,
    root: {
      x: motion.rootX * (input.flip ? -1 : 1),
      y: motion.rootY,
      scale: 1,
      rot: 0
    }
  };
}
export {
  Blinker,
  buildPose,
  createLiveState,
  drawStage,
  emptyPose,
  motionPose,
  visemeFor
};
