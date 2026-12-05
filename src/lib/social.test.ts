import { describe, expect, it } from "vitest";
import { afterEach, vi } from "vitest";
import { detectHelper, parsePornhubSearch, parseRedditSearch, parseYouTubeSearch, probeHelper, rememberHelperUrl, searchYouTube, youtubeId } from "./social";
import { expandQueries } from "./topic";
import { rankSources, type TopicInfo } from "./sources";

const helper = "http://localhost:8787";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function stubLocalStorage() {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
  });
  return values;
}

describe("성인 사이트(NSFW) 검색 결과", () => {
  it("Pornhub 결과를 성인 출처로 표시해 목록을 만든다", () => {
    const sources = parsePornhubSearch({ entries: [{ id: "v1", title: "Clip", duration: 95, thumbnail: "https://pix.example/a.jpg" }] }, helper);
    const pageUrl = "https://www.pornhub.com/view_video.php?viewkey=v1";
    expect(sources[0]).toMatchObject({ id: "pornhub:v1", provider: "Pornhub", title: "Clip", nsfw: true, duration: 95, reusable: false, pageUrl, mediaUrl: `${helper}/api/media?url=${encodeURIComponent(pageUrl)}` });
  });

  it("너무 긴 영상은 빼고, 제목이 없으면 기본 제목을 쓴다", () => {
    expect(parsePornhubSearch({ entries: [{ id: "v2", title: "Long", duration: 60 * 60 }] }, helper)).toEqual([]);
    expect(parsePornhubSearch({ entries: [{ id: "v3", duration: 30 }] }, helper)[0]?.title).toBe("제목 없음");
  });
});

describe("도우미 주소", () => {
  it("원격은 HTTPS만 기억하고 localhost HTTP는 허용한다", () => {
    const values = stubLocalStorage();
    rememberHelperUrl("http://helper.example.com");
    expect(values.has("editmatker.helperUrl")).toBe(false);
    rememberHelperUrl("http://localhost:8787/");
    expect(values.get("editmatker.helperUrl")).toBe("http://localhost:8787");
    rememberHelperUrl("https://helper.example.com/path/");
    expect(values.get("editmatker.helperUrl")).toBe("https://helper.example.com");
    rememberHelperUrl(null);
    expect(values.has("editmatker.helperUrl")).toBe(false);
  });

  it("같은 PC 주소를 저장된 주소보다 먼저 확인한다", async () => {
    const values = stubLocalStorage();
    values.set("editmatker.helperUrl", "https://saved.example.com");
    vi.stubGlobal("location", { hostname: "localhost", origin: "http://localhost:5173" });
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      return Response.json({ ok: true, ytDlp: "2026.01" });
    });

    const status = await detectHelper();
    expect(calls).toEqual(["http://localhost:5173/api/health"]);
    expect(status).toEqual({ base: "http://localhost:5173", ytDlp: "2026.01" });
  });

  it("저장된 HTTPS 주소를 빌드 주소보다 먼저 확인한다", async () => {
    const values = stubLocalStorage();
    values.set("editmatker.helperUrl", "https://saved.example.com");
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      return Response.json({ ok: true });
    });

    const status = await detectHelper();
    expect(calls).toEqual(["https://saved.example.com/api/health"]);
    expect(status).toEqual({ base: "https://saved.example.com", ytDlp: null });
  });
});

const topic: TopicInfo = { query: "손흥민", label: "손흥민", englishLabel: "Son Heung-min", description: null, commonsCategory: null, wikidataVideos: [] };

