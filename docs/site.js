// The page is readable without JavaScript; navigation never contacts a local daemon.
(() => {
  const language = new URLSearchParams(location.search).get('lang');
  const selected = language === 'zh' || (language === null && navigator.language.toLowerCase().startsWith('zh')) ? 'zh' : 'en';
  document.documentElement.dataset.ui = selected;
  document.documentElement.lang = selected === 'zh' ? 'zh-CN' : 'en';
  document.title = selected === 'zh' ? 'LocalAgentKit · 接入指南' : 'LocalAgentKit · Integration guide';
  for (const entry of document.querySelectorAll('[data-lang]')) {
    if (entry.dataset.lang === selected) entry.setAttribute('aria-current', 'true');
    else entry.removeAttribute('aria-current');
  }
})();
