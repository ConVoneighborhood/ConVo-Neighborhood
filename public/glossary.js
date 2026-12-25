(() => {
  const AUTO = !(document.currentScript && document.currentScript.dataset.auto === 'off');
  // Company terms explained on hover (computers) or tap (phones), everywhere they appear on the page.
  const TERMS = [
    [/\b(Neighbou?rs?)\b/g, 'Neighbors are our customers, prospects and clients: anyone who comes to us for a product, service or project.'],
    [/\b(Kinfolks?)\b/g, 'Kinfolk are our partners and brand ambassadors: people who represent ConVo Neighborhood and introduce new business.'],
    [/\b(Residents?)\b/g, 'Residents are our contractors: independent professionals who do the work with us.'],
  ];
  const SKIP = 'a,button,input,textarea,select,option,code,pre,script,style,svg,label,[contenteditable],.cvn-term,.cvn-tip,[data-no-terms]';
  const style = document.createElement('style');
  style.textContent = `
    .cvn-term{position:relative;border-bottom:2px dotted currentColor;cursor:help;outline:none}
    .cvn-term:focus-visible{box-shadow:0 0 0 3px #f6d36b;border-radius:3px}
    .cvn-tip{position:fixed;z-index:2147483000;max-width:min(300px,calc(100vw - 24px));padding:10px 13px;border-radius:12px;
      background:#2f2219;color:#fff7ef;font:600 14px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:left;
      box-shadow:0 10px 28px rgba(0,0,0,.28);border:2px solid #f6d36b;pointer-events:none;letter-spacing:0;text-transform:none}
    .cvn-tip b{color:#f6d36b}`;
  document.head.appendChild(style);

  function wrap(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => !n.nodeValue.trim() || !n.parentElement || n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const text = node.nodeValue;
      const hits = [];
      TERMS.forEach(([re, tip]) => { re.lastIndex = 0; let m; while ((m = re.exec(text))) hits.push([m.index, m[0], tip]); });
      if (!hits.length) continue;
      hits.sort((a, b) => a[0] - b[0]);
      const frag = document.createDocumentFragment();
      let at = 0;
      for (const [i, word, tip] of hits) {
        if (i < at) continue;
        frag.append(text.slice(at, i));
        const s = document.createElement('span');
        s.className = 'cvn-term'; s.tabIndex = 0; s.dataset.tip = tip; s.textContent = word;
        s.setAttribute('aria-label', `${word}: ${tip}`);
        frag.append(s);
        at = i + word.length;
      }
      frag.append(text.slice(at));
      node.replaceWith(frag);
    }
  }

  let tip = null;
  const hide = () => { if (tip) { tip.remove(); tip = null; } };
  const show = (el) => {
    hide();
    tip = document.createElement('div');
    tip.className = 'cvn-tip'; tip.setAttribute('role', 'tooltip');
    const [first, ...rest] = el.dataset.tip.split(' are ');
    tip.innerHTML = '';
    const b = document.createElement('b'); b.textContent = first;
    tip.append(b, ' are ' + rest.join(' are '));
    document.body.appendChild(tip);
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    let x = Math.min(Math.max(12, r.left + r.width / 2 - t.width / 2), innerWidth - t.width - 12);
    let y = r.top - t.height - 10; if (y < 8) y = r.bottom + 10;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  };
  // Hover only for a real mouse; phones use tap (click), which keeps the note open until the next tap.
  document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const t = e.target.closest && e.target.closest('.cvn-term'); if (t) show(t); });
  document.addEventListener('pointerout', (e) => { if (e.pointerType !== 'mouse') return; if (e.target.closest && e.target.closest('.cvn-term') && document.activeElement !== e.target.closest('.cvn-term')) hide(); });
  document.addEventListener('focusin', (e) => { if (e.target.classList && e.target.classList.contains('cvn-term')) show(e.target); });
  document.addEventListener('focusout', hide);
  document.addEventListener('click', (e) => { const t = e.target.closest && e.target.closest('.cvn-term'); if (t) { t.focus(); show(t); } else hide(); });
  addEventListener('scroll', hide, { passive: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });

  if (!AUTO) return; // the portal marks its terms itself (React manages its text)
  const run = () => wrap(document.querySelector('main') || document.body);
  run();
  // Pages that change after loading (the portal) get wrapped again.
  let timer;
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(run, 400); })
    .observe(document.querySelector('main') || document.body, { childList: true, subtree: true });
})();
