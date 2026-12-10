import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import { FRAMING_LABEL, type Framing } from "./lib/framing";
import { preloadVision, topicFromFileNames } from "./lib/vision";
import { isOutdated, OUTDATED_MESSAGE, saveDraft, takeDraft } from "./lib/version";
import { UPLOAD_WEIGHTS, uploadKey, uploadShares } from "./lib/uploads";
import { sanitizeOverlay, DEFAULT_OVERLAY, MAX_TEXT_LENGTH, MAX_TEXTS, newText, TEXT_POSITION_LABEL, TEXT_SIZE_LABEL, type OverlaySettings, type TextOverlay, type TextPosition, type TextSize } from "./lib/overlay";
import { MAX_UPLOADS, runPipeline, type LoadedSource, type PipelineResult, type QueryGroup, type StepId } from "./lib/pipeline";
import { ASPECT_SIZE, renderEdit, type Aspect } from "./lib/render";
import type { EditPlan } from "./lib/plan";
import { canShareFile, isMobile, keepScreenOn, LIMITS, unlockAudio } from "./lib/device";
import { detectHelper, PUBLIC_MEDIA_HELPER, rememberedHelper, type HelperStatus } from "./lib/social";
import { loadStockKeys, saveStockKeys, type StockKeys } from "./lib/stock";
import { checkUserInput, isNsfwRequested, isTextAllowed } from "./lib/moderation";
import { BUILTIN_PRESETS, loadPresets, matchesPreset, savePresets, upsertPreset, type Preset, type PresetSettings } from "./lib/presets";
import { parseTopicInput, type TopicSpec } from "./lib/topic";
import { describeProfile } from "./lib/learn";
import { MAX_PUBLIC_VIDEO_URLS, normalizePublicVideoUrl, SEARCH_SITES, type LicenseMode, type SearchSite, type SourceVideo } from "./lib/sources";
import { MAX_SITE_URLS, normalizeWebsiteUrl } from "./lib/websites";
import {
  applyOverrides,
  EFFECT_LABEL,
  GRADE_LABEL,
  MOOD_LABEL,
  MUSIC_STYLE_LABEL,
  PACE_LABEL,
  parseStyle,
  TRANSITION_LABEL,
  type Effect,
  type EditStyle,
  type Grade,
  type Mood,
  type MusicStyle,
  type Pace,
  type StyleOverrides,
  type TransitionStyle,
} from "./lib/style";

const STEPS: { id: StepId; label: string }[] = [
  { id: "topic", label: "주제 해석" },
  { id: "search", label: "관련 영상 검색" },
  { id: "learn", label: "참고 에딧 학습" },
  { id: "download", label: "영상 가져오기" },
  { id: "analyze", label: "하이라이트 분석" },
  { id: "plan", label: "비트 편집 구성" },
  { id: "render", label: "렌더링" },
];


const SOURCE_COLORS = ["#ff7a59", "#4cc2ff", "#7ee08a", "#ffd166", "#b98cff", "#ff7ab8"];

type PanelTab = "source" | "style" | "text" | "music" | "settings";
const TABS: { id: PanelTab; label: string }[] = [
  { id: "source", label: "만들기" },
  { id: "style", label: "스타일" },
  { id: "text", label: "자막·글자" },
  { id: "music", label: "음악" },
  { id: "settings", label: "고급" },
];

const SECTION_LABEL = { intro: "인트로", drop: "드롭", outro: "아웃트로" } as const;

type Status = "idle" | "running" | "done" | "error";

/** 만들기를 누른 순간의 입력 — 만드는 도중에 입력을 바꿔도 게시물 설명·화면 비율은 이 값을 따릅니다. */
interface RunSnapshot {
  specs: TopicSpec[];
  style: EditStyle;
  aspect: Aspect;
  hasMusic: boolean;
  musicStyle: MusicStyle;
}

