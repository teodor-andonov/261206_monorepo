export async function targetOnly(page){
 await page.getByRole('button',{name:'Edit',exact:true}).click();
 for(const name of ['Show editable upstream','Show other upstream','Show downstream','Show unrelated context']){
  const box=page.getByRole('checkbox',{name,exact:true});if(await box.isChecked())await box.uncheck()
 }
}
export async function exitEdit(page){await page.getByRole('button',{name:'Exit Edit (Tab)',exact:true}).click()}


// Legacy source-focused regressions navigate through the new chronological session entries
// before reaching their intended committed source operation. The mode-transition test
// exercises each session Undo/Redo separately and asserts no worker starts.
export async function sourceHistory(page,direction='Undo'){
 const vp=page.locator('#viewport'),before=await vp.evaluate(e=>+e.dataset.workerStarts);
 for(let n=0;n<30;n++){
  await page.getByRole('button',{name:direction,exact:true}).click();
  if(await vp.evaluate(e=>+e.dataset.workerStarts)>before){
   await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();return
  }
 }
 throw Error('No source '+direction+' after 30 session gestures')
}
