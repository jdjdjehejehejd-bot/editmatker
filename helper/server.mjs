// editmatker 도우미
//
// 브라우저는 YouTube·Reddit 영상을 직접 내려받을 수 없으므로(CORS, 서명된 스트림 주소),
// 도우미가 yt-dlp로 영상을 받아 웹앱에 넘겨 줍니다.
// Render에 올리면 이 서버 하나가 웹앱(dist)·검색·영상 프록시(api/*.ts)·도우미를 모두 맡습니다.
//
//   pnpm build && pnpm helper   # http://localhost:8787 (웹앱 + API + 도우미)
//
// 필요: yt-dlp (필수), ffmpeg (있으면 영상+소리 병합, 없으면 소리 포함 단일 파일로 받음)
// 환경 변수:
//   EDITMATKER_PORT        포트 (기본 8787)
//   EDITMATKER_HOST        접속을 받을 주소 (기본 127.0.0.1, 외부 직접 수신 시에만 0.0.0.0)
//   EDITMATKER_YTDLP       yt-dlp 실행 파일 경로 (기본 "yt-dlp")
//   EDITMATKER_YTDLP_ARGS  yt-dlp에 덧붙일 인자 (예: "--cookies-from-browser chrome")
//   EDITMATKER_ORIGINS     추가로 허용할 웹앱 주소 (쉼표 구분)

