// 루나(Luna) 모델 제작 키트 — 캐릭터 아트를 캔버스로 그리는 공용 도구 모음.
// 최종 결과물: public/vtuber/{luna-atlas.png, luna-rig.json, luna-concept.jpg}
import { createCanvas } from "@napi-rs/canvas";

export const PAL = {
  // 머리카락: 은빛 라벤더
  hairLit: "#FBF8FF",
  hairBase: "#E7DEF6",
  hairMid: "#D4C8EE",
  hairShade: "#B7A6DC",
  hairDeep: "#9A86C5",
  hairLine: "#7C6BA3",
  hairInner: "#A996D2",
  hairInk: "#5F5083",
  // 피부
  skin: "#FDEDF1",
  skinWarm: "#FBE3EA",
  skinShade: "#F4D3DF",
  skinDeep: "#EBBACB",
  skinLine: "#B98A9A",
  blush: "#F7B7C6",
  // 의상
  black: "#2B2639",
  black2: "#3A3450",
  black3: "#4A4266",
  blackLine: "#15111F",
  white: "#F8F6FD",
  white2: "#EAE5F6",
  white3: "#D4CCE8",
  whiteLine: "#A99CC7",
  plaid: "#2E2942",
  plaidLine: "#4B4268",
  plaidHi: "#6B5F93",
  // 눈
  irisLight: "#B7A5F5",
  iris: "#9A83EA",
  irisDeep: "#6E55C8",
  irisDark: "#42317F",
  pupil: "#2A2050",
  lash: "#3B2E4F",
  lashSoft: "#5B4A70",
  brow: "#B3A3CE",
  // 강조
  star: "#D9D0F6",
  starLine: "#A797CF",
  gold: "#E8D86B",
  accent: "#B9AEEA",
  moon: "#C9BCF2",
};

export function canvas(w, h) {
  const c = createCanvas(Math.ceil(w), Math.ceil(h));
  const ctx = c.getContext("2d");
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  return { c, ctx };
}

/** 부드러운 곡선 경로: [ [x,y], [x,y], ... ] 를 카타멀-롬으로 잇습니다. */
export function smoothPath(ctx, pts, close = false, tension = 1) {
  if (!pts.length) return;
  const p = pts;
  ctx.moveTo(p[0][0], p[0][1]);
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[i + 2] || p2;
    const t = tension / 6;
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) * t,
      p1[1] + (p2[1] - p0[1]) * t,
      p2[0] - (p3[0] - p1[0]) * t,
      p2[1] - (p3[1] - p1[1]) * t,
      p2[0],
      p2[1]
    );
  }
  if (close) ctx.closePath();
}

