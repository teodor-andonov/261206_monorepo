import {collectValues} from './core.ts';
import {loadProject} from './load-project.ts';
console.log(JSON.stringify(collectValues(await loadProject())));