export default function App() {
  const [topic, setTopic] = useState("");
  const [features, setFeatures] = useState("");
  // 입력칸을 직접 읽기 위한 참조 — 한글을 조합 중인 채로(삼성 키보드 등) 버튼을 누르면 입력값이 아직 상태에 안 들어와 있을 수 있어서
  const topicRef = useRef<HTMLInputElement>(null);
  const featuresRef = useRef<HTMLTextAreaElement>(null);
  /** 만들기를 눌렀는데 시작할 수 없을 때 버튼 아래에 보여 줄 이유 */
  const [startHint, setStartHint] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(30);
  const [aspect, setAspect] = useState<Aspect>("9:16");
  const [sourceCount, setSourceCount] = useState(LIMITS.defaultSources);
  const [searchSite, setSearchSite] = useState<SearchSite>("auto");
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [learnOnline, setLearnOnline] = useState(false);
  const [musicStyle, setMusicStyle] = useState<MusicStyle>("auto");
  const [freeMusic, setFreeMusic] = useState(false);
  const [overrides, setOverrides] = useState<StyleOverrides>({});
  const [referenceFiles, setReferenceFiles] = useState<File[]>([]);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [videoUrlsText, setVideoUrlsText] = useState("");
  const videoUrlsRef = useRef<HTMLTextAreaElement>(null);
  const pastedVideoUrlCount = videoUrlsText.trim().split(/\s+/).filter(Boolean).length;
  const [siteUrlsText, setSiteUrlsText] = useState("");
  const siteUrlsRef = useRef<HTMLTextAreaElement>(null);
  const pastedSiteUrlCount = siteUrlsText.split(/\r?\n/).map(value => value.trim()).filter(Boolean).length;
  // 올린 파일마다 가중치 (파일 이름·크기로 기억해서, 다시 골라도 유지)
  const [uploadWeights, setUploadWeights] = useState<Record<string, number>>({});
  const weightOf = (file: File) => uploadWeights[uploadKey(file)] ?? 1;
  const [uploadsOnly, setUploadsOnly] = useState(false);
  const [overlay, setOverlay] = useState<OverlaySettings>(DEFAULT_OVERLAY);
  const [framing, setFraming] = useState<Framing>("auto");
  const patchOverlay = (patch: Partial<OverlaySettings>) => setOverlay(current => ({ ...current, ...patch }));
  const patchText = (index: number, patch: Partial<TextOverlay>) => setOverlay(current => ({ ...current, texts: current.texts.map((t, i) => (i === index ? { ...t, ...patch } : t)) }));
  // 주제가 비어 있어도 특징·분위기에 내용이 있으면 거기서 주제를 골라 만듭니다.
  const canStart = Boolean(topic.trim() || uploadFiles.length || videoUrlsText.trim() || siteUrlsText.trim() || features.trim());
  // 주제를 비우고 영상을 올렸으면 주제를 고를 때 쓸 모델을 미리 받아 둡니다(파일 이름으로 정해지면 받지 않음).
  // 주제를 비우고 올리면 비슷한 주제를 골라 섞으므로(고르면), 비율 안내도 그걸 가정합니다.
  const needsTopicGuess = !topic.trim() && uploadFiles.length > 0;
  const needsVision = !topic.trim() && uploadFiles.length > 0 && !topicFromFileNames(uploadFiles.map(file => file.name));
  useEffect(() => {
    if (needsVision) preloadVision();
  }, [needsVision]);
  const [licenseMode, setLicenseMode] = useState<LicenseMode>("any");
  const [stockKeys, setStockKeys] = useState<StockKeys>(() => loadStockKeys());
  const updateStockKey = (provider: keyof StockKeys, value: string) =>
    setStockKeys(current => {
      const next = { ...current, [provider]: value };
      saveStockKeys(next);
      return next;
    });
  const [presets, setPresets] = useState<Preset[]>(() => loadPresets());
  const [run, setRun] = useState<RunSnapshot | null>(null);

  const [status, setStatus] = useState<Status>("idle");
  const [step, setStepNow] = useState<{ id: StepId; detail: string; ratio?: number } | null>(null);
  // 속도: 진행률은 초당 수십 번 바뀌므로 화면 갱신을 0.1초에 한 번으로 묶습니다(단계가 바뀌면 바로 반영).
  const pendingStep = useRef<{ id: StepId; detail: string; ratio?: number } | null>(null);
  const stepTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shownStepId = useRef<StepId | null>(null);
  const setStep = useCallback((next: { id: StepId; detail: string; ratio?: number } | null) => {
    pendingStep.current = next;
    const flush = () => {
      stepTimer.current = null;
      shownStepId.current = pendingStep.current?.id ?? null;
      setStepNow(pendingStep.current);
    };
    if (!next || next.id !== shownStepId.current) {
      if (stepTimer.current) clearTimeout(stepTimer.current);
      flush();
    } else if (!stepTimer.current) {
      stepTimer.current = setTimeout(flush, 100);
    }
  }, []);
  useEffect(() => () => void (stepTimer.current && clearTimeout(stepTimer.current)), []);
  const [error, setError] = useState<string | null>(null);
  /** 이 페이지를 연 뒤 새 버전이 배포됨 — 필요한 파일을 받지 못하므로 새로고침을 권합니다 */
  const [outdated, setOutdated] = useState(false);
  const [candidates, setCandidates] = useState<SourceVideo[]>([]);
  const [queries, setQueries] = useState<QueryGroup[]>([]);
  const [loaded, setLoaded] = useState<LoadedSource[]>([]);
  const [skipped, setSkipped] = useState<{ title: string; reason: string }[]>([]);
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [output, setOutput] = useState<{ url: string; ext: string; file: File } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const sourcesRef = useRef<HTMLElement>(null);
  /** 왼쪽 패널에서 보고 있는 탭 */
  const [tab, setTab] = useState<PanelTab>("source");
  const abortRef = useRef<AbortController | null>(null);
  // 특징 문장에서 자동으로 읽은 스타일 + 직접 설정한 항목
  const autoStyle = useMemo(() => parseStyle(features), [features]);
  // 고른 분위기로 읽은 자동 값 (자동 칸의 안내에 씀) — 분위기를 안 골랐으면 autoStyle과 같으므로 다시 계산하지 않습니다.
  const moodStyle = useMemo(() => (overrides.mood ? parseStyle(features, { mood: overrides.mood }) : autoStyle), [features, overrides.mood, autoStyle]);
  const preview = useMemo(() => applyOverrides(moodStyle, overrides), [moodStyle, overrides]);
  const hasOverrides = Object.keys(overrides).length > 0;
  const setOverride = <K extends keyof StyleOverrides>(key: K, value: StyleOverrides[K] | undefined) =>
    setOverrides(current => {
      const next = { ...current };
      if (value === undefined) delete next[key];
      else next[key] = value;
      return next;
    });
  const toggleEffect = (effect: Effect) =>
    setOverrides(current => {
      const effects = { ...current.effects, [effect]: !preview.effects.has(effect) };
      return { ...current, effects };
    });
  const topicSpecs = useMemo(() => parseTopicInput(topic), [topic]);
  // 검열: 직접 쓴 제목·텍스트도 주제와 같은 기준으로 봅니다.
  const overlayText = [overlay.title, overlay.subtitle, ...overlay.texts.map(t => t.text)].join("\n");
  const blockedInput = useMemo(() => checkUserInput([topic, overlayText].join("\n"), features), [topic, overlayText, features]);
  const nsfwMode = useMemo(() => isNsfwRequested(features), [features]);
  const topicWeightSum = topicSpecs.reduce((sum, spec) => sum + spec.weight, 0) || 1;
  const currentSettings: PresetSettings = { topic, features, seconds, aspect, sourceCount, licenseMode, musicStyle, freeMusic, style: overrides, overlay, framing };
  // 만들기를 시작한 뒤로는 그때의 입력(run)을 보여 주고, 아직 만든 적이 없으면 지금 입력을 미리 보여 줍니다.
  const shown: RunSnapshot = status === "idle" && !run ? { specs: topicSpecs, style: preview, aspect, hasMusic: Boolean(musicFile), musicStyle } : run!;
  const [width, height] = ASPECT_SIZE[shown.aspect];

  const savePreset = () => {
    if (!topic.trim()) return;
    const suggested = topicSpecs.map(spec => spec.term).join(" · ").slice(0, 24);
    const name = typeof window.prompt === "function" ? window.prompt("프리셋 이름", suggested) : suggested;
    if (!name?.trim()) return;
    setPresets(list => {
      const next = upsertPreset(list, name, currentSettings);
      savePresets(next);
      return next;
    });
  };
  const removePreset = (id: string) =>
    setPresets(list => {
      const next = list.filter(p => p.id !== id);
      savePresets(next);
      return next;
    });
  const applyPreset = (preset: Preset) => {
    setTopic(preset.topic);
    setFeatures(preset.features);
    setSeconds(preset.seconds);
    setAspect(preset.aspect);
    setSourceCount(Math.min(preset.sourceCount, LIMITS.maxSources));
    setLicenseMode(preset.licenseMode);
    setMusicStyle(preset.musicStyle ?? "auto");
    setFreeMusic(preset.freeMusic ?? false);
    setOverrides(preset.style ?? {});
    setOverlay(preset.overlay ?? DEFAULT_OVERLAY);
    setFraming(preset.framing ?? "auto");
  };

  const [helper, setHelper] = useState<HelperStatus>({ base: null, ytDlp: null });
  const [checkingHelper, setCheckingHelper] = useState(false);
  const [helperMissing, setHelperMissing] = useState(false);

  /** manual: "YouTube 연결"을 직접 눌렀을 때만 못 찾았다는 안내를 보여 줍니다(자동 확인 실패는 조용히). */
  const connectHelper = async (manual = false) => {
    setCheckingHelper(true);
    const status = await detectHelper();
    setHelper(status);
    setHelperMissing(manual && !status.base);
    setCheckingHelper(false);
    return status;
  };

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    if (rememberedHelper()) void connectHelper();
  }, []);

  const reset = () => {
    loaded.forEach(s => URL.revokeObjectURL(s.url));
    if (output) URL.revokeObjectURL(output.url);
    setCandidates([]);
    setQueries([]);
    setLoaded([]);
    setSkipped([]);
    setResult(null);
    setOutput(null);
    setError(null);
  };

  const start = async () => {
    if (status === "running") return;
    // 화면에 실제로 적혀 있는 글자를 기준으로 합니다(입력값이 상태에 늦게 들어오는 키보드 대비).
    const typedTopic = (topicRef.current?.value ?? topic).trim();
    const typedFeatures = featuresRef.current?.value ?? features;
    const typedVideoUrlsText = videoUrlsRef.current?.value ?? videoUrlsText;
    const typedSiteUrlsText = siteUrlsRef.current?.value ?? siteUrlsText;
    const requestedVideoUrls = [...new Set(typedVideoUrlsText.trim().split(/\s+/).filter(Boolean))];
    const normalizedVideoUrls = requestedVideoUrls.map(value => normalizePublicVideoUrl(value)?.url ?? null);
    const requestedSiteUrls = [...new Set(typedSiteUrlsText.split(/\r?\n/).map(value => value.trim()).filter(Boolean))];
    const normalizedSiteUrls = requestedSiteUrls.map(normalizeWebsiteUrl);
    if (typedTopic !== topic.trim()) setTopic(topicRef.current?.value ?? topic);
    if (typedFeatures !== features) setFeatures(typedFeatures);
    if (typedVideoUrlsText !== videoUrlsText) setVideoUrlsText(typedVideoUrlsText);
    if (typedSiteUrlsText !== siteUrlsText) setSiteUrlsText(typedSiteUrlsText);
    if (uploadFiles.length + requestedVideoUrls.length > MAX_PUBLIC_VIDEO_URLS) {
      setStartHint(`직접 올린 영상과 링크는 합쳐 최대 ${MAX_PUBLIC_VIDEO_URLS}개까지 넣을 수 있어요.`);
      return;
    }
    if (normalizedVideoUrls.some(url => !url)) {
      setStartHint("TikTok, X, Vimeo, Facebook의 공개 영상 링크를 붙여 넣어 주세요.");
      setTab("source");
      videoUrlsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      videoUrlsRef.current?.focus();
      return;
    }
    if (requestedSiteUrls.length > MAX_SITE_URLS) {
      setStartHint(`웹사이트 주소는 한 번에 최대 ${MAX_SITE_URLS}개까지 검색할 수 있어요.`);
      setTab("source");
      siteUrlsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      siteUrlsRef.current?.focus();
      return;
    }
    if (normalizedSiteUrls.some(url => !url)) {
      setStartHint("사이트 주소는 HTTPS 공개 웹사이트 주소로 입력해 주세요. 한 줄에 하나씩 적을 수 있어요.");
      setTab("source");
      siteUrlsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      siteUrlsRef.current?.focus();
      return;
    }
    if (requestedSiteUrls.length && !typedTopic && !typedFeatures.trim()) {
      setStartHint("사이트에서 찾을 주제나 특징·느낌도 입력해 주세요.");
      setTab("source");
      topicRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      topicRef.current?.focus();
      return;
    }
    if (!typedTopic && !uploadFiles.length && !requestedVideoUrls.length && !typedFeatures.trim()) {
      // 예전에는 버튼이 조용히 비활성이라 눌러도 아무 일이 없었습니다. 이제 이유를 알려 주고 주제 칸으로 옮겨 줍니다.
      setStartHint("주제·느낌을 입력하거나 영상 파일·공개 링크를 추가해 주세요.");
      setTab("source");
      topicRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      topicRef.current?.focus();
      return;
    }
    const blockedNow = checkUserInput([typedTopic, overlayText].join("\n"), typedFeatures);
    if (blockedNow) {
      setStartHint(blockedNow);
      return;
    }
    setStartHint(null);
    // 버튼을 누른 이 순간에(기다리기 전에) 오디오를 깨워야 iOS에서 음악이 녹음됩니다.
    // 이 준비 단계에서 오류가 나도(오디오를 열 수 없는 브라우저 등) 조용히 멈추지 않고 그대로 진행합니다.
    let audio: AudioContext | undefined;
    try {
      audio = unlockAudio();
    } catch {
      audio = undefined;
    }
    // 새 버전이 배포됐으면(배포 전에 열어 둔 페이지) 필요한 파일을 받지 못해 중간에 실패하므로 먼저 알려 줍니다.
    if (await isOutdated()) {
      void audio?.close().catch(() => undefined);
      setOutdated(true);
      setStartHint(OUTDATED_MESSAGE);
      return;
    }
    reset();
    const controller = new AbortController();
    abortRef.current = controller;
    const releaseScreen = await keepScreenOn().catch(() => () => undefined);
    setRun({ specs: parseTopicInput(typedTopic), style: preview, aspect, hasMusic: Boolean(musicFile), musicStyle });
    setStatus("running");
    stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      // 도우미를 페이지를 연 뒤에 켰을 수도 있으니 시작할 때 다시 확인합니다.
      let currentHelper = !isMobile && rememberedHelper() ? await connectHelper() : helper;
      let siteHelper: string | null = null;
      if (normalizedSiteUrls.length) {
        const websiteStatus = await detectHelper({ candidates: [PUBLIC_MEDIA_HELPER] });
        siteHelper = websiteStatus.base ?? PUBLIC_MEDIA_HELPER;
      }
      if (searchSite === "YouTube" && !currentHelper.ytDlp && !(uploadsOnly && (uploadFiles.length || requestedVideoUrls.length))) {
        currentHelper = await detectHelper({ candidates: [PUBLIC_MEDIA_HELPER] });
        setHelper(currentHelper);
      }
      const pipeline = await runPipeline(
        { topic: typedTopic, features: typedFeatures, seconds, sourceCount, musicFile, musicStyle, freeMusic, styleOverrides: overrides, licenseMode, searchSite, stockKeys, learnOnline, referenceFiles, uploadFiles, videoUrls: normalizedVideoUrls.filter((url): url is string => Boolean(url)), siteUrls: normalizedSiteUrls.filter((url): url is string => Boolean(url)), siteHelper, uploadWeights: uploadFiles.map(weightOf), uploadsOnly, showCredits: overlay.showCredits, title: overlay.title, helper: currentHelper.ytDlp ? currentHelper.base : null },
        {
          step: (id, detail, ratio) => setStep({ id, detail, ratio }),
          candidates: setCandidates,
          queries: setQueries,
          loaded: source => setLoaded(list => [...list, source]),
          skipped: (source, reason) => setSkipped(list => [...list, { title: source.title, reason }]),
        },
        controller.signal
      );
      setResult(pipeline);
      setStep({ id: "render", detail: "실시간으로 렌더링하는 중 — 탭을 닫거나 숨기지 마세요", ratio: 0 });
      const rendered = await renderEdit({
        canvas: canvasRef.current!,
        plan: pipeline.plan,
        style: pipeline.style,
        sources: pipeline.sources,
        title: pipeline.title,
        // 부제목은 직접 쓴 것만 넣습니다(편집 방식이 자동으로 붙지 않게).
        subtitle: overlay.subtitle.trim(),
        credits: pipeline.credits,
        showTitle: overlay.showTitle,
        showCredits: overlay.showCredits,
        texts: overlay.texts,
        framing,
        music: pipeline.music,
        audio,
        signal: controller.signal,
        onProgress: ratio => setStep({ id: "render", detail: "실시간으로 렌더링하는 중 — 탭을 닫거나 숨기지 마세요", ratio }),
      });
      const ext = rendered.mimeType.includes("mp4") ? "mp4" : "webm";
      const file = new File([rendered.blob], `${slug(pipeline.title)}-edit.${ext}`, { type: rendered.blob.type });
      setOutput({ url: URL.createObjectURL(rendered.blob), ext, file });
      setStatus("done");
    } catch (e) {
      void audio?.close().catch(() => undefined);
      if (controller.signal.aborted) {
        setStatus("idle");
        setStep(null);
        return;
      }
      setError(e instanceof Error ? e.message : "알 수 없는 오류가 발생했어요.");
      setStatus("error");
    } finally {
      releaseScreen();
    }
  };

  /** 입력을 잠깐 저장해 두고 새로고침합니다(올린 파일은 브라우저가 보관할 수 없어 다시 골라야 함). */
  const reloadKeepingInputs = () => {
    saveDraft({ topic: topicRef.current?.value ?? topic, features: featuresRef.current?.value ?? features, videoUrls: videoUrlsRef.current?.value ?? videoUrlsText, siteUrls: siteUrlsRef.current?.value ?? siteUrlsText, seconds, aspect, sourceCount, licenseMode, searchSite, musicStyle, freeMusic, overrides, overlay, framing, uploadsOnly, learnOnline });
    location.reload();
  };

  // 새로고침 전에 저장해 둔 입력을 되살립니다.
  useEffect(() => {
    const draft = takeDraft();
    if (!draft) return;
    if (typeof draft.topic === "string") setTopic(draft.topic);
    if (typeof draft.features === "string") setFeatures(draft.features);
    if (typeof draft.videoUrls === "string") setVideoUrlsText(draft.videoUrls);
    if (typeof draft.siteUrls === "string") setSiteUrlsText(draft.siteUrls);
    if (typeof draft.seconds === "number") setSeconds(draft.seconds);
    if (typeof draft.aspect === "string") setAspect(draft.aspect as Aspect);
    if (typeof draft.sourceCount === "number") setSourceCount(Math.min(draft.sourceCount, LIMITS.maxSources));
    if (draft.licenseMode === "any" || draft.licenseMode === "reusable") setLicenseMode(draft.licenseMode);
    if (typeof draft.searchSite === "string" && (SEARCH_SITES as readonly string[]).includes(draft.searchSite)) setSearchSite(draft.searchSite as SearchSite);
    if (typeof draft.musicStyle === "string") setMusicStyle(draft.musicStyle as MusicStyle);
    if (typeof draft.freeMusic === "boolean") setFreeMusic(draft.freeMusic);
    if (draft.overrides && typeof draft.overrides === "object") setOverrides(draft.overrides as StyleOverrides);
    if (draft.overlay) setOverlay(sanitizeOverlay(draft.overlay));
    if (draft.framing === "auto" || draft.framing === "fill" || draft.framing === "fit") setFraming(draft.framing);
    if (typeof draft.uploadsOnly === "boolean") setUploadsOnly(draft.uploadsOnly);
    if (typeof draft.learnOnline === "boolean") setLearnOnline(draft.learnOnline);
  }, []);

  // 필요할 때 받는 파일을 받지 못하면(새 배포 뒤 예전 페이지) 새로고침 안내를 띄웁니다.
  useEffect(() => {
    const onPreloadError = () => setOutdated(true);
    window.addEventListener("vite:preloadError", onPreloadError);
    return () => window.removeEventListener("vite:preloadError", onPreloadError);
  }, []);

  const share = async () => {
    if (!output) return;
    try {
      // 주제 칸이 비어 있어도(올린 영상만 쓴 경우) 실제 에딧 제목으로 공유합니다.
      await navigator.share({ files: [output.file], title: `${result?.title ?? (topic.trim() || "editmatker")} edit` });
    } catch {
      /* 사용자가 공유를 취소함 */
    }
  };

  const stop = () => abortRef.current?.abort();

  // 렌더링은 이 브라우저 안에서 실시간으로 돌아갑니다. 만드는 동안 창을 닫으면
  // 서버에 맡길 수 없어 작업이 거기서 끊기므로, 닫기 전에 한 번 물어봅니다.
  useEffect(() => {
    if (status !== "running") return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  const downloadVideo = () => {
    if (!output) return;
    const a = document.createElement("a");
    a.href = output.url;
    a.download = output.file.name;
    a.click();
  };

  const downloadPlan = () => {
    if (!result) return;
    const json = {
      topics: result.topics.map(({ info, weight, queries }) => ({ ...info, weight, queries })),
      style: { ...result.style, effects: [...result.style.effects] },
      plan: result.plan,
      sources: result.sources.map(({ analysis, scores, url, ...rest }) => rest),
      credits: result.credits,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(json, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug(result.title)}-edit-plan.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stepIndex = step ? STEPS.findIndex(s => s.id === step.id) : -1;
  const colorOf = (id: string) => SOURCE_COLORS[Math.max(0, loaded.findIndex(s => s.id === id)) % SOURCE_COLORS.length];
  const isBlockedError = Boolean(error?.startsWith("생성 불가"));
  const projectTitle = result?.title ?? (overlay.title.trim() || shown.specs.map(spec => spec.term).join(" × ") || "새 에딧");
  // 다 만들었으면 실제로 쓴 스타일(참고 에딧에서 배운 값 포함), 아니면 만들기를 누른 순간의 스타일
  const captionStyle = result?.style ?? shown.style;
  const hashtags = [captionStyle.label.split("·")[0], GRADE_LABEL[captionStyle.grade], ...[...captionStyle.effects].slice(0, 3).map(effect => EFFECT_LABEL[effect])]
    .map(tag => `#${tag.replace(/\s+/g, "")}`)
    .join(" ");
  const stepState = (i: number) => (status === "done" || i < stepIndex ? "done" : i === stepIndex && status === "running" ? "active" : i === stepIndex && status === "error" ? "failed" : "");
  const overallRatio = status === "done" ? 1 : stepIndex < 0 ? 0 : (stepIndex + (step?.ratio ?? 0)) / STEPS.length;
  const musicSummary = musicFile ? "내 음악" : freeMusic ? "무료 음악" : musicStyle === "auto" ? "자동 작곡" : `${MUSIC_STYLE_LABEL[musicStyle]} 작곡`;
  const tabSummary: Record<PanelTab, string> = {
    source: uploadFiles.length || pastedVideoUrlCount ? `영상 ${uploadFiles.length + pastedVideoUrlCount}` : topicSpecs.length ? `${topicSpecs.length}개 주제` : "",
    style: hasOverrides ? "직접" : "자동",
    text: overlay.texts.length ? `${overlay.texts.length}` : "",
    music: musicFile ? "내 음악" : "",
    settings: helper.ytDlp ? "YT" : "",
  };
  const working = status === "running";
  const createButton = working ? (
    <button className="btn primary" type="button" onClick={stop}>
      중단하기
    </button>
  ) : (
    // 버튼은 늘 누를 수 있게 둡니다 — 시작할 수 없으면 누를 때 이유를 바로 아래에 보여 줍니다.
    <button className={`btn primary ${!canStart || blockedInput ? "muted" : ""}`} type="button" onClick={start}>
      {blockedInput ? "생성 불가" : status === "done" ? "다시 만들기" : "자동 편집 시작"}
    </button>
  );
  const exportButton = output ? (
    canShareFile(output.file) ? (
      <button type="button" className="btn accent" onClick={share}>
        <ExportIcon /> 공유 · 저장
      </button>
    ) : (
      <button type="button" className="btn accent" onClick={downloadVideo}>
        <ExportIcon /> 내보내기 (.{output.ext})
      </button>
    )
  ) : null;

  return (
    <div className="studio">
      <header className="appbar">
        <div className="brand">
          <img src="./favicon.svg" alt="" width={24} height={24} />
          <span>editmatker</span>
        </div>
        <div className="project">
          <strong title={projectTitle}>{projectTitle}</strong>
          <small>
            {ASPECT_LABEL[shown.aspect]} · {seconds}초 · {shown.style.label}
          </small>
        </div>
        <div className="appbar-right">
          {nsfwMode ? (
            <span className="pill warn" title="성적 콘텐츠 검열이 꺼져 있어요">
              <ShieldIcon /> 검열 해제
            </span>
          ) : (
            <span className="pill" title="부적절한 단어·장면이 있는 영상은 쓰지 않아요">
              <ShieldIcon /> 검열 켜짐
            </span>
          )}
          {exportButton}
        </div>
      </header>

      <div className="workspace">
        <aside className="panel" aria-label="편집 설정">
          <nav className="tabs" role="tablist">
            {TABS.map(t => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
                {t.label}
                {tabSummary[t.id] && <em>{tabSummary[t.id]}</em>}
              </button>
            ))}
          </nav>

          <div className="panel-body">
            {/* 탭을 바꿔도 입력칸이 사라지지 않게 모두 두고 숨기기만 합니다(입력칸 참조를 만들기 버튼이 읽음). */}
            <div className="pane" hidden={tab !== "source"}>
              <div className="pane-title">
                <h1>어떤 영상을 만들까요?</h1>
                <p>주제, 영상 또는 느낌 하나로 시작해요.</p>
              </div>
              <section className="input-group" aria-labelledby="idea-heading">
                <div className="group-heading"><span>1</span><h2 id="idea-heading">주제와 느낌</h2></div>
                <label className="field">
                  <span className="label">주제</span>
                  <input
                    ref={topicRef}
                    className="input"
                    value={topic}
                    onChange={e => {
                      setTopic(e.target.value);
                      setStartHint(null);
                    }}
                    placeholder="예: 손흥민 하이라이트"
                    maxLength={200}
                    onKeyDown={e => e.key === "Enter" && !e.nativeEvent.isComposing && start()}
                  />
                </label>
                {topicSpecs.length > 1 || topicSpecs.some(spec => spec.weight !== 1) ? (
                  <div className="chips" aria-label="주제 비중">
                    {topicSpecs.map(spec => (
                      <span key={spec.term} className={isTextAllowed(spec.term) ? "" : "blocked"}>
                        {spec.term}
                        <b>{Math.round((spec.weight / topicWeightSum) * 100)}%</b>
                      </span>
                    ))}
                  </div>
                ) : null}
                <label className="field">
                  <span className="label">원하는 느낌 <em className="optional">선택</em></span>
                  <textarea ref={featuresRef} className="input" value={features} onChange={e => setFeatures(e.target.value)} rows={2} maxLength={300} placeholder="예: 웅장하게, 빠른 컷" />
                  <small className="hint">비워 두면 원본 색감과 깔끔한 컷을 사용해요. 하이프·글리치 같은 강한 효과는 스타일에서 요청하거나 직접 켤 때만 더해집니다.</small>
                </label>
                <label className="field">
                  <span className="label">영상 찾을 사이트</span>
                  <select className="input" value={searchSite} onChange={e => {
                    const site = e.target.value as SearchSite;
                    setSearchSite(site);
                    if (site === "YouTube" || site === "Reddit") setLicenseMode("any");
                  }}>
                    {SEARCH_SITES.map(site => <option key={site} value={site}>{site === "auto" ? "자동으로 여러 사이트에서 찾기" : site}</option>)}
                  </select>
                  <small className="hint">주제로 검색해요. TikTok·X·Vimeo·Facebook은 아래에 영상 링크를 직접 넣어 주세요.</small>
                </label>
                <details className="simple-fold">
                  <summary>예시와 저장된 설정</summary>
                  <p className="hint">여러 주제는 쉼표로 구분해요. <code>3:케인:</code>처럼 비중도 정할 수 있어요.</p>
                  <div className="presets" aria-label="프리셋">
                    <button type="button" className="preset add" onClick={savePreset} disabled={!topic.trim()} title="지금 입력을 프리셋으로 저장">＋ 현재 설정 저장</button>
                    {[...presets, ...BUILTIN_PRESETS].map(preset => (
                      <span key={preset.id} className={`preset ${matchesPreset(preset, currentSettings) ? "on" : ""}`}>
                        <button type="button" onClick={() => applyPreset(preset)} title={`${preset.topic} · ${preset.features || "특징 없음"}`}>{preset.name}</button>
                        {!preset.builtin && <button type="button" className="x" aria-label={`${preset.name} 프리셋 지우기`} onClick={() => removePreset(preset.id)}>×</button>}
                      </span>
                    ))}
                  </div>
                </details>
              </section>

              <section className="input-group" aria-labelledby="video-heading">
                <div className="group-heading"><span>2</span><h2 id="video-heading">영상 추가</h2><em>선택</em></div>
                <label className="field">
                  <span className="label">공개 영상 링크 <em className="optional">선택</em></span>
                  <textarea
                    ref={videoUrlsRef}
                    className="input"
                    value={videoUrlsText}
                    onChange={e => {
                      setVideoUrlsText(e.target.value);
                      setStartHint(null);
                    }}
                    rows={2}
                    maxLength={2000}
                    placeholder="영상 링크를 붙여넣기 · 한 줄에 하나"
                  />
                  <small className="hint">TikTok · X · Vimeo · Facebook 공개 영상만 · 파일 포함 최대 {MAX_PUBLIC_VIDEO_URLS}개</small>
                </label>
                <label className="field">
                  <span className="label">소스를 찾을 웹사이트 <em className="optional">선택</em></span>
                  <textarea
                    ref={siteUrlsRef}
                    className="input"
                    value={siteUrlsText}
                    onChange={e => {
                      setSiteUrlsText(e.target.value);
                      setStartHint(null);
                    }}
                    rows={2}
                    maxLength={2000}
                    placeholder="https://example.com · 한 줄에 하나"
                  />
                  <small className="hint">입력한 사이트의 공개 페이지 최대 12곳에서 영상 파일·YouTube 임베드를 찾아요. 로그인·DRM·스크립트로만 재생되는 영상은 지원되지 않아요. ({pastedSiteUrlCount}/{MAX_SITE_URLS}개 사이트)</small>
                </label>
                <FilePick
                  accept="video/*"
                  multiple
                  max={Math.max(0, MAX_UPLOADS - pastedVideoUrlCount)}
                  files={uploadFiles}
                  onChange={setUploadFiles}
                  weightOf={weightOf}
                  onWeight={(file, weight) => setUploadWeights(current => ({ ...current, [uploadKey(file)]: weight }))}
                  shares={uploadShares(uploadFiles.map(weightOf), (!uploadsOnly && (topicSpecs.length || needsTopicGuess) ? sourceCount : 0) + pastedVideoUrlCount)}
                  label="영상 파일 선택"
                  drop
                  hint={`직접 고르기 · 파일·링크 합쳐 최대 ${MAX_UPLOADS}개`}
                />
                {(uploadFiles.length > 0 || pastedVideoUrlCount > 0) && (
                  <label className="toggle">
                    <input type="checkbox" checked={uploadsOnly} onChange={e => setUploadsOnly(e.target.checked)} />
                    <span>추가한 영상만 사용하기</span>
                  </label>
                )}
              </section>

              <section className="input-group" aria-labelledby="format-heading">
                <div className="group-heading"><span>3</span><h2 id="format-heading">영상 크기와 길이</h2></div>
                <div className="field">
                  <span className="label">길이</span>
                  <Segmented options={[15, 30, 45, 60]} value={seconds} onChange={setSeconds} format={v => `${v}초`} />
                </div>
                <div className="field">
                  <span className="label">화면 비율</span>
                  <Segmented options={["9:16", "16:9", "1:1"] as Aspect[]} value={aspect} onChange={setAspect} format={a => ASPECT_LABEL[a]} />
                </div>
                <details className="fold output-options">
                  <summary>화면 채우기 · 영상 수 <small>자세히</small></summary>
                  <div className="field">
                  <span className="label">화면 채우기</span>
                  <Segmented options={["auto", "fill", "fit"] as Framing[]} value={framing} onChange={setFraming} format={mode => FRAMING_LABEL[mode]} />
                  <small className="hint">
                    {framing === "auto" ? "장면에 맞춰 자동으로 채워요." : framing === "fill" ? "화면을 채우고 넘치는 부분은 잘라요." : "원본 전체를 보여 줘요."}
                  </small>
                </div>
                {(uploadFiles.length > 0 || pastedVideoUrlCount > 0) && (uploadsOnly || !topic.trim()) ? (
                  <div className="field">
                    <span className="label">영상 수</span>
                    <small className="hint">추가한 영상 {uploadFiles.length + pastedVideoUrlCount}개만 써요</small>
                  </div>
                ) : (
                  <label className="field">
                    <span className="label">
                      찾을 영상 수 <b>{uploadFiles.length || pastedVideoUrlCount ? `${sourceCount}개 + 추가한 영상 ${uploadFiles.length + pastedVideoUrlCount}개` : `${sourceCount}개`}</b>
                    </span>
                    <input className="range" type="range" min={2} max={LIMITS.maxSources} value={sourceCount} onChange={e => setSourceCount(Number(e.target.value))} style={{ "--fill": `${((sourceCount - 2) / (LIMITS.maxSources - 2)) * 100}%` } as CSSProperties} />
                  </label>
                )}
              </details>
              </section>
            </div>

            <div className="pane" hidden={tab !== "style"}>
              <div className="pane-title">
                <span className="step-tag">선택 설정</span>
                <h1>편집 분위기를 정해요</h1>
                <p>자동 설정을 그대로 쓰거나 직접 바꿔요.</p>
              </div>
              <div className="pane-head">
                <div>
                  <strong>{preview.label}</strong>
                  <small>
                    {hasOverrides ? "직접 설정" : "특징에서 자동"} · {musicFile ? "BPM 자동" : `${preview.bpm} BPM`} · {GRADE_LABEL[preview.grade]}
                  </small>
                </div>
                <button type="button" className="btn ghost sm" onClick={() => setOverrides({})} disabled={!hasOverrides}>
                  자동으로
                </button>
              </div>
              <small className="hint">
                {autoStyle.matched?.length ? (
                  <>
                    입력한 느낌: <b>{autoStyle.matched.join(" · ")}</b>
                  </>
                ) : (
                  "만들기에서 원하는 느낌을 적으면 자동으로 반영돼요."
                )}
              </small>
              <div className="grid2">
                <label className="field">
                  <span className="label">분위기</span>
                  <select className="input" value={overrides.mood ?? ""} onChange={e => setOverride("mood", (e.target.value || undefined) as Mood | undefined)}>
                    <option value="">자동 ({MOOD_LABEL[autoStyle.mood]})</option>
                    {(Object.keys(MOOD_LABEL) as Mood[]).map(mood => (
                      <option key={mood} value={mood}>
                        {MOOD_LABEL[mood]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="label">템포 (BPM)</span>
                  <input
                    className="input"
                    type="number"
                    inputMode="numeric"
                    min={60}
                    max={180}
                    disabled={Boolean(musicFile)}
                    placeholder={musicFile ? "내 음악 템포" : `자동 (${moodStyle.bpm})`}
                    value={overrides.bpm ?? ""}
                    onChange={e => setOverride("bpm", e.target.value ? Number(e.target.value) : undefined)}
                  />
                </label>
                <label className="field">
                  <span className="label">색감</span>
                  <select className="input" value={overrides.grade ?? ""} onChange={e => setOverride("grade", (e.target.value || undefined) as Grade | undefined)}>
                    <option value="">자동 ({GRADE_LABEL[moodStyle.grade]})</option>
                    {(Object.keys(GRADE_LABEL) as Grade[]).map(grade => (
                      <option key={grade} value={grade}>
                        {GRADE_LABEL[grade]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="label">컷 속도</span>
                  <select className="input" value={overrides.pace ?? ""} onChange={e => setOverride("pace", (e.target.value || undefined) as Pace | undefined)}>
                    <option value="">자동 ({PACE_LABEL[moodStyle.pace ?? "normal"]})</option>
                    {(Object.keys(PACE_LABEL) as Pace[]).map(pace => (
                      <option key={pace} value={pace}>
                        {PACE_LABEL[pace]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field wide">
                  <span className="label">전환</span>
                  <select className="input" value={overrides.transition ?? ""} onChange={e => setOverride("transition", (e.target.value || undefined) as TransitionStyle | undefined)}>
                    <option value="">자동 ({moodStyle.transition ? TRANSITION_LABEL[moodStyle.transition] : "분위기에 맞게"})</option>
                    {(Object.keys(TRANSITION_LABEL) as TransitionStyle[]).map(transition => (
                      <option key={transition} value={transition}>
                        {TRANSITION_LABEL[transition]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="field">
                <span className="label">효과</span>
                <div className="toggles" role="group" aria-label="효과">
                  {(Object.keys(EFFECT_LABEL) as Effect[]).map(effect => (
                    <button
                      key={effect}
                      type="button"
                      className={`tg ${preview.effects.has(effect) ? "on" : ""} ${overrides.effects?.[effect] !== undefined ? "set" : ""}`}
                      aria-pressed={preview.effects.has(effect)}
                      onClick={() => toggleEffect(effect)}
                    >
                      {EFFECT_LABEL[effect]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pane" hidden={tab !== "text"}>
              <div className="pane-title">
                <span className="step-tag">선택 설정</span>
                <h1>자막과 제목을 넣어요</h1>
                <p>영상에 넣을 글자를 정해요.</p>
              </div>
              <label className="toggle">
                <input type="checkbox" checked={overlay.showTitle} onChange={e => patchOverlay({ showTitle: e.target.checked })} />
                <span>시작 부분에 제목 넣기</span>
              </label>
              <input
                className="input"
                value={overlay.title}
                onChange={e => patchOverlay({ title: e.target.value })}
                disabled={!overlay.showTitle}
                maxLength={MAX_TEXT_LENGTH}
                placeholder={`제목 — 비우면 자동 (${topicSpecs.map(spec => spec.term).join(" × ") || "내 영상"})`}
                aria-label="제목"
              />
              <div className="inline">
                <input
                  className="input"
                  value={overlay.subtitle}
                  onChange={e => patchOverlay({ subtitle: e.target.value })}
                  disabled={!overlay.showTitle}
                  maxLength={MAX_TEXT_LENGTH}
                  placeholder="부제목 — 비우면 없음"
                  aria-label="부제목"
                />
                <button type="button" className="btn ghost sm" disabled={!overlay.showTitle} onClick={() => patchOverlay({ subtitle: preview.label })} title="지금 편집 방식을 부제목으로 넣어요">
                  편집 방식 넣기
                </button>
              </div>
              <label className="toggle">
                <input type="checkbox" checked={overlay.showCredits} onChange={e => patchOverlay({ showCredits: e.target.checked })} />
                <span>끝에 출처(크레딧) 넣기</span>
              </label>
              {!overlay.showCredits && licenseMode === "any" && <small className="hint">다른 사람의 영상을 쓰면 출처를 남기는 게 좋아요.</small>}
              <div className="field">
                <span className="label">텍스트 레이어</span>
                <div className="layers">
                  {overlay.texts.map((text, i) => (
                    <div key={i} className="layer">
                      <div className="inline">
                        <input className="input" value={text.text} maxLength={MAX_TEXT_LENGTH} placeholder="넣을 텍스트" onChange={e => patchText(i, { text: e.target.value })} aria-label={`텍스트 ${i + 1}`} />
                        <button type="button" className="icon-btn" aria-label={`텍스트 ${i + 1} 빼기`} onClick={() => patchOverlay({ texts: overlay.texts.filter((_, j) => j !== i) })}>
                          ×
                        </button>
                      </div>
                      <div className="layer-options">
                        <label>
                          <span>시작</span>
                          <input className="input" type="number" inputMode="decimal" min={0} max={seconds} step={0.5} value={text.start} onChange={e => patchText(i, { start: Math.max(0, Number(e.target.value) || 0) })} />
                          <small>초</small>
                        </label>
                        <label>
                          <span>길이</span>
                          <input className="input" type="number" inputMode="decimal" min={0.5} max={seconds} step={0.5} value={text.duration} onChange={e => patchText(i, { duration: Math.max(0.3, Number(e.target.value) || 0.3) })} />
                          <small>초</small>
                        </label>
                        <select className="input" value={text.position} onChange={e => patchText(i, { position: e.target.value as TextPosition })} aria-label="위치">
                          {(Object.keys(TEXT_POSITION_LABEL) as TextPosition[]).map(position => (
                            <option key={position} value={position}>
                              {TEXT_POSITION_LABEL[position]}
                            </option>
                          ))}
                        </select>
                        <select className="input" value={text.size} onChange={e => patchText(i, { size: e.target.value as TextSize })} aria-label="크기">
                          {(Object.keys(TEXT_SIZE_LABEL) as TextSize[]).map(size => (
                            <option key={size} value={size}>
                              {TEXT_SIZE_LABEL[size]}
                            </option>
                          ))}
                        </select>
                      </div>
                      {text.start >= seconds && <small className="hint warn">영상 길이({seconds}초)보다 늦게 시작해서 보이지 않아요</small>}
                    </div>
                  ))}
                  {overlay.texts.length < MAX_TEXTS && (
                    <button
                      type="button"
                      className="btn dashed"
                      onClick={() => {
                        const last = overlay.texts[overlay.texts.length - 1];
                        patchOverlay({ texts: [...overlay.texts, newText(last ? Math.min(seconds - 1, last.start + last.duration) : 1)] });
                      }}
                    >
                      ＋ 텍스트 추가
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="pane" hidden={tab !== "music"}>
              <div className="pane-title">
                <span className="step-tag">선택 설정</span>
                <h1>배경음악을 골라요</h1>
                <p>자동 음악을 쓰거나 내 음악을 선택해요.</p>
              </div>
              <div className="field">
                <span className="label">배경음악</span>
                <Segmented options={["synth", "free"]} value={freeMusic ? "free" : "synth"} onChange={value => setFreeMusic(value === "free")} format={value => (value === "free" ? "무료 음악 찾기" : "자동 작곡")} />
                <select className="input" value={musicStyle} onChange={e => setMusicStyle(e.target.value as MusicStyle)} disabled={Boolean(musicFile)} aria-label="배경음악 스타일">
                  {(Object.keys(MUSIC_STYLE_LABEL) as MusicStyle[]).map(key => (
                    <option key={key} value={key}>
                      {MUSIC_STYLE_LABEL[key]}
                    </option>
                  ))}
                </select>
                {freeMusic && !musicFile && (
                  <small className="hint">
                    편집 가능한 CC 음악을 찾아요.{!overlay.showCredits ? " CC BY 음악은 출처 표기가 필요해요." : ""}
                  </small>
                )}
              </div>
              <div className="field">
                <span className="label">내 음악</span>
                <FilePick accept="audio/*" max={1} files={musicFile ? [musicFile] : []} onChange={files => setMusicFile(files[0] ?? null)} label="음악 파일 고르기" hint="넣으면 그 음악의 템포·드롭에 맞춰 컷을 놓아요" />
              </div>
            </div>

            <div className="pane" hidden={tab !== "settings"}>
              <div className="pane-title">
                <span className="step-tag">필요할 때만</span>
                <h1>고급 설정</h1>
                <p>참고 영상과 사용 허가를 설정해요.</p>
              </div>
              <div className="field">
                <span className="label">참고 에딧 · 스타일 배우기</span>
                <label className="toggle">
                  <input type="checkbox" checked={learnOnline} onChange={e => setLearnOnline(e.target.checked)} />
                  <span>인터넷에서 "주제 edit" 찾아 배우기</span>
                </label>
                <FilePick accept="video/*" multiple max={3} files={referenceFiles} onChange={setReferenceFiles} label="참고 에딧 올리기" hint="마음에 드는 에딧 영상을 올리면 컷 리듬·템포·색감을 따라 해요 (최대 3개)" />
              </div>

              <div className="field">
                <span className="label">영상 라이선스</span>
                <Segmented options={["any", "reusable"] as LicenseMode[]} value={licenseMode} onChange={mode => {
                  setLicenseMode(mode);
                  if (mode === "reusable" && (searchSite === "YouTube" || searchSite === "Reddit")) setSearchSite("auto");
                }} format={mode => (mode === "any" ? "모든 공개 영상" : "재사용 가능만")} />
                <small className="hint">
                  {licenseMode === "any"
                    ? "공개 영상도 게시 전 원작자 허락이 필요할 수 있어요."
                    : "재사용 가능한 영상을 찾아요. 각 영상의 출처 표시 등 조건을 확인하세요."}
                </small>
              </div>

              {licenseMode === "any" && isMobile && !helper.ytDlp && (
                <div className="notice">
                  <b>휴대폰 모드</b> Reddit·Wikimedia Commons·Internet Archive·스톡 영상에서 찾아요. YouTube는 PC에서 로컬 도우미를 켰을 때만 쓸 수 있어요.
                </div>
              )}
              {licenseMode === "any" && !isMobile && (
                <div className={`notice ${helper.ytDlp ? "ok" : ""}`}>
                  {helper.ytDlp ? (
                    <>
                      <b>● YouTube 연결됨</b> 로컬 도우미(yt-dlp {helper.ytDlp})로 YouTube·Reddit 영상을 받아요.
                    </>
                  ) : helper.base ? (
                    <>
                      <b>● 도우미에 yt-dlp가 없어요</b> yt-dlp를 설치한 뒤 도우미를 다시 켜 주세요.
                    </>
                  ) : (
                    <>
                      <b>YouTube 꺼짐</b> 내 컴퓨터에서 로컬 도우미(<code>pnpm helper</code>)를 켜면 YouTube 영상도 써요.{" "}
                      <a href="https://github.com/jdjdjehejehejd-bot/editmatker#youtube-로컬-도우미-pc-전용" target="_blank" rel="noreferrer">
                        방법 보기
                      </a>
                      <button type="button" className="btn ghost sm" onClick={() => connectHelper(true)} disabled={checkingHelper}>
                        {checkingHelper ? "확인 중…" : "YouTube 연결"}
                      </button>
                      {helperMissing && <em className="missing">도우미를 찾지 못했어요. 터미널에서 실행 중인지 확인하세요.</em>}
                    </>
                  )}
                </div>
              )}

              <details className="fold">
                <summary>
                  스톡 영상 API 키 <small>{stockKeys.pexels || stockKeys.pixabay ? "입력됨" : "Mixkit은 키 없이 사용"}</small>
                </summary>
                <label className="field">
                  <span className="label">Pexels</span>
                  <input className="input" type="password" autoComplete="off" placeholder="pexels.com/api 에서 무료 발급" value={stockKeys.pexels} onChange={e => updateStockKey("pexels", e.target.value)} />
                </label>
                <label className="field">
                  <span className="label">Pixabay</span>
                  <input className="input" type="password" autoComplete="off" placeholder="pixabay.com/api/docs 에서 무료 발급" value={stockKeys.pixabay} onChange={e => updateStockKey("pixabay", e.target.value)} />
                </label>
                <small className="hint">키는 이 기기에만 저장돼요. 비워 두면 서버에 설정된 키(있으면)를 써요.</small>
              </details>

              <details className="fold safety-details">
                <summary>저작권 · 안전 · 처리 안내 <small>자세히</small></summary>
              <div className="notes">
                <p>
                  <b>저작권</b> 공개 영상도 재사용 허가가 필요할 수 있어요. 게시 전 원작자 허락과 각 영상의 라이선스·출처 표시 조건을 확인하세요.
                </p>
                <p><b>안전 검사</b> 검색어와 영상 장면을 자동 검사하지만 완벽하지 않을 수 있어요.</p>
                <p><b>처리</b> 편집은 브라우저에서 이루어져요. 직접 올린 영상과 완성된 영상은 서버에 업로드하지 않아요.</p>
              </div>
              </details>
            </div>
          </div>

          <div className="panel-foot">
            {blockedInput && <p className="msg error blocked">🚫 {blockedInput}</p>}
            {!blockedInput && !working && <small className="start-help">{seconds}초 · {ASPECT_LABEL[aspect]} · {musicSummary}</small>}
            {createButton}
            {startHint && !working && (
              <p className="msg hint-msg" role="alert">
                {startHint}
              </p>
            )}
            {outdated && !working && (
              <button type="button" className="btn ghost sm" onClick={reloadKeepingInputs}>
                새 버전으로 새로고침 (입력은 그대로)
              </button>
            )}
          </div>
        </aside>

        <section className="monitor" ref={stageRef} aria-label="미리보기">
          <div className="viewer">
            <div className="screen" style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, calc(var(--viewer-h) * ${width / height}))` }}>
              <canvas ref={canvasRef} width={width} height={height} hidden={Boolean(output)} />
              {output && <video src={output.url} controls autoPlay loop playsInline />}
              {status === "idle" && !output && (
                <div className="placeholder">
                  <PlayIcon />
                  <p>주제를 입력하거나 영상을 가져온 뒤 자동 편집 시작을 누르면 여기서 편집 결과가 재생돼요</p>
                </div>
              )}
              {working && (
                <p className="render-hint" role="status" aria-live="polite">
                  <b>영상 제작 중</b>
                  <span>창을 닫지 마세요</span>
                </p>
              )}
            </div>
          </div>

          <div className="progress" aria-label="진행 단계">
            <div className="meter">
              <b style={{ width: `${Math.round(overallRatio * 100)}%` }} className={status === "error" ? "failed" : ""} />
            </div>
            <ol className="steps">
              {STEPS.map((s, i) => (
                <li key={s.id} className={stepState(i)}>
                  {s.label}
                </li>
              ))}
            </ol>
            <p className="now">
              {working && step ? (
                <>
                  <b>{STEPS[stepIndex]?.label}</b> {step.detail}
                </>
              ) : status === "done" ? (
                <>
                  <b>완성</b> 오른쪽 위 내보내기로 저장하거나 공유하세요
                </>
              ) : status === "error" ? (
                <b className="bad">실패</b>
              ) : (
                "대기 중"
              )}
            </p>
          </div>

          <div className="report">
            {error && <p className={`msg error ${isBlockedError ? "blocked" : ""}`}>{isBlockedError ? `🚫 ${error}` : error}</p>}
            {error && (error === OUTDATED_MESSAGE || error.includes("새로고침")) && (
              <button type="button" className="btn ghost sm" onClick={reloadKeepingInputs}>
                새로고침 (입력은 그대로)
              </button>
            )}
            {(output || result) && (
              <div className="report-actions">
                {exportButton}
                <button type="button" className="btn ghost" onClick={downloadPlan} disabled={!result}>
                  편집 계획 JSON
                </button>
              </div>
            )}
            {result && (
              <dl className="facts">
                <div>
                  <dt>컷</dt>
                  <dd>{result.plan.segments.length}</dd>
                </div>
                <div>
                  <dt>템포</dt>
                  <dd>{result.plan.bpm} BPM</dd>
                </div>
                <div>
                  <dt>색감</dt>
                  <dd>{GRADE_LABEL[result.style.grade]}</dd>
                </div>
                <div>
                  <dt>음악</dt>
                  <dd>{run?.hasMusic ? "내 음악" : result.track ? "무료 음악" : musicSummary}</dd>
                </div>
              </dl>
            )}
            {result && <p className="info tags">{hashtags}</p>}
            {result && result.topicSummary.length > 1 && (
              <p className={`info ${result.topicSummary.some(t => !t.used) ? "warn" : ""}`}>
                <b>주제별 영상</b>
                {result.topicSummary.map(t => (
                  <span key={t.label} title={t.note ?? undefined}>
                    {" "}
                    {t.label} {t.used}개{t.note ? ` — ${t.note}` : ""}
                  </span>
                ))}
              </p>
            )}
            {result?.broadened && (
              <p className="info">
                <b>검색 넓히기</b> {result.broadened}
              </p>
            )}
            {result?.inferredTopic && (
              <p className="info">
                <b>고른 주제</b> {result.inferredTopic.source === "features" ? "특징·분위기를" : `올린 영상의 ${result.inferredTopic.source === "filename" ? "파일 이름을" : "장면을"}`} 보고{" "}
                {[result.inferredTopic, ...(result.inferredTopic.also ?? [])].map(t => `"${t.label}"`).join(" · ")}(으)로 정했어요
                {result.inferredTopic.traits?.length ? ` · 공통 특징: ${result.inferredTopic.traits.join(", ")}` : ""}
                {result.inferredTopic.source === "vision" ? ` (확신 ${Math.round(result.inferredTopic.confidence * 100)}%)` : ""}
              </p>
            )}
            {result && (result.relatedUsed || (result.wanted && result.sources.length < result.wanted)) ? (
              <p className="info">
                <b>영상 수</b> {result.wanted}개 중 {result.sources.length}개를 썼어요
                {result.relatedUsed ? ` — 제목에 이름이 나오는 영상이 적어 관련 영상(팀·종목·그룹 등) ${result.relatedUsed}개로 채웠어요` : ""}
                {result.wanted && result.sources.length < result.wanted ? (skipped.length ? " — 나머지는 아래 '건너뛴 영상'에 이유가 있어요" : " — 더 쓸 수 있는 영상을 찾지 못했어요") : ""}
              </p>
            ) : null}
            {result?.matched && (
              <p className="info">
                <b>닮은 장면 맞추기</b> 찾은 영상은 올린 영상과 닮은 순으로, 올린 영상은 주제와 닮은 장면 위주로 골랐어요
              </p>
            )}
            {result?.track && (
              <p className="info">
                <b>배경음악</b>{" "}
                {result.track.pageUrl ? (
                  <a href={result.track.pageUrl} target="_blank" rel="noreferrer">
                    "{result.track.title}"
                  </a>
                ) : (
                  `"${result.track.title}"`
                )}{" "}
                — {result.track.creator} · {result.track.license} · {result.track.provider}
              </p>
            )}
            {result?.profile && (
              <p className="info">
                <b>배운 스타일</b> {describeProfile(result.profile)} · 컷 {result.profile.cuts}개 분석{result.profile.grade ? ` · ${GRADE_LABEL[result.profile.grade]}` : ""}
              </p>
            )}
            {queries.length > 0 && (
              <div className="queries">
                {queries.map(group => (
                  <div key={group.label}>
                    <span>{queries.length > 1 ? `${group.label}${group.weight !== 1 ? ` ×${group.weight}` : ""}` : "검색어"}</span>
                    {group.queries.map(q => (
                      <em key={q}>{q}</em>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="dock" ref={sourcesRef} aria-label="타임라인">
        <div className="dock-head">
          <strong>타임라인</strong>
          <small>{result ? `${result.plan.segments.length}컷 · ${result.plan.duration.toFixed(1)}초 · ${result.plan.bpm} BPM` : "편집하면 컷이 박자에 맞춰 여기에 놓여요"}</small>
        </div>
        <Timeline plan={result?.plan ?? null} colorOf={colorOf} titleOf={id => loaded.find(s => s.id === id)?.title ?? id} />

        {(loaded.length > 0 || candidates.length > 0) && (
          <>
            <div className="dock-head">
              <strong>미디어</strong>
              <small>
                후보 {candidates.length}개 중 {loaded.length}개 · 그래프는 장면 점수, 칠해진 구간이 뽑힌 하이라이트
              </small>
            </div>
            <div className="bins">
              {loaded.map(source => (
                <a key={source.id} className="bin" href={source.pageUrl || undefined} target="_blank" rel="noreferrer" title={source.title}>
                  <span className="thumb">
                    {source.poster ? <img src={source.poster} alt="" loading="lazy" onError={e => (e.currentTarget.style.visibility = "hidden")} /> : null}
                    <span className="badge">{source.provider}</span>
                  </span>
                  <span className="bin-info">
                    <b>
                      <i style={{ background: colorOf(source.id) }} />
                      {source.title}
                    </b>
                    <small>
                      {loaded.some(other => other.topicLabel !== source.topicLabel) && <em className="topic-tag">{source.topicLabel} · </em>}
                      {source.author} · {source.license}
                      {!source.reusable && " · 재사용 허가 확인 필요"}
                    </small>
                    <ScoreGraph source={source} color={colorOf(source.id)} />
                  </span>
                </a>
              ))}
            </div>
            {skipped.length > 0 && (
              <details className="fold skipped">
                <summary>건너뛴 영상 {skipped.length}개</summary>
                <ul>
                  {skipped.map((s, i) => (
                    <li key={i}>
                      {s.title} — {s.reason}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </section>
    </div>
  );
}

const ASPECT_LABEL: Record<Aspect, string> = { "9:16": "9:16 세로", "16:9": "16:9 가로", "1:1": "1:1 정사각" };

/** 편집 계획을 편집 툴 타임라인처럼: 눈금자 · 구간(인트로·드롭·아웃트로) · 컷(출처 색) · 결정적 순간 표시 */
const Timeline = memo(function Timeline({ plan, colorOf, titleOf }: { plan: EditPlan | null; colorOf: (id: string) => string; titleOf: (id: string) => string }) {
  if (!plan || !plan.segments.length) {
    return (
      <div className="tl empty">
        <div className="track ghost">
          <span>V1</span>
        </div>
        <div className="track ghost">
          <span>A1</span>
        </div>
      </div>
    );
  }
  const total = plan.duration || 1;
  const pct = (t: number) => `${(t / total) * 100}%`;
  const step = total > 40 ? 10 : 5;
  const ticks = Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step);
  const sections: { section: keyof typeof SECTION_LABEL; start: number; end: number }[] = [];
  for (const seg of plan.segments) {
    const last = sections[sections.length - 1];
    if (last && last.section === seg.section) last.end = seg.start + seg.duration;
    else sections.push({ section: seg.section, start: seg.start, end: seg.start + seg.duration });
  }
  return (
    <div className="tl">
      <div className="ruler">
        {ticks.map(t => (
          <span key={t} style={{ left: pct(t) }}>
            {t}s
          </span>
        ))}
      </div>
      <div className="sections">
        {sections.map((s, i) => (
          <span key={i} className={s.section} style={{ left: pct(s.start), width: pct(s.end - s.start) }}>
            {SECTION_LABEL[s.section]}
          </span>
        ))}
      </div>
      <div className="track">
        <span className="track-label">V1</span>
        <div className="lane">
          {plan.segments.map((seg, i) => (
            <i
              key={i}
              className={`clip ${seg.section}`}
              title={`${i + 1}. ${titleOf(seg.sourceId)} · ${SECTION_LABEL[seg.section]} · ${seg.duration.toFixed(2)}초${seg.rate < 1 ? " · 슬로모션" : ""}${seg.transition !== "cut" ? ` · ${seg.transition}` : ""}`}
              style={{ left: pct(seg.start), width: pct(seg.duration), "--c": colorOf(seg.sourceId) } as CSSProperties}
            >
              <b>{i + 1}</b>
              {seg.hitAt !== undefined && <u style={{ left: `${(seg.hitAt / seg.duration) * 100}%` }} />}
            </i>
          ))}
        </div>
      </div>
      <div className="track">
        <span className="track-label">A1</span>
        <div className="lane audio">
          {Array.from({ length: Math.floor((total - plan.beatOffset) / (60 / plan.bpm)) + 1 }, (_, i) => (
            <i key={i} className={i % 4 === 0 ? "bar" : ""} style={{ left: pct(plan.beatOffset + (i * 60) / plan.bpm) }} />
          ))}
          <span className="drop" style={{ left: pct(plan.dropAt) }} title="드롭" />
        </div>
      </div>
    </div>
  );
});

function Icon({ children, size = 24 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}
const PlayIcon = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden>
    <path d="M8 5.5v13l11-6.5-11-6.5z" fill="currentColor" />
  </svg>
);
const ExportIcon = () => (
  <Icon size={16}>
    <path d="M12 15V3m0 0-4.5 4.5M12 3l4.5 4.5M4 14v4.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V14" />
  </Icon>
);
const ShieldIcon = () => (
  <Icon size={14}>
    <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3z" />
    <path d="m8.8 12 2.2 2.2 4.2-4.4" />
  </Icon>
);

/** 기본 파일 입력 대신 쓰는 버튼 + 고른 파일 목록. 여러 개면 고를 때마다 더하고, 하나씩 뺄 수 있습니다. drop이면 끌어다 놓기도 받습니다. */
function FilePick({
  accept,
  multiple = false,
  max,
  files,
  onChange,
  label,
  hint,
  weightOf,
  onWeight,
  shares,
  drop = false,
}: {
  accept: string;
  multiple?: boolean;
  max: number;
  files: File[];
  onChange: (files: File[]) => void;
  label: string;
  hint: string;
  /** 있으면 파일마다 가중치(×1~×5)를 고를 수 있게 합니다 */
  weightOf?: (file: File) => number;
  onWeight?: (file: File, weight: number) => void;
  /** 파일마다 편집에서 차지할 대략의 비율 (0~1) */
  shares?: number[];
  /** 큰 끌어다 놓기 영역으로 보여 줌 */
  drop?: boolean;
}) {
  // 같은 파일을 다시 고를 수 있게 고를 때마다 입력을 새로 만듭니다.
  const [inputKey, setInputKey] = useState(0);
  const [over, setOver] = useState(false);
  const kind = accept.split("/")[0];
  const pick = (picked: File[]) => {
    const fitting = picked.filter(file => !kind || kind === "*" || file.type.startsWith(`${kind}/`) || !file.type);
    if (!fitting.length) return;
    const merged = multiple ? [...files, ...fitting.filter(p => !files.some(f => f.name === p.name && f.size === p.size))] : fitting.slice(0, 1);
    onChange(merged.slice(0, max));
    setInputKey(key => key + 1);
  };
  const full = multiple && files.length >= max;
  const dropProps = {
    onDragOver: (e: DragEvent) => {
      if (full) return;
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(false);
      if (!full) pick([...e.dataTransfer.files]);
    },
  };
  return (
    <div className="picker" {...dropProps}>
      <label className={`${drop && !files.length ? "dropzone" : "btn ghost pick"} ${full ? "disabled" : ""} ${over ? "over" : ""}`}>
        <input key={inputKey} type="file" accept={accept} multiple={multiple} disabled={full} onChange={e => pick([...(e.target.files ?? [])])} />
        {drop && !files.length ? (
          <>
            <b>＋ {label}</b>
            <small>{hint}</small>
          </>
        ) : (
          <>＋ {files.length && !multiple ? "바꾸기" : files.length ? "더 가져오기" : label}</>
        )}
      </label>
      {files.length > 0 && multiple && (
        <small className="pick-count">
          {files.length}/{max}개
          {files.length > 1 && (
            <button type="button" className="link" onClick={() => onChange([])}>
              모두 빼기
            </button>
          )}
        </small>
      )}
      {files.length ? (
        <ul className="files">
          {files.map((file, i) => (
            <li key={`${file.name}-${file.size}-${i}`}>
              <span className="name">{file.name}</span>
              <small>{shares?.[i] !== undefined ? `약 ${Math.round(shares[i] * 100)}%` : formatBytes(file.size)}</small>
              {weightOf && onWeight && (
                <select className="weight" value={weightOf(file)} onChange={e => onWeight(file, Number(e.target.value))} aria-label={`${file.name} 가중치`} title="클수록 편집에 자주 나와요">
                  {UPLOAD_WEIGHTS.map(w => (
                    <option key={w} value={w}>
                      ×{w}
                    </option>
                  ))}
                </select>
              )}
              <button type="button" className="icon-btn" aria-label={`${file.name} 빼기`} onClick={() => onChange(files.filter((_, j) => j !== i))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : drop ? null : (
        <small className="hint">{hint}</small>
      )}
    </div>
  );
}

function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(bytes / 1024))}KB`;
}

function Segmented<T extends string | number>({ options, value, onChange, format }: { options: T[]; value: T; onChange: (value: T) => void; format?: (value: T) => string }) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map(option => (
        <button key={String(option)} type="button" role="radio" aria-checked={option === value} className={option === value ? "on" : ""} onClick={() => onChange(option)}>
          {format ? format(option) : String(option)}
        </button>
      ))}
    </div>
  );
}

// 진행률이 바뀔 때마다 그래프를 다시 그리지 않도록 메모합니다.
const ScoreGraph = memo(function ScoreGraph({ source, color }: { source: LoadedSource; color: string }) {
  const { samples, duration } = source.analysis;
  const points = samples.map((s, i) => `${((s.t / duration) * 100).toFixed(2)},${(30 - source.scores[i] * 28).toFixed(2)}`).join(" ");
  return (
    <svg className="graph" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden>
      {source.highlights.map((h, i) => (
        <rect key={i} x={(h.start / duration) * 100} y={0} width={(h.length / duration) * 100} height={30} fill={color} opacity={0.25} />
      ))}
      <polyline points={points} fill="none" stroke={color} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
    </svg>
  );
});

function slug(text: string) {
  return text.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40) || "edit";
}
