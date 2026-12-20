import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { join } from "node:path"
import { packageDirectory } from "../../../scripts/workspace-dependencies.mjs"
const items = ["button","badge","card","tabs","input","label","accordion","dialog","table","slider","checkbox","switch","chart","separator","avatar","progress","textarea","dropdown-menu","tooltip"]
items.push("sidebar", "resizable", "breadcrumb", "navigation-menu", "aspect-ratio")
const missing = items.filter(item => !existsSync("src/components/ui/" + item + ".tsx"))
if (!existsSync("src/app/dashboard/data.json") || !existsSync("src/components/app-sidebar.tsx")) missing.push("dashboard-01")
if (missing.length) {
  const directory = packageDirectory("shadcn", process.cwd())
  const { bin } = JSON.parse(readFileSync(join(directory, "package.json"), "utf8"))
  const cli = join(directory, typeof bin === "string" ? bin : bin.shadcn)
  const result = spawnSync(process.execPath, [cli, "add", ...missing, "--yes", "--overwrite"], {
    stdio: "inherit",
    env: { ...process.env, npm_config_save: "false" },
  })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
  if (items.some(item => !existsSync("src/components/ui/" + item + ".tsx"))) throw new Error("Official shadcn registry installation incomplete")
}

if (!existsSync("src/app/dashboard/data.json")) throw new Error("Official dashboard data missing")

/* The CLI already produces the official Nova utility classes. Keep the actual
 * registry source visible to Tailwind when the generated files are Git-ignored. */
function collect(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = dir + "/" + entry.name
    return entry.isDirectory() ? collect(path) :
      /\.[tj]sx?$/.test(entry.name) ? [readFileSync(path, "utf8")] : []
  })
}
writeFileSync("src/registry-scan.html", collect("src/components").join("\n"))
