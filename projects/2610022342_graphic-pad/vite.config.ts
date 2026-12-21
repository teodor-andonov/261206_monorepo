import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

export default defineConfig({
  base: './',
  plugins: [viteSingleFile(), {
    name: 'portable-and-pwa',
    closeBundle() {
      const notice = readFileSync('LUCIDE_LICENSE.txt', 'utf8').replaceAll('--', '—');
      const portable = readFileSync('dist/index.html', 'utf8') + `\n<!-- Lucide icon notices\n${notice}\n-->`;
      writeFileSync('dist/graphic-pad.html', portable);
      // The first actual head is before bundled JavaScript; an iframe HTML string may also contain </head>.
      const hosted = portable.replace('<head>', `<head><link rel="manifest" href="./manifest.webmanifest"><meta name="theme-color" content="#344e3b"><link rel="apple-touch-icon" href="./icons/icon-192.png">`)
        + '<script defer src="./pwa-update.js"></script>';
      writeFileSync('dist/index.html', hosted);
      const worker = readFileSync('scripts/service-worker.js', 'utf8');
      const version = createHash('sha256').update(hosted).update(worker)
        .update(readFileSync('public/manifest.webmanifest'))
        .update(readFileSync('public/pwa-update.js'))
        .update(readFileSync('public/icons/icon.svg'))
        .update(readFileSync('public/icons/icon-maskable.svg'))
        .update(readFileSync('public/icons/icon-maskable-192.png'))
        .update(readFileSync('public/icons/icon-maskable-512.png'))
        .update(readFileSync('public/icons/icon-192.png'))
        .update(readFileSync('public/icons/icon-512.png')).digest('hex').slice(0, 16);
      writeFileSync('dist/sw.js', worker.replace('__BUILD_VERSION__', version));
    },
  }],
  build: { target: 'es2022', assetsInlineLimit: 100000000 },
  test: { environment: 'jsdom' },
} as any);
