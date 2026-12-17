// Asks the page's own site for one file. Nothing leaves the site.
fetch(`${location.origin}/favicon.ico`).catch(() => undefined);
