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
import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath, pathToFileURL } from "node:url";

const PORT = Number(process.env.EDITMATKER_PORT) || 8787;
const HOST = process.env.EDITMATKER_HOST || "127.0.0.1";
const YTDLP = process.env.EDITMATKER_YTDLP || "yt-dlp";
const EXTRA_ARGS = (process.env.EDITMATKER_YTDLP_ARGS || "").split(/\s+/).filter(Boolean);
// Render의 Secret Files에 쿠키를 /opt/render/cookies.txt 로 올려 두면 자동으로 씁니다.
// YouTube가 데이터센터 IP를 "봇이 아닌지 확인"으로 막을 때 로그인 쿠키가 있으면 통과합니다.
const COOKIE_FILE = process.env.EDITMATKER_COOKIES || "/opt/render/cookies.txt";
const USE_COOKIES = existsSync(COOKIE_FILE) && !EXTRA_ARGS.some(arg => arg.startsWith("--cookies"));
if (USE_COOKIES) EXTRA_ARGS.push("--cookies", COOKIE_FILE);
const CACHE_DIR = path.join(tmpdir(), "editmatker-cache");
const CACHE_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_FILESIZE = "150M";
const MAX_DURATION = 25 * 60;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(HERE, "..", "dist");
// 웹앱과 함께 쓰는 검색·영상 프록시(api/*.ts)를 Node에서 바로 실행할 수 있게 묶은 파일. `pnpm build`가 만듭니다.
const SERVER_DIST = path.resolve(HERE, "..", "server-dist", "index.mjs");
const USER_AGENT = "editmatker/2.0 (local helper)";

const EXTRA_ORIGINS = (process.env.EDITMATKER_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
const ORIGIN_PATTERNS = [
  /^https:\/\/editmatker(-[a-z0-9-]+)?\.vercel\.app$/,
  /^https:\/\/[a-z0-9-]+\.onrender\.com$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];

export function isAllowedOrigin(origin) {
  return Boolean(origin) && (EXTRA_ORIGINS.includes(origin) || ORIGIN_PATTERNS.some(re => re.test(origin)));
}

/** 일반 출처(YouTube·Reddit)와 성인 사이트. 성인 사이트는 앱이 NSFW 모드일 때만 검색하지만,
 *  영상 프록시는 주소만 보고 받을지 정합니다(앱에서 검색한 주소를 그대로 받기 위해서). */
const MEDIA_HOSTS = ["youtube.com", "youtu.be", "reddit.com", "redd.it"];
const ADULT_HOSTS = ["pornhub.com", "xvideos.com", "xhamster.com", "spankbang.com", "redtube.com", "youporn.com", "xnxx.com", "redgifs.com", "x.com", "twitter.com"];

/** yt-dlp에 넘길 수 있는 https 주소인지 확인합니다. */
export function isAllowedMediaUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    return [...MEDIA_HOSTS, ...ADULT_HOSTS].some(host => url.hostname === host || url.hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}

const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
const FORMAT = hasFfmpeg
  ? "bv*[height<=480][ext=mp4]+ba[ext=m4a]/b[height<=480][ext=mp4]/bv*[height<=480]+ba/b[height<=480]/b"
  : "b[height<=480][ext=mp4]/b[ext=mp4]/b";

function run(args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(YTDLP, [...EXTRA_ARGS, ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.stdout.on("data", chunk => (stdout += chunk));
    child.stderr.on("data", chunk => (stderr += chunk));
    child.on("error", error => {
      clearTimeout(timer);
      reject(error.code === "ENOENT" ? new Error("yt-dlp가 설치되어 있지 않아요.") : error);
    });
    child.on("close", code => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr.trim().split("\n").pop() || `yt-dlp 종료 코드 ${code}`));
    });
  });
}

