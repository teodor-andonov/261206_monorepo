import {point,line,plane,intersection,rail,loft,grid,geometryCommands} from './runtime.ts';
import {makePanels,summarizePanels,panelCommands} from './recipes.ts';
// Named exports are inspectable. Locals and arbitrary functions can be used as needed.
export const A = point(-2,0,0);
export const B = point(0,0,0.7);
export const C = point(2,0,0);
export const topOrigin = point(0,2,0);
export const upperPlane = plane(topOrigin,"XZ",4,4);
export const frontPlane = plane(topOrigin,"XY",4,4);
export const upper = intersection(upperPlane,frontPlane);
export const lower = rail(A,B,C);
export const span = line(A,C);
export const skin = loft(lower,upper);
export const cells = grid(skin,[{"id":"left","at":0},{"id":"middle","at":0.5},{"id":"right","at":1}]);
export const panels = makePanels(cells,200,{});
export const analysis = summarizePanels(panels);
// Display choices and editor commands are authored in the project.
export const display = ["lower","upper","panels"];
export const groups = {Construction:["A","B","C","topOrigin","upperPlane","frontPlane","upper","lower","span","skin","cells"],Results:["panels","analysis"]};
export const commands = [...geometryCommands,...panelCommands];