import { spawn, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { lstat, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fetchPublicResource, isSafeWebsiteUrl, searchSite } from "./site-search.mjs";

const PORT = Number(process.env.EDITMATKER_PORT) || 8787;
const HOST = process.env.EDITMATKER_HOST || "127.0.0.1";
const YTDLP = process.env.EDITMATKER_YTDLP || "yt-dlp";
const EXTRA_ARGS = (process.env.EDITMATKER_YTDLP_ARGS || "").split(/\s+/).filter(Boolean);
// Render의 Secret Files에 쿠키를 /opt/render/cookies.txt 로 올려 두면 자동으로 씁니다.
// YouTube가 데이터센터 IP를 "봇이 아닌지 확인"으로 막을 때 로그인 쿠키가 있으면 통과합니다.
const COOKIE_FILE = process.env.EDITMATKER_COOKIES || "/opt/render/cookies.txt";
const USE_COOKIES = existsSync(COOKIE_FILE) && !EXTRA_ARGS.some(arg => arg.startsWith("--cookies"));
const CACHE_DIR = path.join(tmpdir(), "editmatker-cache");
const CACHE_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_FILESIZE = "150M";
const MAX_DURATION = 25 * 60;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(HERE, "..", "dist");
// 웹앱과 함께 쓰는 검색·영상 프록시(api/*.ts)를 Node에서 바로 실행할 수 있게 묶은 파일. `pnpm build`가 만듭니다.
const SERVER_DIST = path.resolve(HERE, "..", "server-dist", "index.mjs");
const USER_AGENT = "editmatker/2.0 (local helper)";
const MAX_SITE_REQUEST_BYTES = 12_000;
const MAX_SITE_MEDIA_BYTES = 80 * 1024 * 1024;
const SITE_MEDIA_TTL_MS = 2 * 60 * 60 * 1000;
const siteMediaUrls = new Map();
const siteSearchCache = new Map();

const EXTRA_ORIGINS = (process.env.EDITMATKER_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
const ORIGIN_PATTERNS = [
  /^https:\/\/editmatker(-[a-z0-9-]+)?\.vercel\.app$/,
  /^https:\/\/[a-z0-9-]+\.onrender\.com$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];

export function isAllowedOrigin(origin) {
  return Boolean(origin) && (EXTRA_ORIGINS.includes(origin) || ORIGIN_PATTERNS.some(rе => rе.test(origin)));
}

const PUBLIC_VIDEO_HOSTS = new Set([
  "tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com",
  "x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com",
  "vimeo.com", "www.vimeo.com",
  "facebook.com", "www.facebook.com", "m.facebook.com", "fb.watch",
]);

// 성인 사이트는 개별 영상 페이지(viewkey)만 받습니다. 검색으로 찾은 주소를 yt-dlp에 넘길 때 씁니다.
const ADULT_VIDEO_HOSTS = new Set(["pornhub.com", "www.pornhub.com", "pornhub.net", "www.pornhub.net"]);

/** TikTok·X·Vimeo·Facebook의 공개 동영상 페이지만 통과시킵니다. */
export function isPublicExternalVideoUrl(url) {
  const host = url.hostname.toLowerCase();
  if (url.hash) return false;
  if (ADULT_VIDEO_HOSTS.has(host)) {
    if (!/^\/view_video\.php$/.test(url.pathname)) return false;
    const keys = url.searchParams.getAll("viewkey");
    return keys.length === 1 && /^[A-Za-z0-9_-]{6,24}$/.test(keys[0]) && [...url.searchParams.keys()].every(key => key === "viewkey");
  }
  if (!PUBLIC_VIDEO_HOSTS.has(host)) return false;
  const path = url.pathname;
  if (["tiktok.com", "www.tiktok.com", "m.tiktok.com"].includes(host)) return /^\/@[^/]+\/video\/\d+\/?$/.test(path) && !url.search;
  if (["vm.tiktok.com", "vt.tiktok.com"].includes(host) || host === "fb.watch") return /^\/[A-Za-z0-9_-]+\/?$/.test(path) && !url.search;
  if (["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"].includes(host)) return /^\/(?:[^/]+\/status\/\d+|i\/(?:web\/)?status\/\d+)\/?$/i.test(path) && !url.search;
  if (["vimeo.com", "www.vimeo.com"].includes(host)) return /^\/(?:\d+|groups\/[^/]+\/videos\/\d+|channels\/[^/]+\/\d+|showcase\/\d+\/video\/\d+|album\/\d+\/video\/\d+)\/?$/i.test(path) && !url.search;
  if (["facebook.com", "www.facebook.com", "m.facebook.com"].includes(host)) {
    if (/^\/(?:watch|video\.php)\/?$/i.test(path)) {
      const ids = url.searchParams.getAll("v");
      return ids.length === 1 && /^\d+$/.test(ids[0]) && [...url.searchParams.keys()].every(key => key === "v");
    }
    return /^\/(?:reel\/\d+|share\/[vr]\/[A-Za-z0-9_-]+|videos\/(?:[^/]+\/)?\d+|[^/]+\/videos\/\d+)\/?$/i.test(path) && !url.search;
  }
  return false;
}

/** yt-dlp에는 명시된 공개 영상 URL 또는 기존 YouTube·Reddit 주소만 넘깁니다. */
export function isAllowedMediaUrl(value) {
  try {
    const url = new URL(value);
    const authority = /^https:\/\/([^/?#]+)/i.exec(value)?.[1] ?? "";
    if (url.protocol !== "https:" || url.username || url.password || url.port || authority.includes(":")) return false;
    if (isPublicExternalVideoUrl(url)) return true;
    return ["youtube.com", "youtu.be", "reddit.com", "redd.it"].some(host => url.hostname === host || url.hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}

const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
const FORMAT = hasFfmpeg
  ? "bv*[height<=480][ext=mp4]+ba[ext=m4a]/b[height<=480][ext=mp4]/bv*[height<=480]+ba/b[height<=480]/b"
  : "b[height<=480][ext=mp4]/b[ext=mp4]/b";

// 외부 프로세스의 원문에는 쿠키·URL·검색어가 들어갈 수 있으므로 원문을 기록하지 않는다.
// 원인을 좁히는 고정된 예외 종류와 라이브러리 프레임만 허용 목록으로 남긴다.
export function safeYtdlpDiagnostic(stderr) {
  const types = ["PermissionError", "FileNotFoundError", "IsADirectoryError", "NotADirectoryError", "OSError", "LoadError", "CookieLoadError", "ValueError", "TypeError", "RuntimeError", "ImportError", "ModuleNotFoundError", "JSONDecodeError", "HTTPError", "URLError", "SSLError", "TimeoutError", "ExtractorError", "DownloadError"];
  const lines = stderr.split(/\r?\n/);
  const exceptions = [];
  const frames = [];
  for (const line of lines) {
    const type = types.find(t => new RegExp(`^(?:[\\w.]+\\.)?${t}(?::|$)`).test(line.trim()));
    if (type && !exceptions.includes(type)) exceptions.push(type);
    const frame = line.match(/^\s*File "[^"]*(yt_dlp[\\/](?:YoutubeDL|cookies|__main__|utils|networking|extractor)[^"\\/]*)\.py", line (\d+)/);
    if (frame) {
      const component = frame[1].includes("cookies") ? "cookies" : frame[1].includes("YoutubeDL") ? "YoutubeDL" : frame[1].includes("__main__") ? "main" : frame[1].includes("networking") ? "networking" : frame[1].includes("extractor") ? "extractor" : "utils";
      frames.push(`${component}:${frame[2]}`);
    }
  }
  const flags = [];
  if (/\[Errno 13\]|permission denied/i.test(stderr)) flags.push("permission_denied");
  if (/\[Errno 30\]|read-only file system/i.test(stderr)) flags.push("read_only_filesystem");
  if (/cookies?/i.test(stderr)) flags.push("cookies_related");
  if (/not a valid Netscape format cookies file/i.test(stderr)) flags.push("invalid_cookie_format");
  if (/sign in to confirm you.re not a bot/i.test(stderr)) flags.push("bot_verification");
  return { exceptions: exceptions.slice(-8), frames: frames.slice(-12), flags };
}

async function run(args, timeoutMs, { includeAuth = true } = {}) {
  let cookieDir;
  try {
    let cookieArgs = [];
    if (includeAuth && USE_COOKIES) {
      // yt-dlp는 종료할 때 쿠키를 다시 쓴다. Secret File 대신 요청별 사본을 쓴다.
      try {
        cookieDir = await mkdtemp(path.join(tmpdir(), "editmatker-cookie-"));
        const copy = path.join(cookieDir, "cookies.txt");
        await writeFile(copy, await readFile(COOKIE_FILE), { mode: 0o600, flag: "wx" });
        cookieArgs = ["--cookies", copy];
      } catch {
        console.error("[ytdlp]", JSON.stringify({ stage: "cookie_copy", code: "failed" }));
        throw new Error("쿠키를 준비하지 못했어요.");
      }
    }
    return await new Promise((resolve, reject) => {
    const child = spawn(YTDLP, [...(includeAuth ? EXTRA_ARGS : []), ...cookieArgs, ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, timeoutMs);
    child.stdout.on("data", chunk => (stdout += chunk));
    child.stderr.on("data", chunk => { stderr = (stderr + chunk).slice(-65536); });
    child.on("error", error => {
      clearTimeout(timer);
      console.error("[ytdlp]", JSON.stringify({ stage: "spawn", code: error.code === "ENOENT" ? "ENOENT" : "other" }));
      reject(new Error("영상 처리에 실패했어요. 잠시 후 다시 시도해 주세요."));
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else {
        console.error("[ytdlp]", JSON.stringify({ stage: args.includes("--version") ? "version" : args.includes("--dump-single-json") ? "search" : "media", code, signal, timedOut, ...safeYtdlpDiagnostic(stderr) }));
        reject(new Error("영상 처리에 실패했어요. 잠시 후 다시 시도해 주세요."));
      }
    });
    });
  } finally {
    if (cookieDir) await rm(cookieDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function ytdlpVersion() {
  try {
    return (await run(["--version"], 10_000)).trim();
  } catch {
    return null;
  }
}

const cachedYtdlpVersion = ytdlpVersion();

// statfs는 공유 파일시스템 전체를 보여 줄 수 있으므로 디렉터리의 할당 블록을 합산한다.
// 심볼릭 링크는 따라가지 않으며, 사라졌거나 읽을 수 없는 항목은 오류 수로 표시한다.
export async function measureTmpUsage(root) {
  const pending = [root];
  const seen = new Set();
  let allocatedBytes = 0;
  let errors = 0;
  while (pending.length) {
    const entry = pending.pop();
    try {
      const info = await lstat(entry);
      const key = `${info.dev}:${info.ino}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (Number.isFinite(info.blocks)) allocatedBytes += info.blocks * 512;
      else errors++;
      if (info.isDirectory()) {
        for (const name of await readdir(entry)) pending.push(path.join(entry, name));
      }
    } catch {
      errors++;
    }
  }
  return { allocatedBytes, errors };
}

let tmpSample = null;
let tmpScanRunning = false;
let nextTmpScan = 0;
function sampleTmpUsage() {
  if (tmpScanRunning || Date.now() < nextTmpScan) return;
  tmpScanRunning = true;
  nextTmpScan = Date.now() + 60_000;
  void measureTmpUsage(tmpdir()).then(sample => {
    tmpSample = sample;
    console.log(`[tmp] dir_allocated_bytes=${sample.allocatedBytes} scan_errors=${sample.errors}`);
  }).finally(() => { tmpScanRunning = false; });
}

async function searchYouTube(query, limit) {
  const out = await run(["--flat-playlist", "--dump-single-json", "--no-warnings", `ytsearch${limit}:${query}`], 30_000);
  const data = JSON.parse(out);
  return (data.entries ?? []).filter(e => e && typeof e.id === "string").map(e => ({
    id: e.id,
    title: e.title,
    channel: e.channel ?? e.uploader ?? null,
    duration: e.duration ?? null,
    url: e.url?.startsWith("http") ? e.url : `https://www.youtube.com/watch?v=${e.id}`,
    thumbnail: [...(e.thumbnails ?? [])].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url ?? null,
    live: e.live_status === "is_live" || e.live_status === "is_upcoming",
  }));
}

// 성인 사이트: 검색 결과 페이지를 먼저 직접 읽고(1~3초), 막히면 영상 받기와 같은 경로(yt-dlp)로 넘어갑니다.
const ORIENTATION_WORDS = ["gay", "lesbian", "trans", "transgender", "shemale", "bisexual", "sissy"];

/** 검색어가 제목에 들어 있는 결과를 앞세우고, 원치 않는 성별·지향 단어가 있는 결과는 뒤로 밀어냅니다. */
export function rankAdultResults(entries, query) {
  const tokens = String(query ?? "").toLocaleLowerCase().split(/[\s,;|]+/).map(t => t.trim()).filter(t => t.length >= 2);
  const asked = String(query ?? "").toLocaleLowerCase();
  if (!tokens.length) return entries;
  const scored = entries.map(entry => {
    const title = String(entry.title ?? "").toLocaleLowerCase();
    const score = tokens.filter(t => title.includes(t)).length / tokens.length;
    const penalty = ORIENTATION_WORDS.some(w => title.includes(w) && !asked.includes(w)) ? 1 : 0;
    return { entry, score, penalty };
  }).sort((a, b) => a.penalty - b.penalty || b.score - a.score);
  const matched = scored.filter(item => item.score > 0 && item.penalty === 0);
  return (matched.length ? matched : scored).map(item => item.entry);
}

async function searchPornhub(query) {
  // 빠른 길: 검색 결과 페이지를 직접 읽어 옵니다(보통 1~3초). 실패했을 때만 느린 yt-dlp 검색으로 넘어갑니다.
  try {
    const fast = await Promise.race([
      searchSite("https://www.pornhub.com/", query),
      new Promise((_, reject) => setTimeout(() => reject(new Error("시간 초과")), 12_000)),
    ]);
    const entries = (fast?.entries ?? []).filter(entry => entry && typeof entry.url === "string");
    if (entries.length) return { entries, scanned: fast.scanned || 1 };
    console.error("[pornhub]", JSON.stringify({ stage: "html", entries: 0 }));
  } catch (error) {
    console.error("[pornhub]", JSON.stringify({ stage: "html", error: String(error?.message ?? error).slice(0, 80) }));
  }
  const out = await run(["--flat-playlist", "--dump-single-json", "--no-warnings", `https://www.pornhub.com/video/search?search=${encodeURIComponent(query)}`], 25_000, { includeAuth: false });
  const data = JSON.parse(out);
  const entries = [];
  for (const entry of (data.entries ?? [])) {
    if (!entry || typeof entry.url !== "string") continue;
    const url = entry.url.replace(/^http:/, "https:");
    const viewkey = new URL(url).searchParams.get("viewkey");
    const title = String(entry.title ?? "").trim();
    if (!viewkey || !title) continue;
    entries.push({ id: `pornhub-${viewkey}`, url, pageUrl: url, title: title.slice(0, 240), description: "", relevance: 1 });
  }
  return { entries: rankAdultResults(entries, query).slice(0, 16), scanned: 1 };
}

async function searchReddit(query, limit) {
  const url = new URL("https://www.reddit.com/search.json");
  url.search = new URLSearchParams({ q: query, sort: "relevance", t: "all", type: "link", limit: String(limit), raw_json: "1", include_over_18: "off" }).toString();
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Reddit 응답 오류 (${response.status})`);
  return response.json();
}

const mediaTransfers = new Map();

async function downloadMedia(mediaUrl, outputPrefix) {
  const parsed = new URL(mediaUrl);
  const includeAuth = !isPublicExternalVideoUrl(parsed);
  await mkdir(CACHE_DIR, { recursive: true });
  const out = await run(
    [
      "-f", FORMAT,
      ...(hasFfmpeg ? ["--merge-output-format", "mp4"] : []),
      "--max-filesize", MAX_FILESIZE,
      "--match-filters", `duration <=? ${MAX_DURATION} & !is_live`,
      "--no-playlist",
      "--no-warnings",
      "-o", path.join(CACHE_DIR, `${outputPrefix}.%(ext)s`),
      "--print", "after_move:filepath",
      mediaUrl,
    ],
    5 * 60_000,
    { includeAuth }
  );
  const file = out.trim().split("\n").filter(Boolean).pop();
  if (!file || !existsSync(file)) throw new Error("영상이 너무 길거나 커서 받지 않았어요.");
  return file;
}

function acquireMedia(mediaUrl) {
  const key = createHash("sha1").update(mediaUrl).digest("hex").slice(0, 20);
  let transfer = mediaTransfers.get(key);
  if (!transfer || transfer.closing) {
    const outputPrefix = `${key}-${randomUUID()}`;
    transfer = { users: 0, file: null, closing: false, promise: null };
    mediaTransfers.set(key, transfer);
    transfer.promise = downloadMedia(mediaUrl, outputPrefix).then(file => {
      transfer.file = file;
      return file;
    }).catch(async error => {
      transfer.closing = true;
      if (mediaTransfers.get(key) === transfer) mediaTransfers.delete(key);
      const prefix = `${outputPrefix}.`;
      await Promise.all((await readdir(CACHE_DIR).catch(() => [])).filter(name => name.startsWith(prefix)).map(name => rm(path.join(CACHE_DIR, name), { force: true }).catch(() => {})));
      throw error;
    });
  }

  transfer.users++;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    transfer.users--;
    if (transfer.users === 0) {
      transfer.closing = true;
      if (mediaTransfers.get(key) === transfer) mediaTransfers.delete(key);
      if (transfer.file) void rm(transfer.file, { force: true }).catch(() => {});
    }
  };

  return transfer.promise.then(file => ({ file, release }), error => {
    release();
    throw error;
  });
}

async function cleanCache() {
  const now = Date.now();
  for (const name of await readdir(CACHE_DIR).catch(() => [])) {
    const file = path.join(CACHE_DIR, name);
    const info = await stat(file).catch(() => null);
    if (info && now - info.mtimeMs > CACHE_TTL_MS) await rm(file, { force: true });
  }
}

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png" };

async function serveStatic(req, res, pathname) {
  if (!existsSync(DIST_DIR)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("웹앱이 아직 빌드되지 않았어요. `pnpm build`를 먼저 실행하세요.");
  }
  const target = path.resolve(DIST_DIR, `.${decodeURIComponent(pathname)}`);
  const file = target.startsWith(DIST_DIR) && existsSync(target) && (await stat(target)).isFile() ? target : path.join(DIST_DIR, "index.html");
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req, limit = MAX_SITE_REQUEST_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error("요청이 너무 커요.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function isKnownVideoFile(url) {
  try { return /\.(?:mp4|m4v|mov|webm|ogv)(?:$|[?#])/i.test(new URL(url).href); }
  catch { return false; }
}

function isDiscoveredSiteMedia(url) {
  const expiry = siteMediaUrls.get(url);
  if (!expiry) return false;
  if (expiry < Date.now()) {
    siteMediaUrls.delete(url);
    return false;
  }
  return true;
}

function rememberSiteMedia(url) {
  siteMediaUrls.set(url, Date.now() + SITE_MEDIA_TTL_MS);
  if (siteMediaUrls.size > 5000) siteMediaUrls.delete(siteMediaUrls.keys().next().value);
}

async function serveSiteMedia(mediaUrl, res, fetchMedia = fetchPublicResource) {
  const { response } = await fetchMedia(mediaUrl, { maxBytes: MAX_SITE_MEDIA_BYTES, accept: "video/*,application/octet-stream;q=0.8,*/*;q=0.2" });
  const contentType = String(response.headers["content-type"] ?? "").split(";")[0].toLowerCase();
  const length = Number(response.headers["content-length"]);
  if ((!contentType.startsWith("video/") && !isKnownVideoFile(mediaUrl)) || (Number.isFinite(length) && length > MAX_SITE_MEDIA_BYTES)) {
    response.resume();
    return sendJson(res, 415, { error: "사이트에서 바로 받을 수 있는 공개 영상 파일만 사용할 수 있어요." });
  }
  const headers = {
    "Content-Type": contentType.startsWith("video/") ? contentType : "video/mp4",
    "Cache-Control": "no-store",
  };
  if (Number.isFinite(length) && length > 0) headers["Content-Length"] = String(length);
  res.writeHead(200, headers);
  let received = 0;
  const limiter = new Transform({
    transform(chunk, _encoding, callback) {
      received += chunk.length;
      callback(received > MAX_SITE_MEDIA_BYTES ? new Error("website video too large") : null, received <= MAX_SITE_MEDIA_BYTES ? chunk : undefined);
    },
  });
  try {
    await pipeline(response, limiter, res);
  } catch {
    if (!res.destroyed) res.destroy();
  }
}

// --- 웹앱과 함께 쓰는 API 프록시(api/*.ts) 연결 ---------------------------------
// Vercel 함수로 쓰던 핸들러를 그대로 불러 씁니다. 빌드 전에는 없으므로 한 번만 확인합니다.
let apiBundle;
async function apiHandlers() {
  if (apiBundle !== undefined) return apiBundle;
  apiBundle = existsSync(SERVER_DIST) ? await import(pathToFileURL(SERVER_DIST).href) : null;
  return apiBundle;
}

/** Node 요청을 핸들러가 받는 Request로 바꿉니다 */
function toRequest(req, url) {
  return new Request(new URL(`${url.pathname}${url.search}`, `http://${req.headers.host ?? "localhost"}`), { method: "GET", headers: req.headers });
}

/** 핸들러가 돌려준 Response를 그대로 흘려보냅니다(영상 스트리밍 포함) */
async function pipeWebResponse(res, response) {
  res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
  if (!response.body) return res.end();
  Readable.fromWeb(response.body).pipe(res);
}

export function createHelperServer({ siteSearcher = searchSite, siteMediaFetcher = fetchPublicResource } = {}) {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const origin = req.headers.origin;
    if (origin && isAllowedOrigin(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Private-Network", "true");
      res.setHeader("Access-Control-Expose-Headers", "Content-Length");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    } else if (origin && url.pathname.startsWith("/api/")) {
      return sendJson(res, 403, { error: "허용되지 않은 웹앱 주소예요." });
    }
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "GET, POST");
      res.writeHead(204);
      return res.end();
    }
    if (req.method !== "GET" && !(req.method === "POST" && url.pathname === "/api/site/search")) return sendJson(res, 405, { error: "지원하지 않는 요청이에요." });

    try {
      if (url.pathname === "/api/site/search") {
        if (!origin || !isAllowedOrigin(origin)) return sendJson(res, 403, { error: "허용된 웹앱 주소예요." });
        const body = await readJsonBody(req);
        const siteUrl = String(body?.siteUrl ?? "").trim();
        const query = String(body?.query ?? "").trim().slice(0, 200);
        if (!isSafeWebsiteUrl(siteUrl)) return sendJson(res, 400, { error: "HTTPS 공개 웹사이트 주소를 확인해 주세요." });
        if (!query) return sendJson(res, 400, { error: "검색할 주제를 입력해 주세요." });
        const cacheKey = `${siteUrl}\n${query.toLocaleLowerCase()}`;
        const cached = siteSearchCache.get(cacheKey);
        let result;
        if (cached && cached.expiresAt > Date.now()) result = cached.result;
        else {
          const host = new URL(siteUrl).hostname.toLowerCase();
          result = ADULT_VIDEO_HOSTS.has(host) ? await searchPornhub(query) : await siteSearcher(siteUrl, query);
          const entries = [];
          for (const entry of (result.entries ?? []).slice(0, 16)) {
            if (!entry?.url || (!isSafeWebsiteUrl(entry.url) && !isAllowedMediaUrl(entry.url))) continue;
            if (!entry.embedded && isSafeWebsiteUrl(entry.url)) rememberSiteMedia(entry.url);
            entries.push(entry);
          }
          result = { entries, scanned: Math.min(12, Math.max(0, Number(result.scanned) || 0)) };
          siteSearchCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60_000, result });
          if (siteSearchCache.size > 500) siteSearchCache.delete(siteSearchCache.keys().next().value);
        }
        return sendJson(res, 200, result);
      }
      if (url.pathname === "/api/health") {
        const healthStarted = performance.now();
        sampleTmpUsage();
        const version = await cachedYtdlpVersion;
        res.once("finish", () => {
          const durationMs = Math.round(performance.now() - healthStarted);
          console.log(`[health] duration_ms=${durationMs} tmp_dir_allocated_bytes=${tmpSample?.allocatedBytes ?? "unknown"} tmp_scan_errors=${tmpSample?.errors ?? "unknown"}`);
        });
        return sendJson(res, 200, { ok: true, ytDlp: version, ffmpeg: hasFfmpeg, cookies: USE_COOKIES });
      }
      if (url.pathname === "/api/youtube/search" || url.pathname === "/api/reddit/search") {
        const q = (url.searchParams.get("q") ?? "").trim().slice(0, 200);
        const limit = Math.min(25, Math.max(1, Number(url.searchParams.get("limit")) || 12));
        if (!q) return sendJson(res, 400, { error: "검색어가 비어 있어요." });
        const result = url.pathname.startsWith("/api/youtube") ? { entries: await searchYouTube(q, limit) } : await searchReddit(q, limit);
        return sendJson(res, 200, result);
      }
      if (url.pathname === "/api/reddit" || url.pathname === "/api/stock") {
        const api = await apiHandlers();
        if (!api) return sendJson(res, 501, { error: "검색 프록시가 아직 빌드되지 않았어요. `pnpm build`를 먼저 실행하세요." });
        return pipeWebResponse(res, await (url.pathname === "/api/reddit" ? api.reddit : api.stock)(toRequest(req, url)));
      }
      if (url.pathname === "/api/media") {
        const mediaUrl = url.searchParams.get("url") ?? "";
        // 스톡·Internet Archive·음악처럼 브라우저가 직접 못 받는 파일은 프록시로 그대로 흘려보냅니다.
        // 프록시가 받을 수 없는 주소(400)면 아래 yt-dlp 경로로 넘어갑니다(YouTube·Reddit 페이지).
        const api = await apiHandlers();
        if (api?.media) {
          const proxied = await api.media(toRequest(req, url));
          if (proxied.status !== 400) return await pipeWebResponse(res, proxied);
        }
        if (!isAllowedMediaUrl(mediaUrl)) {
          if (!isDiscoveredSiteMedia(mediaUrl)) return sendJson(res, 400, { error: "지원하는 공개 영상 주소만 받을 수 있어요." });
          return await serveSiteMedia(mediaUrl, res, siteMediaFetcher);
        }
        const { file, release } = await acquireMedia(mediaUrl);
        let released = false;
        const cleanup = () => {
          if (released) return;
          released = true;
          release();
        };
        res.once("finish", cleanup);
        res.once("close", cleanup);
        try {
          if (res.destroyed) return cleanup();
          const info = await stat(file);
          res.writeHead(200, { "Content-Type": file.endsWith(".webm") ? "video/webm" : "video/mp4", "Content-Length": info.size, "Cache-Control": "no-store" });
          const stream = createReadStream(file);
          stream.once("error", () => {
            cleanup();
            if (!res.destroyed) res.destroy();
          });
          return stream.pipe(res);
        } catch (error) {
          cleanup();
          if (res.headersSent || res.destroyed) return res.destroy();
          throw error;
        }
      }
      if (url.pathname.startsWith("/api/")) return sendJson(res, 404, { error: "없는 경로예요." });
      return serveStatic(req, res, url.pathname);
    } catch {
      return sendJson(res, 502, { error: "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요." });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await mkdir(CACHE_DIR, { recursive: true });
  await cleanCache();
  setInterval(cleanCache, 10 * 60_000).unref();
  const version = await cachedYtdlpVersion;
  createHelperServer().listen(PORT, HOST, () => {
    const where = HOST === "127.0.0.1" ? `http://localhost:${PORT}` : `http://${HOST}:${PORT}`;
    console.log(`editmatker 도우미: ${where}`);
    console.log(version ? `  yt-dlp ${version} · ffmpeg ${hasFfmpeg ? "있음" : "없음 (단일 파일 형식으로 받음)"}` : "  ⚠ yt-dlp를 찾지 못했어요. https://github.com/yt-dlp/yt-dlp#installation 을 참고해 설치하세요.");
    console.log(existsSync(DIST_DIR) ? "  웹앱과 검색·영상 API도 이 서버가 함께 제공해요." : "  웹앱이 아직 빌드되지 않아 API·도우미만 제공해요(`pnpm build`).");
    if (USE_COOKIES) console.log("  쿠키 사용 중");
  });
}
