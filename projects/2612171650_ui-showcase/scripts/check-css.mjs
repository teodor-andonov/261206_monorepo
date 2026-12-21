import { readdirSync, readFileSync, existsSync } from "node:fs"
const css = readdirSync("build/assets").filter(p=>p.endsWith(".css")).map(p=>readFileSync("build/assets/"+p,"utf8")).join("\n")
for (const token of [".bg-primary", ".rounded-lg", ".bg-clip-padding", ".h-8", ".select-none", "card-spacing", "data-horizontal\\:flex-col"]) {
  if (!css.includes(token)) throw new Error("Missing compiled shadcn utility: "+token)
}
for (const f of ["index.html","shadcn.html","vanilla.html","typescript.html"]) if (!existsSync("build/"+f)) throw new Error("Missing comparison entry: "+f)
console.log("Official component CSS and all four entries present")
