#!/usr/bin/env node
/**
 * Beyblade X Arena — Headless WeChat Mini Program CI Wrapper (`miniprogram-ci`).
 *
 * Usage:
 *   node apps/miniprogram-spike/scripts/mp-ci.mjs --help
 *   node apps/miniprogram-spike/scripts/mp-ci.mjs --mode preview --dry-run
 *   node apps/miniprogram-spike/scripts/mp-ci.mjs --mode preview --appid wx123... --key ./private.wx123.key
 *   node apps/miniprogram-spike/scripts/mp-ci.mjs --mode upload --appid wx123... --key ./private.wx123.key --version 1.0.0 --desc "Release"
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DEFAULT_QR_OUTPUT = path.join(PROJECT_ROOT, 'dist', 'preview-qr.jpg');

function printHelp() {
  const lines = [
    'Beyblade X Arena — WeChat Mini Program CI Wrapper (miniprogram-ci)',
    '',
    'Usage:',
    '  node apps/miniprogram-spike/scripts/mp-ci.mjs [options]',
    '',
    'Options:',
    '  -h, --help                   Show this help text and exit',
    '  --mode <preview|upload>      CI action mode (default: preview)',
    '  --appid <wx...>              WeChat Mini Program AppID (env: WECHAT_MP_APPID or WECHAT_APP_ID)',
    '  --key <path>                 Path to WeChat upload private key file (env: WECHAT_MP_PRIVATE_KEY_PATH)',
    '  --version <semver>           Build version string (default: 1.0.0, env: MP_VERSION)',
    '  --desc <text>                Release/preview notes (default: Beyblade X Arena WeChat Mini Program)',
    '  --robot <1..30>              CI robot number 1..30 (default: 1)',
    '  --qr-output <path>           Preview QR output file (default: apps/miniprogram-spike/dist/preview-qr.jpg)',
    '  --qr-format <image|base64|terminal>  Preview QR format (default: image)',
    '  --dry-run                    Validate project & print structured execution plan without uploading',
    '  --json                       Emit structured JSON output',
    '',
    'Prerequisites for live preview/upload:',
    '  1. Install miniprogram-ci: npm i -D miniprogram-ci',
    '  2. Download the upload private key from WeChat MP Console (開發管理 -> 開發設置 -> 小程序代碼上傳)',
    '  3. Whitelist CI runner IP in WeChat MP Console (or disable IP whitelist for local testing)',
    ''
  ];
  console.log(lines.join('\n'));
}

function parseArgs(argv) {
  const parsed = {
    help: false,
    mode: 'preview',
    appid: '',
    keyPath: '',
    version: process.env.MP_VERSION || '1.0.0',
    desc: process.env.MP_DESC || 'Beyblade X Arena WeChat Mini Program',
    robot: 1,
    qrOutput: DEFAULT_QR_OUTPUT,
    qrFormat: 'image',
    dryRun: false,
    json: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      parsed.help = true;
    } else if (arg === '--dry-run') {
      parsed.dryRun = true;
    } else if (arg === '--json') {
      parsed.json = true;
    } else if (arg === '--mode' && argv[i + 1]) {
      parsed.mode = argv[++i].trim().toLowerCase();
    } else if (arg.startsWith('--mode=')) {
      parsed.mode = arg.slice('--mode='.length).trim().toLowerCase();
    } else if (arg === '--appid' && argv[i + 1]) {
      parsed.appid = argv[++i].trim();
    } else if (arg.startsWith('--appid=')) {
      parsed.appid = arg.slice('--appid='.length).trim();
    } else if (arg === '--key' && argv[i + 1]) {
      parsed.keyPath = argv[++i].trim();
    } else if (arg.startsWith('--key=')) {
      parsed.keyPath = arg.slice('--key='.length).trim();
    } else if (arg === '--version' && argv[i + 1]) {
      parsed.version = argv[++i].trim();
    } else if (arg.startsWith('--version=')) {
      parsed.version = arg.slice('--version='.length).trim();
    } else if (arg === '--desc' && argv[i + 1]) {
      parsed.desc = argv[++i].trim();
    } else if (arg.startsWith('--desc=')) {
      parsed.desc = arg.slice('--desc='.length).trim();
    } else if (arg === '--robot' && argv[i + 1]) {
      parsed.robot = Number.parseInt(argv[++i], 10) || 1;
    } else if (arg.startsWith('--robot=')) {
      parsed.robot = Number.parseInt(arg.slice('--robot='.length), 10) || 1;
    } else if (arg === '--qr-output' && argv[i + 1]) {
      parsed.qrOutput = path.resolve(argv[++i]);
    } else if (arg.startsWith('--qr-output=')) {
      parsed.qrOutput = path.resolve(arg.slice('--qr-output='.length));
    } else if (arg === '--qr-format' && argv[i + 1]) {
      parsed.qrFormat = argv[++i].trim().toLowerCase();
    } else if (arg.startsWith('--qr-format=')) {
      parsed.qrFormat = arg.slice('--qr-format='.length).trim().toLowerCase();
    } else {
      throw new Error(`Unknown CLI option: ${arg}`);
    }
  }

  return parsed;
}

function readProjectManifest() {
  const appJsonPath = path.join(PROJECT_ROOT, 'app.json');
  const projectConfigPath = path.join(PROJECT_ROOT, 'project.config.json');
  const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  const projectConfig = JSON.parse(fs.readFileSync(projectConfigPath, 'utf8'));
  return { appJson, projectConfig };
}

function validateProjectFiles(appJson) {
  const missing = [];
  const pages = Array.isArray(appJson.pages) ? appJson.pages : [];
  for (const pagePath of pages) {
    for (const ext of ['.js', '.json', '.wxml', '.wxss']) {
      const full = path.join(PROJECT_ROOT, pagePath + ext);
      if (!fs.existsSync(full)) {
        missing.push(`${pagePath}${ext}`);
      }
    }
  }
  return { pagesCount: pages.length, missing };
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[mp-ci] ${err.message}`);
    printHelp();
    process.exit(2);
  }

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  if (opts.mode !== 'preview' && opts.mode !== 'upload') {
    console.error(`[mp-ci] Invalid --mode "${opts.mode}". Expected "preview" or "upload".`);
    process.exit(2);
  }

  if (!Number.isInteger(opts.robot) || opts.robot < 1 || opts.robot > 30) {
    console.error(`[mp-ci] Invalid --robot "${opts.robot}". Expected integer 1..30.`);
    process.exit(2);
  }

  const { appJson, projectConfig } = readProjectManifest();
  const fileCheck = validateProjectFiles(appJson);
  if (fileCheck.missing.length > 0) {
    console.error(`[mp-ci] Missing Mini Program page assets: ${fileCheck.missing.join(', ')}`);
    process.exit(1);
  }

  const effectiveAppId =
    opts.appid ||
    (process.env.WECHAT_MP_APPID || '').trim() ||
    (process.env.WECHAT_APP_ID || '').trim() ||
    (projectConfig.appid || '').trim();
  const effectiveKeyPath = opts.keyPath
    ? path.resolve(opts.keyPath)
    : (process.env.WECHAT_MP_PRIVATE_KEY_PATH || '').trim()
      ? path.resolve(process.env.WECHAT_MP_PRIVATE_KEY_PATH.trim())
      : '';

  const compileSettings = {
    es6: true,
    es7: true,
    minify: true,
    minifyJS: true,
    minifyWXML: true,
    minifyWXSS: true,
    autoPrefixWXSS: true
  };

  const ignores = ['node_modules/**/*', 'scripts/**/*', 'dist/**/*', 'README.md'];

  if (opts.dryRun) {
    const plan = {
      ok: true,
      dryRun: true,
      mode: opts.mode,
      projectPath: PROJECT_ROOT,
      appid: effectiveAppId || '(unset)',
      isRealAppId: Boolean(effectiveAppId && effectiveAppId !== 'touristappid'),
      privateKeyPath: effectiveKeyPath || '(unset)',
      privateKeyExists: Boolean(effectiveKeyPath && fs.existsSync(effectiveKeyPath)),
      version: opts.version,
      desc: opts.desc,
      robot: opts.robot,
      qrOutput: opts.mode === 'preview' ? opts.qrOutput : null,
      pages: appJson.pages,
      subpackages: (appJson.subpackages || []).map((s) => ({
        root: s.root,
        independent: Boolean(s.independent)
      })),
      setting: compileSettings,
      ignores
    };
    console.log(JSON.stringify(plan, null, 2));
    process.exit(0);
  }

  // Live preview/upload credential checks
  if (!effectiveAppId || effectiveAppId === 'touristappid') {
    const msg =
      'Real WeChat AppID is required for live preview/upload (pass --appid wx... or set WECHAT_MP_APPID; touristappid is rejected by WeChat CI).';
    if (opts.json) {
      console.log(JSON.stringify({ ok: false, error: 'MISSING_APPID', message: msg }, null, 2));
    } else {
      console.error(`[mp-ci] ${msg}`);
    }
    process.exit(1);
  }

  if (!effectiveKeyPath || !fs.existsSync(effectiveKeyPath)) {
    const msg =
      'WeChat upload private key file not found (pass --key <path> or set WECHAT_MP_PRIVATE_KEY_PATH).';
    if (opts.json) {
      console.log(JSON.stringify({ ok: false, error: 'MISSING_PRIVATE_KEY', message: msg }, null, 2));
    } else {
      console.error(`[mp-ci] ${msg}`);
    }
    process.exit(1);
  }

  let ci;
  try {
    const imported = await import('miniprogram-ci');
    ci = imported.default || imported;
  } catch (err) {
    const msg =
      'Package "miniprogram-ci" is not installed yet. Run `npm i -D miniprogram-ci` and retry.';
    if (opts.json) {
      console.log(
        JSON.stringify({ ok: false, error: 'MISSING_DEPENDENCY', message: msg, detail: err.message }, null, 2)
      );
    } else {
      console.error(`[mp-ci] ${msg}`);
    }
    process.exit(1);
  }

  const project = new ci.Project({
    appid: effectiveAppId,
    type: 'miniProgram',
    projectPath: PROJECT_ROOT,
    privateKeyPath: effectiveKeyPath,
    ignores
  });

  const onProgressUpdate = opts.json
    ? undefined
    : (info) => {
        if (info && info._msg) {
          console.log(`[mp-ci] ${info._msg}`);
        }
      };

  let result;
  if (opts.mode === 'preview') {
    fs.mkdirSync(path.dirname(opts.qrOutput), { recursive: true });
    result = await ci.preview({
      project,
      desc: opts.desc,
      setting: compileSettings,
      qrcodeFormat: opts.qrFormat,
      qrcodeOutputDest: opts.qrOutput,
      robot: opts.robot,
      onProgressUpdate
    });
  } else {
    result = await ci.upload({
      project,
      version: opts.version,
      desc: opts.desc,
      setting: compileSettings,
      robot: opts.robot,
      onProgressUpdate
    });
  }

  const output = {
    ok: true,
    mode: opts.mode,
    appid: effectiveAppId,
    version: opts.version,
    robot: opts.robot,
    qrOutput: opts.mode === 'preview' ? opts.qrOutput : null,
    subPackageInfo: result && result.subPackageInfo ? result.subPackageInfo : []
  };

  console.log(JSON.stringify(output, null, 2));
}

main().catch((err) => {
  console.error('[mp-ci] Fatal error:', err && err.message ? err.message : err);
  process.exit(1);
});
