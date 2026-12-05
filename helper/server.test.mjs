import { chmodSync, existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// 실제 네트워크 없이 도우미를 시험하기 위한 가짜 yt-dlp
const dir = mkdtempSync(path.join(tmpdir(), "editmatker-helper-"));
const fake = path.join(dir, "yt-dlp");
writeFileSync(
  fake,
  `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args.includes("--version")) { console.log("2099.01.01"); process.exit(0); }
if (args.includes("--dump-single-json")) {
  console.log(JSON.stringify({ entries: [{ id: "abc", title: "Clip", channel: "Ch", duration: 42, thumbnails: [{ url: "t.jpg", width: 10 }] }] }));
  process.exit(0);
}
const out = args[args.indexOf("-o") + 1].replace("%(ext)s", "mp4");
require("fs").writeFileSync(out, "FAKEVIDEO");
console.log(out);
`
);
chmodSync(fake, 0o755);
process.env.EDITMATKER_YTDLP = fake;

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
    // NSFW 모드에서 찾은 성인 사이트 주소
    expect(helper.isAllowedMediaUrl("https://www.pornhub.com/view_video.php?viewkey=abc")).toBe(true);
    expect(helper.isAllowedMediaUrl("https://x.com/someone/status/1")).toBe(true);
    expect(helper.isAllowedMediaUrl("https://pornhub.com.evil.example/watch")).toBe(false);
  });

  it("성인 사이트 검색은 NSFW 모드(nsfw=1)에서만 허용한다", async () => {
    const denied = await fetch(`${base}/api/pornhub/search?q=test`, vercel);
    expect(denied.status).toBe(400);
    expect(await denied.json()).toMatchObject({ error: "NSFW 모드에서만 성인 사이트를 검색할 수 있어요." });
  });

  it("Pornhub 검색 페이지에서 영상 목록을 뽑는다", () => {
    const html = [
      '<li data-video-vkey="abc123"><a href="/view_video.php?viewkey=abc123" title="Sample &amp; clip"><img src="https://pix.example.phncdn.com/a.jpg"></a>',
      '<var class="bgShadeEffect duration tooltipTrig" data-title="Video Duration">1:05</var></li>',
      '<li data-video-vkey="def456"><a href="/view_video.php?viewkey=def456" title="Second"><img src="https://pix.example.phncdn.com/b.jpg"></a>',
      '<var class="bgShadeEffect duration tooltipTrig" data-title="Video Duration">0:42</var></li>',
    ].join("");
    expect(helper.parsePornhubSearch(html)).toEqual([
      { id: "abc123", title: "Sample & clip", duration: 65, url: "https://www.pornhub.com/view_video.php?viewkey=abc123", thumbnail: "https://pix.example.phncdn.com/a.jpg" },
      { id: "def456", title: "Second", duration: 42, url: "https://www.pornhub.com/view_video.php?viewkey=def456", thumbnail: "https://pix.example.phncdn.com/b.jpg" },
    ]);
  });

  it("상태 확인에 yt-dlp 버전과 CORS 헤더를 돌려준다", async () => {
    const response = await fetch(`${base}/api/health`, vercel);
    expect(response.headers.get("access-control-allow-origin")).toBe("https://editmatker.vercel.app");
    expect(await response.json()).toMatchObject({ ok: true, ytDlp: "2099.01.01" });
  });

  it("다른 사이트의 요청은 거부한다", async () => {
    const response = await fetch(`${base}/api/health`, { headers: { Origin: "https://evil.example" } });
    expect(response.status).toBe(403);
  });

  it("YouTube 검색 결과를 정리해 돌려준다", async () => {
    const data = await (await fetch(`${base}/api/youtube/search?q=test`, vercel)).json();
    expect(data.entries[0]).toMatchObject({ id: "abc", title: "Clip", channel: "Ch", duration: 42, url: "https://www.youtube.com/watch?v=abc", thumbnail: "t.jpg" });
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

  it("영상을 받아 그대로 넘겨주고, 허용되지 않은 주소는 거부한다", async () => {
    const ok = await fetch(`${base}/api/media?url=${encodeURIComponent("https://www.youtube.com/watch?v=abc")}`, vercel);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("video/mp4");
    expect(await ok.text()).toBe("FAKEVIDEO");
    const bad = await fetch(`${base}/api/media?url=${encodeURIComponent("https://example.com/a.mp4")}`, vercel);
    expect(bad.status).toBe(400);
  });
});
