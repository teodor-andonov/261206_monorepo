import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [{
    name: "penbook-offline-shell",
    apply: "build",
    generateBundle(_, bundle) {
      const demoDir = new URL("./public/demos/", import.meta.url);
      const demos = readdirSync(demoDir).filter(name => /\.(json|html)$/.test(name)).map(name => "demos/" + name);
      const appFiles = ["app.webmanifest", "icons/penbook-192.png", "icons/penbook-512.png", ...demos];
      const worker = readFileSync(new URL("./src/service-worker.js", import.meta.url), "utf8");
      const version = createHash("sha256").update(worker);
      for (const file of Object.values(bundle)) version.update(file.type === "chunk" ? file.code : file.source);
      for (const file of appFiles) version.update(readFileSync(new URL("./public/" + file, import.meta.url)));
      const paths = [...new Set(["./", "./index.html", ...Object.keys(bundle).map(name => "./" + name),
        ...appFiles.map(name => "./" + name)])];
      this.emitFile({
        type: "asset", fileName: "sw.js",
        source: "const version = " + JSON.stringify(version.digest("hex").slice(0, 16))
          + ";\nconst files = " + JSON.stringify(paths) + ";\n" + worker,
      });
    },
  }],
});
