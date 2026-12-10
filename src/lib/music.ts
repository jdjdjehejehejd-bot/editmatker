// 저작권 걱정 없는 배경음악을 Web Audio로 직접 합성하고,
// 사용자가 고른 음악의 BPM·박자 위치·드롭 지점을 추정합니다.

import type { Mood } from "./style";

const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// 마디마다 하나의 화음 (A 단조 계열)
const PROGRESSIONS: Record<Mood, { bass: number; chord: number[] }[]> = {
  natural: [
    { bass: 36, chord: [60, 64, 67] },
    { bass: 33, chord: [57, 60, 64] },
    { bass: 29, chord: [53, 57, 60] },
    { bass: 31, chord: [55, 59, 62] },
  ],
  hype: [
    { bass: 33, chord: [57, 60, 64] },
    { bass: 33, chord: [57, 60, 64] },
    { bass: 29, chord: [53, 57, 60] },
    { bass: 28, chord: [52, 56, 59] },
  ],
  cinematic: [
    { bass: 33, chord: [57, 60, 64] },
    { bass: 29, chord: [53, 57, 60] },
    { bass: 36, chord: [55, 60, 64] },
    { bass: 31, chord: [55, 59, 62] },
  ],
  emotional: [
    { bass: 41, chord: [57, 60, 65] },
    { bass: 36, chord: [55, 60, 64] },
    { bass: 43, chord: [55, 59, 62] },
    { bass: 45, chord: [57, 60, 64] },
  ],
  retro: [
    { bass: 33, chord: [57, 60, 64] },
    { bass: 31, chord: [55, 59, 62] },
    { bass: 29, chord: [53, 57, 60] },
    { bass: 31, chord: [55, 59, 62] },
  ],
};

interface Pattern {
  kick: number[];
  snare: number[];
  hats: number[];
  /** 베이스: 16분음표 위치 */
  bass: number[];
  /** 아르페지오 위치 */
  arp: number[];
}

const PATTERNS: Record<Mood, Pattern> = {
  natural: { kick: [0, 8], snare: [4, 12], hats: [2, 6, 10, 14], bass: [0, 8], arp: [0, 4, 8, 12] },
  hype: { kick: [0, 7, 10], snare: [8], hats: [0, 2, 4, 6, 8, 10, 12, 14], bass: [0, 7, 10], arp: [] },
  cinematic: { kick: [0, 8], snare: [8], hats: [], bass: [0], arp: [0, 2, 4, 6, 8, 10, 12, 14] },
  emotional: { kick: [0, 10], snare: [8], hats: [2, 6, 10, 14], bass: [0, 8], arp: [0, 2, 4, 6, 8, 10, 12, 14] },
  retro: { kick: [0, 4, 8, 12], snare: [4, 12], hats: [2, 6, 10, 14], bass: [0, 2, 4, 6, 8, 10, 12, 14], arp: [0, 3, 6, 8, 11, 14] },
};

