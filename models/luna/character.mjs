// 루나(Luna) 캐릭터 아트 v4 — 컨셉트 아트(2D 일러스트)에 맞춘 섬세한 선화 스타일.
// 은빛 라벤더 긴 생머리 + 가느다란 눈매 + 성숙한 비율. 모든 좌표는 머리 원점(정수리 근처) 기준.
import { PAL, smoothPath, shape, lin, rad, star4, star5, crystalStar, lock, strands, softDot, canvas } from "./kit.mjs";

export const FACE = {
  skullRx: 172,
  chinY: 250,
  eyeY: 62,
  eyeDX: 76,
  mouthY: 186,
  blushY: 120,
};

const sym = (ctx, s, fn) => {
  ctx.save();
  if (s < 0) ctx.scale(-1, 1);
  fn(ctx);
  ctx.restore();
};

/* ═══════════════════════════ 얼굴 ═══════════════════════════ */

export function drawHeadBase(ctx) {
  // 갸름한 달걀형 — 이마는 둥글고 턱은 뾰족하게 (컨셉 아트 비율)
  const skull = (c) => {
    c.moveTo(0, -250);
    c.bezierCurveTo(98, -250, 158, -206, 166, -128);
    c.bezierCurveTo(172, -64, 160, 6, 142, 58);
    c.bezierCurveTo(120, 124, 76, 190, 0, 216);
    c.bezierCurveTo(-76, 190, -120, 124, -142, 58);
    c.bezierCurveTo(-160, 6, -172, -64, -166, -128);
    c.bezierCurveTo(-158, -206, -98, -250, 0, -250);
    c.closePath();
  };
  shape(ctx, skull, {
    fill: lin(ctx, 0, -252, 0, 232, [
      [0, "#FFF3F6"],
      [0.55, PAL.skin],
      [1, "#FBE7ED"],
    ]),
    stroke: PAL.skinLine,
    lw: 1.9,
  });
  ctx.save();
  ctx.beginPath();
  skull(ctx);
  ctx.clip();
  // 이마 그늘 (앞머리 아래) — 두상 클립 안에서
  const brow = ctx.createLinearGradient(0, -240, 0, -60);
  brow.addColorStop(0, "rgba(186,148,199,0.4)");
  brow.addColorStop(0.6, "rgba(200,166,208,0.14)");
  brow.addColorStop(1, "rgba(206,176,210,0)");
  ctx.fillStyle = brow;
  ctx.fillRect(-200, -240, 400, 190);
  // 광대 살색
  softDot(ctx, -118, 104, 58, 44, "#FFEAF1", 0.7);
  softDot(ctx, 118, 104, 58, 44, "#FFEAF1", 0.7);
  // 턱 그늘
  softDot(ctx, 0, 214, 64, 26, "#F3CEDB", 0.6);
  // 양옆 (관자) 그늘
  softDot(ctx, -150, 30, 22, 88, "#F6D6E2", 0.45);
  softDot(ctx, 150, 30, 22, 88, "#F6D6E2", 0.45);
  ctx.restore();

  // 귀 (머리카락에 거의 가려짐, 살짝만)
  for (const s of [-1, 1]) {
    sym(ctx, s, (c) => {
      shape(
        c,
        (p) => {
          p.moveTo(152, -6);
          p.bezierCurveTo(172, -30, 188, -16, 188, 10);
          p.bezierCurveTo(188, 48, 174, 76, 152, 84);
          p.bezierCurveTo(144, 84, 146, 58, 146, 38);
          p.closePath();
        },
        { fill: PAL.skin, stroke: PAL.skinLine, lw: 1.8 }
      );
      c.strokeStyle = "#ECBCCB";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(160, 6);
      c.quadraticCurveTo(176, 22, 162, 52);
      c.stroke();
    });
  }

  // 코 — 아주 작은 점/아치 (컨셉: 거의 안 보이게)
  ctx.save();
  ctx.strokeStyle = "rgba(214,150,168,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(2, 132);
  ctx.quadraticCurveTo(7, 140, 13, 134);
  ctx.stroke();
  // 인중 그늘
  softDot(ctx, 0, 196, 22, 12, "#F2C9D5", 0.35);
  ctx.restore();
}

