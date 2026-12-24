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
import type {Files} from './portable-eval.ts';
export const starterFiles:Files=Object.fromEntries(Object.entries({'core.ts':core,'commands.ts':commands,'project.ts':project,'run.ts':run,'package.json':pkg,'README.md':readme,'rhino-reference.ts':rhinoReference,'rhino-codec.ts':rhinoCodec,'load-project.ts':loadProject,'rhino-export.ts':rhinoExport,'export-3dm.ts':export3dm}).map(([n,v])=>[n,v.replace(/\r\n/g,'\n')])) as Files;


export function newProjectFiles():Files{
 const imports=starterFiles['project.ts'].split('\n').filter(line=>line.startsWith('import ')).join('\n');
 const commandRegistry=starterFiles['project.ts'].split('\n').find(line=>line.startsWith('export const commands ='));
 if(!commandRegistry)throw Error('Missing default command catalogue');
 return {...starterFiles,'project.ts':imports+'\n\nexport const display:string[]=[];\nexport const groups:Record<string,string[]>={};\n'+commandRegistry+'\n'};
}
