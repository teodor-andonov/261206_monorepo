import * as project from './project.ts';
import {isValue} from './runtime.ts';
const results=Object.fromEntries(Object.entries(project).filter(([,v])=>isValue(v)));
console.log(JSON.stringify(results,null,2));

