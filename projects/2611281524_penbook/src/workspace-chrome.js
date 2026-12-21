import { createElement, FilePlus, Focus, FolderOpen, PanelLeft, PanelRight, Redo2, Save, Search, Undo2 } from "lucide";

export function installWorkspaceChrome(commands) {
  const icons = {
    new: FilePlus, open: FolderOpen, save: Save, commands: Search, "focus-workspace": Focus,
    undo: Undo2, redo: Redo2, "toggle-blocks": PanelLeft, "toggle-properties": PanelRight,
  };
  const focus = document.getElementById("focus-workspace");
  commands.bind("focus-workspace", focus, () => {
    const active = document.documentElement.toggleAttribute("data-focus-workspace");
    focus.setAttribute("aria-pressed", active);
  });
  focus.setAttribute("aria-pressed", "false");
  for (const [id, icon] of Object.entries(icons)) {
    const button = document.getElementById(id);
    const label = button.firstChild.textContent.trim();
    button.classList.add("icon-button");
    button.setAttribute("aria-label", label);
    button.title ||= label;
    button.replaceChildren(createElement(icon, { "aria-hidden": "true" }));
  }
  for (const panel of document.querySelectorAll(".side-panel")) {
    const grip = document.createElement("div");
    grip.className = "panel-grip";
    grip.setAttribute("role", "separator");
    grip.setAttribute("aria-label", "Resize " + panel.getAttribute("aria-label"));
    grip.setAttribute("aria-orientation", "vertical");
    grip.tabIndex = 0;
    panel.querySelector("header").after(grip);
    const direction = panel.id === "properties" ? -1 : 1;
    function setWidth(width) {
      const size = Math.round(Math.min(420, innerWidth * .42, Math.max(160, width)));
      panel.style.setProperty("--panel-width", size + "px");
      grip.setAttribute("aria-valuenow", size);
    }
    grip.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      const start = event.clientX;
      const width = panel.offsetWidth;
      grip.setPointerCapture(event.pointerId);
      grip.onpointermove = move => setWidth(width + (move.clientX - start) * direction);
      grip.onlostpointercapture = () => { grip.onpointermove = null; };
    });
    grip.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      setWidth(panel.offsetWidth + (event.key === "ArrowLeft" ? -12 : 12) * direction);
    });
  }
}
