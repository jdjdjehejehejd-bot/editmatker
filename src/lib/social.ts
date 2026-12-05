// YouTube·Reddit 검색. YouTube 영상은 도우미(helper/server.mjs)를 거쳐야 받을 수 있고,
// Reddit은 도우미가 없으면 브라우저에서 직접 검색해 소리 없는 영상 파일을 씁니다.

import { fetchWithTimeout } from "./net";
import { describeError, type SearchStats, type SourceVideo } from "./sources";
import { createTopicMatcher, expandQueries, type SearchQuery, type TopicInfo } from "./topic";

export const DEFAULT_HELPER = "http://localhost:8787";
const MIN_DURATION = 3;
const MAX_DURATION = 25 * 60;

export interface HelperStatus {
  base: string | null;
  ytDlp: string | null;
}

const REMEMBER_KEY = "editmatker.helper";
const HELPER_URL_KEY = "editmatker.helperUrl";

export function servedLocally() {
  return typeof location !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
}

/** 웹앱이 서버에서 열렸는지(file://로 연 경우가 아님). Render처럼 앱과 도우미가 같은 서버면 이 주소를 먼저 씁니다. */
export function servedFromServer() {
  if (typeof location === "undefined") return false;
  if (location.protocol === "file:") return false;
  return Boolean(location.origin || location.host || location.hostname);
}

/** https 주소이거나 내 컴퓨터(localhost)의 http 주소만 도우미로 인정합니다. */
function helperBase(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim().replace(/\/+$/, "");
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol === "https:") return url.origin;
    if (url.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(url.hostname)) return url.origin;
    return null;
  } catch {
    return null;
  }
}

/** 빌드할 때 넣은 원격 도우미 주소(VITE_HELPER_URL). 예: https://helper.example.com */
export function envHelper(): string | null {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  return helperBase(env?.VITE_HELPER_URL);
}

/** 사용자가 직접 넣어 둔 도우미 주소 */
function storedHelper(): string | null {
  try {
    return helperBase(localStorage.getItem(HELPER_URL_KEY));
  } catch {
    return null;
  }
}

/** 도우미 주소를 기억합니다. 빈 값을 넣으면 지웁니다. */
export function rememberHelperUrl(value: string | null) {
  try {
    const base = helperBase(value);
    if (base) localStorage.setItem(HELPER_URL_KEY, base);
    else localStorage.removeItem(HELPER_URL_KEY);
  } catch {
    /* 저장 불가 */
  }
}

/** 예전에 도우미에 연결한 적이 있는지 (공개 사이트에서 localhost를 함부로 두드리면 브라우저가 권한을 묻습니다) */
export function rememberedHelper(): boolean {
  try {
    return Boolean(storedHelper() || envHelper()) || servedLocally() || localStorage.getItem(REMEMBER_KEY) === "1";
  } catch {
    return servedLocally();
  }
}

/** 내 컴퓨터이거나, 웹앱을 띄운 바로 그 서버인지 (같은 서버는 페이지를 열 때 이미 깨어 있어 짧게 확인) */
function isLocalBase(base: string) {
  try {
    const url = new URL(base);
    if (/^(localhost|127\.0\.0\.1)$/.test(url.hostname)) return true;
    return servedFromServer() && url.origin === location.origin;
  } catch {
    return false;
  }
}

/** 도우미 주소 후보: 이 페이지를 띄운 서버 → 기억해 둔 주소 → 빌드에 넣은 주소(VITE_HELPER_URL) → 내 컴퓨터 */
export function helperCandidates(): string[] {
  const list: string[] = [];
  if (servedFromServer()) list.push(location.origin);
  const stored = storedHelper();
  if (stored) list.push(stored);
  const env = envHelper();
  if (env) list.push(env);
  list.push(DEFAULT_HELPER);
  return [...new Set(list)];
}

const LOCAL_TIMEOUT_MS = 1500;
const REMOTE_TIMEOUT_MS = 5000;
// Render 무료 플랜은 15분 idle이면 잠들고, 깨는 데 1분쯤 걸립니다. 그동안 다시 두드려 봅니다.
const WAKE_TIMEOUT_MS = 20_000;
const WAKE_ATTEMPTS = 3;
const WAKE_DELAY_MS = 5000;

