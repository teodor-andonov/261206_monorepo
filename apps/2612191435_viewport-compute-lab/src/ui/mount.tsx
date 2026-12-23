import type {ReactNode} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {flushSync} from 'react-dom';
const roots=new WeakMap<HTMLElement,Root>();
// One root per stable panel/host, never one per control. Computation and WebGL/CodeMirror remain independent.
export function renderRegion(host:HTMLElement,node:ReactNode){let r=roots.get(host);if(!r){r=createRoot(host);roots.set(host,r)}flushSync(()=>r!.render(node))}
