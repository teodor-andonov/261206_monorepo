import { escape as e } from "./dom.js";
import { icon } from "./icons.js";

export function webAddress(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    // Invalid shortcut addresses are shown as plain text.
  }
  return "";
}

function siteIcon(link) {
  const favicon = navigator.onLine && webAddress(link.favicon);
  return icon("link") + (favicon ? `<img class="link-favicon" src="${e(favicon)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : "");
}

export function linkIdentity(link) {
  return `<span class="link-identity"><span class="site-icon">${siteIcon(link)}</span><span>${e(link.domain)}</span></span>`;
}

export function linkFallback(link) {
  return `<span class="link-fallback"><span class="site-icon">${siteIcon(link)}</span><span class="link-fallback-text"><span class="link-fallback-domain">${e(link.domain)}</span><span class="link-fallback-title">${e(link.title || link.domain)}</span></span></span>`;
}
