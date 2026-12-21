// Browser-level structural and scroll regression check.
// Injected into a disposable built Home page for local Chromium checks.
// It is NOT shipped in the production dist/ deployment.
import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../dist/',import.meta.url);
const original=await readFile(new URL('index.html',root),'utf8');
const test=String.raw`
<script>
window.addEventListener('DOMContentLoaded',()=>{
  setTimeout(()=>{
    const checks={};
    const page=document.querySelector('.card.card-page');
    const nav=page?.querySelector(':scope > .card.card-nav');
    const main=page?.querySelector(':scope > main.card-main');
    const footer=page?.querySelector(':scope > .card.card-footer');
    checks.semanticCards=Boolean(page&&nav&&main&&footer);
    const skip=document.querySelector('.skip-link');
    skip?.focus();
    checks.skipKeyboardFocus=Boolean(skip&&document.activeElement===skip&&skip.getAttribute('href')==='#main-content');
    checks.focusableMain=main?.getAttribute('tabindex')==='-1'&&main.id==='main-content';
    checks.singleMainHeading=document.querySelectorAll('main h1').length===1;
    checks.navNamed=nav?.getAttribute('aria-label')==='Main navigation';
    const composition=main?.querySelector(':scope > .card');
    checks.composedSections=composition?.children.length===8;
    checks.roundedShell=[page,nav,footer].every(el=>el&&parseFloat(getComputedStyle(el).borderTopLeftRadius)>0);
    checks.neutralMain=Boolean(main&&!main.classList.contains('card')&&getComputedStyle(main).padding==='0px'&&getComputedStyle(main).outlineStyle==='none');
    checks.directNavLinks=nav?.querySelectorAll(':scope > .item.item-link').length===3 && !nav.querySelector('.card-nav-links');
    const sectionWork=composition?.querySelector(':scope > .card-work-section');
    const sectionMethods=composition?.querySelector(':scope > .card-methods-section');
    const sectionJournal=composition?.querySelector(':scope > .card-journal-section');
    const sectionApproach=composition?.querySelector(':scope > .card-approach');
    const sectionCloser=composition?.querySelector(':scope > .card-closer');
    checks.integratedWork=sectionWork?.querySelectorAll(':scope > .item').length===3 && sectionWork.querySelectorAll(':scope > .card.card-query').length===1;
    checks.integratedMethods=sectionMethods?.querySelectorAll(':scope > .item').length===2 && sectionMethods.querySelectorAll(':scope > .card').length===3;
    checks.integratedJournal=sectionJournal?.querySelectorAll(':scope > .item').length===3 && sectionJournal.querySelectorAll(':scope > .card.card-query').length===1;
    checks.flatApproach=sectionApproach?.querySelectorAll(':scope > .card').length===4;
    checks.closingBlack=sectionCloser?.querySelectorAll(':scope > .item').length===3 && sectionCloser.querySelector(':scope > .card.card-close-black>.item-button');
    checks.noBlockNodes=!document.querySelector('.block,.q-entry,.b-query');
    const work=main?.querySelector('.card.card-query');
    const recordCards=work?[...work.querySelectorAll(':scope > .card.card-record')]:[];
    checks.recordCards=recordCards.length>=4 && recordCards.every(card=>
      card.querySelectorAll(':scope > .item').length>=3 &&
      card.querySelector(':scope > .item.item-image') &&
      card.querySelector(':scope > .item.item-text')
    );
    const figure=document.querySelector('.item.item-image');
    checks.defaultClipping=Boolean(figure&&getComputedStyle(figure).overflowY==='clip');
    let contained=false;
    for(let element=document.elementFromPoint(innerWidth/2,innerHeight/2);element;element=element.parentElement)
      if(getComputedStyle(element).overscrollBehaviorY==='contain')contained=true;
    checks.noScrollTrap=!contained;
    const rootScroll=document.scrollingElement;
    checks.longDocument=rootScroll.scrollHeight>innerHeight+150;
    scrollTo(0,500);
    checks.documentScrolls=scrollY>100;
    const hero=document.querySelector('.card-hero');
    checks.heroHasTwoTracks=Boolean(hero&&getComputedStyle(hero).gridTemplateColumns.split(' ').filter(Boolean).length===2);
    checks.heroHeightConstraint=Boolean(hero&&Math.abs(hero.getBoundingClientRect().height/hero.getBoundingClientRect().width-.48)<.02);
    const failures=Object.keys(checks).filter(k=>!checks[k]);
    const status=failures.length?'TA_DOM_FAIL '+JSON.stringify(checks):'TA_DOM_OK '+JSON.stringify(checks);
    const pre=document.createElement('pre');pre.id='ta-dom-result';pre.textContent=status;document.body.append(pre);
  },200);
});
</script>
`;
const output=original.replace('</body>',test+'</body>');
if(output===original)throw Error('The generated HTML has no </body>');
await writeFile(new URL('__layoutcheck.html',root),output);
