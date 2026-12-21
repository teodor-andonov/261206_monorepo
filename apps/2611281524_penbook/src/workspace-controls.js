import { contentBlocks, contentModules } from "./document.js";
import { appPresets, builtInPresets, panelNames, storePreset } from "./presets.js";

const byId = id => document.getElementById(id);
const choices = () => new Map([...builtInPresets, ...appPresets()]);

function setChoices(control, firstLabel) {
  control.replaceChildren(new Option(firstLabel, ""));
  for (const name of choices().keys()) control.add(new Option(name, name));
}

export function bindPresetControls({ current, replace, create, save, capturePage, report, commands }) {
  const newDialog = byId("new-document");
  const settings = byId("presets");
  commands.bind("new", byId("new"), () => {
    setChoices(byId("new-preset"), "Current active preset");
    newDialog.showModal();
    report();
    byId("new-title").select();
  });
  byId("new-document-form").addEventListener("submit", async event => {
    event.preventDefault();
    const title = byId("new-title").value.trim();
    if (!title) return;
    try {
      if (await create(choices().get(byId("new-preset").value) ?? current(), title)) {
        newDialog.close();
        report();
      } else report("Your current document is still open.");
    } catch (error) { report(error.message, true); }
  });

  const containerDefaults = ["width", "height", "gap", "padding"];
  function syncForm() {
    byId("preferred-view").value = current().view;
    byId("preferred-mode").value = current().mode ?? "content";
    for (const key of containerDefaults) byId("new-container-" + key).value = current().newContainer?.[key] ?? "";
    for (const key of panelNames) byId("panel-" + key).checked = current().panels?.[key] !== false;
  }
  for (const key of containerDefaults) {
    const field = byId("new-container-" + key);
    field.addEventListener("change", () => {
      if (!field.checkValidity()) { field.reportValidity(); return; }
      const newContainer = { ...current().newContainer };
      if (field.value === "") delete newContainer[key];
      else newContainer[key] = field.valueAsNumber;
      replace({ ...current(), newContainer });
      syncForm();
    });
  }
  for (const key of panelNames) {
    const label = document.createElement("label");
    const field = document.createElement("input");
    field.type = "checkbox";
    field.id = "panel-" + key;
    label.append(field, " " + ({ hierarchy: "Hierarchy", properties: "Properties", tools: "Module tools", explorer: "Files" })[key]);
    byId("panel-settings").append(label);
    field.addEventListener("change", () => {
      replace({ ...current(), panels: { ...current().panels, [key]: field.checked } });
      syncForm();
    });
  }
  commands.bind("presets", byId("preset-settings"), () => {
    setChoices(byId("load-preset"), "Current settings");
    syncForm();
    settings.showModal();
    report();
  });
  byId("load-preset").addEventListener("change", event => {
    const preset = choices().get(event.target.value);
    if (preset) replace(preset);
    syncForm();
  });
  for (const [field, key] of [["preferred-view", "view"], ["preferred-mode", "mode"]]) {
    byId(field).addEventListener("change", event => {
      replace({ ...current(), [key]: event.target.value });
      syncForm();
    });
  }
  byId("save-app-preset").addEventListener("click", () => {
    const name = byId("app-preset-name").value.trim();
    if (!name || builtInPresets.has(name)) { report("Choose a name distinct from the built-in presets.", true); return; }
    try {
      const preset = structuredClone(current());
      for (const key of ["documentTemplate", "pageTemplate"]) {
        if (preset[key] && contentBlocks(preset[key]).some(block =>
          !contentModules.has(block.type) || contentModules.get(block.type).resources?.(block.data).length)) {
          delete preset[key];
        }
      }
      storePreset(name, preset);
      setChoices(byId("load-preset"), "Current settings");
      report("Saved app preset " + name + ".");
    } catch (error) { report(error.message, true); }
  });
  byId("save-document-preset").addEventListener("click", save);
  byId("capture-page-template").addEventListener("click", capturePage);
  for (const button of document.querySelectorAll("[data-close]")) {
    button.addEventListener("click", () => button.closest("dialog").close());
  }
}

export function createCommands() {
  const entries = new Map();
  function register(id, { run, group, shortcut, label, icon, available = () => true }) {
    const command = {
      run,
      group,
      shortcut,
      label, icon, available,
    };
    entries.set(id, command);
    return command;
  }
  function bind(id, button, run, { label = button.getAttribute("aria-label") ?? button.textContent.trim(), available = () => !button.disabled, ...options } = {}) {
    register(id, { ...options, label, available, run });
    button.addEventListener("click", () => { if (available()) run(); });
  }
  return {
    bind, register,
    clear(group) {
      for (const [id, command] of entries) {
        if (command.group === group) entries.delete(id);
      }
    },
    run(id) {
      const command = entries.get(id);
      if (command?.available()) command.run();
    },
    search(query) {
      return [...entries.entries()].filter(([, command]) => command.available()
        && command.label.toLowerCase().includes(query.trim().toLowerCase()));
    },
  };
}

export function bindCommandPalette(commands) {
  const dialog = byId("command-palette");
  const search = byId("command-search");
  const results = byId("command-results");
  function render() {
    const targets = commands.search(search.value);
    results.replaceChildren(...targets.map(([id, command]) => {
      const result = document.createElement("button");
      result.textContent = command.label;
      if (command.shortcut) {
        const hint = document.createElement("kbd");
        hint.setAttribute("aria-hidden", "true");
        hint.textContent = command.shortcut;
        result.append(hint);
      }
      result.addEventListener("click", () => { dialog.close(); commands.run(id); });
      return result;
    }));
    if (!targets.length) {
      const empty = document.createElement("p");
      empty.textContent = "No available commands match.";
      results.append(empty);
    }
  }
  byId("commands").addEventListener("click", () => {
    search.value = "";
    dialog.showModal();
    render();
    search.focus();
  });
  search.addEventListener("input", render);
  dialog.addEventListener("keydown", event => {
    const buttons = [...results.querySelectorAll("button")];
    const index = buttons.indexOf(document.activeElement);
    if (event.key === "Enter" && event.target === search) buttons[0]?.click();
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    if (event.key === "ArrowDown") buttons[Math.min(index + 1, buttons.length - 1)]?.focus();
    else if (index > 0) buttons[index - 1].focus();
    else search.focus();
  });
}
