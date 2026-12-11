// 루나 모델 빌드 — 파트를 한 장의 아틀라스(public/vtuber/luna-atlas.png)로 그리고
// 리그 데이터(public/vtuber/luna-rig.json)와 개발용 미리보기를 만듭니다.
// 실행: node models/luna/build-luna.mjs [--preview]
import fs from "node:fs";
import path from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import {
  drawHeadBase,
  drawEye,
  drawBrow,
  drawMouth,
  drawBlush,
  drawFrontHairA,
  drawFrontHairB,
  drawHairOrnaments,
  drawBackHair,
  drawAhoge,
  drawBody,
  drawTear,
} from "./character.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.join(ROOT, "public/vtuber");
fs.mkdirSync(OUT, { recursive: true });

const HEAD_CELL = [1024, 1240];
const HEAD_PIVOT = [512, 480]; // 셀 안에서 머리 원점 위치
const headPart = (draw) => ({ cell: HEAD_CELL, pivot: HEAD_PIVOT, draw });

const PARTS = [];
const add = (id, spec) => PARTS.push({ id, ...spec });

add("backhair", { cell: [700, 1900], pivot: [350, 300], draw: drawBackHair });
add("body", { cell: [520, 1980], pivot: [260, 120], draw: drawBody });
add("headbase", headPart(drawHeadBase));
add("blush", { cell: [640, 220], pivot: [320, 90], draw: drawBlush });
for (const kind of ["open", "half", "closed", "smile", "wink", "wide", "shy"]) {
  add(`eyeL_${kind}`, { cell: [300, 240], pivot: [150, 120], draw: (c) => drawEye(c, kind) });
  add(`eyeR_${kind}`, { cell: [300, 240], pivot: [150, 120], mirror: true, draw: (c) => drawEye(c, kind) });
}
add("brow", { cell: [300, 160], pivot: [150, 100], draw: (c) => drawBrow(c) });
add("browWorry", { cell: [300, 160], pivot: [150, 100], draw: (c) => drawBrow(c, { worry: 1 }) });
add("browAngry", { cell: [300, 160], pivot: [150, 100], draw: (c) => drawBrow(c, { angry: 1 }) });
for (const kind of ["neutral", "smile", "grin", "open", "o", "tongue", "frown", "cat"]) {
  add(`mouth_${kind}`, { cell: [200, 140], pivot: [100, 70], draw: (c) => drawMouth(c, kind) });
}
add("tear", { cell: [360, 420], pivot: [180, 40], draw: drawTear });
add("fronthairA", headPart(drawFrontHairA));
add("fronthairB", headPart(drawFrontHairB));
add("ornaments", headPart(drawHairOrnaments));
add("ahoge", { cell: [340, 300], pivot: [170, 250], draw: drawAhoge });

