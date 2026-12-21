import type { Editor } from './main';
import { slotDefinitions,type SlotKey,resolveSlots } from './slots';
const esc=(v:string|number)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function renderSettings(e:Editor){
  const app=e.settingsScope==='app',p=app?e.appDefaults:e.preferences;
  const field=(label:string,key:keyof typeof p,type='number',extra='')=>`<label>${label}<input data-preference="${key}" type="${type}" value="${esc(String(p[key]))}" ${extra}></label>`;
  const check=(label:string,key:keyof typeof p)=>`<label class="check"><input type="checkbox" data-preference="${key}" ${p[key]?'checked':''}>${label}</label>`;
  const group=(title:string,content:string,open=false)=>`<details class="property-group" ${open?'open':''}><summary>${title}</summary><div class="property-content">${content}</div></details>`;
  const scope=app?'app':'document';
  const slots=(Object.keys(slotDefinitions) as SlotKey[]).map(key=>{
    const values=resolveSlots(key,app?{}:e.preferences.slots,e.appDefaults.slots);
    return `<div class="setting-slots"><strong>${slotDefinitions[key].label}</strong><div class="slot-row">${values.map(v=>`<span class="slot-preview" ${key==='color'?`style="background:${esc(v)}" title="${esc(v)}"`:''}>${key==='color'?'':esc(v)}</span>`).join('')}<button data-action="edit-slots:${scope}:${key}" aria-label="Edit ${slotDefinitions[key].label.toLowerCase()} slots">Edit</button></div><button class="quiet" data-action="reset-slots:${scope}:${key}">${app?'Use built-in slots':'Use app-default slots'}</button></div>`;
  }).join('');
  document.querySelector('#preferences-content')!.innerHTML=`<label>Settings scope<select id="settings-scope"><option value="document" ${!app?'selected':''}>Document settings</option><option value="app" ${app?'selected':''}>App defaults</option></select></label><p class="note">Built-in defaults → app defaults (this browser) → document settings (this SVG). ${app?'Changes here affect defaults; existing artwork is unchanged.':'Changing a slot saves its five values in this SVG.'}</p>${!app?e.input('Document name','document-name',e.documentName):''}${group('Slots',slots,true)}${group('Canvas',check('Show grid','showGrid')+check('Snap to grid','snapGrid')+check('Snap to objects','snapObjects')+field('Grid spacing','gridSize','number','min="1" step="1"'))}${group('General',check('Return to Select after drawing','returnToSelect')+`<label>Editor theme<select data-preference="theme"><option value="light" ${p.theme==='light'?'selected':''}>Light</option><option value="dark" ${p.theme==='dark'?'selected':''}>Dark</option></select></label><label>Colour format<select data-preference="colorMode">${['hsl','hex','rgb'].map(v=>`<option value="${v}" ${p.colorMode===v?'selected':''}>${v.toUpperCase()}</option>`).join('')}</select></label>`+field('UI highlight','accent','color')+field('Default font family','font','text'))}${app?'<button data-action="promote-tool-styles" class="quiet full">Use current document tool styles as app defaults</button>':''}`;
  document.querySelector('#preferences-dialog h2')!.textContent=app?'App defaults':'Document settings';
  const dialog=document.querySelector<HTMLDialogElement>('#preferences-dialog')!;if(!dialog.open)dialog.showModal();
}
