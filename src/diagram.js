/* 게시 페이지의 Mermaid 코드를 그림으로 바꾼다 */
import mermaid from 'mermaid';
mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'strict',
  theme: matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'neutral',
});
let n = 0;
for (const p of document.querySelectorAll('pre.mermaid'))
  try {
    const { svg } = await mermaid.render('d' + ++n, p.textContent),
      d = document.createElement('div');
    d.innerHTML = svg;
    p.replaceWith(d);
  } catch {}