/** 씨앗(seed)으로 정해지는 난수 — 같은 씨앗이면 같은 곡(테스트·다시 듣기), 다르면 다른 곡 */
export function seededRandom(seed: number): () => number {
  let a = Math.floor(seed * 2 ** 32) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 분위기는 그대로 두고 곡마다 바뀌는 것: 조(키), 화음 순서, 드럼 무늬, 아르페지오 위치, 멜로디 */
export interface Variation {
  /** 반음 단위로 조 옮기기 */
  transpose: number;
  /** 화음 진행을 몇 마디 밀어서 시작할지 */
  rotate: number;
  /** 두 화음 자리를 바꿀지 */
  swap: boolean;
  kick: number[];
  hats: number[];
  arp: number[];
  /** 드롭에서 마디마다 되풀이할 멜로디(8분음표 8개, 화음 안 음의 순번, -1은 쉼) */
  motif: number[];
}

const KICK_VARIANTS: Record<Mood, number[][]> = {
  natural: [[0, 8], [0, 8, 12], [0, 6, 8]],
  hype: [[0, 7, 10], [0, 6, 10], [0, 3, 10], [0, 7, 9, 14]],
  cinematic: [[0, 8], [0, 10], [0, 6, 8]],
  emotional: [[0, 10], [0, 8], [0, 6]],
  retro: [[0, 4, 8, 12], [0, 4, 8, 12], [0, 6, 8, 12]],
};
const HAT_VARIANTS: number[][] = [
  [0, 2, 4, 6, 8, 10, 12, 14],
  [2, 6, 10, 14],
  [0, 2, 3, 6, 8, 10, 11, 14],
  [1, 3, 5, 7, 9, 11, 13, 15],
];
const ARP_VARIANTS: number[][] = [
  [0, 2, 4, 6, 8, 10, 12, 14],
  [0, 3, 6, 8, 11, 14],
  [0, 4, 6, 10, 12],
  [0, 2, 6, 8, 10, 14],
];

/** 씨앗으로 이번 곡의 변화를 고릅니다. seed가 없으면 예전과 같은 곡(변화 없음). */
export function pickVariation(mood: Mood, seed?: number): Variation {
  const base = PATTERNS[mood];
  if (seed === undefined) return { transpose: 0, rotate: 0, swap: false, kick: base.kick, hats: base.hats, arp: base.arp, motif: [] };
  const random = seededRandom(seed);
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length) % list.length];
  return {
    transpose: pick([-3, -2, 0, 2, 3, 5]),
    rotate: Math.floor(random() * 4),
    swap: random() < 0.4,
    kick: pick(KICK_VARIANTS[mood]),
    // 자연스러운 기본은 성긴 리듬으로 유지하고, 다른 분위기만 더 바쁜 변주를 씁니다.
    hats: mood === "natural" ? pick([[2, 6, 10, 14], [4, 12]]) : base.hats.length ? pick(HAT_VARIANTS) : [],
    arp: mood === "natural" ? pick([[0, 8], [0, 4, 8, 12]]) : base.arp.length ? pick(ARP_VARIANTS) : [],
    motif: Array.from({ length: 8 }, () => (random() < (mood === "natural" ? 0.58 : 0.3) ? -1 : Math.floor(random() * 3))),
  };
}

/** 변화를 적용한 화음 진행 */
export function variedProgression(mood: Mood, variation: Variation): { bass: number; chord: number[] }[] {
  const list = PROGRESSIONS[mood].map(c => ({ bass: c.bass + variation.transpose, chord: c.chord.map(n => n + variation.transpose) }));
  const rotated = list.map((_, i) => list[(i + variation.rotate) % list.length]);
  if (variation.swap) [rotated[1], rotated[2]] = [rotated[2], rotated[1]];
  return rotated;
}

export interface MusicOptions {
  mood: Mood;
  bpm: number;
  /** 음악 전체 길이(초) — 크레딧 포함 */
  duration: number;
  /** 드롭 시작(초) */
  dropAt: number;
  /** 아웃트로 시작(초) */
  outroAt: number;
  sampleRate?: number;
  /** 곡마다 다르게(조·화음 순서·드럼·멜로디). 없으면 분위기마다 늘 같은 곡 */
  seed?: number;
}