export function shape(ctx, build, { fill, stroke, lw = 3, alpha = 1, shadow } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  build(ctx);
  if (fill) {
    if (shadow) {
      ctx.shadowColor = shadow.color || "rgba(90,70,140,0.25)";
      ctx.shadowBlur = shadow.blur ?? 12;
      ctx.shadowOffsetY = shadow.y ?? 4;
    }
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  ctx.restore();
}

export function lin(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

export function rad(ctx, x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** 가느다란 별(반짝임) 4꼭짓점 */
export function star4(ctx, x, y, r, rot = 0, inner = 0.26) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i * Math.PI) / 4 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * inner;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function star5(ctx, x, y, r, rot = -Math.PI / 2, inner = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * inner;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** 별 모양 크리스탈(보석) — 안쪽 면과 하이라이트 포함 */
export function crystalStar(ctx, x, y, r, rot = 0, { fill, light, line, lw = 2.5 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
  ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
  ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
  ctx.closePath();
  const g = ctx.createLinearGradient(-r * 0.4, -r, r * 0.5, r);
  g.addColorStop(0, light);
  g.addColorStop(0.55, fill);
  g.addColorStop(1, fill);
  ctx.fillStyle = g;
  ctx.fill();
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  // 안쪽 면
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.92);
  ctx.lineTo(0, r * 0.92);
  ctx.moveTo(-r * 0.9, 0);
  ctx.lineTo(r * 0.9, 0);
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = r * 0.035;
  ctx.stroke();
  ctx.restore();
}

/**
 * 가닥(헤어 로크) — 중심선(spine)을 따라 폭이 변하는 곡선 덩어리.
 * width: [시작 폭, 중간 폭, 끝 폭] 비율(중심 기준 반폭×2)
 */
export function lock(ctx, spine, w0, wMid, w1, opts = {}) {
  const { fill, stroke, lw = 3, shade = 0, alpha = 1, taper = 0.92 } = opts;
  const n = spine.length;
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const p = spine[i];
    const prev = spine[Math.max(0, i - 1)];
    const next = spine[Math.min(n - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const w =
      t < 0.5
        ? w0 + (wMid - w0) * Math.sin((t / 0.5) * Math.PI * 0.5)
        : wMid + (w1 - wMid) * Math.pow((t - 0.5) / 0.5, 0.8);
    const ww = (w * taper) / 2;
    left.push([p[0] + nx * ww, p[1] + ny * ww]);
    right.push([p[0] - nx * ww, p[1] - ny * ww]);
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  smoothPath(ctx, left);
  // tip
  const tip = spine[n - 1];
  ctx.lineTo(tip[0], tip[1]);
  smoothPath(ctx, right.slice().reverse());
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
    if (shade) {
      ctx.save();
      ctx.clip();
      ctx.globalAlpha *= shade;
      ctx.fillStyle = PAL.hairShade;
      ctx.translate(4, 0);
      ctx.fill();
      ctx.restore();
    }
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  ctx.restore();
  return { left, right };
}

/** 안쪽 결(머리카락 가는 선) */
export function strands(ctx, spine, width, { color = PAL.hairShade, lw = 2.4, alpha = 0.9, from = 0.15, to = 0.85 } = {}) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (let i = 0; i < spine.length - 1; i++) {
    const t = i / (spine.length - 1);
    if (t < from || t > to) continue;
    const p = spine[i];
    const q = spine[i + 1];
    const nx = -(q[1] - p[1]);
    const ny = q[0] - p[0];
    const len = Math.hypot(nx, ny) || 1;
    const off = width * (0.18 + 0.24 * Math.sin(t * Math.PI));
    ctx.moveTo(p[0] + (nx / len) * off, p[1] + (ny / len) * off);
    ctx.quadraticCurveTo(
      (p[0] + q[0]) / 2 + (nx / len) * off * 0.6,
      (p[1] + q[1]) / 2 + (ny / len) * off * 0.6,
      q[0] + (nx / len) * off * 0.2,
      q[1] + (ny / len) * off * 0.2
    );
  }
  ctx.stroke();
  ctx.restore();
}

/** 사각형 영역에 마스크를 씌운 뒤 그리기 */
export function masked(ctx, build, draw) {
  ctx.save();
  ctx.beginPath();
  build(ctx);
  ctx.clip();
  draw(ctx);
  ctx.restore();
}

/** 흐린 원(볼터치, 그림자) — 바깥으로 갈수록 투명해지는 부드러운 점 */
export function softDot(ctx, x, y, rx, ry, color, alpha = 1) {
  ctx.save();
  // 색을 rgba로 바꿔 '투명'으로 페이드 (흰색으로 페이드하면 사각 박스가 생김)
  const toRgba = (hex) => {
    if (hex.startsWith("rgba")) return hex;
    if (hex.startsWith("rgb(")) return hex.replace("rgb(", "rgba(").replace(")", ",1)");
    const h = hex.replace("#", "");
    const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const r = parseInt(n.slice(0, 2), 16);
    const g = parseInt(n.slice(2, 4), 16);
    const b = parseInt(n.slice(4, 6), 16);
    return `rgba(${r},${g},${b},1)`;
  };
  const rgba = toRgba(color);
  const clear = rgba.replace(/,1\)$/, ",0)");
  const max = Math.max(rx, ry);
  ctx.globalAlpha *= alpha;
  // 그라데이션은 변환 전 좌표계에서 만들어야 위치가 맞습니다.
  const g = ctx.createRadialGradient(x, y, 0, x, y, max);
  g.addColorStop(0, rgba);
  g.addColorStop(0.55, rgba);
  g.addColorStop(1, clear);
  ctx.translate(x, y);
  ctx.scale(rx / max, ry / max);
  ctx.beginPath();
  ctx.arc(0, 0, max, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}
