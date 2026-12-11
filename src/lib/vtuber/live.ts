/**
 * 루나의 "살아있는" 움직임 — 표정, 깜빡임, 립싱크, 아이돌링, 반응.
 * 입력(패럴랙스·음성·표정·모션)을 받아 매 프레임 포즈로 바꿉니다.
 */
import type { Expression, Rig, TransientPose } from "./rig";
import { resolvePart } from "./rig";

export type Mood = "neutral" | "smile" | "happy" | "joy" | "laugh" | "wink" | "surprised" | "sad" | "sleepy" | "pout" | "shy" | "angry" | "tongue";
export type Motion = "idle" | "greet" | "nod" | "shake" | "bounce" | "sway" | "spin" | "excite";
export type HairStyle = "A" | "B";

export interface LiveInput {
  /** 패럴랙스 대상 (-1~1) */
  targetX: number;
  targetY: number;
  /** 표정 */
  mood: Mood;
  /** 표정 전환 강도 0~1(최근에 바뀌면 1) */
  moodPulse: number;
  /** 모션 */
  motion: Motion;
  /** 모션 진행 시간(초) — 0부터 */
  motionTime: number;
  /** 움직임 세기(자동 아이돌링 포함) */
  energy: number;
  /** 음성 크기 0~1 (립싱크) */
  voice: number;
  /** 음성 높낮이 0~1 (입 모양 변화) */
  pitch: number;
  /** 머리 스타일 */
  hair: HairStyle;
  /** 좌우 반전 */
  flip: boolean;
}

export interface LiveState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  headX: number;
  headY: number;
  headRot: number;
  bodyRot: number;
  blink: number;
  mouthOpen: number;
  breath: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** 부드러운 노이즈(사인 합성) — 자연스러운 흔들림 */
function wobble(t: number, seed = 0) {
  return (
    Math.sin(t * 1.35 + seed) * 0.5 +
    Math.sin(t * 2.13 + seed * 2.7) * 0.3 +
    Math.sin(t * 3.71 + seed * 1.3) * 0.2
  );
}

export function createLiveState(): LiveState {
  return { x: 0, y: 0, vx: 0, vy: 0, headX: 0, headY: 0, headRot: 0, bodyRot: 0, blink: 0, mouthOpen: 0, breath: 0 };
}

/** 한 프레임 진행 — 용수철처럼 부드럽게 따라가고(고개가 살짝 늦게 따라오는 느낌) 포즈에 반영합니다. */
export function stepLive(state: LiveState, input: LiveInput, dt: number, now: number): LiveState {
  // 스프링-댐퍼: stiffness 90, damping 15 (프레임 독립)
  const stiffness = 90;
  const damping = 16;
  const steps = Math.min(4, Math.max(1, Math.round(dt / 0.008)));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const ax = (input.targetX - state.x) * stiffness - state.vx * damping;
    const ay = (input.targetY - state.y) * stiffness - state.vy * damping;
    state.vx += ax * h;
    state.vy += ay * h;
    state.x += state.vx * h;
    state.y += state.vy * h;
  }
  state.x = clamp(state.x, -1.3, 1.3);
  state.y = clamp(state.y, -1.3, 1.3);
  state.breath = (Math.sin(now * 1.4) * 0.5 + 0.5) * 0.6;
  state.mouthOpen = lerp(state.mouthOpen, clamp(input.voice * 1.35, 0, 1), 1 - Math.pow(0.0001, dt));
  return state;
}

/** 깜빡임 타이머 — 무작위 간격으로 깜빡이고, 가끔 두 번 깜빡입니다. */
export class Blinker {
  private next = 2;
  private t = 0;
  private phase = -1;
  value = 0;
  constructor(private random: () => number = Math.random) {}
  update(dt: number) {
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
}

/** 입 모양(비스림) — 소리 크기·높낮이로 aa / ee / ou / oh 를 고릅니다. */
export function visemeFor(open: number, pitch: number): "aa" | "ih" | "ou" | "ee" | "oh" | "rest" {
  if (open < 0.08) return "rest";
  if (pitch > 0.68) return open > 0.5 ? "ee" : "ih";
  if (pitch < 0.33) return open > 0.5 ? "ou" : "oh";
  return "aa";
}

/** 모션별 머리·몸 회전/이동 (초 단위 진행, 끝나면 done) */
export interface MotionPose {
  headX: number;
  headY: number;
  headRot: number;
  bodyRot: number;
  rootX: number;
  rootY: number;
  /** 원심 스쿼시(상하 반전 느낌) */
  squash: number;
  done: boolean;
}

export function motionPose(motion: Motion, t: number, energy: number): MotionPose {
  const e = clamp(energy, 0.35, 1.5);
  const base: MotionPose = { headX: 0, headY: 0, headRot: 0, bodyRot: 0, rootX: 0, rootY: 0, squash: 1, done: true };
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
      return { ...base, headX: sway, headRot: sway * 0.004, done: p >= 1 };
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
        done: p >= 1,
      };
    }
    case "spin": {
      const p = clamp(t / 1.4, 0, 1);
      return {
        ...base,
        headY: -8 * Math.sin(p * Math.PI),
        bodyRot: (1 - Math.cos(p * Math.PI * 2)) * 0.16,
        rootY: -6 * Math.sin(p * Math.PI),
        done: p >= 1,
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
        done: p >= 1,
      };
    }
    default:
      return base;
  }
}

