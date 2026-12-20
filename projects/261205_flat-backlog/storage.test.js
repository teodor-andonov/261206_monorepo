import test from 'node:test';
import assert from 'node:assert/strict';
import {GitHubStorage,repositoryName,filePath} from '../../shared/storage/github.mjs';

const response=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>body});
test('repository URL and paths are normalised without accepting another host',()=>{
  assert.equal(repositoryName('https://github.com/owner/storage.git'),'owner/storage');
  assert.throws(()=>repositoryName('https://other.example/owner/storage'));
  assert.throws(()=>filePath('../secrets'));
  assert.throws(()=>filePath('foo/.git/config'));
  assert.equal(filePath('a folder/notes #1.json'),'a folder/notes #1.json');
});
test('connect, browse and read UTF-8, then save with the opened blob SHA',async()=>{
  const calls=[];
  const results=[response({default_branch:'main'}),response([]),
    response([{name:'.gitkeep',path:'.gitkeep',type:'file'},{name:'data',path:'data',type:'dir'}]),
    response({type:'file',encoding:'base64',size:8,sha:'old',content:Buffer.from('café 🌍').toString('base64')}),
    response({content:{sha:'new'},commit:{sha:'commit'}})];
  const provider=new GitHubStorage({repository:'owner/storage',token:'example-token',fetcher:async(url,opts)=>{calls.push([url,opts]);return results.shift()}});
  await provider.connect();
  assert.equal(provider.branch,'main');
  assert.deepEqual((await provider.list()).map(x=>x.name),['data']);
  const read=await provider.read('data/a #1.json');
  assert.equal(read.text,'café 🌍');
  assert.equal((await provider.write(read.path,read.text,{sha:read.sha})).sha,'new');
  const [url,opts]=calls.at(-1);
  assert.equal(url,'https://api.github.com/repos/owner/storage/contents/data/a%20%231.json');
  assert.equal(opts.headers.Authorization,'Bearer example-token');
  assert.equal(opts.redirect,'error');
  const body=JSON.parse(opts.body);
  assert.equal(body.sha,'old');
  assert.equal(body.branch,'main');
  assert.equal(Buffer.from(body.content,'base64').toString('utf8'),read.text);
  assert.ok(!JSON.stringify(provider).includes('example-token'));
});
test('new files omit SHA, empty folders use .gitkeep and conflicts fail',async()=>{
  const writes=[];
  const provider=new GitHubStorage({repository:'owner/storage',branch:'main',token:'token',fetcher:async(url,opts)=>{
    writes.push([url,JSON.parse(opts.body)]);
    return writes.length===3?response({},409):response({content:{sha:'new'},commit:{sha:'commit'}});
  }});
  await provider.write('new.json','{}');
  assert.equal('sha' in writes[0][1],false);
  await provider.mkdir('folder');
  assert.ok(writes[1][0].endsWith('/folder/.gitkeep'));
  await assert.rejects(provider.write('new.json','{}',{sha:'stale'}),/conflict/i);
});

test('native browser fetch keeps its required global receiver',async()=>{
  const original=globalThis.fetch;
  try{
    globalThis.fetch=function(url){
      assert.equal(this,globalThis);
      return Promise.resolve(response(url.endsWith('/contents?ref=main')?[]:{default_branch:'main'}));
    };
    const provider=new GitHubStorage({repository:'owner/storage',token:'test-token'});
    await provider.connect();
    assert.equal(provider.branch,'main');
  }finally{globalThis.fetch=original}
});
