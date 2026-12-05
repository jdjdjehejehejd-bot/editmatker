// 주제를 해석해 관련 영상을 찾습니다. 기본은 YouTube·Reddit 위주로 라이선스와 관계없이 찾고,
// Wikimedia Commons·Internet Archive·스톡 영상(Pexels·Pixabay·Mixkit)은 보충용으로 씁니다. 원하면 2차 편집이
// 허용되는 라이선스(Commons·Internet Archive·스톡)만으로 좁힐 수 있습니다.

import { LIMITS } from "./device";
import { fetchWithTimeout, withTimeout } from "./net";
import { helperMediaUrl, proxyBase, PUBLIC_MEDIA_HELPER, searchReddit, searchYouTube } from "./social";
import { searchStock, type StockKeys } from "./stock";
import { topicNames, type TopicInfo } from "./topic";

export { resolveTopic, type TopicInfo } from "./topic";

export type Provider = "YouTube" | "Reddit" | "TikTok" | "X" | "Vimeo" | "Facebook" | "웹사이트" | "Wikimedia Commons" | "Internet Archive" | "Pexels" | "Pixabay" | "Mixkit" | "내 영상";
/** 플랫폼 검색은 지원되는 경로가 있는 출처만 고를 수 있습니다. */
export const SEARCH_SITES = ["auto", "YouTube", "Reddit", "Wikimedia Commons", "Internet Archive", "Mixkit"] as const;
export type SearchSite = (typeof SEARCH_SITES)[number];

export const MAX_PUBLIC_VIDEO_URLS = 8;

/** 새 사이트의 공개 영상 페이지 주소만 고릅니다. 짧은 추적 쿼리는 제거합니다. */
export function normalizePublicVideoUrl(value: string): { provider: "TikTok" | "X" | "Vimeo" | "Facebook" | "웹사이트"; url: string } | null {
  try {
    const raw = value.trim();
    const url = new URL(raw);
    const authority = /^https:\/\/([^/?#]+)/i.exec(raw)?.[1] ?? "";
    if (url.protocol !== "https:" || url.username || url.password || url.port || authority.includes(":")) return null;
    const host = url.hostname.toLowerCase();
    let provider: "TikTok" | "X" | "Vimeo" | "Facebook" | "웹사이트" | null = null;
    let validPath = false;

    if (["tiktok.com", "www.tiktok.com", "m.tiktok.com"].includes(host)) {
      provider = "TikTok";
      validPath = /^\/@[^/]+\/video\/\d+\/?$/.test(url.pathname);
    } else if (["vm.tiktok.com", "vt.tiktok.com"].includes(host)) {
      provider = "TikTok";
      validPath = /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname);
    } else if (["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"].includes(host)) {
      provider = "X";
      validPath = /^\/(?:[^/]+\/status\/\d+|i\/(?:web\/)?status\/\d+)\/?$/i.test(url.pathname);
    } else if (["vimeo.com", "www.vimeo.com"].includes(host)) {
      provider = "Vimeo";
      validPath = /^\/(?:\d+|groups\/[^/]+\/videos\/\d+|channels\/[^/]+\/\d+|showcase\/\d+\/video\/\d+|album\/\d+\/video\/\d+)\/?$/i.test(url.pathname);
    } else if (host === "fb.watch") {
      provider = "Facebook";
      validPath = /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname);
    } else if (["facebook.com", "www.facebook.com", "m.facebook.com"].includes(host)) {
      provider = "Facebook";
      const watch = /^\/(?:watch|video\.php)\/?$/i.test(url.pathname);
      const videoPath = /^\/(?:reel\/\d+|share\/[vr]\/[A-Za-z0-9_-]+|videos\/(?:[^/]+\/)?\d+|[^/]+\/videos\/\d+)\/?$/i.test(url.pathname);
      if (watch) {
        const ids = url.searchParams.getAll("v");
        validPath = ids.length === 1 && /^\d+$/.test(ids[0]);
        if (validPath) url.search = new URLSearchParams({ v: ids[0] }).toString();
      } else validPath = videoPath;
    } else if (["pornhub.com", "www.pornhub.com", "pornhub.net", "www.pornhub.net"].includes(host)) {
      // 성인 사이트도 붙여 넣은 영상 링크를 그대로 후보로 씁니다(개별 영상 페이지 주소만).
      provider = "웹사이트";
      const keys = url.searchParams.getAll("viewkey");
      validPath = /^\/view_video\.php$/.test(url.pathname) && keys.length === 1 && /^[A-Za-z0-9_-]{6,24}$/.test(keys[0]);
      if (validPath) url.search = new URLSearchParams({ viewkey: keys[0] }).toString();
    }

    if (!provider || !validPath) return null;
    if (provider !== "Facebook" && provider !== "웹사이트") url.search = "";
    url.hash = "";
    return { provider, url: url.toString() };
  } catch {
    return null;
  }
}

