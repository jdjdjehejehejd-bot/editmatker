// 루나(Luna) 캐릭터 아트 v3
import { PAL, smoothPath, shape, lin, rad, star4, star5, crystalStar, lock, strands, softDot, canvas } from "./kit.mjs";

export const FACE = {
  skullRx: 198,
  chinY: 224,
  eyeY: 70,
  eyeDX: 84,
  mouthY: 160,
  blushY: 108,
};

const sym = (ctx, s, fn) => {
  ctx.save();
  if (s < 0) ctx.scale(-1, 1);
  fn(ctx);
  ctx.restore();
};

/* ═══════════════════════════ 얼굴 ═══════════════════════════ */

export function drawHeadBase(ctx) {
  const skull = (c) => {
    c.moveTo(0, -230);
    c.bezierCurveTo(112, -230, 192, -168, 192, -54);
    c.bezierCurveTo(192, 24, 178, 86, 142, 124);
    c.bezierCurveTo(106, 160, 58, 202, 0, 214);
    c.bezierCurveTo(-58, 202, -106, 160, -142, 124);
    c.bezierCurveTo(-178, 86, -192, 24, -192, -54);
    c.bezierCurveTo(-192, -168, -112, -230, 0, -230);
    c.closePath();
  };
  shape(ctx, skull, {
    fill: lin(ctx, 0, -230, 0, 214, [
      [0, "#FFF0F4"],
      [0.62, PAL.skin],
      [1, "#FCE6ED"],
    ]),
    stroke: PAL.skinLine,
    lw: 2.3,
  });
  ctx.save();
  ctx.beginPath();
  skull(ctx);
  ctx.clip();
  softDot(ctx, 0, 16, 198, 72, "#F7DAE5", 0.5);
  softDot(ctx, 0, 236, 90, 38, PAL.skinDeep, 0.55);
  softDot(ctx, -134, 96, 62, 52, "#FFE9F2", 0.75);
  softDot(ctx, 134, 96, 62, 52, "#FFE9F2", 0.75);
  // 볼터치 살짝 (피부 단계)
  softDot(ctx, -126, 110, 46, 30, "rgba(246,176,196,0.35)", 1);
  softDot(ctx, 126, 110, 46, 30, "rgba(246,176,196,0.35)", 1);
  // 턱선 그늘 (얼굴 라인 바로 안쪽)
  ctx.save();
  ctx.strokeStyle = "rgba(238,190,205,0.5)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-150, 130);
  ctx.bezierCurveTo(-112, 168, -60, 208, 0, 220);
  ctx.bezierCurveTo(60, 208, 112, 168, 150, 130);
  ctx.stroke();
  ctx.restore();
  softDot(ctx, -178, 54, 40, 92, "#F6D8E4", 0.55);
  softDot(ctx, 178, 54, 40, 92, "#F6D8E4", 0.55);
  ctx.restore();

  // 귀
  for (const s of [-1, 1]) {
    sym(ctx, s, (c) => {
      shape(
        c,
        (p) => {
          p.moveTo(178, -14);
          p.bezierCurveTo(202, -42, 222, -24, 220, 8);
          p.bezierCurveTo(218, 46, 202, 78, 180, 86);
          p.bezierCurveTo(172, 88, 174, 60, 172, 38);
          p.closePath();
        },
        { fill: PAL.skin, stroke: PAL.skinLine, lw: 2.1 }
      );
      c.strokeStyle = "#EDBDCD";
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(188, 2);
      c.quadraticCurveTo(206, 20, 190, 52);
      c.stroke();
      c.beginPath();
      c.moveTo(196, -8);
      c.quadraticCurveTo(212, 12, 204, 36);
      c.stroke();
    });
  }

  // 코
  ctx.save();
  ctx.strokeStyle = "#E8AFC1";
  ctx.lineWidth = 2.4;
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.moveTo(-3, 110);
  ctx.quadraticCurveTo(3, 117, 9, 111);
  ctx.stroke();
  ctx.restore();

  // 인중 그늘
  softDot(ctx, 0, 182, 26, 14, "#F1C6D4", 0.4);
  // 앞머리 그늘 (이마 위쪽으로)
  const brow = ctx.createLinearGradient(0, -210, 0, -30);
  brow.addColorStop(0, "rgba(186,150,200,0.42)");
  brow.addColorStop(0.55, "rgba(206,170,210,0.18)");
  brow.addColorStop(1, "rgba(206,170,210,0)");
  ctx.fillStyle = brow;
  ctx.fillRect(-210, -215, 420, 190);
}

