import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide';
import { defaultHeaderCommands, headerCandidates, moveHeaderCommand, normalizeHeaderCommands } from '../core/header-commands.js';
import { button, el, icon, iconButton, select, toolbar } from './dom.js';

export function headerToolbar(host, { commands, run, read, write }) {
  const strip = el('div', 'header-command-strip');
  function control(command) {
    const button = iconButton(command.icon, command.headerLabel ?? command.label, () => run(command.id));
    if (command.headerId) button.id = command.headerId;
    return button;
  }
  const paletteCommand = commands.get('panel.commands.popup');
  const customizeCommand = commands.get('workspace.toolbar');
  const palette = control(paletteCommand);
  palette.title += ' (Ctrl+P or Ctrl+Shift+P)';
  const customize = control(customizeCommand);
  host.replaceChildren(strip, palette, customize);
  let rendered = '', buttons = [];
  function update() {
    const registry = commands.list();
    const ids = normalizeHeaderCommands(read(), registry);
    const signature = JSON.stringify(ids);
    if (rendered !== signature) {
      rendered = signature;
      buttons = ids.map(id => {
        const command = registry.find(entry => entry.id === id);
        const button = control(command);
        button.dataset.command = id;
        return { control:button, command };
      });
      strip.replaceChildren(...buttons.map(({control}) => control));
    }
    for (const {control, command} of buttons) {
      control.hidden = !command.visible();
      control.disabled = !command.available();
    }
    palette.disabled = !paletteCommand.available();
    customize.disabled = !customizeCommand.available();
  }
  function edit() {
    const registry = commands.list();
    const candidates = headerCandidates(registry);
    let draft = normalizeHeaderCommands(read(), registry);
    const dialog = el('dialog', 'form-dialog header-toolbar-editor');
    const form = el('form');
    form.method = 'dialog';
    const list = el('div', 'header-edit-list');
    const addRow = toolbar();
    const picker = select([]);
    picker.setAttribute('aria-label', 'Add command');
    const add = iconButton(Plus, 'Add selected command', () => {
      if (!picker.value || draft.includes(picker.value)) return;
      draft = [...draft, picker.value]; draw();
    });
    addRow.append(picker,add);
    function draw() {
      list.replaceChildren(...draft.map((id,index) => {
        const command = candidates.find(c => c.id === id);
        const row = el('div','header-edit-row');
        row.dataset.command = id;
        const label = el('span','header-edit-label',command.label);
        label.prepend(icon(command.icon));
        const up = iconButton(ArrowUp,'Move up '+command.label,() => { draft=moveHeaderCommand(draft,index,-1); draw(); });
        const down = iconButton(ArrowDown,'Move down '+command.label,() => { draft=moveHeaderCommand(draft,index,1); draw(); });
        up.disabled = index === 0; down.disabled = index === draft.length-1;
        row.append(label,up,down,iconButton(Trash2,'Remove '+command.label,() => { draft=draft.filter(key=>key!==id);draw(); }));
        return row;
      }));
      if (!draft.length) list.append(el('p','muted','No pinned commands.'));
      const available = candidates.filter(c => c.visible() && !draft.includes(c.id));
      picker.replaceChildren(...available.map(c=>new Option(c.label,c.id)));
      picker.disabled = add.disabled = !available.length;
    }
    const save = el('button','primary','Save toolbar');
    save.type = 'submit';
    form.append(el('h2','','Edit header toolbar'),el('p','muted','Pin commands in the order you want. Commands and toolbar settings always remain accessible.'),list,addRow,
      toolbar(button('Reset',()=>{draft=normalizeHeaderCommands(defaultHeaderCommands,registry);draw();}),button('Cancel',()=>dialog.close()),save));
    form.onsubmit = event => { event.preventDefault(); write(draft); dialog.close(); };
    dialog.onclose = () => dialog.remove();
    dialog.append(form);
    document.body.append(dialog);
    draw();
    dialog.showModal();
  }
  return { update, edit };
}
