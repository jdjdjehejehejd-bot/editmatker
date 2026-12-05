import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import https from "node:https";

const MAX_PAGES = 12;
const MAX_RESULTS = 16;
const MAX_HTML_BYTES = 1_000_000;
const MAX_REDIRECTS = 4;
const PAGE_TIMEOUT_MS = 10_000;
const SEARCH_TIMEOUT_MS = 25_000;
const VIDEO_EXT = /\.(?:mp4|m4v|mov|webm|ogv)(?:$|[?#])/i;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
// 성인 사이트 중 검색 결과를 직접 읽어 올 수 있는 곳. Pornhub는 영상 주소가 스크립트로만
// 만들어져서 크롤링으로는 하나도 못 찾습니다. 그래서 검색 결과 HTML을 파싱합니다.
const PORNHUB_HOSTS = new Set(["pornhub.com", "www.pornhub.com", "pornhub.net", "www.pornhub.net"]);
const PORNHUB_ORIGIN = "https://www.pornhub.com";
// 검색어에 없는데 성별·지향이 특정된 결과가 섞이면 사용자가 찾은 주제와 달라집니다.
const ORIENTATION_WORDS = ["gay", "lesbian", "trans", "transgender", "shemale", "bisexual", "sissy"];

export function isSafeWebsiteUrl(value) {
  try {
    const raw = String(value ?? "").trim();
    const url = new URL(raw);
    const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      !url.hash && hostname.length > 0 && !hostname.includes(":") && isIP(hostname) === 0 &&
      hostname !== "localhost" && !hostname.endsWith(".localhost") &&
      !hostname.endsWith(".local") && !hostname.endsWith(".internal");
  } catch {
    return false;
  }
}

function ipv4Bytes(address) {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  return parts;
}

function ipv6Bytes(address) {
  let value = address.toLowerCase().split("%")[0];
  if (value.includes(".")) {
    const lastColon = value.lastIndexOf(":");
    const embedded = ipv4Bytes(value.slice(lastColon + 1));
    if (!embedded) return null;
    value = `${value.slice(0, lastColon)}:${((embedded[0] << 8) | embedded[1]).toString(16)}:${((embedded[2] << 8) | embedded[3]).toString(16)}`;
  }
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) return null;
  const words = [...left, ...Array(missing).fill("0"), ...right].map(word => Number.parseInt(word, 16));
  if (words.length !== 8 || words.some(word => !Number.isInteger(word) || word < 0 || word > 0xffff)) return null;
  return words.flatMap(word => [word >> 8, word & 0xff]);
}

export function isPublicIpAddress(address) {
  const version = isIP(address);
  if (version === 4) {
    const bytes = ipv4Bytes(address);
    if (!bytes) return false;
    const [a, b, c] = bytes;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 168 || (b === 0 && c === 0) || (b === 0 && c === 2) || (b === 88 && c === 99))) return false;
    if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    return true;
  }
  if (version !== 6) return false;
  const bytes = ipv6Bytes(address);
  if (!bytes) return false;
  const mapped = bytes.slice(0, 10).every(byte => byte === 0) && bytes[10] === 0xff && bytes[11] === 0xff;
  if (mapped) return isPublicIpAddress(bytes.slice(12).join("."));
  // Accept only global-unicast allocation space; this excludes unspecified, loopback, ULA,
  // link-local, multicast, documentation, and transition ranges by default.
  if ((bytes[0] & 0xe0) !== 0x20) return false;
  if (bytes[0] === 0x20 && bytes[1] === 0x02) return false;
  if (bytes[0] === 0x20 && bytes[1] === 0x01 && bytes[2] === 0x0d && bytes[3] === 0xb8) return false;
  if (bytes[0] === 0x20 && bytes[1] === 0x01 && (bytes[2] & 0xfe) === 0) return false;
  return true;
}