describe("parseYouTubeSearch", () => {
  it("도우미 주소를 거치는 영상 목록으로 바꾸고 라이브·너무 긴 영상은 뺀다", () => {
    const sources = parseYouTubeSearch(
      {
        entries: [
          { id: "abc123", title: "손흥민 골 모음", channel: "SPOTV", duration: 300, thumbnail: "https://i.ytimg.com/a.jpg" },
          { id: "live1", title: "라이브", live: true },
          { id: "long1", title: "풀경기", duration: 6000 },
        ],
      },
      helper
    );
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({
      id: "youtube:abc123",
      provider: "YouTube",
      author: "SPOTV",
      reusable: false,
      pageUrl: "https://www.youtube.com/watch?v=abc123",
      mediaUrl: "http://localhost:8787/api/media?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3Dabc123",
    });
  });
});

describe("parseRedditSearch", () => {
  const data = {
    data: {
      children: [
        { data: { name: "t3_a", title: "Amazing goal", author: "fan", subreddit: "soccer", permalink: "/r/soccer/comments/a/x/", is_video: true, secure_media: { reddit_video: { fallback_url: "https://v.redd.it/a/DASH_480.mp4", duration: 25 } } } },
        { data: { name: "t3_b", title: "NSFW", over_18: true, permalink: "/r/x/b/", is_video: true, secure_media: { reddit_video: { fallback_url: "https://v.redd.it/b.mp4", duration: 10 } } } },
        { data: { name: "t3_c", title: "Shared highlight", subreddit: "soccer", permalink: "/r/soccer/c/", url_overridden_by_dest: "https://youtu.be/xyz789" } },
        { data: { name: "t3_d", title: "Text post", permalink: "/r/soccer/d/" } },
      ],
    },
  };

  it("도우미가 있으면 Reddit 영상과 공유된 YouTube 링크를 모두 도우미로 받는다", () => {
    const sources = parseRedditSearch(data, helper);
    // 성인 게시물은 nsfw로 표시만 해 두고(검열 비율 계산용), 실제로는 받지 않는다
    expect(sources.map(s => s.id)).toEqual(["reddit:t3_a", "reddit:t3_b", "youtube:xyz789"]);
    expect(sources.find(s => s.id === "reddit:t3_b")?.nsfw).toBe(true);
    expect(sources.find(s => s.id === "reddit:t3_a")?.nsfw).toBe(false);
    expect(sources[0].mediaUrl).toBe(`${helper}/api/media?url=${encodeURIComponent("https://www.reddit.com/r/soccer/comments/a/x/")}`);
    expect(sources[0].author).toBe("u/fan · r/soccer");
  });

  it("도우미가 없으면 Reddit 영상의 fallback 파일만 쓴다", () => {
    const sources = parseRedditSearch(data, null).filter(s => !s.nsfw);
    expect(sources.map(s => s.id)).toEqual(["reddit:t3_a"]);
    expect(sources[0].mediaUrl).toBe("https://v.redd.it/a/DASH_480.mp4");
    expect(sources[0].fallbackUrl).toBe(`https://editmatker.onrender.com/api/media?url=${encodeURIComponent("https://v.redd.it/a/DASH_480.mp4")}`);
  });
});

