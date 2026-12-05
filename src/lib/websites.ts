import { fetchWithTimeout } from "./net";
import type { SearchReport, SourceVideo, TopicInfo } from "./sources";

export const MAX_SITE_URLS = 3;
const CACHE_TTL_MS = 3 * 60_000;
const resultCache = new Map<string, { at: number; sources: SourceVideo[]; scanned: number }>();

/** 사용자가 입력한 공개 웹사이트 주소를 HTTPS URL로 정리합니다. */
export function normalizeWebsiteUrl(value: string): string | null {
  try {
    const raw = value.trim();
    if (!raw || /\s/.test(raw)) return null;
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash || !hostname || hostname.includes(":")) return null;
    if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname) || hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local") || hostname.endsWith(".internal")) return null;
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

function helperMediaUrl(helper: string, pageUrl: string) {
  return `${helper.replace(/\/+$/, "")}/api/media?url=${encodeURIComponent(pageUrl)}`;
}

/** www와 성인 사이트 미러(.net ↔ .com)를 같은 사이트로 봅니다. */
function sameSite(a: URL, b: URL) {
  const key = (url: URL) => url.hostname.toLowerCase().replace(/^www\./, "").replace(/^pornhub\.net$/, "pornhub.com");
  return a.protocol === "https:" && b.protocol === "https:" && key(a) === key(b);
}

function websiteSource(entry: any, helper: string, siteUrl: string): SourceVideo | null {
  if (typeof entry?.url !== "string" || typeof entry?.pageUrl !== "string") return null;
  const media = entry.url;
  try {
    const mediaUrl = new URL(media);
    const pageUrl = new URL(entry.pageUrl);
    if (mediaUrl.protocol !== "https:" || mediaUrl.username || mediaUrl.password || mediaUrl.port || mediaUrl.hash || !sameSite(pageUrl, new URL(siteUrl))) return null;
    const title = String(entry.title || mediaUrl.pathname.split("/").filter(Boolean).at(-1) || "웹사이트 영상").slice(0, 240);
    return {
      id: `website:${String(entry.id || media).slice(0, 120)}`,
      provider: "웹사이트",
      title,
      author: mediaUrl.hostname,
      license: "사이트 이용약관 확인 필요",
      licenseUrl: null,
      reusable: false,
      trusted: false,
      tags: String(entry.description ?? "").slice(0, 800),
      pageUrl: pageUrl.href,
      mediaUrl: helperMediaUrl(helper, mediaUrl.href),
      poster: null,
      duration: null,
      bytes: null,
      relevance: Math.max(0, Math.min(10, Number(entry.relevance) || 1)),
      uploadWeight: 1,
    };
  } catch {
    return null;
  }
}

/** 주제별로 사용자가 입력한 웹사이트(공개 페이지 최대 12개)를 검색합니다. */
export async function searchWebsiteSources(siteUrls: string[], topic: TopicInfo, helper: string | null, signal?: AbortSignal): Promise<{ sources: SourceVideo[]; reports: SearchReport[] }> {
  if (!siteUrls.length) return { sources: [], reports: [] };
  if (!helper) {
    return { sources: [], reports: siteUrls.map(() => ({ provider: "웹사이트", usable: 0, scanned: 0, error: "사이트 검색 도우미에 연결할 수 없어요." })) };
  }
  const entries: SourceVideo[] = [];
  const reports: SearchReport[] = [];
  for (const siteUrl of siteUrls) {
    const query = [...new Set([topic.query, topic.label, topic.englishLabel].filter((value): value is string => Boolean(value?.trim())))]
      .join(" ").slice(0, 200);
    const key = `${helper}|${siteUrl}|${query.toLocaleLowerCase()}`;
    const cached = resultCache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      entries.push(...cached.sources);
      reports.push({ provider: "웹사이트", usable: cached.sources.length, scanned: cached.scanned });
      continue;
    }
    try {
      const response = await fetchWithTimeout(`${helper.replace(/\/+$/, "")}/api/site/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ siteUrl, query }),
        signal,
      }, 30_000);
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(typeof data?.error === "string" ? data.error : `사이트 검색 오류 (${response.status})`);
      const sources = (Array.isArray(data?.entries) ? data.entries : []).map((entry: any) => websiteSource(entry, helper, siteUrl)).filter((source: SourceVideo | null): source is SourceVideo => Boolean(source));
      const scanned = Math.max(0, Math.min(12, Number(data?.scanned) || 0));
      resultCache.set(key, { at: Date.now(), sources, scanned });
      entries.push(...sources);
      reports.push({ provider: "웹사이트", usable: sources.length, scanned });
    } catch (error) {
      if (signal?.aborted) throw error;
      reports.push({ provider: "웹사이트", usable: 0, scanned: 0, error: error instanceof Error ? error.message : String(error) });
    }
  }
  const unique = new Map(entries.map(source => [source.id, source]));
  return { sources: [...unique.values()], reports };
}
