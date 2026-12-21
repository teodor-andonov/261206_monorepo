import { extensionOf } from "./files.js";

export function resourceFilename(row) {
  const extension = extensionOf(row.path.split("/").at(-1));
  const name = row.title.trim();
  const stem = extension && name.toLowerCase().endsWith(extension.toLowerCase())
    ? name.slice(0, -extension.length)
    : name;
  const safe = stem.replace(/[\\/<>:"|?*\x00-\x1f]/gu, "_")
    .slice(0, Math.max(1, 239 - extension.length))
    .replace(/[. ]+$/, "") || row.id;
  return (/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(safe)
    ? "_" + safe
    : safe) + extension;
}
