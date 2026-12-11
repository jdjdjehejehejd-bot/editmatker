/// <reference types="vitest/config" />
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// 상대 경로 base로 빌드해 GitHub Pages(/editmatker/)와 로컬·샌드박스 미리보기 모두에서 동작합니다.
// index.html = 루나 VTuber 스튜디오, editor.html = 기존 자동 하이라이트 에딧 메이커
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    // 샌드박스 라이브 프리뷰 호스트(*.e2b.app)를 허용합니다.
    allowedHosts: true,
    cors: true,
  },
  preview: {
    host: "0.0.0.0",
    allowedHosts: true,
  },
  // 장면 검열 모델(tfjs·NSFW.js)과 얼굴 추적 모델은 필요할 때만 따로 받는 큰 파일이라 크기 경고를 넓힙니다.
  build: {
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        editor: resolve(import.meta.dirname, "editor.html"),
      },
    },
  },
  test: { environment: "node" },
});