/** 사용자가 직접 붙여 넣은 공개 영상 링크를 검증된 다운로드 후보로 만듭니다. */
export function publicVideoSource(value: string, helper = PUBLIC_MEDIA_HELPER): SourceVideo | null {
  const normalized = normalizePublicVideoUrl(value);
  if (!normalized) return null;
  const pageUrl = normalized.url;
  return {
    id: `public:${pageUrl}`,
    provider: normalized.provider,
    title: `${normalized.provider} 공개 영상`,
    author: "링크 제공자",
    license: "플랫폼 이용약관",
    licenseUrl: null,
    reusable: false,
    trusted: true,
    pageUrl,
    mediaUrl: helperMediaUrl(helper, pageUrl),
    poster: null,
    duration: null,
    bytes: null,
    relevance: 100,
    uploadWeight: 1,
  };
}

/** reusable: 재사용 가능한 라이선스만, any: 라이선스와 관계없이 공개된 영상 전체 */
export type LicenseMode = "reusable" | "any";

export interface SourceVideo {
  id: string;
  provider: Provider;
  title: string;
  author: string;
  license: string;
  licenseUrl: string | null;
  /** 2차 편집이 허용되는 라이선스(Public domain, CC0, CC BY, CC BY-SA)인지 */
  reusable: boolean;
  pageUrl: string;
  mediaUrl: string;
  /** 출처가 성인 콘텐츠로 표시한 영상 (예: Reddit NSFW 게시물) — 검열 비율 계산에 쓰고 받지는 않음 */
  nsfw?: boolean;
  /** 주제의 Commons 분류·Wikidata 대표 영상처럼 주제와 직접 연결된 영상 (이름이 없어도 관련 있다고 봄) */
  trusted?: boolean;
  /** 분류·태그 등 검열에 함께 쓰는 설명 */
  tags?: string;
  /** 사용자가 직접 올린 영상 파일 (있으면 내려받지 않고 이 파일을 씀) */
  file?: File;
  /** 올린 영상의 가중치 (×1~×5, 클수록 자주 나옴) */
  uploadWeight?: number;
  /** 제목에 주제 이름은 없고 관련 주제만 나오는 영상 (칸이 모자라 채운 것) */
  relatedOnly?: boolean;
  /** 거의 멈춘 영상이어도 씀 (다른 영상으로 칸을 다 못 채웠을 때) */
  allowStill?: boolean;
  /** fallbackUrl까지 막히면 차례로 시도할 다른 주소 (예: Reddit의 미리보기 영상) */
  alternates?: string[];
  /** mediaUrl을 받지 못했을 때 다시 시도할 주소 (예: 프록시) */
  fallbackUrl?: string;
  poster: string | null;
  duration: number | null;
  bytes: number | null;
  relevance: number;
}

/** 출처별 검색 결과 요약. 영상을 하나도 못 찾았을 때 이유를 보여 주는 데 씁니다. */
export interface SearchReport {
  provider: Provider;
  /** 쓸 수 있는 후보 수 */
  usable: number;
  /** 검색에 걸린 영상 수 (걸렀거나 재생할 수 없는 것 포함) */
  scanned: number;
  /** 쓰지 못한 이유별 개수 */
  rejected?: Record<string, number>;
  error?: string;
}

export type SearchStats = { scanned: number; rejected?: Record<string, number> };

/** 쓰지 못한 영상의 이유를 셉니다 (영상을 못 찾았을 때 진짜 이유를 보여 주려고). */
export function reject(stats: SearchStats | undefined, reason: string) {
  if (!stats) return;
  stats.rejected ??= {};
  stats.rejected[reason] = (stats.rejected[reason] ?? 0) + 1;
}

export const REASON = {
  length: "너무 짧거나 김",
  license: "라이선스 조건",
  author: "작성자 표기 없음",
  format: "이 기기에서 재생할 수 없는 형식",
  size: "파일이 너무 큼",
  noVideo: "영상 파일 없음",
  metadata: "영상 정보를 읽지 못함",
  restricted: "내려받기 제한",
} as const;


export const MAX_SOURCE_BYTES = 150 * 1024 * 1024;
/** 출처 하나의 검색 전체 시간 제한 */
const SEARCH_TIMEOUT_MS = 30_000;
/** 영상을 받는 도중 이만큼 데이터가 안 오면 포기 */
const STALL_TIMEOUT_MS = 30_000;
/** 이 기기에서 실제로 받을 수 있는 크기 (휴대폰은 더 작음) — 화질을 고를 때도 같은 기준을 써야 받다가 실패하지 않습니다. */
const deviceBytes = () => Math.min(MAX_SOURCE_BYTES, LIMITS.sourceBytes);
const MIN_DURATION = 3;
// 인물 영상은 긴 인터뷰·강연이 많아 넉넉히 봅니다. 너무 큰 파일은 낮은 화질 변환본을 고르거나 크기 제한이 막아 줍니다.
const MAX_DURATION = 90 * 60;
const MAX_ARCHIVE_DURATION = 90 * 60;

type CanPlay = (mime: string) => boolean;

const defaultCanPlay: CanPlay = mime => {
  if (typeof document === "undefined") return true;
  return document.createElement("video").canPlayType(mime) !== "";
};

