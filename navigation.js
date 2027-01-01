const views = ['menu', 'section', 'study', 'browser', 'history', 'sources', 'feedback', 'kids', 'hiragana', 'settings'];
const focusTitle = new Set(['menu', 'kids', 'hiragana', 'settings', 'history', 'sources', 'feedback']);

export function showView(view) {
  for (const name of views) document.getElementById(name + '-view').hidden = name !== view;
  window.scrollTo(0, 0);
  if (focusTitle.has(view)) document.getElementById(view + '-title').focus({ preventScroll: true });
}
