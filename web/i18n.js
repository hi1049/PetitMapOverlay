// The static dictionary uses the Korean source text so index.html is readable
// on its own. Only the UI present at startup is bound, never user file names,
// search text, canvas content, or objects created by the editor.
(() => {
  'use strict';
  const languages = ['ko', 'en', 'ja', 'zh-CN', 'zh-TW'];
  const messages = Object.assign(Object.create(null), PetitStringsUI, PetitStringsEditor, PetitStringsApp);
  const storageKey = 'petit-overlay.language';
  const picker = document.getElementById('language');
  let index = 0;
  function t(key, ...args) {
    const text = index ? messages[key]?.[index - 1] ?? key : key;
    return args.length ? text.replace(/\{(\d+)\}/g, (_, i) => String(args[i])) : text;
  }
  function itemName(item) {
    // Korean and English live in the catalog. Other names follow the same
    // language order as the interface dictionaries, starting at Japanese.
    if (index === 0) return item.name;
    if (index === 1) return item.en;
    return PetitItemNames[item.name]?.[index - 2] || item.en;
  }
  function cells(width, height, separator = ' × ') {
    const count = height ?? width;
    const unit = width === 1 && count === 1 ? t('1칸') : t('{0}칸', count.toLocaleString(languages[index]));
    return height == null ? unit : width.toLocaleString(languages[index]) + separator + unit;
  }

  const bindings = [];
  const nodes = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  while (nodes.nextNode()) {
    const node = nodes.currentNode;
    if (node.parentElement.closest('script,style,[translate=no]')) continue;
    const original = node.data, key = original.trim();
    if (messages[key]) {
      bindings.push(() => {
        if (node.isConnected) node.data = original.replace(key, () => t(key));
      });
    }
  }
  for (const attr of ['title', 'aria-label', 'placeholder', 'alt']) {
    for (const el of document.querySelectorAll('[' + attr + ']')) {
      const key = el.getAttribute(attr);
      if (messages[key]) bindings.push(() => el.setAttribute(attr, t(key)));
    }
  }
  function select(lang, persist = false) {
    index = Math.max(0, languages.indexOf(lang));
    const code = languages[index];
    document.documentElement.lang = picker.value = code;
    for (const render of bindings) render();
    if (persist && !globalThis.PetitHostLang) {
      try { localStorage.setItem(storageKey, code); } catch { /* Session only. */ }
    }
    return code;
  }
  let initial = globalThis.PetitHostLang;
  if (!initial) {
    try { initial = localStorage.getItem(storageKey); } catch { /* Storage is optional. */ }
  }
  select(initial);
  globalThis.PetitI18n = { t, itemName, cells, select, get lang() { return languages[index]; } };
})();
