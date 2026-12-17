#!/usr/bin/env node
/**
 * Beyblade X Arena — WeChat Mini Program Release Configurator (HK Company / Overseas Entity & Mainland).
 *
 * Updates `project.config.json` safely with a real Mini Program AppID (never storing AppSecret
 * inside the repository), aligns `utils/api-client.js` release endpoint, and emits the exact
 * `mp.weixin.qq.com` server domain whitelist & upload commands.
 *
 * Usage:
 *   node scripts/configure-release.mjs --help
 *   node scripts/configure-release.mjs --appid wx1234567890abcdef --entity hk-company --dry-run
 *   node scripts/configure-release.mjs --appid wx1234567890abcdef --entity hk-company
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MP_ROOT = path.resolve(__dirname, '..');
const PROJECT_CONFIG_PATH = path.join(MP_ROOT, 'project.config.json');

const APPID_RE = /^wx[0-9a-f]{16}$/i;
const DEFAULT_API_ORIGIN = 'https://beyblade.xtradereverse.com';

function printHelp() {
  console.log(`Beyblade X Arena — WeChat Mini Program Release Configurator

Usage:
  node scripts/configure-release.mjs [options]

Options:
  --appid <wx...>        Real WeChat Mini Program AppID from mp.weixin.qq.com (18 chars, starts with wx)
  --entity <type>        Subject type: hk-company (default, overseas BR, no Mainland ICP needed for overseas server) | mainland
  --api-origin <https>   Production HTTPS API origin (default: ${DEFAULT_API_ORIGIN})
  --dry-run              Validate and print JSON summary without modifying files
  --help                 Show this help message
`);
}

function parseArgs(argv) {
  const opts = {
    appid: '',
    entity: 'hk-company',
    apiOrigin: DEFAULT_API_ORIGIN,
    dryRun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--appid' && argv[i + 1]) opts.appid = argv[++i].trim();
    else if (arg === '--entity' && argv[i + 1]) opts.entity = argv[++i].trim().toLowerCase();
    else if (arg === '--api-origin' && argv[i + 1]) opts.apiOrigin = argv[++i].trim().replace(/\/+$/, '');
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  if (!['hk-company', 'mainland'].includes(opts.entity)) {
    console.error(JSON.stringify({ ok: false, error: 'INVALID_ENTITY', allowed: ['hk-company', 'mainland'] }, null, 2));
    process.exit(1);
  }

  if (!opts.apiOrigin.startsWith('https://')) {
    console.error(JSON.stringify({ ok: false, error: 'HTTPS_REQUIRED', message: 'WeChat production server domains must use https:// with TLS 1.2+.' }, null, 2));
    process.exit(1);
  }

  if (!opts.appid) {
    console.error(JSON.stringify({ ok: false, error: 'APPID_REQUIRED', hint: 'Pass --appid wx<16-hex-chars> from mp.weixin.qq.com.' }, null, 2));
    process.exit(1);
  }

  if (!APPID_RE.test(opts.appid)) {
    console.error(JSON.stringify({ ok: false, error: 'INVALID_APPID_FORMAT', received: opts.appid, expected: 'wx + 16 hex characters' }, null, 2));
    process.exit(1);
  }

  const raw = fs.readFileSync(PROJECT_CONFIG_PATH, 'utf8');
  const cfg = JSON.parse(raw);
  const previousAppId = cfg.appid;
  const wssOrigin = opts.apiOrigin.replace(/^https:\/\//i, 'wss://');

  const updatedCfg = {
    ...cfg,
    appid: opts.appid,
    setting: {
      ...(cfg.setting ?? {}),
      urlCheck: true,
    },
  };

  if (!opts.dryRun) {
    fs.writeFileSync(PROJECT_CONFIG_PATH, `${JSON.stringify(updatedCfg, null, 2)}\n`, 'utf8');
  }

  const summary = {
    ok: true,
    dryRun: opts.dryRun,
    entity: opts.entity,
    icpFilingRequired: opts.entity === 'mainland',
    previousAppId,
    nextAppId: opts.appid,
    projectConfigPath: PROJECT_CONFIG_PATH,
    wechatBackendWhitelist: {
      request: opts.apiOrigin,
      socket: wssOrigin,
      uploadFile: opts.apiOrigin,
      downloadFile: opts.apiOrigin,
    },
    backendEnvRequired: [
      `WECHAT_APP_ID=${opts.appid}`,
      'WECHAT_APP_SECRET=<paste-from-mp.weixin.qq.com-only-in-local-or-server-env-never-commit>',
    ],
    nextCommands: {
      devtoolsUpload: `wechatide -c Antigravity upload --project "${MP_ROOT}" --upload-version 1.0.0 --desc "Beyblade X Arena HK Release"`,
      headlessCiUpload: `node scripts/mp-ci.mjs --mode upload --appid ${opts.appid} --key ./private.${opts.appid}.key --version 1.0.0`,
    },
  };

  console.log(JSON.stringify(summary, null, 2));
}

main();