/* ───────────── 눈 ───────────── */
export function drawEye(ctx, kind = "open") {
  const L = "#3A2B4E";
  const half = kind === "half";
  const wide = kind === "wide" ? 1.12 : 1;
  // 반쯤 감김: 윗 눈꺼풀이 내려와 눈꼬리만 보이게
  const lid = half
    ? (c) => {
        c.moveTo(52, -2);
        c.bezierCurveTo(40, -24, 12, -30, -18, -28);
        c.bezierCurveTo(-44, -26, -60, -16, -62, -2);
        c.bezierCurveTo(-56, 22, -30, 38, -2, 40);
        c.bezierCurveTo(30, 42, 48, 22, 52, -2);
        c.closePath();
      }
    : (c) => {
        c.moveTo(52, -6);
        c.bezierCurveTo(40, -40, 12, -52, -18, -50);
        c.bezierCurveTo(-44, -48, -60, -30, -60, -10);
        c.bezierCurveTo(-56, 20, -30, 38, -2, 40);
        c.bezierCurveTo(30, 42, 48, 24, 52, -6);
        c.closePath();
      };
  const closedArc = (c, k) => {
    if (k === "smile") {
      c.moveTo(50, 18);
      c.bezierCurveTo(34, -10, 4, -18, -20, -12);
      c.bezierCurveTo(-40, -7, -54, 4, -62, 14);
    } else if (k === "wink") {
      c.moveTo(52, 6);
      c.bezierCurveTo(32, -14, 2, -18, -22, -10);
      c.bezierCurveTo(-42, -4, -54, 6, -62, 16);
    } else if (k === "shy") {
      c.moveTo(54, 8);
      c.bezierCurveTo(30, -4, -4, -6, -26, 2);
      c.bezierCurveTo(-46, 8, -54, 16, -62, 24);
    } else {
      c.moveTo(52, 10);
      c.bezierCurveTo(30, -8, -2, -12, -24, -6);
      c.bezierCurveTo(-44, 0, -56, 10, -64, 20);
    }
  };

  if (kind === "closed" || kind === "smile" || kind === "wink" || kind === "shy") {
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = "#B48FA8";
    ctx.beginPath();
    closedArc(ctx, kind);
    ctx.lineTo(-64, 30);
    ctx.lineTo(54, 30);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = L;
    ctx.lineWidth = 8;
    ctx.beginPath();
    closedArc(ctx, kind);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-54, 4);
    ctx.quadraticCurveTo(-70, 8, -80, 18);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-44, 12);
    ctx.quadraticCurveTo(-58, 16, -64, 26);
    ctx.stroke();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = PAL.skinLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(44, 32);
    ctx.quadraticCurveTo(6, 46, -34, 32);
    ctx.stroke();
    ctx.restore();
    return;
  }

  shape(ctx, lid, { fill: "#FDFBFF" });
  ctx.save();
  ctx.beginPath();
  lid(ctx);
  ctx.clip();

  const g0 = ctx.createLinearGradient(0, half ? -30 : -54, 0, 10);
  g0.addColorStop(0, "rgba(84,60,116,0.55)");
  g0.addColorStop(0.5, "rgba(84,60,116,0.06)");
  g0.addColorStop(1, "rgba(84,60,116,0)");
  ctx.fillStyle = g0;
  ctx.fillRect(-72, -60, 144, 110);

  const rx = 38 * wide;
  const ry = (half ? 44 : 50) * wide;
  const cy = half ? 12 : 2; // 반감김: 홍채 아래쪽만 남게 내림
  ctx.save();
  ctx.translate(-2, cy);
  ctx.scale(1, ry / rx);
  const ig = ctx.createLinearGradient(0, -rx, 0, rx);
  ig.addColorStop(0, "#35246C");
  ig.addColorStop(0.3, "#5A44A8");
  ig.addColorStop(0.6, PAL.iris);
  ig.addColorStop(0.84, "#BCAAF8");
  ig.addColorStop(1, "#E2DAFF");
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fillStyle = ig;
  ctx.fill();
  ctx.strokeStyle = "rgba(44,30,86,0.92)";
  ctx.lineWidth = 3.6;
  ctx.stroke();
  const gl = ctx.createRadialGradient(0, rx * 0.52, 2, 0, rx * 0.4, rx);
  gl.addColorStop(0, "rgba(240,234,255,0.85)");
  gl.addColorStop(0.45, "rgba(190,173,250,0.25)");
  gl.addColorStop(1, "rgba(190,173,250,0)");
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.97, 0, Math.PI * 2);
  ctx.fillStyle = gl;
  ctx.fill();
  ctx.strokeStyle = "rgba(58,41,116,0.4)";
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * rx * 0.34, Math.sin(a) * rx * 0.34);
    ctx.lineTo(Math.cos(a) * rx * 0.95, Math.sin(a) * rx * 0.95);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(0, rx * 0.1, rx * 0.44, rx * 0.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#251C46";
  ctx.fill();
  ctx.restore();

  const hl = (x, y, r, a = 1) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.68, `rgba(255,255,255,${a * 0.9})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
  };
  hl(-19, half ? 8 : -21, 14);
  hl(16, 17, 7, 0.75);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  star4(ctx, 12, half ? 10 : -27, 8, 0.18, 0.22);
  ctx.fill();
  star4(ctx, -30, 12, 4.4, -0.3, 0.25);
  ctx.fill();

  // 윗 속눈썹
  ctx.beginPath();
  if (half) {
    ctx.moveTo(52, -2);
    ctx.bezierCurveTo(40, -24, 12, -30, -18, -28);
    ctx.bezierCurveTo(-44, -26, -60, -16, -62, -2);
  } else {
    ctx.moveTo(52, -6);
    ctx.bezierCurveTo(40, -40, 12, -52, -18, -50);
    ctx.bezierCurveTo(-44, -48, -60, -30, -60, -10);
  }
  ctx.strokeStyle = L;
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-48, half ? -14 : -36);
  ctx.quadraticCurveTo(-66, half ? -20 : -46, -82, half ? -30 : -60);
  ctx.lineWidth = 6.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-58, half ? -8 : -20);
  ctx.quadraticCurveTo(-76, -24, -88, -36);
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.strokeStyle = "#5B4A70";
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-46, 14);
  ctx.quadraticCurveTo(-58, 20, -64, 30);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = "rgba(104,80,124,0.7)";
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(36, 34);
  ctx.quadraticCurveTo(2, 46, -34, 32);
  ctx.stroke();
  ctx.strokeStyle = "rgba(150,112,150,0.38)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(36, half ? -16 : -54);
  ctx.quadraticCurveTo(4, half ? -26 : -66, -46, half ? -18 : -54);
  ctx.stroke();
  ctx.restore();
}

export function drawBrow(ctx, { worry = 0, angry = 0 } = {}) {
  ctx.save();
  ctx.strokeStyle = PAL.brow;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(52, 4 - worry * 4 + angry * 9);
  ctx.quadraticCurveTo(8, -18 - worry * 8 - angry * 6, -44, -2 + worry * 10 + angry * 6);
  ctx.stroke();
  ctx.restore();
}

/* ───────────── 입 ───────────── */
export function drawMouth(ctx, kind = "neutral") {
  const lip = "#A85A70";
  const inner = "#7C3B54";
  ctx.save();
  if (kind === "neutral") {
    ctx.strokeStyle = lip;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.quadraticCurveTo(0, 7, 13, 0);
    ctx.stroke();
  } else if (kind === "smile" || kind === "frown") {
    ctx.strokeStyle = lip;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    if (kind === "smile") {
      ctx.moveTo(-18, -4);
      ctx.quadraticCurveTo(0, 13, 18, -4);
    } else {
      ctx.moveTo(-15, 7);
      ctx.quadraticCurveTo(0, -4, 15, 7);
    }
    ctx.stroke();
  } else if (kind === "cat") {
    ctx.strokeStyle = lip;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-20, -2);
    ctx.quadraticCurveTo(-10, 9, 0, 0);
    ctx.quadraticCurveTo(10, 9, 20, -2);
    ctx.stroke();
  } else {
    const w = kind === "o" ? 16 : kind === "grin" ? 27 : 22;
    const h = kind === "o" ? 22 : kind === "grin" ? 24 : 22;
    ctx.beginPath();
    if (kind === "grin") {
      ctx.moveTo(-w, -3);
      ctx.quadraticCurveTo(0, 5, w, -3);
      ctx.quadraticCurveTo(w * 0.86, h, 0, h);
      ctx.quadraticCurveTo(-w * 0.86, h, -w, -3);
    } else {
      ctx.moveTo(-w, -1);
      ctx.quadraticCurveTo(0, -5, w, -1);
      ctx.quadraticCurveTo(w * 0.8, h, 0, h);
      ctx.quadraticCurveTo(-w * 0.8, h, -w, -1);
    }
    ctx.closePath();
    ctx.fillStyle = inner;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#EE93A9";
    ctx.beginPath();
    ctx.ellipse(0, h * 1.02, w * 0.78, h * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FFF9FC";
    ctx.fillRect(-w, -5, w * 2, 7);
    ctx.restore();
    ctx.strokeStyle = lip;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-w, -1);
    ctx.quadraticCurveTo(0, -5, w, -1);
    ctx.stroke();
    if (kind === "grin" || kind === "tongue") {
      ctx.fillStyle = "#FFFDFF";
      ctx.beginPath();
      ctx.moveTo(-w * 0.58, -3);
      ctx.lineTo(-w * 0.3, -3);
      ctx.lineTo(-w * 0.44, 8);
      ctx.closePath();
      ctx.fill();
    }
    if (kind === "tongue") {
      ctx.fillStyle = "#EE93A9";
      ctx.beginPath();
      ctx.ellipse(w * 0.2, h * 0.8, w * 0.42, h * 0.46, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#C05F79";
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ───────────── 볼터치 ───────────── */
export function drawBlush(ctx) {
  ctx.save();
  for (const s of [-1, 1]) {
    const cx = s * 140;
    softDot(ctx, cx, 0, 80, 42, PAL.blush, 0.55);
    ctx.strokeStyle = "rgba(224,118,150,0.5)";
    ctx.lineWidth = 3.2;
    for (let i = 0; i < 3; i++) {
      const ox = cx + (i - 1) * 20;
      ctx.beginPath();
      ctx.moveTo(ox - 8, 10);
      ctx.lineTo(ox + 7, -10);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ═══════════════════════════ 머리카락 ═══════════════════════════ */

/** 가닥 하나의 외곽선 — 뿌리에서 넓고 끝에서 뾰족 */
function bangPath(c, pts, w0, w1) {
  const n = pts.length;
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L;
    const ny = dx / L;
    let w;
    if (t < 0.4) w = w0 * (0.9 + 0.2 * Math.sin((t / 0.4) * Math.PI * 0.5));
    else w = Math.max(1.6, w0 * 1.1 - (w0 * 1.1 - w1) * Math.pow((t - 0.4) / 0.6, 0.75));
    left.push([p[0] + nx * w * 0.5, p[1] + ny * w * 0.5]);
    right.push([p[0] - nx * w * 0.5, p[1] - ny * w * 0.5]);
  }
  c.beginPath();
  smoothPath(c, left, false, 0.85);
  const tip = pts[n - 1];
  c.lineTo(tip[0], tip[1]);
  smoothPath(c, right.slice().reverse(), false, 0.85);
  c.closePath();
}

/**
 * 머리카락 덩어리 — 여러 가닥을 한 실루엣으로 합쳐 그리고(바깥선 하나),
 * 안쪽은 부드러운 결선으로 표현합니다(합집합 기법).
 */
function hairMass(ctx, strandsList, { tone = "front", lines = [] } = {}) {
  const { c: off, ctx: octx } = canvas(1500, 1500);
  octx.translate(750, 750);
  octx.lineCap = "round";
  octx.lineJoin = "round";
  for (const st of strandsList) {
    bangPath(octx, st.pts, st.w0, st.w1);
    octx.strokeStyle = "rgba(64,50,98,0.7)";
    octx.lineWidth = 5.5;
    octx.stroke();
  }
  for (const st of strandsList) {
    bangPath(octx, st.pts, st.w0, st.w1);
    octx.fillStyle = "#fff";
    octx.fill();
  }
  octx.globalCompositeOperation = "source-in";
  octx.fillStyle =
    tone === "back"
      ? lin(octx, 0, -330, 0, 1300, [
          [0, "#C6B7E4"],
          [0.2, PAL.hairBase],
          [0.5, PAL.hairMid],
          [0.82, PAL.hairShade],
          [1, PAL.hairDeep],
        ])
      : lin(octx, 0, -330, 0, 120, [
          [0, "#F7F3FF"],
          [0.3, PAL.hairLit],
          [0.6, PAL.hairBase],
          [0.85, PAL.hairMid],
          [1, PAL.hairShade],
        ]);
  octx.fillRect(-750, -750, 1500, 1500);
  octx.globalCompositeOperation = "source-atop";
  for (const ln of lines) {
    octx.strokeStyle = ln.color || "rgba(120,102,160,0.5)";
    octx.lineWidth = ln.w || 2.4;
    octx.beginPath();
    const p = ln.pts;
    octx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) {
      const mx = (p[i][0] + p[i + 1][0]) / 2;
      const my = (p[i][1] + p[i + 1][1]) / 2;
      octx.quadraticCurveTo(p[i][0], p[i][1], mx, my);
    }
    const last = p[p.length - 1];
    octx.lineTo(last[0], last[1]);
    octx.stroke();
  }
  octx.globalCompositeOperation = "source-over";
  ctx.drawImage(off, -750, -750);
}

/** 가닥 하나의 외곽선 */
function lockPath(c, pts, w0, w1) {
  const left = [];
  const right = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L;
    const ny = dx / L;
    const w = t < 0.25 ? w0 * (0.86 + 0.22 * (t / 0.25)) : w0 * 1.08 - (w0 * 1.08 - w1) * Math.pow((t - 0.25) / 0.75, 0.72);
    left.push([p[0] + nx * Math.max(1.4, w) * 0.5, p[1] + ny * Math.max(1.4, w) * 0.5]);
    right.push([p[0] - nx * Math.max(1.4, w) * 0.5, p[1] - ny * Math.max(1.4, w) * 0.5]);
  }
  c.beginPath();
  smoothPath(c, left, false, 0.8);
  c.lineTo(pts[n - 1][0], pts[n - 1][1]);
  smoothPath(c, right.slice().reverse(), false, 0.8);
  c.closePath();
}

/** 한 덩어리 머리 — 가닥 + 왕관을 한 실루엣으로 합쳐 그리고, 바깥선 하나 + 결선으로 표현 */
function hairGroup(ctx, locks, { innerLines, crownBottom = -140, highlight = null, seam = true } = {}) {
  const W = 1500;
  const { c: off, ctx: o } = canvas(W, W);
  o.translate(W / 2, W / 2);
  o.lineCap = "round";
  o.lineJoin = "round";
  const paths = [];
  for (const l of locks) {
    lockPath(o, l.pts, l.w0, l.w1 ?? 3);
    paths.push(null);
  }
  // 왕관
  const crown = () => {
    o.beginPath();
    o.moveTo(-206, crownBottom + 60);
    o.bezierCurveTo(-224, -110, -134, -286, 2, -288);
    o.bezierCurveTo(142, -290, 232, -118, 222, crownBottom + 60);
    o.bezierCurveTo(150, crownBottom + 120, 60, crownBottom + 150, 0, crownBottom + 160);
    o.bezierCurveTo(-60, crownBottom + 150, -150, crownBottom + 120, -206, crownBottom + 60);
    o.closePath();
  };
  // 1) 바깥선: 각 가닥
  o.strokeStyle = "rgba(74,58,110,0.62)";
  o.lineWidth = 6;
  for (const l of locks) {
    lockPath(o, l.pts, l.w0, l.w1 ?? 3);
    o.stroke();
  }
  crown();
  o.stroke();
  // 2) 합집합 채우기 (위에서부터: 왕관 → 아래 가닥 순서로 이어 그려 이음매 제거)
  crown();
  o.fillStyle = "#fff";
  o.fill();
  for (const l of locks) {
    lockPath(o, l.pts, l.w0, l.w1 ?? 3);
    o.fillStyle = "#fff";
    o.fill();
  }
  // 3) 색조
  o.globalCompositeOperation = "source-in";
  o.fillStyle = lin(o, 0, -292, 0, 220, [
    [0, PAL.hairLit],
    [0.18, PAL.hairBase],
    [0.4, PAL.hairMid],
    [0.62, PAL.hairShade],
    [0.82, PAL.hairDeep],
    [1, PAL.hairInner],
  ]);
  o.fillRect(-W / 2, -W / 2, W, W);
  // 4) 결선
  o.globalCompositeOperation = "source-atop";
  for (const ln of innerLines) {
    o.strokeStyle = ln.color || "rgba(104,86,146,0.5)";
    o.lineWidth = ln.w || 2.4;
    o.beginPath();
    const p = ln.pts;
    o.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) {
      o.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    }
    const last = p[p.length - 1];
    o.lineTo(last[0], last[1]);
    o.stroke();
  }
  if (seam) {
    o.globalCompositeOperation = "source-atop";
    o.strokeStyle = "rgba(118,98,162,0.14)";
    o.lineWidth = 12;
    for (const l of locks) {
      lockPath(o, l.pts, l.w0 * 1.02, l.w1 ?? 3);
      o.stroke();
    }
  }
  o.globalCompositeOperation = "source-over";
  ctx.drawImage(off, -W / 2, -W / 2);
  if (highlight) {
    ctx.save();
    ctx.filter = "blur(5px)";
    ctx.strokeStyle = highlight.color || "rgba(255,255,255,0.55)";
    ctx.lineWidth = highlight.w || 16;
    ctx.beginPath();
    ctx.moveTo(highlight.pts[0][0], highlight.pts[0][1]);
    ctx.quadraticCurveTo(highlight.pts[1][0], highlight.pts[1][1], highlight.pts[2][0], highlight.pts[2][1]);
    ctx.stroke();
    ctx.filter = "none";
    ctx.restore();
  }
}

export function drawFrontHairA(ctx) {
  /* 커튼 앞머리: 양옆으로 갈라져 흐르는 긴 앞머리 + 이마 위 잔머리 몇 가닥.
     끝 높이를 달리해 눈썹 위에서 뾰족하게 끊깁니다. */
  const locks = [
    // 커튼 (얼굴 옆으로 흘러 내려감)
    { pts: [[-104, -248], [-140, -176], [-166, -84], [-182, 28], [-188, 150], [-182, 238]], w0: 158, w1: 16 },
    { pts: [[110, -252], [146, -180], [172, -88], [188, 22], [192, 146], [186, 236]], w0: 158, w1: 16 },
    // 이마 잔머리 — 왼쪽으로 흐르는 가닥
    { pts: [[6, -262], [-34, -230], [-72, -186], [-98, -136], [-112, -86], [-118, -46]], w0: 110, w1: 3 },
    { pts: [[-66, -260], [-100, -222], [-128, -176], [-146, -124], [-154, -78], [-158, -52]], w0: 88, w1: 3 },
    { pts: [[64, -258], [40, -222], [18, -180], [2, -136], [-6, -100]], w0: 92, w1: 3 },
    { pts: [[-4, -268], [-24, -240], [-40, -206], [-50, -174], [-54, -152]], w0: 62, w1: 3 },
    // 이마를 덮는 속층 (사이사이 빈 곳을 채움)
    { pts: [[-30, -262], [-72, -226], [-108, -180], [-134, -130], [-148, -88]], w0: 120, w1: 4 },
    { pts: [[34, -264], [0, -230], [-30, -190], [-52, -150], [-64, -118]], w0: 116, w1: 4 },
    { pts: [[-118, -250], [-150, -206], [-176, -154], [-192, -100], [-200, -56]], w0: 96, w1: 4 },
    { pts: [[-26, -256], [-52, -222], [-74, -186], [-90, -152], [-100, -128]], w0: 90, w1: 4 },
    { pts: [[40, -258], [18, -226], [0, -192], [-14, -160], [-22, -136]], w0: 84, w1: 4 },
  ];
  const innerLines = [
    { pts: [[-106, -248], [-140, -176], [-163, -84], [-178, 26], [-184, 146], [-178, 236]], w: 2.6 },
    { pts: [[112, -250], [146, -180], [170, -88], [184, 20], [188, 146], [182, 236]], w: 2.6 },
    { pts: [[16, -260], [-24, -226], [-62, -182], [-86, -134], [-98, -88], [-104, -56]], w: 2.4 },
    { pts: [[-52, -262], [-86, -226], [-114, -182], [-132, -132], [-140, -88], [-144, -64]], w: 2.2 },
    { pts: [[72, -256], [48, -220], [26, -180], [10, -138], [2, -108]], w: 2.2 },
    { pts: [[-112, -246], [-146, -188], [-166, -104], [-176, 20], [-176, 146]], color: "rgba(104,86,146,0.4)", w: 2.4 },
  ];
  hairGroup(ctx, locks, {
    innerLines,
    crownBottom: -150,
    highlight: { pts: [[-96, -204], [-4, -226], [96, -206]], w: 13 },
  });
}

export function drawFrontHairB(ctx) {
  const locks = [
    { pts: [[-78, -256], [-116, -184], [-142, -88], [-156, 24], [-160, 148], [-154, 238]], w0: 146, w1: 12 },
    { pts: [[100, -252], [136, -180], [164, -86], [178, 26], [180, 152], [174, 242]], w0: 146, w1: 12 },
    { pts: [[-8, -264], [-46, -232], [-82, -188], [-106, -140], [-118, -94], [-124, -60]], w0: 106, w1: 3 },
    { pts: [[76, -260], [54, -224], [34, -182], [20, -140], [12, -108]], w0: 88, w1: 3 },
    { pts: [[-84, -254], [-116, -214], [-140, -166], [-154, -116], [-160, -84]], w0: 84, w1: 3 },
    { pts: [[10, -266], [-10, -238], [-26, -204], [-36, -172], [-40, -156]], w0: 60, w1: 3 },
  ];
  const innerLines = [
    { pts: [[-80, -254], [-116, -184], [-140, -88], [-152, 24], [-156, 148], [-150, 236]], w: 2.6 },
    { pts: [[102, -250], [136, -180], [162, -86], [176, 26], [178, 152], [172, 240]], w: 2.6 },
    { pts: [[2, -262], [-36, -228], [-72, -184], [-96, -138], [-108, -98], [-114, -70]], w: 2.4 },
    { pts: [[82, -258], [60, -222], [40, -182], [26, -142], [18, -116]], w: 2.2 },
    { pts: [[-80, -250], [-110, -212], [-134, -166], [-148, -118], [-154, -92]], w: 2.2 },
    { pts: [[-104, -244], [-140, -184], [-158, -88], [-166, 24], [-164, 146]], color: "rgba(104,86,146,0.4)", w: 2.2 },
  ];
  hairGroup(ctx, locks, {
    innerLines,
    crownBottom: -124,
    highlight: { pts: [[-88, -206], [8, -228], [104, -204]], w: 12 },
  });
  // 반대쪽 별 머리핀
  ctx.save();
  ctx.translate(-150, -150);
  ctx.rotate(0.32);
  ctx.strokeStyle = "#8E7FB8";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.lineTo(22, 0);
  ctx.stroke();
  crystalStar(ctx, 26, -2, 13, 0, { fill: "#CFC3EF", light: "#F6F1FF", line: "#8E7FB8", lw: 1.8 });
  crystalStar(ctx, -28, -8, 9, 0.3, { fill: "#C3B5E8", light: "#EFE9FF", line: "#8E7FB8", lw: 1.4 });
  ctx.restore();
}

export function drawHairOrnaments(ctx) {
  // 별 크리스탈 클러스터 (왼쪽 관자놀이)
  ctx.save();
  ctx.translate(-168, -104);
  ctx.rotate(-0.2);
  crystalStar(ctx, 0, 0, 34, 0, { fill: "#CFC3EF", light: "#F6F1FF", line: "#9787BE", lw: 2.3 });
  crystalStar(ctx, 36, 28, 18, 0.25, { fill: "#C3B5E8", light: "#EFE9FF", line: "#9787BE", lw: 1.9 });
  crystalStar(ctx, -24, 40, 12, 0.5, { fill: "#DED6F6", light: "#FFFFFF", line: "#9787BE", lw: 1.5 });
  ctx.fillStyle = "#CFC3EF";
  for (const [x, y, r] of [[46, -30, 6], [14, 56, 5], [-44, 20, 4.5], [6, -46, 5]]) {
    star4(ctx, x, y, r, 0.2, 0.3);
    ctx.fill();
  }
  ctx.restore();

  // 검은 새틴 리본
  ctx.save();
  ctx.translate(178, -110);
  ctx.rotate(0.17);
  shape(
    ctx,
    (c) => {
      c.moveTo(-12, 16);
      c.bezierCurveTo(-30, 88, -66, 128, -84, 166);
      c.bezierCurveTo(-52, 156, -14, 116, 2, 58);
      c.closePath();
    },
    { fill: "#241F33", stroke: "#141020", lw: 1.9 }
  );
  shape(
    ctx,
    (c) => {
      c.moveTo(8, 18);
      c.bezierCurveTo(30, 96, 68, 132, 90, 160);
      c.bezierCurveTo(52, 152, 18, 116, 12, 56);
      c.closePath();
    },
    { fill: "#2E2842", stroke: "#141020", lw: 1.9 }
  );
  for (const s of [-1, 1]) {
    ctx.save();
    if (s < 0) ctx.scale(-1, 1);
    shape(
      ctx,
      (c) => {
        c.moveTo(2, -4);
        c.bezierCurveTo(-30, -58, -90, -44, -80, 2);
        c.bezierCurveTo(-74, 34, -30, 30, -2, 8);
        c.closePath();
      },
      {
        fill: lin(ctx, -80, -50, 0, 30, [
          [0, "#4A4266"],
          [0.55, "#332C48"],
          [1, "#221D30"],
        ]),
        stroke: "#141020",
        lw: 1.9,
      }
    );
    ctx.strokeStyle = "rgba(166,154,204,0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, 2);
    ctx.quadraticCurveTo(-44, 4, -64, 14);
    ctx.stroke();
    ctx.restore();
  }
  shape(
    ctx,
    (c) => {
      c.moveTo(-18, -14);
      c.quadraticCurveTo(0, -24, 18, -14);
      c.lineTo(20, 20);
      c.quadraticCurveTo(0, 30, -20, 20);
      c.closePath();
    },
    { fill: "#332C48", stroke: "#141020", lw: 1.9 }
  );
  crystalStar(ctx, 0, 2, 11, 0, { fill: "#CFC3EF", light: "#F6F1FF", line: "#9787BE", lw: 1.4 });
  ctx.restore();
}

/* ───────────── 뒷머리 ───────────── */
export function drawBackHair(ctx) {
  // 뒷머리: 어깨를 덮고 허리 아래까지 내려오는 은빛 직모. 끝은 뾰족한 V자 가닥.
  const silhouette = (c) => {
    c.moveTo(0, -238);
    c.bezierCurveTo(-132, -238, -232, -158, -240, -36);
    c.bezierCurveTo(-248, 120, -262, 320, -282, 520);
    c.bezierCurveTo(-296, 690, -306, 860, -312, 1010);
    c.bezierCurveTo(-316, 1100, -318, 1180, -314, 1244);
    c.lineTo(-268, 1192);
    c.lineTo(-228, 1268);
    c.lineTo(-186, 1198);
    c.lineTo(-138, 1272);
    c.lineTo(-92, 1204);
    c.lineTo(-40, 1276);
    c.lineTo(2, 1210);
    c.lineTo(46, 1276);
    c.lineTo(94, 1204);
    c.lineTo(140, 1272);
    c.lineTo(188, 1198);
    c.lineTo(230, 1268);
    c.lineTo(270, 1192);
    c.lineTo(314, 1244);
    c.bezierCurveTo(318, 1180, 316, 1100, 312, 1010);
    c.bezierCurveTo(306, 860, 296, 690, 282, 520);
    c.bezierCurveTo(262, 320, 248, 120, 240, -36);
    c.bezierCurveTo(232, -158, 132, -238, 0, -238);
    c.closePath();
  };
  shape(ctx, silhouette, {
    fill: lin(ctx, 0, -240, 0, 1276, [
      [0, PAL.hairMid],
      [0.14, PAL.hairBase],
      [0.42, PAL.hairBase],
      [0.7, PAL.hairMid],
      [0.9, PAL.hairShade],
      [1, PAL.hairDeep],
    ]),
    stroke: PAL.hairLine,
    lw: 2.6,
  });

  ctx.save();
  ctx.beginPath();
  silhouette(ctx);
  ctx.clip();

  // 안쪽 로크 결
  const rows = [
    { pts: [[-176, -160], [-222, 120], [-258, 440], [-282, 780], [-298, 1120]], w: 96 },
    { pts: [[-118, -214], [-146, 100], [-166, 460], [-190, 820], [-208, 1180]], w: 88 },
    { pts: [[-56, -232], [-64, 140], [-74, 520], [-92, 880], [-108, 1230]], w: 96 },
    { pts: [[12, -236], [24, 150], [42, 530], [52, 900], [46, 1240]], w: 104 },
    { pts: [[86, -220], [122, 120], [150, 470], [172, 800], [186, 1150]], w: 92 },
    { pts: [[158, -170], [200, 110], [232, 420], [258, 700], [276, 1010]], w: 88 },
  ];
  for (const r of rows) {
    lock(ctx, r.pts, r.w * 0.92, r.w, 8, {
      fill: lin(ctx, 0, -200, 0, 1240, [
        [0, "rgba(244,240,254,0.45)"],
        [0.45, "rgba(220,210,244,0.4)"],
        [1, "rgba(168,150,208,0.5)"],
      ]),
      stroke: "rgba(126,110,162,0.5)",
      lw: 1.8,
    });
    strands(ctx, r.pts, r.w, { color: "rgba(130,114,168,0.5)", lw: 2.2, from: 0.1, to: 0.9 });
  }

  // 끝단 V자 결
  ctx.strokeStyle = "rgba(126,110,164,0.5)";
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 15; i++) {
    const x = -300 + i * 43;
    const y = 1080 + Math.abs(x) * 0.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 3, y + 60, x + 8, y + 120);
    ctx.stroke();
  }

  // 결 하이라이트
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 5;
  for (const [x0, y0, x1, y1] of [
    [-250, 120, -282, 760],
    [-160, -90, -196, 700],
    [140, -70, 180, 700],
    [232, 100, 272, 780],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2 - 20, (y0 + y1) / 2, x1, y1);
    ctx.stroke();
  }
  // 끝단 하트 라인
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-90, 1090);
  ctx.bezierCurveTo(-140, 1010, -40, 980, -4, 1044);
  ctx.bezierCurveTo(34, 986, 118, 1010, 110, 1080);
  ctx.stroke();
  ctx.restore();
}

export function drawAhoge(ctx) {
  const spine = [
    [8, 14],
    [-16, -30],
    [-14, -74],
    [6, -108],
    [36, -120],
    [68, -118],
    [88, -100],
    [88, -82],
    [74, -72],
    [60, -80],
    [58, -92],
    [66, -96],
    [58, -100],
    [44, -92],
    [32, -72],
    [28, -44],
    [32, 0],
    [40, 16],
  ];
  lock(ctx, spine, 40, 32, 4, {
    fill: lin(ctx, 0, -130, 0, 16, [
      [0, PAL.hairLit],
      [0.45, PAL.hairBase],
      [1, PAL.hairMid],
    ]),
    stroke: PAL.hairLine,
    lw: 2.3,
  });
  strands(ctx, spine.slice(1, 6), 18, { color: PAL.hairShade, lw: 1.8, alpha: 0.35 });
}

/* ═══════════════════════════ 몸 ═══════════════════════════ */

export const BODY = {
  neckTop: -150,
  shoulderY: 140,
  bustY: 330,
  waistY: 490,
  hipY: 580,
  skirtTop: 540,
  skirtBottom: 838,
  kneeY: 1140,
  ankleY: 1570,
  bootBottom: 1750,
};

export function drawBody(ctx) {
  const S = PAL.skin;

  /* ── 목 (머리 뒤로 파고들게 위로 길게) */
  shape(
    ctx,
    (c) => {
      c.moveTo(-50, -160);
      c.bezierCurveTo(-56, -60, -56, 30, -62, 120);
      c.lineTo(62, 120);
      c.bezierCurveTo(56, 30, 56, -60, 50, -160);
      c.closePath();
    },
    { fill: S, stroke: PAL.skinLine, lw: 2.1 }
  );
  ctx.save();
  softDot(ctx, 0, -46, 52, 56, "#EFC3D2", 0.5);
  softDot(ctx, 0, 92, 66, 24, "#F2CAD8", 0.5);
  ctx.restore();

  /* ── 몸통 (어깨 → 가슴 → 허리 → 골반) */
  const torso = (c) => {
    c.moveTo(-58, 104);
    c.bezierCurveTo(-104, 112, -150, 132, -172, 174);
    c.bezierCurveTo(-188, 206, -184, 246, -176, 292);
    c.bezierCurveTo(-168, 352, -142, 404, -122, 440);
    c.bezierCurveTo(-112, 468, -108, 494, -112, 522);
    c.bezierCurveTo(-116, 552, -122, 576, -126, 604);
    c.bezierCurveTo(-96, 650, 96, 650, 126, 604);
    c.bezierCurveTo(122, 576, 116, 552, 112, 522);
    c.bezierCurveTo(108, 494, 112, 468, 122, 440);
    c.bezierCurveTo(142, 404, 168, 352, 176, 292);
    c.bezierCurveTo(184, 246, 188, 206, 172, 174);
    c.bezierCurveTo(150, 132, 104, 112, 58, 104);
    c.closePath();
  };
  shape(ctx, torso, {
    fill: lin(ctx, -170, 120, 160, 620, [
      [0, "#FFF2F6"],
      [0.45, S],
      [1, "#FBE1EA"],
    ]),
  });
  ctx.save();
  ctx.beginPath();
  torso(ctx);
  ctx.clip();
  ctx.strokeStyle = "rgba(230,176,196,0.7)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-110, 166);
  ctx.quadraticCurveTo(-50, 182, -10, 180);
  ctx.moveTo(110, 166);
  ctx.quadraticCurveTo(50, 182, 10, 180);
  ctx.stroke();
  softDot(ctx, 0, 344, 128, 62, "#F3CCDB", 0.45);
  softDot(ctx, 0, 600, 90, 40, "#F4D0DC", 0.4);
  ctx.restore();

  /* ── 허리·배 */
  shape(
    ctx,
    (c) => {
      c.moveTo(-112, 400);
      c.bezierCurveTo(-108, 446, -102, 478, -106, 520);
      c.lineTo(106, 520);
      c.bezierCurveTo(102, 478, 108, 446, 112, 400);
      c.closePath();
    },
    { fill: S }
  );
  ctx.strokeStyle = "rgba(222,160,182,0.75)";
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-5, 458);
  ctx.quadraticCurveTo(2, 465, 8, 458);
  ctx.stroke();

  /* ── 다리 */
  for (const s of [-1, 1]) {
    sym(ctx, s, (c) => {
      shape(
        c,
        (p) => {
          p.moveTo(6, 556);
          p.bezierCurveTo(90, 562, 136, 630, 138, 740);
          p.bezierCurveTo(140, 850, 132, 980, 120, 1112);
          p.bezierCurveTo(86, 1122, 58, 1118, 38, 1104);
          p.bezierCurveTo(32, 992, 28, 872, 26, 772);
          p.bezierCurveTo(24, 676, 18, 604, 6, 556);
          p.closePath();
        },
        { fill: S }
      );
      shape(
        c,
        (p) => {
          p.moveTo(34, 1090);
          p.bezierCurveTo(112, 1096, 118, 1180, 114, 1270);
          p.bezierCurveTo(110, 1360, 104, 1470, 100, 1580);
          p.bezierCurveTo(68, 1590, 46, 1580, 32, 1562);
          p.bezierCurveTo(34, 1450, 36, 1320, 37, 1210);
          p.bezierCurveTo(38, 1150, 38, 1112, 40, 1090);
          p.closePath();
        },
        { fill: S }
      );
      // 허벅지 안쪽 그늘
      softDot(c, 34, 900, 22, 130, "#F4CBD8", 0.5);
      softDot(c, 78, 1160, 34, 24, "#F2C9D6", 0.6);
    });
  }

  /* ── 스타킹 */
  for (const s of [-1, 1]) {
    sym(ctx, s, (c) => {
      const top = s < 0 ? 946 : 908;
      const leg = (p) => {
        p.moveTo(0, top);
        p.bezierCurveTo(92, top - 4, 142, top + 34, 142, top + 92);
        p.lineTo(138, 1588);
        p.lineTo(10, 1588);
        p.lineTo(22, top + 60);
        p.closePath();
      };
      shape(c, leg, {
        fill: lin(c, 10, top, 130, 1300, [
          [0, "#37304A"],
          [0.4, "#3E3656"],
          [1, "#2B2539"],
        ]),
        stroke: "#1E1930",
        lw: 2.1,
      });
      c.save();
      c.beginPath();
      leg(c);
      c.clip();
      c.strokeStyle = "rgba(184,168,226,0.2)";
      c.lineWidth = 12;
      c.beginPath();
      c.moveTo(110, top + 50);
      c.quadraticCurveTo(116, 1150, 100, 1560);
      c.stroke();
      c.strokeStyle = "rgba(0,0,0,0.28)";
      c.lineWidth = 14;
      c.beginPath();
      c.moveTo(44, top + 80);
      c.quadraticCurveTo(50, 1150, 44, 1560);
      c.stroke();
      c.restore();
      // 스타킹 밴드
      shape(
        c,
        (p) => {
          p.moveTo(2, top + 2);
          p.bezierCurveTo(60, top - 8, 110, top + 8, 134, top + 34);
          p.lineTo(132, top + 56);
          p.bezierCurveTo(104, top + 30, 58, top + 16, 2, top + 24);
          p.closePath();
        },
        { fill: "#221D30", stroke: "#141020", lw: 1.6 }
      );
      // 가터 스트랩 (양쪽)
      for (const off of [0, 44]) {
        shape(
          c,
          (p) => {
            p.moveTo(6, top + 18 + off);
            p.quadraticCurveTo(66, top + 6 + off, 128, top + 40 + off);
            p.lineTo(126, top + 56 + off);
            p.quadraticCurveTo(66, top + 24 + off, 6, top + 34 + off);
            p.closePath();
          },
          { fill: PAL.black, stroke: PAL.blackLine, lw: 1.6 }
        );
      }
      c.fillStyle = "#CFC3EF";
      star4(c, 104, top + 46, 4.4, 0.2, 0.3);
      c.fill();
      star4(c, 104, top + 90, 4, 0.4, 0.3);
      c.fill();
      // 다리 별 장식
      c.save();
      c.globalAlpha = 0.4;
      star4(c, 92, top + 200, 9, 0.2, 0.3);
      c.fill();
      star4(c, 62, top + 320, 6, 0.5, 0.3);
      c.fill();
      c.restore();
    });
  }

  /* ── 흰 크롭탑 */
  const topShirt = (c) => {
    c.moveTo(-118, 140);
    c.bezierCurveTo(-126, 210, -132, 306, -124, 380);
    c.bezierCurveTo(-88, 402, 88, 402, 124, 380);
    c.bezierCurveTo(132, 306, 126, 210, 118, 140);
    c.bezierCurveTo(70, 160, -70, 160, -118, 140);
    c.closePath();
  };
  shape(ctx, topShirt, {
    fill: lin(ctx, -120, 140, 120, 390, [
      [0, PAL.white],
      [0.5, PAL.white],
      [1, PAL.white2],
    ]),
    stroke: PAL.whiteLine,
    lw: 2.3,
  });
  ctx.save();
  ctx.beginPath();
  topShirt(ctx);
  ctx.clip();
  softDot(ctx, -54, 306, 64, 58, "#E4DCF5", 0.8);
  softDot(ctx, 54, 306, 64, 58, "#E4DCF5", 0.8);
  ctx.strokeStyle = "rgba(182,168,218,0.85)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-8, 314);
  ctx.quadraticCurveTo(0, 340, 10, 314);
  ctx.stroke();
  softDot(ctx, 0, 400, 150, 26, "#D8CFEE", 0.75);
  ctx.restore();

  // 목선 밴드 + 한쪽 어깨끈
  shape(
    ctx,
    (c) => {
      c.moveTo(-120, 136);
      c.bezierCurveTo(-70, 160, 70, 160, 120, 136);
      c.lineTo(118, 168);
      c.bezierCurveTo(66, 192, -66, 192, -118, 168);
      c.closePath();
    },
    { fill: PAL.black, stroke: PAL.blackLine, lw: 2 }
  );
  shape(
    ctx,
    (c) => {
      c.moveTo(-104, 146);
      c.quadraticCurveTo(-92, 84, -60, 62);
      c.lineTo(-36, 70);
      c.quadraticCurveTo(-66, 94, -76, 154);
      c.closePath();
    },
    { fill: PAL.black, stroke: PAL.blackLine, lw: 1.8 }
  );

  /* ── 초커 + 별 크리스탈 */
  shape(
    ctx,
    (c) => {
      c.moveTo(-46, 24);
      c.quadraticCurveTo(0, 48, 46, 24);
      c.lineTo(46, 54);
      c.quadraticCurveTo(0, 78, -46, 54);
      c.closePath();
    },
    { fill: PAL.black, stroke: PAL.blackLine, lw: 1.8 }
  );
  ctx.strokeStyle = "rgba(162,150,206,0.9)";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-26, 66);
  ctx.quadraticCurveTo(0, 90, 26, 66);
  ctx.stroke();
  crystalStar(ctx, 0, 118, 24, 0, { fill: "#BFB2E8", light: "#F7F3FF", line: "#8E7FB8", lw: 2 });

  /* ── 팔 · 소매 · 재킷 */
  for (const s of [-1, 1]) {
    sym(ctx, s, (c) => {
      // 맨팔(아래팔)
      shape(
        c,
        (p) => {
          p.moveTo(150, 470);
          p.bezierCurveTo(176, 520, 190, 580, 194, 636);
          p.bezierCurveTo(172, 646, 152, 634, 146, 610);
          p.bezierCurveTo(142, 560, 138, 512, 136, 478);
          p.closePath();
        },
        { fill: S }
      );
      // 손
      shape(
        c,
        (p) => {
          p.moveTo(150, 604);
          p.bezierCurveTo(182, 612, 192, 648, 184, 682);
          p.bezierCurveTo(176, 710, 152, 716, 140, 694);
          p.bezierCurveTo(132, 668, 136, 628, 150, 604);
          p.closePath();
        },
        { fill: S, stroke: PAL.skinLine, lw: 1.7 }
      );
      // 손가락 결
      c.strokeStyle = "rgba(214,158,178,0.6)";
      c.lineWidth = 1.5;
      for (const dy of [640, 660, 678]) {
        c.beginPath();
        c.moveTo(160, dy);
        c.quadraticCurveTo(172, dy + 3, 180, dy);
        c.stroke();
      }

      // 흰 퍼프 소매
      const sleeve = (p) => {
        p.moveTo(148, 168);
        p.bezierCurveTo(200, 172, 244, 214, 244, 306);
        p.bezierCurveTo(244, 392, 232, 452, 214, 494);
        p.bezierCurveTo(184, 500, 160, 488, 152, 462);
        p.bezierCurveTo(168, 396, 176, 320, 168, 248);
        p.bezierCurveTo(160, 202, 152, 182, 148, 168);
        p.closePath();
      };
      shape(c, sleeve, {
        fill: lin(c, 145, 130, 244, 490, [
          [0, PAL.white],
          [0.5, PAL.white2],
          [1, PAL.white3],
        ]),
        stroke: PAL.whiteLine,
        lw: 2.3,
      });
      c.save();
      c.beginPath();
      sleeve(c);
      c.clip();
      c.strokeStyle = "rgba(176,162,214,0.62)";
      c.lineWidth = 2.4;
      for (const [x, y0, y1] of [
        [176, 160, 470],
        [202, 180, 476],
        [224, 240, 452],
      ]) {
        c.beginPath();
        c.moveTo(x, y0);
        c.quadraticCurveTo(x + 6, (y0 + y1) / 2, x - 4, y1);
        c.stroke();
      }
      c.strokeStyle = "rgba(148,132,188,0.32)";
      c.lineWidth = 18;
      c.beginPath();
      c.moveTo(156, 210);
      c.quadraticCurveTo(146, 340, 160, 466);
      c.stroke();
      c.restore();

      // 검은 소매 밴드 2줄
      for (const [y, h] of [
        [246, 22],
        [304, 22],
      ]) {
        shape(
          c,
          (p) => {
            p.moveTo(160, y);
            p.quadraticCurveTo(202, y + 2, 240, y + 14);
            p.lineTo(240, y + 14 + h);
            p.quadraticCurveTo(202, y + 2 + h, 160, y + h);
            p.closePath();
          },
          { fill: PAL.black, stroke: PAL.blackLine, lw: 1.5 }
        );
        c.fillStyle = "#D6CCF2";
        c.beginPath();
        c.arc(216, y + 14 + h / 2, 4.4, 0, Math.PI * 2);
        c.fill();
      }
      // 손목 커프
      shape(
        c,
        (p) => {
          p.moveTo(146, 456);
          p.bezierCurveTo(172, 478, 196, 486, 214, 496);
          p.lineTo(204, 540);
          p.bezierCurveTo(182, 528, 156, 518, 142, 504);
          p.closePath();
        },
        { fill: PAL.black, stroke: PAL.blackLine, lw: 1.7 }
      );
      c.fillStyle = "#CFC3EF";
      star4(c, 188, 508, 8, 0.2, 0.3);
      c.fill();

      // 검은 어깨 재킷
      shape(
        c,
        (p) => {
          p.moveTo(110, 128);
          p.bezierCurveTo(174, 136, 214, 168, 226, 220);
          p.bezierCurveTo(214, 276, 188, 306, 158, 318);
          p.bezierCurveTo(164, 262, 154, 212, 128, 178);
          p.bezierCurveTo(114, 160, 108, 144, 110, 128);
          p.closePath();
        },
        {
          fill: lin(c, 116, 126, 226, 318, [
            [0, "#3E3756"],
            [0.5, "#2C2740"],
            [1, "#211D30"],
          ]),
          stroke: PAL.blackLine,
          lw: 2.1,
        }
      );
      c.strokeStyle = "rgba(246,242,253,0.9)";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(118, 146);
      c.bezierCurveTo(168, 154, 202, 184, 212, 224);
      c.stroke();
      shape(
        c,
        (p) => {
          p.moveTo(160, 190);
          p.quadraticCurveTo(198, 204, 214, 238);
          p.lineTo(198, 254);
          p.quadraticCurveTo(184, 226, 152, 214);
          p.closePath();
        },
        { fill: PAL.black, stroke: "#0F0C18", lw: 1.5 }
      );
      c.fillStyle = "#CFC3EF";
      star4(c, 188, 230, 7, 0.2, 0.3);
      c.fill();
    });
  }

  /* ── 스커트 */
  const skirt = (c) => {
    c.moveTo(-112, 528);
    c.bezierCurveTo(-148, 578, -186, 690, -206, 800);
    c.bezierCurveTo(-142, 828, 142, 828, 206, 800);
    c.bezierCurveTo(186, 690, 148, 578, 112, 528);
    c.closePath();
  };
  shape(ctx, skirt, {
    fill: lin(ctx, 0, 528, 0, 860, [
      [0, "#332D49"],
      [1, "#241F35"],
    ]),
    stroke: "#171226",
    lw: 2.5,
  });
  ctx.save();
  ctx.beginPath();
  skirt(ctx);
  ctx.clip();
  ctx.strokeStyle = "rgba(112,98,158,0.45)";
  ctx.lineWidth = 1.7;
  for (let i = -8; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(-52 + i * 32, 520);
    ctx.lineTo(-98 + i * 46, 850);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-32 + i * 32, 520);
    ctx.lineTo(-74 + i * 46, 850);
    ctx.stroke();
  }
  for (let j = 0; j < 8; j++) {
    const y = 544 + j * 42;
    ctx.beginPath();
    ctx.moveTo(-240, y);
    ctx.quadraticCurveTo(0, y + 12, 240, y);
    ctx.stroke();
  }
  for (let i = -3; i <= 3; i++) {
    ctx.strokeStyle = "rgba(12,9,20,0.38)";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(i * 42, 556);
    ctx.lineTo(i * 58, 812);
    ctx.stroke();
    ctx.strokeStyle = "rgba(152,138,198,0.16)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(i * 42 + 14, 556);
    ctx.lineTo(i * 58 + 18, 812);
    ctx.stroke();
  }
  ctx.restore();
  // 흰 프릴 밑단
  shape(
    ctx,
    (c) => {
      const n = 18;
      c.moveTo(-204, 798);
      for (let i = 0; i <= n; i++) {
        const x = -204 + (408 / n) * i;
        const y = 798 + (i % 2 === 0 ? 24 : 10);
        c.quadraticCurveTo(x + 7, 838, x + 408 / n, y);
      }
      c.lineTo(204, 768);
      c.lineTo(-204, 768);
      c.closePath();
    },
    { fill: PAL.white2, stroke: PAL.whiteLine, lw: 1.8 }
  );
  // 벨트
  shape(
    ctx,
    (c) => {
      c.moveTo(-122, 516);
      c.quadraticCurveTo(0, 542, 122, 516);
      c.lineTo(122, 552);
      c.quadraticCurveTo(0, 578, -122, 552);
      c.closePath();
    },
    { fill: PAL.black, stroke: PAL.blackLine, lw: 1.9 }
  );
  // 벨트 버클 (은빛 사각 + 별)
  shape(ctx, (c) => c.rect(-16, 522, 32, 34), { fill: "#B9ADDC", stroke: "#6B5E96", lw: 1.8 });
  shape(ctx, (c) => c.rect(-11, 528, 22, 22), { fill: "#2B2639", stroke: "#15111F", lw: 1.2 });
  ctx.fillStyle = "#DCD3F6";
  star4(ctx, 0, 539, 8, 0.2, 0.3);
  ctx.fill();
  // 벨트 스터드
  ctx.fillStyle = "#C9BEE8";
  for (const x of [-96, -70, -44, 44, 70, 96]) {
    ctx.beginPath();
    ctx.arc(x, 537, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // 체인
  ctx.save();
  ctx.strokeStyle = "rgba(198,188,226,0.9)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const x = 84 + t * 138;
    const y = 562 + Math.sin(t * Math.PI) * 30 + t * 78;
    ctx.beginPath();
    ctx.ellipse(x, y, 4.6, 6.6, 0.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  crystalStar(ctx, 228, 690, 13, 0.3, { fill: "#CFC3EF", light: "#F6F1FF", line: "#9787BE", lw: 1.5 });
  // 허리 리본
  ctx.save();
  ctx.translate(122, 528);
  ctx.rotate(0.34);
  for (const s of [-1, 1]) {
    ctx.save();
    if (s < 0) ctx.scale(-1, 1);
    shape(
      ctx,
      (c) => {
        c.moveTo(2, 0);
        c.bezierCurveTo(-22, -20, -46, 4, -20, 22);
        c.quadraticCurveTo(-6, 18, 2, 8);
        c.closePath();
      },
      { fill: "#2C2740", stroke: PAL.blackLine, lw: 1.5 }
    );
    ctx.restore();
  }
  ctx.fillStyle = "#CFC3EF";
  star4(ctx, 2, 5, 7, 0, 0.3);
  ctx.fill();
  ctx.restore();

  /* ── 부츠 */
  for (const s of [-1, 1]) {
    sym(ctx, s, (c) => {
      const boot = (p) => {
        p.moveTo(12, 1452);
        p.bezierCurveTo(96, 1458, 134, 1492, 138, 1544);
        p.lineTo(150, 1590);
        p.bezierCurveTo(158, 1618, 158, 1662, 150, 1696);
        p.lineTo(2, 1702);
        p.bezierCurveTo(4, 1664, 8, 1616, 20, 1584);
        p.closePath();
      };
      shape(c, boot, {
        fill: lin(c, 20, 1460, 146, 1700, [
          [0, "#3E3756"],
          [0.45, "#2C2740"],
          [1, "#221D30"],
        ]),
        stroke: PAL.blackLine,
        lw: 2.3,
      });
      // 굽
      shape(
        c,
        (p) => {
          p.moveTo(0, 1668);
          p.lineTo(154, 1664);
          p.lineTo(158, 1714);
          p.lineTo(-4, 1718);
          p.closePath();
        },
        { fill: "#191423", stroke: "#0A0711", lw: 1.8 }
      );
      c.strokeStyle = "rgba(172,158,216,0.35)";
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(38, 1502);
      c.quadraticCurveTo(68, 1492, 102, 1500);
      c.stroke();
      // 레이스 (X자)
      c.strokeStyle = "#F1ECFA";
      c.lineWidth = 2.8;
      for (let i = 0; i < 5; i++) {
        const y0 = 1476 + i * 30;
        const y1 = y0 + 26;
        c.beginPath();
        c.moveTo(44, y0);
        c.quadraticCurveTo(78, (y0 + y1) / 2 - 4, 112, y1);
        c.stroke();
        c.beginPath();
        c.moveTo(112, y0);
        c.quadraticCurveTo(78, (y0 + y1) / 2 - 4, 44, y1);
        c.stroke();
      }
      // 스트랩
      shape(
        c,
        (p) => {
          p.moveTo(16, 1452);
          p.quadraticCurveTo(72, 1464, 128, 1496);
          p.lineTo(126, 1518);
          p.quadraticCurveTo(72, 1486, 14, 1474);
          p.closePath();
        },
        { fill: "#2C2740", stroke: PAL.blackLine, lw: 1.4 }
      );
      c.fillStyle = "#C9BEE8";
      c.beginPath();
      c.arc(100, 1498, 4, 0, Math.PI * 2);
      c.fill();
      crystalStar(c, 118, 1564, 11, 0.2, { fill: "#BFB2E8", light: "#F7F3FF", line: "#8E7FB8", lw: 1.4 });
    });
  }

  softDot(ctx, 0, 132, 84, 22, "#EEBECD", 0.3);
}

/* ───────────── 눈물 ───────────── */
export function drawTear(ctx) {
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * 96, 78);
    const drops = [
      [-2, 40, 6.4],
      [1, 66, 4.6],
      [-1, 88, 3.4],
      [2, 106, 2.6],
    ];
    for (const [x, y, r] of drops) {
      ctx.beginPath();
      ctx.moveTo(x, y - r * 1.9);
      ctx.quadraticCurveTo(x + r * 1.05, y - r * 0.4, x + r * 0.8, y + r * 0.45);
      ctx.arc(x, y + r * 0.35, r * 0.8, 0.1, Math.PI - 0.1);
      ctx.quadraticCurveTo(x - r * 1.05, y - r * 0.4, x, y - r * 1.9);
      ctx.closePath();
      const g = ctx.createLinearGradient(x, y - r * 2, x, y + r);
      g.addColorStop(0, "rgba(240,240,255,0.95)");
      g.addColorStop(0.55, "rgba(172,192,246,0.92)");
      g.addColorStop(1, "rgba(150,175,240,0.62)");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "rgba(122,142,208,0.7)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath();
      ctx.ellipse(x - r * 0.25, y + r * 0.1, r * 0.18, r * 0.38, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/* 얼굴 둘레의 지저분한 얇은 선 제거용 아무것도 안 함 */
