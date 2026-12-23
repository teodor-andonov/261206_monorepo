import core from '../portable-project/core.ts?raw';
import commands from '../portable-project/commands.ts?raw';
import project from '../portable-project/project.ts?raw';
import run from '../portable-project/run.ts?raw';
import pkg from '../portable-project/package.json?raw';
import readme from '../portable-project/README.md?raw';
import type {Files} from './portable-eval.ts';
export const starterFiles:Files={'core.ts':core,'commands.ts':commands,'project.ts':project,'run.ts':run,'package.json':pkg,'README.md':readme};


export function newProjectFiles():Files{
 const imports=project.split('\n').filter(line=>line.startsWith('import ')).join('\n');
 const commandRegistry=project.split('\n').find(line=>line.startsWith('export const commands ='));
 if(!commandRegistry)throw Error('Missing default command catalogue');
 return {...starterFiles,'project.ts':imports+'\n\nexport const display:string[]=[];\nexport const groups:Record<string,string[]>={};\n'+commandRegistry+'\n'};
}


import stress from '../portable-project/stress.ts?raw';
export function stressProjectFiles():Files{return {...starterFiles,'project.ts':stress}}
