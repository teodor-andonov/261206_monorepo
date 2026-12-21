import { contentModules, layouts } from "./document.js";
import { changeStack, cloneBlock, labelBlock, locate, reorderBlocks } from "./blocks.js";
import { convertLayout, freePlacement, sizeModes } from "./spatial.js";

const byId = id => document.getElementById(id);

export function renderComposition({
  root, activeId, selectedIds, select, selectNext, changeDocument, report, commands, insert, place, move, arrange,
}) {
  const entry = locate(root, activeId) ?? locate(root, root.id);
  const tree = byId("hierarchy");
  const fields = byId("fields");
  const toolbar = byId("composition-tools");
  const focused = document.activeElement;
  const focusKey = focused.dataset.control;
  const focusedInProperties = fields.contains(focused);
  const focusedInToolbar = toolbar.contains(focused);
  const rows = new Map([...tree.children].map(button => [button.dataset.treeId, button]));
  let position = 0;
  commands.clear("composition");
  fields.replaceChildren();
  toolbar.replaceChildren();
  function addTree(block, depth = 0) {
    let button = rows.get(block.id);
    if (!button) {
      button = document.createElement("button");
      button.dataset.treeId = block.id;
    }
    rows.delete(block.id);
    button.textContent = labelBlock(block, contentModules);
    button.title = button.textContent;
    button.style.paddingInlineStart = (8 + Math.min(7, depth) * 12) + "px";
    button.toggleAttribute("data-container", !!block.children);
    button.setAttribute("aria-current", selectedIds.includes(block.id));
    button.onclick = event => {
      select(block.id, event.shiftKey);
    };
    button.draggable = depth > 0;
    button.ondragstart = event => {
      event.dataTransfer.setData("application/x-penbook-tree", block.id);
      event.dataTransfer.effectAllowed = "move";
    };
    button.ondragover = event => {
      if (!event.dataTransfer.types.includes("application/x-penbook-tree")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      button.dataset.dropTarget = block.children && !event.shiftKey ? "inside" : "before";
    };
    button.ondragleave = () => { delete button.dataset.dropTarget; };
    button.ondrop = event => {
      const id = event.dataTransfer.getData("application/x-penbook-tree");
      if (!id) return;
      event.preventDefault();
      const inside = button.dataset.dropTarget === "inside";
      delete button.dataset.dropTarget;
      if (id === block.id) return;
      const parent = locate(root, block.id).parent;
      if (inside || parent) move(selectedIds.includes(id) ? selectedIds : [id],
        inside ? block.id : parent.id, inside ? undefined : block.id);
    };
    if (tree.children[position] !== button) tree.insertBefore(button, tree.children[position] ?? null);
    position += 1;
    for (const child of block.children ?? []) addTree(child, depth + 1);
  }
  addTree(root);
  for (const button of rows.values()) button.remove();

  function edit(change) {
    changeDocument(data => change(locate(data.root, entry.block.id), data));
  }
  let group;
  function startGroup(label) {
    group = document.createElement("fieldset");
    group.className = "property-group";
    const heading = document.createElement("legend");
    heading.textContent = label;
    group.append(heading);
    fields.append(group);
  }
  function field(label, value, write, options, fullWidth = false) {
    const wrapper = document.createElement("label");
    wrapper.classList.toggle("full-width", fullWidth);
    wrapper.textContent = label;
    const control = document.createElement(options ? "select" : "input");
    control.dataset.control = label;
    control.setAttribute("aria-label", label);
    for (const option of options ?? []) control.add(new Option(option.label ?? option, option.value ?? option));
    control.value = value ?? "";
    control.addEventListener("change", () => {
      edit(selection => write(selection, control.value));
      if (control.isConnected) control.value = value ?? "";
    });
    wrapper.append(control);
    group.append(wrapper);
    return control;
  }
  function number(label, key) {
    field(label, entry.block[key], ({ block }, value) => {
      if (value === "") delete block[key];
      else block[key] = Number(value);
    }).type = "number";
  }
  function action(label, run, host = group) {
    const button = document.createElement("button");
    button.textContent = label;
    button.dataset.control = label;
    commands.bind("compose:" + label, button, run, { group: "composition", available: () => true });
    host.append(button);
    return button;
  }

  const insertType = document.createElement("select");
  insertType.dataset.control = "Block to add";
  insertType.setAttribute("aria-label", "Block to add");
  for (const [type, module] of contentModules) {
    if (module.create) insertType.add(new Option(module.label, type));
  }
  for (const layout of layouts.keys()) insertType.add(new Option(layout + " container", "container:" + layout));
  toolbar.append(insertType);
  action("Add block", () => insert(insertType.value), toolbar).classList.add("primary");
  const target = entry.block.children ? entry.block : entry.parent;
  if (target.layout === "freeform" || entry.parent?.layout === "freeform") {
    action("Place on canvas", () => place(insertType.value), toolbar);
  }
  if (entry.parent?.layout.endsWith("flow") && !entry.block.children) {
    action("Insert before", () => insert(insertType.value, { before: entry.block.id }), toolbar);
  }
  if (entry.parent?.layout === "freeform" && selectedIds.length > 1) {
    for (const label of ["Align left", "Align centers", "Align right", "Align top", "Align middles", "Align bottom",
      "Distribute horizontally", "Distribute vertically", "Group blocks"]) {
      commands.register("compose:" + label, { label, group: "composition", run: () => arrange(label) });
    }
    const alignment = document.createElement("select");
    alignment.setAttribute("aria-label", "Align, distribute or group");
    alignment.append(new Option("Arrange…", ""));
    for (const label of ["Align left", "Align centers", "Align right", "Align top", "Align middles", "Align bottom",
      "Distribute horizontally", "Distribute vertically", "Group blocks"]) alignment.add(new Option(label));
    alignment.onchange = () => { if (alignment.value) arrange(alignment.value); };
    toolbar.append(alignment);
  }

  startGroup("Block");
  field("Block name", entry.block.label, ({ block }, value) => { block.label = value; }, undefined, true);
  for (const [axis, label] of [["width", "Width"], ["height", "Height"]]) {
    const value = entry.block[axis];
    field(label + " mode", Number.isFinite(value) ? "fixed" : value ?? "auto", ({ block }, option) => {
      block[axis] = option === "fixed" ? (axis === "width" ? 680 : 420) : option;
    }, ["fixed", ...sizeModes]);
    if (Number.isFinite(value)) number(label, axis);
  }
  if (entry.block.children) {
    startGroup("Layout");
    field("Layout", entry.block.layout, ({ block }, next) => {
      if (block.layout !== next) {
        convertLayout(block, next);
        requestAnimationFrame(() => report(next === "grid"
          ? "Placed blocks row by row in reading order." : "Layout changed. Reading order is unchanged."));
      }
    }, [...layouts.keys()], true);
    number("Gap", "gap");
    number("Padding", "padding");
    field("Alignment", entry.block.align, ({ block }, value) => {
      if (!value) delete block.align;
      else block.align = value;
    }, [{ value: "", label: "Default" }, "start", "center", "end", "stretch"]);
    field("Clipping", entry.block.clip ? "clip" : "visible", ({ block }, value) => {
      block.clip = value === "clip";
    }, ["visible", "clip"]);
    if (entry.block.layout === "grid") {
      number("Columns", "columns");
      number("Rows", "rows");
    }
  }
  if (entry.parent?.layout === "freeform") {
    startGroup("Placement");
    for (const [key, label] of [["x", "X"], ["y", "Y"], ["width", "Placed width"], ["height", "Placed height"], ["rotation", "Rotation"]]) {
      field(label, freePlacement(entry.block, entry.index)[key], ({ block, index }, value) => {
        if (value === "") return;
        const placement = { ...freePlacement(block, index), [key]: Number(value) };
        block.placement ??= {};
        block.placement.free = placement;
      }).type = "number";
    }
  }
  if (entry.parent?.layout === "grid") {
    startGroup("Grid placement");
    const grid = entry.block.placement?.grid;
    for (const [key, label] of [["column", "Column"], ["row", "Row"], ["columns", "Column span"], ["rows", "Row span"]]) {
      field(label, grid?.[key], ({ block, parent, index }, value) => {
        if (value === "") { if (block.placement) delete block.placement.grid; return; }
        const columns = parent.columns ?? 2;
        block.placement ??= {};
        block.placement.grid ??= { column: index % columns + 1,
          row: Math.min(Math.floor(index / columns) + 1, parent.rows ?? 2), columns: 1, rows: 1 };
        block.placement.grid[key] = Number(value);
      }).type = "number";
    }
  }
  if (entry.block.children) {
    startGroup("Appearance");
    for (const [key, label] of [["background", "Background"], ["border", "Border"]]) {
      field(label + " color", entry.block[key], ({ block }, value) => {
        if (value === "") delete block[key];
        else block[key] = value;
      }).placeholder = "Default";
    }
  }
  const properties = contentModules.get(entry.block.type)?.properties ?? [];
  if (properties.length) {
    startGroup("Content");
    for (const property of properties) {
      field(property.label, entry.block.data[property.key],
        ({ block }, value) => { block.data[property.key] = value; }, property.options, true);
    }
  }
  if (entry.parent) {
    startGroup("Order and nesting");
    if (["grid", "freeform"].includes(entry.parent.layout)) {
      action("Bring forward", () => edit(selection => changeStack(selection, 1)));
      action("Send backward", () => edit(selection => changeStack(selection, -1)));
    }
    for (const [label, direction] of [["Earlier in reading order", -1], ["Later in reading order", 1]]) {
      action(label, () => edit(({ parent }) => reorderBlocks(parent, selectedIds, direction)));
    }
    action("Duplicate", () => edit(({ parent }) => {
      const selection = parent.children.filter(block => selectedIds.includes(block.id));
      const copies = selection.map(cloneBlock);
      parent.children.splice(parent.children.indexOf(selection.at(-1)) + 1, 0, ...copies);
      selectNext(copies.map(block => block.id));
    }), toolbar);
    action("Delete", () => edit(({ parent }) => {
      parent.children = parent.children.filter(block => !selectedIds.includes(block.id));
      selectNext([parent.id]);
    }), toolbar);
    const targets = [];
    function gather(block) {
      if (!block.children || selectedIds.includes(block.id)) return;
      if (block.id !== entry.parent.id) targets.push(block);
      block.children.forEach(gather);
    }
    gather(root);
    if (targets.length) {
      const target = document.createElement("select");
      target.className = "full-width";
      target.dataset.control = "Destination container";
      target.setAttribute("aria-label", "Destination container");
      for (const block of targets) target.add(new Option(labelBlock(block, contentModules), block.id));
      group.append(target);
      action("Move into container", () => move(selectedIds, target.value)).classList.add("full-width");
    }
  }

  if (focusKey && (focusedInProperties || focusedInToolbar)) {
    const host = focusedInProperties ? fields : toolbar;
    const control = [...host.querySelectorAll("[data-control]")].find(node => node.dataset.control === focusKey);
    if (control) control.focus({ preventScroll: true });
    else (focusedInToolbar ? toolbar.querySelector("button")
      : [...tree.children].find(node => node.dataset.treeId === activeId))?.focus({ preventScroll: true });
  } else if (tree.contains(focused) && focused !== document.activeElement) {
    focused.focus({ preventScroll: true });
  }
}
