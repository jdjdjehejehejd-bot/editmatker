import { chmodSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// 실제 네트워크 없이 도우미를 시험하기 위한 가짜 yt-dlp
const dir = mkdtempSync(path.join(tmpdir(), "editmatker-helper-"));
const fake = path.join(dir, "yt-dlp");
const versionCalls = path.join(dir, "version-calls.txt");
const cookieSource = path.join(dir, "secret-cookies.txt");
const cookieCopies = path.join(dir, "cookie-copies.txt");
const externalAuthCalls = path.join(dir, "external-auth-calls.txt");
writeFileSync(versionCalls, "");
writeFileSync(cookieSource, "cookie-fixture", { mode: 0o400 });
writeFileSync(cookieCopies, "");
writeFileSync(externalAuthCalls, "");
writeFileSync(
  fake,
  `#!/usr/bin/env node
const args = process.argv.slice(2);
const fs = require("fs");
const siteUrl = args.find(arg => arg.startsWith("https://"));
const host = siteUrl ? new URL(siteUrl).hostname : "";
const external = ["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com", "x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com", "vimeo.com", "www.vimeo.com", "facebook.com", "www.facebook.com", "m.facebook.com", "fb.watch"].includes(host);
const authFlags = ["--cookies", "--cookies-from-browser", "--username", "--password", "--twofactor", "--netrc", "--netrc-location", "--ap-mso", "--ap-username", "--ap-password"];
if (external) {
  if (args.some(arg => authFlags.some(flag => arg === flag || arg.startsWith(flag + "=")))) process.exit(3);
  fs.appendFileSync(${JSON.stringify(externalAuthCalls)}, "clean\\n");
} else {
  const cookie = args[args.indexOf("--cookies") + 1];
  if (!args.includes("--cookies") || cookie === ${JSON.stringify(cookieSource)} || fs.readFileSync(cookie, "utf8") !== "cookie-fixture" || (fs.statSync(cookie).mode & 0o777) !== 0o600) process.exit(2);
  fs.appendFileSync(${JSON.stringify(cookieCopies)}, cookie + "\\n");
}
if (args.includes("--version")) { require("fs").appendFileSync(${JSON.stringify(versionCalls)}, "x"); console.log("2099.01.01"); process.exit(0); }
if (args.includes("--dump-single-json")) {
  if (args.some(arg => arg.includes("private-search-sentinel"))) {
    console.error('Traceback (most recent call last):\\n  File "yt_dlp/YoutubeDL.py", line 123, in download\\n  File "yt_dlp/cookies.py", line 456, in save\\nPermissionError: [Errno 13] Permission denied: /etc/secrets/private-cookie-sentinel https://example.com/?token=private-token-sentinel private-search-sentinel\\n[PYI-88:ERROR] Failed to execute script');
    process.exit(1);
  }
  console.log(JSON.stringify({ entries: [{ id: "abc", title: "Clip", channel: "Ch", duration: 42, thumbnails: [{ url: "t.jpg", width: 10 }] }] }));
  process.exit(0);
}
const out = args[args.indexOf("-o") + 1].replace("%(ext)s", "mp4");
require("fs").writeFileSync(out, "FAKEVIDEO");
setTimeout(() => console.log(out), 100);
`
);
chmodSync(fake, 0o755);
process.env.EDITMATKER_YTDLP = fake;
process.env.EDITMATKER_COOKIES = cookieSource;

let server;
let base;
let helper;

beforeAll(async () => {
  helper = await import("./server.mjs");
  server = helper.createHelperServer();
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => server?.close());

const vercel = { headers: { Origin: "https://editmatker.vercel.app" } };
// `pnpm build`를 돌렸으면 API 프록시(server-dist/index.mjs)가 있고, 아니면 없다. 둘 다 시험한다.
const bundled = existsSync(new URL("../server-dist/index.mjs", import.meta.url));

describe("로컬 도우미", () => {
  it("허용된 출처와 주소만 받는다", () => {
    expect(helper.isAllowedOrigin("https://editmatker.vercel.app")).toBe(true);
    expect(helper.isAllowedOrigin("https://editmatker-git-main-x.vercel.app")).toBe(true);
    expect(helper.isAllowedOrigin("http://localhost:5173")).toBe(true);
    expect(helper.isAllowedOrigin("https://evil.example")).toBe(false);
    expect(helper.isAllowedOrigin("https://editmatker.onrender.com")).toBe(true);
    expect(helper.isAllowedMediaUrl("https://www.youtube.com/watch?v=a")).toBe(true);
    expect(helper.isAllowedMediaUrl("https://www.reddit.com/r/x/comments/1/")).toBe(true);
    expect(helper.isAllowedMediaUrl("https://v.redd.it/abc")).toBe(true);
    expect(helper.isAllowedMediaUrl("http://www.youtube.com/watch?v=a")).toBe(false);
    expect(helper.isAllowedMediaUrl("https://youtube.com.evil.example/")).toBe(false);
    expect(helper.isAllowedMediaUrl("file:///etc/passwd")).toBe(false);
    for (const url of [
      "https://www.tiktok.com/@maker/video/123456789",
      "https://vm.tiktok.com/abc_123",
      "https://x.com/maker/status/123456789",
      "https://twitter.com/i/web/status/123456789",
      "https://vimeo.com/123456789",
      "https://www.facebook.com/watch/?v=123456789",
      "https://fb.watch/abc_123",
    ]) expect(helper.isAllowedMediaUrl(url)).toBe(true);
    for (const url of [
      "http://www.tiktok.com/@maker/video/123456789",
      "https://www.tiktok.com.evil.example/@maker/video/123456789",
      "https://tiktok.com/@maker",
      "https://x.com.evil.example/maker/status/123",
      "https://vimeo.com/123/secret",
      "https://facebook.com/watch/?v=123&access_token=secret",
      "https://facebook.com/profile.php?id=123",
      "https://www.instagram.com/reel/123/",
      "https://user:pass@vimeo.com/123",
      "https://vimeo.com:443/123",
      "javascript:alert(1)",
    ]) expect(helper.isAllowedMediaUrl(url)).toBe(false);
  });

  it("임시 디렉터리의 할당 블록을 합산하고 링크를 중복 계산하지 않는다", async () => {
    const root = path.join(dir, "usage-test");
    const nested = path.join(root, "nested");
    const file = path.join(nested, "file");
    const symbolic = path.join(nested, "symbolic");
    mkdirSync(nested, { recursive: true });
    writeFileSync(file, Buffer.alloc(8192, 1));
    linkSync(file, path.join(root, "hardlink"));
    symlinkSync(dir, symbolic, "dir");
    const expected = [root, nested, file, symbolic].reduce((sum, entry) => sum + lstatSync(entry).blocks * 512, 0);
    expect(await helper.measureTmpUsage(root)).toEqual({ allocatedBytes: expected, errors: 0 });
    expect((await helper.measureTmpUsage(path.join(dir, "missing"))).errors).toBe(1);
  });

  it("상태 확인은 캐시된 버전을 돌려주고 /tmp 사용량과 응답 시간을 기록한다", async () => {
    const logs = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const response = await fetch(`${base}/api/health`, vercel);
      expect(response.headers.get("access-control-allow-origin")).toBe("https://editmatker.vercel.app");
      expect(await response.json()).toMatchObject({ ok: true, ytDlp: "2099.01.01" });
      expect(readFileSync(versionCalls, "utf8")).toHaveLength(1);

      const repeated = await fetch(`${base}/api/health`, vercel);
      expect(await repeated.json()).toMatchObject({ ok: true, ytDlp: "2099.01.01" });
      expect(readFileSync(versionCalls, "utf8")).toHaveLength(1);
      expect(logs.mock.calls.some(([line]) => String(line).startsWith("[health]") && String(line).includes("duration_ms=") && String(line).includes("tmp_dir_allocated_bytes=") && String(line).includes("tmp_scan_errors="))).toBe(true);
    } finally {
      logs.mockRestore();
    }
  });

  it("다른 사이트의 요청은 거부한다", async () => {
    const response = await fetch(`${base}/api/health`, { headers: { Origin: "https://evil.example" } });
    expect(response.status).toBe(403);
  });

  it("YouTube 검색 결과를 정리해 돌려준다", async () => {
    const data = await (await fetch(`${base}/api/youtube/search?q=test`, vercel)).json();
    expect(data.entries[0]).toMatchObject({ id: "abc", title: "Clip", channel: "Ch", duration: 42, url: "https://www.youtube.com/watch?v=abc", thumbnail: "t.jpg" });
  });

  it("읽기 전용 쿠키 원본은 보존하고 동시 요청별 사본을 안전하게 삭제한다", async () => {
    const responses = await Promise.all([fetch(`${base}/api/youtube/search?q=one`, vercel), fetch(`${base}/api/youtube/search?q=two`, vercel)]);
    expect(responses.map(r => r.status)).toEqual([200, 200]);
    const copies = readFileSync(cookieCopies, "utf8").trim().split("\n");
    expect(new Set(copies).size).toBe(copies.length);
    expect(copies.every(copy => !existsSync(copy))).toBe(true);
    expect(readFileSync(cookieSource, "utf8")).toBe("cookie-fixture");
    expect(lstatSync(cookieSource).mode & 0o777).toBe(0o400);
  });

  it("검색 실패의 안전한 예외·스택 정보만 기록하고 사용자 입력과 비밀을 숨긴다", async () => {
    const logs = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await fetch(`${base}/api/youtube/search?q=private-search-sentinel`, vercel);
      const body = await response.text();
      expect(response.status).toBe(502);
      expect(JSON.parse(body)).toEqual({ error: "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요." });
      const recorded = JSON.stringify(logs.mock.calls);
      expect(recorded).toContain("PermissionError");
      expect(recorded).toContain("cookies:456");
      expect(recorded).toContain("permission_denied");
      for (const secret of ["private-search-sentinel", "private-cookie-sentinel", "private-token-sentinel", "/etc/secrets", "https://example.com"]) {
        expect(recorded).not.toContain(secret);
        expect(body).not.toContain(secret);
      }
    } finally {
      logs.mockRestore();
    }
  });

  it.skipIf(bundled)("빌드 전에는 검색 프록시가 아직 없다고 알려 준다", async () => {
    const response = await fetch(`${base}/api/stock?provider=pexels&q=sea`, vercel);
    expect(response.status).toBe(501);
  });

  it.runIf(bundled)("알 수 없는 스톡 출처와 허용되지 않은 영상 주소는 거부한다", async () => {
    const stock = await fetch(`${base}/api/stock?provider=nope&q=sea`, vercel);
    expect(stock.status).toBe(400);
    expect(await stock.json()).toMatchObject({ error: "지원하지 않는 출처예요." });
  });

  it("동시 영상 전송을 마친 뒤 임시 파일을 지우고, 허용되지 않은 주소는 거부한다", async () => {
    const cache = path.join(tmpdir(), "editmatker-cache");
    const before = new Set(existsSync(cache) ? readdirSync(cache) : []);
    const media = `${base}/api/media?url=${encodeURIComponent("https://www.youtube.com/watch?v=abc")}`;
    const [first, second] = await Promise.all([fetch(media, vercel), fetch(media, vercel)]);
    expect(first.status).toBe(200);
    expect(first.headers.get("content-type")).toBe("video/mp4");
    expect(second.status).toBe(200);
    expect(await Promise.all([first.text(), second.text()])).toEqual(["FAKEVIDEO", "FAKEVIDEO"]);
    await vi.waitFor(() => {
      const created = existsSync(cache) ? readdirSync(cache).filter(name => !before.has(name)) : [];
      expect(created).toEqual([]);
    });
    writeFileSync(externalAuthCalls, "");
    const publicUrl = "https://www.tiktok.com/@maker/video/123456789";
    const external = await fetch(`${base}/api/media?url=${encodeURIComponent(publicUrl)}`, vercel);
    expect(external.status).toBe(200);
    expect(await external.text()).toBe("FAKEVIDEO");
    expect(readFileSync(externalAuthCalls, "utf8")).toBe("clean\n");
    await vi.waitFor(() => {
      const created = existsSync(cache) ? readdirSync(cache).filter(name => !before.has(name)) : [];
      expect(created).toEqual([]);
    });
    const bad = await fetch(`${base}/api/media?url=${encodeURIComponent("https://example.com/a.mp4")}`, vercel);
    expect(bad.status).toBe(400);
  });

  it("사이트 검색은 허용된 앱에서만 받고, 찾은 공개 영상 파일만 프록시한다", async () => {
    const assetUrl = "https://cdn.example.org/public/clip.mp4";
    let searches = 0;
    const siteServer = helper.createHelperServer({
      siteSearcher: async (siteUrl, query) => {
        searches++;
        expect(siteUrl).toBe("https://example.org/");
        expect(query).toBe("test topic");
        return { entries: [{ id: "fixture", url: assetUrl, pageUrl: siteUrl, title: "Test clip", description: "", relevance: 2 }], scanned: 2 };
      },
      siteMediaFetcher: async url => {
        expect(url).toBe(assetUrl);
        return { response: Object.assign(Readable.from([Buffer.from("SITEVIDEO")]), { headers: { "content-type": "video/mp4", "content-length": "9" } }) };
      },
    });
    await new Promise(resolve => siteServer.listen(0, "127.0.0.1", resolve));
    const siteBase = `http://127.0.0.1:${siteServer.address().port}`;
    try {
      const denied = await fetch(`${siteBase}/api/site/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
        body: JSON.stringify({ siteUrl: "https://example.org/", query: "test topic" }),
      });
      expect(denied.status).toBe(403);
      const response = await fetch(`${siteBase}/api/site/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://editmatker.vercel.app" },
        body: JSON.stringify({ siteUrl: "https://example.org/", query: "test topic" }),
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("access-control-allow-origin")).toBe("https://editmatker.vercel.app");
      expect(await response.json()).toMatchObject({ scanned: 2, entries: [{ id: "fixture", url: assetUrl }] });
      expect(searches).toBe(1);
      const media = await fetch(`${siteBase}/api/media?url=${encodeURIComponent(assetUrl)}`);
      expect(media.status).toBe(200);
      expect(media.headers.get("content-type")).toBe("video/mp4");
      expect(await media.text()).toBe("SITEVIDEO");
      const unknown = await fetch(`${siteBase}/api/media?url=${encodeURIComponent("https://unknown.example/video.mp4")}`);
      expect(unknown.status).toBe(400);
    } finally {
      await new Promise(resolve => siteServer.close(resolve));
    }
  });
});