export async function synthesizeMusic(options: MusicOptions): Promise<AudioBuffer> {
  const sampleRate = options.sampleRate ?? 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil(options.duration * sampleRate), sampleRate);
  const { mood, bpm } = options;
  const step = 60 / bpm / 4;
  const barLength = step * 16;

  const master = ctx.createGain();
  master.gain.value = 0.8;
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.ratio.value = 4;
  master.connect(compressor).connect(ctx.destination);
  // 끝부분 페이드아웃
  master.gain.setValueAtTime(0.8, Math.max(0, options.duration - 2.5));
  master.gain.linearRampToValueAtTime(0, options.duration);

  const noise = ctx.createBuffer(1, sampleRate, sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const env = (node: AudioParam, t: number, peak: number, attack: number, decay: number) => {
    node.setValueAtTime(0.0001, t);
    node.exponentialRampToValueAtTime(peak, t + attack);
    node.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  };

  const noiseHit = (t: number, gain: number, decay: number, type: BiquadFilterType, freq: number) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = ctx.createGain();
    env(g.gain, t, gain, 0.002, decay);
    src.connect(filter).connect(g).connect(master);
    src.start(t, Math.random() * 0.5, decay + 0.05);
  };

  const kick = (t: number, gain = 1) => {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(mood === "cinematic" ? 110 : mood === "natural" ? 125 : 150, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    const g = ctx.createGain();
    env(g.gain, t, gain, 0.003, mood === "cinematic" ? 0.7 : mood === "natural" ? 0.3 : 0.38);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + 0.8);
  };

  const snare = (t: number, gain = 0.5) => {
    noiseHit(t, gain, mood === "emotional" ? 0.08 : mood === "natural" ? 0.1 : 0.18, "highpass", 1400);
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    const g = ctx.createGain();
    env(g.gain, t, gain * 0.6, 0.002, 0.1);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + 0.2);
  };

  const tone = (t: number, freq: number, length: number, gain: number, type: OscillatorType, cutoff: number, detune = 0) => {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, length / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    filter.connect(g).connect(master);
    for (const d of detune ? [-detune, detune] : [0]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = d;
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + length + 0.05);
    }
  };

  const pad = (t: number, notes: number[], length: number, gain: number) => {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = mood === "retro" ? 2200 : mood === "natural" ? 1100 : 1400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.4, length / 3));
    g.gain.setValueAtTime(gain, t + length - 0.15);
    g.gain.linearRampToValueAtTime(0.0001, t + length);
    filter.connect(g).connect(master);
    for (const note of notes) {
      for (const d of mood === "natural" ? [-3, 3] : [-9, 9]) {
        const osc = ctx.createOscillator();
        osc.type = mood === "natural" ? "triangle" : "sawtooth";
        osc.frequency.value = midiToHz(note);
        osc.detune.value = d;
        osc.connect(filter);
        osc.start(t);
        osc.stop(t + length + 0.05);
      }
    }
  };

  const riser = (start: number, end: number) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 2;
    filter.frequency.setValueAtTime(300, start);
    filter.frequency.exponentialRampToValueAtTime(7000, end);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(0.35, end - 0.02);
    g.gain.linearRampToValueAtTime(0, end);
    src.connect(filter).connect(g).connect(master);
    src.start(start);
    src.stop(end);
  };

  const variation = pickVariation(mood, options.seed);
  const pattern = { ...PATTERNS[mood], kick: variation.kick, hats: variation.hats, arp: variation.arp };
  const progression = variedProgression(mood, variation);
  const musicEnd = options.duration - 0.5;
  const bars = Math.ceil(musicEnd / barLength);

  for (let bar = 0; bar < bars; bar++) {
    const barStart = bar * barLength;
    if (barStart >= musicEnd) break;
    const chord = progression[bar % progression.length];
    const section = barStart < options.dropAt - 1e-3 ? "intro" : barStart < options.outroAt - 1e-3 ? "drop" : "outro";
    const length = Math.min(barLength, musicEnd - barStart);
    pad(barStart, section === "drop" ? chord.chord : chord.chord.map(n => n - 12), length, section === "drop" ? 0.05 : 0.07);

    for (let s = 0; s < 16; s++) {
      const t = barStart + s * step;
      if (t >= musicEnd) break;
      const lastIntroBar = section === "intro" && barStart + barLength >= options.dropAt - 1e-3;
      if (section === "drop") {
        if (pattern.kick.includes(s)) kick(t, mood === "natural" ? 0.7 : 1);
        if (pattern.snare.includes(s)) snare(t, mood === "natural" ? 0.3 : 0.5);
        if (pattern.hats.includes(s)) noiseHit(t, mood === "natural" ? 0.045 : s % 4 === 2 ? 0.16 : 0.1, 0.04, "highpass", 8000);
        // 하이프: 네 마디마다 하이햇 롤
        if (mood === "hype" && bar % 4 === 3 && s >= 12) noiseHit(t + step / 2, 0.1, 0.03, "highpass", 8000);
        if (pattern.bass.includes(s)) {
          const octave = mood === "retro" && s % 4 === 2 ? 12 : 0;
          const bassLength = mood === "hype" ? step * 3 : mood === "retro" ? step * 0.9 : step * 7;
          const bassGain = mood === "hype" ? 0.5 : mood === "natural" ? 0.16 : 0.28;
          const bassType = mood === "hype" || mood === "natural" ? "sine" : "sawtooth";
          tone(t, midiToHz(chord.bass + 12 + octave), bassLength, bassGain, bassType, mood === "hype" ? 900 : 500);
        }
        if (pattern.arp.includes(s)) {
          const note = chord.chord[(s / 2) % chord.chord.length | 0] + (mood === "emotional" || mood === "natural" ? 12 : 0);
          tone(t, midiToHz(note), step * 1.8, mood === "emotional" ? 0.09 : mood === "natural" ? 0.04 : 0.06, mood === "emotional" || mood === "natural" ? "triangle" : "square", 3000, 6);
        }
        if (mood === "cinematic" && [3, 6, 11, 14].includes(s)) kick(t, 0.35);
        // 곡마다 다른 짧은 멜로디(마디마다 되풀이, 8분음표 8개 — 화음이 바뀌면 음도 따라 바뀜)
        if (variation.motif.length && s % 2 === 0) {
          const index = variation.motif[s / 2];
          if (index >= 0) tone(t, midiToHz(chord.chord[index] + 12), step * 1.6, mood === "emotional" ? 0.06 : mood === "natural" ? 0.025 : 0.045, mood === "retro" ? "square" : "triangle", 2800, 6);
        }
      } else if (section === "intro") {
        // 인트로: 화음과 가벼운 리듬만
        if ((mood === "emotional" || mood === "natural") && pattern.arp.includes(s)) tone(t, midiToHz(chord.chord[(s / 2) % 3 | 0] + 12), step * 2, mood === "natural" ? 0.035 : 0.07, "triangle", 2500);
        if (mood !== "emotional" && mood !== "natural" && s % 4 === 0 && bar > 0) noiseHit(t, 0.05, 0.03, "highpass", 9000);
        if (lastIntroBar && mood !== "emotional" && mood !== "natural" && s >= 8) snare(t, 0.12 + (s - 8) * 0.04);
      } else if (s === 0) {
        tone(t, midiToHz(chord.bass + 12), barLength, 0.25, "sine", 400);
      }
    }
  }

  // 강한 라이저와 임팩트 음은 스타일 무드에만 넣고, 기본 자연스러운 편집은 매끄럽게 이어갑니다.
  if (mood !== "natural") {
    if (options.dropAt > barLength / 2) riser(Math.max(0, options.dropAt - barLength), options.dropAt);
    kick(options.dropAt, 1.2);
    noiseHit(options.dropAt, 0.4, 1.4, "highpass", 3000);
    if (options.outroAt < musicEnd) {
      kick(options.outroAt, 1);
      noiseHit(options.outroAt, 0.3, 2, "highpass", 4000);
    }
  }

  return ctx.startRendering();
}

