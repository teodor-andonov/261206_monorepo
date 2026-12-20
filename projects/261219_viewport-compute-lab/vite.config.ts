import {defineConfig} from 'vite';
export default defineConfig({base:'./',build:{outDir:'build',chunkSizeWarningLimit:4800,
  rollupOptions:{output:{manualChunks(id){if(id.includes('/node_modules/typescript/'))return 'parser';}}}
}});
