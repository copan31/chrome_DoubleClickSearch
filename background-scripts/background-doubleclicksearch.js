"use strict";

// Open the query with the browser's default search engine. chrome.search.query
// encodes the text, so characters such as "&" and "#" stay inside the query
// instead of cutting it at the first reserved character.
chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!sender || sender.id !== chrome.runtime.id) {
    return;
  }

  var text = message && message.text;
  if (typeof text !== "string" || text.length === 0) {
    return;
  }

  var queryPromise;
  try {
    queryPromise = chrome.search.query({
      text: text,
      disposition: "NEW_TAB",
    });
  } catch (error) {
    console.error("Double Click Search:", error);
    sendResponse({ ok: false });
    return;
  }

  if (!queryPromise || typeof queryPromise.then !== "function") {
    sendResponse({ ok: true });
    return;
  }

  queryPromise.then(
    function () {
      sendResponse({ ok: true });
    },
    function (error) {
      console.error("Double Click Search:", error);
      sendResponse({ ok: false });
    }
  );

  // Keep the worker alive until the search request settles.
  return true;
});
