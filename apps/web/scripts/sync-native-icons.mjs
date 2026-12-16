#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { Resvg } from '@resvg/resvg-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, '..');
const SOURCE_SVG = path.join(WEB_ROOT, 'public', 'icon.svg');
const ANDROID_RES = path.join(WEB_ROOT, 'android', 'app', 'src', 'main', 'res');
const IOS_APPICON_DIR = path.join(
  WEB_ROOT,
  'ios',
  'App',
  'App',
  'Assets.xcassets',
  'AppIcon.appiconset',
);
const BG_NAVY = '#0E1525';

function printHelp() {
  console.log(
    [
      'Usage: node scripts/sync-native-icons.mjs [--help]',
      '',
      'Renders Beyblade X Arena emblem PNGs from public/icon.svg into:',
      '  - Android res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher{,_round,_foreground}.png',
      '  - iOS Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png (1024x1024 opaque)',
    ].join('\n'),
  );
}

function extractSvgInnerMarkup(svgSource) {
  const match = svgSource.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  if (!match || !match[1]) {
    throw new Error('Could not parse inner markup from public/icon.svg');
  }
  return match[1].trim();
}

function buildSquareOpaqueSvg(innerMarkup, canvasSize, artworkRatio) {
  const artworkSize = canvasSize * artworkRatio;
  const offset = (canvasSize - artworkSize) / 2;
  const scale = artworkSize / 128;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasSize}" height="${canvasSize}" viewBox="0 0 ${canvasSize} ${canvasSize}" fill="none">`,
    `  <rect width="${canvasSize}" height="${canvasSize}" fill="${BG_NAVY}"/>`,
    `  <g transform="translate(${offset} ${offset}) scale(${scale})">`,
    `    ${innerMarkup}`,
    '  </g>',
    '</svg>',
  ].join('\n');
}

function buildRoundSvg(innerMarkup, canvasSize, artworkRatio) {
  const artworkSize = canvasSize * artworkRatio;
  const offset = (canvasSize - artworkSize) / 2;
  const scale = artworkSize / 128;
  const r = canvasSize / 2;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasSize}" height="${canvasSize}" viewBox="0 0 ${canvasSize} ${canvasSize}" fill="none">`,
    '  <defs>',
    `    <clipPath id="roundClip"><circle cx="${r}" cy="${r}" r="${r}"/></clipPath>`,
    '  </defs>',
    '  <g clip-path="url(#roundClip)">',
    `    <rect width="${canvasSize}" height="${canvasSize}" fill="${BG_NAVY}"/>`,
    `    <g transform="translate(${offset} ${offset}) scale(${scale})">`,
    `      ${innerMarkup}`,
    '    </g>',
    '  </g>',
    '</svg>',
  ].join('\n');
}

function buildAdaptiveForegroundSvg(innerMarkup, canvasSize, artworkRatio) {
  const artworkSize = canvasSize * artworkRatio;
  const offset = (canvasSize - artworkSize) / 2;
  const scale = artworkSize / 128;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasSize}" height="${canvasSize}" viewBox="0 0 ${canvasSize} ${canvasSize}" fill="none">`,
    `  <g transform="translate(${offset} ${offset}) scale(${scale})">`,
    `    ${innerMarkup}`,
    '  </g>',
    '</svg>',
  ].join('\n');
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

/**
 * Encodes an opaque 24-bit RGB PNG (colorType 2, zero alpha channel)
 * so Apple App Store Connect / TestFlight never raises ITMS-90717.
 */