async function getJson(url: string, signal?: AbortSignal): Promise<any> {
  const response = await fetchWithTimeout(url, { signal }, 15_000);
  if (!response.ok) throw new Error(`${new URL(url).hostname} 응답 오류 (${response.status})`);
  return response.json();
}

function api(base: string, params: Record<string, string>) {
  const url = new URL(base);
  url.search = new URLSearchParams({ format: "json", origin: "*", ...params }).toString();
  return url.toString();
}


// ---------------------------------------------------------------------------
// 라이선스 허용 목록: 2차 편집이 허용되는 Public domain, CC0, CC BY, CC BY-SA만 사용합니다.

export function normalizeLicense(label: string, url?: string | null): { label: string; licenseUrl: string | null } | null {
  const text = `${label} ${url ?? ""}`.replace(/\s+/g, " ").trim();
  // 비영리(NC)·변경금지(ND) 조건은 편집물에 쓸 수 없으므로 제외합니다.
  if (/\b(NC|ND)\b|non-?commercial|no-?deriv/i.test(label) || /\/by(-sa)?-n[cd]|-n[cd][/-]/i.test(url ?? "")) return null;
  if (/cc0|publicdomain\/zero/i.test(text)) return { label: "CC0 1.0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/" };
  if (/public ?domain|publicdomain\/mark|^pd\b|\bpd-/i.test(text)) return { label: "Public domain", licenseUrl: url || null };
  const labelMatch = /CC[ -]BY(-SA)?[ -]?(\d\.\d)?/i.exec(label);
  const urlMatch = /creativecommons\.org\/licenses\/(by|by-sa)\/(\d\.\d)/i.exec(url ?? "");
  const shareAlike = urlMatch ? urlMatch[1].toLowerCase() === "by-sa" : Boolean(labelMatch?.[1]);
  const version = urlMatch?.[2] ?? labelMatch?.[2];
  if (!urlMatch && !labelMatch) return null;
  if (!version) return null;
  return {
    label: `CC BY${shareAlike ? "-SA" : ""} ${version}`,
    licenseUrl: `https://creativecommons.org/licenses/${shareAlike ? "by-sa" : "by"}/${version}/`,
  };
}

/** 라이선스 모드에 따라 영상의 라이선스를 판정합니다. 쓸 수 없으면 null. */
export function resolveLicense(label: string, url: string | null, mode: LicenseMode): { label: string; licenseUrl: string | null; reusable: boolean } | null {
  const reusable = normalizeLicense(label, url);
  if (reusable) return { ...reusable, reusable: true };
  if (mode === "reusable") return null;
  return { label: label || (url ? licenseNameFromUrl(url) : "") || "라이선스 미표기", licenseUrl: url, reusable: false };
}

function licenseNameFromUrl(url: string): string {
  const match = /creativecommons\.org\/licenses\/([a-z-]+)\/(\d\.\d)/i.exec(url);
  return match ? `CC ${match[1].toUpperCase()} ${match[2]}` : "";
}

export function plainText(value: unknown, max = 200): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

// ---------------------------------------------------------------------------
// Wikimedia Commons

interface CommonsDerivative { src: string; type: string; width?: number; height?: number; bandwidth?: number }

/** 분석 속도를 위해 재생 가능한 360p~540p 변환본을 우선 고릅니다. */
export function pickCommonsMedia(info: any, canPlay: CanPlay = defaultCanPlay): { url: string; bytes: number | null } | null {
  const duration = Number(info?.duration) || null;
  const derivatives: CommonsDerivative[] = Array.isArray(info?.derivatives) ? info.derivatives : [];
  const playable = derivatives.filter(d => typeof d?.src === "string" && isUploadHost(d.src) && d.type && canPlay(d.type) && (d.height ?? 0) >= 240);
  const sized = playable
    .map(d => ({ d, score: Math.abs((d.height ?? 480) - 480) }))
    .sort((a, b) => a.score - b.score || (a.d.bandwidth ?? 0) - (b.d.bandwidth ?? 0));
  for (const { d } of sized) {
    const bytes = duration && d.bandwidth ? Math.round((d.bandwidth * duration) / 8) : null;
    if (bytes === null || bytes <= deviceBytes()) return { url: d.src, bytes };
  }
  const size = Number(info?.size);
  if (typeof info?.url === "string" && isUploadHost(info.url) && canPlay(String(info.mime ?? "")) && size > 0 && size <= deviceBytes()) {
    return { url: info.url, bytes: size };
  }
  return null;
}

function isUploadHost(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname === "upload.wikimedia.org";
  } catch {
    return false;
  }
}

export function parseCommonsPage(page: any, relevance: number, mode: LicenseMode = "reusable", canPlay: CanPlay = defaultCanPlay): SourceVideo | null {
  return inspectCommonsPage(page, relevance, mode, canPlay).source;
}

