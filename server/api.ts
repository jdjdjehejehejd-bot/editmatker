// Render 한 곳 배포에서 도우미 서버(helper/server.mjs)가 그대로 불러 쓰는 API 핸들러 묶음.
// `pnpm build`가 vite build --config vite.server.config.ts로 이 파일을 server-dist/index.mjs로 묶습니다.
// 핸들러는 Vercel 함수와 같은 (Request) => Response 모양이라 Node에서도 그대로 돌아갑니다.

export { default as media } from "../api/media";
export { default as reddit } from "../api/reddit";
export { default as stock } from "../api/stock";