/* ───────────── 눈 — 컨셉: 두꺼운 아치 속눈썹 + 반달 홍채 + 별 하이라이트 ───────────── */
export function drawEye(ctx, kind = "open") {
  const L = "#2E2038";
  const closedKind = kind === "closed" || kind === "smile" || kind === "wink" || kind === "shy";
  const half = kind === "half";
  const wide = kind === "wide";

  // 눈 모양: 안쪽은 낮게, 바깥쪽은 올라가며 끝나는 아몬드
  const lid = (c) => {
    const t = wide ? -50 : half ? -30 : -42; // 윗선 높이
    const b = wide ? 36 : 30;                // 아랫선 높이
    c.moveTo(64, -2);
    c.bezierCurveTo(62, t * 0.5, 34, t, 2, t * 0.98);
    c.bezierCurveTo(-32, t * 0.94, -58, t * 0.5, -66, -4);
    c.bezierCurveTo(-68, b * 0.44, -38, b, 2, b);
    c.bezierCurveTo(38, b, 62, b * 0.42, 64, -2);
    c.closePath();
  };

  const closedArc = (c, k) => {
    if (k === "smile") {
      c.moveTo(56, 16);
      c.bezierCurveTo(40, -16, 8, -24, -16, -16);
      c.bezierCurveTo(-38, -9, -50, 4, -56, 14);
    } else if (k === "wink") {
      c.moveTo(56, 10);
      c.bezierCurveTo(36, -18, 6, -22, -18, -12);
      c.bezierCurveTo(-38, -4, -48, 6, -54, 16);
    } else if (k === "shy") {
      c.moveTo(56, 12);
      c.bezierCurveTo(34, -6, 2, -8, -18, 0);
      c.bezierCurveTo(-38, 8, -48, 16, -54, 24);
    } else {
      c.moveTo(56, 14);
      c.bezierCurveTo(34, -10, 2, -14, -18, -6);
      c.bezierCurveTo(-38, 2, -48, 12, -54, 20);
    }
  };

  if (closedKind) {
    ctx.save();
    ctx.beginPath();
    closedArc(ctx, kind);
    ctx.quadraticCurveTo(2, 36, -50, 22);
    ctx.closePath();
    ctx.fillStyle = "rgba(198,158,182,0.1)";
    ctx.fill();
    ctx.strokeStyle = L;
    ctx.lineCap = "round";
    ctx.lineWidth = 9;
    ctx.beginPath();
    closedArc(ctx, kind);
    ctx.stroke();
    // 바깥쪽 속눈썹 날
    ctx.fillStyle = L;
    ctx.beginPath();
    ctx.moveTo(48, 2);
    ctx.quadraticCurveTo(68, -2, 82, -10);
    ctx.quadraticCurveTo(66, 10, 54, 14);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-44, 10);
    ctx.quadraticCurveTo(-62, 14, -72, 22);
    ctx.quadraticCurveTo(-58, 22, -48, 20);
    ctx.closePath();
    ctx.fill();
    // 아래 속눈썹
    ctx.strokeStyle = "rgba(120,84,112,0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(42, 32);
    ctx.quadraticCurveTo(2, 44, -38, 32);
    ctx.stroke();
    ctx.restore();
    return;
  }

  /* 흰자 */
  ctx.save();
  shape(ctx, (c) => lid(c), { fill: "#FEFCFF" });

  /* 눈꺼풀 그늘 + 홍채 (눈 모양 클립) */
  ctx.save();
  ctx.beginPath();
  lid(ctx);
  ctx.clip();

  const sh = ctx.createLinearGradient(0, -50, 0, 14);
  sh.addColorStop(0, "rgba(66,44,94,0.5)");
  sh.addColorStop(0.55, "rgba(66,44,94,0.06)");
  sh.addColorStop(1, "rgba(66,44,94,0)");
  ctx.fillStyle = sh;
  ctx.fillRect(-80, -60, 160, 100);

  // 홍채 — 위가 어둡고 아래가 밝은 라벤더
  const rx = wide ? 32 : 30;
  const ry = wide ? 36 : half ? 26 : 33;
  const cy = half ? 10 : 0;
  ctx.save();
  ctx.translate(-2, cy);
  ctx.scale(1, ry / rx);
  const ig = ctx.createLinearGradient(0, -rx, 0, rx);
  ig.addColorStop(0, "#33235A");
  ig.addColorStop(0.3, "#513A94");
  ig.addColorStop(0.58, "#7B62C6");
  ig.addColorStop(0.82, "#A98DF0");
  ig.addColorStop(1, "#DCD0FF");
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fillStyle = ig;
  ctx.fill();
  ctx.strokeStyle = "rgba(40,26,74,0.9)";
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // 아래 반달 발광
  const gl = ctx.createRadialGradient(0, rx * 0.58, 2, 0, rx * 0.46, rx * 0.85);
  gl.addColorStop(0, "rgba(242,236,255,0.92)");
  gl.addColorStop(0.55, "rgba(190,168,250,0.3)");
  gl.addColorStop(1, "rgba(190,168,250,0)");
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.95, 0, Math.PI * 2);
  ctx.fillStyle = gl;
  ctx.fill();
  // 방사 결
  ctx.strokeStyle = "rgba(60,42,112,0.2)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * 0.2 + (i / 10) * Math.PI * 0.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * rx * 0.46, Math.sin(a) * rx * 0.46);
    ctx.lineTo(Math.cos(a) * rx * 0.92, Math.sin(a) * rx * 0.92);
    ctx.stroke();
  }
  // 동공
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.29, rx * 0.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#201736";
  ctx.fill();
  ctx.restore();

  // 하이라이트
  const hl = (x, y, r, a = 1) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.72, `rgba(255,255,255,${a * 0.8})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
  };
  hl(-15, -17, 12);
  hl(13, 14, 4.6, 0.85);
  ctx.fillStyle = "rgba(255,255,255,0.96)";
  star4(ctx, 14, -24, 7, 0.18, 0.2);
  ctx.fill();
  ctx.restore(); // 눈 모양 클립 해제

  /* 위 속눈썹 — 두꺼운 아치 + 바깥 날 */
  const t = wide ? -50 : half ? -30 : -42;
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = L;
  ctx.fillStyle = L;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(64, -2);
  ctx.bezierCurveTo(62, t * 0.5, 34, t, 2, t * 0.98);
  ctx.bezierCurveTo(-32, t * 0.94, -58, t * 0.5, -66, -4);
  ctx.stroke();
  // 바깥 눈꼬리 날 3겹
  ctx.beginPath();
  ctx.moveTo(50, t * 0.62);
  ctx.quadraticCurveTo(78, t * 0.86, 96, t * 1.06);
  ctx.quadraticCurveTo(74, t * 0.5, 58, t * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(30, t * 0.9);
  ctx.quadraticCurveTo(56, t * 1.1, 72, t * 1.3);
  ctx.quadraticCurveTo(52, t * 0.86, 38, t * 0.7);
  ctx.closePath();
  ctx.fill();
  // 눈머리 짧은 날 (짧게, 코 쪽으로 튀지 않게)
  ctx.beginPath();
  ctx.moveTo(-56, t * 0.44);
  ctx.quadraticCurveTo(-66, t * 0.56, -72, t * 0.64);
  ctx.quadraticCurveTo(-64, t * 0.4, -57, t * 0.28);
  ctx.closePath();
  ctx.fill();
  // 아래 눈꺼풀 라인
  ctx.strokeStyle = "rgba(116,80,108,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(52, 22);
  ctx.quadraticCurveTo(16, 34, -32, 28);
  ctx.stroke();
  ctx.restore();

  /* 쌍꺼풀 선 */
  ctx.save();
  ctx.strokeStyle = "rgba(140,102,132,0.42)";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(46, t - 10);
  ctx.quadraticCurveTo(4, t - 18, -44, t - 8);
  ctx.stroke();
  ctx.restore();
}

export function drawBrow(ctx, { worry = 0, angry = 0 } = {}) {
  ctx.save();
  ctx.strokeStyle = "rgba(146,126,182,0.9)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(48, 10 - worry * 6 + angry * 9);
  ctx.quadraticCurveTo(8, -6 - worry * 7 - angry * 5, -40, 2 + worry * 9 + angry * 5);
  ctx.stroke();
  ctx.restore();
}

/* ───────────── 입 — 작고 섬세하게 (컨셉 비율) ───────────── */
export function drawMouth(ctx, kind = "neutral") {
  const lip = "#B4718A";
  const lipDark = "#8E4F68";
  const inner = "#8A4159";
  ctx.save();
  if (kind === "neutral") {
    // 컨셉 기본: 아주 작은 곡선 + 아래 입술 살짝
    ctx.strokeStyle = lip;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-12, -1);
    ctx.quadraticCurveTo(0, 6, 12, -1);
    ctx.stroke();
    ctx.fillStyle = "rgba(236,152,176,0.42)";
    ctx.beginPath();
    ctx.ellipse(0, 8, 9.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "smile") {
    ctx.strokeStyle = lip;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-15, -3);
    ctx.quadraticCurveTo(0, 10, 15, -3);
    ctx.stroke();
  } else if (kind === "frown") {
    ctx.strokeStyle = lip;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-12, 5);
    ctx.quadraticCurveTo(0, -3, 12, 5);
    ctx.stroke();
  } else if (kind === "cat") {
    ctx.strokeStyle = lip;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.quadraticCurveTo(-8, 8, 0, 0);
    ctx.quadraticCurveTo(8, 8, 16, -2);
    ctx.stroke();
  } else {
    // 벌린 입: 위(y0)~아래(h) 사이 홍조, 위 이빨
    const w = kind === "o" ? 14 : kind === "grin" ? 26 : 21;
    const h = kind === "o" ? 23 : kind === "grin" ? 26 : 21;
    ctx.beginPath();
    if (kind === "grin") {
      ctx.moveTo(-w, -2);
      ctx.quadraticCurveTo(0, 6, w, -2);
      ctx.quadraticCurveTo(w * 0.82, h, 0, h);
      ctx.quadraticCurveTo(-w * 0.82, h, -w, -2);
    } else {
      ctx.moveTo(-w, 0);
      ctx.quadraticCurveTo(0, -4, w, 0);
      ctx.quadraticCurveTo(w * 0.78, h, 0, h);
      ctx.quadraticCurveTo(-w * 0.78, h, -w, 0);
    }
    ctx.closePath();
    ctx.fillStyle = inner;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#E98AA6";
    ctx.beginPath();
    ctx.ellipse(0, h * 1.06, w * 0.76, h * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FFFBFD";
    ctx.fillRect(-w, -5, w * 2, 6);
    ctx.restore();
    ctx.strokeStyle = lipDark;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-w, 0);
    ctx.quadraticCurveTo(0, -4, w, 0);
    ctx.stroke();
    if (kind === "tongue") {
      ctx.fillStyle = "#EE93A9";
      ctx.beginPath();
      ctx.ellipse(w * 0.16, h * 0.82, w * 0.4, h * 0.42, 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#C05F79";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ───────────── 볼터치 ───────────── */
export function drawBlush(ctx) {
  ctx.save();
  // 얼굴 실루엣 안쪽으로 클립 (번짐이 볼 밖으로 나가지 않게)
  ctx.beginPath();
  const skull = (c) => {
    c.moveTo(0, -250);
    c.bezierCurveTo(98, -250, 158, -206, 166, -128);
    c.bezierCurveTo(172, -64, 160, 6, 142, 58);
    c.bezierCurveTo(120, 124, 76, 190, 0, 216);
    c.bezierCurveTo(-76, 190, -120, 124, -142, 58);
    c.bezierCurveTo(-160, 6, -172, -64, -166, -128);
    c.bezierCurveTo(-158, -206, -98, -250, 0, -250);
    c.closePath();
  };
  skull(ctx);
  ctx.clip();
  for (const s of [-1, 1]) {
    const cx = s * 92;
    softDot(ctx, cx, -6, 50, 26, "#F2A0B8", 0.75);
    ctx.strokeStyle = "rgba(224,122,154,0.38)";
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      const ox = cx + (i - 1) * 11;
      ctx.beginPath();
      ctx.moveTo(ox - 5, 5);
      ctx.lineTo(ox + 4, -5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ═══════════════════════════ 머리카락 ═══════════════════════════ */

/**
 * 머리카락 덩어리 — 하나의 실루엣을 부드러운 세로 그라데이션으로 채우고,
 * 그 위에 결선(가닥)과 윤기(하이라이트 띠)를 얹습니다. (애니메이션 일러스트 스타일)
 */
function hairMass(ctx, silhouette, { lines = [], shine = [], shadow = [] } = {}) {
  const W = 1500;
  const { c: off, ctx: o } = canvas(W, W);
  o.translate(W / 2, W / 2);
  o.lineCap = "round";
  o.lineJoin = "round";

  // 1) 실루엣 채움(위 흰빛 → 아래 라벤더)
  o.beginPath();
  silhouette(o);
  o.fillStyle = lin(o, 0, -300, 0, 520, [
    [0, "#FCFAFF"],
    [0.16, "#F2ECFB"],
    [0.38, "#E3D9F4"],
    [0.58, "#D0C0EA"],
    [0.78, "#B9A4DC"],
    [1, "#A48BCB"],
  ]);
  o.fill();

  o.save();
  o.beginPath();
  silhouette(o);
  o.clip();

  // 2) 뿌리 그늘 (안쪽)
  for (const sh of shadow) {
    const g = o.createLinearGradient(sh.x0 ?? 0, sh.y0, sh.x1 ?? 0, sh.y1);
    g.addColorStop(0, sh.color ?? "rgba(150,126,190,0.5)");
    g.addColorStop(1, "rgba(150,126,190,0)");
    o.fillStyle = g;
    o.strokeStyle = g;
    o.lineWidth = sh.w ?? 60;
    o.beginPath();
    o.moveTo(sh.x0 ?? 0, sh.y0);
    o.quadraticCurveTo(sh.cx ?? 0, (sh.y0 + sh.y1) / 2, sh.x1 ?? 0, sh.y1);
    o.stroke();
  }

  // 3) 결선 — 가닥의 흐름을 따라
  for (const ln of lines) {
    o.strokeStyle = ln.color || "rgba(116,96,160,0.32)";
    o.lineWidth = ln.w || 2;
    o.beginPath();
    o.moveTo(ln.pts[0][0], ln.pts[0][1]);
    for (let i = 1; i < ln.pts.length - 1; i++) {
      o.quadraticCurveTo(ln.pts[i][0], ln.pts[i][1], (ln.pts[i][0] + ln.pts[i + 1][0]) / 2, (ln.pts[i][1] + ln.pts[i + 1][1]) / 2);
    }
    const last = ln.pts[ln.pts.length - 1];
    o.lineTo(last[0], last[1]);
    o.stroke();
  }

  // 4) 윤기 띠 — 머리카락을 가로지르는 부드러운 흰 빛 (끊김 없이 사라지게)
  for (const sn of shine) {
    const a = sn.pts[0];
    const b = sn.pts[2];
    const g = o.createLinearGradient(a[0], a[1], b[0], b[1]);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, `rgba(255,255,255,${sn.a ?? 0.6})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    o.strokeStyle = g;
    o.lineWidth = sn.w ?? 16;
    o.beginPath();
    o.moveTo(sn.pts[0][0], sn.pts[0][1]);
    o.quadraticCurveTo(sn.pts[1][0], sn.pts[1][1], sn.pts[2][0], sn.pts[2][1]);
    o.stroke();
  }
  o.restore();

  // 5) 테두리 (얇게)
  o.beginPath();
  silhouette(o);
  o.strokeStyle = "rgba(104,86,144,0.55)";
  o.lineWidth = 2.6;
  o.stroke();

  ctx.drawImage(off, -W / 2, -W / 2);
}