/** Commons 파일을 판정하고, 못 쓰면 이유를 돌려줍니다. 영상이 아닌 파일은 이유 없이 건너뜁니다. */
export function inspectCommonsPage(page: any, relevance: number, mode: LicenseMode = "reusable", canPlay: CanPlay = defaultCanPlay): { source: SourceVideo | null; reason: string | null } {
  const skip = (reason: string | null) => ({ source: null, reason });
  const info = page?.videoinfo?.[0] ?? page?.imageinfo?.[0];
  if (!info || info.mediatype !== "VIDEO") return skip(null);
  const duration = Number(info.duration) || null;
  if (duration !== null && (duration < MIN_DURATION || duration > MAX_DURATION)) return skip(REASON.length);
  const meta = info.extmetadata ?? {};
  const license = resolveLicense(plainText(meta.LicenseShortName?.value, 80), plainText(meta.LicenseUrl?.value, 200) || null, mode);
  if (!license) return skip(REASON.license);
  const author = plainText(meta.Artist?.value || meta.Credit?.value, 120);
  // 저작자 표시가 필요한 라이선스인데 작성자를 알 수 없으면 재사용 모드에서는 제외합니다.
  if (!author && license.label.startsWith("CC BY") && mode === "reusable") return skip(REASON.author);
  const media = pickCommonsMedia(info, canPlay);
  if (!media) return skip(hasPlayableCommonsMedia(info, canPlay) ? REASON.size : REASON.format);
  const title = plainText(page.title, 200).replace(/^File:/, "");
  return { reason: null, source: {
    id: `commons:${page.pageid ?? title}`,
    provider: "Wikimedia Commons",
    title: title.replace(/\.(webm|ogv|ogg|mp4|mpg|mpeg|mov)$/i, "").replace(/_/g, " "),
    author: author || "작성자 표기 없음",
    license: license.label,
    licenseUrl: license.licenseUrl,
    reusable: license.reusable,
    pageUrl: typeof info.descriptionurl === "string" ? info.descriptionurl : `https://commons.wikimedia.org/wiki/${encodeURIComponent(String(page.title))}`,
    mediaUrl: media.url,
    poster: typeof info.thumburl === "string" ? info.thumburl : null,
    duration,
    bytes: media.bytes,
    tags: plainText(`${meta.Categories?.value ?? ""} ${meta.ObjectName?.value ?? ""}`, 600),
    relevance,
  } };
}

function hasPlayableCommonsMedia(info: any, canPlay: CanPlay) {
  const derivatives: CommonsDerivative[] = Array.isArray(info?.derivatives) ? info.derivatives : [];
  const mime = typeof info?.mime === "string" ? info.mime : "";
  return derivatives.some(d => d?.type && canPlay(d.type)) || (mime !== "" && canPlay(mime));
}

const COMMONS_PROPS = {
  prop: "videoinfo",
  viprop: "url|size|mime|mediatype|extmetadata|derivatives",
  viurlwidth: "480",
  viextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|Categories|ObjectName",
};

async function commonsQuery(params: Record<string, string>, signal?: AbortSignal): Promise<any[]> {
  const data = await getJson(api("https://commons.wikimedia.org/w/api.php", { action: "query", ...COMMONS_PROPS, ...params }), signal);
  return Object.values(data?.query?.pages ?? {});
}

/**
 * Commons 검색어: 이름(+특징) → 별칭 → 이름+관련 주제 순. 뒤로 갈수록 관련도를 낮게 매깁니다.
 * 주제의 Commons 분류는 searchCommons가 따로 검색합니다. 이름은 항상 따옴표로 묶어 정확히 찾습니다.
 */
export function buildCommonsQueries(topic: TopicInfo, hints: string[]): string[] {
  const queries: string[] = [];
  const quote = (text: string) => `"${text.replace(/"/g, "")}"`;
  const names = [...new Set([topic.englishLabel, topic.query].filter((v): v is string => Boolean(v)))];
  for (const name of names) {
    if (hints.length) queries.push(`filetype:video ${quote(name)} ${hints.join(" ")}`);
    queries.push(`filetype:video ${quote(name)}`);
  }
  for (const alias of (topic.aliases ?? []).slice(0, 2)) queries.push(`filetype:video ${quote(alias)}`);
  if (names[0]) for (const related of (topic.related ?? []).slice(0, 3)) queries.push(`filetype:video ${quote(names[0])} ${quote(related)}`);
  return [...new Set(queries)];
}

