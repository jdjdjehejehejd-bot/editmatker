/**
 * 루나 VTuber 리그 — 파트 아틀라스(public/vtuber/luna-atlas.png)를
 * 노드 트리에 따라 캔버스에 그리는 2D 리깅 렌더러입니다.
 * 리그 데이터는 models/luna/build-luna.mjs 가 만드는 luna-rig.json 입니다.
 */

export interface PartFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  pivot: [number, number];
  mirror?: boolean;
}

export interface RigNode {
  id: string;
  parent: string | null;
  part: string | null;
  x: number;
  y: number;
  z: number;
  scale?: number;
  rot?: number;
  pivot?: [number, number];
}

export interface Expression {
  eyeL?: string;
  eyeR?: string;
  mouth?: string;
  browL?: string;
  browR?: string;
  blushAlpha?: number;
  tearAlpha?: number;
  eyeScale?: number;
  mouthOpen?: boolean;
  headTilt?: number;
}

export interface Rig {
  name: string;
  version: number;
  artist: string;
  atlas: string;
  texture: { width: number; height: number };
  canvas: { width: number; height: number };
  nodes: RigNode[];
  expressions: Record<string, Expression>;
  visemes: Record<string, string>;
  blinkParts: [string, string];
  parts: Record<string, PartFrame>;
}

export const EXPRESSION_LABEL: Record<string, string> = {
  neutral: "무표정",
  smile: "미소",
  happy: "웃음",
  joy: "활짝",
  laugh: "크게 웃음",
  wink: "윙크",
  surprised: "놀람",
  sad: "슬픔",
  sleepy: "졸림",
  pout: "삐침",
  shy: "부끄럼",
  angry: "화남",
  tongue: "메롱",
};

export const EXPRESSION_ORDER = Object.keys(EXPRESSION_LABEL);

export interface TransientPose {
  /** 노드별 추가 이동/회전/크기(움직임) */
  nodes: Record<string, { dx?: number; dy?: number; rot?: number; sx?: number; sy?: number }>;
  /** 표정(파트 교체 + 부드러운 수치) */
  expression: Expression;
  /** 파트별 투명도(0~1) */
  alpha: Record<string, number>;
  /** 교체 파트 — 머리 앞머리, 눈, 입 */
  parts: Record<string, string>;
  /** 눈 깜빡임 0(뜸)~1(감음) */
  blink: number;
  /** 입 벌림 0~1 (립싱크) */
  mouthOpen: number;
  /** 캐릭터 전체 변환(발밑 원점) */
  root: { x: number; y: number; scale: number; rot: number };
}

export interface Camera {
  /** 캐릭터 발밑 원점 기준 이동 */
  x: number;
  y: number;
  zoom: number;
}

export interface SceneState {
  rig: Rig;
  atlas: CanvasImageSource;
  pose: TransientPose;
  camera: Camera;
  width: number;
  height: number;
  dpr: number;
  /** 좌우 반전(거울 모드) */
  flip?: boolean;
  /** 그리기 전에 캔버스 지우기 (배경 위에 겹칠 때는 false) */
  clear?: boolean;
}

/** 표정을 부드럽게 섞기(파트는 임계값에서 교체, 수치는 보간) */
export function lerpExpression(a: Expression, b: Expression, t: number): Expression {
  const out: Expression = { ...(t < 0.5 ? a : b) };
  const keys: (keyof Expression)[] = ["blushAlpha", "tearAlpha", "eyeScale", "mouthOpen"];
  for (const key of keys) {
    const av = a[key];
    const bv = b[key];
    if (typeof av === "number" || typeof bv === "number") {
      (out[key] as number) = ((av as number) ?? 0) * (1 - t) + ((bv as number) ?? 0) * t;
    }
  }
  return out;
}

export function resolvePart(rig: Rig, id: string | undefined, fallback: string): string {
  return id && rig.parts[id] ? id : fallback;
}

export function emptyPose(): TransientPose {
  return {
    nodes: {},
    expression: {},
    alpha: {},
    parts: {},
    blink: 0,
    mouthOpen: 0,
    root: { x: 0, y: 0, scale: 1, rot: 0 },
  };
}

/** 리그 노드 트리를 따라 변환을 누적하고 파트를 z 순서대로 그립니다. */
export function renderScene(ctx: CanvasRenderingContext2D, scene: SceneState) {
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

  interface World {
    a: number;
    x: number;
    y: number;
    sx: number;
    sy: number;
  }
  const world = new Map<string, World>();
  const zero: World = { a: 0, x: 0, y: 0, sx: 1, sy: 1 };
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
      sy: parent.sy * (extra.sy ?? 1),
    });
  }
  void nodes;

  // 카메라: 캔버스 아래 중앙이 캐릭터 발밑
  const originX = width / 2 + camera.x;
  const originY = height * 0.98 + camera.y;

  for (const node of sorted) {
    const w = world.get(node.id) ?? zero;
    const partId = pose.parts[node.id] ?? node.part;
    const part = partId ? rig.parts[partId] : undefined;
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

export function loadRig(base = "./vtuber/"): Promise<Rig> {
  return fetch(`${base}luna-rig.json`).then((r) => {
    if (!r.ok) throw new Error(`리그를 불러오지 못했어요 (${r.status})`);
    return r.json() as Promise<Rig>;
  });
}

export function loadAtlas(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("아틀라스 이미지를 불러오지 못했어요"));
    img.src = src;
  });
}
