// 루나 무대 미리보기 — 앱 렌더러(renderScene) 그대로 한 장을 그려 확인합니다.
// 실행: node node_modules/.pnpm/esbuild@*/node_modules/esbuild/bin/esbuild models/luna/stage-entry.ts --bundle --format=esm --outfile=models/luna/stage-bundle.mjs
//       node models/luna/stage-preview.mjs [mood] [voice]
import { createCanvas, loadImage } from "@napi-rs/canvas";
import fs from "node:fs";
import path from "node:path";
import { buildPose, createLiveState, motionPose, visemeFor, drawStage } from "./stage-bundle.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const rig = JSON.parse(fs.readFileSync(path.join(ROOT, "public/vtuber/luna-rig.json"), "utf8"));
const atlas = await loadImage(path.join(ROOT, "public/vtuber/luna-atlas.png"));
const mood = process.argv[2] || "neutral";
const voice = Number(process.argv[3] || 0);
const close = process.argv.includes("--close");
const W = close ? 900 : 900;
const H = close ? 760 : 1300;
const zoom = close ? 1.75 : 0.42;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext("2d");
const pose = buildPose(rig, createLiveState(), {
  input: { targetX: 0.25, targetY: 0, mood, moodPulse: 0, motion: "idle", motionTime: 0, energy: 1, voice, pitch: 0.5, hair: "A", flip: false },
  now: 12,
  blink: 0,
  viseme: visemeFor(voice, 0.5),
  motion: motionPose("idle", 0, 1),
  breath: 0.5,
});
const headWorldY = -2100 + 62;
const camY = close ? -(H * 0.47) - headWorldY * zoom + 40 : 40;
drawStage(
  {
    ctx,
    width: W,
    height: H,
    dpr: 1,
    rig,
    atlas,
    pose,
    camera: { x: 0, y: camY, zoom },
    scene: process.argv.includes("--transparent") ? "transparent" : "moonlight",
    flip: process.argv.includes("--flip"),
    bubble: { text: "안녕! 나는 루나야 🌙", born: 11, ttl: 8, kind: "say" },
    now: 12,
    sparkle: 1,
  },
  0.016
);
const out = path.join(ROOT, `models/luna/previews/stage-${mood}${close ? "-close" : ""}.png`);
fs.writeFileSync(out, canvas.toBuffer("image/png"));
console.log("wrote", path.relative(ROOT, out));
