import {ops,parse,type Model} from './model.ts';
import {lineSource,facadeSource} from './seeds.ts';
import {studySeed} from './study-seed.ts';

// The example catalogue is separate from the command registry. Each lesson is
// a real editable program with prerequisites, not a rendered screenshot.
export const exampleOrder = [
  'point','vector','line','vectorLine','plane','intersection',
  'rail','loft','bayGuide','divisionGuide','bayGuides','divisionGuides',
  'facade','subdivide','distanceField','gradientField','panelize','guideGrid',
  'opaqueFaces','pickEdges','edgeRule','glazing','framing','fins','capping',
  'assemble','measureFlatness','assessFlatness','studyView','viewPlacement','reviewPage'
] as const;
const simple=()=>parse(lineSource);
const fields=()=>parse(facadeSource+
  'const distance = distanceField(attractorA, 5, .08, .55);\n'+
  'const gradient = gradientField(.08, .55);\n'+
  'const distancePanels = panelize(cells, distance);\n'+
  'const gradientPanels = panelize(cells, gradient);\n');
const guided=()=>parse(studySeed);
let library:Model[]|undefined;
// A single model. Coordinates are authored in ordinary source, not a display-only translation.
function shiftPoints(source:string,dx:number,dz=0){
  return source.replace(/point\(\s*(-?[\d.]+),\s*(-?[\d.]+),\s*(-?[\d.]+)\s*\)/g,
    (_,x,y,z)=>'point('+String(Number(x)+dx)+', '+y+', '+String(Number(z)+dz)+')');
}
export const gallerySource = [
  '// Command examples - one editable model. Units: metres.',
  '// 01 - Points, vectors, lines and finite-plane intersections (left).',
  shiftPoints(lineSource,-12),
  '// 02 - Quadratic rails and a loft (behind the centre).',
  'const curveA = point(-8, 0, -5);',
  'const curveB = point(-5, 0, -7);',
  'const curveC = point(-2, 0, -5);',
  'const curveD = point(-8, 2.5, -5);',
  'const curveE = point(-5, 3.5, -6);',
  'const curveF = point(-2, 2.5, -5);',
  'const demoRail = rail(curveA, curveB, curveC);',
  'const demoUpper = rail(curveD, curveE, curveF);',
  'const demoLoft = loft(demoRail, demoUpper);',
  '// 03 - Subdivision, fields and panel arrays (centre).',
  facadeSource.replace(/\bskin\b/g,'fieldSkin').replace('/* shared depth */ 0.12','gradient'),
  'const distance = distanceField(attractorA, 5, .08, .55);',
  'const gradient = gradientField(.08, .55);',
  '// 04 - Guide driven assembly, analysis and review sheet (right).',
  shiftPoints(studySeed,12)
].join('\n')+'\n';
export function exampleFor(op:string){
  library??=[simple(),fields(),guided()];
  const m=library.find(m=>[...m.entries.values()].some(e=>e.op===op));
  if(!m)return;
  const targetPreference:Record<string,string>={point:'A',fins:'ruleFins'};
  const e=m.entries.get(targetPreference[op]??'')??[...m.entries.values()].find(e=>e.op===op)!;
  // Add only the context that makes an otherwise non-spatial value visible.
  const context:Record<string,string[]>={bayGuide:['skin'],divisionGuide:['skin'],bayGuides:['skin'],divisionGuides:['skin'],
    distanceField:['distancePanels'],gradientField:['gradientPanels'],studyView:['sheet'],viewPlacement:['sheet']};
  const names=new Set<string>();
  function visit(name:string){if(names.has(name))return;const entry=m!.entries.get(name);if(!entry)return;names.add(name);
    for(const a of entry.args)if(a.target)visit(a.target);}
  visit(e.name);for(const name of context[op]??[])visit(name);
  let source='// Command example: '+ops[op].label+'\n';
  for(const entry of m.entries.values())if(names.has(entry.name))source+=m.source.slice(entry.from,entry.to)+'\n';
  return {op,target:e.name,source};
}
