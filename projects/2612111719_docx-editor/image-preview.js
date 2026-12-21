// One local preview dialog. The document model and source image bytes are unchanged.
let dialog,previewImage,caption,closeButton,restore;
export function imagePreviewOpen(){return !!dialog?.open}
export function showImagePreview(attrs,onClose){
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='imagePreview';dialog.setAttribute('aria-label','Image preview');
  closeButton=document.createElement('button');closeButton.type='button';closeButton.className='preview-close';closeButton.setAttribute('aria-label','Close image preview');closeButton.textContent='×';
  previewImage=document.createElement('img');previewImage.draggable=false;
  caption=document.createElement('p');caption.className='preview-caption';
  dialog.append(closeButton,previewImage,caption);document.body.append(dialog);
  closeButton.onclick=()=>dialog.close();
  previewImage.onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
  dialog.addEventListener('close',()=>{previewImage.removeAttribute('src');const fn=restore;restore=null;fn?.()});
 }
 if(dialog.open)return;
 restore=onClose;previewImage.src=attrs.src;previewImage.alt=attrs.alt;caption.textContent=attrs.caption||'';caption.hidden=!attrs.caption;
 dialog.showModal();closeButton.focus({preventScroll:true});
}
