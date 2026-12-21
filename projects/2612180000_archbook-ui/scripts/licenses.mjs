import { runtimePackages } from "../../../scripts/workspace-dependencies.mjs";
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
const manifest=JSON.parse(readFileSync("package.json","utf8"));
const allowed=/^(MIT|ISC|BSD-2-Clause|BSD-3-Clause|Apache-2\.0|0BSD|CC0-1\.0|Unlicense|\(MIT OR Apache-2\.0\))$/;
const direct=Object.keys(manifest.dependencies);
const packages=[];
for(const [path,meta] of runtimePackages(process.cwd())){
  const license=typeof meta.license==="string"?meta.license:"unknown";
  if(direct.includes(meta.name)&&!allowed.test(license))throw new Error("Unreviewed direct runtime licence: "+meta.name+" "+license);
  const notices=readdirSync(path).filter(n=>/^(license|licence|copying|notice)(\.|$)/i.test(n)).map(n=>{try{return n+"\n"+readFileSync(join(path,n),"utf8")}catch{return ""}}).filter(Boolean);
  packages.push({name:meta.name,version:meta.version,license,notices});
}
const lines=packages.map(p=>p.name+"@"+p.version+" — "+p.license+(p.notices.length?"\n"+p.notices.join("\n\n"):"\nNo packaged notice file; see package metadata."));
mkdirSync("build/licenses",{recursive:true});
writeFileSync("build/licenses/THIRD-PARTY.txt","Vendored shadcn/ui registry source\n"+readFileSync("licenses/shadcn-ui.txt","utf8")+"\n\n"+lines.join("\n\n"+"=".repeat(72)+"\n\n")+"\n");
console.log("ARCHBOOK_LICENCES "+JSON.stringify(packages.map(({name,version,license})=>({name,version,license}))));
