import { withChromium } from './chromium.mjs';
import assert from 'node:assert/strict';
const [browser,base]=process.argv.slice(2);
await withChromium(browser,async({send,evaluate,until})=>{
  await send("Page.navigate",{url:new URL("tests/authoring.html",base).href});
  const status=await until(()=>evaluate('document.documentElement.dataset.authoringResult||null'),"authoring result did not arrive",60000);
  console.log(await evaluate('document.getElementById("results").textContent'));
  assert.equal(status,"pass");
});
