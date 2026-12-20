/* Google Tag Manager data layer (Google Ads measurement).
   Kept in its own file, not inline in the page, so the Content Security
   Policy in vercel.json can forbid inline scripts. */
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