export async function searchCommons(topic: TopicInfo, hints: string[], mode: LicenseMode, signal?: AbortSignal, stats?: SearchStats): Promise<SourceVideo[]> {
  const found = new Map<string, SourceVideo>();
  const seen = new Set<string>();
  const rejectedPages = new Set<unknown>();
  const errors: unknown[] = [];
  const add = (pages: any[], base: number, trusted = false) => {
    for (const page of pages) {
      const info = page?.videoinfo?.[0] ?? page?.imageinfo?.[0];
      if (info?.mediatype === "VIDEO") seen.add(String(page.pageid ?? page.title));
      const rank = Number(page?.index) || 1;
      const { source, reason } = inspectCommonsPage(page, base - rank * 0.01, mode);
      if (!source) {
        if (reason && !rejectedPages.has(page.pageid)) {
          rejectedPages.add(page.pageid);
          reject(stats, reason);
        }
        continue;
      }
      const existing = found.get(source.id);
      if (!existing) found.set(source.id, { ...source, trusted });
      else if (trusted) existing.trusted = true;
    }
  };

  // 속도: 모든 요청을 한꺼번에 보내고, 결과는 원래 순서(대표 영상 → 분류 → 이름 검색)대로 반영해 우선순위를 지킵니다.
  // 주제와 직접 연결된 영상: Wikidata 대표 영상, 주제의 Commons 분류
  const representative = topic.wikidataVideos.length
    ? commonsQuery({ titles: topic.wikidataVideos.slice(0, 20).map(name => `File:${name}`).join("|") }, signal).catch(() => [])
    : Promise.resolve([]);
  const category = topic.commonsCategory
    ? commonsQuery({ generator: "search", gsrsearch: `filetype:video incategory:"${topic.commonsCategory.replace(/"/g, "")}"`, gsrnamespace: "6", gsrlimit: "25" }, signal).catch(() => [])
    : Promise.resolve([]);
  const queries = buildCommonsQueries(topic, hints);
  const searches = Promise.all(
    queries.map(q =>
      commonsQuery({ generator: "search", gsrsearch: q, gsrnamespace: "6", gsrlimit: "25" }, signal).catch(error => {
        errors.push(error);
        return [];
      })
    )
  );
  const [representativePages, categoryPages, results] = await Promise.all([representative, category, searches]);
  add(representativePages, 3, true);
  add(categoryPages, 2.6, true);
  results.forEach((pages, i) => add(pages, 2 - i * 0.2));
  if (stats) stats.scanned += seen.size;
  if (errors.length === queries.length && queries.length) throw errors[0];
  return [...found.values()];
}

// ---------------------------------------------------------------------------
// Internet Archive

const ARCHIVE_VIDEO: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", ogv: "video/ogg" };

const isPrivateFile = (file: any) => file?.private === true || file?.private === "true";

export function pickArchiveFile(files: any[], canPlay: CanPlay = defaultCanPlay): { name: string; bytes: number | null; duration: number | null } | null {
  return inspectArchiveFiles(files, canPlay).file;
}

/**
 * Internet Archive 항목에서 이 기기가 재생할 수 있는 가장 작은 영상 파일을 고릅니다(mp4·m4v·webm·ogv).
 * 길이는 파일 크기 제한이 대신 막아 주므로 원본 영상보다 넉넉하게(90분) 봅니다. 못 쓰면 이유를 돌려줍니다.
 */
export function inspectArchiveFiles(files: any[], canPlay: CanPlay = defaultCanPlay): { file: { name: string; bytes: number | null; duration: number | null } | null; reason: string | null } {
  const extension = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";
  const videos = (Array.isArray(files) ? files : [])
    .filter(f => typeof f?.name === "string" && ARCHIVE_VIDEO[extension(f.name)])
    // 비공개 파일(private)은 로그인해야 받을 수 있어 브라우저에서는 접속 오류로만 보입니다.
    .filter(f => !isPrivateFile(f))
    .map(f => ({ name: String(f.name), mime: ARCHIVE_VIDEO[extension(f.name)], bytes: Number(f.size) || null, duration: parseLength(f.length) }));
  if (!videos.length) return { file: null, reason: (Array.isArray(files) ? files : []).some(f => typeof f?.name === "string" && ARCHIVE_VIDEO[extension(f.name)]) ? REASON.restricted : REASON.noVideo };
  const playable = videos.filter(f => canPlay(f.mime));
  if (!playable.length) return { file: null, reason: REASON.format };
  const fitting = playable.filter(f => f.duration === null || (f.duration >= MIN_DURATION && f.duration <= MAX_ARCHIVE_DURATION));
  if (!fitting.length) return { file: null, reason: REASON.length };
  const small = fitting.filter(f => f.bytes === null || f.bytes <= deviceBytes());
  if (!small.length) return { file: null, reason: REASON.size };
  small.sort((a, b) => (a.bytes ?? Infinity) - (b.bytes ?? Infinity));
  const { name, bytes, duration } = small[0];
  return { file: { name, bytes, duration }, reason: null };
}

function parseLength(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value);
  if (text.includes(":")) return text.split(":").reduce((total, part) => total * 60 + Number(part), 0) || null;
  return Number(text) || null;
}

