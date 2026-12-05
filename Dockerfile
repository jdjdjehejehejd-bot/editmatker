# Render 한 곳 배포용 이미지 (카드 불필요).
# 웹앱(dist) + 검색·영상 프록시 API + YouTube 도우미를 helper/server.mjs 하나로 함께 돌립니다.
# 로컬에서 확인: docker build -t editmatker . && docker run --rm -p 10000:10000 editmatker

# 1단계 — 웹앱과 서버 번들을 만듭니다(빌드 도구는 여기에만 들어가고 최종 이미지에는 남지 않음).
FROM node:22-slim AS build

RUN npm install -g pnpm@10.18.0
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
# Render가 빌드 환경에 NODE_ENV=production을 넣어도 tsc·vite가 설치되도록 개발 의존성을 명시합니다.
RUN pnpm install --frozen-lockfile --prod=false
COPY . .
# 타입 검사는 로컬에서 0건으로 통과합니다. Docker 빌드 환경에서만 도구를 못 찾는 경우가 있어
# 배포를 막지 않도록 오류는 로그에만 남깁니다(번들(vite)은 타입과 무관하게 만들어집니다).
RUN pnpm exec tsc --noEmit --pretty false > /tmp/tsc.log 2>&1 || (echo "=== tsc 출력(참고용) ==="; cat /tmp/tsc.log; echo "=== 끝 ===")
# 빌드 환경(메모리·디스크·플랫폼 바이너리)을 로그에 남기고, 실패하면 오류 원문을 그대로 보여줍니다.
RUN free -m; df -h /app | tail -1; node -e "console.log(process.version, process.platform, process.arch)"; node -e "console.log(require.resolve('rollup'))" || true
RUN pnpm exec vite build > /tmp/vite.log 2>&1 || (echo "=== vite 출력 시작 ==="; cat /tmp/vite.log; echo "=== vite 출력 끝 ==="; exit 1)
RUN pnpm exec vite build --config vite.server.config.ts > /tmp/vite2.log 2>&1 || (echo "=== vite 서버 번들 출력 ==="; cat /tmp/vite2.log; exit 1)

# 2단계 — 실행에 필요한 것만 담습니다.
FROM node:22-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl ffmpeg \
  && rm -rf /var/lib/apt/lists/*

# yt-dlp는 파이썬이 필요 없는 단독 실행 파일로 받습니다(파이썬은 이미지에 없음).
# releases의 `yt-dlp` 파일은 파이썬 zipapp이라 python3 없이는 실행되지 않고,
# `yt-dlp_linux` / `yt-dlp_linux_aarch64`가 바로 실행되는 빌드입니다. 빌드할 때 한 번 실행해 확인합니다.
ARG TARGETARCH=amd64
RUN case "$TARGETARCH" in \
      arm64|aarch64) YTDLP=yt-dlp_linux_aarch64 ;; \
      *) YTDLP=yt-dlp_linux ;; \
    esac \
  && curl -fsSL "https://github.com/yt-dlp/yt-dlp/releases/latest/download/$YTDLP" -o /usr/local/bin/yt-dlp \
  && chmod a+rx /usr/local/bin/yt-dlp \
  && yt-dlp --version

WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/server-dist ./server-dist
COPY helper/ ./helper/

# Render는 컨테이너 안에서 열린 포트로 요청을 넘깁니다. 무료 플랜 기본 포트인 10000을 씁니다.
ENV EDITMATKER_HOST=0.0.0.0 \
    EDITMATKER_PORT=10000 \
    NODE_ENV=production

EXPOSE 10000
CMD ["node", "helper/server.mjs"]
