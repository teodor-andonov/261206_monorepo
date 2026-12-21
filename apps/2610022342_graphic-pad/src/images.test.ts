import {describe,it,expect} from 'vitest';
import {parseSvg,cloneWithNewIds,History} from './document';
import {droppedFileAction,wrapImage,imageViewport,imageNode,imageBox,setImageBox,fittedImage} from './images';
import {defaults,readPreferences,writePreferences} from './preferences';
import {defaultStyle,matchedProperties} from './styles';

const serialize=(doc:XMLDocument)=>new XMLSerializer().serializeToString(doc);

describe('native image crops and paint alpha',()=>{
  it('routes SVG drops to replacement over images and document opening elsewhere',()=>{
    expect(droppedFileAction('drawing.svg','',true)).toBe('image');
    expect(droppedFileAction('drawing.svg','',false)).toBe('document');
    expect(droppedFileAction('drawing','image/svg+xml',true)).toBe('image');
    expect(droppedFileAction('photo.png','image/png',false)).toBe('image');
    expect(droppedFileAction('notes.txt','text/plain',true)).toBe('ignore');
  });
  it('keeps cropping geometry usable after metadata removal and XML round trip',()=>{
    const doc=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><image id="photo" x="20" y="30" width="100" height="80" href="photo.png" opacity=".7" preserveAspectRatio="xMidYMid slice"/><use href="#photo"/></svg>');
    const image=doc.querySelector('image') as unknown as SVGImageElement,frame=wrapImage(image,200,100);
    expect(imageBox(image)).toEqual({x:-30,y:0,width:160,height:80});setImageBox(image,{x:-60,y:5,width:200,height:100});
    writePreferences(doc.documentElement,defaults);doc.querySelector('metadata')!.remove();
    const root=parseSvg(serialize(doc)).documentElement,restored=imageViewport(root.querySelector('svg'))!;
    expect(imageNode(restored)?.getAttribute('href')).toBe('photo.png');expect(imageBox(imageNode(restored)!)).toEqual({x:-60,y:5,width:200,height:100});
    expect(root.querySelector('use')!.getAttribute('href')).toBe('#photo');expect(root.querySelector('#photo')!.getAttribute('opacity')).toBe('.7');
    const copy=cloneWithNewIds(frame,doc.documentElement as unknown as SVGSVGElement);expect(copy.id).not.toBe(frame.id);expect(copy.querySelector('image')!.id).not.toBe(image.id);
  });
  it('fits contain, cover and stretch without private attributes',()=>{
    expect(fittedImage(100,80,200,100,'xMidYMid meet')).toEqual({x:0,y:15,width:100,height:50});
    expect(fittedImage(100,80,200,100,'none')).toEqual({x:0,y:0,width:100,height:80});
  });
  it('rejects complex images before mutating the document',()=>{
    const doc=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><image id="photo" width="100" height="80" clip-path="url(#clip)"/></svg>'),before=serialize(doc);
    expect(()=>wrapImage(doc.querySelector('image') as unknown as SVGImageElement,200,100)).toThrow(/effects/);expect(serialize(doc)).toBe(before);
  });
  it('keeps fill, stroke and object opacity independent in tool settings and matching',()=>{
    const root=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"/>').documentElement;
    writePreferences(root,{...defaults,toolStyles:{rect:{...defaultStyle('rect',defaults.font),fillOpacity:.3,strokeOpacity:.8,opacity:.6}}});
    expect(readPreferences(root,defaults).toolStyles.rect).toMatchObject({fillOpacity:.3,strokeOpacity:.8,opacity:.6});
    expect(matchedProperties('rect','rect',{'fill-opacity':'.3','stroke-opacity':'.8',opacity:'.6'})).toEqual({'fill-opacity':'.3','stroke-opacity':'.8',opacity:'.6'});
    expect(defaultStyle('rect',defaults.font).fillOpacity).toBe(1);
  });
  it('restores a whole erase sweep with one history entry',()=>{
    const doc=parseSvg('<svg xmlns="http://www.w3.org/2000/svg"><defs><path id="kept"/></defs><g id="group"><rect/></g><circle/><view id="page" viewBox="0 0 100 100"/></svg>'),before=serialize(doc),history=new History();
    doc.querySelector('g')!.remove();doc.querySelector('circle')!.remove();history.record(before,serialize(doc));
    expect(history.undoEntries).toHaveLength(1);expect(parseSvg(history.undo(serialize(doc))!).querySelector('#group')).not.toBeNull();expect(doc.querySelector('#kept')).not.toBeNull();expect(doc.querySelector('#page')).not.toBeNull();
  });
});
