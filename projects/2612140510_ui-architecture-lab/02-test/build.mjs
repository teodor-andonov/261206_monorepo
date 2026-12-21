import { packageDirectory } from "../../../scripts/workspace-dependencies.mjs";
import {cp,mkdir,writeFile,readFile,readdir} from "node:fs/promises";
import {resolve,join} from "node:path";
import {execFileSync} from "node:child_process";
import {build as bundle} from "esbuild";
export async function buildTest02(){
 const out="build/02-test";
 await cp("02-test",out,{recursive:true});
 const sdk=out+"/03-ui-sdk/vendor/ui-sdk";await mkdir(sdk,{recursive:true});await cp("build/01-test/vendor/ui-sdk",sdk,{recursive:true});
 const sdkHtml=out+"/03-ui-sdk/index.html";await writeFile(sdkHtml,(await readFile(sdkHtml,"utf8")).replace("../../01-test/vendor/ui-sdk/web.js","vendor/ui-sdk/web.js"));
 const result=await bundle({entryPoints:["02-test/shared/viewer.mjs"],outfile:out+"/shared/viewer.bundle.mjs",bundle:true,format:"esm",minify:true,legalComments:"linked",metafile:true});await writeFile(out+"/shared/viewer-build.json",JSON.stringify(result.metafile,null,2));
 const aliases={name:"shadcn-registry",setup(api){api.onResolve({filter:/^cn$/},()=>({path:resolve("02-test/05-shadcn/vendor/helpers.jsx")}));api.onResolve({filter:/^@\/app\/.*icon-placeholder$/},()=>({path:resolve("02-test/05-shadcn/vendor/helpers.jsx")}));api.onResolve({filter:/^@\/registry\/bases\/radix\/ui\//},({path})=>({path:resolve("02-test/05-shadcn/vendor/radix",path.split("/").at(-1)+".tsx")}));}};
 const shadcn=await bundle({entryPoints:["02-test/05-shadcn/app.jsx"],outfile:out+"/05-shadcn/app.bundle.mjs",bundle:true,format:"esm",jsx:"automatic",minify:true,external:["../shared/viewer.bundle.mjs"],define:{"process.env.NODE_ENV":JSON.stringify("production")},legalComments:"linked",plugins:[aliases],metafile:true});
 await writeFile(out+"/05-shadcn/build-metadata.json",JSON.stringify(shadcn.metafile,null,2));
 execFileSync(process.execPath,[process.env.npm_execpath,"exec","--offline","--","tailwindcss","-i","02-test/05-shadcn/style.input.css","-o",out+"/05-shadcn/style.css","--minify"],{stdio:"inherit"});
 for(const name of ["three","radix-ui","react","react-dom","cmdk","react-resizable-panels","lucide-react","tailwindcss","tw-animate-css"]){const dst=out+"/shared/licenses/"+name;await mkdir(dst,{recursive:true});await cp(join(packageDirectory(name, process.cwd()),"package.json"),dst+"/package.json");for(const filename of ["LICENSE","LICENSE.md","LICENSE.txt","license"]){try{await cp(join(packageDirectory(name, process.cwd()),filename),dst+"/LICENSE");break}catch(e){if(e.code!=="ENOENT")throw e}}}
 const metrics={method:"UTF-8 bytes and nonblank physical lines of each stack's authored source; copied vendor code is measured separately, shared model/renderer not attributed to any stack. Physical lines depend on formatting, not effort.",stacks:{}};
 async function sourceCounts(dir,excludeVendor=false){const totals={files:0,bytes:0,lines:0};async function walk(path){for(const item of await readdir(path,{withFileTypes:true})){if(item.isDirectory()){if(excludeVendor&&item.name==="vendor")continue;await walk(join(path,item.name));}else if(/\.(html|css|js|mjs|jsx|tsx)$/.test(item.name)){const data=await readFile(join(path,item.name));totals.files++;totals.bytes+=data.length;totals.lines+=data.toString("utf8").split(/\r?\n/).filter(x=>x.trim()).length;}}}await walk(dir);return totals;}
 for(const id of ["01-vanillajs","02-web-components","03-ui-sdk","04-shadcn-html","05-shadcn"]){const dir="02-test/"+id,authored=await sourceCounts(dir,true);let copied={files:0,bytes:0,lines:0};try{copied=await sourceCounts(dir+"/vendor")}catch(e){if(e.code!=="ENOENT")throw e}metrics.stacks[id]={authored,copied};}
 metrics.shared=await sourceCounts("02-test/shared");await writeFile(out+"/metrics.json",JSON.stringify(metrics,null,2));
 console.log("Test 02: five independently rendered workspaces built.");
}
