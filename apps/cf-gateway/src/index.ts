import { DurableObject } from 'cloudflare:workers';

export interface Env {
  ASSETS: Fetcher;
  ARENA_BACKEND: DurableObjectNamespace<ArenaBackend>;
  PUBLIC_APP_ORIGIN: string;
  SEED_MODE: string;
  CLEAN_SLATE_CUTOVER_ID?: string;
  MIN_ANDROID_VERSION?: string;
  MIN_ANDROID_BUILD?: string;
  LATEST_ANDROID_VERSION?: string;
  LATEST_ANDROID_BUILD?: string;
  MIN_IOS_VERSION?: string;
  MIN_IOS_BUILD?: string;
  LATEST_IOS_VERSION?: string;
  LATEST_IOS_BUILD?: string;
  CF_ACCOUNT_ID: string;
  OTP_FROM_EMAIL: string;
  LITESTREAM_BUCKET: string;
  LITESTREAM_ENDPOINT: string;
  AUTH_OTP_SECRET?: string;
  CF_EMAIL_API_TOKEN?: string;
  LITESTREAM_ACCESS_KEY_ID?: string;
  LITESTREAM_SECRET_ACCESS_KEY?: string;
  APPLE_REVIEW_EMAIL?: string;
  APPLE_REVIEW_OTP?: string;
  WECHAT_APP_ID?: string;
  WECHAT_APP_SECRET?: string;
}

const CONTAINER_PORT = 4000;
const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
const READY_TIMEOUT_MS = 45_000;
const READY_POLL_MS = 350;
const DRAIN_TIMEOUT_MS = 15_000;
const SIGTERM = 15;

const SOCIAL_CRAWLER_UA_RE =
  /WhatsApp|facebookexternalhit|Facebot|MicroMessenger|Twitterbot|TelegramBot|Slackbot|Discordbot|Line\/|LinkedInBot/i;

interface DurableObjectContainerLike {
  running: boolean;
  images: { base: unknown };
  inspect?(): Promise<{ image?: string } | null>;
  signal?(sig: number): void;
  monitor?(): Promise<void>;
  destroy?(): Promise<void>;
  start(options: {
    image: unknown;
    instance: string;
    enableInternet: boolean;
    env?: Record<string, string>;
  }): void;
  setInactivityTimeout(ms: number): Promise<void>;
  getTcpPort(port: number): { fetch(request: Request): Promise<Response> };
}