/** 표정 + 모션 + 깜빡임 + 립싱크를 포즈로 조립 */
export function buildPose(
  rig: Rig,
  live: LiveState,
  opts: {
    input: LiveInput;
    now: number;
    blink: number;
    viseme: ReturnType<typeof visemeFor>;
    motion: MotionPose;
    breath: number;
  }
): TransientPose {
  const { input, now, blink, viseme, motion, breath } = opts;
  const expr: Expression = rig.expressions[input.mood] ?? {};
  const baseHeadRot = ((expr.headTilt ?? 0) * Math.PI) / 180;

  // 시선 추종 + 숨쉬기 + 아이돌링
  const idleX = Math.sin(now * 0.9) * 5;
  const idleY = Math.sin(now * 1.3 + 1) * 3;
  const headX = clamp(live.x * 24 + idleX, -34, 34) + motion.headX;
  const headY = clamp(live.y * 12 + idleY, -24, 24) + motion.headY;
  const headRot = clamp(live.x * 0.09, -0.15, 0.15) + Math.sin(now * 0.7) * 0.012 + baseHeadRot + motion.headRot;
  const bodyRot = (live.x * 0.03 + Math.sin(now * 0.8 + 0.6) * 0.008 + motion.bodyRot) * (input.flip ? 1 : 1);
  const breathLift = -breath * 2.2;

  const eyeLpart = resolvePart(rig, blink > 0.55 ? rig.blinkParts[0] : expr.eyeL, "eyeL_open");
  const eyeRpart = resolvePart(rig, blink > 0.55 ? rig.blinkParts[1] : expr.eyeR, "eyeR_open");
  const gazeX = clamp(live.x * 4.4, -5, 5);
  const gazeY = clamp(live.y * 3, -3.5, 3.5);

  const talking = input.voice > 0.07;
  const mouthPart = resolvePart(rig, talking ? rig.visemes[viseme] : expr.mouth, "mouth_neutral");
  const bump = clamp(live.mouthOpen, 0, 1);

  const parts: Record<string, string> = {
    eyeL: eyeLpart,
    eyeR: eyeRpart,
    mouth: mouthPart,
    browL: resolvePart(rig, expr.browL, "brow"),
    browR: resolvePart(rig, expr.browR, "brow"),
    fronthair: input.hair === "B" ? "fronthairB" : "fronthairA",
  };

  const alpha: Record<string, number> = {
    blush: expr.blushAlpha ?? 0.35,
    tear: expr.tearAlpha ?? 0,
  };

  const blinkSquash = 1 - blink * 0.5;
  const eyeScale = expr.eyeScale ?? 1;

  return {
    nodes: {
      root: { dx: motion.rootX * (input.flip ? -1 : 1) },
      head: { dx: headX, dy: headY, rot: headRot },
      body: { rot: bodyRot * 0.62, dy: breathLift },
      backhair: { rot: -headRot * 0.5 + Math.sin(now * 1.1) * 0.006, dx: -headX * 0.14, dy: breathLift * 0.5 },
      ahoge: { rot: Math.sin(now * 3.1) * 0.09 + headRot * 0.5 + bump * 0.06 },
      eyeL: { dx: gazeX, dy: gazeY, sy: blinkSquash, sx: 1 + (1 - blink) * (eyeScale - 1) },
      eyeR: { dx: gazeX, dy: gazeY, sy: blinkSquash, sx: 1 + (1 - blink) * (eyeScale - 1) },
      browL: { dy: -gazeY * 0.5, rot: expr.browL === "browWorry" ? -0.06 : 0 },
      browR: { dy: -gazeY * 0.5, rot: expr.browR === "browWorry" ? 0.06 : 0 },
      mouth: {
        dy: gazeY * 0.4,
        sy: talking ? 0.75 + bump * 0.6 : 1,
        sx: talking ? 0.86 + bump * 0.28 : 1,
      },
      fronthair: { dx: headX * 0.05 + Math.sin(now * 0.9) * 2, dy: headY * 0.04, rot: headRot * 0.06 },
      ornaments: { dx: headX * 0.05, dy: headY * 0.04, rot: headRot * 0.06 },
      blush: { dy: gazeY * 0.3 },
      tear: { dy: gazeY * 0.4 },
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
      rot: 0,
    },
  };
}
