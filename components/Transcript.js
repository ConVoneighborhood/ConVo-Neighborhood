'use client';
// Download a meeting transcript as a text file.
export function TranscriptDownload({ title, date, lines }) {
  function download() {
    const head = `${title}\n${date ? new Date(date).toLocaleString() : ''}\n\n`;
    const body = lines.map((l) => `[${new Date(l.said_at).toLocaleTimeString()}] ${l.speaker}: ${l.body}`).join('\n');
    const url = URL.createObjectURL(new Blob([head + body + '\n'], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${(title || 'meeting').replace(/[^\w\- ]+/g, '').trim() || 'meeting'} transcript.txt`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  return <button type="button" className="btn ghost sm" onClick={download}>⬇ Download</button>;
}
