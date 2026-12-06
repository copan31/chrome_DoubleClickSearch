(function (root) {
  "use strict";

  var RIGHT_BUTTON = 2;
  var DOUBLE_CLICK_MS = 350;
  var INSTALL_KEY = "__doubleClickSearch";
  var VERSION = "2.0.2";

  function readSelectedText(win, doc) {
    var selection = win && typeof win.getSelection === "function" ? win.getSelection() : null;
    var fromDocument = selection ? selection.toString() : "";
    if (fromDocument) {
      return fromDocument;
    }

    // Inputs and textareas keep their selection on the control, and
    // window.getSelection() is empty for that selection in some Chrome versions.
    var field = doc ? doc.activeElement : null;
    if (
      !field ||
      typeof field.value !== "string" ||
      typeof field.selectionStart !== "number" ||
      typeof field.selectionEnd !== "number"
    ) {
      return "";
    }
    return field.value.substring(field.selectionStart, field.selectionEnd);
  }

  function sendSearch(text) {
    if (!text) {
      return;
    }
    // root.chrome is the extension API. It is absent when Node loads this
    // file for tests, and sendMessage throws if the extension was reloaded.
    var runtime = root.chrome && root.chrome.runtime;
    if (!runtime || typeof runtime.sendMessage !== "function") {
      return;
    }
    try {
      var pending = runtime.sendMessage({ text: text });
      if (pending && typeof pending.catch === "function") {
        pending.catch(function () {});
      }
    } catch (e) {
      // The extension was reloaded while this page stayed open.
    }
  }

  function createDoubleClickSearch(options) {
    var getSelectedText = options.selectedText;
    var notify = options.sendSearch;
    var now = options.now || function () { return Date.now(); };

    // null means there is no earlier contextmenu. 0 is a real timestamp.
    // The pair is two contextmenu events, not mousedowns. On Windows the
    // open native menu swallows the second right-button mousedown, so the
    // page only sees mouseup and contextmenu for that click.
    var lastContextMenuAt = null;

    function onMouseDown(event) {
      if (!event || !event.isTrusted) {
        return;
      }
      // Right-button presses are ignored. A left or middle press cancels
      // the pair, so drag-selecting and then right-clicking does not search.
      if (event.button === RIGHT_BUTTON) {
        return;
      }
      lastContextMenuAt = null;
    }

    // contextmenu is fired for every right-click on Windows, Linux, and
    // macOS. The first one is never cancelled, so a single right-click
    // still opens the menu. The second one inside 350ms searches once and
    // clears the pair, so a third quick right-click does not search again.
    function onContextMenu(event) {
      if (!event || !event.isTrusted) {
        return;
      }
      if (event.button !== RIGHT_BUTTON) {
        return;
      }

      var at = now();
      var isDouble = lastContextMenuAt !== null && (at - lastContextMenuAt) <= DOUBLE_CLICK_MS;
      if (!isDouble) {
        lastContextMenuAt = at;
        return;
      }

      var text = getSelectedText();
      if (!text) {
        // No search, so leave the menu up. This click can start the next pair.
        lastContextMenuAt = at;
        return;
      }
      // Clear the pair before the next event, so a third quick right-click
      // does not search again.
      lastContextMenuAt = null;
      if (typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      notify(text);
    }

    function attach(target) {
      target.addEventListener("mousedown", onMouseDown, true);
      target.addEventListener("contextmenu", onContextMenu, true);

      return function detach() {
        target.removeEventListener("mousedown", onMouseDown, true);
        target.removeEventListener("contextmenu", onContextMenu, true);
      };
    }

    return { attach: attach };
  }

  function installContentScript(win, doc, overrides) {
    var existing = win[INSTALL_KEY];
    if (existing && typeof existing.detach === "function") {
      try {
        existing.detach();
      } catch (e) {
        // The previous listener belonged to a context that is already gone.
      }
    }

    var options = {
      selectedText: function () { return readSelectedText(win, doc); },
      sendSearch: sendSearch,
    };
    if (overrides) {
      if (overrides.selectedText) options.selectedText = overrides.selectedText;
      if (overrides.sendSearch) options.sendSearch = overrides.sendSearch;
      if (overrides.now) options.now = overrides.now;
    }

    var controller = createDoubleClickSearch(options);
    win[INSTALL_KEY] = {
      version: VERSION,
      detach: controller.attach(doc),
    };
  }

  var api = {
    RIGHT_BUTTON: RIGHT_BUTTON,
    DOUBLE_CLICK_MS: DOUBLE_CLICK_MS,
    INSTALL_KEY: INSTALL_KEY,
    VERSION: VERSION,
    readSelectedText: readSelectedText,
    sendSearch: sendSearch,
    createDoubleClickSearch: createDoubleClickSearch,
    installContentScript: installContentScript,
  };

  if (typeof module === "object" && module && module.exports) {
    module.exports = api;
  }

  // Content scripts have chrome.runtime.id. Node tests load this file too
  // and must not attach to a document.
  if (root.chrome && root.chrome.runtime && root.chrome.runtime.id && root.document) {
    installContentScript(root, root.document);
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
