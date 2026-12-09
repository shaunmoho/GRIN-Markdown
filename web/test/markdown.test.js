// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { toHtml } from '../src/markdown.js';

// Parse the sanitized HTML the way the preview page does (content.innerHTML = ...).
// jsdom replaces the global URL, so resolve test files with node:path.
const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, rel), 'utf8');

const dom = (markdown) => {
  const el = document.createElement('article');
  el.innerHTML = toHtml(markdown);
  return el;
};

describe('GitHub Flavored Markdown', () => {
  it('renders the showcase fixture unchanged', () => {
    const text = read('fixtures/showcase.md');
    expect(toHtml(text)).toMatchSnapshot();
  });

  it('renders tables with alignment', () => {
    const el = dom('| a | b |\n| :- | -: |\n| 1 | 2 |');
    expect(el.querySelector('th').getAttribute('style')).toBe('text-align:left');
    expect(el.querySelectorAll('td')[1].getAttribute('style')).toBe('text-align:right');
  });

  it('renders strikethrough, autolinks and emoji', () => {
    const el = dom('~~gone~~ https://example.com :rocket:');
    expect(el.querySelector('s').textContent).toBe('gone');
    expect(el.querySelector('a').getAttribute('href')).toBe('https://example.com');
    expect(el.textContent).toContain('🚀');
  });

  it('renders task lists as disabled checkboxes', () => {
    const boxes = dom('- [x] done\n- [ ] todo').querySelectorAll('input[type=checkbox]');
    expect(boxes).toHaveLength(2);
    expect(boxes[0].checked).toBe(true);
    expect(boxes[1].checked).toBe(false);
    for (const box of boxes) expect(box.disabled).toBe(true);
  });

  it('renders footnotes', () => {
    const el = dom('Text.[^1]\n\n[^1]: Note.');
    expect(el.querySelector('sup.footnote-ref a')).not.toBeNull();
    expect(el.querySelector('section.footnotes').textContent).toContain('Note.');
  });

  it('highlights known code languages and escapes unknown ones', () => {
    expect(dom('```js\nconst x = 1;\n```').querySelector('code .hljs-keyword').textContent).toBe('const');
    const plain = dom('```nosuchlang\n<b>x</b>\n```').querySelector('code');
    expect(plain.querySelector('b')).toBeNull();
    expect(plain.textContent).toBe('<b>x</b>\n');
  });
});

describe('GitHub-style heading ids', () => {
  it('slugs headings like GitHub, numbering duplicates', () => {
    const ids = [...dom('# Hello World!\n## Hello World!\n### `code` & more').querySelectorAll('h1,h2,h3')].map((h) => h.id);
    expect(ids).toEqual(['hello-world', 'hello-world-1', 'code--more']);
  });
});

describe('GitHub alerts', () => {
  it.each(['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'])('renders [!%s]', (kind) => {
    const el = dom(`> [!${kind}]\n> Body text.`);
    const alert = el.querySelector(`div.markdown-alert.markdown-alert-${kind.toLowerCase()}`);
    expect(alert).not.toBeNull();
    expect(el.querySelector('blockquote')).toBeNull();
    expect(alert.querySelector('.markdown-alert-title').textContent).toBe(kind[0] + kind.slice(1).toLowerCase());
    expect(alert.textContent).toContain('Body text.');
    expect(alert.textContent).not.toContain('[!');
  });

  it('leaves ordinary blockquotes alone', () => {
    const el = dom('> Just a quote [!NOTE]');
    expect(el.querySelector('blockquote')).not.toBeNull();
    expect(el.querySelector('.markdown-alert')).toBeNull();
  });
});

describe('front matter', () => {
  it('shows YAML front matter as a table', () => {
    const rows = dom('---\ntitle: Hi\nauthor: Me\n---\n# Body').querySelectorAll('table.front-matter tr');
    expect([...rows].map((r) => r.textContent)).toEqual(['titleHi', 'authorMe']);
  });

  it('keeps data-line pointing at the source line after the front matter', () => {
    const h1 = dom('---\ntitle: Hi\n---\n\n# Body').querySelector('h1');
    expect(h1.getAttribute('data-line')).toBe('4');
  });

  it('escapes HTML in front matter values', () => {
    const el = dom('---\ntitle: <img src=x onerror=alert(1)>\n---\n');
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('table.front-matter').textContent).toContain('<img');
  });
});