export interface ProbeOptions {
  timeoutMs?: number;
  attempts?: number;
  delayMs?: number;
}

export interface DetectOptions {
  wakeAttempts?: number;
  wakeDelayMs?: number;
  /** 확인할 주소를 직접 지정합니다(기본값은 helperCandidates()). 테스트에서 씁니다. */
  candidates?: string[];
}

function sleep(ms: number) {
  return new Promise<void>(resolve => setTimeout(resolve, ms));
}

function rememberHelper(status: HelperStatus): HelperStatus {
  try {
    localStorage.setItem(REMEMBER_KEY, "1");
  } catch {
    /* 저장 불가 */
  }
  return status;
}

/**
 * 한 도우미의 /api/health를 확인합니다. 실패하면 attempts만큼 delayMs 간격으로 다시 시도합니다.
 * 잠든 원격 도우미는 첫 요청이 서버를 깨우는 역할을 하므로, 곧바로 포기하지 않고 몇 번 더 물어봅니다.
 */
export async function probeHelper(base: string, options: ProbeOptions = {}): Promise<HelperStatus> {
  const local = isLocalBase(base);
  const timeoutMs = options.timeoutMs ?? (local ? LOCAL_TIMEOUT_MS : REMOTE_TIMEOUT_MS);
  const attempts = Math.max(1, options.attempts ?? 1);
  const delayMs = options.delayMs ?? 0;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(timeoutMs) });
      const data = await response.json();
      if (data?.ok) return { base, ytDlp: typeof data.ytDlp === "string" ? data.ytDlp : null };
    } catch {
      /* 다음 시도 */
    }
    if (attempt < attempts) await sleep(delayMs);
  }
  return { base: null, ytDlp: null };
}

/**
 * 도우미가 켜져 있는지 확인합니다. 도우미가 이 페이지를 직접 띄운 경우와 원격 서버도 처리합니다.
 * 먼저 후보를 한 번씩 빠르게 확인하고, 모두 실패하면 원격 후보만 잠든 서버를 깨울 시간을 더 줍니다.
 */
export async function detectHelper(options: DetectOptions = {}): Promise<HelperStatus> {
  const remote: string[] = [];
  for (const base of options.candidates ?? helperCandidates()) {
    const status = await probeHelper(base);
    if (status.base) return rememberHelper(status);
    if (!isLocalBase(base)) remote.push(base);
  }
  for (const base of remote) {
    const status = await probeHelper(base, {
      timeoutMs: WAKE_TIMEOUT_MS,
      attempts: options.wakeAttempts ?? WAKE_ATTEMPTS,
      delayMs: options.wakeDelayMs ?? WAKE_DELAY_MS,
    });
    if (status.base) return rememberHelper(status);
  }
  return { base: null, ytDlp: null };
}

export function helperMediaUrl(helper: string, pageUrl: string) {
  return `${helper}/api/media?url=${encodeURIComponent(pageUrl)}`;
}

function inRange(duration: number | null) {
  return duration === null || (duration >= MIN_DURATION && duration <= MAX_DURATION);
}

export function youtubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "youtu.be") return parsed.pathname.slice(1) || null;
    if (!/(^|\.)youtube\.com$/.test(parsed.hostname)) return null;
    if (parsed.pathname.startsWith("/shorts/")) return parsed.pathname.split("/")[2] || null;
    return parsed.searchParams.get("v");
  } catch {
    return null;
  }
}

function youtubeSource(id: string, title: string, channel: string, duration: number | null, poster: string | null, helper: string, relevance: number): SourceVideo {
  const pageUrl = `https://www.youtube.com/watch?v=${id}`;
  return {
    id: `youtube:${id}`,
    provider: "YouTube",
    title,
    author: channel || "채널 정보 없음",
    license: "YouTube 표준 라이선스",
    licenseUrl: "https://www.youtube.com/t/terms",
    reusable: false,
    pageUrl,
    mediaUrl: helperMediaUrl(helper, pageUrl),
    poster: poster ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    duration,
    bytes: null,
    relevance,
  };
}

