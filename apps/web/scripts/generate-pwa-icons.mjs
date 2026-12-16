#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, '..');
const SOURCE_SVG = path.join(WEB_ROOT, 'public', 'icon.svg');
const OUTPUT_DIR = path.join(WEB_ROOT, 'public', 'icons');
const BG_NAVY = '#0E1525';

function printHelp() {
  console.log(
    [
      'Usage: node scripts/generate-pwa-icons.mjs [--help]',
      '',
      'Renders production PWA & iOS/Android PNG icons from public/icon.svg into public/icons/:',
      '  - icon-192.png          (192x192)',
      '  - icon-512.png          (512x512)',
      '  - icon-maskable-512.png (512x512 with #0E1525 adaptive safe-zone padding)',
      '  - apple-touch-icon.png  (180x180 with #0E1525 opaque background)',
    ].join('\n'),
  );
}

/**
 * Extracts the inner markup of the root <svg> element so it can be composed
 * cleanly on an opaque safe-zone canvas without nested <svg> scaling quirks.
 */
function extractSvgInnerMarkup(svgSource) {
  const match = svgSource.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  if (!match || !match[1]) {
    throw new Error('Could not parse inner markup from public/icon.svg');
  }
  return match[1].trim();
}

function buildPaddedSvg(innerMarkup, canvasSize, artworkRatio) {
  const artworkSize = Math.round(canvasSize * artworkRatio);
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

function renderPng(svgMarkup, size) {
  const resvg = new Resvg(svgMarkup, {
    fitTo: { mode: 'width', value: size },
    font: { loadSystemFonts: false },
  });
  const rendered = resvg.render();
  const pngBuffer = rendered.asPng();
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
  await fs.mkdir(OUTPUT_DIR, { recursive: true });

  const targets = [
    {
      filename: 'icon-192.png',
      size: 192,
      svg: rawSvg,
    },
    {
      filename: 'icon-512.png',
      size: 512,
      svg: rawSvg,
    },
    {
      // 64% artwork inside 512x512 keeps all corners strictly inside Android's 80% safe circle
      filename: 'icon-maskable-512.png',
      size: 512,
      svg: buildPaddedSvg(innerMarkup, 512, 0.64),
    },
    {
      // 86% artwork on opaque #0E1525 canvas fits iOS Home Screen squircle cleanly
      filename: 'apple-touch-icon.png',
      size: 180,
      svg: buildPaddedSvg(innerMarkup, 180, 0.86),
    },
  ];

  const results = [];
  for (const target of targets) {
    const { width, height, pngBuffer } = renderPng(target.svg, target.size);
    if (width !== target.size || height !== target.size) {
      throw new Error(
        `Unexpected dimensions for ${target.filename}: expected ${target.size}x${target.size}, got ${width}x${height}`,
      );
    }
    const outPath = path.join(OUTPUT_DIR, target.filename);
    await fs.writeFile(outPath, pngBuffer);
    results.push({
      file: `public/icons/${target.filename}`,
      width,
      height,
      bytes: pngBuffer.length,
    });
  }

  console.log(JSON.stringify({ ok: true, generated: results }, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
