export function outputRow(page,path){return page.locator('#inspector-outputs [data-output-path='+JSON.stringify(JSON.stringify(path))+']')}
export async function outputChild(page,id){
 const path=await page.locator('#inspector-outputs').getAttribute('data-selected-path');
 return page.locator('#inspector-outputs [data-output-parent='+JSON.stringify(path)+'] > div > div > button[data-output-path][aria-label='+JSON.stringify(id)+']');
}
export async function chooseOutput(page,id){await (await outputChild(page,id)).click()}
export async function chooseParent(page){
 const path=JSON.parse(await page.locator('#inspector-outputs').getAttribute('data-selected-path'));
 if(path.length===1){const owner=await page.locator('#inspect h2').textContent();await page.getByRole('button',{name:'Inspect '+owner,exact:true}).click()}
 else await outputRow(page,path.slice(0,-1)).click()
}
