import { describeFile } from "../core/file-types.js";
import { normalizeTags, queryRows } from "../core/model.js";
import { rewriteQueryPath } from "../core/query-language.js";
import { writePreset, writeView } from "../core/saved-views.js";
import { groupRows } from "../core/workspace.js";
import {
  component,
  equalBytes,
  extensionOf,
  inside,
  nameOf,
  parentOf,
  Problem,
} from "./files.js";
import { makeDerivatives } from "./previews.js";
import { readPreviewText } from "./preview-text.js";
import { resourceFilename } from "./resource-name.js";
import {
  countersPath,
  finished,
  formatPath,
  idPattern,
  migrateCounters,
  migrateResource,
  preview,
  receiptPath,
  receiptPattern,
  receiptsPath,
  removeEmptyLayoutFolder,
  sidecar,
} from "./library-format.js";
import {
  basicLink,
  linkTitle,
  lookupLink,
  resolveLinkCover,
} from "./link-preview.js";

const settingsPath = "settings/catalog.json";
const markdownLimit = 1024 * 1024;
const isMarkdown = (name) => /\.m(?:d|arkdown)$/i.test(name);

function ensureTagBranch(tags, path) {
  const parts = path.split("/");
  let tag;
  for (let index = 1; index <= parts.length; index++) {
    const branch = parts.slice(0, index).join("/");
    tag = tags.find((item) => item.path.toLowerCase() === branch.toLowerCase());
    if (!tag) {
      tag = { id: crypto.randomUUID(), path: branch };
      tags.push(tag);
    }
  }
  return tag.id;
}
const noteDate = (date) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/London",
    dateStyle: "short",
    timeStyle: "short",
  })
    .format(date)
    .replace(/[-:]/g, "")
    .replace(" ", "-")
    .slice(2);

export class Library {
  constructor(files, info) {
    this.files = files;
    this.info = info;
    this.rows = new Map();
    this.jobs = new Map();
    this.locations = new Map();
    this.folders = new Set();
    this.inbox = [];
    this.ready = new Set();
    this.previewJobs = new Map();
    this.previewFailures = new Set();
    this.previewQueue = Promise.resolve();
    this.coverQueue = Promise.resolve();
    this.queue = Promise.resolve();
  }

  write(operation) {
    const task = this.queue.then(() => {
      const locks = globalThis.navigator?.locks;
      return locks
        ? locks.request("sourcebook:" + this.info.id, operation)
        : operation();
    });
    this.queue = task.catch(() => {});
    return task;
  }

  async open() {
    return this.write(async () => {
      if (this.info.format === 1) {
        this.info = { ...this.info, format: 2 };
        await this.files.writeJSON(formatPath, this.info);
      }
      await migrateCounters(this.files);
      [this.config, this.workspace] = await Promise.all([
        this.files.json(settingsPath, {}),
        this.files.json("settings/workspace.json", {}),
        this.loadIndex(),
        this.readStaging(true),
      ]);
      await this.compactReceipts();
      for (const job of this.jobs.values())
        if (!finished(job) && !job.error && job.phase !== "awaiting-upload")
          await this.execute(job);
      await this.scan(false);
      await this.upgradeResources();
      for (const id of this.locations.keys())
        if (!this.previewReady(id)) this.generate(id);
    });
  }

  async loadIndex() {
    const [rows, previews] = await Promise.all([
      this.files.readEntries("metadata", async (name, handle) => {
        if (
          handle.kind !== "file" ||
          !name.endsWith(".json") ||
          !idPattern.test(name.slice(0, -5))
        )
          return;
        const record = JSON.parse(await (await handle.getFile()).text());
        if (record.id + ".json" === name) return [record.id, record];
      }),
      this.files.readEntries("previews", (name, handle) => {
        if (handle.kind === "file" && name.endsWith(".webp"))
          return name.slice(0, -5);
      }),
    ]);
    this.rows = new Map(rows.filter(Boolean));
    this.ready = new Set(previews.filter((id) => {
      const row = this.rows.get(id);
      return row && row.previewInfo?.revision === row.contentRevision &&
        (!row.url || row.link?.hasCover);
    }));
  }

  async upgradeResources() {
    const legacy = new Set();
    for (const directory of ["previews", "thumbnails"]) {
      try {
        for await (const [name, handle] of this.files.entries(directory)) {
          if (handle.kind !== "file") continue;
          const suffix = directory === "previews" ? ".json" : ".webp";
          const id = name.slice(0, -suffix.length);
          if (name.endsWith(suffix) && idPattern.test(id)) legacy.add(id);
        }
      } catch (error) {
        if (error.name !== "NotFoundError") throw error;
      }
    }
    for (const row of this.rows.values()) {
      if (!legacy.has(row.id) && !Object.hasOwn(row, "originalName")) continue;
      const next = await migrateResource(this.files, row);
      this.rows.set(row.id, next);
      if (next.previewInfo?.revision === next.contentRevision &&
          (!next.url || next.link?.hasCover) && await this.files.file(preview(row.id)))
        this.ready.add(row.id);
    }
    await removeEmptyLayoutFolder(this.files, "thumbnails");
  }

  async *originals(folder = "", directory) {
    const entries = directory
      ? directory.entries()
      : this.files.entries("files");
    for await (const [name, handle] of entries) {
      const path = [folder, name].filter(Boolean).join("/");
      if (handle.kind === "directory") {
        this.folders.add(path);
        yield* this.originals(path, handle);
      } else yield ["files/" + path, handle];
    }
  }