describe("검색 보조", () => {
  it("YouTube 주소에서 영상 ID를 뽑는다", () => {
    expect(youtubeId("https://www.youtube.com/watch?v=abc&t=10")).toBe("abc");
    expect(youtubeId("https://youtu.be/xyz")).toBe("xyz");
    expect(youtubeId("https://youtube.com/shorts/s1")).toBe("s1");
    expect(youtubeId("https://example.com/watch?v=abc")).toBeNull();
  });

  it("한국어와 영어 검색어를 모두 만든다", () => {
    const socialQueries = (t: TopicInfo, hints: string[]) => expandQueries(t, hints).map(q => q.q);
    expect(socialQueries(topic, ["goal"])).toEqual(["손흥민", "Son Heung-min goal", "Son Heung-min"]);
    // 영어로 입력해도 Wikidata의 한국어 이름으로 함께 찾는다
    expect(socialQueries({ ...topic, query: "Tokyo", label: "도쿄", englishLabel: "Tokyo" }, [])).toEqual(["도쿄", "Tokyo"]);
    // 영어 이름을 모르면 한국어로만
    expect(socialQueries({ ...topic, englishLabel: null }, ["goal"])).toEqual(["손흥민"]);
    // 한국어 이름이 없으면 영어로만
    expect(socialQueries({ ...topic, query: "Mars", label: "Mars", englishLabel: "Mars" }, [])).toEqual(["Mars"]);
  });

  it("두 언어 결과를 합치고 겹치는 영상은 한 번만 쓴다", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      const q = new URL(url).searchParams.get("q")!;
      calls.push(q);
      const entries = q === "손흥민" ? [{ id: "ko1", title: "손흥민 골", duration: 60 }, { id: "both", title: "공통", duration: 60 }] : [{ id: "both", title: "Common", duration: 60 }, { id: "en1", title: "Son goal", duration: 60 }];
      return Response.json({ entries });
    });
    const sources = await searchYouTube(topic, ["goal"], helper);
    expect(calls.sort()).toEqual(["Son Heung-min", "Son Heung-min goal", "손흥민"].sort());
    expect(sources.map(s => s.id).sort()).toEqual(["youtube:both", "youtube:en1", "youtube:ko1"]);
  });

  it("한 언어 검색이 실패해도 다른 언어 결과를 쓴다", async () => {
    vi.stubGlobal("fetch", async (url: string) =>
      new URL(url).searchParams.get("q") === "손흥민" ? new Response("{}", { status: 502 }) : Response.json({ entries: [{ id: "en1", title: "Son goal", duration: 60 }] })
    );
    expect((await searchYouTube(topic, ["goal"], helper)).map(s => s.id)).toEqual(["youtube:en1"]);
  });

  it("YouTube·Reddit 영상이 Commons보다 앞에 온다", () => {
    const yt = parseYouTubeSearch({ entries: [{ id: "a", title: "손흥민 하이라이트", duration: 120 }] }, helper);
    const commons = { ...yt[0], id: "commons:1", provider: "Wikimedia Commons" as const, relevance: 3, title: "Son Heung-min 2019" };
    expect(rankSources([commons, ...yt], topic)[0].provider).toBe("YouTube");
  });
});

describe("원격 도우미 (Render 콜드 스타트)", () => {
  const remote = "https://editmatker-helper.onrender.com";

  it("재시도 끝에 연결되면 주소와 yt-dlp 버전을 돌려준다", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      if (calls < 3) throw new Error("서버를 깨우는 중");
      return Response.json({ ok: true, ytDlp: "2099.01.01" });
    });
    expect(await probeHelper(remote, { attempts: 4, delayMs: 0 })).toEqual({ base: remote, ytDlp: "2099.01.01" });
    expect(calls).toBe(3);
  });

  it("재시도를 모두 써도 응답이 없으면 포기한다", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      throw new Error("응답 없음");
    });
    expect(await probeHelper(remote, { attempts: 3, delayMs: 0 })).toEqual({ base: null, ytDlp: null });
    expect(calls).toBe(3);
  });

  it("첫 확인이 실패한 원격 서버도 콜드 스타트 재시도로 찾는다", async () => {
    let remoteCalls = 0;
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).startsWith(remote)) {
        remoteCalls += 1;
        if (remoteCalls < 2) throw new Error("서버를 깨우는 중");
        return Response.json({ ok: true, ytDlp: null });
      }
      throw new Error("도우미 없음");
    });
    const status = await detectHelper({ candidates: [helper, remote], wakeAttempts: 2, wakeDelayMs: 0 });
    expect(status.base).toBe(remote);
  });

  it("사용 가능한 도우미가 없으면 빈 상태를 돌려준다", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("응답 없음");
    });
    expect(await detectHelper({ candidates: [remote], wakeAttempts: 1, wakeDelayMs: 0 })).toEqual({ base: null, ytDlp: null });
  });
});
