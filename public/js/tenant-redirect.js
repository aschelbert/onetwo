/* A building's own subdomain (maple.getonetwo.com) has no marketing page:
   send it to the sign-in page.
   Kept in its own file, not inline in the page, so the Content Security
   Policy in vercel.json can forbid inline scripts. */
(function() {
  var h = window.location.hostname;
  if (h === 'localhost' || h === '127.0.0.1') return;
  var parts = h.split('.');
  var skip = ['www', 'staging', 'app'];
  if (parts.length >= 3 && skip.indexOf(parts[0]) === -1) {
    window.location.replace('/login');
  }
})();
