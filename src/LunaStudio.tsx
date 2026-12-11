import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  emptyPose,
  EXPRESSION_LABEL,
  EXPRESSION_ORDER,
  loadAtlas,
  loadRig,
  type Camera,
  type Rig,
} from "./lib/vtuber/rig";
import {
  Blinker,
  buildPose,
  createLiveState,
  motionPose,
  stepLive,
  visemeFor,
  type HairStyle,
  type LiveInput,
  type Motion,
  type Mood,
} from "./lib/vtuber/live";
import { ClipMeter, VoiceMeter } from "./lib/vtuber/voice";
import { SCENE_LABEL, SCENE_ORDER, type SceneId } from "./lib/vtuber/scenes";
import { drawStage, type Bubble } from "./lib/vtuber/stage";
import { FaceTracker, moodFromFace, type FaceFrame } from "./lib/vtuber/face";

const ATLAS_URL = "./vtuber/luna-atlas.png";
const MOTIONS: { id: Motion; label: string; icon: string }[] = [
  { id: "idle", label: "가만히", icon: "◌" },
  { id: "greet", label: "인사", icon: "👋" },
  { id: "nod", label: "끄덕", icon: "🙂" },
  { id: "shake", label: "도리도리", icon: "🙅" },
  { id: "bounce", label: "콩콩", icon: "⤒" },
  { id: "sway", label: "흔들", icon: "〜" },
  { id: "spin", label: "한바퀴", icon: "↻" },
  { id: "excite", label: "신남", icon: "✨" },
];

const SHOUTS = ["안녕! 나는 루나야 🌙", "오늘도 와줘서 고마워!", "편안한 밤 보내 ✨", "좋아요와 구독은 사랑이에요 💜", "루나랑 같이 있자~"];

interface ChatLine {
  id: number;
  text: string;
  kind: "say" | "sing";
  time: number;
}

type RecordState = "idle" | "recording" | "done";