  async scan(refreshInbox = true) {
    const found = new Map();
    const untracked = [];
    const owned = new Set();
    this.folders.clear();
    for (const job of this.jobs.values()) {
      if (finished(job)) continue;
      owned.add(job.source);
      owned.add(job.destination);
    }
    for await (const [path, handle] of this.originals()) {
      const name = nameOf(path);
      const id = name.slice(0, name.length - extensionOf(name).length);
      if (idPattern.test(id)) {
        const matches = found.get(id) ?? [];
        found.set(id, [...matches, path]);
      } else if (!owned.has(path)) untracked.push([path, handle]);
    }
    this.locations = new Map();
    for (const [id, paths] of found) {
      const row = this.rows.get(id);
      if (paths.length !== 1) {
        if (paths.includes(row?.path)) this.locations.set(id, row.path);
        continue;
      }
      const [path] = paths;
      if (row?.path === path) this.locations.set(id, path);
      if (owned.has(path) || row?.path === path) continue;
      if (row) await this.saveRow({ ...row, path, revision: row.revision + 1 });
      else {
        const original = await this.files.file(path);
        if (!original) continue;
        await this.saveRow(this.newRow(id, nameOf(path), path, original));
      }
      this.locations.set(id, path);
    }
    const ids = await this.reserve(untracked.length);
    for (const [index, [path, handle]] of untracked.entries()) {
      const file = await handle.getFile();
      await this.start({
        kind: "adopt",
        resource: ids[index],
        source: path,
        name: file.name,
        folder: parentOf(path).slice(6),
        expected: file.size,
      });
    }
    if (refreshInbox) await this.readStaging();
  }

  async readStaging(includeReceipts = false) {
    const entries = await this.files.readEntries(
      "staging",
      async (name, handle) => {
        if (handle.kind !== "file" || name.endsWith(".part")) return;
        if (!name.endsWith(".job.json"))
          return { item: { name, size: (await handle.getFile()).size } };
        if (!includeReceipts) return;
        const id = name.slice(0, -9);
        if (!receiptPattern.test(id)) return;
        try {
          const job = JSON.parse(await (await handle.getFile()).text());
          if (job?.id === id) return { job };
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
        }
      },
    );
    this.inbox = [];
    for (const entry of entries.filter(Boolean)) {
      if (entry.job) this.jobs.set(entry.job.id, entry.job);
      else this.inbox.push(entry.item);
    }
  }

  settings() {
    return {
      ...this.config,
      ...this.info,
      workspace: this.workspace,
      tagIdentity: Object.fromEntries(
        this.tags().map(({ id, path }) => [path.toLowerCase(), id]),
      ),
    };
  }

  async saveSettings(config) {
    await this.files.writeJSON(settingsPath, config);
    this.config = config;
    return this.settings();
  }

  async changeSettings(body) {
    const next = { ...this.config, ...body };
    if (body.captureFolder === null) delete next.captureFolder;
    if (body.captureFolder)
      await this.files.directory("files/" + body.captureFolder);
    return this.saveSettings(next);
  }

  async view(kind, id, body) {
    let pending = structuredClone(this.config);
    const store = {
      settings: () => pending,
      saveSettings: (config) => {
        pending = config;
      },
      tagId: (path) =>
        this.tags().find((tag) => tag.path.toLowerCase() === path.toLowerCase())
          ?.id,
      directory: (folder) => {
        if (folder && !this.folders.has(folder))
          throw new Problem(404, "Folder unavailable.");
      },
    };
    const result =
      kind === "preset"
        ? writePreset(store, body)
        : writeView(store, id, body, { remove: kind === "remove" });
    await this.saveSettings(pending);
    return kind === "preset" ? this.settings() : result;
  }

  tags() {
    return this.config.tags ?? [];
  }

  tagPaths(row) {
    return row.tagIds
      .map((id) => this.tags().find((tag) => tag.id === id)?.path)
      .filter(Boolean);
  }

  async ensureTags(paths) {
    const tags = this.tags().slice();
    const ids = normalizeTags(paths).map((path) => ensureTagBranch(tags, path));
    if (this.tags().length !== tags.length)
      await this.saveSettings({ ...this.config, tags });
    return ids;
  }

  async changeTag({ path, rename, pinned, before }) {
    if (typeof pinned === "boolean") await this.ensureTags([path]);
    const tags = structuredClone(this.tags());
    const tag = tags.find(
      (item) => item.path.toLowerCase() === path.toLowerCase(),
    );
    if (!tag) throw new Problem(404, "Tag not found.");
    let config = { ...this.config, tags };
    if (typeof pinned === "boolean") tag.pinned = pinned;
    if (rename !== undefined) {
      const [replacement] = normalizeTags([rename]);
      if (
        !replacement ||
        replacement.toLowerCase().startsWith(path.toLowerCase() + "/")
      )
        throw new Problem(400, "Choose a different tag path.");
      const change = (value) =>
        inside(value.toLowerCase(), path.toLowerCase())
          ? replacement + value.slice(path.length)
          : value;
      for (const item of tags) item.path = change(item.path);
      if (
        new Set(tags.map((item) => item.path.toLowerCase())).size !==
        tags.length
      )
        throw new Problem(409, "The destination tag already exists.");
      const parent = parentOf(replacement);
      if (parent) ensureTagBranch(tags, parent);
      config = this.rewriteSettings(config, "tag", change);
    }
    if (before !== undefined) {
      tags.splice(tags.indexOf(tag), 1);
      const at =
        before === null
          ? tags.length
          : tags.findIndex((entry) => entry.path === before);
      tags.splice(at < 0 ? tags.length : at, 0, tag);
    }
    return this.saveSettings(config);
  }