function encodeOpaqueRgbPng(rgbaPixels, width, height) {
  const rowBytes = width * 3;
  const raw = Buffer.alloc((rowBytes + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (rowBytes + 1);
    raw[rowStart] = 0; // filter type: None
    for (let x = 0; x < width; x += 1) {
      const srcIdx = (y * width + x) * 4;
      const dstIdx = rowStart + 1 + x * 3;
      raw[dstIdx] = rgbaPixels[srcIdx];
      raw[dstIdx + 1] = rgbaPixels[srcIdx + 1];
      raw[dstIdx + 2] = rgbaPixels[srcIdx + 2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: Truecolor RGB (no alpha channel)
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderPng(svgMarkup, size, { opaqueRgb = false } = {}) {
  const resvg = new Resvg(svgMarkup, {
    fitTo: { mode: 'width', value: size },
    font: { loadSystemFonts: false },
  });
  const rendered = resvg.render();
  if (rendered.width !== size || rendered.height !== size) {
    throw new Error(`Expected ${size}x${size}, rendered ${rendered.width}x${rendered.height}`);
  }
  const pngBuffer = opaqueRgb
    ? encodeOpaqueRgbPng(rendered.pixels, rendered.width, rendered.height)
    : rendered.asPng();
  return {
    width: rendered.width,
    height: rendered.height,
    pngBuffer,
  };
}

async function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    printHelp();
    return;
  }

  const rawSvg = await fs.readFile(SOURCE_SVG, 'utf8');
  const innerMarkup = extractSvgInnerMarkup(rawSvg);

  const androidDensities = [
    { dir: 'mipmap-mdpi', launcher: 48, foreground: 108 },
    { dir: 'mipmap-hdpi', launcher: 72, foreground: 162 },
    { dir: 'mipmap-xhdpi', launcher: 96, foreground: 216 },
    { dir: 'mipmap-xxhdpi', launcher: 144, foreground: 324 },
    { dir: 'mipmap-xxxhdpi', launcher: 192, foreground: 432 },
  ];

  const written = [];

  for (const d of androidDensities) {
    const outDir = path.join(ANDROID_RES, d.dir);
    await fs.mkdir(outDir, { recursive: true });

    const legacyIcon = renderPng(rawSvg, d.launcher);
    const legacyPath = path.join(outDir, 'ic_launcher.png');
    await fs.writeFile(legacyPath, legacyIcon.pngBuffer);
    written.push({
      file: `android/app/src/main/res/${d.dir}/ic_launcher.png`,
      width: legacyIcon.width,
      height: legacyIcon.height,
      bytes: legacyIcon.pngBuffer.length,
    });

    const roundIcon = renderPng(buildRoundSvg(innerMarkup, d.launcher, 0.8), d.launcher);
    const roundPath = path.join(outDir, 'ic_launcher_round.png');
    await fs.writeFile(roundPath, roundIcon.pngBuffer);
    written.push({
      file: `android/app/src/main/res/${d.dir}/ic_launcher_round.png`,
      width: roundIcon.width,
      height: roundIcon.height,
      bytes: roundIcon.pngBuffer.length,
    });

    // 62% artwork centered in 108dp adaptive icon keeps full emblem inside Android's 66dp safe circle
    const fgIcon = renderPng(buildAdaptiveForegroundSvg(innerMarkup, d.foreground, 0.62), d.foreground);
    const fgPath = path.join(outDir, 'ic_launcher_foreground.png');
    await fs.writeFile(fgPath, fgIcon.pngBuffer);
    written.push({
      file: `android/app/src/main/res/${d.dir}/ic_launcher_foreground.png`,
      width: fgIcon.width,
      height: fgIcon.height,
      bytes: fgIcon.pngBuffer.length,
    });
  }

  await fs.mkdir(IOS_APPICON_DIR, { recursive: true });
  const iosIcon = renderPng(buildSquareOpaqueSvg(innerMarkup, 1024, 0.86), 1024, {
    opaqueRgb: true,
  });
  const iosPath = path.join(IOS_APPICON_DIR, 'AppIcon-512@2x.png');
  await fs.writeFile(iosPath, iosIcon.pngBuffer);
  written.push({
    file: 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png',
    width: iosIcon.width,
    height: iosIcon.height,
    colorType: 'RGB_OPAQUE',
    bytes: iosIcon.pngBuffer.length,
  });

  console.log(JSON.stringify({ ok: true, count: written.length, generated: written }, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
