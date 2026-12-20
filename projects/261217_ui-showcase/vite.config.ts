import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { fileURLToPath, URL } from "node:url"
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { outDir: "build", rollupOptions: { input: {
    comparison: fileURLToPath(new URL("./index.html", import.meta.url)),
    shadcn: fileURLToPath(new URL("./shadcn.html", import.meta.url)),
    typescript: fileURLToPath(new URL("./typescript.html", import.meta.url))
  } } }
})