export default function LunaStudio() {
  const stageRef = useRef<HTMLCanvasElement>(null);
  const bubbleRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rigRef = useRef<Rig | null>(null);
  const atlasRef = useRef<HTMLImageElement | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [mood, setMood] = useState<Mood>("neutral");
  const [motion, setMotion] = useState<Motion>("idle");
  const [hair, setHair] = useState<HairStyle>("A");
  const [flip, setFlip] = useState(false);
  const [scene, setScene] = useState<SceneId>("moonlight");
  const [zoom, setZoom] = useState(0.46);
  const [panY, setPanY] = useState(0);
  const [autoIdle, setAutoIdle] = useState(true);
  const [micOn, setMicOn] = useState(false);
  const [micErr, setMicErr] = useState("");
  const [camOn, setCamOn] = useState(false);
  const [camErr, setCamErr] = useState("");
  const [camFrame, setCamFrame] = useState<FaceFrame | null>(null);
  const [mirror, setMirror] = useState(true);
  const [showRef, setShowRef] = useState(false);
  const [text, setText] = useState("");
  const sayInputRef = useRef<HTMLInputElement | null>(null);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [bubbleText, setBubbleText] = useState("안녕! 나는 루나야 🌙");
  const [recording, setRecording] = useState<RecordState>("idle");
  const [recUrl, setRecUrl] = useState<string | null>(null);
  const [recSeconds, setRecSeconds] = useState(0);
  const [bgRecord, setBgRecord] = useState<"scene" | "green" | "transparent">("scene");
  const [stats, setStats] = useState({ fps: 0 });
  const [voiceClip, setVoiceClip] = useState<string | null>(null);
  const [refTab, setRefTab] = useState<"concept" | "sheet" | "profile">("concept");
  const [showPanel, setShowPanel] = useState(true);

  const moodRef = useRef<Mood>("neutral");
  const motionRef = useRef<{ id: Motion; start: number }>({ id: "idle", start: 0 });
  const autoRef = useRef(true);
  const hairRef = useRef<HairStyle>("A");
  const flipRef = useRef(false);
  const sceneRef = useRef<SceneId>("moonlight");
  const cameraRef = useRef<Camera>({ x: 0, y: 0, zoom: 0.46 });
  const bubbleRefData = useRef<Bubble | null>({ text: "안녕! 나는 루나야 🌙", born: 0, ttl: 6, kind: "say" });
  const targetRef = useRef({ x: 0, y: 0 });
  const camTargetRef = useRef({ x: 0, y: 0 });
  const voiceRef = useRef(new VoiceMeter());
  const clipRef = useRef(new ClipMeter());
  const faceRef = useRef(new FaceTracker());
  const blinkerRef = useRef(new Blinker());
  const liveRef = useRef(createLiveState());
  const micOnRef = useRef(false);
  const camOnRef = useRef(false);
  const bgRecordRef = useRef(bgRecord);
  const recRef = useRef<MediaRecorder | null>(null);
  const recChunks = useRef<BlobPart[]>([]);
  const recStart = useRef(0);
  const fpsRef = useRef({ frames: 0, last: 0, value: 0 });

  // ------- 리그 로드 -------
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [rig, atlas] = await Promise.all([loadRig(), loadAtlas(ATLAS_URL)]);
        if (!alive) return;
        rigRef.current = rig;
        atlasRef.current = atlas;
        setReady(true);
        // 첫인사 말풍선
        bubbleRefData.current = { text: "안녕! 나는 루나야 🌙", born: performance.now() / 1000, ttl: 7, kind: "say" };
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "루나를 불러오지 못했어요");
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // ------- 포인터 패럴랙스 -------
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const el = wrapRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      targetRef.current = {
        x: Math.max(-1, Math.min(1, nx * 1.4)) * (flipRef.current ? -1 : 1),
        y: Math.max(-1, Math.min(1, ny * 1.4)),
      };
      camTargetRef.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    };
    const onLeave = () => {
      targetRef.current = { x: 0, y: 0 };
    };
    window.addEventListener("pointermove", onMove);
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);
  useEffect(() => {
    hairRef.current = hair;
  }, [hair]);
  useEffect(() => {
    flipRef.current = flip;
  }, [flip]);
  useEffect(() => {
    sceneRef.current = scene;
  }, [scene]);
  useEffect(() => {
    autoRef.current = autoIdle;
  }, [autoIdle]);
  useEffect(() => {
    cameraRef.current = { ...cameraRef.current, zoom };
  }, [zoom]);
  useEffect(() => {
    micOnRef.current = micOn;
  }, [micOn]);
  useEffect(() => {
    camOnRef.current = camOn;
  }, [camOn]);
  useEffect(() => {
    bgRecordRef.current = bgRecord;
  }, [bgRecord]);

  const playMotion = useCallback((m: Motion) => {
    setMotion(m);
    motionRef.current = { id: m, start: performance.now() / 1000 };
  }, []);

  const say = useCallback((t: string, kind: "say" | "sing" = "say", seconds = 5) => {
    const trimmed = t.trim();
    if (!trimmed) return;
    bubbleRefData.current = { text: trimmed, born: performance.now() / 1000, ttl: seconds, kind };
    setBubbleText(trimmed);
    setChat((prev) => [{ id: Date.now() + Math.random(), text: trimmed, kind, time: Date.now() }, ...prev].slice(0, 40));
  }, []);

  // ------- 마이크 -------
  const toggleMic = useCallback(async () => {
    setMicErr("");
    if (micOn) {
      voiceRef.current.stop();
      setMicOn(false);
      return;
    }
    try {
      await voiceRef.current.start();
      setMicOn(true);
      setCamErr("");
    } catch {
      setMicErr("마이크를 켤 수 없어요. 브라우저 주소창의 권한을 허용해 주세요.");
      setMicOn(false);
    }
  }, [micOn]);

  // ------- 웹캠 -------
  const toggleCam = useCallback(async () => {
    setCamErr("");
    if (camOn) {
      faceRef.current.stop();
      setCamOn(false);
      setCamFrame(null);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    setCamOn(true);
    await faceRef.current.start(video);
    if (faceRef.current.status === "error") {
      setCamErr(faceRef.current.error || "얼굴 추적을 켤 수 없어요");
      setCamOn(false);
    }
  }, [camOn]);

  // ------- 메인 렌더 루프 -------
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const nowMs = performance.now();
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      const now = nowMs / 1000;
      const rig = rigRef.current;
      const atlas = atlasRef.current;
      const canvas = stageRef.current;
      if (!rig || !atlas || !canvas) return;
      const wrap = wrapRef.current;
      if (!wrap) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }

      // 얼굴 추적
      let face = camFrame;
      if (camOnRef.current && faceRef.current.running) {
        void faceRef.current.update(nowMs).then((f) => {
          if (f !== face) setCamFrame(f);
        });
        face = faceRef.current.frame;
        if (face) {
          targetRef.current = { x: Math.max(-1, Math.min(1, face.x)), y: Math.max(-1, Math.min(1, face.y)) };
          const autoMood = moodFromFace(face, moodRef.current);
          if (autoMood !== moodRef.current) {
            moodRef.current = autoMood;
            setMood(autoMood);
          }
          if (face.eyesClosed) blinkerRef.current.blink();
        }
      }

      // 음성
      let voice = 0;
      let pitch = 0.5;
      if (micOnRef.current) {
        const v = voiceRef.current.update();
        voice = v.level;
        pitch = v.pitch;
      }
      const clipLevel = clipRef.current.update();
      if (clipLevel > voice) {
        voice = clipLevel;
        pitch = 0.55;
      }

      blinkerRef.current.update(dt);
      const live = liveRef.current;
      stepLive(live, { targetX: targetRef.current.x, targetY: targetRef.current.y } as LiveInput, dt, now);

      // 자동 아이돌링: 가끔 머리 흔들기
      if (autoRef.current && motionRef.current.id === "idle") {
        const key = "luna-next-idle";
        const store = (live as unknown as Record<string, number>)[key];
        if (store === undefined) (live as unknown as Record<string, number>)[key] = now + 6;
        else if (now > store) {
          const pick: Motion[] = ["sway", "nod", "bounce", "excite", "spin"];
          const m = pick[Math.floor(Math.random() * pick.length)];
          motionRef.current = { id: m, start: now };
          setMotion(m);
          (live as unknown as Record<string, number>)[key] = now + 9 + Math.random() * 8;
        }
      }
      const mState = motionRef.current;
      let motionT = now - mState.start;
      const mPose = motionPose(mState.id, motionT, 1);
      if (mPose.done && mState.id !== "idle") {
        motionRef.current = { id: "idle", start: now };
        setMotion("idle");
        motionT = 0;
      }

      const viseme = visemeFor(voice, pitch);
      const pose = buildPose(rig, live, {
        input: {
          targetX: targetRef.current.x,
          targetY: targetRef.current.y,
          mood: moodRef.current,
          moodPulse: 0,
          motion: mState.id,
          motionTime: motionT,
          energy: 1,
          voice,
          pitch,
          hair: hairRef.current,
          flip: flipRef.current,
        },
        now,
        blink: blinkerRef.current.value,
        viseme,
        motion: mPose,
        breath: live.breath,
      });

      // 카메라 살짝 따라가기
      const cam = cameraRef.current;
      cam.x += (camTargetRef.current.x - 0.5) * 26 * (flipRef.current ? -1 : 1) * dt * 3 - cam.x * dt * 0.2;
      cam.y = -panY + Math.sin(now * 0.6) * 2;
      const camFrame2 = { x: cam.x, y: cam.y, zoom: cam.zoom };

      const ctx = canvas.getContext("2d");
      if (ctx) {
        const bubble = bubbleRefData.current;
        drawStage(
          {
            ctx,
            width: w,
            height: h,
            dpr,
            rig,
            atlas,
            pose,
            camera: camFrame2,
            scene: sceneRef.current,
            flip: flipRef.current,
            bubble,
            now,
            sparkle: micOnRef.current ? 0.6 + voice : 0.5,
          },
          dt
        );
      }

      // FPS
      fpsRef.current.frames++;
      if (now - fpsRef.current.last > 0.5) {
        fpsRef.current.value = Math.round(fpsRef.current.frames / (now - fpsRef.current.last));
        fpsRef.current.frames = 0;
        fpsRef.current.last = now;
        setStats((s) => (s.fps === fpsRef.current.value ? s : { ...s, fps: fpsRef.current.value }));
      }

      // 녹화 시간 표시
      if (recRef.current && recRef.current.state === "recording") {
        const secs = Math.floor((nowMs - recStart.current) / 1000);
        setRecSeconds((s) => (s === secs ? s : secs));
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [panY]);

  // ------- 화면 녹화 -------
  const startRecording = useCallback(async () => {
    const canvas = stageRef.current;
    if (!canvas || recording === "recording") return;
    const bg = bgRecordRef.current;
    // 녹화판 — 배경(선택) + 캐릭터를 합친 캔버스를 스트림으로
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const octx = out.getContext("2d");
    if (!octx) return;
    let raf = 0;
    let alive = true;
    const pump = () => {
      if (!alive) return;
      raf = requestAnimationFrame(pump);
      octx.setTransform(1, 0, 0, 1, 0, 0);
      if (bg === "green") {
        octx.fillStyle = "#00d84a";
        octx.fillRect(0, 0, out.width, out.height);
      } else {
        octx.clearRect(0, 0, out.width, out.height);
      }
      octx.drawImage(canvas, 0, 0);
    };
    pump();
    const stream = out.captureStream(30);
    // 마이크를 쓰는 중이면 목소리도 함께 녹음 (녹화 시작 전에 트랙을 붙여야 들어갑니다)
    if (micOnRef.current) {
      try {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of mic.getAudioTracks()) {
          stream.addTrack(track);
          track.addEventListener("ended", () => track.stop());
        }
      } catch {
        /* 마이크 없이 영상만 */
      }
    }
    const types = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
    const mime = types.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) || "";
    let recorder: MediaRecorder;
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 }) : new MediaRecorder(stream);
    } catch {
      cancelAnimationFrame(raf);
      alive = false;
      setCamErr("이 브라우저에서는 녹화를 지원하지 않아요.");
      return;
    }
    recChunks.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) recChunks.current.push(e.data);
    };
    recorder.onstop = () => {
      alive = false;
      cancelAnimationFrame(raf);
      const blob = new Blob(recChunks.current, { type: mime || "video/webm" });
      const url = URL.createObjectURL(blob);
      setRecUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      stream.getTracks().forEach((t) => t.stop());
      setRecording("done");
    };
    recRef.current = recorder;
    recStart.current = performance.now();
    setRecSeconds(0);
    setRecording("recording");
    recorder.start(250);
  }, [recording]);

  const stopRecording = useCallback(() => {
    recRef.current?.stop();
    recRef.current = null;
    setRecording("done");
  }, []);

  // ------- 음성 클립 재생 (노래/녹음 립싱크 테스트) -------
  const onClipFile = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    setVoiceClip(url);
    say("♪ 노래 부르는 중…", "sing", 999);
    clipRef.current.play(url, () => {
      bubbleRefData.current = null;
      setBubbleText("");
    });
  }, [say]);

  const triggerShout = useCallback((s: string) => {
    say(s, "say", 5.5);
    playMotion("bounce");
  }, [say, playMotion]);

  // ------- 단축키 (M 마이크 · C 웹캠 · R 녹화 · T 대사 · Esc 닫기) -------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if (e.key === "Escape") {
        setShowRef(false);
        if (sayInputRef.current) sayInputRef.current.blur();
        return;
      }
      if (typing) return;
      const k = e.key.toLowerCase();
      if (k === "m") {
        e.preventDefault();
        void toggleMic();
      } else if (k === "c") {
        e.preventDefault();
        void toggleCam();
      } else if (k === "r") {
        e.preventDefault();
        if (recording === "recording") stopRecording();
        else if (recording === "idle") void startRecording();
      } else if (k === "t") {
        e.preventDefault();
        setRefTab("concept");
        requestAnimationFrame(() => sayInputRef.current?.focus());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleMic, toggleCam, recording, startRecording, stopRecording]);

  const submitText = useCallback(() => {
    if (!text.trim()) return;
    // 글자 수에 따라 말풍선 시간
    const t = Math.min(10, 2.6 + text.length * 0.09);
    say(text, "say", t);
    setText("");
    playMotion("nod");
  }, [text, say, playMotion]);

  const expressions = useMemo(() => {
    if (!rigRef.current) return EXPRESSION_ORDER;
    return EXPRESSION_ORDER.filter((k) => rigRef.current!.expressions[k]);
  }, [ready]);

  return (
    <div className="luna-app">
      <header className="luna-bar">
        <div className="luna-brand">
          <span className="luna-moon">☾</span>
          <strong>Luna</strong>
          <em>Virtual YouTuber Studio</em>
        </div>
        <div className="luna-bar-actions">
          <a className="luna-link" href="./editor.html">에딧 에디터</a>
          <button type="button" className="luna-ghost" onClick={() => setShowRef((v) => !v)}>
            {showRef ? "레퍼런스 닫기" : "컨셉 아트"}
          </button>
          <button type="button" className="luna-ghost" onClick={() => setFlip((v) => !v)}>
            {flip ? "좌우 반전 켜짐" : "좌우 반전"}
          </button>
          <button type="button" className="luna-ghost" onClick={() => setShowPanel((v) => !v)}>
            {showPanel ? "패널 숨기기" : "패널 보기"}
          </button>
        </div>
      </header>

      <main className="luna-main">
        <section className="luna-stage-wrap" ref={wrapRef}>
          <canvas ref={stageRef} className="luna-stage" aria-label="루나 무대" />
          {!ready && (
            <div className="luna-loading">
              <span className="luna-spin" />
              {loadError ? loadError : "루나를 깨우는 중…"}
            </div>
          )}
          <div className="luna-stage-badge">
            <span className={recording === "recording" ? "rec-dot on" : "rec-dot"} />
            {recording === "recording" ? `REC ${formatTime(recSeconds)}` : `${stats.fps} fps`}
          </div>
          {micOn && (
            <div className="luna-stage-mic" aria-hidden>
              {Array.from({ length: 7 }).map((_, i) => (
                <i key={i} style={{ height: `${6 + Math.random() * 16}px` }} />
              ))}
            </div>
          )}
          <canvas ref={bubbleRef} className="luna-bubble-canvas" hidden />
          <video ref={videoRef} className="luna-webcam" hidden />
        </section>

        {showPanel && (
          <aside className="luna-panel">
            <div className="luna-tabs" role="tablist">
              <button className={refTab === "concept" ? "on" : ""} onClick={() => { setRefTab("concept"); setShowRef(false); }}>무대</button>
              <button className={refTab === "sheet" ? "on" : ""} onClick={() => { setRefTab("sheet"); setShowRef(true); }}>모델 시트</button>
              <button className={refTab === "profile" ? "on" : ""} onClick={() => { setRefTab("profile"); setShowRef(true); }}>프로필</button>
            </div>

            {refTab === "profile" ? (
              <div className="luna-profile">
                <div className="luna-profile-hero">
                  <img src="./vtuber/luna-concept-2.jpg" alt="루나 컨셉 아트" />
                  <div className="luna-profile-name">
                    <strong>Luna 루나</strong>
                    <span>Virtual YouTuber · Live2D 스타일 2D 모델</span>
                  </div>
                </div>
                <dl>
                  <div><dt>나이</dt><dd>19세</dd></div>
                  <div><dt>키</dt><dd>162cm</dd></div>
                  <div><dt>생일</dt><dd>11.23</dd></div>
                  <div><dt>좋아하는 것</dt><dd>게임, 음악, 밤, 냥이(고양이)</dd></div>
                  <div><dt>싫어하는 것</dt><dd>벌레, 숙제</dd></div>
                  <div><dt>인사</dt><dd>“…안녕?” / “…Good night?”</dd></div>
                  <div><dt>모델</dt><dd>2D 리그 · 34파트 · 표정 13종 · 립싱크</dd></div>
                </dl>
                <p className="luna-note">달빛 아래에서 방송하는 은발 소녀. 별빛 브로치와 검은 리본이 트레이드마크예요.</p>
              </div>
            ) : refTab === "sheet" ? (
              <div className="luna-sheet">
                <img src="./vtuber/luna-concept-1.jpg" alt="루나 모델 시트 1" />
                <img src="./vtuber/luna-concept-2.jpg" alt="루나 모델 시트 2" />
              </div>
            ) : (
              <>
                <section className="luna-card">
                  <h3>표정</h3>
                  <div className="luna-grid">
                    {expressions.map((key) => (
                      <button
                        key={key}
                        className={mood === key ? "luna-chip on" : "luna-chip"}
                        onClick={() => {
                          setMood(key as Mood);
                          blinkerRef.current.blink();
                          if (key === "surprised") playMotion("shake");
                          else if (key === "happy" || key === "joy" || key === "laugh") playMotion("bounce");
                        }}
                      >
                        {EXPRESSION_LABEL[key] ?? key}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="luna-card">
                  <h3>움직임</h3>
                  <div className="luna-grid">
                    {MOTIONS.map((m) => (
                      <button key={m.id} className={motion === m.id ? "luna-chip on" : "luna-chip"} onClick={() => playMotion(m.id)}>
                        <span aria-hidden>{m.icon}</span> {m.label}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="luna-card">
                  <h3>입력</h3>
                  <div className="luna-rows">
                    <button className={micOn ? "luna-toggle on" : "luna-toggle"} onClick={toggleMic}>
                      🎙 {micOn ? "마이크 ON · 립싱크" : "마이크로 립싱크"}
                    </button>
                    <button className={camOn ? "luna-toggle on" : "luna-toggle"} onClick={toggleCam}>
                      📷 {camOn ? "얼굴 추적 ON" : "웹캠으로 얼굴 추적"}
                    </button>
                    <label className="luna-file">
                      ♪ 노래·음성 파일로 립싱크
                      <input type="file" accept="audio/*" onChange={(e) => e.target.files?.[0] && onClipFile(e.target.files[0])} />
                    </label>
                    <button
                      className="luna-toggle"
                      onClick={() => {
                        setMirror((v) => !v);
                      }}
                    >
                      {mirror ? "🪞 거울 보기 ON" : "🪞 거울 보기 OFF"}
                    </button>
                  </div>
                  {micErr && <p className="luna-error">{micErr}</p>}
                  {camErr && <p className="luna-error">{camErr}</p>}
                  {camOn && (
                    <div className="luna-camrow">
                      <video
                        className="luna-cam"
                        autoPlay
                        playsInline
                        muted
                        ref={(el) => {
                          if (el && videoRef.current?.srcObject && el.srcObject !== videoRef.current.srcObject) {
                            el.srcObject = videoRef.current.srcObject;
                          }
                        }}
                        style={{ transform: mirror ? "scaleX(-1)" : "none" }}
                      />
                      <span>{camFrame ? "얼굴을 따라가는 중" : "얼굴을 찾는 중…"}</span>
                    </div>
                  )}
                  {voiceClip && (
                    <div className="luna-clip">
                      <audio src={voiceClip} controls className="luna-audio" />
                      <button className="luna-chip small" onClick={() => { clipRef.current.stop(); bubbleRefData.current = null; }}>
                        ■ 정지
                      </button>
                    </div>
                  )}
                </section>

                <section className="luna-card">
                  <h3>말하기</h3>
                  <div className="luna-say">
                    <input
                      ref={sayInputRef}
                      value={text}
                      placeholder="루나가 할 말을 적어 주세요"
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && submitText()}
                      maxLength={140}
                    />
                    <button onClick={submitText}>말하기</button>
                  </div>
                  <div className="luna-shouts">
                    {SHOUTS.map((s) => (
                      <button key={s} className="luna-chip small" onClick={() => triggerShout(s)}>
                        {s}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="luna-card">
                  <h3>무대</h3>
                  <div className="luna-grid two">
                    {SCENE_ORDER.map((s) => (
                      <button key={s} className={scene === s ? "luna-chip on" : "luna-chip"} onClick={() => setScene(s)}>
                        {SCENE_LABEL[s]}
                      </button>
                    ))}
                  </div>
                  <div className="luna-slider">
                    <label>
                      확대
                      <input type="range" min={0.22} max={0.9} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
                    </label>
                    <label>
                      높이
                      <input type="range" min={-120} max={220} step={1} value={panY} onChange={(e) => setPanY(Number(e.target.value))} />
                    </label>
                  </div>
                  <div className="luna-rows">
                    <label className="luna-toggle small">
                      <input type="checkbox" checked={autoIdle} onChange={(e) => setAutoIdle(e.target.checked)} /> 자동 아이돌링
                    </label>
                    <label className="luna-toggle small">
                      <input type="checkbox" checked={hair === "B"} onChange={(e) => setHair(e.target.checked ? "B" : "A")} /> 머리 스타일 B
                    </label>
                  </div>
                </section>

                <section className="luna-card">
                  <h3>녹화 · 내보내기</h3>
                  <div className="luna-rows">
                    <div className="luna-grid three">
                      {(
                        [
                          ["scene", "무대 포함"],
                          ["green", "크로마키"],
                          ["transparent", "투명"],
                        ] as const
                      ).map(([id, label]) => (
                        <button key={id} className={bgRecord === id ? "luna-chip on" : "luna-chip small"} onClick={() => setBgRecord(id)}>
                          {label}
                        </button>
                      ))}
                    </div>
                    {recording === "recording" ? (
                      <button className="luna-rec on" onClick={stopRecording}>■ 녹화 끝내기 {formatTime(recSeconds)}</button>
                    ) : (
                      <button className="luna-rec" onClick={startRecording}>
                        ● 녹화 시작 (무대 그대로)
                      </button>
                    )}
                    {recUrl && (
                      <div className="luna-result">
                        <video src={recUrl} controls playsInline />
                        <a href={recUrl} download={`luna-${Date.now()}.webm`}>다운로드</a>
                      </div>
                    )}
                    <p className="luna-note">
                      크로마키는 초록 배경으로 저장돼 방송 프로그램에서 배경을 뺄 수 있어요. 투명은 브라우저에서 투명 배경(WebM)으로 저장됩니다.
                    </p>
                  </div>
                </section>

                <section className="luna-card">
                  <h3>최근 말</h3>
                  <ul className="luna-chat">
                    {chat.length === 0 && <li className="muted">아직 말이 없어요. 인사해 보세요!</li>}
                    {chat.map((c) => (
                      <li key={c.id}>
                        <button onClick={() => say(c.text, c.kind, 6)}>
                          {c.kind === "sing" ? "♪ " : ""}
                          {c.text}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
                <p className="luna-note">마이크·웹캠은 기기 안에서만 처리되고 어디에도 저장되지 않아요. 표정·움직임·말풍선은 화면에 보이는 그대로 녹화됩니다.</p>
              </>
            )}
          </aside>
        )}

        {showRef && refTab !== "profile" && (
          <div className="luna-ref" role="dialog" aria-label="컨셉 아트">
            <button className="luna-ref-close" onClick={() => setShowRef(false)} aria-label="닫기">✕</button>
            <img src="./vtuber/luna-concept-1.jpg" alt="루나 컨셉 아트 1" onClick={() => setRefTab("sheet")} />
            <img src="./vtuber/luna-concept-2.jpg" alt="루나 컨셉 아트 2" />
          </div>
        )}
      </main>
    </div>
  );
}

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