/** 앞머리 A — 컨셉 아트: 정수리 돔 + 옆머리 + 이마를 덮는 앞머리 (레이어 분리) */
export function drawFrontHairA(ctx) {
  const G = (c, top, bottom) => {
    const g = c.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, "#F3EBFB");
    g.addColorStop(0.26, "#E7DBF6");
    g.addColorStop(0.54, "#D4C3EE");
    g.addColorStop(0.8, "#BEA6E1");
    g.addColorStop(1, "#A48BCE");
    return g;
  };

  /* ── 1) 정수리 돔 (뒷머리 위에 얹히는 머리 전체) ── */
  const dome = (c) => {
    c.beginPath();
    c.moveTo(-196, 40);
    c.bezierCurveTo(-212, -80, -206, -196, -168, -266);
    c.bezierCurveTo(-128, -334, -52, -368, 6, -368);
    c.bezierCurveTo(70, -368, 146, -332, 180, -264);
    c.bezierCurveTo(212, -196, 218, -80, 202, 40);
    c.bezierCurveTo(196, 100, 186, 160, 176, 220);
    c.bezierCurveTo(150, 300, 120, 360, 96, 420);
    c.lineTo(84, 360);
    c.lineTo(70, 424);
    c.bezierCurveTo(96, 330, 120, 240, 132, 150);
    c.bezierCurveTo(140, 80, 142, 0, 136, -50);
    c.bezierCurveTo(112, -104, -112, -104, -136, -50);
    c.bezierCurveTo(-142, 0, -140, 80, -132, 150);
    c.bezierCurveTo(-120, 240, -96, 330, -70, 424);
    c.lineTo(-84, 360);
    c.lineTo(-96, 420);
    c.bezierCurveTo(-120, 360, -150, 300, -176, 220);
    c.bezierCurveTo(-186, 160, -196, 100, -196, 40);
    c.closePath();
  };
  ctx.save();
  ctx.beginPath();
  dome(ctx);
  ctx.fillStyle = G(ctx, -368, 424);
  ctx.fill();
  ctx.strokeStyle = "rgba(100,82,138,0.46)";
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.clip();
  // 결선
  ctx.strokeStyle = "rgba(120,100,158,0.24)";
  ctx.lineWidth = 1.9;
  for (const pth of [
    [[-150, -246], [-176, -140], [-190, -20], [-194, 110], [-190, 250], [-180, 380]],
    [[-114, -300], [-148, -200], [-170, -90], [-180, 40], [-182, 180], [-176, 320]],
    [[-70, -336], [-108, -240], [-138, -130], [-152, 0], [-158, 140], [-156, 290]],
    [[-24, -360], [-64, -264], [-98, -150], [-114, -16], [-122, 120], [-124, 270]],
    [[24, -364], [-14, -270], [-48, -156], [-64, -22], [-72, 116], [-76, 266]],
    [[74, -344], [38, -252], [6, -140], [-10, -8], [-18, 128], [-22, 276]],
    [[122, -310], [90, -224], [62, -118], [48, 8], [42, 140], [38, 286]],
    [[164, -256], [138, -180], [116, -84], [106, 36], [102, 164], [100, 300]],
    [[194, -190], [176, -120], [162, -30], [156, 80], [154, 200], [154, 320]],
  ]) {
    ctx.beginPath();
    ctx.moveTo(pth[0][0], pth[0][1]);
    for (let i = 1; i < pth.length - 1; i++) {
      ctx.quadraticCurveTo(pth[i][0], pth[i][1], (pth[i][0] + pth[i + 1][0]) / 2, (pth[i][1] + pth[i + 1][1]) / 2);
    }
    ctx.lineTo(pth[pth.length - 1][0], pth[pth.length - 1][1]);
    ctx.stroke();
  }
  // 정수리 윤기
  const sh = ctx.createLinearGradient(0, -352, 0, -220);
  sh.addColorStop(0, "rgba(255,255,255,0)");
  sh.addColorStop(0.5, "rgba(255,255,255,0.5)");
  sh.addColorStop(1, "rgba(255,255,255,0)");
  ctx.strokeStyle = sh;
  ctx.lineWidth = 42;
  ctx.beginPath();
  ctx.moveTo(-184, -238);
  ctx.bezierCurveTo(-124, -330, 124, -330, 184, -238);
  ctx.stroke();
  // 옆머리 윤기
  for (const sgn of [-1, 1]) {
    const g = ctx.createLinearGradient(sgn * 176, 0, sgn * 196, 280);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.45, "rgba(255,255,255,0.3)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.strokeStyle = g;
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(sgn * 178, -10);
    ctx.quadraticCurveTo(sgn * 198, 130, sgn * 190, 300);
    ctx.stroke();
  }
  ctx.restore();

  /* ── 2) 앞머리 — 돔 위에 얹는 별도 레이어 (이마를 덮음) ── */
  const fringe = (c) => {
    c.beginPath();
    c.moveTo(-176, -60);
    c.bezierCurveTo(-186, -160, -170, -252, -122, -300);
    c.bezierCurveTo(-74, -348, -8, -366, 24, -364);
    c.bezierCurveTo(86, -360, 150, -330, 172, -272);
    c.bezierCurveTo(196, -212, 196, -140, 186, -56);
    // 끝단: 짧고 둥근 갈래 (오른쪽 → 왼쪽), 이마를 과하게 덮지 않게
    c.bezierCurveTo(180, -86, 178, -104, 176, -124);
    c.bezierCurveTo(170, -96, 164, -70, 158, -50);
    c.bezierCurveTo(152, -84, 146, -114, 138, -148);
    c.bezierCurveTo(132, -108, 124, -74, 116, -46);
    c.bezierCurveTo(108, -90, 98, -130, 86, -166);
    c.bezierCurveTo(78, -120, 66, -78, 54, -46);
    c.bezierCurveTo(46, -92, 32, -138, 16, -174);
    c.bezierCurveTo(6, -126, -10, -80, -24, -46);
    c.bezierCurveTo(-34, -92, -50, -136, -68, -172);
    c.bezierCurveTo(-78, -126, -92, -82, -106, -50);
    c.bezierCurveTo(-116, -94, -132, -134, -148, -166);
    c.bezierCurveTo(-158, -128, -168, -92, -178, -64);
    c.bezierCurveTo(-178, -100, -178, -118, -176, -132);
    c.closePath();
  };
  ctx.save();
  ctx.beginPath();
  fringe(ctx);
  ctx.fillStyle = G(ctx, -366, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(100,82,138,0.5)";
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.clip();
  // 앞머리 결선 (가닥 흐름)
  ctx.strokeStyle = "rgba(120,100,158,0.26)";
  ctx.lineWidth = 2;
  for (const pth of [
    [[-160, -180], [-166, -120], [-170, -70]],
    [[-124, -256], [-136, -190], [-142, -120]],
    [[-84, -310], [-100, -238], [-110, -160]],
    [[-38, -344], [-58, -266], [-68, -180]],
    [[10, -360], [-12, -278], [-24, -190]],
    [[60, -350], [38, -270], [26, -186]],
    [[108, -318], [88, -246], [78, -170]],
    [[152, -268], [138, -206], [130, -140]],
  ]) {
    ctx.beginPath();
    ctx.moveTo(pth[0][0], pth[0][1]);
    for (let i = 1; i < pth.length - 1; i++) {
      ctx.quadraticCurveTo(pth[i][0], pth[i][1], (pth[i][0] + pth[i + 1][0]) / 2, (pth[i][1] + pth[i + 1][1]) / 2);
    }
    ctx.lineTo(pth[pth.length - 1][0], pth[pth.length - 1][1]);
    ctx.stroke();
  }
  // 뿌리 그늘
  const rs = ctx.createLinearGradient(0, -366, 0, -170);
  rs.addColorStop(0, "rgba(158,134,198,0.34)");
  rs.addColorStop(1, "rgba(158,134,198,0)");
  ctx.fillStyle = rs;
  ctx.fillRect(-200, -370, 400, 210);
  ctx.restore();
}

