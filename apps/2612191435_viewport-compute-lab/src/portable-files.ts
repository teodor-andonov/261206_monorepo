import runtime from '../portable-project/runtime.ts?raw';
import commands from '../portable-project/commands.ts?raw';
import recipes from '../portable-project/recipes.ts?raw';
import project from '../portable-project/project.ts?raw';
import run from '../portable-project/run.ts?raw';
import pkg from '../portable-project/package.json?raw';
import readme from '../portable-project/README.md?raw';
import type {Files} from './portable-eval.ts';
export const starterFiles:Files={'runtime.ts':runtime,'recipes.ts':recipes,'commands.ts':commands,'project.ts':project,'run.ts':run,'package.json':pkg,'README.md':readme};

