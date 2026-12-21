import { describeFile } from "../core/file-types.js";
import { nameOf } from "./files.js";
import { basicLink } from "./link-preview.js";
import { linkAddress } from "./preview-text.js";

export const idPattern = /^\d{6}-\d{6}-\d{4}$/;
export const receiptPattern = /^[\da-f-]{36}$/i;
export const formatPath = "settings/library.json";
export const countersPath = "settings/id-counters.json";
export const receiptsPath = "settings/operation-receipts.json";
export const receiptPath = (id) => "staging/" + id + ".job.json";
export const sidecar = (id) => "metadata/" + id + ".json";
export const preview = (id) => "previews/" + id + ".webp";
export const finished = (job) => ["done", "cancelled"].includes(job.phase);

export async function migrateCounters(files) {
  const legacy = await files.readEntries("settings", async (name, handle) => {
    const date = /^id-counters-(\d{6})\.json$/.exec(name)?.[1];
    if (!date || handle.kind !== "file") return;
    try {
      const counters = JSON.parse(await (await handle.getFile()).text());
      if (counters && typeof counters === "object" && !Array.isArray(counters) &&
          Object.entries(counters).every(
        ([time, count]) => /^\d{6}$/.test(time) && Number.isInteger(count) &&
          count >= 0 && count <= 9999,
      )) return { date, name, counters };
    } catch {
      // Leave unrecognized settings files alone.
    }
  });
  const recognized = legacy.filter(Boolean);
  if (!recognized.length) return;
  const counters = await files.json(countersPath, {});
  for (const { date, counters: daily } of recognized)
    for (const [time, count] of Object.entries(daily)) {
      const stamp = date + "-" + time;
      counters[stamp] = Math.max(counters[stamp] ?? -1, count);
    }
  await files.writeJSON(countersPath, counters);
  for (const { name } of recognized) await files.remove("settings/" + name);
}

export async function migrateResource(files, row) {
  const legacyPath = "previews/" + row.id + ".json";
  const legacyThumbnail = "thumbnails/" + row.id + ".webp";
  const original = await files.file(row.path);
  const legacy = await files.json(legacyPath).catch((error) => {
    if (error instanceof SyntaxError) return null;
    throw error;
  });
  const thumbnail = await files.file(legacyThumbnail);
  let hasPreview = Boolean(await files.file(preview(row.id)));
  const fromLegacy = legacy?.revision === row.contentRevision;
  const { originalName, ...next } = row;
  if (originalName !== undefined || next.modified === undefined) {
    next.modified = original ? new Date(original.lastModified).toISOString() : row.created;
  }
  if (!next.url && describeFile(nameOf(row.path)).type === "link") {
    const url = linkAddress(row.link?.url ?? legacy?.url);
    if (url) {
      next.url = url;
      const details = { ...row.link };
      delete details.url;
      delete details.automaticTitle;
      // Some Sourcebook 5 previews stored the title inside a JSON string.
      if (details.title?.startsWith("{")) {
        try {
          const value = JSON.parse(details.title);
          if (typeof value.title === "string" && typeof value.card === "boolean")
            details.title = value.title.trim();
        } catch {
          // A literal title can also start with a brace.
        }
      }
      const fallback = basicLink(url, originalName ?? row.title);
      next.link = { ...fallback, ...details, title: details.title || fallback.title };
    }
  }
  if (fromLegacy && !next.previewInfo && (hasPreview || (!original && thumbnail))) {
    if (!hasPreview) {
      await files.write(preview(row.id), thumbnail, { fresh: true });
      hasPreview = true;
    }
    next.previewInfo = { revision: row.contentRevision, pages: legacy.pages ?? 1 };
  }
  if (fromLegacy && !original && typeof legacy.text === "string" && !next.cachedText)
    next.cachedText = { text: legacy.text, truncated: Boolean(legacy.truncated) };
  if (JSON.stringify(row) !== JSON.stringify(next)) await files.writeJSON(sidecar(row.id), next);
  if (fromLegacy || (legacy?.revision && original)) await files.remove(legacyPath);
  if (thumbnail && ((hasPreview && next.previewInfo?.revision === row.contentRevision) ||
      (next.url && original)))
    await files.remove(legacyThumbnail);
  return next;
}

export async function removeEmptyLayoutFolder(files, path) {
  try {
    await files.remove(path);
  } catch (error) {
    if (error.name !== "InvalidModificationError") throw error;
  }
}
