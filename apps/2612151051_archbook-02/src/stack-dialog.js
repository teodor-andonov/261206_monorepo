import { button, field, node, select } from './dom.js';
import { referenceLabel, referencePicker } from './identity.js';

const modes = [['attach', 'Attach existing compute'], ['source', 'Create from existing script'], ['new', 'Create with new script']];

export function openStackDialog(dialog, { target, computes, scripts, execute }) {
  const form = node('form');
  const controls = node('div');
  const error = node('p', '', { role: 'alert' });
  const mode = select(target ? modes : modes.slice(1), computes.length ? 'attach' : scripts.length ? 'source' : 'new', update);
  const submit = node('button', 'Add compute', { type: 'submit' });
  const actions = node('div', undefined, { className: 'stack-actions' });
  actions.append(button('Cancel', () => dialog.close()), submit);
  let source, name;
  function update() {
    const attach = mode.value === 'attach';
    const create = mode.value === 'new';
    const choices = attach ? computes.map(item => [item.id, referenceLabel(item)]) : scripts.map(path => [path, path]);
    source = create ? node('input', undefined, { required: true, value: 'src/compute.js', spellcheck: false }) :
      select([['', 'Choose…'], ...choices], '', () => {});
    source.required = true;
    name = node('input', undefined, { required: !attach, placeholder: 'Compute name' });
    error.textContent = '';
    const sourceField = field(attach ? 'Compute' : 'Script source', source);
    if (attach) sourceField.append(referencePicker(source, id => computes.find(item => item.id === id)));
    controls.replaceChildren(sourceField);
    if (!attach) controls.append(field('Name', name));
    if (!create && !choices.length) error.textContent = attach ? 'No registered computes.' : 'No JavaScript source files.';
  }
  form.onsubmit = async event => {
    event.preventDefault();
    submit.disabled = true;
    try {
      await execute({ mode: mode.value, source: source.value, name: name.value.trim() });
      dialog.close();
    } catch (problem) { error.textContent = problem.message; }
    finally { submit.disabled = false; }
  };
  form.append(node('h3', target ? 'Add compute to ' + target.name : 'Create compute'), field('Use', mode), controls, error, actions);
  dialog.replaceChildren(form);
  update();
  dialog.showModal();
}
