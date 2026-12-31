try {
  const t = JSON.parse(localStorage.getItem('tn-theme'));
  if (t) document.documentElement.dataset.theme = t;
} catch {}
