import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {PerspectiveCamera,Vector3} from 'three';
import {exampleOrder,exampleFor} from '../src/examples.ts';
import {ops,parse,portFor} from '../src/model.ts';
const edge=process.platform==='win32'?process.env['ProgramFiles(x86)']+'\\Microsoft\\Edge\\Application\\msedge.exe':'';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync(edge)?edge:undefined),args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1280,height:850}});
page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
const click=name=>page.getByRole('button',{name,exact:true}).click();
const form=page.locator('#command-form');
const source=()=>page.locator('.cm-content').innerText();
const command=op=>page.locator('#choices').getByRole('button',{name:ops[op].label+' '+ops[op].group,exact:true}).click();
const apply=()=>form.getByRole('button',{name:'Apply',exact:true}).click();
async function pickGround(p){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const b=await page.locator('#viewport canvas').boundingBox(),c=new PerspectiveCamera(43,b.width/b.height,.05,1200);
  c.position.set(6.7,5,10.4);c.lookAt(0,1.4,0);c.updateMatrixWorld();
  const q=new Vector3(...p).project(c);await page.mouse.click(b.x+(1+q.x)*b.width/2,b.y+(1-q.y)*b.height/2);
}
try{
  await page.goto(process.argv[2]||'http://127.0.0.1:4371/');
  const demo=page.getByRole('combobox',{name:'Demo',exact:true});
  assert.equal(await demo.inputValue(),'examples');
  assert.equal(await page.locator('#example-select').count(),0);
  assert(await page.locator('.explorer-group').count()>=4);
  await page.getByRole('option',{name:'demoLoft loft',exact:true}).click();
  await page.getByRole('heading',{name:'demoLoft',exact:true}).waitFor();
  await click('Source');await command('line');
  assert(await page.locator('#inspect #command-form').isVisible());
  assert(await page.locator('#pickbar').isVisible());
  await apply();await form.locator('.command-error').waitFor();
  await form.getByRole('button',{name:'Cancel command',exact:true}).click();
  for(const op of exampleOrder){
    const ex=exampleFor(op),base=parse(ex.source),entry=base.entries.get(ex.target),def=ops[op];
    await page.locator('#open-file').setInputFiles({name:op+'.ts',mimeType:'text/plain',buffer:Buffer.from(ex.source)});
    await command(op);
    for(let i=0;i<entry.args.length;i++){
      const arg=entry.args[i],port=portFor(def,i);
      if(i>=def.inputs.length)await form.getByRole('button',{name:'Add '+def.extra.label,exact:true}).click();
      const row=form.locator('.port').nth(i);
      const select=row.locator('select').first();
      if(arg.target){await select.selectOption(arg.target);}
      else{
        if(await select.count()&&await select.locator('option[value="@literal"]').count())await select.selectOption('@literal');
        const f=row.locator('input').first();
        if(await f.count())await f.fill(port.kinds.includes('number')?String(Number(arg.text)):JSON.parse(arg.text));
        else if(await select.count()){const literalSelect=row.locator('select').last();await literalSelect.selectOption(JSON.parse(arg.text));}
      }
    }
    await apply();await form.waitFor({state:'hidden'});
    const updated=parse(await source());assert.equal(updated.entries.size,base.entries.size+1,op);
    assert.equal([...updated.entries.values()].at(-1).op,op);
    await click('Undo');assert.equal(parse(await source()).entries.size,base.entries.size);
  }
  await demo.selectOption('lines');
  const before=await source();
  await command('line');
  await form.getByLabel('Command input Start',{exact:true}).selectOption('A');
  assert.equal(await page.locator('.active-port').getAttribute('data-port'),'End');
  await pickGround([2,0,-3]);
  assert.match(await form.getByLabel('Command input End',{exact:true}).inputValue(),/^point\d+$/);
  assert.equal(await source(),before,'draft point and line must not be saved before Apply');
  await apply();
  assert.match(await source(),/const point1 = point\(/);assert.match(await source(),/line1 = line\(A, point1\)/);
  await click('Undo');assert.equal(await source(),before);
  await command('line');await form.getByLabel('Command input Start',{exact:true}).selectOption('A');
  await pickGround([2,0,-3]);await form.getByRole('button',{name:'Cancel command',exact:true}).click();
  assert.equal(await source(),before);
  const divider=page.getByRole('separator',{name:'Resize commands'}),box=await divider.boundingBox();
  const width=(await page.locator('#palette').boundingBox()).width;
  await page.mouse.move(box.x+box.width/2,box.y+20);await page.mouse.down();await page.mouse.move(box.x+50,box.y+20,{steps:5});await page.mouse.up();
  assert((await page.locator('#palette').boundingBox()).width>width+30);
  for(const [label,el] of [['Commands','#palette'],['Inspector','#model-sidebar'],['Source','#source']]){
    await click(label);assert.equal(await page.locator(el).isVisible(),false);await click(label);assert(await page.locator(el).isVisible());
  }
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.deepEqual(errors,[]);
  console.log('All '+exampleOrder.length+' commands passed in the shared Inspector; gallery, workplane point, one undo, cancel and panel resize passed.');
}finally{await browser.close();}