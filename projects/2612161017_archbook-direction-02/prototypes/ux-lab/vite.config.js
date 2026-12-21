import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const path = relative => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  root: path("."),
  server: {
    host: "127.0.0.1", port: 4381, strictPort: true,
    fs: { allow: [path("."), path("../../node_modules"), path("../../src/app/theme.css"),
      path("../../src/app/dom.js"), path("../../src/app/docking")] },
  },
});
