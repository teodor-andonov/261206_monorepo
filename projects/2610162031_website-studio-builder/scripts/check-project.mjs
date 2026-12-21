import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {inspectProject} from '../src/diagnostics.mjs';
const root=process.env.TA_DATA_ROOT||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
let report;
try{report=inspectProject(JSON.parse(await readFile(path.join(root,'content/site.json'),'utf8')))}
catch(error){report={version:1,valid:false,diagnostics:[{severity:'error',code:'read-project',scope:'project',path:'content/site.json',message:error.message}],routes:[],usages:[]}}
if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2));
else{
 console.log(`${report.valid?'Valid':'Invalid'} project · ${report.routes.length} public routes`);
 for(const d of report.diagnostics)console.log(`${d.severity.toUpperCase()} ${d.code} · ${d.scope} · ${d.path}: ${d.message}`);
}
process.exitCode=report.valid?0:1;
