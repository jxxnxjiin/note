/* 공개 양식의 조건부 질문: data-when 항목의 답이 data-is일 때만 보인다 */
const qs = document.querySelectorAll('[data-when]'),
  draw = () =>
    qs.forEach(q => {
      const a = new FormData(document.querySelector('form')).getAll(q.dataset.when),
        on = a.includes(q.dataset.is);
      q.hidden = !on;
      q.querySelectorAll('input,select,textarea').forEach(i => (i.disabled = !on));
    });
document.addEventListener('input', draw);
draw();
// 비밀번호 보기
document.querySelectorAll('input[type=password]').forEach(i => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'pwv';
  b.textContent = '보기';
  b.onclick = () => {
    const show = i.type === 'password';
    i.type = show ? 'text' : 'password';
    b.textContent = show ? '숨기기' : '보기';
  };
  const w = document.createElement('span');
  w.className = 'pww';
  i.replaceWith(w);
  w.append(i, b);
});
