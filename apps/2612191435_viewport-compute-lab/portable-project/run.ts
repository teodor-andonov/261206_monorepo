import * as project from './project.ts';
import {collectValues} from './runtime.ts';
const results=collectValues(project);
console.log(JSON.stringify(results,null,2));

