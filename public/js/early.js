/* Runs first on every page: applies your saved light/dark choice and shows a message if the page fails. */
(function () {
  try { var t = localStorage.getItem('belle_theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) {}

  var shown = false;
  function show(what) {
    var box = document.getElementById('app');
    if (shown || !box || box.getAttribute('data-ready')) return;
    shown = true;
    box.textContent = '';
    var p = document.createElement('p');
    p.style.cssText = 'padding:1rem;color:#b00020;font-family:sans-serif';
    p.textContent = 'Something went wrong loading this page: ' + what + '. Press F12 and open the Console tab for details.';
    box.appendChild(p);
  }
  window.addEventListener('error', function (e) {
    show(e.target && e.target.src ? 'Could not load ' + e.target.src : String(e.message || 'unknown error'));
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    show(String((e.reason && e.reason.message) || e.reason || 'unknown error'));
  });
})();