async function publicAddresses(hostname, deadline) {
  if (isIP(hostname)) throw new Error("IP 주소 사이트는 지원하지 않아요.");
  let timer;
  const records = await Promise.race([
    lookup(hostname, { all: true, verbatim: true }),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("사이트 응답 시간이 초과됐어요.")), Math.max(1, deadline - Date.now())); }),
  ]).finally(() => clearTimeout(timer));
  if (!records.length || records.some(record => !isPublicIpAddress(record.address))) throw new Error("공개 웹사이트 주소만 확인할 수 있어요.");
  return records;
}

function validateUrl(value, expectedOrigin) {
  const url = value instanceof URL ? new URL(value.href) : new URL(value);
  if (!isSafeWebsiteUrl(url.href)) throw new Error("HTTPS 공개 웹사이트 주소를 확인해 주세요.");
  if (expectedOrigin && url.origin !== expectedOrigin) throw new Error("입력한 사이트와 다른 주소는 따라가지 않아요.");
  url.hash = "";
  return url;
}

async function requestOnce(url, records, accept, deadline) {
  const selected = records[0];
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => request.destroy(new Error("사이트 응답 시간이 초과됐어요.")), Math.max(1, deadline - Date.now()));
    const request = https.request(url, {
      method: "GET",
      headers: {
        // 성인 사이트는 브라우저가 아닌 프로그램을 막아 버리므로 일반 브라우저로 보입니다.
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: accept,
        "Accept-Language": "en-US,en;q=0.9",
        "Upgrade-Insecure-Requests": "1",
        // 성인 사이트는 연령 확인 쿠키가 없으면 403을 돌려줍니다.
        Cookie: "age_verified=1; accessAgeDisclaimerPH=1; platform=pc",
      },
      lookup: (_hostname, options, callback) => {
        if (options?.all) callback(null, [{ address: selected.address, family: selected.family }]);
        else callback(null, selected.address, selected.family);
      },
    }, response => {
      response.once("end", () => clearTimeout(timer));
      response.once("close", () => clearTimeout(timer));
      resolve(response);
    });
    request.setTimeout(PAGE_TIMEOUT_MS, () => request.destroy(new Error("사이트 응답 시간이 초과됐어요.")));
    request.once("error", error => { clearTimeout(timer); reject(error); });
    request.end();
  });
}

export async function fetchPublicResource(value, { expectedOrigin, maxBytes = MAX_HTML_BYTES, accept = "text/html,application/xhtml+xml,video/*,application/octet-stream;q=0.7,*/*;q=0.2", redirects = MAX_REDIRECTS, deadline = Date.now() + PAGE_TIMEOUT_MS } = {}) {
  const url = validateUrl(value, expectedOrigin);
  if (Date.now() >= deadline) throw new Error("사이트 응답 시간이 초과됐어요.");
  const records = await publicAddresses(url.hostname, deadline);
  const response = await requestOnce(url, records, accept, deadline);
  if (REDIRECTS.has(response.statusCode)) {
    const location = response.headers.location;
    response.resume();
    if (!location || redirects <= 0) throw new Error("사이트 이동이 너무 많아요.");
    const next = new URL(location, url);
    validateUrl(next, expectedOrigin);
    return fetchPublicResource(next.href, { expectedOrigin, maxBytes, accept, redirects: redirects - 1, deadline });
  }
  if (response.statusCode < 200 || response.statusCode >= 300) {
    response.resume();
    throw new Error(`사이트 응답 오류 (${response.statusCode ?? "unknown"})`);
  }
  const length = Number(response.headers["content-length"]);
  if (Number.isFinite(length) && length > maxBytes) {
    response.resume();
    throw new Error("사이트 페이지가 너무 커요.");
  }
  return { response, url: url.href };
}

