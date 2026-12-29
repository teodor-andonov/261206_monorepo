import type {Mark} from '../portable-project/portable-page.ts';
import {projectDrawing,drawElementAttributes,type DrawMark} from '../portable-project/drawing.ts';
import type {Pick} from '../portable-project/occurrence.ts';
export * from '../portable-project/portable-page.ts';
const svgEl=(tag:string,attrs:Record<string,string|number>={})=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));return e};
export function drawViewSvg(marks:Mark[],camera:string,onPick?:(p:Pick,occurrences?:Pick[])=>void,widthMm=160,heightMm=100):SVGElement{
 return drawMarksSvg(projectDrawing(marks,camera,{x:0,y:0,w:widthMm,h:heightMm}),onPick,widthMm,heightMm);
}
export function drawMarksSvg(marks:DrawMark[],onPick:((p:Pick,occurrences?:Pick[])=>void)|undefined,widthMm:number,heightMm:number):SVGElement{
 const svg=svgEl('svg',{viewBox:'0 0 '+widthMm+' '+heightMm,role:'img','aria-label':'Projected model view'});
 for(const mark of marks){
  const shape=svgEl(mark.type,drawElementAttributes(mark));if(mark.type==='text')shape.textContent=mark.text;
  if(onPick&&mark.pick){shape.style.cursor='pointer';shape.addEventListener('click',()=>onPick(mark.pick!,mark.occurrences))}svg.append(shape);
 }return svg;
}