// ---------------------------------------------------------------------------
// 사용자 음악 분석

export interface TempoInfo {
  bpm: number;
  firstBeat: number;
  dropTime: number;
}

/** 모노 신호에서 BPM, 첫 박 위치, 가장 크게 터지는 지점(드롭)을 추정합니다. */
export function analyzeTempo(samples: Float32Array, sampleRate: number): TempoInfo {
  const hop = 512;
  const frames = Math.floor(samples.length / hop);
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) sum += samples[i] * samples[i];
    energy[f] = Math.log(1e-6 + sum / hop);
  }
  const onset = new Float32Array(frames);
  for (let f = 1; f < frames; f++) onset[f] = Math.max(0, energy[f] - energy[f - 1]);

  const frameRate = sampleRate / hop;
  const minLag = Math.floor((frameRate * 60) / 180);
  const maxLag = Math.ceil((frameRate * 60) / 70);
  let bestLag = Math.round((frameRate * 60) / 120);
  let bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let f = lag; f < frames; f++) sum += onset[f] * onset[f - lag];
    const bpm = (frameRate * 60) / lag;
    // 사람이 느끼는 템포(100~130)를 약간 선호합니다.
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.6) ** 2);
    const score = (sum / (frames - lag)) * prior;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }
  // 정수 지연 주변에서 주기와 위상을 함께 세밀하게 맞춥니다 (빗살 필터).
  const peakAt = (f: number) => {
    const i = Math.round(f);
    return Math.max(onset[i - 1] ?? 0, onset[i] ?? 0, onset[i + 1] ?? 0);
  };
  let period = bestLag;
  let bestPhase = 0;
  let combScore = -Infinity;
  for (let p = bestLag - 1; p <= bestLag + 1; p += 0.02) {
    for (let phase = 0; phase < p; phase++) {
      let sum = 0;
      for (let f = phase; f < frames; f += p) sum += peakAt(f);
      if (sum > combScore) {
        combScore = sum;
        period = p;
        bestPhase = phase;
      }
    }
  }
  const bpm = Math.round(((frameRate * 60) / period) * 10) / 10;
  const firstBeat = bestPhase / frameRate;

  // 2초 단위 RMS가 가장 크게 뛰어오르는 지점을 드롭으로 봅니다.
  const windowFrames = Math.max(1, Math.round(frameRate * 2));
  const rms: number[] = [];
  for (let f = 0; f + windowFrames <= frames; f += windowFrames) {
    let sum = 0;
    for (let i = f; i < f + windowFrames; i++) sum += Math.exp(energy[i]);
    rms.push(Math.sqrt(sum / windowFrames));
  }
  let dropIndex = 0;
  let jump = -Infinity;
  for (let i = Math.max(1, Math.floor(rms.length * 0.1)); i < rms.length; i++) {
    const delta = rms[i] - rms[i - 1];
    if (delta > jump) {
      jump = delta;
      dropIndex = i;
    }
  }
  return { bpm, firstBeat, dropTime: dropIndex * 2 };
}

/** 사용자 음악 파일을 디코딩하고, 드롭이 편집의 앞쪽 1/4쯤 오도록 잘라냅니다. */
export async function prepareUserMusic(file: File, totalSeconds: number) {
  const ctx = new OfflineAudioContext(2, 44100, 44100);
  const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
  const mono = new Float32Array(decoded.length);
  for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
    const channel = decoded.getChannelData(ch);
    for (let i = 0; i < channel.length; i++) mono[i] += channel[i] / decoded.numberOfChannels;
  }
  const tempo = analyzeTempo(mono, decoded.sampleRate);
  const beat = 60 / tempo.bpm;
  let start = Math.max(0, tempo.dropTime - totalSeconds * 0.25);
  // 시작점을 박자 격자에 맞춥니다.
  start = tempo.firstBeat + Math.max(0, Math.round((start - tempo.firstBeat) / beat)) * beat;
  if (start + totalSeconds > decoded.duration) start = Math.max(0, decoded.duration - totalSeconds);
  const beatOffset = (((tempo.firstBeat - start) % beat) + beat) % beat;
  return {
    buffer: decoded,
    offset: start,
    bpm: tempo.bpm,
    beatOffset,
    dropAt: Math.max(0, tempo.dropTime - start),
  };
}
