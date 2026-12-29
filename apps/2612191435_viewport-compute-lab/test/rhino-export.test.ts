import assert from 'node:assert/strict';
import {test} from 'node:test';
import {r,synthetic} from './rhino-fixture.mjs';
import {collectValues,evaluateCurve,curveDefinition,type Curve} from '../portable-project/core.ts';
import {decode3dm} from '../portable-project/rhino-codec.ts';
import {export3dm,type ExportRequest} from '../portable-project/rhino-export.ts';
import {importPayload,importedPoint} from '../portable-project/rhino-reference.ts';
import * as project from '../portable-project/project.ts';
test('native 3DM and explicitly tessellated outputs reopen with stable logical identities and metadata',()=>{
 const values=collectValues(project),fixture=synthetic(),asset=decode3dm(r,'assets/fixture.3dm',fixture.bytes),point=importPayload(asset.objects[fixture.point]);values.rhinoPoint=importedPoint(...point.args as Parameters<typeof importedPoint>);
 const request:ExportRequest={occurrences:[{binding:'rhinoPoint',path:[]},{binding:'lower',path:[]},{binding:'arcExample',path:[]},{binding:'circleExample',path:[]},{binding:'upperPlane',path:[]},{binding:'skin',path:[]},{binding:'panels',path:['left/middle']},{binding:'chosenPanel',path:[]},{binding:'depthView',path:[]}],units:'millimeters',fidelity:'native-or-tessellated',quality:{curveToleranceMetres:.0001,curveMaxSegments:2048,uSegments:16,vSegments:8}};
 const a=export3dm(r,values,request),b=export3dm(r,values,{...request,occurrences:[...request.occurrences].reverse()});
 const stable=(res:typeof a)=>res.report.objects.map(({guid,...rest})=>rest);
 assert.deepEqual(stable(a),stable(b));assert.equal(a.report.objects.filter(o=>o.quality==='rejected').length,1);
 const d=r.File3dm.fromByteArray(a.bytes);assert.equal(d.settings().modelUnitSystem.value,r.UnitSystem.Millimeters.value);assert.equal(d.objects().count,a.report.objects.filter(x=>x.guid).length);
 const manifest=JSON.parse(d.strings().getvalue('Lab::manifest'));assert.deepEqual(manifest,a.report);
 const decoded=decode3dm(r,'assets/export.3dm',a.bytes);for(const row of a.report.objects){if(!row.guid)continue;const object=decoded.objects[row.guid];assert.equal(object.properties.layer,row.layer);assert.equal(object.properties.name,row.name);assert.equal((object.properties.userText as Record<string,string>)['Lab::logicalId'],row.logicalId);}
 const p=a.report.objects.find(o=>o.address.binding==='rhinoPoint')!,rp=decoded.objects[p.guid!];assert.deepEqual(rp.geometry[0].points,[[1,2,3]]);assert.equal((rp.properties.userText as Record<string,string>).role,'Fixture point');
 const curveRow=a.report.objects.find(o=>o.address.binding==='lower')!,c=decoded.objects[curveRow.guid!].conversion;assert.equal(c?.kind,'curve');if(c?.kind==='curve')for(const t of [0,.3,.5,1])assert(Math.hypot(...evaluateCurve(c.definition,t).map((x,i)=>x-evaluateCurve(curveDefinition(values.lower as Curve),t)[i]))<1e-8);
 const surface=a.report.objects.find(o=>o.address.binding==='skin')!;assert.equal(surface.quality,'tessellated');assert.equal(decoded.objects[surface.guid!].geometry.length,16*8);
 const panel=a.report.objects.find(o=>o.address.binding==='panels')!,attrs=decoded.objects[panel.guid!].properties.userText as Record<string,string>;assert.equal(JSON.parse(attrs['Lab::properties']).depthMm,values.panels.members![0].properties.depthMm);assert.equal(panel.quality,'tessellated');
 const alias=a.report.objects.find(o=>o.address.binding==='chosenPanel')!;assert(alias.guid);assert.notEqual(alias.logicalId,panel.logicalId);
 const native=export3dm(r,values,{...request,fidelity:'native-only'});assert.equal(native.report.objects.find(o=>o.address.binding==='skin')?.quality,'rejected');assert.equal(native.report.objects.find(o=>o.address.binding==='upperPlane')?.quality,'native-exact');
 d.delete();
});
