// Reads a book file in the browser: EPUB (a zip of web pages) or a saved web page (.html). No outside library.
async function unzip(buf) {
  const v = new DataView(buf), files = new Map(); let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e -= 1;
  if (e < 0) throw new Error('This is not an EPUB file.');
  let p = v.getUint32(e + 16, true); const dec = new TextDecoder();
  for (let i = v.getUint16(e + 10, true); i > 0; i -= 1) {
    const size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    files.set(dec.decode(new Uint8Array(buf, p + 46, n)), { method: v.getUint16(p + 10, true), size, at });
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async (name) => {
    const f = files.get(name); if (!f) return null;
    const start = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = new Uint8Array(buf, start, f.size);
    if (f.method === 0) return raw;
    return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  };
}
const join = (base, rel) => { const out = base.split('/').slice(0, -1); decodeURIComponent(rel.split('#')[0]).split('/').forEach((x) => (x === '..' ? out.pop() : x !== '.' && x && out.push(x))); return out.join('/'); };
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const OK = new Set('P H1 H2 H3 H4 H5 H6 UL OL LI B STRONG I EM U S SUB SUP BLOCKQUOTE PRE CODE BR HR TABLE THEAD TBODY TR TH TD IMG FIGURE FIGCAPTION DIV SECTION SPAN'.split(' '));
const STYLES = ['text-align', 'font-style', 'font-weight', 'color'];
// Keeps the words and simple layout; drops scripts, links, frames and everything else. Used when loading AND when showing.
export function clean(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,link,meta,iframe,object,embed,svg,form,input,button,title,head,template,noscript').forEach((x) => x.remove());
  [...doc.body.querySelectorAll('*')].forEach((x) => {
    if (!OK.has(x.tagName)) { x.replaceWith(...x.childNodes); return; }
    const src = x.tagName === 'IMG' ? x.getAttribute('src') || '' : '', alt = x.getAttribute('alt') || '', css = STYLES.map((k) => [k, x.style.getPropertyValue(k)]).filter(([k, y]) => y && !(k === 'color' && /^(#0{3,6}|rgb\(0, 0, 0\)|#fff(fff)?|rgb\(255, 255, 255\))$/i.test(y)) && !/url|expression/i.test(y));
    const span = [x.getAttribute('colspan'), x.getAttribute('rowspan')];
    [...x.attributes].forEach((a) => x.removeAttribute(a.name));
    if (x.tagName === 'IMG') { if (!/^data:image\/(png|jpe?g|webp|gif);base64,/.test(src)) { x.remove(); return; } x.setAttribute('src', src); x.setAttribute('alt', alt); }
    if (css.length) x.setAttribute('style', css.map(([k, y]) => `${k}:${y}`).join(';'));
    ['colspan', 'rowspan'].forEach((k, i) => /^\d{1,2}$/.test(span[i] || '') && x.setAttribute(k, span[i]));
  });
  doc.body.querySelectorAll('p,div,span').forEach((x) => { if (!x.textContent.trim() && !x.querySelector('img,br,hr')) x.remove(); });
  return doc.body.innerHTML;
}
// Google puts the look of a page in classes; copy the few styles we keep onto the tags before the classes go.
function inline(doc, css) {
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  rules.forEach(([, sel, body]) => {
    const keep = STYLES.map((k) => [k, (body.match(new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*([^;!]+)`, 'i')) || [])[1]]).filter(([, y]) => y);
    if (!keep.length || /@|:/.test(sel)) return;
    try { doc.querySelectorAll(sel.trim()).forEach((x) => keep.forEach(([k, y]) => { if (!x.style.getPropertyValue(k)) x.style.setProperty(k, y.trim()); })); } catch {}
  });
}
export async function readBook(file) {
  const dec = new TextDecoder();
  if (/\.html?$/i.test(file.name)) {
    const t = await file.text(), doc = new DOMParser().parseFromString(t, 'text/html');
    inline(doc, [...doc.querySelectorAll('style')].map((x) => x.textContent).join('\n'));
    return { title: doc.title || file.name, html: clean(doc.documentElement.outerHTML) };
  }
  const get = await unzip(await file.arrayBuffer());
  const xml = async (n) => { const u = await get(n); return u && new DOMParser().parseFromString(dec.decode(u), 'application/xml'); };
  const opfPath = (await xml('META-INF/container.xml'))?.getElementsByTagName('rootfile')[0]?.getAttribute('full-path');
  const opf = opfPath && await xml(opfPath); if (!opf) throw new Error('This EPUB could not be read.');
  const tag = (n) => [...opf.getElementsByTagNameNS('*', n)];
  const items = new Map(tag('item').map((x) => [x.getAttribute('id'), { href: join(opfPath, x.getAttribute('href')), type: x.getAttribute('media-type') }]));
  let css = ''; for (const x of items.values()) if (x.type === 'text/css') { const u = await get(x.href); if (u) css += dec.decode(u); }
  let html = '', room = 3500000;
  for (const r of tag('itemref')) {
    const it = items.get(r.getAttribute('idref')), u = it && await get(it.href); if (!u) continue;
    const doc = new DOMParser().parseFromString(dec.decode(u).replace(/<\?xml[^>]*>/, ''), 'text/html');
    inline(doc, css + [...doc.querySelectorAll('style')].map((x) => x.textContent).join('\n'));
    for (const img of doc.querySelectorAll('img')) {
      const at = join(it.href, img.getAttribute('src') || ''), pic = await get(at), type = [...items.values()].find((x) => x.href === at)?.type;
      if (pic && /png|jpe?g|webp|gif/.test(type || '') && pic.length < 700000 && pic.length * 1.34 < room) { img.setAttribute('src', `data:${type.replace('jpg', 'jpeg')};base64,${b64(pic)}`); room -= pic.length * 1.34; } else img.remove();
    }
    html += `<section>${clean(doc.documentElement.outerHTML)}</section>`;
  }
  return { title: tag('title')[0]?.textContent || file.name, html };
}
