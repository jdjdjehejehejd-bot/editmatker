import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_SITE_URLS, normalizeWebsiteUrl, searchWebsiteSources } from "./websites";

const topic = { query: "site-test-topic", label: "site-test-topic", englishLabel: null, description: null, commonsCategory: null, wikidataVideos: [] };

afterEach(() => vi.unstubAllGlobals());

describe("웹사이트 주소 입력", () => {
  it("도메인과 HTTPS 페이지를 정리하고 비공개·위험 주소를 거부한다", () => {
    expect(normalizeWebsiteUrl("example.com")).toBe("https://example.com/");
    expect(normalizeWebsiteUrl("https://example.com/clips")).toBe("https://example.com/clips");
    expect(normalizeWebsiteUrl("http://example.com")).toBeNull();
    expect(normalizeWebsiteUrl("https://127.0.0.1/" )).toBeNull();
    expect(normalizeWebsiteUrl("https://user:pass@example.com/" )).toBeNull();
    expect(normalizeWebsiteUrl("https://example.com:8443/" )).toBeNull();
    expect(MAX_SITE_URLS).toBe(3);
  });

  it("사이트 검색 결과를 웹사이트 출처와 미디어 프록시 URL로 변환한다", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({ siteUrl: "https://example.com/", query: "site-test-topic" });
      return Response.json({ scanned: 3, entries: [
        { id: "entry-1", url: "https://cdn.example.com/clip.mp4", pageUrl: "https://example.com/story", title: "Site Test Topic clip", description: "public video", relevance: 0.7 },
        { id: "entry-2", url: "https://cdn.example.com/clip.mp4", pageUrl: "https://other.example/story", title: "Off-origin result", description: "must be rejected", relevance: 1 },
      ] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await searchWebsiteSources(["https://example.com/"], topic, "https://editmatker.onrender.com");
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0]).toMatchObject({
      id: "website:entry-1",
      provider: "웹사이트",
      pageUrl: "https://example.com/story",
      mediaUrl: `https://editmatker.onrender.com/api/media?url=${encodeURIComponent("https://cdn.example.com/clip.mp4")}`,
      reusable: false,
      tags: "public video",
    });
    expect(result.reports).toEqual([{ provider: "웹사이트", usable: 1, scanned: 3 }]);
  });

  it("주제의 한국어·영어 이름을 함께 보내 검색 범위를 넓힌다", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body))).toEqual({ siteUrl: "https://example.com/", query: "son-topic 손흥민 Son Heung-min" });
      return Response.json({ scanned: 1, entries: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    await searchWebsiteSources(["https://example.com/"], { ...topic, query: "son-topic", label: "손흥민", englishLabel: "Son Heung-min" }, "https://editmatker.onrender.com");
  });
});
