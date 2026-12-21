import {DEFAULT_VIEWS,link} from './model.js';
const row=(id,kind,title,properties={},notes='')=>({id,kind,title,properties,notes});
export const sample = () => ({version:1,title:'Sample backlog',views:structuredClone(DEFAULT_VIEWS),entries:[
  row('arch','project','Model Studio',{},'Main project in this fictional example.'),
  row('pen','project','Sketch Notebook'),
  row('lab','project','Playground'),
  row('release','stream','Release and CI',{project:link('arch')}),
  row('facade','stream','Façade assignments',{project:link('arch')}),
  row('canvas','stream','Canvas and viewer',{project:link('arch')}),
  row('pen-review','stream','Authoring review',{project:link('pen')}),
  row('fixture','task','Replace the missing test fixture',{status:'blocked',project:link('arch'),stream:link('release'),priority:1},'Create a tiny fictional scene as a regression fixture.'),
  row('compare','task','Compare saved views with the reference',{status:'ready',project:link('arch'),stream:link('facade'),priority:2},'Review the cell and edge views side by side, using the same camera.'),
  row('sheet','task','Sketch one canvas with one model view',{status:'next',project:link('arch'),stream:link('canvas'),priority:3}),
  row('question','question','Can one view appear on multiple canvases?',{status:'next',project:link('arch'),stream:link('canvas')}),
  row('decision','decision','Keep assignments editable on full builds',{status:'done',project:link('arch'),stream:link('facade')}),
  row('pen-try','task','Try the five-minute authoring flow',{status:'later',project:link('pen'),stream:link('pen-review')}),
  row('ribbon','idea','Compare irregular polygon cages',{status:'later',project:link('lab')})
]});
