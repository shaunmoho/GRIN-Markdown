// SPDX-License-Identifier: GPL-3.0-or-later
// GRIN-Markdown is free software under the GNU GPL v3 or later; see LICENSE.

// Renderer page for the GRIN-Markdown Notepad++ plugin.
//
// The native host (WebView2) talks to this page with JSON web messages:
//   host -> page  { type: "render", text, line | anchor, docBase, theme }
//                 { type: "placeholder", text, theme }   current file is not Markdown
//                 { type: "scroll", line }
//                 { type: "style", theme, gfm, code, mermaid, css }
//                        theme: "light" | "dark"; gfm: false drops github-markdown-css;
//                        code: highlight.js theme ("" = GitHub's); mermaid: Mermaid theme ("" = by theme);
//                        css: URL of the custom stylesheet ("" = none)
//   page -> host  { type: "ready" }
//                 { type: "link", href }            link the page did not handle itself
//                 { type: "gotoLine", line }        double-click in the preview

import { toHtml } from './markdown.js';

const host = window.chrome && window.chrome.webview;
const post = (msg) => host && host.postMessage(msg);

const content = document.getElementById('content');
// Captured before any <base> is inserted: relative URLs later resolve against the document's folder.
const APP_BASE = new URL('.', document.currentScript?.src || location.href).href;
let currentTheme = 'light';
let docBase = '';
let style = { gfm: true, code: '', mermaid: '', css: '' };

// highlight.js themes bundled by build.mjs.
const CODE_THEMES = new Set(['github', 'github-dark', 'github-dark-dimmed', 'vs', 'vs2015', 'xcode', 'intellij-light',
  'atom-one-light', 'atom-one-dark', 'stackoverflow-light', 'stackoverflow-dark', 'a11y-light', 'a11y-dark',
  'tokyo-night-light', 'tokyo-night-dark', 'rose-pine-dawn', 'rose-pine', 'night-owl', 'monokai', 'nord']);
const MERMAID_THEMES = new Set(['default', 'neutral', 'forest', 'dark', 'base']);

// ---------------------------------------------------------------------------
// Mermaid (loaded lazily: it is large and most documents have no diagrams)
// ---------------------------------------------------------------------------

let mermaidLoad = null;
const svgCache = new Map(); // `${theme}\n${font}\n${source}` -> svg markup | { error }
let diagramSeq = 0;

function loadMermaid() {
  if (!mermaidLoad) {
    mermaidLoad = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = new URL('mermaid.min.js', APP_BASE).href;
      s.onload = () => resolve(window.mermaid);
      s.onerror = () => reject(new Error('Could not load mermaid.min.js'));
      document.head.appendChild(s);
    });
  }
  return mermaidLoad;
}

let mermaidConfigKey = null;
async function renderDiagrams(generation) {
  const blocks = [...content.querySelectorAll('.mermaid-block')];
  if (!blocks.length) return;

  // Diagrams follow the configured Mermaid theme and the (possibly custom) body font.
  const theme = MERMAID_THEMES.has(style.mermaid) ? style.mermaid : currentTheme === 'dark' ? 'dark' : 'default';
  const fontFamily = getComputedStyle(content).fontFamily;
  const configKey = `${theme}\n${fontFamily}`;

  // Fill in everything we already have so re-renders don't flicker.
  const pending = [];
  for (const block of blocks) {
    const src = block.querySelector('.mermaid-src').textContent;
    const key = `${configKey}\n${src}`;
    if (svgCache.has(key)) showDiagram(block, svgCache.get(key));
    else pending.push({ block, src, key });
  }
  if (!pending.length) return;

  let mermaid;
  try {
    mermaid = await loadMermaid();
  } catch (e) {
    pending.forEach(({ block }) => showDiagram(block, { error: e.message }));
    return;
  }
  if (mermaidConfigKey !== configKey) {
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme, fontFamily });
    mermaidConfigKey = configKey;
  }

  for (const { block, src, key } of pending) {
    if (generation !== renderGeneration) return; // a newer render superseded us
    const id = `mermaid-diagram-${++diagramSeq}`;
    let result;
    try {
      const { svg } = await mermaid.render(id, src);
      result = svg;
    } catch (e) {
      result = { error: (e && (e.message || e.str)) || String(e) };
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
    }
    if (svgCache.size > 200) svgCache.clear();
    svgCache.set(key, result);
    if (block.isConnected) showDiagram(block, result);
    else {
      // The DOM was replaced while we were rendering; update the equivalent block if it still exists.
      for (const b of content.querySelectorAll('.mermaid-block:not(.rendered)')) {
        if (b.querySelector('.mermaid-src').textContent === src) showDiagram(b, result);
      }
    }
  }
}

