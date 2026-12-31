import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({plugins:[react(),tailwindcss()],resolve:{alias:{'@':fileURLToPath(new URL('./src',import.meta.url))}},base:'./',worker:{format:'es'},optimizeDeps:{exclude:['@classcad/smlibwasm']},build:{target:'esnext',outDir:'build',chunkSizeWarningLimit:4800,
  rollupOptions:{input:{main:'index.html',portable:'portable.html'},output:{manualChunks(id){if(id.includes('/node_modules/typescript/'))return 'parser';}}}
}});
