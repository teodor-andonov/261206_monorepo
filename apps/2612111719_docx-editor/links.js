export function safeHref(value){
  const s=String(value||'').trim();
  if(!/^(https?:\/\/|mailto:|tel:)/i.test(s)||/[\u0000-\u001f\u007f]/.test(s))return null;
  try{const u=new URL(s);return ['http:','https:','mailto:','tel:'].includes(u.protocol)?s:null}catch{return null}
}
