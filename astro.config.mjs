// @ts-check
import { defineConfig, envField } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  site: 'https://grate-one.vercel.app',
  // 없앤 페이지의 옛 주소
  redirects: { '/my-answer/': '/' },
  env: {
    schema: {
      // 빌드할 때만 쓴다. 없으면 빌드가 멈춰서 공시 없는 화면이 배포되지 않는다
      FINLIFE_API_KEY: envField.string({ context: 'server', access: 'secret' }),
    },
  },
});