/** Internet Archive 검색어. `related`면 주제 대신 관련 주제들로 찾습니다. */
export function buildArchiveQuery(topic: TopicInfo, hints: string[], mode: LicenseMode, related = false): string {
  const quoteAll = (list: string[]) => `(${list.map(n => `"${n.replace(/"/g, "")}"`).join(" OR ")})`;
  const names = topicNames(topic).filter(n => !/[\uac00-\ud7a3]/.test(n) || !topic.englishLabel).slice(0, 4);
  // 관련 주제 검색도 반드시 주제 이름과 함께 찾습니다.
  const terms = related ? `${quoteAll(names)} AND ${quoteAll((topic.related ?? []).slice(0, 4))}` : [quoteAll(names), ...hints].join(" ");
  // 대출 전용(내려받기 불가) 컬렉션은 처음부터 뺍니다.
  const base = `(${terms}) AND mediatype:(movies) AND NOT collection:(inlibrary OR printdisabled)`;
  if (mode === "any") return base;
  return `${base} AND licenseurl:(*creativecommons.org/licenses/by/* OR *creativecommons.org/licenses/by-sa/* OR *publicdomain*)`;
}

export async function searchArchive(topic: TopicInfo, hints: string[], mode: LicenseMode, signal?: AbortSignal, stats?: SearchStats): Promise<SourceVideo[]> {
  const main = archiveQuery(buildArchiveQuery(topic, hints, mode), mode === "any" ? 20 : 10, 1.5, mode, signal, stats);
  // 관련 주제 검색은 보충용이라 실패해도 무시합니다.
  const related = topic.related?.length ? archiveQuery(buildArchiveQuery(topic, hints, mode, true), 4, 0.7, mode, signal, stats).catch(() => []) : Promise.resolve([]);
  const [a, b] = await Promise.all([main, related]);
  return [...a, ...b.filter(source => !a.some(other => other.id === source.id))];
}

async function archiveQuery(q: string, limit: number, base: number, mode: LicenseMode, signal?: AbortSignal, stats?: SearchStats): Promise<SourceVideo[]> {
  const url = new URL("https://archive.org/advancedsearch.php");
  // 다운로드 순으로 정렬하면 긴 영화가 먼저 나오므로 검색 관련도 순(기본)으로 받습니다.
  url.search = new URLSearchParams({ q, rows: String(limit), output: "json" }).toString();
  for (const field of ["identifier", "title", "creator", "licenseurl", "subject"]) url.searchParams.append("fl[]", field);
  const data = await getJson(url.toString(), signal);
  const docs: any[] = data?.response?.docs ?? [];
  if (stats) stats.scanned += docs.length;
  const sources = await Promise.all(
    docs.map(async (doc, index): Promise<SourceVideo | null> => {
      const license = resolveLicense("", typeof doc.licenseurl === "string" ? doc.licenseurl : null, mode);
      if (!license || typeof doc.identifier !== "string") return null;
      const meta = await getJson(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}`, signal).catch(() => null);
      if (!meta) {
        reject(stats, REASON.metadata);
        return null;
      }
      if (meta.is_dark || meta.metadata?.["access-restricted-item"] === "true") {
        reject(stats, REASON.restricted);
        return null;
      }
      const { file, reason } = inspectArchiveFiles(meta.files ?? []);
      if (!file) {
        reject(stats, reason ?? REASON.noVideo);
        return null;
      }
      const creator = Array.isArray(doc.creator) ? doc.creator.join(", ") : doc.creator;
      const mediaUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${file.name.split("/").map(encodeURIComponent).join("/")}`;
      return {
        id: `archive:${doc.identifier}`,
        provider: "Internet Archive",
        title: plainText(Array.isArray(doc.title) ? doc.title[0] : doc.title, 200) || doc.identifier,
        author: plainText(creator, 120) || "작성자 표기 없음",
        license: license.label,
        licenseUrl: license.licenseUrl,
        reusable: license.reusable,
        pageUrl: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
        mediaUrl,
        // 브라우저가 Internet Archive에서 직접 못 받으면(CORS·리디렉션 오류) 같은 사이트의 /api/media 프록시로 다시 시도합니다.
        fallbackUrl: `${proxyBase()}/api/media?url=${encodeURIComponent(mediaUrl)}`,
        poster: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
        duration: file.duration,
        bytes: file.bytes,
        tags: plainText(Array.isArray(doc.subject) ? doc.subject.join(", ") : doc.subject, 600),
        relevance: base - index * 0.05,
      };
    })
  );
  return sources.filter((s): s is SourceVideo => s !== null);
}

/**
 * 모든 출처를 함께 검색하고 관련도 순으로 정렬합니다.
 * YouTube는 로컬 도우미(`helper`)가 있을 때만, YouTube·Reddit은 "모든 공개 영상" 모드에서만 씁니다.
 */
/** 속도: "다시 만들기"처럼 같은 조건으로 곧바로 다시 검색하면 앞선 결과를 씁니다(오류 없이 끝난 검색만, 10분 동안). */
const SEARCH_TTL = 10 * 60 * 1000;
const searches = new Map<string, { at: number; sources: SourceVideo[]; reports: SearchReport[] }>();