  rewriteSettings(config, field, change, removed) {
    const rewrite = (values) =>
      values?.search
        ? { ...values, search: rewriteQueryPath(values.search, field, change) }
        : values;
    return {
      ...config,
      viewDefault: rewrite(config.viewDefault),
      views: (config.views ?? []).map((view) =>
        view.where?.scope === field
          ? {
              ...view,
              where: { ...view.where, [field]: change(view.where[field]) },
              ...(removed?.(view.where[field]) ? { unavailable: true } : {}),
            }
          : view,
      ),
      viewPresets: Object.fromEntries(
        Object.entries(config.viewPresets ?? {}).flatMap(([key, preset]) => {
          if (field === "folder" && key.startsWith("folder:")) {
            const path = key.slice(7);
            if (removed?.(path)) return [];
            key = "folder:" + change(path);
          }
          return [[key, { ...preset, values: rewrite(preset.values) }]];
        }),
      ),
    };
  }

  presentation(row) {
    const available = this.locations.has(row.id);
    const file = describeFile(nameOf(row.path));
    return {
      key: row.id,
      id: row.id,
      title: row.title,
      name: row.title,
      folder: parentOf(row.path).slice(6),
      source: "files",
      sourceName: "Files",
      type: file.type,
      icon: file.icon,
      extension: file.ext,
      color: file.color,
      available,
      object: true,
      notes: row.notes,
      tags: this.tagPaths(row),
      size: row.size,
      created: row.created,
      modified: row.modified ?? row.created,
      url: row.url,
      revision: row.revision,
      contentRevision: row.contentRevision,
      previewVersion: String(row.contentRevision),
      previewToken: String(this.previewTokens?.get(row.id) ?? ""),
      preview: available && this.ready.has(row.id),
      link: row.link,
      previewStatus:
        this.previewJobs.has(row.id)
          ? "pending"
          : this.previewFailures.has(row.id)
            ? "failed"
            : this.previewReady(row.id)
              ? "ready"
              : "",
      markdown: isMarkdown(row.path) && row.size <= markdownLimit,
    };
  }

  previewReady(id) {
    const row = this.rows.get(id);
    return this.ready.has(id) ||
      Boolean(row?.url && row.previewInfo?.revision === row.contentRevision);
  }

  pendingJobs() {
    return [...this.jobs.values()].filter(
      (job) => !finished(job) && job.phase !== "awaiting-upload",
    );
  }

  activity(ids) {
    return {
      previews:
        ids?.split(",").flatMap((id) => {
          const row = this.rows.get(id);
          return row ? [this.presentation(row)] : [];
        }) ?? [],
      jobs: this.pendingJobs(),
      previewPending: this.previewJobs.size > 0,
    };
  }

