import { createServer } from "node:http"
import { mkdirSync, readFileSync, existsSync, statSync, writeFileSync } from "node:fs"
import { resolve, extname, sep } from "node:path"
import { chromium } from "playwright"

const out = resolve("review")
mkdirSync(out,{recursive:true})
const report={screenshots:[],errors:[],checks:[]}
const root=resolve("build"), types={".html":"text/html",".js":"text/javascript",".css":"text/css",".woff2":"font/woff2",".json":"application/json",".png":"image/png",".svg":"image/svg+xml"}
const server=createServer((req,res)=>{
  const path=resolve(root,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname))
  if(path!==root&&!path.startsWith(root+sep)){res.writeHead(403);return res.end()}
  const file=existsSync(path)&&statSync(path).isDirectory()?resolve(path,"index.html"):path
  if(!existsSync(file)){res.writeHead(404);return res.end()}
  res.setHeader("Content-Type",types[extname(file)]||"application/octet-stream")
  res.end(readFileSync(file))
})
let browser
try{
  await new Promise(r=>server.listen(0,"127.0.0.1",r))
  browser=await chromium.launch({headless:true})
  const url="http://127.0.0.1:"+server.address().port+"/"
  const modes=[["desktop",{width:1440,height:1000},"light"],["mobile",{width:390,height:844},"light"],["dark",{width:1440,height:1000},"dark"],["mobile-dark",{width:390,height:844},"dark"]]
  for(const [mode,viewport,theme] of modes){
    const page=await browser.newPage({viewport,colorScheme:theme,deviceScaleFactor:1})
    await page.addInitScript(t=>localStorage.setItem("testlab-theme",t),theme)
    page.on("pageerror",e=>report.errors.push(mode+": "+e.message))
    for(const demo of ["vanilla","shadcn","typescript"])for(const tab of ["landing","project","blog","cad","dashboard"]){
      const name=mode+"-"+demo+"-"+tab
      try{
        await page.goto(url+"#"+demo+"/"+tab,{waitUntil:"load"})
        const iframe=page.locator("#frame-"+demo)
        await iframe.waitFor({state:"visible",timeout:10000})
        const frame=iframe.contentFrame()
        const tabName=tab==="cad"?"CAD":tab==="blog"&&demo==="vanilla"?"Journal":tab[0].toUpperCase()+tab.slice(1)
        await frame.getByRole("tab",{name:tabName,exact:true}).waitFor({state:"visible",timeout:10000})
        await frame.getByRole("tab",{name:tabName,exact:true}).click()
        await page.waitForTimeout(350)
        const child=page.frames().find(f=>f.url().includes("/"+demo+".html"))
        if(!child)throw new Error("Demo frame did not load")
        await child.evaluate(()=>document.fonts.ready)
        if(demo==="shadcn"){
          const info=await child.evaluate(()=>{
            const root=document.querySelector('[data-slot="tabs"]'), button=document.querySelector('[data-slot="button"]')
            const style=button?getComputedStyle(button):null
            return {direction:root?getComputedStyle(root).flexDirection:null,buttonHeight:button?.getBoundingClientRect().height??null,buttonPadding:style?parseFloat(style.paddingLeft)+parseFloat(style.paddingRight):null,overflow:document.documentElement.scrollWidth>innerWidth+2}
          })
          report.checks.push({name,...info})
          if(info.direction!=="column")report.errors.push(name+": root tabs are not vertical")
          if(tab==="landing"&&(!(info.buttonHeight>=28)||!(info.buttonPadding>=8)))report.errors.push(name+": button preset sizing missing")
          if(info.overflow)report.errors.push(name+": document overflows viewport")
        }
        await page.screenshot({path:resolve(out,name+".png"),animations:"disabled"})
        report.screenshots.push(name+".png")
      }catch(e){report.errors.push(name+": "+e.message);await page.screenshot({path:resolve(out,name+"-error.png")}).catch(()=>{})}
    }
    await page.close()
  }
}catch(e){report.errors.push(String(e))}
finally{await browser?.close();server.close();writeFileSync(resolve(out,"report.json"),JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(report.errors.length)process.exitCode=1}
