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
import core from '../portable-project/core.ts?raw';
import commands from '../portable-project/commands.ts?raw';
import project from '../portable-project/project.ts?raw';
import run from '../portable-project/run.ts?raw';
import pkg from '../portable-project/package.json?raw';
import readme from '../portable-project/README.md?raw';
import type {Files,ProjectFiles} from './portable-eval.ts';
export const starterFiles:Files=Object.fromEntries(Object.entries({'core.ts':core,'commands.ts':commands,'project.ts':project,'run.ts':run,'package.json':pkg,'README.md':readme,'rhino-reference.ts':rhinoReference,'rhino-codec.ts':rhinoCodec,'load-project.ts':loadProject,'rhino-export.ts':rhinoExport,'portable-source.ts':portable_source,'data-references.ts':data_references,'compute-graph.ts':compute_graph,'visibility.ts':visibility,'occurrence.ts':occurrence,'publication-model.ts':publication_model,'publish-data.ts':publish_data,'publish.ts':publish,'assets/NotoSans-LICENSE.md':fontLicense,'portable-page.ts':portable_page,'drawing.ts':drawing,'publish-drawings.ts':publish_drawings,'publish-set.ts':publish_set,'publish-pdf.ts':publish_pdf,'export-3dm.ts':export3dm}).map(([n,v])=>[n,v.replace(/\r\n/g,'\n')])) as Files;


export const starterProjectFiles:ProjectFiles={...starterFiles,'assets/NotoSans-Regular.ttf':new Uint8Array(await (await fetch(fontURL)).arrayBuffer())};
export function newProjectFiles():ProjectFiles{
 const imports=starterFiles['project.ts'].split('\n').filter(line=>line.startsWith('import ')).join('\n');
 const commandRegistry=starterFiles['project.ts'].split('\n').find(line=>line.startsWith('export const commands ='));
 if(!commandRegistry)throw Error('Missing default command catalogue');
 return {...starterProjectFiles,'project.ts':imports+'\n\nexport const display:string[]=[];\nexport const groups:Record<string,string[]>={};\n'+commandRegistry.replace('...geometryCommands','...geometryCommands,...boundaryCommands')+'\n'};
}

export function boundaryProjectFiles():ProjectFiles{
 const base=newProjectFiles();
 const imports=starterFiles['project.ts'].split('\n').filter(line=>line.startsWith('import ')).join('\n');
 const script=imports+`

export const A=point(0,0,0);
export const B=point(2,0,0);
export const C=point(2,2,0);
export const D=point(0,2,0);
export const profile=mixedCurve([A,B,C,D],"closed",[0.3,"smooth",0,0.15]);
export const shared=mixedCurve([A,B,C],"open",[0,"smooth",0]);
export const AB=line(A,B);
export const BC=line(B,C);
export const CD=line(C,D);
export const DA=line(D,A);
export const basePatch=boundaryPatch([AB,BC,CD,DA],[{},{mode:"smooth"},{},{}],0.000001);
export const E=point(3,0,1.2);
export const F=point(3,2,1.4);
export const BE=line(B,E);
export const EF=line(E,F);
export const FC=line(F,C);
export const sidePatch=boundaryPatch([BE,EF,FC,BC],[{},{},{},{mode:"smooth"}],0.000001);
export const joined=patchNetwork([basePatch,sidePatch]);
export const display=["A","B","C","D","profile","shared","AB","BC","CD","DA","E","F","BE","EF","FC","joined"];
export const groups={"Boundary geometry":["A","B","C","D","profile","shared","AB","BC","CD","DA","basePatch","E","F","BE","EF","FC","sidePatch","joined"]};
export const commands = [...geometryCommands,...boundaryCommands,...extraGeometryCommands,...representationCommands,...transformCommands];
`;
 return {...base,'project.ts':script};
}