/** 도우미의 /api/youtube/search 응답을 영상 목록으로 바꿉니다. */
export function parseYouTubeSearch(data: any, helper: string, offset = 0): SourceVideo[] {
  const entries: any[] = Array.isArray(data?.entries) ? data.entries : [];
  return entries.flatMap((e, i) => {
    if (typeof e?.id !== "string" || e.live) return [];
    const duration = Number(e.duration) || null;
    if (!inRange(duration)) return [];
    return [youtubeSource(e.id, String(e.title ?? "제목 없음").slice(0, 200), String(e.channel ?? ""), duration, e.thumbnail ?? null, helper, 4 + offset - i * 0.05)];
  });
}

/**
 * 성인 사이트(Pornhub) 검색 결과를 영상 목록으로 바꿉니다.
 * 이 출처는 NSFW 모드(특징·분위기에 NSFW·19금 입력)일 때만 부릅니다.
 */
export function parsePornhubSearch(data: any, helper: string, offset = 0): SourceVideo[] {
  const entries: any[] = Array.isArray(data?.entries) ? data.entries : [];
  return entries.flatMap((e, i) => {
    if (typeof e?.id !== "string") return [];
    const duration = Number(e.duration) || null;
    if (!inRange(duration)) return [];
    const pageUrl = `https://www.pornhub.com/view_video.php?viewkey=${encodeURIComponent(e.id)}`;
    return [
      {
        id: `pornhub:${e.id}`,
        provider: "Pornhub" as const,
        title: String(e.title ?? "제목 없음").slice(0, 200),
        author: "Pornhub",
        license: "Pornhub 게시물",
        licenseUrl: null,
        reusable: false,
        // 사이트 검색으로 찾은 결과라 제목에 주제 이름이 없어도 관련 있다고 봅니다.
        trusted: true,
        pageUrl,
        mediaUrl: helperMediaUrl(helper, pageUrl),
        poster: typeof e.thumbnail === "string" ? e.thumbnail : null,
        duration,
        bytes: null,
        relevance: 4.1 + offset - i * 0.05,
        nsfw: true,
      },
    ];
  });
}

/** 성인 사이트 검색. 호출하는 쪽이 NSFW 모드일 때만 부릅니다(도우미도 nsfw=1을 확인합니다). */
export async function searchPornhub(topic: TopicInfo, hints: string[], helper: string, signal?: AbortSignal): Promise<SourceVideo[]> {
  return searchAll(
    expandQueries(topic, hints),
    async query => {
      const response = await fetchWithTimeout(`${helper}/api/pornhub/search?q=${encodeURIComponent(query.q)}&limit=${query.weight < 1 ? 6 : 12}&nsfw=1`, { signal }, 25_000);
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? `Pornhub 검색 실패 (${response.status})`);
      return parsePornhubSearch(await response.json(), helper, weightOffset(query));
    },
    signal
  );
}

/** Reddit search.json 응답에서 영상 게시물(Reddit 업로드 영상, YouTube 링크)을 고릅니다. */
export function parseRedditSearch(data: any, helper: string | null, offset = 0): SourceVideo[] {
  const posts: any[] = (data?.data?.children ?? []).map((child: any) => child?.data).filter(Boolean);
  const sources: SourceVideo[] = [];
  posts.forEach((post, i) => {
    // 성인 게시물도 버리지 않고 표시해 둡니다 — 주제의 검열 비율을 계산할 때 씁니다.
    if (typeof post.permalink !== "string") return;
    const nsfw = Boolean(post.over_18);
    const relevance = 3.9 + offset - i * 0.05;
    const title = String(post.title ?? "제목 없음").slice(0, 200);
    const video = post.secure_media?.reddit_video ?? post.media?.reddit_video;
    if (post.is_video && video) {
      const duration = Number(video.duration) || null;
      if (!inRange(duration)) return;
      const pageUrl = `https://www.reddit.com${post.permalink}`;
      // 도우미가 없으면 소리 없는 fallback 영상만 쓸 수 있습니다(배경음악으로 대체되므로 편집에는 지장 없음).
      const direct = typeof video.fallback_url === "string" ? video.fallback_url : null;
      const previewVideo = post.preview?.reddit_video_preview?.fallback_url;
      const preview = typeof previewVideo === "string" && previewVideo.startsWith("https://v.redd.it/") ? previewVideo : null;
      const mediaUrl = helper ? helperMediaUrl(helper, pageUrl) : direct;
      if (!mediaUrl) return;
      sources.push({
        id: `reddit:${post.name ?? post.id}`,
        provider: "Reddit",
        title,
        author: `u/${post.author ?? "unknown"} · r/${post.subreddit ?? "?"}`,
        license: "Reddit 게시물",
        licenseUrl: null,
        reusable: false,
        pageUrl,
        mediaUrl,
        // 브라우저가 v.redd.it을 직접 못 받으면 같은 사이트의 /api/media 프록시로 다시 시도합니다.
        fallbackUrl: !helper && direct ? `${proxyBase()}/api/media?url=${encodeURIComponent(direct)}` : undefined,
        // 그래도 막히면 Reddit이 따로 만들어 둔 미리보기 영상(짧고 작은 mp4)을 프록시로 받아 봅니다.
        alternates: !helper && preview && preview !== direct ? [`${proxyBase()}/api/media?url=${encodeURIComponent(preview)}`] : undefined,
        poster: post.preview?.images?.[0]?.source?.url ?? (String(post.thumbnail ?? "").startsWith("http") ? post.thumbnail : null),
        duration,
        bytes: null,
        relevance,
        nsfw,
      });
      return;
    }
    // Reddit에서 공유된 YouTube 링크
    const id = helper ? youtubeId(String(post.url_overridden_by_dest ?? post.url ?? "")) : null;
    if (id && helper) sources.push({ ...youtubeSource(id, title, `r/${post.subreddit ?? "?"}`, null, null, helper, relevance - 0.1), nsfw });
  });
  return sources;
}