const ATLAS_W = 2048;
function buildAtlas() {
  const rows = [];
  let x = 0;
  let y = 0;
  let rowH = 0;
  for (const p of PARTS) {
    const [w, h] = p.cell;
    if (x + w > ATLAS_W) {
      rows.push({ y, h: rowH });
      x = 0;
      y += rowH + 8;
      rowH = 0;
    }
    p.x = x;
    p.y = y;
    x += w + 8;
    rowH = Math.max(rowH, h);
  }
  rows.push({ y, h: rowH });
  const ATLAS_H = y + rowH;
  const atlas = createCanvas(ATLAS_W, ATLAS_H);
  const g = atlas.getContext("2d");
  const frames = {};
  for (const p of PARTS) {
    const [w, h] = p.cell;
    const cell = createCanvas(w, h);
    const ctx = cell.getContext("2d");
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (p.mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.translate(p.pivot[0], p.pivot[1]);
    p.draw(ctx, p);
    g.drawImage(cell, p.x, p.y);
    frames[p.id] = { x: p.x, y: p.y, w, h, pivot: p.pivot, mirror: !!p.mirror };
  }
  return { atlas, frames, ATLAS_H };
}

const N = (id, parent, part, x, y, z, extra = {}) => ({ id, parent, part, x, y, z, ...extra });
const rig = {
  name: "Luna",
  version: 2,
  artist: "editmatker stage",
  atlas: "luna-atlas.png",
  texture: { width: ATLAS_W, height: 0 },
  canvas: { width: 900, height: 1300 },
  nodes: [
    N("root", null, null, 0, 0, 0),
    N("backhair", "root", "backhair", 0, -2190, 10, { scale: 0.86 }),
    N("body", "root", "body", 0, -1900, 20),
    N("head", "root", "headbase", 0, -2100, 40, { scale: 0.82 }),
    N("ahoge", "head", "ahoge", 8, -286, 41),
    N("blush", "head", "blush", 0, 120, 44),
    N("eyeL", "head", "eyeL_open", -70, 64, 46, { scale: 0.92 }),
    N("eyeR", "head", "eyeR_open", 70, 64, 46, { scale: 0.92 }),
    N("browL", "head", "brow", -72, -18, 47),
    N("browR", "head", "brow", 72, -18, 47, { mirrorX: true }),
    N("mouth", "head", "mouth_neutral", 0, 186, 48),
    N("tear", "head", "tear", 0, 0, 49),
    N("fronthair", "head", "fronthairA", 0, 0, 60),
    N("ornaments", "head", "ornaments", 0, 0, 62),
  ],
  eyeNodeY: 62,
  expressions: {
    neutral: { mouth: "mouth_neutral" },
    smile: { mouth: "mouth_smile", eyeL: "eyeL_open", eyeR: "eyeR_open" },
    happy: { eyeL: "eyeL_smile", eyeR: "eyeR_smile", mouth: "mouth_smile", blushAlpha: 0.8 },
    joy: { eyeL: "eyeL_smile", eyeR: "eyeR_smile", mouth: "mouth_grin", blushAlpha: 1, tearAlpha: 1, mouthOpen: true },
    laugh: { eyeL: "eyeL_smile", eyeR: "eyeR_smile", mouth: "mouth_grin", mouthOpen: true, blushAlpha: 0.9 },
    wink: { eyeR: "eyeR_wink", mouth: "mouth_smile", blushAlpha: 0.75 },
    surprised: {
      eyeL: "eyeL_wide",
      eyeR: "eyeR_wide",
      mouth: "mouth_o",
      browL: "browWorry",
      browR: "browWorry",
      eyeScale: 1.06,
    },
    sad: { eyeL: "eyeL_half", eyeR: "eyeR_half", mouth: "mouth_frown", browL: "browWorry", browR: "browWorry" },
    sleepy: { eyeL: "eyeL_half", eyeR: "eyeL_half", mouth: "mouth_neutral" },
    pout: { eyeL: "eyeL_half", eyeR: "eyeR_half", mouth: "mouth_frown", browL: "browWorry", browR: "browWorry", blushAlpha: 1 },
    shy: { eyeL: "eyeL_shy", eyeR: "eyeR_shy", mouth: "mouth_cat", blushAlpha: 1, browL: "browWorry", browR: "browWorry", headTilt: 4 },
    angry: { eyeL: "eyeL_open", eyeR: "eyeR_open", mouth: "mouth_frown", browL: "browAngry", browR: "browAngry" },
    tongue: { eyeL: "eyeL_smile", eyeR: "eyeR_smile", mouth: "mouth_tongue", mouthOpen: true, blushAlpha: 0.7 },
  },
  visemes: {
    aa: "mouth_open",
    ih: "mouth_smile",
    ou: "mouth_o",
    ee: "mouth_grin",
    oh: "mouth_o",
    rest: "mouth_neutral",
  },
  blinkParts: ["eyeL_closed", "eyeR_closed"],
};

/* 실행 */
const { atlas, frames, ATLAS_H } = buildAtlas();
rig.texture.height = ATLAS_H;
rig.parts = frames;
fs.writeFileSync(path.join(OUT, "luna-atlas.png"), atlas.toBuffer("image/png"));
fs.writeFileSync(path.join(OUT, "luna-rig.json"), JSON.stringify(rig));

/* 컨셉트 아트 사본 (레퍼런스 탭용) */
for (let i = 1; i <= 2; i++) {
  const src = `/tmp/arena-coding-uploads/file_00000000${i === 1 ? "10a48209b7703edeade61718" : "a3d48209a63dc0f9d939813e"}.png`;
  if (!fs.existsSync(src)) continue;
  const img = await loadImage(src);
  const scale = Math.min(1, 1600 / img.width);
  const c = createCanvas(Math.round(img.width * scale), Math.round(img.height * scale));
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0, c.width, c.height);
  fs.writeFileSync(path.join(OUT, `luna-concept-${i}.jpg`), c.toBuffer("image/jpeg", 86));
}

console.log("built atlas", ATLAS_W, ATLAS_H, "parts", PARTS.length);
