// Shared static visual rules. No arbitrary CSS declarations from document data.
const px = n => n + "px";
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

function safeColor(value, fallback = "") {
  if (typeof value !== "string") return fallback;
  const s = value.trim();
  return /^(?:#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|[a-z]{1,30}|(?:rgb|rgba|hsl|hsla)\([\d.,%+\- /]+\))$/i.test(s)
    ? s : fallback;
}
function safeBorder(value) {
  if (typeof value !== "string") return "";
  if (value === "none") return value;
  const m = /^(\d+(?:\.\d+)?px) (solid|dashed|dotted|double) (.+)$/.exec(value.trim());
  return m && safeColor(m[3]) ? m[1] + " " + m[2] + " " + safeColor(m[3]) : "";
}

// Compare existing declarations rather than clearing styles on every update.
function applyStyles(element, styles, previous = {}) {
  for (const key of Object.keys(previous)) {
    if (!(key in styles)) element.style[key] = "";
  }
  for (const [key, value] of Object.entries(styles)) {
    if (previous[key] !== value) element.style[key] = value;
  }
  return styles;
}

const presentationCSS = [
  ".pb-stage,.pb-block,.pb-content,.pb-container{box-sizing:border-box}",
  ".pb-block[hidden]{display:none!important}",
  ".pb-block{position:relative;isolation:isolate;min-width:0;min-height:0}",
  ".pb-container{position:relative;isolation:isolate;box-sizing:border-box;min-width:0;min-height:0}",
  ".pb-content{min-width:0;min-height:0;max-width:100%;overflow-wrap:anywhere}",
  ".pb-text{font:15px/1.5 system-ui,sans-serif;color:#252525}",
  ".pb-text h1,.pb-text h2,.pb-text h3,.pb-text h4,.pb-text h5,.pb-text h6{line-height:1.15;margin:.5em 0}",
  ".pb-text p,.pb-text ul,.pb-text ol,.pb-text blockquote,.pb-text pre{margin:.5em 0}",
  ".pb-text>:first-child{margin-top:0}.pb-text>:last-child{margin-bottom:0}",
  ".pb-text ul,.pb-text ol{padding-left:1.5em}.pb-text pre{white-space:pre-wrap}",
  ".pb-text code{font-family:monospace;background:#eeeeee;padding:.08em .2em}",
  ".pb-text a{color:#315b94;text-decoration:underline}",
  ".pb-image{display:flex;flex-direction:column;margin:0;min-width:0;min-height:0;width:100%;height:100%}",
  ".pb-image img{display:block;min-width:0;min-height:0;width:100%;max-width:100%;max-height:100%;flex:1 1 auto}",
  ".pb-image figcaption{flex:none;font:12px/1.4 system-ui,sans-serif;margin-top:4px}",
  ".pb-svg{width:100%;height:100%;min-width:0;min-height:0;display:block}",
  ".pb-svg svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%;overflow:hidden}",
  ".pb-placeholder{font:12px/1.4 system-ui,sans-serif;color:#666;border:1px dashed #aaa;padding:8px;box-sizing:border-box}",
  ".pb-viewport{position:relative;min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain}",
  ".pb-stage{position:relative;width:max-content;min-width:100%;transform-origin:0 0}"
].join("\n");

function placeholder(doc, message) {
  const node = doc.createElement("div");
  node.className = "pb-placeholder";
  node.textContent = message;
  return node;
}

function installStyles(doc) {
  const existing = doc.getElementById("penbook-presentation-style");
  if (existing) return existing;
  const style = doc.createElement("style");
  style.id = "penbook-presentation-style";
  style.textContent = presentationCSS;
  (doc.head || doc.documentElement).append(style);
  return style;
}

export { px, clamp, safeColor, safeBorder, applyStyles, presentationCSS, installStyles, placeholder };
