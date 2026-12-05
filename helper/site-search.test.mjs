import { describe, expect, it } from "vitest";
import { isPublicIpAddress, isSafeWebsiteUrl, searchSite } from "./site-search.mjs";

function htmlResponse(html) {
  return {
    url: "https://media.example.test/",
    response: {
      headers: { "content-type": "text/html; charset=utf-8" },
      async *[Symbol.asyncIterator]() { yield Buffer.from(html); },
      resume() {},
    },
  };
}

describe("공개 웹사이트 소스 검색", () => {
  it("HTTPS 도메인만 허용하고 내부·예약 IP는 차단한다", () => {
    expect(isSafeWebsiteUrl("https://example.com/videos/" )).toBe(true);
    expect(isSafeWebsiteUrl("http://example.com/")).toBe(false);
    expect(isSafeWebsiteUrl("https://127.0.0.1/")).toBe(false);
    expect(isSafeWebsiteUrl("https://user:pass@example.com/")).toBe(false);
    expect(isSafeWebsiteUrl("https://example.com:8443/")).toBe(false);
    expect(isSafeWebsiteUrl("https://host.localhost/")).toBe(false);
    expect(isPublicIpAddress("8.8.8.8")).toBe(true);
    expect(isPublicIpAddress("10.1.2.3")).toBe(false);
    expect(isPublicIpAddress("100.64.0.1")).toBe(false);
    expect(isPublicIpAddress("169.254.169.254")).toBe(false);
    expect(isPublicIpAddress("2001:4860:4860::8888")).toBe(true);
    expect(isPublicIpAddress("::1")).toBe(false);
    expect(isPublicIpAddress("fc00::1")).toBe(false);
    expect(isPublicIpAddress("2002:0a00:0001::")).toBe(false);
  });

  it("입력한 사이트의 공개 페이지 최대 12곳만 따라가며 영상 파일과 YouTube 임베드를 찾는다", async () => {
    const calls = [];
    const pages = new Map([
      ["https://media.example.test/", `<!doctype html><title>손흥민 하이라이트</title>
        <meta name="description" content="경기 영상 모음">
        <a href="/clips/son">손흥민 경기 영상</a><a href="https://other.example.test/secret">외부 사이트</a>
        <video><source src="/media/son-goal.mp4" type="video/mp4"></video>`],
      ["https://media.example.test/clips/son", `<html><head><title>Son Heung-min goals</title></head><body>
        <iframe src="https://www.youtube-nocookie.com/embed/abcdefghijk"></iframe>
        <a href="/files/another.webm">다운로드</a></body></html>`],
    ]);
    const result = await searchSite("https://media.example.test/", "손흥민", {
      fetchPage: async url => {
        calls.push(url);
        const html = pages.get(url);
        if (!html) throw new Error("not found");
        return { ...htmlResponse(html), url };
      },
    });
    expect(calls).toEqual(["https://media.example.test/", "https://media.example.test/clips/son"]);
    expect(result.scanned).toBe(2);
    expect(result.entries.map(entry => entry.url)).toEqual(expect.arrayContaining([
      "https://media.example.test/media/son-goal.mp4",
      "https://www.youtube.com/watch?v=abcdefghijk",
      "https://media.example.test/files/another.webm",
    ]));
    expect(result.entries.every(entry => entry.pageUrl.startsWith("https://media.example.test/"))).toBe(true);
  });

  it("경로가 같은 외부 도메인을 사이트 안쪽 페이지로 따라가지 않는다", async () => {
    const calls = [];
    const result = await searchSite("https://media.example.test/", "clips", {
      fetchPage: async url => {
        calls.push(url);
        return { ...htmlResponse(`<title>Clips</title><a href="https://media.example.test.evil.test/video">bad</a>`), url };
      },
    });
    expect(calls).toEqual(["https://media.example.test/"]);
    expect(result.entries).toEqual([]);
  });

  it("앵커의 실제 문구를 기준으로 주제 관련 페이지를 먼저 탐색한다", async () => {
    const calls = [];
    const result = await searchSite("https://media.example.test/", "weather", {
      fetchPage: async url => {
        calls.push(url);
        const html = url.endsWith("/")
          ? `<a href="/generic">news</a><a href="/story"><strong>Weather</strong> footage</a>`
          : url.endsWith("/story")
            ? `<title>Weather footage</title><video src="/media/weather.mp4"></video>`
            : `<title>News</title>`;
        return { ...htmlResponse(html), url };
      },
    });
    expect(calls).toEqual(["https://media.example.test/", "https://media.example.test/story", "https://media.example.test/generic"]);
    expect(result.entries[0].url).toBe("https://media.example.test/media/weather.mp4");
  });

  it("주소 없는 영상 태그를 잘못된 영상 후보로 만들지 않는다", async () => {
    const result = await searchSite("https://media.example.test/", "video", {
      fetchPage: async url => ({ ...htmlResponse(`<title>Video</title><video controls><source type="video/mp4" src="/clip.mp4"></video><video></video><iframe></iframe><a>empty</a>`), url }),
    });
    expect(result.entries.map(entry => entry.url)).toEqual(["https://media.example.test/clip.mp4"]);
  });

  it("실패 페이지도 포함해 총 시도 횟수를 12개로 제한한다", async () => {
    const calls = [];
    const links = Array.from({ length: 30 }, (_, i) => `<a href="/page-${i}">item ${i}</a>`).join("");
    const result = await searchSite("https://media.example.test/", "item", {
      fetchPage: async url => {
        calls.push(url);
        if (url === "https://media.example.test/") return { ...htmlResponse(links), url };
        throw new Error("unavailable");
      },
    });
    expect(calls).toHaveLength(12);
    expect(new Set(calls).size).toBe(12);
    expect(result.scanned).toBe(1);
  });
});
