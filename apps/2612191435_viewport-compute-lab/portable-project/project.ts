import {point,line,plane,intersection,rail,loft,grid,geometryCommands,view,page,representationCommands} from './runtime.ts';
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
export const analysis = summarizePanels(panels,250);
// Display choices and editor commands are authored in the project.
export const display = ["lower","upper","panels"];
export const groups = {Construction:["A","B","C","topOrigin","upperPlane","frontPlane","upper","lower","span","skin","cells"],Results:["panels","analysis"]};
export const commands = [...geometryCommands,...panelCommands,...representationCommands];


// Views and Pages are independently reusable named definitions.
export const assemblyView = view(["lower","upper","panels"],"axon",{});
export const depthView = view(["panels"],"front",Object.fromEntries((analysis.properties?.rows as {id:string;aboveThreshold:boolean}[]).map(row=>["panels/"+row.id,row.aboveThreshold?0xe47745:0x4e9e95])));
export const sheet = page("Panel study",[
 {"type":"view","ref":"assemblyView","x":0.04,"y":0.06,"w":0.43,"h":0.48},
 {"type":"view","ref":"depthView","x":0.53,"y":0.06,"w":0.43,"h":0.48},
 {"type":"table","ref":"analysis","x":0.04,"y":0.61,"w":0.92,"h":0.34}
]);
