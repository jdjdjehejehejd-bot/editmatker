/**
 * 무대 배경 — 달빛·별빛 테마 (컨셉트 아트와 같은 보라/은빛 팔레트)
 * 캔버스에 은은하게 그려 넣습니다.
 */

export type SceneId = "moonlight" | "starfield" | "nebula" | "studio" | "transparent";

export const SCENE_LABEL: Record<SceneId, string> = {
  moonlight: "달빛 방",
  starfield: "별의 바다",
  nebula: "성운",
  studio: "스튜디오",
  transparent: "투명(녹화용)",
};

export const SCENE_ORDER: SceneId[] = ["moonlight", "starfield", "nebula", "studio", "transparent"];

interface Star {
  x: number;
  y: number;
  r: number;
  tw: number;
  sp: number;
}

const starsCache = new Map<string, Star[]>();

function stars(count: number): Star[] {
  const key = String(count);
  const hit = starsCache.get(key);
  if (hit) return hit;
  const arr: Star[] = [];
  for (let i = 0; i < count; i++) {
    arr.push({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.9,
      tw: Math.random() * Math.PI * 2,
      sp: 0.5 + Math.random() * 1.6,
    });
  }
  starsCache.set(key, arr);
  return arr;
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  scene: SceneId,
  width: number,
  height: number,
  now: number
) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  if (scene === "transparent") {
    ctx.restore();
    return;
  }
  if (scene === "studio") {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, "#26233a");
    g.addColorStop(0.55, "#17151f");
    g.addColorStop(1, "#0c0b12");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    // 무대 조명
    const spot = ctx.createRadialGradient(width * 0.5, height * 0.18, 10, width * 0.5, height * 0.18, height * 0.85);
    spot.addColorStop(0, "rgba(190,170,255,0.28)");
    spot.addColorStop(0.5, "rgba(140,120,220,0.08)");
    spot.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, width, height);
    // 바닥 원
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
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, "#1b1733");
    g.addColorStop(0.45, "#2a2350");
    g.addColorStop(0.8, "#3d3468");
    g.addColorStop(1, "#241f3e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    // 창문 너머 달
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
    // 별
    for (const s of stars(90)) {
      const a = 0.28 + 0.6 * (0.5 + 0.5 * Math.sin(now * s.sp + s.tw));
      ctx.globalAlpha = a;
      ctx.fillStyle = "#f3efff";
      ctx.beginPath();
      ctx.arc(s.x * width, s.y * height * 0.7, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 커튼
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
    // 바닥 달빛
    const floor = ctx.createLinearGradient(0, height * 0.75, 0, height);
    floor.addColorStop(0, "rgba(206,192,255,0)");
    floor.addColorStop(1, "rgba(206,192,255,0.16)");
    ctx.fillStyle = floor;
    ctx.fillRect(0, height * 0.75, width, height * 0.25);
    ctx.restore();
    return;
  }

  if (scene === "nebula") {
    const g = ctx.createLinearGradient(0, 0, width, height);
    g.addColorStop(0, "#0e0a20");
    g.addColorStop(0.5, "#1d1440");
    g.addColorStop(1, "#0b0817");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    const blobs = [
      [0.25, 0.3, 0.5, "rgba(126,92,240,0.35)"],
      [0.75, 0.42, 0.42, "rgba(226,120,210,0.22)"],
      [0.5, 0.72, 0.55, "rgba(92,120,250,0.22)"],
      [0.12, 0.8, 0.3, "rgba(160,120,255,0.18)"],
    ] as const;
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

  // starfield
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, "#05060f");
  g.addColorStop(0.6, "#0b0d22");
  g.addColorStop(1, "#151334");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  // 은하수 띠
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