async function ytdlpVersion() {
  try {
    return (await run(["--version"], 10_000)).trim();
  } catch {
    return null;
  }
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

async function searchReddit(query, limit, nsfw = false) {
  const url = new URL("https://www.reddit.com/search.json");
  // NSFW 모드에서는 성인 게시물도 함께 찾습니다(검열은 파이프라인이 모드에 맞게 판단).
  url.search = new URLSearchParams({ q: query, sort: "relevance", t: "all", type: "link", limit: String(limit), raw_json: "1", include_over_18: nsfw ? "on" : "off" }).toString();
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Reddit 응답 오류 (${response.status})`);
  return response.json();
}

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

/** HTML에 들어 있는 문자 참조(&amp; 같은 것)를 원래 글자로 되돌립니다. */
function decodeEntities(text) {
  return String(text)
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** "1:05"·"1:02:03" 같은 길이 표시를 초로 바꿉니다. */
function durationSeconds(text) {
  if (!text) return null;
  const parts = text.split(":").map(part => Number(part));
  if (!parts.length || parts.some(part => !Number.isFinite(part))) return null;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

/** Pornhub 검색 결과 HTML에서 영상 목록을 뽑습니다(제목·길이·썸네일·주소). */
export function parsePornhubSearch(html, limit = 12) {
  const entries = [];
  const seen = new Set();
  for (const part of String(html).split('data-video-vkey="').slice(1)) {
    if (entries.length >= limit) break;
    const key = part.slice(0, part.indexOf('"'));
    if (!/^[a-z0-9]{6,}$/i.test(key) || seen.has(key)) continue;
    const title = part.match(new RegExp(`viewkey=${key}"[^>]*?title="([^"]*)"`));
    if (!title) continue;
    seen.add(key);
    const duration = part.match(/<var[^>]*class="[^"]*\bduration\b[^"]*"[^>]*>\s*([\d:]+)\s*<\/var>/);
    const thumb = part.match(/<img[^>]*\ssrc="(https:\/\/[^"]+)"/);
    entries.push({
      id: key,
      title: decodeEntities(title[1]).slice(0, 200),
      duration: durationSeconds(duration?.[1]),
      url: `https://www.pornhub.com/view_video.php?viewkey=${key}`,
      thumbnail: thumb ? decodeEntities(thumb[1]) : null,
    });
  }
  return entries;
}

