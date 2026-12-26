import { bindings, defineConfig, defineContainer, exports } from 'cf/config';
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

const arenaBackend = defineContainer({
  name: 'bxarena-backend',
  schedulingPolicy: 'durable-object',
  images: {
    base: {
      dockerfile: '../../Dockerfile',
      buildContext: '../..',
    },
  },
});

export default defineConfig({
  accountId: '36d36629793c68fc3250418e584b8296',
  worker: {
    name: 'bxarena-prod',
    entrypoint,
    compatibilityDate: '2026-12-17',
    observability: {
      enabled: true,
    },
    domains: ['bxarena.com', 'www.bxarena.com'],
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*', '/ws/*', '/join/*', '/tournaments/*', '/.well-known/*'],
    },
    env: {
      ASSETS: bindings.assets(),
      ARENA_BACKEND: bindings.durableObject({
        worker: 'bxarena-prod',
        exportName: 'ArenaBackend',
      }),
      PUBLIC_APP_ORIGIN: bindings.text('https://bxarena.com'),
      SEED_MODE: bindings.text('production'),
      CF_ACCOUNT_ID: bindings.text('36d36629793c68fc3250418e584b8296'),
      OTP_FROM_EMAIL: bindings.text('BX Arena <noreply@bxarena.com>'),
      LITESTREAM_BUCKET: bindings.text('bxarena-sqlite'),
      LITESTREAM_ENDPOINT: bindings.text(
        'https://36d36629793c68fc3250418e584b8296.r2.cloudflarestorage.com',
      ),
      AUTH_OTP_SECRET: bindings.secret(),
      CF_EMAIL_API_TOKEN: bindings.secret(),
      LITESTREAM_ACCESS_KEY_ID: bindings.secret(),
      LITESTREAM_SECRET_ACCESS_KEY: bindings.secret(),
      APPLE_REVIEW_EMAIL: bindings.secret(),
      APPLE_REVIEW_OTP: bindings.secret(),
      WECHAT_APP_ID: bindings.secret(),
      WECHAT_APP_SECRET: bindings.secret(),
    },
    exports: {
      ArenaBackend: exports.durableObject({
        storage: 'sqlite',
        container: arenaBackend,
      }),
    },
  },
  containers: [arenaBackend],
});