async function readLimited(response, maxBytes) {
  const chunks = [];
  let length = 0;
  for await (const chunk of response) {
    length += chunk.length;
    if (length > maxBytes) {
      response.destroy();
      throw new Error("사이트 페이지가 너무 커요.");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function decodeHtml(value) {
  return String(value ?? "").replace(/&(?:amp|#38);/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)));
}

function attributes(tag) {
  const result = {};
  const regex = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  let match;
  while ((match = regex.exec(tag))) result[match[1].toLowerCase()] = decodeHtml(match[2] ?? match[3] ?? match[4] ?? "");
  return result;
}

function safeLink(value, baseUrl) {
  try {
    if (typeof value !== "string" || !value.trim()) return null;
    const url = new URL(value, baseUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash) return null;
    return url;
  } catch {
    return null;
  }
}

function youtubeEmbed(value, baseUrl) {
  const url = safeLink(value, baseUrl);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  const match = (host === "youtube.com" || host === "www.youtube.com" || host === "youtube-nocookie.com" || host === "www.youtube-nocookie.com") && url.pathname.match(/^\/embed\/([\w-]{11})\/?$/);
  return match ? `https://www.youtube.com/watch?v=${match[1]}` : null;
}

function extractPage(html, pageUrl) {
  const clean = html.replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const metas = [...clean.matchAll(/<meta\b[^>]*>/gi)].map(match => attributes(match[0]));
  const metaTitle = metas.find(attr => ["og:title", "twitter:title"].includes((attr.property ?? attr.name ?? "").toLowerCase()))?.content;
  const metaDescription = metas.find(attr => ["description", "og:description", "twitter:description"].includes((attr.name ?? attr.property ?? "").toLowerCase()))?.content;
  const title = decodeHtml(metaTitle ?? clean.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240);
  const description = decodeHtml(metaDescription ?? "").replace(/\s+/g, " ").trim().slice(0, 800);
  const text = decodeHtml(clean.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 6000);
  const media = new Set();
  const embeds = new Set();
  const links = [];
  for (const match of clean.matchAll(/<(video|source|meta|a|iframe)\b[^>]*>/gi)) {
    const tagName = match[1].toLowerCase();
    const attr = attributes(match[0]);
    if (tagName === "a") {
      continue;
    } else if (tagName === "iframe") {
      const embed = youtubeEmbed(attr.src, pageUrl);
      if (embed) embeds.add(embed);
    } else if (tagName === "meta") {
      const key = (attr.property ?? attr.name ?? "").toLowerCase();
      if (!["og:video", "og:video:url", "og:video:secure_url", "twitter:player:stream"].includes(key)) continue;
      const video = safeLink(attr.content, pageUrl);
      if (video && VIDEO_EXT.test(video.href)) media.add(video.href);
    } else {
      const source = safeLink(attr.src ?? attr["data-src"], pageUrl);
      if (!source) continue;
      const isVideoTag = tagName === "video";
      if (VIDEO_EXT.test(source.href) || isVideoTag || String(attr.type ?? "").toLowerCase().startsWith("video/")) media.add(source.href);
    }
  }
  for (const match of clean.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const attr = attributes(match[1]);
    const link = safeLink(attr.href, pageUrl);
    if (!link) continue;
    if (VIDEO_EXT.test(link.href)) media.add(link.href);
    else if (link.origin === new URL(pageUrl).origin && !/\.(?:pdf|jpe?g|png|gif|svg|css|js|zip|mp3|wav|m3u8)(?:$|[?#])/i.test(link.pathname)) {
      links.push({ url: link.href, text: decodeHtml(match[2].replace(/<[^>]+>/g, " ")).trim().slice(0, 180) });
    }
  }
  return { title, description, text, media: [...media], embeds: [...embeds], links };
}

function topicScore(query, text) {
  const source = text.toLocaleLowerCase();
  const tokens = String(query ?? "").toLocaleLowerCase().split(/[\s,;|]+/).map(token => token.trim()).filter(token => token.length >= 2);
  if (!tokens.length) return 0;
  const hits = tokens.filter(token => source.includes(token)).length;
  return hits ? hits / tokens.length : 0;
}

function queryTokens(query) {
  return [...new Set(String(query ?? "").toLocaleLowerCase().split(/[\s,;|]+/).map(token => token.trim()).filter(token => token.length >= 2))];
}

/** 제목이 검색어와 얼마나 맞는지(0~1). */
export function titleScore(query, title) {
  const tokens = queryTokens(query);
  if (!tokens.length) return 0;
  const text = String(title ?? "").toLocaleLowerCase();
  return tokens.filter(token => text.includes(token)).length / tokens.length;
}

/** 검색어에 없는 성별·지향 단어가 제목에 있으면 표시합니다. */
function orientationMismatch(query, title) {
  const asked = String(query ?? "").toLocaleLowerCase();
  const text = String(title ?? "").toLocaleLowerCase();
  return ORIENTATION_WORDS.some(word => text.includes(word) && !asked.includes(word)) ? 1 : 0;
}

/** 제목이 검색어에 맞고 원치 않는 성별·지향 단어가 없는 결과를 앞세웁니다. */
export function rankSiteEntries(entries, query) {
  if (!queryTokens(query).length) return entries;
  const scored = entries
    .map(entry => ({ entry, score: titleScore(query, entry.title), penalty: orientationMismatch(query, entry.title) }))
    .sort((a, b) => a.penalty - b.penalty || b.score - a.score || (Number(b.entry.relevance) || 0) - (Number(a.entry.relevance) || 0));
  // 맞는 결과가 하나라도 있으면 그것만 씁니다. 하나도 없을 때만 원래 순서를 그대로 돌려줍니다.
  const matched = scored.filter(item => item.score > 0 && item.penalty === 0);
  return (matched.length ? matched : scored).map(item => item.entry);
}

function pornhubDuration(text) {
  const match = String(text ?? "").trim().match(/^(\d+):(\d{2})$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** Pornhub 검색 결과 HTML에서 개별 영상 페이지를 뽑습니다. */
export function parsePornhubListing(html, query = "") {
  const entries = [];
  const seen = new Set();
  const blocks = String(html ?? "").matchAll(/<li\b[^>]*data-video-vkey="([\w-]+)"[^>]*>([\s\S]*?)(?=<li\b[^>]*data-video-vkey=|$)/gi);
  for (const block of blocks) {
    const key = block[1];
    if (!key || seen.has(key)) continue;
    const body = block[2];
    const anchor = /<a\b[^>]*>/i.exec(body)?.[0] ?? "";
    const inner = /<a\b[^>]*>([\s\S]*?)<\/a\s*>/i.exec(body)?.[1] ?? "";
    const title = decodeHtml(attributes(anchor).title ?? inner.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 240);
    if (!title) continue;
    const duration = pornhubDuration(decodeHtml(/<var\b[^>]*class="[^"]*duration[^"]*"[^>]*>([\s\S]*?)<\/var\s*>/i.exec(body)?.[1] ?? ""));
    const thumb = safeLink(/<img\b[^>]*\bdata-src="([^"]+)"/i.exec(body)?.[1] ?? /<img\b[^>]*\bsrc="([^"]+)"/i.exec(body)?.[1] ?? "", PORNHUB_ORIGIN)?.href ?? null;
    const pageUrl = `${PORNHUB_ORIGIN}/view_video.php?viewkey=${key}`;
    seen.add(key);
    entries.push({ id: `pornhub-${key}`, url: pageUrl, pageUrl, title, description: "", thumbnail: thumb, duration, relevance: titleScore(query, title) });
  }
  return entries;
}

async function searchPornhubSite(query, fetchPage) {
  const deadline = Date.now() + SEARCH_TIMEOUT_MS;
  const searchUrl = `${PORNHUB_ORIGIN}/video/search?search=${encodeURIComponent(String(query ?? "").slice(0, 200))}`;
  const page = await fetchPage(searchUrl, { expectedOrigin: PORNHUB_ORIGIN, maxBytes: MAX_HTML_BYTES, accept: "text/html,application/xhtml+xml", deadline });
  const type = String(page.response.headers["content-type"] ?? "text/html").toLowerCase();
  if (!type.includes("text/html") && !type.includes("application/xhtml+xml")) {
    page.response.resume();
    return { entries: [], scanned: 0 };
  }
  const html = await readLimited(page.response, MAX_HTML_BYTES);
  return { entries: rankSiteEntries(parsePornhubListing(html, query), query).slice(0, MAX_RESULTS), scanned: 1 };
}

export async function searchSite(siteUrl, query, { fetchPage = fetchPublicResource } = {}) {
  if (!isSafeWebsiteUrl(siteUrl)) throw new Error("HTTPS 공개 웹사이트 주소를 확인해 주세요.");
  const start = new URL(siteUrl);
  // Pornhub는 검색 결과를 직접 읽어 오는 전용 경로를 씁니다(크롤링으로는 영상 주소를 못 얻음).
  if (PORNHUB_HOSTS.has(start.hostname.toLowerCase())) return searchPornhubSite(query, fetchPage);
  const origin = start.origin;
  const queue = [{ url: start.href, depth: 0 }];
  const visited = new Set();
  const found = new Map();
  let scanned = 0;
  let attempted = 0;
  const searchDeadline = Date.now() + SEARCH_TIMEOUT_MS;
  while (queue.length && attempted < MAX_PAGES && found.size < MAX_RESULTS && Date.now() < searchDeadline) {
    const current = queue.shift();
    if (visited.has(current.url)) continue;
    visited.add(current.url);
    attempted++;
    let page;
    try {
      page = await fetchPage(current.url, { expectedOrigin: origin, maxBytes: MAX_HTML_BYTES, accept: "text/html,application/xhtml+xml", deadline: Math.min(searchDeadline, Date.now() + PAGE_TIMEOUT_MS) });
      const type = String(page.response.headers["content-type"] ?? "text/html").toLowerCase();
      if (!type.includes("text/html") && !type.includes("application/xhtml+xml")) {
        page.response.resume();
        continue;
      }
      const html = await readLimited(page.response, MAX_HTML_BYTES);
      scanned++;
      const parsed = extractPage(html, page.url ?? current.url);
      const pageTitle = parsed.title || new URL(current.url).hostname;
      const score = topicScore(query, `${pageTitle} ${parsed.description} ${parsed.text} ${current.url}`);
      for (const asset of parsed.media) {
        const id = createHash("sha256").update(asset).digest("hex").slice(0, 20);
        if (!found.has(asset)) found.set(asset, { id, url: asset, pageUrl: current.url, title: pageTitle, description: parsed.description, relevance: score });
      }
      for (const embed of parsed.embeds) {
        if (!found.has(embed)) found.set(embed, { id: `youtube-${embed.match(/[?&]v=([\w-]+)/)?.[1] ?? "embed"}`, url: embed, pageUrl: current.url, title: pageTitle, description: parsed.description, relevance: score, embedded: true });
      }
      if (current.depth < 2) {
        const nextLinks = parsed.links.filter(link => link.url.startsWith(origin) && !visited.has(link.url) && !/\/(?:login|log-in|signup|sign-up|account|checkout|cart|wp-admin)(?:\/|$)/i.test(new URL(link.url).pathname));
        nextLinks.sort((a, b) => topicScore(query, `${b.text} ${b.url}`) - topicScore(query, `${a.text} ${a.url}`));
        for (const link of nextLinks) {
          if (queue.length + attempted >= MAX_PAGES) break;
          if (!queue.some(entry => entry.url === link.url)) queue.push({ url: link.url, depth: current.depth + 1 });
        }
      }
    } catch {
      // One unavailable page should not prevent usable sources from other pages on the same site.
    }
  }
  const results = rankSiteEntries([...found.values()].sort((a, b) => b.relevance - a.relevance), query).slice(0, MAX_RESULTS);
  return { entries: results, scanned };
}
