import {defineConfig} from "vite";
export default defineConfig({base:"./",optimizeDeps:{exclude:["@classcad/smlibwasm","rhino3dm","rhino3dm-beta","web-ifc"]},build:{outDir:"build",target:"esnext"},worker:{format:"es"}});
