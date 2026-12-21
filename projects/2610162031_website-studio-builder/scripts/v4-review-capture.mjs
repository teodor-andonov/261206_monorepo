import {withStudioBrowser} from './studio-browser-session.mjs';
import {captureVisualReview} from './release-screenshots.mjs';
import path from 'node:path';

await withStudioBrowser(async({evaluate,waitFor,command,capture})=>{
 const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click();true`);
 const settled=()=>evaluate(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
 await evaluate(`window.__TA_STUDIO__.navigate('page','home');true`);
 await evaluate(`document.fonts.ready`);
 await click('[data-act="focus-canvas"]');await settled();await click('[data-view="fit"]');
 const image=await evaluate(`document.querySelector('.canvas-stage [data-kind="image"]').dataset.nodeId`);
 await click(`[data-act="select-node"][data-id="${image}"]`);await settled();
 await capture('home-focus','v4-studio');
 await click('[data-act="pick-image"]');await settled();await click('[data-view="fit"]');
 await waitFor(`document.querySelector('.image-browser-grid img').complete`,'library images');
 await capture('home-images','v4-studio');
 await click('[data-selection-menu]');await capture('selection-menu','v4-studio');
 await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});
 await click('[data-act="focus-canvas"]');await settled();await click('[data-view="fit"]');
 await evaluate(`window.__TA_STUDIO__.navigate('record',{collection:'projects',record:'p-balkan'});document.querySelector('[data-act="mode"][data-mode="design"]').click();true`);
 await settled();await click('[data-view="fit"]');await capture('project-canvas','v4-studio');
 console.log('V4_STUDIO_REVIEW release/review/v4-studio');
});
if(!process.argv.includes('--studio-only'))console.log('V4_PUBLIC_REVIEW '+JSON.stringify(await captureVisualReview({output:path.resolve('release/review/v4-public')})));