/** 앞머리 B/** 앞머리 B — 한쪽으로 쓸어넘긴 스타일 */
export function drawFrontHairB(ctx) {
  const silhouette = (c) => {
    c.beginPath();
    c.moveTo(-172, 292);
    c.bezierCurveTo(-188, 140, -188, 10, -180, -84);
    c.bezierCurveTo(-174, -146, -160, -196, -128, -224);
    c.bezierCurveTo(-104, -280, -30, -304, 20, -300);
    c.bezierCurveTo(96, -294, 152, -256, 166, -200);
    c.bezierCurveTo(184, -170, 190, -120, 192, -60);
    c.bezierCurveTo(196, 40, 194, 160, 182, 300);
    c.lineTo(166, 352);
    c.lineTo(154, 402);
    c.lineTo(136, 350);
    c.lineTo(126, 390);
    c.bezierCurveTo(116, 296, 108, 232, 100, 190);
    c.lineTo(90, 212);
    c.lineTo(84, 168);
    // 쓸어넘긴 앞머리: 왼쪽에서 오른쪽으로 한 번에
    c.bezierCurveTo(74, 112, 58, 44, 34, -6);
    c.lineTo(-20, -34);
    c.bezierCurveTo(-72, -60, -122, -96, -150, -158);
    c.lineTo(-142, -110);
    c.bezierCurveTo(-130, -60, -100, -10, -60, 20);
    c.lineTo(-86, 30);
    c.lineTo(-60, 74);
    c.lineTo(-96, 86);
    c.bezierCurveTo(-114, 150, -128, 226, -138, 296);
    c.lineTo(-150, 262);
    c.lineTo(-158, 330);
    c.closePath();
  };
  const lines = [
    { pts: [[-136, -186], [-84, -140], [-16, -104], [52, -78], [112, -44]], w: 2.2 },
    { pts: [[-120, -160], [-62, -112], [6, -70], [74, -34]], w: 1.8, color: "rgba(126,104,168,0.3)" },
    { pts: [[-100, -206], [-44, -170], [24, -140], [92, -110]], w: 1.8, color: "rgba(126,104,168,0.28)" },
    { pts: [[-104, -150], [-132, -44], [-150, 74], [-166, 210], [-176, 300]], w: 2.2 },
    { pts: [[104, -180], [136, -72], [158, 52], [172, 176], [180, 300]], w: 2.2 },
    { pts: [[-140, -130], [-160, -30], [-172, 92], [-178, 220]], w: 1.7, color: "rgba(126,104,168,0.26)" },
    { pts: [[140, -160], [164, -56], [178, 66], [184, 192]], w: 1.7, color: "rgba(126,104,168,0.26)" },
  ];
  const shine = [
    { pts: [[-120, -196], [-40, -214], [40, -208]], w: 20, a: 0.5 },
    { pts: [[-160, 40], [-170, 150], [-176, 258]], w: 8, a: 0.26 },
    { pts: [[170, 46], [178, 156], [182, 264]], w: 8, a: 0.26 },
  ];
  hairMass(ctx, silhouette, { lines, shine, shadow: [{ y0: -300, y1: -170, w: 26, color: "rgba(160,136,198,0.4)" }] });
  // 별 머리핀
  ctx.save();
  ctx.translate(-128, -188);
  ctx.rotate(0.34);
  crystalStar(ctx, 0, 0, 21, 0, { fill: "#D2C7F0", light: "#FAF7FF", line: "#9184BC", lw: 1.8 });
  crystalStar(ctx, 22, 21, 10, 0.3, { fill: "#C8BCEC", light: "#F2EDFF", line: "#9184BC", lw: 1.4 });
  ctx.restore();
}

