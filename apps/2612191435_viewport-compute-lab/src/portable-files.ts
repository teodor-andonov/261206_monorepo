import nativeGeometry from '../portable-project/native-geometry.ts?raw';
import nativeSource from '../portable-project/native.ts?raw';
import boundaryDemo from '../portable-project/boundary-demo.ts?raw';
import smlibDemo from '../portable-project/smlib-demo.ts?raw';
import smlibQualification from '../portable-project/smlib-qualification.ts?raw';
import qualificationCanopy from '../portable-project/qualification-canopy.ts?raw';
import {SMLIB_PACKAGE,SMLIB_VERSION} from './smlib-host.ts';
import publish_pdf from '../portable-project/publish-pdf.ts?raw';
import publish_set from '../portable-project/publish-set.ts?raw';
import publish_drawings from '../portable-project/publish-drawings.ts?raw';
import drawing from '../portable-project/drawing.ts?raw';
import portable_page from '../portable-project/portable-page.ts?raw';
import fontURL from '../portable-project/assets/NotoSans-Regular.ttf?url';
import fontLicense from '../portable-project/assets/NotoSans-LICENSE.md?raw';
import publish from '../portable-project/publish.ts?raw';
import publish_data from '../portable-project/publish-data.ts?raw';
import publication_model from '../portable-project/publication-model.ts?raw';
import occurrence from '../portable-project/occurrence.ts?raw';
import visibility from '../portable-project/visibility.ts?raw';
import compute_graph from '../portable-project/compute-graph.ts?raw';
import data_references from '../portable-project/data-references.ts?raw';
import portable_source from '../portable-project/portable-source.ts?raw';
import loadProject from '../portable-project/load-project.ts?raw';
import rhinoExport from '../portable-project/rhino-export.ts?raw';
import export3dm from '../portable-project/export-3dm.ts?raw';
import rhinoReference from '../portable-project/rhino-reference.ts?raw';
import rhinoCodec from '../portable-project/rhino-codec.ts?raw';
import nativeStudy from '../portable-project/native-study.ts?raw';
import core from '../portable-project/core.ts?raw';
import commands from '../portable-project/commands.ts?raw';
import project from '../portable-project/project.ts?raw';
import run from '../portable-project/run.ts?raw';
import pkg from '../portable-project/package.json?raw';
import readme from '../portable-project/README.md?raw';
import type {Files,ProjectFiles} from './portable-eval.ts';
export const starterFiles:Files=Object.fromEntries(Object.entries({'core.ts':core,'commands.ts':commands,'project.ts':project,'run.ts':run,'package.json':pkg,'README.md':readme,'rhino-reference.ts':rhinoReference,'rhino-codec.ts':rhinoCodec,'native-study.ts':nativeStudy,'load-project.ts':loadProject,'rhino-export.ts':rhinoExport,'portable-source.ts':portable_source,'data-references.ts':data_references,'compute-graph.ts':compute_graph,'visibility.ts':visibility,'occurrence.ts':occurrence,'publication-model.ts':publication_model,'publish-data.ts':publish_data,'publish.ts':publish,'assets/NotoSans-LICENSE.md':fontLicense,'portable-page.ts':portable_page,'drawing.ts':drawing,'publish-drawings.ts':publish_drawings,'publish-set.ts':publish_set,'publish-pdf.ts':publish_pdf,'export-3dm.ts':export3dm}).map(([n,v])=>[n,v.replace(/\r\n/g,'\n')])) as Files;


export const starterProjectFiles:ProjectFiles={...starterFiles,'assets/NotoSans-Regular.ttf':new Uint8Array(await (await fetch(fontURL)).arrayBuffer())};
export function newProjectFiles():ProjectFiles{
 const imports=starterFiles['project.ts'].split('\n').filter(line=>line.startsWith('import ')).join('\n');
 const commandRegistry=starterFiles['project.ts'].split('\n').find(line=>line.startsWith('export const commands ='));
 if(!commandRegistry)throw Error('Missing default command catalogue');
 return {...starterProjectFiles,'native-geometry.ts':nativeGeometry,'native.ts':nativeSource,'qualification-canopy.ts':qualificationCanopy,'project.ts':"import {nativeCommands} from './commands.ts';\n"+imports+'\n\nexport const display:string[]=[];\nexport const groups:Record<string,string[]>={};\n'+commandRegistry.replace('...geometryCommands','...geometryCommands,...boundaryCommands,...nativeCommands')+'\n'};
}

export function boundaryProjectFiles():ProjectFiles{
 return {...newProjectFiles(),'project.ts':boundaryDemo.replace(/\r\n/g,'\n')};
}

export function smlibProjectFiles():ProjectFiles{
 const manifest=JSON.parse(pkg);
 manifest.dependencies[SMLIB_PACKAGE]=SMLIB_VERSION;
 manifest.dependencies.rhino3dm='8.35.0';
 return {...starterProjectFiles,'native-geometry.ts':nativeGeometry,'project.ts':smlibDemo,'smlib-qualification.ts':smlibQualification,'qualification-canopy.ts':qualificationCanopy,'package.json':JSON.stringify(manifest,null,2)};
}
