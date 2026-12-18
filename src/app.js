/*
 * The app shell: tabs that switch between views (the text editor, the
 * lexicon, and whatever comes later).
 *
 * A view is a <main class="view" data-view="name">; its tab is a
 * <button data-tab="name">. Toolbar controls marked data-for="name" show only
 * with that view. The open view is kept in the URL (#lexicon), so it survives
 * a reload and can be linked to.
 *
 * Views listen for "kalytxt:tab" (detail: { tab, previous }) to redraw or
 * take focus when they're shown. Call KalytApp.show(name) to switch.
 */
(function () {
  'use strict';

  const DEFAULT = 'text';
  const tabs = [...document.querySelectorAll('[data-tab]')];
  const views = [...document.querySelectorAll('[data-view]')];
  const names = views.map((v) => v.dataset.view);
  let current = null;

  function show(name) {
    if (!names.includes(name)) name = DEFAULT;
    if (name === current) return;
    const previous = current;
    current = name;
    document.body.dataset.tab = name;
    for (const v of views) v.hidden = v.dataset.view !== name;
    for (const t of tabs) {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    }
    const hash = name === DEFAULT ? '' : '#' + name;
    if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname + location.search);
    window.dispatchEvent(new CustomEvent('kalytxt:tab', { detail: { tab: name, previous } }));
  }

  for (const t of tabs) {
    t.addEventListener('click', () => show(t.dataset.tab));
    // Arrow keys move along the tab bar.
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const i = tabs.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1);
      const next = tabs[(i + tabs.length) % tabs.length];
      next.focus();
      show(next.dataset.tab);
      e.preventDefault();
    });
  }
  window.addEventListener('hashchange', () => show(location.hash.slice(1)));

  window.KalytApp = { show, get current() { return current; } };
  show(location.hash.slice(1));
})();
