// Runs in the page's own world and wraps fetch, as many extensions do. Every request of the
// page then has this file on its call stack, but the page still made the request.
const realFetch = window.fetch;
window.fetch = function wrappedFetch(...args) {
  return realFetch.apply(this, args);
};
