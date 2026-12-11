/**
 * 웹캠 얼굴 추적 — 얼굴 위치·기울기·입 벌림·깜빡임·표정을 뽑아 루나를 움직입니다.
 * @vladmandic/face-api(브라우저용 TFJS 빌드)를 처음 켤 때만 불러오고,
 * 모델은 public/vtuber/face/ 에서 받습니다. 영상은 기기 밖으로 나가지 않습니다.
 */
import type * as FaceApi from "@vladmandic/face-api";
import type { Mood } from "./live";

export interface FaceFrame {
  /** 얼굴 중심 (-1~1, 오른쪽이 +) */
  x: number;
  y: number;
  /** 얼굴 크기(정규화) */
  size: number;
  /** 기울기(라디안, 화면 기준) */
  roll: number;
  /** 0(다문)~1(활짝) */
  mouthOpen: number;
  /** 표정 확률 */
  happy: number;
  sad: number;
  angry: number;
  surprised: number;
  neutral: number;
  /** 깜빡임 판정용 눈 감김 */
  eyesClosed: boolean;
}

type FaceApiModule = typeof FaceApi;

let modulePromise: Promise<FaceApiModule> | null = null;

async function loadFaceApi(): Promise<FaceApiModule> {
  if (!modulePromise) {
    modulePromise = import("@vladmandic/face-api").then(async (mod) => {
      const api = (mod as unknown as { default?: FaceApiModule } & FaceApiModule).default ?? (mod as unknown as FaceApiModule);
      // tfjs 백엔드 (webgl → cpu)
      const tf = api.tf as unknown as { setBackend?: (b: string) => Promise<boolean>; ready?: () => Promise<void> };
      try {
        await tf.setBackend?.("webgl");
      } catch {
        await tf.setBackend?.("cpu");
      }
      await tf.ready?.();
      return api;
    });
  }
  return modulePromise;
}

export class FaceTracker {
  private api: FaceApiModule | null = null;
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private busy = false;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private last = 0;
  /** 마지막 프레임 결과 */
  frame: FaceFrame | null = null;
  status: "off" | "loading" | "ready" | "error" = "off";
  error = "";
  /** 모델을 다운로드해야 할 때 진행률 콜백 */
  onProgress?: (loaded: number, total: number) => void;

  get running() {
    return this.status === "ready" && !!this.video;
  }

  async start(video: HTMLVideoElement, base = "./vtuber/face"): Promise<void> {
    if (this.status === "ready") return;
    this.status = "loading";
    this.video = video;
    try {
      const api = await loadFaceApi();
      this.api = api;
      await (api.tf as unknown as { ready?: () => Promise<void> }).ready?.();
      await Promise.all([
        api.nets.tinyFaceDetector.loadFromUri(base),
        api.nets.faceLandmark68Net.loadFromUri(base),
        api.nets.faceExpressionNet.loadFromUri(base),
      ]);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
        audio: false,
      });
      this.stream = stream;
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      this.status = "ready";
    } catch (err) {
      this.status = "error";
      this.error = err instanceof Error ? err.message : "카메라를 켤 수 없어요";
      this.stop();
    }
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.video) this.video.srcObject = null;
    if (this.status !== "error") this.status = "off";
  }

  /** 매 프레임 호출 — 내부에서 60ms 간격으로만 실제 검출 */
  async update(now: number): Promise<FaceFrame | null> {
    if (!this.running || !this.api || !this.video || this.busy) return this.frame;
    if (now - this.last < 60) return this.frame;
    this.last = now;
    this.busy = true;
    try {
      const api = this.api;
      const result = await api
        .detectSingleFace(this.video, new api.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.4 }))
        .withFaceLandmarks()
        .withFaceExpressions();
      if (result) {
        const box = result.detection.box;
        const w = this.video.videoWidth || 640;
        const h = this.video.videoHeight || 480;
        // 거울처럼 좌우 반전 (셀카)
        const cx = 1 - (box.x + box.width / 2) / w;
        const cy = (box.y + box.height / 2) / h;
        const landmarks = result.landmarks;
        const mouth = landmarks.getMouth();
        const nose = landmarks.getNose();
        const leftEye = landmarks.getLeftEye();
        const rightEye = landmarks.getRightEye();
        const avg = (pts: { x: number; y: number }[]) => ({
          x: pts.reduce((a, b) => a + b.x, 0) / pts.length,
          y: pts.reduce((a, b) => a + b.y, 0) / pts.length,
        });
        const eL = avg(leftEye);
        const eR = avg(rightEye);
        const roll = Math.atan2(eR.y - eL.y, eR.x - eL.x);
        // 입 벌림: 위/아래 입술 거리 / 얼굴 높이
        const upper = mouth[13];
        const lower = mouth[19];
        const gap = Math.abs(lower.y - upper.y);
        const mouthOpen = Math.max(0, Math.min(1, (gap / box.height - 0.035) * 6.5));
        // 눈 감김: 눈 세로 크기
        const eyeGap = (pts: { x: number; y: number }[]) => Math.abs(avg([pts[1], pts[2]]).y - avg([pts[4], pts[5]]).y);
        const eyesClosed = eyeGap(leftEye) / box.height < 0.012 && eyeGap(rightEye) / box.height < 0.012;
        const ex = result.expressions;
        this.frame = {
          x: (cx - 0.5) * 2.2,
          y: (cy - 0.42) * 2.2,
          size: box.width / w,
          roll: -roll,
          mouthOpen,
          happy: ex.happy,
          sad: ex.sad,
          angry: ex.angry,
          surprised: ex.surprised,
          neutral: ex.neutral,
          eyesClosed,
        };
        void nose;
      } else {
        this.frame = null;
      }
    } catch {
      // 검출 실패는 무시
    } finally {
      this.busy = false;
    }
    return this.frame;
  }
}

/** 얼굴 표정 → 루나 표정 (히스테리시스로 깜빡임 방지) */
export function moodFromFace(frame: FaceFrame | null, current: Mood): Mood {
  if (!frame) return current;
  const scores: [Mood, number][] = [
    ["joy", frame.happy],
    ["sad", frame.sad],
    ["angry", frame.angry],
    ["surprised", frame.surprised],
  ];
  const best = scores.reduce((a, b) => (b[1] > a[1] ? b : a));
  const threshold = current === best[0] ? 0.22 : 0.4;
  if (best[1] > threshold) return best[0];
  return frame.neutral > 0.45 ? "neutral" : current;
}
