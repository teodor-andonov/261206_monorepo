import { request } from "./transport.js";
import { appBase } from "../local/app-location.js";

const worker = navigator.serviceWorker;
const active = new Map();
const observer = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      const entry = active.get(target);
      void request(target.dataset.thumbnail)
        .then((response) => response.blob())
        .then((blob) => {
          if (active.get(target) !== entry) return;
          entry.url = URL.createObjectURL(blob);
          target.src = entry.url;
        })
        .catch(() => {});
    }
  },
  { rootMargin: "160px" },
);

export function syncThumbnails(host) {
  for (const [img, entry] of active) {
    if (host.contains(img)) continue;
    observer.unobserve(img);
    if (entry.url) URL.revokeObjectURL(entry.url);
    active.delete(img);
  }
  for (const img of host.querySelectorAll("img[data-thumbnail]")) {
    if (active.has(img)) continue;
    active.set(img, {});
    observer.observe(img);
  }
}

export function registerMediaCache() {
  if (import.meta.env.DEV) return;
  const status = document.getElementById("connection-state");
  const workerUrl = new URL("sourcebook-worker.js", document.baseURI).href;
  const ready = () => {
    if (worker.controller?.scriptURL !== workerUrl) return;
    if (status) status.textContent = "Offline ready";
    worker.removeEventListener("controllerchange", ready);
  };
  if (!worker) return;
  if (status) status.textContent = "Preparing offline";
  worker.addEventListener("controllerchange", ready);
  ready();
  void worker
    .register(workerUrl, {
      type: "module",
      scope: appBase,
    })
    .catch((error) => {
      worker.removeEventListener("controllerchange", ready);
      if (status) status.textContent = "Offline setup failed";
      console.warn("Offline setup failed:", error);
    });
}

export async function clearMediaCache() {
  for (const [img, entry] of active) {
    if (entry.url) URL.revokeObjectURL(entry.url);
    img.removeAttribute("src");
    active.set(img, {});
    observer.observe(img);
  }
}