  async browse(options) {
    if (options.refresh === "1")
      await this.write(async () => {
        await this.loadIndex();
        await this.scan();
        for (const id of this.locations.keys())
          if (!this.previewReady(id)) this.generate(id);
      });
    const rows = [...this.rows.values()].map((row) => this.presentation(row));
    let results;
    try {
      results = queryRows(rows, {
        ...options,
        recursive: options.recursive === "1",
        desc: options.desc === "1",
        scope: options.scope === "missing" ? "unavailable" : "all",
      });
    } catch (error) {
      throw new Problem(400, error.message);
    }
    const offset = Number(options.offset ?? 0);
    const limit = Number(options.limit ?? Math.max(results.length, 1));
    let end = 0;
    const groups = groupRows(results, options.group, () => "Files").flatMap(
      ({ name, rows }) => {
        const start = end;
        end += rows.length;
        const page = rows.slice(
          Math.max(0, offset - start),
          Math.max(0, offset + limit - start),
        );
        return page.length ? [{ name, rows: page }] : [];
      },
    );
    const order = this.config.folderOrder ?? [];
    const compareFolders = (a, b) => {
      const left = a.split("/");
      const right = b.split("/");
      const index = left.findIndex((part, i) => part !== right[i]);
      if (index < 0 || index >= right.length) return left.length - right.length;
      const rank = (parts) =>
        order.indexOf(parts.slice(0, index + 1).join("/")) + 1 || Infinity;
      return (
        rank(left) - rank(right) || left[index].localeCompare(right[index])
      );
    };
    const folders = [...this.folders].sort(compareFolders).map((path) => ({
      path,
      name: nameOf(path),
      parent: parentOf(path),
      depth: path.split("/").length,
    }));
    const counts = new Map();
    for (const row of rows) {
      const ancestors = new Set();
      for (const name of row.tags) {
        const parts = name.toLowerCase().split("/");
        for (let index = 1; index <= parts.length; index++)
          ancestors.add(parts.slice(0, index).join("/"));
      }
      for (const name of ancestors)
        counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const records = this.tags();
    const tags = [];
    const appendTags = (parent) => {
      for (const tag of records.filter(
        ({ path }) => parentOf(path).toLowerCase() === parent,
      )) {
        tags.push({
          ...tag,
          depth: tag.path.split("/").length - 1,
          count: counts.get(tag.path.toLowerCase()) ?? 0,
        });
        appendTags(tag.path.toLowerCase());
      }
    };
    appendTags("");
    return {
      groups: groups.length ? groups : [{ name: "", rows: [] }],
      next: offset + limit < results.length ? offset + limit : null,
      views: this.config.views ?? [],
      count: results.length,
      missing: rows.filter((row) => !row.available).length,
      folders,
      tags,
      pinnedTags: tags.filter((tag) => tag.pinned).map((tag) => tag.path),
      inbox: this.inbox.filter(
        ({ name }) =>
          !this.pendingJobs().some((job) => job.source === "staging/" + name),
      ),
      jobs: this.pendingJobs(),
      previewPending: this.previewJobs.size > 0,
    };
  }

  async reserve(count) {
    const ids = [];
    while (ids.length < count) {
      const stamp = new Date()
        .toISOString()
        .slice(2, 19)
        .replaceAll("-", "")
        .replaceAll(":", "")
        .replace("T", "-");
      const counters = await this.files.json(countersPath, {});
      let counter = counters[stamp] ?? -1;
      const reserved = [...this.jobs.values()].map((job) => job.resource);
      for (const id of [...this.rows.keys(), ...reserved])
        if (id?.startsWith(stamp + "-"))
          counter = Math.max(counter, Number(id.slice(-4)));
      while (ids.length < count && counter < 9999)
        ids.push(stamp + "-" + String(++counter).padStart(4, "0"));
      counters[stamp] = counter;
      await this.files.writeJSON(countersPath, counters);
      if (ids.length < count)
        await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return ids;
  }

  newRow(id, name, path, file) {
    return {
      id,
      title: name,
      path,
      size: file.size,
      modified: new Date(file.lastModified).toISOString(),
      notes: "",
      tagIds: [],
      revision: 1,
      contentRevision: 1,
      created: new Date().toISOString(),
    };
  }

  async saveRow(row) {
    await this.files.writeJSON(sidecar(row.id), row);
    this.rows.set(row.id, row);
    return row;
  }

  row(id) {
    const row = this.rows.get(id);
    if (!row) throw new Problem(404, "File not found.");
    return row;
  }

  async currentRow(id) {
    const row = await this.files.json(sidecar(id));
    if (row) this.rows.set(id, row);
    else this.rows.delete(id);
    return row;
  }

  async original(id) {
    const file = await this.files.file(this.row(id).path);
    if (!file) throw new Problem(404, "The original is missing.");
    return file;
  }

  async edit(id, { name, notes, tags, revision }) {
    this.row(id);
    const row = await this.currentRow(id);
    if (!row || row.revision !== revision)
      throw new Problem(409, "The file changed. Refresh and try again.");
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 240 ||
      typeof notes !== "string" ||
      notes.length > 64000
    )
      throw new Problem(400, "Invalid file properties.");
    const tagIds =
      tags === undefined ? row.tagIds : await this.ensureTags(tags);
    return this.presentation(
      await this.saveRow({
        ...row,
        title: name.trim(),
        notes,
        tagIds,
        revision: revision + 1,
      }),
    );
  }

  selectionTags(ids) {
    return [...new Set(ids)]
      .filter((id) => this.rows.has(id))
      .map((id) => ({ id, tags: this.tagPaths(this.row(id)) }));
  }

  async bulkTags({ ids, add, remove }) {
    const removals = new Set(
      normalizeTags(remove ?? []).map((tag) => tag.toLowerCase()),
    );
    const results = [];
    for (const id of new Set(ids)) {
      try {
        const row = this.row(id);
        const tags = [
          ...this.tagPaths(row).filter(
            (tag) => !removals.has(tag.toLowerCase()),
          ),
          ...(add ?? []),
        ];
        results.push({
          id,
          previousRevision: row.revision,
          row: await this.edit(id, {
            name: row.title,
            notes: row.notes,
            tags,
            revision: row.revision,
          }),
        });
      } catch (error) {
        results.push({ id, error: error.message });
      }
    }
    return results;
  }

  relinkCandidates(id) {
    this.row(id);
    return [...this.rows.values()]
      .filter(
        (row) =>
          row.id !== id &&
          row.revision === 1 &&
          !row.notes &&
          !row.tagIds.length &&
          this.locations.has(row.id),
      )
      .map((row) => this.presentation(row));
  }

  async relink(id, targetId) {
    const row = this.row(id);
    const target = this.row(targetId);
    if (
      this.locations.has(id) ||
      target.revision !== 1 ||
      target.notes ||
      target.tagIds.length
    )
      throw new Problem(409, "Choose an unedited original to relink.");
    await this.original(targetId);
    return this.start({
      kind: "relink",
      resource: id,
      sourceId: targetId,
      source: target.path,
      folder: parentOf(target.path).slice(6),
      name: row.title,
    });
  }

  async createFolder(parent, name) {
    const path = [parent, component(name)].filter(Boolean).join("/");
    if (this.folders.has(path))
      throw new Problem(409, "That folder already exists.");
    await this.files.directory("files/" + path, true);
    this.folders.add(path);
    return path;
  }

  async inspectFolder(folder) {
    if (!folder) throw new Problem(400, "Choose a folder below Files.");
    const base = "files/" + folder;
    await this.files.directory(base);
    const directories = [];
    const entries = [];
    const collect = async (path) => {
      directories.push(path);
      for await (const [name, handle] of this.files.entries(path)) {
        const child = path + "/" + name;
        if (handle.kind === "directory") await collect(child);
        else {
          const file = await handle.getFile();
          entries.push({
            path: child,
            bytes: file.size,
            modified: file.lastModified,
          });
        }
      }
    };
    await collect(base);
    entries.sort((a, b) => a.path.localeCompare(b.path));
    directories.sort();
    return {
      files: entries.length,
      folders: directories.length - 1,
      token: JSON.stringify({ entries, directories }),
    };
  }

  async changeFolder({ folder, destination, token, before }) {
    if (before !== undefined) {
      const siblings = [...this.folders].filter(
        (path) => parentOf(path) === parentOf(folder) && path !== folder,
      );
      const order = this.config.folderOrder ?? [];
      siblings.sort(
        (a, b) =>
          (order.indexOf(a) + 1 || Infinity) -
          (order.indexOf(b) + 1 || Infinity),
      );
      const at = before === null ? siblings.length : siblings.indexOf(before);
      if (at < 0) throw new Problem(409, "Choose a sibling folder.");
      siblings.splice(at, 0, folder);
      return this.saveSettings({
        ...this.config,
        folderOrder: [
          ...order.filter((path) => !siblings.includes(path)),
          ...siblings,
        ],
      });
    }
    const snapshot = await this.inspectFolder(folder);
    if (destination === undefined && snapshot.token !== token)
      throw new Problem(409, "The folder changed. Review it again.");
    if (destination !== undefined) {
      if (
        !destination ||
        inside(destination.toLowerCase(), folder.toLowerCase()) ||
        [...this.folders].some(
          (path) => path.toLowerCase() === destination.toLowerCase(),
        )
      )
        throw new Problem(409, "Choose a new folder outside this one.");
      const parent = parentOf(destination);
      await this.files.directory(parent ? "files/" + parent : "files");
    }
    const job = await this.start({
      kind: "folder",
      source: "files/" + folder,
      name: folder,
      folder,
      target: destination,
      inventory: JSON.parse(snapshot.token),
    });
    if (job.error) throw new Problem(409, job.error);
  }

  async captureFolder() {
    if (this.config.captureFolder !== undefined)
      return this.config.captureFolder;
    if (!this.folders.has("Inbox")) await this.createFolder("", "Inbox");
    return "Inbox";
  }

  async prepareUploads(drafts) {
    const fresh = [];
    for (const draft of drafts)
      if (!(await this.findJob(draft.id))) fresh.push(draft);
    const ids = await this.reserve(fresh.length);
    for (const [index, draft] of fresh.entries()) {
      const folder =
        draft.managed === false ? draft.folder : await this.captureFolder();
      const name = this.captureName(draft.file.name, draft.unnamedNote);
      await this.saveJob({
        id: draft.id,
        resource: ids[index],
        source: "staging/" + draft.id + ".part",
        name,
        folder,
        expected: draft.file.size,
        kind: "upload",
        phase: "awaiting-upload",
      });
    }
  }

  captureName(name, automatic) {
    if (!automatic) return component(name);
    const stem = noteDate(new Date());
    const occupied = new Set([
      ...[...this.rows.values()].map(resourceFilename),
      ...[...this.jobs.values()].filter((job) => !finished(job)).map((job) => job.name),
    ]);
    let next = stem + ".md";
    for (let suffix = 2; occupied.has(next); suffix++)
      next = stem + "-" + suffix + ".md";
    return next;
  }

  async upload(receipt, options, file, progress) {
    let existing = await this.findJob(receipt);
    if (
      existing?.kind === "upload" &&
      ["awaiting-upload", "intent"].includes(existing.phase) &&
      !existing.destination &&
      /\.url$/i.test(existing.name) &&
      file.name === existing.name.slice(0, -4) + ".link"
    ) {
      existing = await this.saveJob({
        ...existing,
        name: file.name,
        expected: file.size,
        phase: "awaiting-upload",
        error: null,
      });
    }
    if (existing && existing.phase !== "awaiting-upload") return existing;
    if (!existing)
      await this.prepareUploads([
        {
          id: receipt,
          file: { name: options.name, size: file.size },
          folder: options.folder ?? "",
          managed: options.capture === "1",
          unnamedNote: options.note === "1",
        },
      ]);
    const job = await this.job(receipt);
    if (job.expected !== file.size)
      throw new Problem(409, "The import file changed.");
    await this.files.remove(job.source);
    await this.files.write(job.source, file, { fresh: true });
    progress(100);
    const pending = await this.saveJob({
      ...job,
      phase: "intent",
      modified: new Date(file.lastModified).toISOString(),
    });
    return this.execute(pending);
  }

  async importInbox(name, folder) {
    const source = "staging/" + component(name);
    const file = await this.files.file(source);
    if (!file) throw new Problem(404, "The staged file is missing.");
    return this.start({
      kind: "adopt",
      resource: (await this.reserve(1))[0],
      source,
      name,
      folder,
      expected: file.size,
    });
  }

  async batch({ kind, folder, items }) {
    if (!["copy", "move", "delete"].includes(kind))
      throw new Problem(400, "Invalid file operation.");
    const results = [];
    const known = new Map();
    for (const { receipt } of items) {
      const job = await this.findJob(receipt);
      if (job) known.set(receipt, job);
    }
    const ids = await this.reserve(
      kind === "copy" ? items.length - known.size : 0,
    );
    for (const { id, receipt } of items) {
      try {
        if (known.has(receipt) || this.jobs.has(receipt)) {
          results.push({ id, job: known.get(receipt) ?? this.jobs.get(receipt) });
          continue;
        }
        const row = this.row(id);
        if (kind === "move" && parentOf(row.path).slice(6) === folder)
          throw new Problem(409, "This file is already in that folder.");
        const job = await this.start({
          id: receipt,
          kind,
          folder,
          source: row.path,
          sourceId: id,
          resource: kind === "copy" ? ids.shift() : id,
          name: row.title,
        });
        known.set(receipt, job);
        results.push({ id, job });
      } catch (error) {
        results.push({ id, error: error.message });
      }
    }
    return results;
  }

  async compactReceipts() {
    const terminal = [...this.jobs.values()].filter(finished);
    if (!terminal.length) return;
    const saved = await this.files.json(receiptsPath, {});
    for (const { id, kind, phase, resource } of terminal)
      saved[id] = { id, kind, phase, resource };
    await this.files.writeJSON(receiptsPath, saved);
    for (const { id } of terminal) {
      await this.files.remove(receiptPath(id));
      this.jobs.delete(id);
    }
  }

  async saveJob(job) {
    if (!receiptPattern.test(job.id))
      throw new Problem(400, "Invalid operation receipt.");
    // Commit the journal first so compaction can resume after an interruption.
    await this.files.writeJSON(receiptPath(job.id), job);
    this.jobs.set(job.id, job);
    if (finished(job)) await this.compactReceipts();
    return job;
  }

  async start(input) {
    const job = await this.saveJob({
      ...input,
      id: input.id ?? crypto.randomUUID(),
      phase: "intent",
    });
    return this.execute(job);
  }

  async findJob(id) {
    if (!receiptPattern.test(id))
      throw new Problem(400, "Invalid operation receipt.");
    const current = await this.files.json(receiptPath(id));
    const job = current ?? (await this.files.json(receiptsPath, {}))[id];
    if (job && !finished(job)) this.jobs.set(id, job);
    else this.jobs.delete(id);
    return job;
  }

  async job(id) {
    const job = await this.findJob(id);
    if (!job) throw new Problem(404, "Operation not found.");
    return job;
  }

  async cancel(id) {
    const job = await this.job(id);
    if (finished(job)) return job;
    if (
      !["intent", "awaiting-upload"].includes(job.phase) ||
      job.destination ||
      job.kind === "folder" ||
      job.kind === "markdown"
    )
      throw new Problem(409, "Retry this operation to finish its cleanup.");
    if (job.kind === "upload") await this.files.remove(job.source);
    return this.saveJob({ ...job, phase: "cancelled", error: null });
  }

  async cancelAll() {
    const jobs = [];
    for (const job of this.pendingJobs()) {
      try {
        jobs.push(await this.cancel(job.id));
      } catch {
        jobs.push(job);
      }
    }
    return jobs;
  }

  async execute(input) {
    let job = { ...input, error: null };
    try {
      if (finished(job)) return job;
      if (job.kind === "markdown") await this.finishMarkdown(job);
      else if (job.kind === "folder") await this.finishFolder(job);
      else if (job.kind === "delete") await this.finishDelete(job);
      else await this.finishTransfer(job);
      job.phase = "done";
      if (job.source?.startsWith("staging/"))
        this.inbox = this.inbox.filter(
          ({ name }) => name !== nameOf(job.source),
        );
    } catch (error) {
      return this.saveJob({ ...this.jobs.get(job.id), error: error.message });
    }
    await this.saveJob(job);
    if (["upload", "adopt", "copy", "relink", "markdown"].includes(job.kind)) {
      if (job.kind === "relink" || job.kind === "markdown") this.ready.delete(job.resource);
      this.generate(job.resource);
    }
    return job;
  }

  async finishTransfer(job) {
    const old = this.rows.get(job.sourceId);
    const file = await this.files.file(job.source);
    const keepsId = ["move", "relink"].includes(job.kind);
    const extension = extensionOf(
      job.kind === "upload" ? job.name : nameOf(job.source),
    );
    if (extension.toLowerCase() === ".url")
      throw new Problem(
        400,
        "Paste the web address to save it as a .link file.",
      );
    const path =
      job.destination ??
      ["files", job.folder, job.resource + extension].filter(Boolean).join("/");
    const target = await this.files.file(path);
    if (job.phase === "intent") {
      if (!file || (job.expected !== undefined && file.size !== job.expected))
        throw new Problem(409, "The source changed or is missing.");
      if (target) {
        if (!job.destination || !(await equalBytes(file, target)))
          throw new Problem(
            409,
            "The destination is occupied. The source was kept.",
          );
      } else {
        job.destination = path;
        await this.saveJob({ ...job });
        await this.files.write(path, file, { fresh: true });
      }
      if (!(await equalBytes(file, await this.files.file(path))))
        throw new Problem(409, "The copied bytes differ. The source was kept.");
      const base = keepsId
        ? this.row(job.resource)
        : old && job.kind === "copy"
          ? {
              ...this.newRow(job.resource, old.title, path, file),
              modified: old.modified,
              url: old.url,
              link: old.link && { ...old.link, hasCover: false, cover: undefined },
              notes: old.notes,
              tagIds: old.tagIds,
            }
          : this.newRow(job.resource, job.name, path, file);
      if (!keepsId || base.path !== path)
        await this.saveRow({
          ...base,
          path,
          size: file.size,
          modified: job.modified ?? (job.kind === "relink"
            ? new Date(file.lastModified).toISOString()
            : base.modified ?? new Date(file.lastModified).toISOString()),
          revision: keepsId ? base.revision + 1 : base.revision,
          contentRevision:
            job.kind === "relink"
              ? base.contentRevision + 1
              : base.contentRevision,
        });
      this.locations.set(job.resource, path);
      job.phase = "cleanup";
      await this.saveJob({ ...job });
    }
    if (job.kind !== "copy" && file) {
      const source = await this.files.file(job.source);
      if (!(await equalBytes(source, await this.files.file(path))))
        throw new Problem(
          409,
          "The source or destination changed. Both files were kept.",
        );
      await this.files.remove(job.source);
    }
    if (job.kind === "relink") await this.removeRow(job.sourceId);
  }

  async removeRow(id) {
    await this.files.remove(sidecar(id));
    this.rows.delete(id);
    this.locations.delete(id);
    this.ready.delete(id);
    const derivatives = [preview(id), "previews/" + id + ".json", "thumbnails/" + id + ".webp"];
    for await (const [name] of this.files.entries("previews"))
      if (name.startsWith(id + "-p")) derivatives.push("previews/" + name);
    await Promise.all(derivatives.map((path) => this.files.remove(path)));
  }

  async finishDelete(job) {
    if (job.phase === "intent") {
      const file = await this.files.file(job.source);
      job.original = file ? [file.size, file.lastModified] : null;
      job.phase = "cleanup";
      await this.saveJob({ ...job });
    }
    const current = await this.files.file(job.source);
    if (
      current &&
      (current.size !== job.original?.[0] ||
        current.lastModified !== job.original?.[1])
    )
      throw new Problem(409, "The source changed. Confirm deletion again.");
    if (current) await this.files.remove(job.source);
    await this.removeRow(job.resource);
  }

  async finishFolder(job) {
    const { folder, target, inventory } = job;
    const change = (path) =>
      target && inside(path, folder)
        ? target + path.slice(folder.length)
        : path;
    if (target) {
      for (const directory of inventory.directories)
        await this.files.directory("files/" + change(directory.slice(6)), true);
    }
    for (const entry of inventory.entries) {
      const current = await this.files.file(entry.path);
      const path = target ? "files/" + change(entry.path.slice(6)) : null;
      if (
        current &&
        (current.size !== entry.bytes ||
          current.lastModified !== entry.modified)
      )
        throw new Problem(
          409,
          "A file in the folder changed. Review the folder again.",
        );
      if (target && current) {
        const copy = await this.files.file(path);
        if (!copy) await this.files.write(path, current, { fresh: true });
        if (!(await equalBytes(current, await this.files.file(path))))
          throw new Problem(409, "The destination contains a different file.");
      }
      const row = [...this.rows.values()].find(
        (item) => item.path === entry.path,
      );
      if (row && target) {
        await this.saveRow({ ...row, path, revision: row.revision + 1 });
        this.locations.set(row.id, path);
      } else if (row) await this.removeRow(row.id);
      if (current) await this.files.remove(entry.path);
    }
    for (const path of inventory.directories.slice().reverse()) {
      await this.files.remove(path);
      this.folders.delete(path.slice(6));
      if (target) this.folders.add(change(path.slice(6)));
    }
    const config = this.rewriteSettings(
      this.config,
      "folder",
      change,
      target ? undefined : (path) => inside(path, folder),
    );
    if (inside(config.captureFolder, folder)) {
      if (target) config.captureFolder = change(config.captureFolder);
      else delete config.captureFolder;
    }
    config.folderOrder = (config.folderOrder ?? [])
      .filter((path) => target || !inside(path, folder))
      .map(change);
    await this.saveSettings(config);
  }

  async readMarkdown(id) {
    const row = this.row(id);
    const file = await this.original(id);
    if (!isMarkdown(row.path) || file.size > markdownLimit)
      throw new Problem(415, "This Markdown file cannot be edited.");
    const bytes = await file.arrayBuffer();
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new Problem(415, "The file is not UTF-8 Markdown.");
    }
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return {
      text,
      version:
        '"' +
        Array.from(new Uint8Array(digest), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join("") +
        '"',
    };
  }

  async saveMarkdown(id, expected, text) {
    this.row(id);
    if (!(await this.currentRow(id))) throw new Problem(404, "File not found.");
    const { version } = await this.readMarkdown(id);
    if (expected !== version)
      throw new Problem(409, "The original changed. Reload before saving.");
    const data = new Blob([text], { type: "text/markdown" });
    if (data.size > markdownLimit)
      throw new Problem(413, "Markdown is limited to 1 MiB.");
    const row = this.row(id);
    const receipt = crypto.randomUUID();
    const source = "staging/" + receipt + ".part";
    await this.files.write(source, data, { fresh: true });
    const job = await this.start({
      id: receipt,
      kind: "markdown",
      name: row.title,
      resource: id,
      source,
      previous: row.contentRevision,
      expectedVersion: expected,
      backup: "staging/" + receipt + ".backup.part",
    });
    if (job.error) throw new Problem(409, job.error);
    return (await this.readMarkdown(id)).version;
  }

  async finishMarkdown(job) {
    this.row(job.resource);
    const row = await this.currentRow(job.resource);
    if (!row) throw new Problem(404, "File not found.");
    const replacement = await this.files.file(job.source);
    if (row.contentRevision > job.previous) {
      await this.files.remove(job.source);
      if (job.backup) await this.files.remove(job.backup);
      return;
    }
    if (!replacement) throw new Problem(404, "The staged edit is missing.");
    const original = await this.original(row.id);
    const current = await this.readMarkdown(row.id);
    const history = job.backup ?? "revisions/" + row.id + "-" + job.previous + ".original";
    const saved = await this.files.file(history);
    if (current.version === job.expectedVersion) {
      if (!saved) {
        if (!job.backup) await this.files.directory("revisions", true);
        await this.files.write(history, original, { fresh: true });
      }
      else if (!(await equalBytes(original, saved)))
        throw new Problem(409, "The revision path is occupied.");
      await this.files.write(row.path, replacement);
    } else if (!saved || !(await equalBytes(original, replacement))) {
      throw new Problem(409, "The original changed. The draft was kept.");
    }
    await this.saveRow({
      ...row,
      size: replacement.size,
      modified: new Date((await this.original(row.id)).lastModified).toISOString(),
      contentRevision: row.contentRevision + 1,
    });
    await this.files.remove(job.source);
    if (job.backup) await this.files.remove(job.backup);
  }

  generate(id, rebuild = false) {
    if (!this.locations.has(id)) return Promise.resolve();
    const revision = this.row(id).contentRevision;
    const pending = this.previewJobs.get(id);
    if (pending?.revision === revision) {
      if (!rebuild || pending.rebuild) return pending.task;
    }
    this.previewTokens ??= new Map();
    const local = this.previewQueue.then(() => this.buildPreview(id, revision, rebuild));
    this.previewQueue = local.catch(() => {});
    const task = local
      .then(async (link) => {
        if (link && globalThis.navigator?.onLine !== false) {
          const cover = this.coverQueue.then(() => this.buildLinkCover(id, revision, link));
          this.coverQueue = cover.catch(() => {});
          await cover;
        }
        await this.write(async () => {
          const row = await this.currentRow(id);
          if (row?.contentRevision !== revision || !this.previewReady(id)) return;
          await this.files.remove("thumbnails/" + id + ".webp");
          await removeEmptyLayoutFolder(this.files, "thumbnails");
          this.previewFailures.delete(id);
          this.previewTokens.set(id, (this.previewTokens.get(id) ?? 0) + 1);
        });
      })
      .catch((error) => {
        if (this.rows.get(id)?.contentRevision === revision) this.previewFailures.add(id);
        console.warn("Preview generation failed:", error);
      });
    this.previewJobs.set(id, { task, revision, rebuild });
    void task.then(() => {
      if (this.previewJobs.get(id)?.task === task) this.previewJobs.delete(id);
    });
    return task;
  }

  async buildPreview(id, revision, rebuild) {
    const initial = await this.files.json(sidecar(id));
    if (initial?.contentRevision !== revision) return;
    const original = await this.files.file(initial.path);
    if (!original) return;
    const filename = nameOf(initial.path);
    const name = resourceFilename(initial);
    const text = describeFile(filename).type === "link"
      ? await readPreviewText(original, filename)
      : undefined;
    const url = text?.url;
    if (url) {
      const discovered = initial.url !== url;
      if (discovered || initial.previewInfo?.revision !== revision) {
        await this.write(async () => {
          const row = await this.currentRow(id);
          if (row?.contentRevision !== revision) return;
          const details = discovered || !row.link ? basicLink(url, text.title || name) : row.link;
          await this.saveRow({
            ...row,
            url,
            link: discovered || !row.link
              ? details
              : { ...details, cover: undefined, hasCover: false },
            title: discovered && !rebuild && row.title === initial.title
              ? linkTitle(details)
              : row.title,
            revision: row.revision + 1,
            previewInfo: { revision, pages: 1 },
          });
          this.ready.delete(id);
          await this.files.remove(preview(id));
        });
      }
      return { url, lookupTitle: discovered && !rebuild, original, rebuild };
    }

    const result = await makeDerivatives(original, filename, 1, undefined, initial.title);
    await this.write(async () => {
      const row = await this.currentRow(id);
      if (row?.contentRevision !== revision) return;
      if ((row.previewInfo?.pages ?? 1) > 1)
        for await (const [file] of this.files.entries("previews"))
          if (file.startsWith(id + "-p")) await this.files.remove("previews/" + file);
      await this.files.write(preview(id), result.image);
      await this.saveRow({
        ...row,
        url: undefined,
        link: undefined,
        cachedText: undefined,
        previewInfo: { revision, pages: result.pages },
      });
      this.ready.add(id);
    });
  }

  async buildLinkCover(id, revision, { url, lookupTitle, original, rebuild }) {
    const baseline = await this.files.json(sidecar(id));
    if (baseline?.contentRevision !== revision || baseline.url !== url) return;
    const [{ bitmap, cover }, found] = await Promise.all([
      resolveLinkCover(url, rebuild),
      lookupTitle ? lookupLink(url).catch(() => null) : null,
    ]);
    const image = bitmap
      ? (await makeDerivatives(original, nameOf(baseline.path), 1, bitmap)).image
      : undefined;
    await this.write(async () => {
      const row = await this.currentRow(id);
      if (row?.contentRevision !== revision || row.url !== url) return;
      const fetchedTitle = typeof found?.title === "string" && found.title.trim();
      if (!image && !cover && !fetchedTitle && !found?.favicon) return;
      if (image) {
        await this.files.write(preview(id), image);
        this.ready.add(id);
      }
      const link = {
        ...row.link,
        title: fetchedTitle && row.link.title === baseline.link.title ? fetchedTitle : row.link.title,
        favicon: found?.favicon?.startsWith("https://") ? found.favicon : row.link.favicon,
        cover: image ? undefined : cover ?? row.link.cover,
        hasCover: Boolean(image || row.link.hasCover),
      };
      const useFetched = fetchedTitle && row.title === baseline.title &&
        baseline.title === linkTitle(baseline.link);
      await this.saveRow({
        ...row,
        title: useFetched ? linkTitle(link) : row.title,
        link,
        revision: row.revision + 1,
      });
    });
  }

  async rebuildName(id) {
    this.row(id);
    const initial = await this.files.json(sidecar(id));
    if (!initial?.url || !this.locations.has(id))
      throw new Problem(400, "Choose an available web link.");
    if (globalThis.navigator?.onLine === false)
      throw new Problem(503, "Connect to look up the page title.");
    const found = await lookupLink(initial.url).catch(() => null);
    if (typeof found?.title !== "string" || !found.title.trim())
      throw new Problem(502, "Could not look up the page title.");
    await this.write(async () => {
      const row = await this.currentRow(id);
      if (!row || row.url !== initial.url || row.contentRevision !== initial.contentRevision ||
          row.title !== initial.title)
        throw new Problem(409, "The link or name changed during lookup.");
      const link = {
        ...row.link,
        title: found.title.trim(),
        favicon: found.favicon?.startsWith("https://") ? found.favicon : row.link.favicon,
      };
      await this.saveRow({ ...row, title: linkTitle(link), link, revision: row.revision + 1 });
    });
  }

  async media(id, kind, page = 1) {
    let row = this.row(id);
    if (["image", "media", "download"].includes(kind)) return this.original(id);
    if (kind === "text-preview") {
      const original = await this.files.file(row.path);
      return original ? readPreviewText(original, nameOf(row.path)) : row.cachedText ?? {};
    }
    const pending = this.previewJobs.get(id);
    if (pending && !this.ready.has(id)) {
      await pending.task;
      row = this.row(id);
    }
    const pages = row.previewInfo?.revision === row.contentRevision ? row.previewInfo.pages : 1;
    if (!Number.isSafeInteger(page) || page < 1 || page > pages)
      throw new Problem(404, "Preview page unavailable.");
    if (page === 1) return { result: this.ready.has(id) ? await this.files.file(preview(id)) : null, pages };
    const path = "previews/" + id + "-p" + String(page).padStart(4, "0") + ".webp";
    let result = await this.files.file(path);
    if (!result) {
      const derivatives = await makeDerivatives(await this.original(id), nameOf(row.path), page, undefined, row.title);
      await this.write(async () => {
        const current = await this.currentRow(id);
        if (current?.contentRevision !== row.contentRevision)
          throw new Problem(409, "The PDF changed. Reopen the preview.");
        if (!(await this.files.file(path)))
          await this.files.write(path, derivatives.image, { fresh: true });
      });
      result = await this.files.file(path);
    }
    return { result, pages };
  }
}