describe('scroll sync', () => {
  it('tags blocks with their 0-based source line', () => {
    const lines = [...dom('# A\n\npara\n\n- item').querySelectorAll('[data-line]')].map((e) => [e.tagName, e.getAttribute('data-line')]);
    expect(lines).toEqual(expect.arrayContaining([['H1', '0'], ['P', '2'], ['UL', '4']]));
  });
});

describe('Mermaid blocks', () => {
  it('keeps the diagram source as escaped text for the lazy renderer', () => {
    const block = dom('```mermaid\ngraph TD\n  A["</pre><script>alert(1)</script>"] --> B\n```').querySelector('.mermaid-block');
    expect(block.getAttribute('data-line')).toBe('0');
    expect(block.querySelector('script')).toBeNull();
    expect(block.querySelector('pre.mermaid-src').textContent).toContain('<script>alert(1)</script>');
  });
});

// The preview renders whatever Markdown file is open, so its HTML must never run script.
describe('sanitizing', () => {
  const noScript = (el) => {
    expect(el.querySelector('script, iframe, object, embed, style, form, base, meta')).toBeNull();
    for (const node of el.querySelectorAll('*')) {
      for (const attr of node.attributes) {
        expect(attr.name, `${node.tagName} has ${attr.name}`).not.toMatch(/^on/i);
        if (['href', 'src', 'xlink:href', 'action', 'formaction'].includes(attr.name)) {
          expect(attr.value.replace(/[\s\0]/g, '').toLowerCase()).not.toMatch(/^(javascript|vbscript|data:text\/html)/);
        }
      }
    }
  };

  it.each([
    ['script tag', '<script>alert(1)</script>'],
    ['event handler', '<img src="x.png" onerror="alert(1)">'],
    ['svg onload', '<svg onload="alert(1)"><circle r="1"/></svg>'],
    ['javascript: link (HTML)', '<a href="javascript:alert(1)">x</a>'],
    ['javascript: link (Markdown)', '[x](javascript:alert(1))'],
    ['obfuscated javascript: link', '[x](JaVaScRiPt&#x3A;alert(1))'],
    ['vbscript: link', '<a href="vbscript:msgbox(1)">x</a>'],
    ['data: HTML link', '<a href="data:text/html,<script>alert(1)</script>">x</a>'],
    ['iframe', '<iframe src="https://example.com"></iframe>'],
    ['object/embed', '<object data="x.swf"></object><embed src="x.swf">'],
    ['style tag', '<style>body { display: none }</style>'],
    ['form', '<form action="https://example.com"><button formaction="javascript:alert(1)">go</button></form>'],
    ['base tag', '<base href="https://evil.example/">'],
    ['meta refresh', '<meta http-equiv="refresh" content="0;url=https://evil.example/">'],
    ['svg use xlink', '<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>'],
    ['math mutation', '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>'],
    ['HTML inside a heading', '# <img src=x onerror=alert(1)>'],
    ['HTML inside an alert', '> [!NOTE]\n> <img src=x onerror=alert(1)>'],
  ])('strips %s', (_, markdown) => {
    noScript(dom(markdown));
  });

  it('keeps safe raw HTML', () => {
    const el = dom('<details><summary>More</summary>\n\n*inside*\n\n</details>\n\n<kbd>Ctrl</kbd> <img src="img/a.png" alt="a">');
    expect(el.querySelector('details summary').textContent).toBe('More');
    expect(el.querySelector('details em').textContent).toBe('inside');
    expect(el.querySelector('kbd')).not.toBeNull();
    expect(el.querySelector('img').getAttribute('src')).toBe('img/a.png');
  });

  it('keeps relative, anchor and web links', () => {
    const hrefs = [...dom('[a](other.md#x) [b](#top) [c](https://example.com) [d](mailto:a@example.com)').querySelectorAll('a')]
      .map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['other.md#x', '#top', 'https://example.com', 'mailto:a@example.com']);
  });
});

describe('the project README', () => {
  it('renders safely', () => {
    const readme = read('../../README.md');
    const el = dom(readme);
    expect(el.querySelector('h1').id).toBe('grin-markdown');
    expect(el.querySelectorAll('.markdown-alert').length).toBeGreaterThan(0);
    expect(el.querySelector('script')).toBeNull();
  });
});
