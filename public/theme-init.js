(function () {
  var STORAGE_KEY = 'midnight-drop:theme:v1';
  var mode = 'system';
  try {
    var saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      mode = saved;
    }
  } catch (_) {}

  var prefersDark = true;
  try {
    prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch (_) {}

  var resolved = mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode;
  var root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themePref = mode;
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;

  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? '#0B0D0B' : '#F5F1E8');
  }
})();
