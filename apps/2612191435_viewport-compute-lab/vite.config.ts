import {defineConfig,type Plugin} from 'vite';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
function smlibNotices():Plugin{const root=dirname(createRequire(import.meta.url).resolve('@classcad/smlibwasm/package.json'));return {name:'smlib-notices',generateBundle(){for(const file of ['LICENSE','LICENSE.usd-brep','NOTICE','fonts/OFL.txt'])this.emitFile({type:'asset',fileName:'notices/smlibwasm/'+file,source:readFileSync(join(root,file))})}}}
export default defineConfig({plugins:[react(),tailwindcss(),smlibNotices()],resolve:{alias:{'@':fileURLToPath(new URL('./src',import.meta.url))}},base:'./',worker:{format:'es'},optimizeDeps:{exclude:['@classcad/smlibwasm']},build:{target:'esnext',outDir:'build',chunkSizeWarningLimit:4800,
  rollupOptions:{input:{main:'index.html',portable:'portable.html'},output:{manualChunks(id){if(id.includes('/node_modules/typescript/'))return 'parser';}}}
}});
