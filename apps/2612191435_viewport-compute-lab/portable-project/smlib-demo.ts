import {nativeLine,nativeFace,weightedCurve,weightedSurface,nativeLoftStudy,nativeSplitStudy} from './smlib-qualification.ts';
export const rail=nativeLine(6);
export const sheet=nativeFace(6,4);
export const rationalCurve=weightedCurve();
export const rationalSurface=weightedSurface();
export const smoothSkin=nativeLoftStudy('smooth',3,'aligned','coarse');
export const ruledSkin=nativeLoftStudy('ruled',3,'aligned','coarse');
export const canopySplit=nativeSplitStudy(.1,'coarse');
export const display=['rail','sheet','rationalCurve','rationalSurface','smoothSkin'];
export const groups={Qualification:display};
export const commands=[
 {name:'nativeLine',label:'Native line study',category:'Qualification',icon:'Spline',ports:[{kind:'number',label:'Width',default:6}]},
 {name:'nativeFace',label:'Native face study',category:'Qualification',icon:'Square',ports:[{kind:'number',label:'Width',default:6},{kind:'number',label:'Height',default:4}]}
];
