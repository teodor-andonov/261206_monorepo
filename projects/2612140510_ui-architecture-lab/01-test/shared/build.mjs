import { packageDirectory } from "../../../scripts/workspace-dependencies.mjs";
import {cp,mkdir,rm,mkdtemp,readFile,writeFile,stat,readdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative,resolve} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {build as bundle} from "esbuild";
import {writeMetrics} from "./metrics.mjs";
const packages=[
 {name:"@ui-sdk/web",version:"0.1.0-beta.25",folder:"ui-sdk",license:"Apache-2.0",directory:"browser"},
 {name:"basecoat-css",version:"1.4.5",folder:"basecoat",files:["dist/basecoat.cdn.min.css","dist/js/all.min.js"]},
 {name:"franken-ui",version:"2.1.0",folder:"franken-ui",files:["dist/css/core.min.css","dist/js/core.iife.js"]}
];
await rm("build",{recursive:true,force:true});await mkdir("build");
for(const path of ["index.html","lab.mjs","lab.css","learning.mjs","catalog.mjs","model.mjs","testlab-theme.css","assets","vendor","docs","README.md","REFERENCE.md","WEB_COMPONENTS.md"]){await cp(path,join("build",path),{recursive:true});}
const scratch=await mkdtemp(join(tmpdir(),"ui-lab-pack-")),manifest=[];
try{
 for(const item of packages){
   const packageDir=join(scratch,item.folder);await mkdir(packageDir);
   // Download the exact immutable npm version at build time. npm verifies tarball integrity.
   const packed=JSON.parse(execFileSync(process.execPath,[process.env.npm_execpath,"pack",item.name+"@"+item.version,"--json","--ignore-scripts","--pack-destination",packageDir],{encoding:"utf8",timeout:120000}));
   const pack=Array.isArray(packed)?packed[0]:packed[item.name];
   if(!pack||typeof pack.filename!=="string")throw Error("Missing npm pack artifact: "+item.name);
   execFileSync("tar",["-xzf",join(packageDir,pack.filename),"-C",packageDir]);
   const source=join(packageDir,"package"),destination=join("build","vendor",item.folder),meta=JSON.parse(await readFile(join(source,"package.json"),"utf8"));
   if(meta.name!==item.name||meta.version!==item.version||meta.license!==(item.license??"MIT"))throw Error("Unexpected package identity or licence: "+item.name);
   await mkdir(destination,{recursive:true});await cp(join(source,"package.json"),join(destination,"package.json"));
   let licence=false;
   for(const name of ["LICENSE","LICENSE.md","LICENSE.txt","license","license.md"]){try{await cp(join(source,name),join(destination,"LICENSE"));licence=true;break;}catch(e){if(e.code!=="ENOENT")throw e;}}
   if(!licence)throw Error("Missing licence for "+item.name);
   const assets=[];
   if(item.directory){await cp(join(source,item.directory),destination,{recursive:true});async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const path=join(dir,entry.name);if(entry.isDirectory())await walk(path);else if(entry.isFile()){const data=await readFile(path);assets.push({file:relative(destination,path),bytes:data.length,sha256:createHash("sha256").update(data).digest("hex")});}}}await walk(destination);}
   for(const path of item.files??[]){const filename=path.split("/").pop(),data=await readFile(join(source,path));await writeFile(join(destination,filename),data);assets.push({file:filename,bytes:data.length,sha256:createHash("sha256").update(data).digest("hex")});}
   manifest.push({name:item.name,version:item.version,license:meta.license,integrity:pack.integrity,assets});
 }
 await writeFile("build/vendor/package-assets.json",JSON.stringify(manifest,null,2)+"\n");
 console.log(JSON.stringify(manifest,null,2));
 const registryAliases={name:"shadcn-registry-aliases",setup(api){api.onResolve({filter:/^cn$/},()=>({path:resolve("vendor/shadcn/registry-helpers.jsx")}));api.onResolve({filter:/^@\/app\/.*icon-placeholder$/},()=>({path:resolve("vendor/shadcn/registry-helpers.jsx")}));api.onResolve({filter:/^@\/registry\/bases\//},({path})=>({path:resolve("vendor/shadcn",path.replace("@/registry/bases/","").replace("/ui/","/")+".tsx")}));}};
 for(const entry of ["react","react-base","react-sdk"]){
   const result=await bundle({entryPoints:["assets/"+entry+".jsx"],outfile:"build/assets/"+entry+".bundle.mjs",bundle:true,format:"esm",jsx:"automatic",minify:true,define:{"process.env.NODE_ENV":JSON.stringify("production")},legalComments:"linked",metafile:true,plugins:[registryAliases]});
   await writeFile("build/vendor/"+entry+"-build.json",JSON.stringify(result.metafile,null,2));
 }
 await mkdir("build/vendor/react",{recursive:true});for(const name of ["react","react-dom","scheduler","@base-ui/react","@ui-sdk/react","@ui-sdk/core","class-variance-authority","clsx","tailwind-merge","cmdk","lucide-react","react-resizable-panels"]){const dir=packageDirectory(name, process.cwd()),filename=name.replaceAll("/","-").replace("@","");const meta=JSON.parse(await readFile(join(dir,"package.json"),"utf8"));await cp(join(dir,"package.json"),join("build/vendor/react",filename+"-package.json"));let found=false;for(const n of ["LICENSE","LICENSE.md","LICENSE.txt","license"]){try{await cp(join(dir,n),join("build/vendor/react",filename+"-LICENSE"));found=true;break;}catch(e){if(e.code!=="ENOENT")throw e;}}if(!found)throw Error("Missing license file for "+name+" ("+meta.license+")");}
 await cp("package.json","build/vendor/react/package.json");

 await writeMetrics();
}finally{await rm(scratch,{recursive:true,force:true});}
