import { describeFile } from "../core/file-types.js";

const textLimit = 128 * 1024;

export function linkAddress(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    // Unrecognized shortcuts use the plain text preview.
  }
}

export async function readPreviewText(file, name) {
  const { type } = describeFile(name);
  if (!["text", "code", "html", "link"].includes(type)) return {};
  const limit = type === "link" ? 8192 : textLimit;
  const text = await file.slice(0, limit).text();
  if (text.includes("\0")) return {};
  if (type === "link" && file.size <= limit) {
    const trimmed = text.trim();
    const url = linkAddress(
      /^\s*URL\s*=\s*(.+)$/im.exec(text)?.[1]?.trim() ||
      /^<(https?:\/\/[^<>\s]+)>$/i.exec(trimmed)?.[1] ||
      trimmed,
    );
    if (url) return { url, title: /^\s*TITLE\s*=\s*(.+)$/im.exec(text)?.[1]?.trim() };
  }
  return { text, truncated: file.size > limit };
}
