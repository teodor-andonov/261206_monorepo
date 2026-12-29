import {AlignHorizontalSpaceAround,DoorOpen,Download,EyeOff,FilePlus,FolderOpen,Keyboard,PanelLeft,PanelRight,PanelBottom,Play,Redo2,Save,Search,Undo2,Upload,Trash2,X,ZoomIn,ZoomOut,Repeat2,ArrowRight,ArrowUpRight,Blocks,Box,Camera,ChartNoAxesColumnIncreasing,CheckSquare,CircleDot,Code2,Combine,Compass,Database,FileText,Filter,Frame,Grid2X2,Grid3X3,Layers,LayoutGrid,LayoutPanelTop,ListChecks,LocateFixed,Minus,MousePointer2,Move,PanelTop,PanelsTopLeft,RotateCw,Ruler,Scaling,Scan,ScanLine,Shapes,SlidersHorizontal,Spline,Square,SquareDashedMousePointer,Table,type LucideIcon} from 'lucide-react';
import type {CommandIdentity} from '../command-catalogue';

// Small tree-shakeable registry of portable icon keys. Function identity remains the project descriptor.
const registry={AlignHorizontalSpaceAround,DoorOpen,Download,EyeOff,FilePlus,FolderOpen,Keyboard,PanelLeft,PanelRight,PanelBottom,Play,Redo2,Save,Search,Undo2,Upload,Trash2,X,ZoomIn,ZoomOut,Repeat2,ArrowRight,ArrowUpRight,Blocks,Box,Camera,ChartNoAxesColumnIncreasing,CheckSquare,CircleDot,Code2,Combine,Compass,Database,FileText,Filter,Frame,Grid2X2,Grid3X3,Layers,LayoutGrid,LayoutPanelTop,ListChecks,LocateFixed,Minus,MousePointer2,Move,PanelTop,PanelsTopLeft,RotateCw,Ruler,Scaling,Scan,ScanLine,Shapes,SlidersHorizontal,Spline,Square,SquareDashedMousePointer,Table} satisfies Record<string,LucideIcon>;
const categoryFallback:Record<string,keyof typeof registry>={'Geometry':'Shapes','Collections':'Layers','Project recipes':'Box','Data / Analysis':'Table','Transform':'Move','Views / Pages':'Scan'};
export function commandIconKey(command?:CommandIdentity,callee?:string):string {
 const key=command?.icon;
 if(typeof key==='string'&&Object.hasOwn(registry,key))return key;
 return command?(Object.hasOwn(categoryFallback,command.category)?categoryFallback[command.category]:'Code2'):callee?'Code2':'Database';
}
export function CommandIcon({command,callee}:{command?:CommandIdentity;callee?:string}){
 const key=commandIconKey(command,callee),Icon=registry[key as keyof typeof registry];
 return <Icon data-command-icon={key} size={15} strokeWidth={1.7} className="shrink-0" aria-hidden="true"/>;
}
