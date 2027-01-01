const views = ['menu', 'section', 'study', 'browser', 'history', 'sources', 'feedback', 'kids', 'hiragana'];
const focusTitle = new Set(['menu', 'kids', 'hiragana', 'history', 'sources', 'feedback']);

export function showView(view) {
  for (const name of views) document.getElementById(name + '-view').hidden = name !== view;
  window.scrollTo(0, 0);
  if (focusTitle.has(view)) document.getElementById(view + '-title').focus({ preventScroll: true });
}

export function setupTabs(list, onSelect = () => {}) {
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  function select(selected) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.tabIndex = active ? 0 : -1;
      tab.setAttribute('aria-selected', String(active));
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    }
    onSelect(selected);
  }
  for (const tab of tabs) {
    tab.onclick = () => select(tab);
    tab.onkeydown = event => {
      const enabled = tabs.filter(item => !item.disabled);
      const index = enabled.indexOf(tab);
      const target = { Home: 0, End: enabled.length - 1, ArrowLeft: index - 1, ArrowRight: index + 1 }[event.key];
      if (!Number.isInteger(target)) return;
      event.preventDefault();
      const next = enabled[(target + enabled.length) % enabled.length];
      select(next);
      next.focus();
    };
  }
  return select;
}
