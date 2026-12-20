/* OpenAI Ads conversion pixel for the marketing page (index.html).
   Kept in its own file, not inline in the page, so the Content Security
   Policy in vercel.json can forbid inline scripts. */
!function(w,d,s,u){if(w.oaiq)return;var q=function(){q.q.push(arguments)};q.q=[];w.oaiq=q;var j=d.createElement(s);j.async=1;j.src=u;var f=d.getElementsByTagName(s)[0];f.parentNode.insertBefore(j,f)}(window,document,"script","https://bzrcdn.openai.com/sdk/oaiq.min.js");if(navigator.globalPrivacyControl===true)oaiq("consent",false);oaiq("init",{pixelId:"EeUAjrxrWJtnf5M7tToTws"});oaiq("measure","page_viewed",{type:"contents"});