export function drawHairOrnaments(ctx) {
  // 왼쪽 관자놀이 — 별 크리스탈 클러스터
  ctx.save();
  ctx.translate(-152, -150);
  ctx.rotate(-0.18);
  crystalStar(ctx, 0, 0, 30, 0, { fill: "#CEC2EE", light: "#F8F4FF", line: "#9385BE", lw: 2 });
  crystalStar(ctx, 32, 25, 16, 0.24, { fill: "#C1B3E6", light: "#EFE9FF", line: "#9385BE", lw: 1.6 });
  crystalStar(ctx, -21, 35, 10, 0.5, { fill: "#DFD7F7", light: "#FFFFFF", line: "#9385BE", lw: 1.3 });
  ctx.fillStyle = "#CFC3EF";
  for (const [x, y, r] of [[42, -27, 5], [13, 50, 4], [-40, 17, 3.6]]) {
    star4(ctx, x, y, r, 0.2, 0.3);
    ctx.fill();
  }
  ctx.restore();

  // 오른쪽 — 검은 새틴 리본
  ctx.save();
  ctx.translate(158, -160);
  ctx.rotate(0.16);
  shape(ctx, (c) => {
    c.moveTo(-10, 14);
    c.bezierCurveTo(-28, 84, -58, 136, -72, 184);
    c.bezierCurveTo(-44, 172, -10, 128, 2, 62);
    c.closePath();
  }, { fill: "#221D31", stroke: "#120F1E", lw: 1.7 });
  shape(ctx, (c) => {
    c.moveTo(8, 16);
    c.bezierCurveTo(28, 92, 60, 140, 80, 176);
    c.bezierCurveTo(46, 164, 16, 124, 10, 58);
    c.closePath();
  }, { fill: "#2C2640", stroke: "#120F1E", lw: 1.7 });
  for (const sgn of [-1, 1]) {
    ctx.save();
    if (sgn < 0) ctx.scale(-1, 1);
    shape(ctx, (c) => {
      c.moveTo(2, -4);
      c.bezierCurveTo(-26, -54, -82, -42, -72, 2);
      c.bezierCurveTo(-66, 32, -26, 28, -2, 8);
      c.closePath();
    }, {
      fill: lin(ctx, -72, -46, 0, 28, [[0, "#4A4266"], [0.55, "#332C48"], [1, "#221D30"]]),
      stroke: "#120F1E",
      lw: 1.7,
    });
    ctx.strokeStyle = "rgba(168,156,208,0.4)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-14, 2);
    ctx.quadraticCurveTo(-40, 4, -58, 12);
    ctx.stroke();
    ctx.restore();
  }
  shape(ctx, (c) => {
    c.moveTo(-15, -12);
    c.quadraticCurveTo(0, -21, 15, -12);
    c.lineTo(17, 18);
    c.quadraticCurveTo(0, 27, -17, 18);
    c.closePath();
  }, { fill: "#332C48", stroke: "#120F1E", lw: 1.7 });
  crystalStar(ctx, 0, 2, 9, 0, { fill: "#CFC3EF", light: "#F6F1FF", line: "#9385BE", lw: 1.3 });
  ctx.restore();
}

