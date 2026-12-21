import { contentModules, layouts, views } from "./document.js";
import { applyAppearance } from "./spatial.js";

export const verticalFlow = {
  arrange(host) { host.classList.add("vertical-flow"); },
};

export const scrollView = {
  frame(host, paper) {
    if (host.firstElementChild !== paper) host.replaceChildren(paper);
  },
};

export function pageBlocks(root) {
  return root.children.filter(block => block.kind === "container"
    && Number.isFinite(block.width) && Number.isFinite(block.height));
}

export const pagedView = {
  frame(host, paper, runtime, root) {
    const pages = pageBlocks(root);
    const page = pages[Math.min(runtime.page, pages.length - 1)];
    if (page) {
      paper.classList.add("paged-paper");
      for (const node of paper.children) node.classList.toggle("outside-page", node.dataset.blockId !== page.id);
    }
    scrollView.frame(host, paper);
  },
};

export function createPaperRenderer() {
  const mounted = new Map();

  return {
    render(data, mountEditor, embedded = false) {
      const resources = data.resources ?? {};
      const live = new Set();
      const paper = blockNode(data.root, true);
      for (const [id, record] of mounted) {
        if (live.has(id)) continue;
        record.editor?.destroy();
        record.host.remove();
        mounted.delete(id);
      }
      paper.setAttribute("aria-label", data.title);
      return paper;

      function blockNode(block, root, parent, index, geometry) {
        live.add(block.id);
        const type = block.kind === "content" ? "content:" + block.type : "container";
        let entry = mounted.get(block.id);
        if (!entry || entry.type !== type || entry.root !== root) {
          entry?.editor?.destroy();
          entry?.host.remove();
          entry = { type, root, host: document.createElement(root ? "article" : "div") };
          entry.host.dataset.blockId = block.id;
          mounted.set(block.id, entry);
        }
        const { host } = entry;
        const { data: payload, children, ...authored } = block;
        const related = parent && [parent.layout, parent.columns, parent.rows, parent.padding, parent.width, parent.height, index, geometry];
        const key = JSON.stringify([authored, related]);
        let ownGeometry = entry.geometry;
        if (key !== entry.key || block.layout === "freeform") {
          host.className = "";
          host.removeAttribute("style");
          if (root) host.classList.add("paper");
          if (block.kind === "content") host.classList.add("content-block");
          applyAppearance(host, block);
          if (block.z !== undefined) host.style.zIndex = block.z;
          if (block.gap !== undefined) host.style.gap = block.gap + "px";
          ownGeometry = entry.geometry = layouts.get(block.layout)?.arrange(host, block);
          if (parent) {
            const mainAxis = parent.layout === "horizontal-flow" ? "width" : "height";
            if (block[mainAxis] === "fill" && !Number.isFinite(parent[mainAxis]) && parent[mainAxis] !== "fill") {
              host.style[mainAxis] = "fit-content";
            }
            layouts.get(parent.layout).place?.(host, block, index, parent, geometry);
          }
          entry.key = key;
        }

        if (children) {
          const nodes = children.map((child, position) => blockNode(child, false, block, position, ownGeometry));
          let cursor = host.firstElementChild;
          for (const node of nodes) {
            if (node === cursor) cursor = cursor.nextElementSibling;
            else host.insertBefore(node, cursor);
          }
        } else {
          const module = contentModules.get(block.type);
          const signature = JSON.stringify(payload);
          const dependencies = (module?.resources?.(payload) ?? []).map(id => Object.hasOwn(resources, id) && resources[id]);
          const unchanged = entry.signature === signature && entry.module === module && entry.embedded === embedded
            && equalResources(entry.dependencies, dependencies);
          const editorWanted = !!(mountEditor && module?.mountEditor);
          if (editorWanted && entry.editor && entry.module === module) {
            entry.editor.sync(payload);
          } else if (editorWanted || entry.editor || !unchanged) {
            entry.editor?.destroy();
            entry.editor = undefined;
            host.replaceChildren();
            if (editorWanted) {
              entry.editor = mountEditor(host, block, module);
            } else if (module) {
              host.append(module.present(payload, { resources, embedded }));
            } else {
              const placeholder = document.createElement("p");
              placeholder.className = "unsupported";
              placeholder.textContent = "Unsupported content: " + block.type;
              host.append(placeholder);
            }
          }
          Object.assign(entry, { module, embedded, signature, dependencies });
        }
        return host;
      }
    },
    destroy() {
      for (const { editor } of mounted.values()) editor?.destroy();
      mounted.clear();
    },
  };
}

function equalResources(previous = [], current) {
  return previous.length === current.length && current.every((resource, index) =>
    resource?.mime === previous[index]?.mime && resource?.bytes === previous[index]?.bytes);
}

export function renderPaper(data, mountContent, embedded = false) {
  return createPaperRenderer().render(data, mountContent, embedded);
}

export function framePaper(host, paper, data, view, runtime) {
  if (view !== "paged") {
    paper.classList.remove("paged-paper");
    for (const node of paper.children) node.classList.remove("outside-page");
  }
  if (view !== "canvas") paper.style.removeProperty("transform");
  views.get(view).frame(host, paper, runtime, data.root);
}