export class ArenaBackend extends DurableObject<Env> {
  private starting?: Promise<void>;
  private imageVerified = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const container = (ctx as unknown as { container?: DurableObjectContainerLike }).container;
    if (container?.running) {
      void ctx.blockConcurrencyWhile(() =>
        container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS),
      );
    }
  }

  private buildContainerEnv(): Record<string, string> {
    const out: Record<string, string> = {
      NODE_ENV: 'production',
      HOST: '0.0.0.0',
      PORT: String(CONTAINER_PORT),
      COOKIE_SECURE: 'true',
      DATA_STORE_ENGINE: 'sqlite',
      SQLITE_DB_PATH: '/app/data/arena.sqlite',
      SERVE_STATIC_WEB: 'true',
      ALLOW_DEMO_LOGIN: 'false',
      ALLOW_DEV_RESET: 'false',
      PUBLIC_APP_ORIGIN: this.env.PUBLIC_APP_ORIGIN || 'https://bxarena.com',
      CORS_ALLOWED_ORIGINS:
        'https://bxarena.com,https://www.bxarena.com,bxarena://localhost,capacitor://localhost,https://localhost',
      SEED_MODE: this.env.SEED_MODE || 'production',
      CF_ACCOUNT_ID: this.env.CF_ACCOUNT_ID || '',
      OTP_FROM_EMAIL: this.env.OTP_FROM_EMAIL || 'BX Arena <noreply@bxarena.com>',
      LITESTREAM_BUCKET: this.env.LITESTREAM_BUCKET || '',
      LITESTREAM_ENDPOINT: this.env.LITESTREAM_ENDPOINT || '',
    };

    const optionalSecrets: Array<[string, string | undefined]> = [
      ['CLEAN_SLATE_CUTOVER_ID', this.env.CLEAN_SLATE_CUTOVER_ID],
      ['MIN_ANDROID_VERSION', this.env.MIN_ANDROID_VERSION],
      ['MIN_ANDROID_BUILD', this.env.MIN_ANDROID_BUILD],
      ['LATEST_ANDROID_VERSION', this.env.LATEST_ANDROID_VERSION],
      ['LATEST_ANDROID_BUILD', this.env.LATEST_ANDROID_BUILD],
      ['MIN_IOS_VERSION', this.env.MIN_IOS_VERSION],
      ['MIN_IOS_BUILD', this.env.MIN_IOS_BUILD],
      ['LATEST_IOS_VERSION', this.env.LATEST_IOS_VERSION],
      ['LATEST_IOS_BUILD', this.env.LATEST_IOS_BUILD],
      ['AUTH_OTP_SECRET', this.env.AUTH_OTP_SECRET],
      ['CF_EMAIL_API_TOKEN', this.env.CF_EMAIL_API_TOKEN],
      ['LITESTREAM_ACCESS_KEY_ID', this.env.LITESTREAM_ACCESS_KEY_ID],
      ['LITESTREAM_SECRET_ACCESS_KEY', this.env.LITESTREAM_SECRET_ACCESS_KEY],
      ['APPLE_REVIEW_EMAIL', this.env.APPLE_REVIEW_EMAIL],
      ['APPLE_REVIEW_OTP', this.env.APPLE_REVIEW_OTP],
      ['WECHAT_APP_ID', this.env.WECHAT_APP_ID],
      ['WECHAT_APP_SECRET', this.env.WECHAT_APP_SECRET],
    ];
    for (const [key, val] of optionalSecrets) {
      if (val && val.trim()) {
        out[key] = val.trim();
      }
    }
    return out;
  }

  private async startAndWaitForPort(): Promise<void> {
    const container = (this.ctx as unknown as { container: DurableObjectContainerLike }).container;
    const targetImage = container.images.base;

    // Under schedulingPolicy: 'durable-object', deploying a new Worker version updates
    // `container.images.base` without restarting an already-running Container. On the
    // first request handled by a freshly deployed Worker instance, compare the running
    // image digest against `targetImage` and perform a graceful SIGTERM drain (so Litestream
    // flushes final SQLite WAL segments to R2) before booting the updated image.
    if (container.running && !this.imageVerified && typeof container.inspect === 'function') {
      try {
        const info = await container.inspect();
        if (info && info.image && info.image !== '' && info.image !== targetImage) {
          if (typeof container.signal === 'function' && typeof container.monitor === 'function') {
            let drainTimer: ReturnType<typeof setTimeout> | undefined;
            container.signal(SIGTERM);
            try {
              await Promise.race([
                container.monitor().catch(() => undefined),
                new Promise<void>((resolve) => {
                  drainTimer = setTimeout(resolve, DRAIN_TIMEOUT_MS);
                }),
              ]);
            } finally {
              if (drainTimer !== undefined) {
                clearTimeout(drainTimer);
              }
            }
          }
          if (container.running && typeof container.destroy === 'function') {
            await container.destroy();
          }
        }
      } catch {
        // Non-fatal: fall through to readiness check or normal start
      }
    }

    if (!container.running) {
      container.start({
        image: targetImage,
        instance: 'basic',
        enableInternet: true,
        env: this.buildContainerEnv(),
      });
    }
    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);

    const deadline = Date.now() + READY_TIMEOUT_MS;
    const port = container.getTcpPort(CONTAINER_PORT);
    while (Date.now() < deadline) {
      try {
        const res = await port.fetch(new Request('http://container/api/health'));
        if (res.ok) {
          this.imageVerified = true;
          return;
        }
      } catch {
        // Container still restoring SQLite from R2 or starting Fastify
      }
      await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS));
    }
    throw new Error('BX Arena container did not become healthy within 45s');
  }

  async fetch(request: Request): Promise<Response> {
    const container = (this.ctx as unknown as { container: DurableObjectContainerLike }).container;
    if (!this.imageVerified || !container.running) {
      this.starting ??= this.startAndWaitForPort().finally(() => {
        this.starting = undefined;
      });
      await this.starting;
    }
    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);

    const url = new URL(request.url);
    url.protocol = 'http:';
    url.host = 'container';
    const forwarded = new Request(url.toString(), request);
    forwarded.headers.delete('host');
    forwarded.headers.set('x-forwarded-proto', 'https');
    forwarded.headers.set('x-forwarded-host', new URL(request.url).host);
    return container.getTcpPort(CONTAINER_PORT).fetch(forwarded);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // Canonical redirect www.bxarena.com -> bxarena.com
    if (url.hostname === 'www.bxarena.com') {
      url.hostname = 'bxarena.com';
      return Response.redirect(url.toString(), 308);
    }

    // Serve Apple Universal Links & Android App Links from static assets with strict JSON MIME
    if (pathname === '/.well-known/apple-app-site-association' || pathname === '/.well-known/assetlinks.json') {
      const assetRes = await env.ASSETS.fetch(request);
      const headers = new Headers(assetRes.headers);
      headers.set('Content-Type', 'application/json; charset=utf-8');
      headers.set('Cache-Control', 'public, max-age=300');
      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers,
      });
    }

    const isApiOrWs = pathname.startsWith('/api/') || pathname.startsWith('/ws/') || pathname === '/ws';
    const ua = request.headers.get('user-agent') ?? '';
    const isSocialOgRequest =
      (pathname.startsWith('/join/') || pathname.startsWith('/tournaments/')) &&
      SOCIAL_CRAWLER_UA_RE.test(ua);

    if (isApiOrWs || isSocialOgRequest) {
      const stub = env.ARENA_BACKEND.getByName('prod-primary');
      return stub.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
};
