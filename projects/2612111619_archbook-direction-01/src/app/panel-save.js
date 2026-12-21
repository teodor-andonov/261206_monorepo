import { Save } from 'lucide';
import { el, iconButton } from './dom.js';

export function panelSave(app, target) {
  const entries = () => [target()].flat().filter(Boolean);
  const button = iconButton(Save, 'Save', async () => {
    await app.commitDraft(entries());
  });
  button.dataset.panelSave = '';
  button.disabled = true;
  const status = el('span', 'save-status muted');
  status.setAttribute('role', 'status');
  return {
    button, status,
    update() {
      const drafts = entries().filter(app.drafts.has);
      button.disabled = !drafts.some(app.drafts.canSave) || drafts.some((entry) => app.drafts.status(entry) === 'Saving…');
      const next = drafts.map((entry) => app.drafts.status(entry)).find((status) => !['Saved', 'Unsaved'].includes(status))
        ?? (drafts.length ? 'Unsaved' : '');
      if (status.textContent !== next) status.textContent = next;
      status.hidden = !next;
    },
  };
}
