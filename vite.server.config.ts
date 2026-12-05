/// <reference types="vitest/config" />
import { defineConfig } from "vite";

// Render 한 곳 배포용. 도우미 서버(helper/server.mjs)가 읽을 API 핸들러를 Node용으로 묶습니다.
// 결과: server-dist/index.mjs
export default defineConfig({
  build: {
    ssr: "server/api.ts",
    outDir: "server-dist",
    emptyOutDir: true,
    target: "node22",
    rollupOptions: { output: { entryFileNames: "index.mjs" } },
  },
});
