// Meeting transcript corrector and summarizer. Runs in the browser: no outside service sees the meeting.
// The host can edit everything it produces before saving or sending.

const FIX = [
  [/\bcon ?vo neighbou?rhood\b/gi, 'ConVo Neighborhood'],
  [/\bconvo\b/gi, 'ConVo'],
  [/\bc\.? ?v\.? ?n\.?\b/gi, 'CVN'],
  [/\bkin ?folks?\b/gi, 'Kinfolk'],
  [/\bneighbou?rs\b/g, 'Neighbors'],
  [/\bresidents\b/g, 'Residents'],
  [/\bstripe\b/g, 'Stripe'],
  [/\btumblr\b/gi, 'Tumblr'],
  [/\b(instagram|facebook|tiktok|whatsapp|google|zoom)\b/gi, (m) => ({ instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', whatsapp: 'WhatsApp', google: 'Google', zoom: 'Zoom' })[m.toLowerCase()]],
  [/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|june|july|august|september|october|november|december)\b/gi, (m) => m[0].toUpperCase() + m.slice(1).toLowerCase()],
  [/\bsupabase\b/gi, 'Supabase'],
  [/\bgonna\b/gi, 'going to'],
  [/\bwanna\b/gi, 'want to'],
  [/\bgotta\b/gi, 'have to'],
  [/\bkinda\b/gi, 'kind of'],
  [/\bi\b/g, 'I'],
  [/\bi'(m|ll|ve|d)\b/gi, (m, x) => `I'${x.toLowerCase()}`],
];
const FILLER = /\b(?:u+m+|u+h+|e+r+m+|h+m+|you know|i mean)\b[,.]?\s*/gi;

export function correctLine(text) {
  let t = ` ${String(text || '')} `;
  t = t.replace(FILLER, ' ');
  t = t.replace(/\b(\w+)(\s+\1\b)+/gi, '$1'); // "the the" -> "the"
  FIX.forEach(([re, to]) => { t = t.replace(re, to); });
  t = t.replace(/\s+([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  if (!t) return '';
  t = t.replace(/(^|[.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase());
  if (!/[.!?]$/.test(t)) t += /^(who|what|when|where|why|how|can|could|should|would|do|does|did|is|are|will)\b/i.test(t) ? '?' : '.';
  return t;
}

// Join a speaker's back-to-back lines into paragraphs, corrected.
export function correctTranscript(lines) {
  const out = [];
  (lines || []).forEach((l) => {
    const body = correctLine(l.body);
    if (!body) return;
    const last = out[out.length - 1];
    if (last && last.speaker === l.speaker && new Date(l.said_at) - new Date(last.end) < 90e3) { last.text.push(body); last.end = l.said_at; }
    else out.push({ speaker: l.speaker, at: l.said_at, end: l.said_at, text: [body] });
  });
  const t = (d) => new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return out.map((b) => `[${t(b.at)}] ${b.speaker}: ${b.text.join(' ')}`).join('\n\n');
}

const STOP = new Set(('about above after again also always and any are because been before being both but can could did does doing down during each from further have having here hers how into just like more most much need only other our ours out over really same should some such than that thats the their them then there these they this those through very want was were what when where which while will with would your yours yeah okay going think know make right good well thing things kind sure lets mean said says gonna').split(' '));
const ACTION = /\b(I will|I'll|we will|we'll|we need to|need to|needs to|let's|going to|follow up|send|email (?:them|him|her|it|the)|call (?:them|him|her|back)|schedule|finish|set up|update|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|next week|end of (?:day|week)))\b/i;
const DECIDE = /\b(decided|decision|agree[ds]?|approved?|final|price[ds]?|pricing|budget|launch|deadline|plan|goal|priority)\b/i;

export function summarize(lines, meeting) {
  const L = (lines || []).map((l) => ({ ...l, body: correctLine(l.body) })).filter((l) => l.body);
  if (!L.length) return { summary: '', actions: '' };
  const speakers = [...new Set(L.map((l) => l.speaker))];
  const sentences = [];
  L.forEach((l) => l.body.split(/(?<=[.!?])\s+/).forEach((s) => { if (s.split(' ').length >= 4) sentences.push({ who: l.speaker, s }); }));
  const freq = {};
  L.forEach((l) => l.body.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).forEach((w) => { if (w.length >= 4 && !STOP.has(w)) freq[w] = (freq[w] || 0) + 1; }));
  const topics = Object.entries(freq).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w]) => w);
  const uniq = (arr) => [...new Map(arr.map((x) => [x.s.toLowerCase(), x])).values()];
  const decisions = uniq(sentences.filter((x) => DECIDE.test(x.s) && !/\?$/.test(x.s))).slice(0, 8);
  const actions = uniq(sentences.filter((x) => ACTION.test(x.s))).slice(0, 15);
  const questions = uniq(sentences.filter((x) => /\?$/.test(x.s))).slice(0, 8);
  const first = new Date(L[0].said_at), last = new Date(L[L.length - 1].said_at);
  const mins = Math.max(1, Math.round((last - first) / 60000));
  const parts = [
    `${meeting?.title || 'Meeting'}, ${first.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`,
    `About ${mins} minute${mins === 1 ? '' : 's'} of conversation with ${speakers.join(', ')}.`,
  ];
  if (topics.length) parts.push(`\nMain topics: ${topics.join(', ')}.`);
  if (decisions.length) parts.push('\nKey points and decisions:\n' + decisions.map((x) => `• ${x.s} (${x.who})`).join('\n'));
  if (questions.length) parts.push('\nOpen questions:\n' + questions.map((x) => `• ${x.s} (${x.who})`).join('\n'));
  return {
    summary: parts.join('\n'),
    actions: actions.map((x) => `☐ ${x.who}: ${x.s}`).join('\n'),
  };
}