export async function findSources(
  topic: TopicInfo,
  hints: string[],
  mode: LicenseMode,
  helper: string | null,
  signal?: AbortSignal,
  stockKeys: StockKeys = { pexels: "", pixabay: "" },
  site: SearchSite = "auto"
): Promise<{ sources: SourceVideo[]; reports: SearchReport[] }> {
  const key = JSON.stringify([topic, hints, mode, helper, stockKeys, site]);
  const cached = searches.get(key);
  if (cached && Date.now() - cached.at < SEARCH_TTL) return { sources: [...cached.sources], reports: cached.reports.map(r => ({ ...r })) };
  const result = await searchAllSources(topic, hints, mode, helper, signal, stockKeys, site);
  // 키가 없어 못 쓴 출처(Pexels·Pixabay)는 다시 해도 같으므로 오류로 치지 않습니다.
  if (result.reports.every(r => !r.error || r.error === "API 키 필요")) searches.set(key, { at: Date.now(), ...result });
  return result;
}

async function searchAllSources(
  topic: TopicInfo,
  hints: string[],
  mode: LicenseMode,
  helper: string | null,
  signal: AbortSignal | undefined,
  stockKeys: StockKeys,
  site: SearchSite
): Promise<{ sources: SourceVideo[]; reports: SearchReport[] }> {
  const reports: SearchReport[] = [];
  const run = async (provider: Provider, search: (stats: SearchStats) => Promise<SourceVideo[]>) => {
    const stats: SearchStats = { scanned: 0 };
    try {
      // 한 출처가 응답하지 않아도 다른 출처 결과로 진행하도록 출처마다 시간 제한을 둡니다.
      const sources = await withTimeout(search(stats), SEARCH_TIMEOUT_MS);
      reports.push({ provider, usable: sources.length, scanned: Math.max(stats.scanned, sources.length), rejected: stats.rejected });
      return sources;
    } catch (error) {
      if (signal?.aborted) throw error;
      reports.push({ provider, usable: 0, scanned: stats.scanned, error: describeError(error), rejected: stats.rejected });
      return [];
    }
  };
  const social = mode === "any";
  const selected = (provider: Provider) => site === "auto" || site === provider;
  const results = await Promise.all([
    selected("YouTube") && social && helper ? run("YouTube", () => searchYouTube(topic, hints, helper, signal)) : Promise.resolve([]),
    selected("Reddit") && social ? run("Reddit", stats => searchReddit(topic, hints, helper, signal, stats)) : Promise.resolve([]),
    selected("Wikimedia Commons") ? run("Wikimedia Commons", stats => searchCommons(topic, hints, mode, signal, stats)) : Promise.resolve([]),
    selected("Internet Archive") ? run("Internet Archive", stats => searchArchive(topic, hints, mode, signal, stats)) : Promise.resolve([]),
    selected("Pexels") ? run("Pexels", stats => searchStock("pexels", topic, hints, stockKeys, signal, stats)) : Promise.resolve([]),
    selected("Pixabay") ? run("Pixabay", stats => searchStock("pixabay", topic, hints, stockKeys, signal, stats)) : Promise.resolve([]),
    selected("Mixkit") ? run("Mixkit", stats => searchStock("mixkit", topic, hints, stockKeys, signal, stats)) : Promise.resolve([]),
  ]);
  const unique = new Map<string, SourceVideo>();
  for (const source of results.flat()) if ((site === "auto" || source.provider === site) && !unique.has(source.id)) unique.set(source.id, source);
  return { sources: rankSources([...unique.values()], topic), reports };
}

/** 사용자가 올린 영상 파일을 후보 영상으로 만듭니다. 검색 결과보다 먼저, 관련성 검사 없이 씁니다. */
export function uploadedSource(file: File, index: number, weight = 1): SourceVideo {
  return {
    uploadWeight: weight,
    id: `upload:${index}:${file.name}:${file.size}`,
    provider: "내 영상",
    title: file.name.replace(/\.[^.]+$/, "") || `내 영상 ${index + 1}`,
    author: "나",
    license: "직접 올린 영상",
    licenseUrl: null,
    reusable: true,
    trusted: true,
    pageUrl: "",
    mediaUrl: "",
    file,
    poster: null,
    duration: null,
    bytes: file.size,
    relevance: 10,
  };
}

/** 브라우저의 네트워크 오류를 알아들을 수 있는 말로 바꿉니다. */
export function describeError(error: unknown): string {
  if (error instanceof TypeError) return "접속이 막혔어요(네트워크·CORS)";
  return error instanceof Error ? error.message : String(error);
}

/** 출처별 결과를 한 줄씩 사람이 읽을 수 있게 정리합니다. */
export function summarizeReports(reports: SearchReport[]): string {
  return reports
    .map(r => {
      if (r.error) return `${r.provider}: 실패 — ${r.error}`;
      if (r.usable) return `${r.provider}: ${r.usable}개`;
      if (r.scanned) {
        const reasons = Object.entries(r.rejected ?? {})
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([reason, count]) => `${reason} ${count}개`)
          .join(", ");
        return `${r.provider}: ${r.scanned}개 찾았지만 쓸 수 있는 영상 없음${reasons ? ` — ${reasons}` : ""}`;
      }
      return `${r.provider}: 검색 결과 없음`;
    })
    .join("\n");
}

