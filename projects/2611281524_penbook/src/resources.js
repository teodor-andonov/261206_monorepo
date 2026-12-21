export const imageTypes = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "image/bmp"]);

export function validateResources(resources, verified = {}) {
  for (const [id, resource] of Object.entries(resources)) {
    const previous = Object.hasOwn(verified, id) && verified[id];
    if (previous && resource?.mime === previous.mime && resource.bytes === previous.bytes) continue;
    const bytes = resource?.bytes;
    if (!resource || !imageTypes.has(resource.mime) || typeof bytes !== "string" || !bytes.length
        || bytes.length % 4 !== 0 || /[^a-z\d+/]/i.test(bytes.replace(/={1,2}$/, ""))) {
      throw new Error("Invalid embedded image resource.");
    }
  }
}