function showDiagram(block, result) {
  block.classList.add('rendered');
  let out = block.querySelector('.mermaid-out');
  if (!out) {
    out = document.createElement('div');
    out.className = 'mermaid-out';
    block.appendChild(out);
  }
  if (typeof result === 'string') {
    block.classList.remove('error');
    out.innerHTML = result;
  } else {
    block.classList.add('error');
    out.innerHTML = `<div class="mermaid-error"><strong>Mermaid error</strong><pre></pre></div>`;
    out.querySelector('pre').textContent = result.error;
  }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

let renderGeneration = 0;
let lastLine = 0;

function render(text) {
  const generation = ++renderGeneration;
  content.innerHTML = toHtml(text);
  for (const a of content.querySelectorAll('a[href]')) a.removeAttribute('target');
  markCodeBlocks();
  renderDiagrams(generation);
}

// With a chosen code theme, code blocks take its background and text color too
// (highlight.js themes put those on .hljs); otherwise GitHub's code block colors stay.
function markCodeBlocks() {
  const themed = CODE_THEMES.has(style.code);
  for (const pre of content.querySelectorAll('pre:not(.mermaid-block pre)')) pre.classList.toggle('hljs', themed);
}

// ---------------------------------------------------------------------------
// Scroll sync (editor -> preview)
// ---------------------------------------------------------------------------

function lineElements() {
  return [...content.querySelectorAll('[data-line]')]
    .map((el) => ({ el, line: +el.getAttribute('data-line') }))
    .filter((x) => x.el.offsetParent !== null || x.el === content);
}

function scrollToLine(line) {
  lastLine = line;
  const els = lineElements();
  if (!els.length) return;
  let prev = null, next = null;
  for (const x of els) {
    if (x.line <= line) prev = x;
    else { next = x; break; }
  }
  const top = (el) => el.getBoundingClientRect().top + window.scrollY;
  let y;
  if (!prev) y = 0;
  else if (!next) y = top(prev.el) + (line - prev.line) * 20;
  else {
    const ratio = (line - prev.line) / (next.line - prev.line);
    y = top(prev.el) + (top(next.el) - top(prev.el)) * ratio;
  }
  window.scrollTo({ top: Math.max(0, y - 8), behavior: 'instant' });
}

content.addEventListener('dblclick', (e) => {
  const el = e.target.closest('[data-line]');
  if (el) post({ type: 'gotoLine', line: +el.getAttribute('data-line') });
});

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

function scrollToAnchor(id) {
  const target = document.getElementById(id) || document.getElementsByName(id)[0];
  target?.scrollIntoView();
}

function onLinkClick(e) {
  if (e.type === 'auxclick' && e.button !== 1) return;
  const a = e.target.closest('a[href]');
  if (!a) return;
  const href = a.getAttribute('href');
  e.preventDefault();
  if (href.startsWith('#')) {
    scrollToAnchor(decodeURIComponent(href.slice(1)));
    return;
  }
  post({ type: 'link', href });
}
document.addEventListener('click', onLinkClick);
document.addEventListener('auxclick', onLinkClick);

// ---------------------------------------------------------------------------
// Theme, stylesheets / host messages
// ---------------------------------------------------------------------------

// The built-in stylesheets are imported into cascade layers and the custom one is
// not: unlayered rules always beat layered ones, so a custom `h1 { ... }` overrides
// github-markdown-css's more specific `.markdown-body h1`.
let appliedBase = null;
let appliedCss = null;
const sheets = {}; // slot -> newest element

// Returns true when a stylesheet is being (re)loaded; diagrams are redrawn once it has.
function updateStyles() {
  const code = CODE_THEMES.has(style.code) ? style.code : currentTheme === 'dark' ? 'github-dark' : 'github';
  const app = (name) => new URL(name, APP_BASE).href; // absolute: <base> points at the document's folder
  const base = [
    '@layer gfm, code, app;',
    style.gfm ? `@import url("${app(`github-markdown-${currentTheme}.css`)}") layer(gfm);` : '',
    `@import url("${app(`hljs-${code}.css`)}") layer(code);`,
    `@import url("${app('preview.css')}") layer(app);`,
  ].join('\n');
  let changed = false;
  if (base !== appliedBase) {
    appliedBase = base;
    swapSheet('base', Object.assign(document.createElement('style'), { textContent: base }));
    changed = true;
  }
  if (style.css !== appliedCss) {
    appliedCss = style.css;
    swapSheet('custom', style.css ? Object.assign(document.createElement('link'), { rel: 'stylesheet', href: style.css }) : null);
    changed = true;
  }
  markCodeBlocks();
  return changed;
}

// Keeps the previous sheet of a slot until its replacement has loaded, so switching does not flash unstyled.
function swapSheet(slot, el) {
  sheets[slot] = el;
  const removeOld = () => {
    for (const old of document.querySelectorAll(`[data-sheet="${slot}"]`)) if (old !== el) old.remove();
  };
  if (!el) {
    removeOld();
    return;
  }
  el.dataset.sheet = slot;
  const loaded = () => {
    if (sheets[slot] !== el) return; // superseded; the newer sheet cleans up
    removeOld();
    renderDiagrams(renderGeneration);
    if (lastLine) scrollToLine(lastLine); // fonts and spacing may have moved the synced line
  };
  el.addEventListener('load', loaded);
  el.addEventListener('error', loaded);
  document.head.appendChild(el);
}

function setTheme(theme) {
  theme = theme === 'dark' ? 'dark' : 'light';
  if (theme === currentTheme && document.documentElement.dataset.theme) return false;
  currentTheme = theme;
  document.documentElement.dataset.theme = theme;
  updateStyles();
  return true;
}

function setStyle(msg) {
  style = { gfm: msg.gfm !== false, code: msg.code || '', mermaid: msg.mermaid || '', css: msg.css || '' };
  const theme = msg.theme === 'dark' ? 'dark' : 'light';
  if (theme !== currentTheme) {
    currentTheme = theme;
    document.documentElement.dataset.theme = theme;
  }
  // A Mermaid-only change loads no stylesheet, so redraw the diagrams right away.
  if (!updateStyles()) renderDiagrams(renderGeneration);
}

function setDocBase(base) {
  if (base === docBase) return;
  docBase = base;
  let el = document.querySelector('base');
  if (!el) {
    el = document.createElement('base');
    document.head.prepend(el);
  }
  // Without a document folder, relative URLs resolve against the app itself (and simply 404).
  el.href = base || location.href;
}

let lastText = null;
host?.addEventListener('message', (e) => {
  const msg = e.data;
  if (!msg || typeof msg !== 'object') return;
  switch (msg.type) {
    case 'render': {
      if (msg.theme) setTheme(msg.theme);
      setDocBase(msg.docBase || '');
      if (msg.text !== lastText) {
        lastText = msg.text;
        render(msg.text);
      }
      if (msg.anchor) scrollToAnchor(msg.anchor);
      else if (typeof msg.line === 'number') scrollToLine(msg.line);
      break;
    }
    case 'placeholder':
      setTheme(msg.theme);
      lastText = null;
      content.innerHTML = '';
      content.appendChild(Object.assign(document.createElement('p'), { className: 'placeholder', textContent: msg.text }));
      window.scrollTo(0, 0);
      break;
    case 'scroll':
      scrollToLine(msg.line);
      break;
    case 'style':
      setStyle(msg);
      break;
  }
});

// Images and diagrams change the layout after the first scroll; re-apply it.
content.addEventListener('load', () => scrollToLine(lastLine), true);

setTheme(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
post({ type: 'ready' });

// Standalone use (opened in a normal browser): render the demo text if present.
if (!host) {
  const demo = document.getElementById('demo');
  if (demo) render(demo.textContent);
}
