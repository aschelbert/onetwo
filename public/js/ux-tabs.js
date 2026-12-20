/* Tab switching for the design write-ups (ux-detail.html, ux-proposals.html).
   A tab is any element with data-show="<id of the panel to show>".
   Kept in its own file, not inline in the page, so the Content Security
   Policy in vercel.json can forbid inline scripts and handlers. */
document.addEventListener('click', function (e) {
  var tab = e.target.closest('[data-show]');
  if (!tab) return;
  document.querySelectorAll('.panel, .proposal, .tab, .proposal-tab').forEach(function (el) { el.classList.remove('active'); });
  document.getElementById(tab.getAttribute('data-show')).classList.add('active');
  tab.classList.add('active');
  window.scrollTo(0, 0);
});
