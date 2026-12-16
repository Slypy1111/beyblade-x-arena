import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyReply, FastifyRequest } from 'fastify';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_WEB_DIST_DIR = path.resolve(__dirname, '../../web/dist');

const SOCIAL_CRAWLER_UA_RE =
  /WhatsApp|facebookexternalhit|Facebot|Twitterbot|Line\/|MicroMessenger|Slackbot|Discordbot|TelegramBot|LinkedInBot|Googlebot/i;

export function isSocialCrawlerUserAgent(ua?: string | string[] | null): boolean {
  const raw = Array.isArray(ua) ? ua[0] : ua;
  if (!raw) return false;
  return SOCIAL_CRAWLER_UA_RE.test(raw);
}

const MIME_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

export function getMimeTypeForPath(filePath: string): string {
  const base = path.basename(filePath).toLowerCase();
  if (base === 'apple-app-site-association') {
    return 'application/json; charset=utf-8';
  }
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] ?? 'application/octet-stream';
}

export type StaticPathResolution =
  | { status: 'INVALID' }
  | { status: 'FOUND'; filePath: string; mimeType: string; cacheControl: string }
  | { status: 'NOT_FOUND'; isAssetPath: boolean };

export function resolveSafeStaticFile(
  rootDir: string,
  rawUrlPath: string,
): StaticPathResolution {
  const pathname = rawUrlPath.split('?')[0] ?? '/';

  // Reject null bytes, backslashes, or encoded backslashes/nulls immediately
  if (
    pathname.includes('\0') ||
    pathname.includes('\\') ||
    /%00|%5c/i.test(pathname)
  ) {
    return { status: 'INVALID' };
  }

  const rawSegments = pathname.split('/');
  const decodedSegments: string[] = [];

  for (const rawSeg of rawSegments) {
    if (rawSeg === '') continue;
    let decoded: string;
    try {
      decoded = decodeURIComponent(rawSeg);
    } catch {
      return { status: 'INVALID' };
    }
    if (
      decoded === '.' ||
      decoded === '..' ||
      decoded.includes('..') ||
      decoded.includes('/') ||
      decoded.includes('\\') ||
      decoded.includes('\0')
    ) {
      return { status: 'INVALID' };
    }
    decodedSegments.push(decoded);
  }

  const isAssetPath = decodedSegments[0] === 'assets';
  if (decodedSegments.length === 0) {
    return { status: 'NOT_FOUND', isAssetPath: false };
  }

  const resolvedRoot = path.resolve(rootDir);
  const candidate = path.resolve(resolvedRoot, ...decodedSegments);
  if (candidate !== resolvedRoot && !candidate.startsWith(`${resolvedRoot}${path.sep}`)) {
    return { status: 'INVALID' };
  }

  if (!fs.existsSync(candidate)) {
    return { status: 'NOT_FOUND', isAssetPath };
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(candidate);
  } catch {
    return { status: 'NOT_FOUND', isAssetPath };
  }

  if (!stat.isFile()) {
    return { status: 'NOT_FOUND', isAssetPath };
  }

  // Verify realpath containment to block symlink escape outside webDistDir
  try {
    const realRoot = fs.realpathSync(resolvedRoot);
    const realFile = fs.realpathSync(candidate);
    if (!realFile.startsWith(`${realRoot}${path.sep}`)) {
      return { status: 'INVALID' };
    }
  } catch {
    return { status: 'INVALID' };
  }

  const mimeType = getMimeTypeForPath(candidate);
  const baseName = path.basename(candidate).toLowerCase();
  const cacheControl = isAssetPath
    ? 'public, max-age=31536000, immutable'
    : baseName === 'index.html' || baseName === 'sw.js'
      ? 'no-cache'
      : 'public, max-age=300';

  return {
    status: 'FOUND',
    filePath: candidate,
    mimeType,
    cacheControl,
  };
}

export interface StaticSpaHandler {
  readonly rootDir: string;
  readonly indexHtmlPath: string;
  sendIndexHtml(reply: FastifyReply, options?: { varyUserAgent?: boolean }): FastifyReply;
  handleRequest(req: FastifyRequest, reply: FastifyReply): FastifyReply;
}

export function createStaticSpaHandler(
  webDistDirOption?: string | null,
): StaticSpaHandler | null {
  if (webDistDirOption === null) {
    return null;
  }

  let candidateDir: string | null = null;
  if (typeof webDistDirOption === 'string' && webDistDirOption.trim() !== '') {
    candidateDir = path.resolve(webDistDirOption.trim());
  } else if (
    process.env.SERVE_STATIC_WEB === 'true' ||
    process.env.NODE_ENV === 'production'
  ) {
    const envDir = process.env.WEB_DIST_DIR?.trim();
    candidateDir = envDir ? path.resolve(envDir) : DEFAULT_WEB_DIST_DIR;
  }

  if (!candidateDir) {
    return null;
  }

  const indexHtmlPath = path.join(candidateDir, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    return null;
  }

  const rootDir = candidateDir;

  const sendIndexHtml = (
    reply: FastifyReply,
    options: { varyUserAgent?: boolean } = {},
  ): FastifyReply => {
    const html = fs.readFileSync(indexHtmlPath);
    reply
      .status(200)
      .header('Content-Type', 'text/html; charset=utf-8')
      .header('Cache-Control', 'no-cache');
    if (options.varyUserAgent) {
      reply.header('Vary', 'User-Agent');
    }
    return reply.send(html);
  };

  const handleRequest = (req: FastifyRequest, reply: FastifyReply): FastifyReply => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return reply.status(404).send({
        error: 'NOT_FOUND',
        message: `Route ${req.method} ${req.url} not found.`,
      });
    }

    const rawUrl = req.raw.url ?? req.url;
    const pathname = rawUrl.split('?')[0] ?? '/';

    // Never intercept API, WebSocket, or Open Graph image routes with SPA index.html
    if (
      pathname === '/api' ||
      pathname.startsWith('/api/') ||
      pathname === '/ws' ||
      pathname.startsWith('/ws/') ||
      pathname === '/og' ||
      pathname.startsWith('/og/')
    ) {
      return reply.status(404).send({
        error: 'NOT_FOUND',
        message: `Route ${req.method} ${pathname} not found.`,
      });
    }

    const resolved = resolveSafeStaticFile(rootDir, pathname);
    if (resolved.status === 'INVALID') {
      return reply.status(400).send({
        error: 'INVALID_PATH',
        message: 'Invalid static asset path.',
      });
    }

    if (resolved.status === 'FOUND') {
      const content = fs.readFileSync(resolved.filePath);
      reply
        .status(200)
        .header('Content-Type', resolved.mimeType)
        .header('Cache-Control', resolved.cacheControl)
        .header('Content-Length', String(content.byteLength));
      return req.method === 'HEAD' ? reply.send() : reply.send(content);
    }

    if (resolved.isAssetPath) {
      return reply.status(404).send({
        error: 'ASSET_NOT_FOUND',
        message: `Static asset "${pathname}" not found.`,
      });
    }

    return sendIndexHtml(reply);
  };

  return {
    rootDir,
    indexHtmlPath,
    sendIndexHtml,
    handleRequest,
  };
}
