// Optional browser-only GitHub text-file storage; remember login is opt-in via the picker.
const API = 'https://api.github.com';
const enc = encodeURIComponent;
export function repositoryName(value) {
  let name = String(value).trim();
  if (name.startsWith('https://github.com/')) name = name.slice('https://github.com/'.length);
  name = name.replace(/\/$/, '').replace(/\.git$/, '');
  if (!/^[a-z\d][a-z\d-]*\/[\w.-]+$/i.test(name) || name.split('/').some(x=>x==='.'||x==='..')) {
    throw new Error('Enter a GitHub repository URL or owner/repository.');
  }
  return name;
}
export function filePath(value, allowRoot=false) {
  const path = String(value);
  if (!path && allowRoot) return '';
  if (!path || path.split('/').some(x=>!x || x==='.' || x==='..' || x.toLowerCase()==='.git' || /[\\\x00-\x1f\x7f]/.test(x))) {
    throw new Error('Invalid repository path.');
  }
  return path;
}
function encodeText(text) {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > 1048576) throw new Error('This text-file provider supports files up to 1 MiB.');
  let binary = '';
  for (let i=0;i<bytes.length;i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}
function decodeText(encoded) {
  const bytes = Uint8Array.from(atob(encoded.replace(/\s/g,'')),c=>c.charCodeAt(0));
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
export class GitHubStorage {
  #token;
  #fetch;
  constructor({repository,token,branch='',fetcher=globalThis.fetch.bind(globalThis)}) {
    this.repository=repositoryName(repository);
    this.branch=String(branch).trim();
    this.#token=String(token).trim();
    if(!this.#token)throw new Error('Enter a GitHub access token.');
    this.#fetch=fetcher;
  }
  async #request(path,options={}) {
    const response=await this.#fetch(API+'/repos/'+this.repository+path,{
      ...options, redirect:'error', cache:'no-store', credentials:'omit',
      ...(typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(20000)}:{}),
      headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+this.#token,
        'X-GitHub-Api-Version':'2022-11-28',...(options.body?{'Content-Type':'application/json'}:{})}
    });
    if (!response.ok) {
      const status=response.status;
      const detail=status===401?'Token invalid or expired.':status===403?'Access denied or API limit reached. Check token permissions.':status===404?'Repository, branch or file not found, or token lacks access.':status===409||status===422?'Save conflict or invalid path. Reload the file before retrying.':'GitHub request failed.';
      throw Object.assign(new Error(detail+' (HTTP '+status+')'),{status});
    }
    return response.json();
  }
  #contents(path,read=false) {
    const safe=filePath(path,true).split('/').map(enc).join('/');
    return '/contents'+(safe?'/'+safe:'')+(read?'?ref='+enc(this.branch):'');
  }
  async connect() {
    const repo=await this.#request('');
    this.branch=this.branch||repo.default_branch;
    if(!this.branch) throw new Error('Initialise the repository with a README first.');
    await this.list('');
    return this;
  }
  async list(path='') {
    const result=await this.#request(this.#contents(path,true));
    if(!Array.isArray(result)) throw new Error('Not a folder.');
    if(result.length>=1000) throw new Error('Folder listing limit reached (1,000 entries). Use smaller folders.');
    return result.filter(x=>x.name!=='.gitkeep').map(({name,path,type,sha,size})=>({name,path,type,sha,size})).sort((a,b)=>(a.type==='dir'?0:1)-(b.type==='dir'?0:1)||a.name.localeCompare(b.name));
  }
  async read(path) {
    filePath(path);
    const data=await this.#request(this.#contents(path,true));
    if(data.type!=='file'||data.encoding!=='base64'||typeof data.content!=='string'||data.size>1048576) throw new Error('Only UTF-8 text files up to 1 MiB can be opened.');
    return {path,sha:data.sha,text:decodeText(data.content)};
  }
  async write(path,text,{sha=null,message}={}) {
    filePath(path);
    const result=await this.#request(this.#contents(path),{method:'PUT',body:JSON.stringify({
      branch:this.branch,message:message||((sha?'Update ':'Create ')+path),content:encodeText(text),...(sha?{sha}:{})
    })});
    return {path,sha:result.content.sha,text,commit:result.commit.sha};
  }
  async mkdir(path) {
    filePath(path);
    // Git does not track empty folders. A harmless placeholder makes it persistent.
    await this.write(path+'/.gitkeep','',{message:'Create folder '+path});
  }
}
const prefsKey='testlab-github-storage-location';
let connection=null;
let lastFolder='';
function preferences() {
  try {return JSON.parse(localStorage.getItem(prefsKey)||'{}')||{}} catch{return {}}
}
function remember(provider,token='',persist=false) {
  try {
    localStorage.setItem(prefsKey,JSON.stringify({repository:provider.repository,branch:provider.branch,...(persist?{token}: {})}));
    return true;
  }catch{return false}
}
export function forgetGitHubLogin() {
  connection=null;lastFolder='';
  try {localStorage.removeItem(prefsKey)}catch{}
}
export async function restoreGitHubFile(location) {
  const prefs=preferences();
  if(!prefs.token||prefs.repository!==location?.repository||prefs.branch!==location?.branch)return null;
  const provider=new GitHubStorage(prefs);
  const file=await provider.read(location.path);
  connection=provider;
  lastFolder=file.path.split('/').slice(0,-1).join('/');
  return {provider,...file};
}
function node(tag,text,attrs={}) {
  const n=document.createElement(tag);
  if(text!==undefined)n.textContent=text;
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  return n;
}
function action(text,fn) {
  const b=node('button',text,{type:'button'});b.onclick=fn;return b;
}
function field(label,value='',type='text') {
  const wrap=node('label',undefined,{class:'field'});
  const input=node('input',undefined,{type,autocomplete:'off','aria-label':label});
  input.value=value;wrap.append(node('span',label),input);return {wrap,input};
}
function join(folder,name) {
  const trimmed=name.trim();
  if(!trimmed||trimmed.includes('/'))throw new Error('Enter a single file or folder name.');
  return filePath(folder?folder+'/'+trimmed:trimmed);
}
// Generic picker: applications provide text, validation and a suggested name.
// Opening may browse any folder; selected text files are validated by the caller.
export function chooseGitHubFile({mode='open',newText='',suggestedName='document.json',validate=()=>{}}={}) {
  return new Promise(resolve=>{
    const dialog=node('dialog',undefined,{class:'storage-dialog','aria-label':'GitHub files'});
    const head=node('div',undefined,{class:'storage-head'});
    const close=action('Close',()=>dialog.close());head.append(node('strong',mode==='save'?'Save to GitHub':'Open from GitHub'),close);
    const prefs=preferences();
    const repo=field('Repository URL',connection?.repository||prefs.repository||'');
    const branch=field('Branch (optional)',connection?.branch||prefs.branch||'');
    const token=field('Access token',prefs.token||'','password');
    token.input.autocomplete='new-password';
    const rememberLabel=node('label',undefined,{class:'storage-remember'});
    const rememberInput=node('input',undefined,{type:'checkbox'});
    rememberInput.checked=true;
    rememberLabel.append(rememberInput,node('span','Remember connection on this device'));
    const login=node('div',undefined,{class:'storage-login'});
    const connected=node('div',undefined,{class:'storage-browser'});
    const status=node('p','',{class:'storage-status',role:'status','aria-live':'polite'});
    const pathLabel=node('span','/',{class:'storage-path'});
    const files=node('div',undefined,{class:'storage-files'});
    const toolbar=node('div',undefined,{class:'storage-toolbar'});
    const name=field(mode==='save'?'File name':'New file name',suggestedName);
    let provider=connection,folder=provider?lastFolder:'',busy=false,result=null,listing=[];
    const setBusy=value=>{
      busy=value;
      for(const control of dialog.querySelectorAll('button,input'))control.disabled=value;
    };
    const run=async fn=>{
      if(busy)return;
      setBusy(true);status.textContent='';
      try{await fn()}catch(e){status.textContent=e.message||'GitHub operation failed.'}finally{setBusy(false)}
    };
    const showLogin=()=>{login.hidden=false;connected.hidden=true};
    const showBrowser=()=>{login.hidden=true;connected.hidden=false};
    async function browse(next) {
      const entries=await provider.list(next);
      folder=next;lastFolder=next;listing=entries;
      pathLabel.textContent=provider.repository+' / '+provider.branch+' / '+folder;
      files.replaceChildren();
      if(folder)files.append(action('↑ Parent folder',()=>run(()=>browse(folder.split('/').slice(0,-1).join('/')))));
      if(!entries.length)files.append(node('p','Empty folder',{class:'storage-status'}));
      for(const item of entries){
        if(item.type==='dir')files.append(action('▸ '+item.name,()=>run(()=>browse(item.path))));
        else if(item.type==='file')files.append(action(item.name,()=>run(async()=>{
          if(mode==='save'){name.input.value=item.name;return}
          const file=await provider.read(item.path);
          validate(file.text);
          finish(file);
        })));
      }
    }
    function finish(file) {result={provider,...file};dialog.close()}
    async function connectNow(){
      const enteredToken=token.input.value.trim();
      const candidate=new GitHubStorage({repository:repo.input.value,branch:branch.input.value,token:enteredToken});
      await candidate.connect();
      provider=candidate;connection=candidate;folder='';lastFolder='';
      const saved=remember(provider,enteredToken,rememberInput.checked);
      token.input.value='';await browse('');showBrowser();
      if(rememberInput.checked&&!saved)status.textContent='Connected, but browser storage is unavailable.';
    }
    const connect=action('Connect',()=>run(connectNow));
    const disconnect=action('Change connection',()=>{connection=null;provider=null;lastFolder='';files.replaceChildren();const saved=preferences();token.input.value=saved.token||'';showLogin()});
    const forget=action('Forget saved login',()=>{forgetGitHubLogin();provider=null;folder='';files.replaceChildren();token.input.value='';showLogin();status.textContent='Saved login removed.'});
    const newFolder=action('+ Folder',()=>run(async()=>{
      const value=prompt('Folder name');if(value===null)return;
      const path=join(folder,value);
      if(listing.some(x=>x.path===path))throw new Error('That name already exists.');
      await provider.mkdir(path);await browse(path);
    }));
    const create=action(mode==='save'?'Save here':'+ File',()=>run(async()=>{
      const path=join(folder,name.input.value);
      validate(newText);
      const existing=listing.find(x=>x.path===path);
      let sha=null;
      if(existing){
        if(mode!=='save'||existing.type!=='file')throw new Error('That name already exists.');
        if(!confirm('Replace '+existing.name+'?'))return;
        // Use the revision visible in the listing, not a newly fetched revision.
        sha=existing.sha;
      }
      finish(await provider.write(path,newText,{sha}));
    }));
    login.append(repo.wrap,branch.wrap,token.wrap,rememberLabel,connect,node('p','Use a token restricted to a private storage repository. Remembering stores the token in this browser; other apps on this origin may access it.',{class:'storage-status'}));
    toolbar.append(newFolder,action('Refresh',()=>run(()=>browse(folder))),disconnect,forget);
    connected.append(pathLabel,toolbar,files,name.wrap,create);
    dialog.append(head,login,connected,status);document.body.append(dialog);
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
    dialog.addEventListener('close',()=>{token.input.value='';dialog.remove();resolve(result)},{once:true});
    dialog.showModal();
    showLogin();
    if(provider)run(async()=>{await browse(folder);showBrowser()});
    else if(prefs.token)run(connectNow);
  });
}
