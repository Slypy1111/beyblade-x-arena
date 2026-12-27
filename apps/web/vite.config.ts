import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const APP_VERSION = (process.env.VITE_APP_VERSION ?? '').trim() || '1.1.0';
const APP_BUILD_NUMBER = (() => {
  const raw =
    process.env.VITE_APP_BUILD_NUMBER ??
    process.env.ANDROID_VERSION_CODE ??
    process.env.GITHUB_RUN_NUMBER ??
    '16';
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 16;
})();
const WEB_BUILD_ID = (() => {
  const explicit = (process.env.VITE_WEB_BUILD_ID ?? '').trim();
  if (explicit) return explicit.slice(0, 12);
  const sha = (process.env.GITHUB_SHA ?? '').trim();
  if (sha) return sha.slice(0, 8);
  return `local-${Date.now().toString(36)}`;
})();

function bxArenaBuildStampPlugin(): Plugin {
  return {
    name: 'bxarena-build-stamp',
    apply: 'build',
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(outDir)) return;

      const swPath = path.join(outDir, 'sw.js');
      if (fs.existsSync(swPath)) {
        const swContent = fs.readFileSync(swPath, 'utf8');
        const stamped = swContent.replaceAll(
          '__BXA_SW_CACHE_VERSION__',
          `bxa-pitwall-${WEB_BUILD_ID}`,
        );
        fs.writeFileSync(swPath, stamped, 'utf8');
      }

      const versionPayload = {
        version: APP_VERSION,
        buildNumber: APP_BUILD_NUMBER,
        buildId: WEB_BUILD_ID,
        builtAt: new Date().toISOString(),
      };
      fs.writeFileSync(
        path.join(outDir, 'version.json'),
        `${JSON.stringify(versionPayload, null, 2)}\n`,
        'utf8',
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), bxArenaBuildStampPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __APP_BUILD_NUMBER__: JSON.stringify(APP_BUILD_NUMBER),
    __WEB_BUILD_ID__: JSON.stringify(WEB_BUILD_ID),
  },
  resolve: {
    dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'motion/react',
      '@phosphor-icons/react',
      'qrcode',
      'three',
      'maplibre-gl',
      'zod',
    ],
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:4000',
        ws: true,
        changeOrigin: true,
      },
      '/og': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three-earth';
          if (id.includes('node_modules/maplibre-gl')) return 'maplibre';
          if (id.includes('node_modules/motion') || id.includes('node_modules/framer-motion')) {
            return 'motion';
          }
          if (id.includes('node_modules/@phosphor-icons')) return 'icons';
          if (id.includes('node_modules/qrcode')) return 'qrcode';
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
            return 'react';
          }
          if (id.includes('packages/domain') || id.includes('packages/sync-protocol')) {
            return 'domain';
          }
          return undefined;
        },
      },
    },
  },
});
