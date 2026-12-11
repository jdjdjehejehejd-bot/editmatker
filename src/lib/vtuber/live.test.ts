import { describe, expect, it } from "vitest";
import { buildPose, createLiveState, motionPose, visemeFor, type LiveInput, type Motion } from "./live";
import type { Rig } from "./rig";
import rigJson from "../../../public/vtuber/luna-rig.json";

const rig = rigJson as unknown as Rig;

const input = (over: Partial<LiveInput> = {}): LiveInput => ({
  targetX: 0,
  targetY: 0,
  mood: "neutral",
  moodPulse: 0,
  motion: "idle",
  motionTime: 0,
  energy: 1,
  voice: 0,
  pitch: 0.5,
  hair: "A",
  flip: false,
  ...over,
});

describe("루나 포즈 조립", () => {
  it("표정마다 리그에 있는 눈·입 파트를 고른다", () => {
    for (const mood of Object.keys(rig.expressions)) {
      const pose = buildPose(rig, createLiveState(), {
        input: input({ mood: mood as LiveInput["mood"] }),
        now: 1,
        blink: 0,
        viseme: "rest",
        motion: motionPose("idle", 0, 1),
        breath: 0,
      });
      for (const key of ["eyeL", "eyeR", "mouth", "browL", "browR"]) {
        expect(rig.parts[pose.parts[key]], `${mood}.${key}=${pose.parts[key]}`).toBeDefined();
      }
    }
  });

  it("깜빡임 중에는 눈을 감은 파트로 바뀐다", () => {
    const pose = buildPose(rig, createLiveState(), {
      input: input(),
      now: 1,
      blink: 1,
      viseme: "rest",
      motion: motionPose("idle", 0, 1),
      breath: 0,
    });
    expect(pose.parts.eyeL).toBe(rig.blinkParts[0]);
    expect(pose.parts.eyeR).toBe(rig.blinkParts[1]);
  });

  it("말하는 동안에는 입이 비스림 파트로 바뀐다", () => {
    const pose = buildPose(rig, createLiveState(), {
      input: input({ voice: 0.6, mood: "neutral" }),
      now: 1,
      blink: 0,
      viseme: "aa",
      motion: motionPose("idle", 0, 1),
      breath: 0,
    });
    expect(pose.parts.mouth).toBe(rig.visemes.aa);
  });

  it("마우스를 오른쪽으로 움직이면 고개와 시선이 함께 움직인다", () => {
    const live = createLiveState();
    live.x = 1;
    const pose = buildPose(rig, live, {
      input: input({ targetX: 1 }),
      now: 1,
      blink: 0,
      viseme: "rest",
      motion: motionPose("idle", 0, 1),
      breath: 0,
    });
    expect(pose.nodes.head.dx).toBeGreaterThan(10);
    expect(pose.nodes.head.rot).toBeGreaterThan(0);
    expect(pose.nodes.eyeL.dx).toBeGreaterThan(0);
    expect(pose.nodes.fronthair.dx).toBeGreaterThan(0);
  });

  it("머리 스타일 B는 다른 앞머리 파트를 쓴다", () => {
    const pose = buildPose(rig, createLiveState(), {
      input: input({ hair: "B" }),
      now: 1,
      blink: 0,
      viseme: "rest",
      motion: motionPose("idle", 0, 1),
      breath: 0,
    });
    expect(pose.parts.fronthair).toBe("fronthairB");
  });

  it("모션은 시간이 지나면 끝난다", () => {
    const motions: Motion[] = ["greet", "nod", "shake", "bounce", "sway", "spin", "excite"];
    for (const m of motions) {
      expect(motionPose(m, 0.2, 1).done, m).toBe(false);
      expect(motionPose(m, 5, 1).done, m).toBe(true);
    }
  });

  it("높은 소리는 ee/ih, 낮은 소리는 ou/oh, 보통은 aa", () => {
    expect(visemeFor(0.8, 0.9)).toMatch(/ee|ih/);
    expect(visemeFor(0.8, 0.1)).toMatch(/ou|oh/);
    expect(visemeFor(0.8, 0.5)).toBe("aa");
    expect(visemeFor(0.01, 0.5)).toBe("rest");
  });

  it("리그의 모든 파트 프레임이 아틀라스 안에 있다", () => {
    for (const [id, part] of Object.entries(rig.parts)) {
      expect(part.x, id).toBeGreaterThanOrEqual(0);
      expect(part.y, id).toBeGreaterThanOrEqual(0);
      expect(part.x + part.w, id).toBeLessThanOrEqual(rig.texture.width);
      expect(part.y + part.h, id).toBeLessThanOrEqual(rig.texture.height);
    }
  });
});