/** 여러 검색어 결과를 합칩니다. 일부만 실패하면 나머지 결과를 쓰고, 모두 실패하면 첫 오류를 냅니다. */
/** 넓힌 검색어일수록 관련도를 낮춥니다 (가중치 1 → 0, 0.6 → -0.8). */
function weightOffset(query: SearchQuery) {
  return (query.weight - 1) * 2;
}

async function searchAll(queries: SearchQuery[], search: (query: SearchQuery) => Promise<SourceVideo[]>, signal?: AbortSignal): Promise<SourceVideo[]> {
  const results = await Promise.allSettled(queries.map(search));
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const ok = results.filter((r): r is PromiseFulfilledResult<SourceVideo[]> => r.status === "fulfilled");
  if (!ok.length) throw (results[0] as PromiseRejectedResult).reason;
  const unique = new Map<string, SourceVideo>();
  for (const source of ok.flatMap(r => r.value)) {
    const existing = unique.get(source.id);
    // 두 언어 검색에 모두 걸린 영상은 관련도가 높은 쪽을 남깁니다.
    if (!existing || existing.relevance < source.relevance) unique.set(source.id, source);
  }
  return [...unique.values()];
}

export async function searchYouTube(topic: TopicInfo, hints: string[], helper: string, signal?: AbortSignal): Promise<SourceVideo[]> {
  return searchAll(
    expandQueries(topic, hints),
    async query => {
      const response = await fetchWithTimeout(`${helper}/api/youtube/search?q=${encodeURIComponent(query.q)}&limit=${query.weight < 1 ? 6 : 12}`, { signal }, 25_000);
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? `YouTube 검색 실패 (${response.status})`);
      return parseYouTubeSearch(await response.json(), helper, weightOffset(query));
    },
    signal
  );
}

/** 배포된 웹앱의 /api 함수 주소. 로컬 개발(vite)에는 함수가 없으므로 배포 주소를 씁니다. */
export function proxyBase() {
  // 개발 서버(pnpm dev)에는 API가 없어서, 빌드에 넣은 도우미 주소가 있으면 그리로 보냅니다.
  if (typeof location === "undefined" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return envHelper() ?? "https://editmatker.onrender.com";
  return location.origin;
}

async function fetchJson(url: string, signal?: AbortSignal) {
  const response = await fetchWithTimeout(url, { signal }, 15_000);
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? `응답 오류 ${response.status}`);
  return response.json();
}

/**
 * 도우미가 있으면 도우미로, 없으면 휴대폰 브라우저에서 Reddit을 직접 부르고(사용자 IP라 잘 막히지 않음),
 * 그것도 막히면 같은 서버의 프록시(api/reddit.ts)를 거칩니다.
 */
export async function searchReddit(topic: TopicInfo, hints: string[], helper: string | null, signal?: AbortSignal, stats?: SearchStats, nsfw = false): Promise<SourceVideo[]> {
  return searchAll(expandQueries(topic, hints), query => searchRedditOnce(query, helper, signal, stats, nsfw), signal);
}

