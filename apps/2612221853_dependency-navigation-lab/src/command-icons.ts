import {createElement,Move,RotateCw,Scale,Scan,Rotate3d,Box,CircleDot,Spline,Grid3x3,Layers,Camera,PanelTop,Table,Shapes,SlidersHorizontal,ArrowRight,Square} from 'lucide';
const icons={point:CircleDot,vector:ArrowRight,vectorLine:ArrowRight,line:ArrowRight,rail:Spline,plane:Square,planeFromPoints:Square,intersection:Shapes,loft:Layers,move:Move,rotate:RotateCw,scale:Scale,orient:Scan,transform:Rotate3d,grid:Grid3x3,subdivide:Grid3x3,guideGrid:Grid3x3,camera:Camera,view:Scan,page:PanelTop,viewPlacement:PanelTop,reviewPage:PanelTop,panelize:Box,assemble:Layers,gradientField:SlidersHorizontal,distanceField:SlidersHorizontal};
const categories={'Geometry':Shapes,'Collections':Grid3x3,'Project recipes':Box,'Data / Analysis':Table,'Transform':Move,'Views / Pages':PanelTop};
export function commandIcon(name:string,category:string){
 const node=icons[name as keyof typeof icons]??categories[category as keyof typeof categories]??Shapes;
 const svg=createElement(node,{width:15,height:15,'aria-hidden':'true',class:'command-icon','stroke-width':1.65});
 return svg;
}

