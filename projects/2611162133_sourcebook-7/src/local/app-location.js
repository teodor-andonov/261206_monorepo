export const appBase = new URL("./", document.baseURI).pathname;
export const storageKey = (key) =>
  appBase === "/" ? key : "sourcebook-7:/261116-2133_sourcebook-7-pwa/:" + key;