/* ───────────── 뒷머리 — 허벅지까지 내려오는 긴 은발 ───────────── */
export function drawBackHair(ctx) {
  const TOP = -250;
  const BOT = 1560;
  const silhouette = (c) => {
    c.moveTo(0, TOP);
    c.bezierCurveTo(-118, TOP, -206, -170, -216, -40);
    c.bezierCurveTo(-228, 160, -248, 420, -268, 680);
    c.bezierCurveTo(-286, 900, -296, 1180, -298, 1440);
    c.bezierCurveTo(-298, 1490, -294, 1530, -292, 1560);
    // 끝단: 뾰족한 갈래
    c.lineTo(-252, 1508);
    c.lineTo(-216, 1572);
    c.lineTo(-176, 1512);
    c.lineTo(-134, 1568);
    c.lineTo(-92, 1510);
    c.lineTo(-48, 1564);
    c.lineTo(-4, 1512);
    c.lineTo(42, 1564);
    c.lineTo(88, 1510);
    c.lineTo(132, 1568);
    c.lineTo(176, 1512);
    c.lineTo(218, 1568);
    c.lineTo(254, 1504);
    c.lineTo(292, 1556);
    c.bezierCurveTo(294, 1528, 298, 1490, 298, 1440);
    c.bezierCurveTo(296, 1180, 286, 900, 268, 680);
    c.bezierCurveTo(248, 420, 228, 160, 216, -40);
    c.bezierCurveTo(206, -170, 118, TOP, 0, TOP);
    c.closePath();
  };
  shape(ctx, silhouette, {
    fill: lin(ctx, 0, TOP, 0, BOT, [
      [0, "#D8CCF0"],
      [0.1, "#E6DEF7"],
      [0.34, "#D3C6EC"],
      [0.62, "#BDAAE0"],
      [0.86, "#A48CCE"],
      [1, "#8F76BC"],
    ]),
    stroke: "rgba(108,90,148,0.85)",
    lw: 2.4,
  });

  ctx.save();
  ctx.beginPath();
  silhouette(ctx);
  ctx.clip();

  // 세로 결 — 가는 가닥을 여러 개
  const rows = [];
  for (let i = -5; i <= 5; i++) {
    const x0 = i * 46;
    rows.push({
      pts: [[x0 * 0.68, TOP + 40 + Math.abs(i) * 16], [x0 * 0.9, 200], [x0 * 1.1, 620], [x0 * 1.18, 1040], [x0 * 1.2 + i * 4, 1500]],
      w: 30 + Math.abs(i) * 8,
    });
  }
  for (const r of rows) {
    lock(ctx, r.pts, r.w * 0.7, r.w, r.w * 0.5, {
      fill: lin(ctx, 0, TOP, 0, 1500, [
        [0, "rgba(250,247,255,0.5)"],
        [0.4, "rgba(226,216,246,0.34)"],
        [1, "rgba(160,140,202,0.46)"],
      ]),
      stroke: "rgba(126,108,166,0.4)",
      lw: 1.6,
    });
    strands(ctx, r.pts, r.w, { color: "rgba(120,100,158,0.4)", lw: 2, from: 0.08, to: 0.94 });
  }
  // 결 하이라이트 (윤기)
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 6;
  for (const [x0, y0, x1, y1] of [
    [-196, 90, -250, 860],
    [-120, -60, -160, 780],
    [-46, -180, -60, 900],
    [52, -180, 66, 900],
    [128, -60, 168, 780],
    [198, 90, 252, 860],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2 + 12, (y0 + y1) / 2, x1, y1);
    ctx.stroke();
  }
  // 끝단 V자 결
  ctx.strokeStyle = "rgba(116,96,156,0.5)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 13; i++) {
    const x = -290 + i * 48;
    ctx.beginPath();
    ctx.moveTo(x, 1380 + Math.abs(x) * 0.06);
    ctx.quadraticCurveTo(x + 2, 1440, x + 6, 1500);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawAhoge(ctx) {
  const spine = [
    [10, 18],
    [-12, -26],
    [-12, -68],
    [6, -100],
    [34, -112],
    [64, -110],
    [82, -96],
    [82, -80],
    [70, -72],
    [58, -78],
    [56, -90],
    [64, -94],
    [56, -98],
    [42, -90],
    [32, -70],
    [28, -44],
    [32, 0],
    [40, 18],
  ];
  lock(ctx, spine, 30, 22, 4, {
    fill: lin(ctx, 0, -120, 0, 18, [
      [0, "#FBF9FF"],
      [0.5, "#E7DEF6"],
      [1, "#C9B9E6"],
    ]),
    stroke: "rgba(116,96,156,0.8)",
    lw: 2,
  });
  strands(ctx, spine.slice(1, 7), 14, { color: "rgba(130,110,172,0.5)", lw: 1.6, alpha: 0.5 });
}

/* ═══════════════════════════ 몸 ═══════════════════════════ */

export const BODY = {
  neckTop: -150,
  shoulderY: 150,
  bustY: 360,
  waistY: 540,
  hipY: 640,
  skirtTop: 600,
  skirtBottom: 900,
  kneeY: 1230,
  ankleY: 1680,
  bootBottom: 1880,
};

export function drawBody(ctx) {
  const S = PAL.skin;

  /* ── 목 ── */
  shape(ctx, (c) => {
    c.moveTo(-44, -170);
    c.bezierCurveTo(-50, -70, -52, 20, -58, 118);
    c.lineTo(58, 118);
    c.bezierCurveTo(52, 20, 50, -70, 44, -170);
    c.closePath();
  }, { fill: S, stroke: PAL.skinLine, lw: 1.8 });
  ctx.save();
  softDot(ctx, 0, -50, 44, 52, "#EFC3D2", 0.45);
  softDot(ctx, 0, 96, 58, 22, "#F2CAD8", 0.5);
  ctx.restore();

  /* ── 몸통 — 가는 어깨, 잘록한 허리 ── */
  const torso = (c) => {
    c.moveTo(-50, 102);
    c.bezierCurveTo(-90, 110, -136, 130, -152, 172);
    c.bezierCurveTo(-162, 206, -154, 250, -146, 300);
    c.bezierCurveTo(-138, 364, -116, 430, -102, 480);
    c.bezierCurveTo(-96, 512, -96, 544, -100, 574);
    c.bezierCurveTo(-104, 606, -108, 634, -112, 660);
    c.bezierCurveTo(-90, 706, 90, 706, 112, 660);
    c.bezierCurveTo(108, 634, 104, 606, 100, 574);
    c.bezierCurveTo(96, 544, 96, 512, 102, 480);
    c.bezierCurveTo(116, 430, 138, 364, 146, 300);
    c.bezierCurveTo(154, 250, 162, 206, 152, 172);
    c.bezierCurveTo(136, 130, 90, 110, 50, 102);
    c.closePath();
  };
  shape(ctx, torso, {
    fill: lin(ctx, -150, 120, 150, 680, [
      [0, "#FFF3F7"],
      [0.5, S],
      [1, "#FBE3EB"],
    ]),
  });
  ctx.save();
  ctx.beginPath();
  torso(ctx);
  ctx.clip();
  // 쇄골
  ctx.strokeStyle = "rgba(226,172,192,0.62)";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-96, 160);
  ctx.quadraticCurveTo(-46, 174, -6, 170);
  ctx.moveTo(96, 160);
  ctx.quadraticCurveTo(46, 174, 6, 170);
  ctx.stroke();
  ctx.restore();

  /* ── 배 (허리 노출부) ── */
  shape(ctx, (c) => {
    c.moveTo(-98, 470);
    c.bezierCurveTo(-94, 512, -92, 548, -96, 584);
    c.lineTo(96, 584);
    c.bezierCurveTo(92, 548, 94, 512, 98, 470);
    c.closePath();
  }, { fill: S });
  // 배꼽
  ctx.strokeStyle = "rgba(220,158,180,0.7)";
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(-4, 540);
  ctx.quadraticCurveTo(2, 547, 8, 540);
  ctx.stroke();
  // 허리 옆 그늘
  softDot(ctx, -86, 528, 22, 60, "#F2C9D6", 0.5);
  softDot(ctx, 86, 528, 22, 60, "#F2C9D6", 0.5);

  /* ── 다리 — 길고 가늘게 ── */
  for (const s of [-1, 1]) {
    sym(ctx, s, (c) => {
      // 다리 하나로 이어 그리기 (무릎 이음매 없이)
      shape(c, (p) => {
        p.moveTo(6, 596);
        p.bezierCurveTo(84, 606, 124, 690, 122, 812);
        p.bezierCurveTo(120, 940, 112, 1080, 104, 1200);
        p.bezierCurveTo(102, 1290, 100, 1420, 96, 1560);
        p.bezierCurveTo(94, 1650, 92, 1706, 90, 1720);
        p.bezierCurveTo(58, 1730, 26, 1720, 12, 1700);
        p.bezierCurveTo(16, 1600, 20, 1470, 22, 1360);
        p.bezierCurveTo(22, 1270, 22, 1180, 20, 1080);
        p.bezierCurveTo(18, 940, 18, 834, 18, 724);
        p.bezierCurveTo(18, 650, 14, 620, 6, 596);
        p.closePath();
      }, { fill: S });
      // 무릎 그늘
      softDot(c, 62, 1130, 38, 28, "#F3CCD8", 0.4);
      // 허벅지 안쪽
      softDot(c, 26, 950, 18, 130, "#F5D2DD", 0.42);
      // 스커트 그늘 (허벅지 위쪽)
      softDot(c, 60, 640, 90, 30, "rgba(206,170,206,0.5)", 1);
    });
  }

  /* ── 한쪽 허벅지 스트랩 (컨셉 포인트) ── */
  shape(ctx, (c) => {
    c.moveTo(-6, 1004);
    c.quadraticCurveTo(64, 996, 112, 1032);
    c.lineTo(112, 1054);
    c.quadraticCurveTo(64, 1018, -6, 1028);
    c.closePath();
  }, { fill: "#231E32", stroke: "#120F1E", lw: 1.5 });
  shape(ctx, (c) => {
    c.moveTo(-6, 1046);
    c.quadraticCurveTo(64, 1038, 112, 1074);
    c.lineTo(110, 1092);
    c.quadraticCurveTo(64, 1056, -6, 1066);
    c.closePath();
  }, { fill: "#2C2640", stroke: "#120F1E", lw: 1.4 });
  ctx.fillStyle = "#CFC3EF";
  star4(ctx, 84, 1044, 4.4, 0.2, 0.3);
  ctx.fill();

  /* ── 검은 스타킹 (오른쪽 한쪽만, 컨셉처럼) ── */
  sym(ctx, 1, (c) => {
    const top = 1010;
    const leg = (p) => {
      p.moveTo(16, top);
      p.bezierCurveTo(76, top - 2, 114, top + 34, 116, top + 90);
      p.bezierCurveTo(112, top + 300, 104, 1400, 92, 1700);
      p.lineTo(18, 1700);
      p.bezierCurveTo(22, 1500, 24, 1300, 24, top + 120);
      p.closePath();
    };
    shape(c, leg, {
      fill: lin(c, 10, top, 116, 1400, [[0, "#3A3350"], [0.4, "#2E2841"], [1, "#221E30"]]),
      stroke: "#191428",
      lw: 1.9,
    });
    c.save();
    c.beginPath();
    leg(c);
    c.clip();
    c.strokeStyle = "rgba(186,170,228,0.16)";
    c.lineWidth = 10;
    c.beginPath();
    c.moveTo(96, top + 60);
    c.quadraticCurveTo(100, 1200, 86, 1660);
    c.stroke();
    c.strokeStyle = "rgba(0,0,0,0.24)";
    c.lineWidth = 12;
    c.beginPath();
    c.moveTo(46, top + 80);
    c.quadraticCurveTo(50, 1200, 44, 1660);
    c.stroke();
    c.restore();
    // 밴드
    shape(c, (p) => {
      p.moveTo(4, top + 2);
      p.bezierCurveTo(56, top - 6, 96, top + 10, 114, top + 36);
      p.lineTo(112, top + 58);
      p.bezierCurveTo(86, top + 30, 50, top + 16, 4, top + 22);
      p.closePath();
    }, { fill: "#201B2E", stroke: "#120F1E", lw: 1.4 });
    c.fillStyle = "#CFC3EF";
    star4(c, 84, top + 40, 4, 0.2, 0.3);
    c.fill();
  });

  /* ── 흰 크롭탑 + 검은 어깨 (컨셉: 오프숄더) ── */
  const topShirt = (c) => {
    c.moveTo(-104, 146);
    c.bezierCurveTo(-112, 214, -116, 300, -110, 372);
    c.bezierCurveTo(-78, 392, 78, 392, 110, 372);
    c.bezierCurveTo(116, 300, 112, 214, 104, 146);
    c.bezierCurveTo(62, 166, -62, 166, -104, 146);
    c.closePath();
  };
  shape(ctx, topShirt, {
    fill: lin(ctx, -110, 146, 110, 390, [[0, PAL.white], [0.5, PAL.white], [1, PAL.white2]]),
    stroke: PAL.whiteLine,
    lw: 2,
  });
  ctx.save();
  ctx.beginPath();
  topShirt(ctx);
  ctx.clip();
  softDot(ctx, -48, 300, 54, 50, "#E6DEF6", 0.7);
  softDot(ctx, 48, 300, 54, 50, "#E6DEF6", 0.7);
  softDot(ctx, 0, 388, 132, 22, "#D9D0EE", 0.7);
  ctx.restore();

  // 오프숄더 블랙 밴드
  shape(ctx, (c) => {
    c.moveTo(-106, 142);
    c.bezierCurveTo(-62, 166, 62, 166, 106, 142);
    c.lineTo(104, 172);
    c.bezierCurveTo(60, 196, -60, 196, -104, 172);
    c.closePath();
  }, { fill: PAL.black, stroke: PAL.blackLine, lw: 1.8 });

  // 초커
  shape(ctx, (c) => {
    c.moveTo(-42, 26);
    c.quadraticCurveTo(0, 48, 42, 26);
    c.lineTo(42, 54);
    c.quadraticCurveTo(0, 76, -42, 54);
    c.closePath();
  }, { fill: PAL.black, stroke: PAL.blackLine, lw: 1.6 });
  ctx.strokeStyle = "rgba(162,150,206,0.85)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-24, 64);
  ctx.quadraticCurveTo(0, 86, 24, 64);
  ctx.stroke();
  // 별 크리스탈 펜던트
  crystalStar(ctx, 0, 112, 21, 0, { fill: "#BFB2E8", light: "#F7F3FF", line: "#8E7FB8", lw: 1.8 });

  /* ── 팔 · 소매 ── */
  for (const s of [-1, 1]) {
    sym(ctx, s, (c) => {
      // 맨팔
      shape(c, (p) => {
        p.moveTo(134, 490);
        p.bezierCurveTo(156, 546, 166, 606, 168, 664);
        p.bezierCurveTo(148, 674, 130, 660, 126, 636);
        p.bezierCurveTo(124, 586, 122, 534, 120, 498);
        p.closePath();
      }, { fill: S });
      // 손
      shape(c, (p) => {
        p.moveTo(132, 620);
        p.bezierCurveTo(160, 628, 170, 664, 162, 698);
        p.bezierCurveTo(154, 726, 132, 730, 122, 708);
        p.bezierCurveTo(116, 682, 120, 644, 132, 620);
        p.closePath();
      }, { fill: S, stroke: PAL.skinLine, lw: 1.5 });
      c.strokeStyle = "rgba(214,158,178,0.5)";
      c.lineWidth = 1.2;
      for (const dy of [656, 676, 694]) {
        c.beginPath();
        c.moveTo(140, dy);
        c.quadraticCurveTo(152, dy + 3, 160, dy);
        c.stroke();
      }
      // 흰 퍼프 소매
      const sleeve = (p) => {
        p.moveTo(130, 170);
        p.bezierCurveTo(176, 174, 216, 216, 216, 312);
        p.bezierCurveTo(216, 402, 204, 464, 188, 512);
        p.bezierCurveTo(160, 518, 138, 506, 132, 478);
        p.bezierCurveTo(146, 408, 152, 330, 146, 256);
        p.bezierCurveTo(140, 208, 134, 184, 130, 170);
        p.closePath();
      };
      shape(c, sleeve, {
        fill: lin(c, 128, 140, 216, 510, [[0, PAL.white], [0.5, PAL.white2], [1, PAL.white3]]),
        stroke: PAL.whiteLine,
        lw: 2,
      });
      c.save();
      c.beginPath();
      sleeve(c);
      c.clip();
      c.strokeStyle = "rgba(178,164,214,0.5)";
      c.lineWidth = 2.2;
      for (const [x, y0, y1] of [[156, 166, 490], [180, 186, 494], [200, 240, 470]]) {
        c.beginPath();
        c.moveTo(x, y0);
        c.quadraticCurveTo(x + 6, (y0 + y1) / 2, x - 4, y1);
        c.stroke();
      }
      c.restore();
      // 검은 소매 밴드
      for (const [y, h] of [[252, 20], [312, 20]]) {
        shape(c, (p) => {
          p.moveTo(142, y);
          p.quadraticCurveTo(180, y + 2, 214, y + 14);
          p.lineTo(212, y + 14 + h);
          p.quadraticCurveTo(180, y + 2 + h, 140, y + h);
          p.closePath();
        }, { fill: PAL.black, stroke: PAL.blackLine, lw: 1.4 });
        c.fillStyle = "#D6CCF2";
        c.beginPath();
        c.arc(194, y + 13 + h / 2, 3.8, 0, Math.PI * 2);
        c.fill();
      }
      // 손목 커프
      shape(c, (p) => {
        p.moveTo(130, 478);
        p.bezierCurveTo(154, 498, 176, 506, 192, 516);
        p.lineTo(184, 556);
        p.bezierCurveTo(164, 544, 140, 534, 128, 522);
        p.closePath();
      }, { fill: PAL.black, stroke: PAL.blackLine, lw: 1.6 });
      c.fillStyle = "#CFC3EF";
      star4(c, 168, 524, 6.4, 0.2, 0.3);
      c.fill();

      // 검은 어깨 커버 (오프숄더 재킷)
      shape(c, (p) => {
        p.moveTo(96, 138);
        p.bezierCurveTo(154, 146, 190, 178, 198, 228);
        p.bezierCurveTo(186, 278, 162, 304, 134, 314);
        p.bezierCurveTo(140, 262, 132, 214, 108, 180);
        p.bezierCurveTo(98, 164, 94, 152, 96, 138);
        p.closePath();
      }, {
        fill: lin(c, 100, 136, 198, 314, [[0, "#3E3756"], [0.5, "#2C2740"], [1, "#211D30"]]),
        stroke: PAL.blackLine,
        lw: 1.9,
      });
      c.strokeStyle = "rgba(246,242,253,0.85)";
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(104, 154);
      c.bezierCurveTo(148, 162, 178, 190, 188, 230);
      c.stroke();
      c.fillStyle = "#CFC3EF";
      star4(c, 166, 236, 6, 0.2, 0.3);
      c.fill();
    });
  }

  /* ── 크롭탑 아래 – 검은 벨트 (컨셉: 허리 밴드) ── */
  shape(ctx, (c) => {
    c.moveTo(-110, 560);
    c.quadraticCurveTo(0, 588, 110, 560);
    c.lineTo(112, 600);
    c.quadraticCurveTo(0, 628, -112, 600);
    c.closePath();
  }, { fill: PAL.black, stroke: PAL.blackLine, lw: 1.8 });
  // 은빛 버클
  shape(ctx, (c) => c.rect(-14, 572, 28, 34), { fill: "#B9ADDC", stroke: "#6B5E96", lw: 1.6 });
  shape(ctx, (c) => c.rect(-9, 578, 18, 22), { fill: "#2B2639", stroke: "#15111F", lw: 1.1 });
  ctx.fillStyle = "#DCD3F6";
  star4(ctx, 0, 589, 7, 0.2, 0.3);
  ctx.fill();
  // 스터드
  ctx.fillStyle = "#C9BEE8";
  for (const x of [-88, -64, -40, 40, 64, 88]) {
    ctx.beginPath();
    ctx.arc(x, 590, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  /* ── 플리츠 스커트 ── */
  const skirt = (c) => {
    c.moveTo(-108, 596);
    c.bezierCurveTo(-142, 652, -178, 776, -196, 894);
    c.bezierCurveTo(-134, 922, 134, 922, 196, 894);
    c.bezierCurveTo(178, 776, 142, 652, 108, 596);
    c.closePath();
  };
  shape(ctx, skirt, {
    fill: lin(ctx, 0, 596, 0, 922, [[0, "#332D49"], [1, "#241F35"]]),
    stroke: "#171226",
    lw: 2.3,
  });
  ctx.save();
  ctx.beginPath();
  skirt(ctx);
  ctx.clip();
  // 플리츠 세로 주름
  for (let i = -7; i <= 7; i++) {
    const x0 = i * 30;
    const x1 = i * 44;
    ctx.strokeStyle = "rgba(12,9,20,0.42)";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(x0, 610);
    ctx.lineTo(x1, 910);
    ctx.stroke();
    ctx.strokeStyle = "rgba(150,136,196,0.18)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x0 + 11, 610);
    ctx.lineTo(x1 + 15, 910);
    ctx.stroke();
  }
  ctx.restore();
  // 흰 프릴 밑단
  shape(ctx, (c) => {
    const n = 16;
    c.moveTo(-194, 892);
    for (let i = 0; i <= n; i++) {
      const x = -194 + (388 / n) * i;
      const y = 892 + (i % 2 === 0 ? 20 : 8);
      c.quadraticCurveTo(x + 6, 924, x + 388 / n, y);
    }
    c.lineTo(194, 866);
    c.lineTo(-194, 866);
    c.closePath();
  }, { fill: PAL.white2, stroke: PAL.whiteLine, lw: 1.6 });
  // 체인 (오른쪽)
  ctx.save();
  ctx.strokeStyle = "rgba(198,188,226,0.85)";
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const x = 88 + t * 118;
    const y = 622 + Math.sin(t * Math.PI) * 26 + t * 66;
    ctx.beginPath();
    ctx.ellipse(x, y, 4, 5.8, 0.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  crystalStar(ctx, 210, 760, 11, 0.3, { fill: "#CFC3EF", light: "#F6F1FF", line: "#9787BE", lw: 1.4 });

  /* ── 부츠 ── */
  for (const s of [-1, 1]) {
    sym(ctx, s, (c) => {
      const boot = (p) => {
        p.moveTo(14, 1560);
        p.bezierCurveTo(86, 1566, 116, 1600, 118, 1652);
        p.lineTo(128, 1712);
        p.bezierCurveTo(136, 1744, 136, 1790, 128, 1826);
        p.lineTo(6, 1834);
        p.bezierCurveTo(8, 1790, 12, 1740, 22, 1704);
        p.closePath();
      };
      shape(c, boot, {
        fill: lin(c, 20, 1568, 126, 1830, [[0, "#3E3756"], [0.45, "#2C2740"], [1, "#221D30"]]),
        stroke: PAL.blackLine,
        lw: 2.1,
      });
      // 굽
      shape(c, (p) => {
        p.moveTo(4, 1796);
        p.lineTo(132, 1792);
        p.lineTo(136, 1846);
        p.lineTo(0, 1850);
        p.closePath();
      }, { fill: "#191423", stroke: "#0A0711", lw: 1.6 });
      // X자 레이스
      c.strokeStyle = "#F1ECFA";
      c.lineWidth = 2.4;
      for (let i = 0; i < 5; i++) {
        const y0 = 1582 + i * 26;
        const y1 = y0 + 22;
        c.beginPath();
        c.moveTo(40, y0);
        c.quadraticCurveTo(72, (y0 + y1) / 2 - 3, 100, y1);
        c.stroke();
        c.beginPath();
        c.moveTo(100, y0);
        c.quadraticCurveTo(72, (y0 + y1) / 2 - 3, 40, y1);
        c.stroke();
      }
      // 스트랩 + 버클
      shape(c, (p) => {
        p.moveTo(16, 1560);
        p.quadraticCurveTo(64, 1572, 112, 1602);
        p.lineTo(110, 1622);
        p.quadraticCurveTo(64, 1592, 14, 1580);
        p.closePath();
      }, { fill: "#2C2640", stroke: PAL.blackLine, lw: 1.2 });
      c.fillStyle = "#C9BEE8";
      c.beginPath();
      c.arc(88, 1602, 3.4, 0, Math.PI * 2);
      c.fill();
      crystalStar(c, 104, 1666, 9, 0.2, { fill: "#BFB2E8", light: "#F7F3FF", line: "#8E7FB8", lw: 1.2 });
    });
  }

  softDot(ctx, 0, 140, 74, 18, "#EEBECD", 0.28);
}

/* ───────────── 눈물 ───────────── */
export function drawTear(ctx) {
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * 84, 74);
    const drops = [
      [-2, 36, 5.8],
      [1, 60, 4.2],
      [-1, 80, 3],
      [2, 96, 2.4],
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
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath();
      ctx.ellipse(x - r * 0.25, y + r * 0.1, r * 0.18, r * 0.38, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
