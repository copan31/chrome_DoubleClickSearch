"use strict";

// Open the query with the browser's default search engine. chrome.search.query
// encodes the text, so characters such as "&" and "#" stay inside the query
// instead of cutting it at the first reserved character.

var CONTENT_SCRIPT = "content-scripts/content-doubleclicksearch.js";
// 2.0.0 left its listener on tabs that stay open across an update. On Linux
// that old listener can still fire next to this one. Ignore the second copy
// of the same query from the same tab. A person cannot start another search
// this quickly; the content script's own gap is 350ms.
var DUPLICATE_QUERY_MS = 80;
var lastQuery = { tabId: -1, text: "", at: 0 };

function isDuplicateQuery(tabId, text) {
  var at = Date.now();
  if (
    tabId === lastQuery.tabId &&
    text === lastQuery.text &&
    at - lastQuery.at < DUPLICATE_QUERY_MS
  ) {
    return true;
  }
  lastQuery = { tabId: tabId, text: text, at: at };
  return false;
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!sender || sender.id !== chrome.runtime.id) {
    return;
  }

  var text = message && message.text;
  if (typeof text !== "string" || text.length === 0) {
    return;
  }

  var tabId = sender.tab && typeof sender.tab.id === "number" ? sender.tab.id : -1;
  if (isDuplicateQuery(tabId, text)) {
    sendResponse({ ok: true });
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

function injectIntoTab(tabId) {
  var injected;
  try {
    injected = chrome.scripting.executeScript({
      target: { tabId: tabId, allFrames: false },
      files: [CONTENT_SCRIPT],
    });
  } catch (error) {
    console.error("Double Click Search:", error);
    return;
  }
  if (injected && typeof injected.catch === "function") {
    // The Chrome Web Store and other blocked pages reject injection.
    injected.catch(function () {});
  }
}

// Manifest content scripts do not run in tabs that were already open.
// scripting plus host access lets us inject into those http(s) pages.
// Discarded tabs are skipped: opening them would reload every sleeping tab,
// and the manifest script runs when the user opens one.
function injectIntoOpenTabs() {
  var query;
  try {
    query = chrome.tabs.query({ url: ["http://*/*", "https://*/*"] });
  } catch (error) {
    console.error("Double Click Search:", error);
    return;
  }
  if (!query || typeof query.then !== "function") {
    return;
  }

  query.then(
    function (tabs) {
      if (!tabs) {
        return;
      }
      for (var i = 0; i < tabs.length; i++) {
        var tab = tabs[i];
        if (!tab || typeof tab.id !== "number" || tab.discarded) {
          continue;
        }
        injectIntoTab(tab.id);
      }
    },
    function (error) {
      console.error("Double Click Search:", error);
    }
  );
}

chrome.runtime.onInstalled.addListener(function () {
  injectIntoOpenTabs();
});
