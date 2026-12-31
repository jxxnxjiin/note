/* QR 코드(qrcode-generator, MIT). 초대 링크, 게시 주소, 2단계 인증 등록에 쓴다. */
import qrcode from 'qrcode-generator';
export function svg(text) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 6} ${n + 6}" shape-rendering="crispEdges" role="img" aria-label="QR 코드"><path fill="#fff" d="M0 0h${n + 6}v${n + 6}H0z"/><path fill="#000" d="${d}"/></svg>`;
}