/** 성별·지향을 특정하는 말. 검색어에 없는데 제목에 있으면 원한 주제가 아닐 가능성이 큽니다. */
const ORIENTATION_WORDS = ["gay", "lesbian", "transgender", "shemale", "bisexual", "sissy"];

export function rankSources(sources: SourceVideo[], topic: TopicInfo): SourceVideo[] {
  const names = topicNames(topic).map(n => n.toLowerCase());
  const asked = names.join(" ");
  const askedWords = new Set(asked.split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  const scored = [...sources].map(source => {
    const title = source.title.toLowerCase();
    const titleHit = names.some(name => title.includes(name)) ? 0.5 : 0;
    // 너무 짧거나 너무 긴 영상은 하이라이트를 뽑기 어렵습니다.
    const lengthFit = source.duration === null ? 0 : source.duration >= 15 && source.duration <= 600 ? 0.25 : 0;
    // 주제의 Commons 분류·대표 영상은 이름이 없어도 확실히 관련 있으므로 앞에 둡니다.
    const trusted = source.trusted ? 0.4 : 0;
    // 사용자가 직접 넣은 링크는 어떤 검색 결과보다도 먼저 씁니다.
    const pasted = source.id.startsWith("public:") ? 1000 : 0;
    // 검색어에 없는 성별·지향 단어가 제목에 있으면( Gay Sex 같은 결과) 걸러냅니다.
    const mismatched = ORIENTATION_WORDS.some(word => title.includes(word) && !askedWords.has(word));
    return { source, score: source.relevance + titleHit + lengthFit + trusted + pasted, mismatched };
  });
  const clean = scored.filter(item => !item.mismatched);
  // 맞는 결과가 하나도 없을 때만 걸러내지 않고 원래대로 돌려줍니다.
  return (clean.length ? clean : scored).sort((a, b) => b.score - a.score).map(entry => entry.source);
}

/** 크기 제한을 지키면서 영상을 내려받습니다. */
export async function downloadSource(
  source: SourceVideo,
  onProgress: (ratio: number) => void,
  signal?: AbortSignal,
  maxBytes = MAX_SOURCE_BYTES
): Promise<Blob> {
  // 직접 올린 파일은 이미 기기에 있으므로 크기 제한 없이 그대로 씁니다.
  if (source.file) {
    onProgress(1);
    return source.file;
  }
  // 원래 주소 → 프록시 → 다른 주소들 순서로, 받아질 때까지 시도합니다. 모두 실패하면 마지막 오류를 알려 줍니다.
  const urls = [source.mediaUrl, source.fallbackUrl, ...(source.alternates ?? [])].filter((url, i, list): url is string => Boolean(url) && list.indexOf(url) === i);
  let lastError: unknown = new Error("다운로드 실패");
  for (const url of urls) {
    try {
      return await downloadFrom(url, source.bytes, onProgress, signal, maxBytes);
    } catch (error) {
      if (signal?.aborted) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

async function downloadFrom(
  url: string,
  expectedBytes: number | null,
  onProgress: (ratio: number) => void,
  signal: AbortSignal | undefined,
  maxBytes: number
): Promise<Blob> {
  // 받는 도중 데이터가 한동안 안 오면(서버가 멈춤) 이 영상은 포기하고 다음으로 넘어갑니다.
  // 첫 응답과 조각을 받을 때마다 시간을 새로 세므로, 느려도 계속 오면 끝까지 받습니다.
  const controller = new AbortController();
  const onAbort = () => controller.abort(signal?.reason);
  if (signal?.aborted) controller.abort(signal.reason);
  else signal?.addEventListener("abort", onAbort, { once: true });
  let stalled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      stalled = true;
      controller.abort();
    }, STALL_TIMEOUT_MS);
  };
  const stallError = () => new Error(`다운로드 실패: ${STALL_TIMEOUT_MS / 1000}초 동안 응답이 없었어요`);
  try {
    arm();
    let response: Response;
    try {
      response = await fetch(url, { signal: controller.signal });
    } catch (error) {
      throw stalled ? stallError() : error;
    }
    if (!response.ok || !response.body) {
      const detail = (await response.json().catch(() => null))?.error;
      throw new Error(detail ? `다운로드 실패: ${detail}` : `다운로드 실패 (${response.status})`);
    }
    const total = Number(response.headers.get("content-length")) || expectedBytes || 0;
    if (total > maxBytes) throw new Error("파일이 너무 커서 건너뛰었어요.");
    const reader = response.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let received = 0;
    for (;;) {
      arm();
      let part: ReadableStreamReadResult<Uint8Array<ArrayBuffer>>;
      try {
        part = await reader.read();
      } catch (error) {
        throw stalled ? stallError() : error;
      }
      if (part.done) break;
      received += part.value.byteLength;
      if (received > maxBytes) {
        await reader.cancel();
        throw new Error("파일이 너무 커서 건너뛰었어요.");
      }
      chunks.push(part.value);
      if (total) onProgress(Math.min(1, received / total));
    }
    onProgress(1);
    return new Blob(chunks, { type: response.headers.get("content-type") ?? "video/mp4" });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
