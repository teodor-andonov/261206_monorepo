import { validateDocument } from "./document.js";
import { renderPaper } from "./presentation.js";
import paperStyles from "./paper.css?raw";

function decodeSource(source) {
  let data;
  try { data = JSON.parse(source); }
  catch { throw new Error("The document source is not valid JSON."); }
  return validateDocument(data);
}

function encodeSource(data) {
  return JSON.stringify(validateDocument(data), null, 2);
}

const json = {
  extension: ".json", mime: "application/json",
  decode: decodeSource,
  encode: data => encodeSource(data) + "\n",
};

const escapes = { "<": "\\u003c", ">": "\\u003e", "&": "\\u0026" };
const assetResolver = 'const r=document.getElementById("document-resources");const a=JSON.parse(r.textContent);for(const i of document.querySelectorAll("img[data-resource]")){const k=i.dataset.resource;if(Object.hasOwn(a,k)){const v=a[k];i.src="data:"+v.mime+";base64,"+v.bytes;}}';
const assetResolverHash = "NcVFnKuue+yHMfZZ/Z1BPHUAEHgClqu6IV+5qLDvn4M=";
const html = {
  extension: ".html", mime: "text/html",
  decode(text) {
    const template = document.createElement("template");
    template.innerHTML = text;
    const sources = template.content.querySelectorAll("script#document-source");
    if (sources.length !== 1 || sources[0].getAttribute("type") !== "application/json") {
      throw new Error("Expected one inert Penbook document-source script.");
    }
    const data = decodeSource(sources[0].textContent);
    const resources = template.content.querySelectorAll("script#document-resources");
    if (resources.length) {
      if (resources.length !== 1 || resources[0].getAttribute("type") !== "application/json"
          || Object.hasOwn(data, "resources")) throw new Error("Invalid HTML resource section.");
      try { data.resources = JSON.parse(resources[0].textContent); }
      catch { throw new Error("The resource section is not valid JSON."); }
    }
    return validateDocument(data);
  },
  encode(data) {
    validateDocument(data);
    const { resources, ...composition } = data;
    const embedded = resources && Object.keys(resources).length > 0;
    const paper = renderPaper(data, undefined, embedded);
    const needsResolver = embedded && paper.querySelector("img[data-resource]");
    const source = encodeSource(composition).replace(/[<>&]/g, character => escapes[character]);
    const title = document.createElement("title");
    title.textContent = data.title;
    return [
      "<!doctype html>",
      "<!-- Penbook v1. Edit only the JSON in script#document-source. Reopen and save in Penbook to refresh the presentation. -->",
      '<html lang="en">',
      "<head>",
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'${needsResolver ? "; script-src 'sha256-" + assetResolverHash + "'" : ""}">`,
      '<script id="document-source" type="application/json">',
      source,
      "</script>",
      title.outerHTML,
      "<style>",
      paperStyles,
      "</style>",
      ...(embedded ? [
        '<script id="document-resources" type="application/json">',
        JSON.stringify(resources).replace(/[<>&]/g, character => escapes[character]),
        "</script>",
      ] : []),
      "</head>",
      '<body class="reader">',
      paper.outerHTML,
      ...(needsResolver ? ["<script>" + assetResolver + "</script>"] : []),
      "</body>",
      "</html>",
      "",
    ].join("\n");
  },
};

export const formats = new Map([["html", html], ["json", json]]);

export function formatForFile(name) {
  const extension = name.slice(name.lastIndexOf(".")).toLowerCase();
  const format = [...formats.values()].find(candidate => candidate.extension === extension);
  if (!format) throw new Error("Choose a Penbook .html or .json file.");
  return format;
}