function countPosts(data: any) {
  return Array.isArray(data?.data?.children) ? data.data.children.length : 0;
}

async function searchRedditOnce(query: SearchQuery, helper: string | null, signal?: AbortSignal, stats?: SearchStats, nsfw = false): Promise<SourceVideo[]> {
  const q = query.q;
  const params = new URLSearchParams({ q, sort: "relevance", t: "all", type: "link", limit: "50", raw_json: "1", include_over_18: nsfw ? "on" : "off" });
  // 차례대로 시도합니다: 도우미(서버) → 브라우저 직접(사용자 IP) → 같은 서버의 프록시.
  // 서버는 데이터센터 IP라 Reddit이 403으로 막는 경우가 많아, 그때는 사용자 브라우저에서 직접 부릅니다.
  const lookups: (() => Promise<unknown>)[] = [];
  if (helper) lookups.push(() => fetchJson(`${helper}/api/reddit/search?q=${encodeURIComponent(q)}&limit=50${nsfw ? "&nsfw=1" : ""}`, signal));
  lookups.push(() => fetchJson(`https://www.reddit.com/search.json?${params}`, signal));
  lookups.push(() => fetchJson(`${proxyBase()}/api/reddit?q=${encodeURIComponent(q)}&limit=50`, signal));
  let data: unknown = null;
  const errors: unknown[] = [];
  for (const lookup of lookups) {
    try {
      data = await lookup();
      break;
    } catch (error) {
      if (signal?.aborted) throw error;
      errors.push(error);
    }
  }
  if (!data) throw new Error(errors.map(error => describeError(error)).join(" / ") || "Reddit 검색 실패");
  if (stats) stats.scanned += countPosts(data);
  return parseRedditSearch(data, helper, weightOffset(query));
}

// ---------------------------------------------------------------------------
// 참고 에딧 찾기: "주제 edit", "주제 에딧"으로 검색해 실제 팬 에딧을 찾습니다(스타일 학습용).

const EDIT_TITLE = /\bedits?\b|에딧|\bamv\b|\bfmv\b|tribute|montage|몽타주|\btiktok\b|\breels?\b|shorts/i;

export function referenceQueries(topic: TopicInfo): SearchQuery[] {
  const korean = [topic.query, topic.label].find(name => /([\uac00-\ud7a3])/.test(name));
  const english = topic.englishLabel ?? (korean ? null : topic.query);
  const list: SearchQuery[] = [];
  if (english) list.push({ q: `${english} edit`, weight: 1, kind: "name" });
  if (korean) list.push({ q: `${korean} 에딧`, weight: 0.95, kind: "name" });
  return list;
}

/** 제목에 에딧 표시와 주제 이름이 모두 있고, 8초~3분 길이인 영상만 고릅니다. */
export function pickReferenceEdits(sources: SourceVideo[], topic: TopicInfo, limit = 2): SourceVideo[] {
  const matches = createTopicMatcher(topic);
  return sources
    .filter(s => !s.nsfw && EDIT_TITLE.test(s.title) && matches(`${s.title} ${s.tags ?? ""}`) && (s.duration === null || (s.duration >= 8 && s.duration <= 180)))
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, limit);
}

export async function searchReferenceEdits(topic: TopicInfo, helper: string | null, signal?: AbortSignal): Promise<SourceVideo[]> {
  const queries = referenceQueries(topic);
  const settle = (p: Promise<SourceVideo[]>) => p.catch(error => {
    if (signal?.aborted) throw error;
    return [] as SourceVideo[];
  });
  const [reddit, youtube] = await Promise.all([
    settle(searchAll(queries, query => searchRedditOnce(query, helper, signal), signal)),
    helper
      ? settle(
          searchAll(
            queries,
            async query => {
              const response = await fetchWithTimeout(`${helper}/api/youtube/search?q=${encodeURIComponent(query.q)}&limit=8`, { signal }, 25_000);
              if (!response.ok) throw new Error(`YouTube 검색 실패 (${response.status})`);
              return parseYouTubeSearch(await response.json(), helper, weightOffset(query));
            },
            signal
          )
        )
      : Promise.resolve([]),
  ]);
  return pickReferenceEdits([...youtube, ...reddit], topic);
}
