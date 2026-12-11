/**
 * 무대 한 프레임 그리기 — 배경 + 캐릭터 + 타자/음성 말풍선 + 별가루 효과.
 * 녹화(MediaRecorder)와 라이브 미리보기가 같은 함수를 쓰기 때문에
 * 화면에서 보는 그대로 저장됩니다.
 */
import { renderScene, type Rig, type TransientPose } from "./rig";
import { drawScene as drawBackground, type SceneId } from "./scenes";

export interface Bubble {
  text: string;
  /** 표시 시작 시각(초) */
  born: number;
  /** 유지 시간(초) */
  ttl: number;
  kind: "say" | "sing";
}

export interface StageOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  dpr: number;
  rig: Rig;
  atlas: CanvasImageSource;
  pose: TransientPose;
  camera: { x: number; y: number; zoom: number };
  scene: SceneId;
  flip: boolean;
  bubble: Bubble | null;
  now: number;
  /** 무대 위 반짝임 강도 0~1 */
  sparkle: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
}

const sparks: Spark[] = [];

function stepSparks(dt: number, intensity: number) {
  // 새 별가루
  if (Math.random() < dt * 8 * intensity && sparks.length < 80) {
    sparks.push({
      x: 0.1 + Math.random() * 0.8,
      y: 0.55 + Math.random() * 0.4,
      vx: (Math.random() - 0.5) * 0.02,
      vy: -0.01 - Math.random() * 0.03,
      life: 0,
      max: 2.5 + Math.random() * 3,
      size: 1 + Math.random() * 2.6,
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

function drawSparks(ctx: CanvasRenderingContext2D, width: number, height: number) {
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

const FALLBACK_FONT = '"Pretendard Variable", "Pretendard", -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

/** 말풍선 — 캐릭터 머리 위, 꼬리 달린 둥근 상자 */
function drawBubble(ctx: CanvasRenderingContext2D, bubble: Bubble, width: number, height: number, now: number) {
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
  // 줄바꿈
  const maxW = Math.min(width * 0.78, 620);
  const words = bubble.text.split(/(\s+)/);
  const lines: string[] = [];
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

  // 그림자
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

  // 테두리
  const border = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
  border.addColorStop(0, "rgba(196,182,255,0.9)");
  border.addColorStop(0.5, "rgba(150,132,226,0.7)");
  border.addColorStop(1, "rgba(196,182,255,0.9)");
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  roundRect(ctx, -bw / 2, -bh / 2, bw, bh, r);
  ctx.stroke();

  // 꼬리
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

  // 글자
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = bubble.kind === "sing" ? "#e9d8ff" : "#f4f0ff";
  for (let i = 0; i < shown.length; i++) {
    const y = -bh / 2 + padY + lineH * (i + 0.5);
    // 한 글자씩 나타나는 효과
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
  // 별 장식
  ctx.fillStyle = "rgba(214,200,255,0.9)";
  drawStar4(ctx, -bw / 2 - 10, -bh / 2 + 8, 5, 0.3);
  drawStar4(ctx, bw / 2 + 10, bh / 2 - 10, 4, -0.4);
  ctx.restore();
}

function drawStar4(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i * Math.PI) / 4 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.28;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawStage(o: StageOptions, dt: number) {
  const { ctx, width, height, dpr } = o;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (o.scene !== "transparent") {
    drawBackground(ctx, o.scene, width, height, o.now);
  }
  // 캐릭터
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
    clear: false,
  });
  ctx.restore();
  ctx.restore();

  stepSparks(dt, o.sparkle);
  drawSparks(ctx, width, height);
  if (o.bubble) drawBubble(ctx, o.bubble, width, height, o.now);
}
