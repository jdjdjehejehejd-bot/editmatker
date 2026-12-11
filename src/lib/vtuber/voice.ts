/**
 * 마이크 립싱크 — 소리 크기(0~1)와 높낮이(0~1)를 뽑아냅니다.
 * 브라우저에서만 동작하고, 마이크를 끄면 아무것도 보내지 않습니다.
 */

export interface VoiceFrame {
  level: number; // 소리 크기 0~1
  pitch: number; // 0(낮음)~1(높음)
}

export class VoiceMeter {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private stream: MediaStream | null = null;
  private data: Float32Array<ArrayBuffer> | null = null;
  private history: number[] = [];
  private lastPitch = 0.5;
  level = 0;
  pitch = 0.5;

  get active() {
    return !!this.analyser;
  }

  async start(): Promise<void> {
    if (this.analyser) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    this.stream = stream;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    await ctx.resume();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.55;
    source.connect(analyser);
    this.ctx = ctx;
    this.source = source;
    this.analyser = analyser;
    this.data = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
  }

  stop() {
    this.source?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.ctx = null;
    this.analyser = null;
    this.source = null;
    this.stream = null;
    this.data = null;
    this.level = 0;
  }

  /** RMS 기반 음성 크기 + 제로크로싱 기반 거친 음높이 추정 */
  update(): VoiceFrame {
    if (!this.analyser || !this.data) return { level: 0, pitch: this.pitch };
    this.analyser.getFloatTimeDomainData(this.data);
    let sum = 0;
    let zc = 0;
    let prev = this.data[0];
    for (let i = 0; i < this.data.length; i++) {
      const v = this.data[i];
      sum += v * v;
      if ((v >= 0 && prev < 0) || (v < 0 && prev >= 0)) zc++;
      prev = v;
    }
    const rms = Math.sqrt(sum / this.data.length);
    // 말소리는 대략 0.01~0.25 RMS
    const level = Math.max(0, Math.min(1, (rms - 0.008) * 6.5));
    let pitch = this.lastPitch;
    if (level > 0.05) {
      const kw = zc / 2 / (2048 / 44100);
      const norm = Math.max(0, Math.min(1, (kw - 90) / 260));
      pitch = norm;
      this.lastPitch = norm;
    }
    this.history.push(level);
    if (this.history.length > 6) this.history.shift();
    const smooth = this.history.reduce((a, b) => a + b, 0) / this.history.length;
    this.level = smooth;
    this.pitch = pitch;
    return { level: smooth, pitch };
  }
}

/** 오디오 파일 재생 + 립싱크용 분석 (음성 메시지/노래 재생용) */
export class ClipMeter {
  private el: HTMLAudioElement | null = null;
  private nodes: { ctx: AudioContext; analyser: AnalyserNode; src: MediaElementAudioSourceNode } | null = null;
  private data: Float32Array<ArrayBuffer> | null = null;
  level = 0;
  playing = false;

  play(url: string, onEnded?: () => void) {
    this.stop();
    const el = new Audio(url);
    el.crossOrigin = "anonymous";
    el.onended = () => {
      this.playing = false;
      this.level = 0;
      onEnded?.();
    };
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    const src = ctx.createMediaElementSource(el);
    src.connect(analyser);
    analyser.connect(ctx.destination);
    this.el = el;
    this.nodes = { ctx, analyser, src };
    this.data = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
    this.playing = true;
    void ctx.resume().then(() => el.play());
  }

  stop() {
    this.el?.pause();
    this.nodes?.src.disconnect();
    void this.nodes?.ctx.close();
    this.el = null;
    this.nodes = null;
    this.data = null;
    this.playing = false;
    this.level = 0;
  }

  update(): number {
    if (!this.nodes || !this.data) return 0;
    this.nodes.analyser.getFloatTimeDomainData(this.data);
    let sum = 0;
    for (let i = 0; i < this.data.length; i++) sum += this.data[i] * this.data[i];
    const rms = Math.sqrt(sum / this.data.length);
    this.level = Math.max(this.level * 0.75, Math.min(1, rms * 5.5));
    return this.level;
  }
}