/** Pornhub에서 검색합니다. yt-dlp에 검색 기능이 없어 검색 페이지만 읽어 옵니다. */
async function searchPornhub(query, limit) {
  const url = new URL("https://www.pornhub.com/video/search");
  url.searchParams.set("search", query);
  const response = await fetch(url, {
    headers: { "User-Agent": BROWSER_UA, "Accept-Language": "en-US,en;q=0.9", Cookie: "platform=pc" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Pornhub 응답 오류 (${response.status})`);
  return parsePornhubSearch(await response.text(), limit);
}

const downloads = new Map();

async function downloadMedia(mediaUrl) {
  const key = createHash("sha1").update(mediaUrl).digest("hex").slice(0, 20);
  await mkdir(CACHE_DIR, { recursive: true });
  const existing = (await readdir(CACHE_DIR)).find(name => name.startsWith(`${key}.`) && !name.endsWith(".part"));
  if (existing) return path.join(CACHE_DIR, existing);
  if (!downloads.has(key)) {
    const job = (async () => {
      const out = await run(
        [
          "-f", FORMAT,
          ...(hasFfmpeg ? ["--merge-output-format", "mp4"] : []),
          "--max-filesize", MAX_FILESIZE,
          "--match-filters", `duration <=? ${MAX_DURATION} & !is_live`,
          "--no-playlist",
          "--no-warnings",
          "-o", path.join(CACHE_DIR, `${key}.%(ext)s`),
          "--print", "after_move:filepath",
          mediaUrl,
        ],
        5 * 60_000
      );
      const file = out.trim().split("\n").filter(Boolean).pop();
      if (!file || !existsSync(file)) throw new Error("영상이 너무 길거나 커서 받지 않았어요.");
      return file;
    })().finally(() => downloads.delete(key));
    downloads.set(key, job);
  }
  return downloads.get(key);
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

export function createHelperServer() {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const origin = req.headers.origin;
    if (origin && isAllowedOrigin(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Private-Network", "true");
      res.setHeader("Access-Control-Expose-Headers", "Content-Length");
    } else if (origin && url.pathname.startsWith("/api/")) {
      return sendJson(res, 403, { error: "허용되지 않은 웹앱 주소예요." });
    }
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "GET");
      res.writeHead(204);
      return res.end();
    }
    if (req.method !== "GET") return sendJson(res, 405, { error: "GET만 지원해요." });

    try {
      if (url.pathname === "/api/health") {
        const version = await ytdlpVersion();
        return sendJson(res, 200, { ok: true, ytDlp: version, ffmpeg: hasFfmpeg, cookies: USE_COOKIES });
      }
      if (url.pathname === "/api/youtube/search" || url.pathname === "/api/reddit/search" || url.pathname === "/api/pornhub/search") {
        const q = (url.searchParams.get("q") ?? "").trim().slice(0, 200);
        const limit = Math.min(25, Math.max(1, Number(url.searchParams.get("limit")) || 12));
        if (!q) return sendJson(res, 400, { error: "검색어가 비어 있어요." });
        // 성인 사이트는 앱에서 NSFW를 입력한 경우(NSFW 모드)에만 부릅니다.
        const nsfw = url.searchParams.get("nsfw") === "1";
        if (url.pathname === "/api/pornhub/search" && !nsfw) return sendJson(res, 400, { error: "NSFW 모드에서만 성인 사이트를 검색할 수 있어요." });
        const result =
          url.pathname === "/api/pornhub/search"
            ? { entries: await searchPornhub(q, limit) }
            : url.pathname.startsWith("/api/youtube")
              ? { entries: await searchYouTube(q, limit) }
              : await searchReddit(q, limit, nsfw);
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
        if (!isAllowedMediaUrl(mediaUrl)) return sendJson(res, 400, { error: "YouTube·Reddit·성인 사이트 주소만 받을 수 있어요." });
        const file = await downloadMedia(mediaUrl);
        const info = await stat(file);
        res.writeHead(200, { "Content-Type": file.endsWith(".webm") ? "video/webm" : "video/mp4", "Content-Length": info.size, "Cache-Control": "no-store" });
        return createReadStream(file).pipe(res);
      }
      if (url.pathname.startsWith("/api/")) return sendJson(res, 404, { error: "없는 경로예요." });
      return serveStatic(req, res, url.pathname);
    } catch (error) {
      return sendJson(res, 502, { error: error instanceof Error ? error.message : String(error) });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await mkdir(CACHE_DIR, { recursive: true });
  await cleanCache();
  setInterval(cleanCache, 10 * 60_000).unref();
  const version = await ytdlpVersion();
  createHelperServer().listen(PORT, HOST, () => {
    const where = HOST === "127.0.0.1" ? `http://localhost:${PORT}` : `http://${HOST}:${PORT}`;
    console.log(`editmatker 도우미: ${where}`);
    console.log(version ? `  yt-dlp ${version} · ffmpeg ${hasFfmpeg ? "있음" : "없음 (단일 파일 형식으로 받음)"}` : "  ⚠ yt-dlp를 찾지 못했어요. https://github.com/yt-dlp/yt-dlp#installation 을 참고해 설치하세요.");
    console.log(existsSync(DIST_DIR) ? "  웹앱과 검색·영상 API도 이 서버가 함께 제공해요." : "  웹앱이 아직 빌드되지 않아 API·도우미만 제공해요(`pnpm build`).");
    if (USE_COOKIES) console.log(`  쿠키 사용: ${COOKIE_FILE}`);
  });
}
