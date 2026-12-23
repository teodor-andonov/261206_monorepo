import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({plugins:[react(),tailwindcss()],base:'./',build:{outDir:'build',chunkSizeWarningLimit:4800,
  rollupOptions:{input:{main:'index.html',portable:'portable.html'},output:{manualChunks(id){if(id.includes('/node_modules/typescript/'))return 'parser';}}}
}});
