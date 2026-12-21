// Native custom elements: no framework, build step or UI library.
const q = (root, selector) => root.querySelector(selector);
const options = ["Wall", "Slab", "Core", "Roof", "Column"];
const button = (label, attrs = {}) => {
  const node = document.createElement("button");
  node.type = "button";
  node.textContent = label;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
};
export class LabControl extends HTMLElement {
  connectedCallback() {
    this.abort?.abort();
    this.abort = new AbortController();
    this.state = {};
    this.mount();
  }
  disconnectedCallback() { this.abort?.abort(); }
  on(target, name, handler) {
    target.addEventListener(name, handler, {signal: this.abort.signal});
  }
  emit(name, detail) {
    this.dispatchEvent(new CustomEvent(name, {detail, bubbles:true, composed:true}));
  }
  report(patch) {
    this.state = {...this.state, ...patch};
    this.emit("lab-state", this.state);
  }
  find(selector) { return q(this, selector); }
}

// Encapsulation example: a native button inside an open shadow root.
// Slotted text remains author-controlled; the component dispatches its own event.
export class LabAction extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode:"open"});
    this.shadowRoot.innerHTML = '<style>' +
      ':host{display:block;min-width:0}button{display:block;box-sizing:border-box;width:100%;font:inherit;color:inherit;border:1px solid var(--line);background:var(--surface);border-radius:5px;padding:6px 9px;cursor:pointer}' +
      'button:hover{background:var(--muted)}button:focus-visible{outline:2px solid var(--focus);outline-offset:2px}' +
      '</style><button type="button"><slot></slot></button>';
    this.shadowRoot.querySelector("button").addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("lab-activate", {bubbles:true, composed:true}));
    });
  }
}
export class LabButton extends LabControl {
  mount() {
    this.innerHTML = '<lab-action>Build model</lab-action><p class="hint" aria-live="polite">Activated 0 times</p>';
    this.report({count:0});
    this.on(this, "lab-activate", () => {
      const count = this.state.count + 1;
      this.find(".hint").textContent = "Activated " + count + " times";
      this.report({count});
    });
  }
}
export class LabInputs extends LabControl {
  mount() {
    this.innerHTML = '<label>Name<input type="text" value="Wall" aria-label="Object name"></label>' +
      '<label>Width<input type="number" value="100" min="1" aria-label="Width"></label><p class="hint" aria-live="polite"></p>';
    const name = this.find('[type="text"]'), width = this.find('[type="number"]');
    const read = () => {
      this.find(".hint").textContent = name.value + " / " + width.value;
      this.report({name:name.value, width:width.valueAsNumber || null});
    };
    this.on(this, "input", read);
    read();
  }
}
export class LabSelect extends LabControl {
  mount() {
    this.innerHTML = '<select aria-label="Object"></select><p class="hint" aria-live="polite"></p>';
    const select = this.find("select");
    for (const value of options) select.add(new Option(value));
    const read = () => {
      this.find(".hint").textContent = "Selected: " + select.value;
      this.report({selected:select.value});
    };
    this.on(select, "change", read);
    read();
  }
}
export class LabSearch extends LabControl {
  mount() {
    const palette = this.hasAttribute("palette");
    this.innerHTML = '<input type="search" role="combobox" aria-autocomplete="list" aria-controls="options" aria-expanded="true">' +
      '<div id="options" role="listbox" class="options"></div><p class="hint" aria-live="polite"></p>';
    const input = this.find("input"), list = this.find("#options");
    input.placeholder = palette ? "Find a command…" : "Search objects…";
    input.setAttribute("aria-label", palette ? "Search commands" : "Search objects");
    const values = palette ? ["Build model","Rename object","Clear selection","Undo","Redo"] : options;
    let index = 0, visible = values, selected = null;
    const update = () => this.report({query:input.value,selected,active:visible[index]??null});
    const choose = value => {
      selected = value;
      this.find(".hint").textContent = (palette?"Command: ":"Selected: ") + value;
      this.emit(palette?"lab-command":"lab-selection", {value});
      update();
    };
    const render = () => {
      visible = values.filter(value=>value.toLowerCase().includes(input.value.toLowerCase()));
      index = Math.min(Math.max(index,0), Math.max(0,visible.length-1));
      list.replaceChildren();
      visible.forEach((value,i)=>{
        const item = button(value, {id:"option-"+i,role:"option","aria-selected":String(index===i),tabindex:"-1"});
        item.onclick = () => choose(value);
        list.append(item);
      });
      if (visible.length) input.setAttribute("aria-activedescendant", "option-"+index);
      else {
        input.removeAttribute("aria-activedescendant");
        const empty = document.createElement("p"); empty.textContent="No results"; list.append(empty);
      }
      update();
    };
    this.on(input,"input",()=>{index=0;render();});
    this.on(input,"keydown",e=>{
      if (e.key==="ArrowDown" || e.key==="ArrowUp") {
        e.preventDefault(); index += e.key==="ArrowDown"?1:-1; render();
      } else if(e.key==="Enter" && visible[index]) {
        e.preventDefault(); choose(visible[index]);
      } else if(e.key==="Escape") { input.value=""; index=0; render(); }
    });
    render();
  }
}
export class LabTabs extends LabControl {
  mount() {
    this.innerHTML = '<div class="row" role="tablist" aria-label="Document tabs"></div><section role="tabpanel" id="tab-panel"></section>';
    const names = ["Plan","Detail","Notes"], list = this.find('[role="tablist"]'), panel = this.find('[role="tabpanel"]');
    const tabs = names.map((name,i)=>button(name,{role:"tab",id:"tab-"+i,"aria-controls":"tab-panel"}));
    const select = (index,focus=false) => {
      tabs.forEach((tab,i)=>{tab.setAttribute("aria-selected",String(index===i));tab.tabIndex=index===i?0:-1;});
      panel.textContent = names[index]+" content";
      panel.setAttribute("aria-labelledby","tab-"+index);
      if(focus) tabs[index].focus();
      this.report({tab:names[index]});
    };
    tabs.forEach((tab,i)=>{
      tab.onclick=()=>select(i);
      this.on(tab,"keydown",event=>{
        let next;
        if(event.key==="ArrowRight") next=(i+1)%names.length;
        if(event.key==="ArrowLeft") next=(i+names.length-1)%names.length;
        if(event.key==="Home") next=0;
        if(event.key==="End") next=names.length-1;
        if(next!==undefined){event.preventDefault();select(next,true);}
      });
    });
    list.append(...tabs);
    select(0);
  }
}
export class LabTooltip extends LabControl {
  mount() {
    this.innerHTML='<div class="tooltip-target"><button type="button" aria-describedby="tip">Build</button><span id="tip" role="tooltip">Build the active model</span></div>';
    const target=this.find(".tooltip-target"), trigger=this.find("button");
    const read=()=>this.report({visible:target.matches(":hover")||target.contains(document.activeElement)});
    this.on(target,"pointerenter",()=>this.report({visible:true}));
    this.on(target,"pointerleave",read);
    this.on(trigger,"focus",()=>this.report({visible:true}));
    this.on(trigger,"blur",()=>this.report({visible:target.matches(":hover")}));
    this.on(trigger,"click",()=>this.emit("lab-command",{value:"Build model"}));
    this.report({visible:false});
  }
}
export class LabMenu extends LabControl {
  mount() {
    this.innerHTML='<button type="button" aria-haspopup="menu" aria-expanded="false">Object actions</button><div popover="auto" class="popover" role="menu"></div>';
    const trigger=this.find("button"),menu=this.find("[popover]");
    const items=["Rename","Duplicate","Delete"].map(value=>button(value,{role:"menuitem"}));
    items.forEach(item=>{item.onclick=()=>{this.report({action:item.textContent});this.emit("lab-command",{value:item.textContent});menu.hidePopover();};});
    menu.append(...items);
    const open=point=>{
      if(menu.matches(":popover-open"))return;
      menu.showPopover();
      const rect=trigger.getBoundingClientRect();
      Object.assign(menu.style,{position:"fixed",left:Math.max(4,Math.min(point?.x??rect.left,innerWidth-menu.offsetWidth-4))+"px",top:Math.max(4,Math.min(point?.y??rect.bottom+4,innerHeight-menu.offsetHeight-4))+"px"});
      items[0].focus();
    };
    this.on(trigger,"click",()=>open());
    this.on(trigger,"contextmenu",e=>{e.preventDefault();open({x:e.clientX,y:e.clientY});});
    this.on(trigger,"keydown",e=>{if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10")||e.key==="ArrowDown"){e.preventDefault();open();}});
    this.on(menu,"toggle",()=>{const open=menu.matches(":popover-open");trigger.setAttribute("aria-expanded",String(open));this.report({open});if(!open&&document.activeElement===document.body)trigger.focus();});
    this.on(menu,"keydown",e=>{if(["ArrowDown","ArrowUp"].includes(e.key)){e.preventDefault();const i=items.indexOf(document.activeElement);items[(i+(e.key==="ArrowDown"?1:-1)+items.length)%items.length].focus();}});
    this.report({open:false,action:null});
  }
}
export class LabDialog extends LabControl {
  mount() {
    this.innerHTML='<button type="button">Rename object</button><dialog aria-labelledby="dialog-title"><form method="dialog" class="stack"><h3 id="dialog-title">Rename object</h3><input aria-label="Name" value="Wall"><div class="row"><button type="button">Cancel</button><button type="submit" value="save">Save</button></div></form></dialog><p class="hint" aria-live="polite"></p>';
    const trigger=this.find("button"),dialog=this.find("dialog"),input=this.find("input");
    this.on(trigger,"click",()=>{dialog.showModal();this.report({open:true});});
    this.on(dialog.querySelector('button[type="button"]'),"click",()=>dialog.close("cancel"));
    this.on(dialog,"close",()=>{
      if(dialog.returnValue==="save"){this.report({name:input.value});this.find(".hint").textContent="Name: "+input.value;}
      this.report({open:false});trigger.focus();
    });
    this.report({open:false,name:"Wall"});
  }
}
export class LabAccordion extends LabControl {
  mount() {
    this.replaceChildren();
    const details=["Geometry","Material","Metadata"].map(name=>{
      const panel=document.createElement("details"),summary=document.createElement("summary"),content=document.createElement("p");
      summary.textContent=name;content.textContent=name+" properties";panel.append(summary,content);return panel;
    });
    this.append(...details);
    details.forEach(detail=>this.on(detail,"toggle",()=>this.report({expanded:details.filter(x=>x.open).map(x=>x.firstElementChild.textContent)})));
    this.report({expanded:[]});
  }
}
export class LabSplitter extends LabControl {
  mount() {
    this.innerHTML='<div class="handle" role="separator" tabindex="0" aria-orientation="vertical" aria-valuemin="20" aria-valuemax="65"></div>';
    const handle=this.firstElementChild, reverse=this.hasAttribute("reverse");
    handle.setAttribute("aria-label",reverse?"Resize right panel":"Resize left panel");
    this.percent=this.initial??45;
    handle.setAttribute("aria-valuenow",String(Math.max(20,Math.min(65,this.percent))));
    const apply=value=>{
      this.percent=Math.max(20,Math.min(65,value));
      this.panel.style.width=this.percent+"%";
      handle.setAttribute("aria-valuenow",String(Math.round(this.percent)));
      this.emit("lab-resize",{percent:Math.round(this.percent),reverse});
    };
    this.on(handle,"pointerdown",e=>handle.setPointerCapture(e.pointerId));
    this.on(handle,"pointermove",e=>{
      if(!handle.hasPointerCapture(e.pointerId))return;
      const r=this.container.getBoundingClientRect();
      apply((reverse?r.right-e.clientX:e.clientX-r.left)/r.width*100);
    });
    this.on(handle,"keydown",e=>{
      if(!["ArrowLeft","ArrowRight"].includes(e.key))return;
      e.preventDefault();apply(this.percent+(e.key==="ArrowLeft"?-5:5)*(reverse?-1:1));
    });
  }
}
export class LabResize extends LabControl {
  mount() {
    this.innerHTML='<div class="split"><div>Explorer</div><lab-splitter></lab-splitter><div>Viewport</div></div>';
    const split=this.find(".split"),handle=this.find("lab-splitter");
    handle.panel=split.firstElementChild;handle.container=split;
    this.on(handle,"lab-resize",e=>this.report({leftPercent:e.detail.percent}));
    this.report({leftPercent:45});
  }
}
for (const [tag,Class] of [
  ["lab-action",LabAction],["lab-button",LabButton],["lab-inputs",LabInputs],
  ["lab-select",LabSelect],["lab-search",LabSearch],["lab-tabs",LabTabs],
  ["lab-tooltip",LabTooltip],["lab-menu",LabMenu],["lab-dialog",LabDialog],
  ["lab-accordion",LabAccordion],["lab-splitter",LabSplitter],["lab-resize",LabResize]
]) customElements.define(tag,Class);
