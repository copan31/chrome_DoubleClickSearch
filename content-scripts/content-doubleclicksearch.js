(function (root) {
  "use strict";

  var RIGHT_BUTTON = 2;
  var DOUBLE_CLICK_MS = 350;
  // If mouseup or contextmenu never arrives, drop the pending gesture.
  var GESTURE_TIMEOUT_MS = 1000;
  var INSTALL_KEY = "__doubleClickSearch";
  var VERSION = "2.0.1";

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
    var setTimer = options.setTimer || function (fn, delay) { return setTimeout(fn, delay); };
    var clearTimer = options.clearTimer || function (id) { clearTimeout(id); };

    // null means there is no earlier right-click. 0 is a real timestamp.
    var lastRightDownAt = null;
    var gesture = 0;
    // false, "pending" (second right-click, search not sent yet), or "sent".
    var rightDoubleClick = false;
    var sawMouseUp = false;
    var sawContextMenu = false;
    var timer = null;

    function cancelTimer() {
      if (timer !== null) {
        clearTimer(timer);
        timer = null;
      }
    }

    function clearGesture() {
      rightDoubleClick = false;
      sawMouseUp = false;
      sawContextMenu = false;
      cancelTimer();
    }

    function scheduleClear(generation) {
      cancelTimer();
      timer = setTimer(function () {
        timer = null;
        if (gesture === generation) {
          rightDoubleClick = false;
          sawMouseUp = false;
          sawContextMenu = false;
        }
      }, GESTURE_TIMEOUT_MS);
    }

    // Arm only on a right-button press. A later left or middle press cancels
    // the pair, so drag-selecting and then right-clicking is not a double-click.
    function onMouseDown(event) {
      if (!event || !event.isTrusted) {
        return;
      }

      gesture += 1;
      sawMouseUp = false;
      sawContextMenu = false;

      if (event.button !== RIGHT_BUTTON) {
        lastRightDownAt = null;
        rightDoubleClick = false;
        cancelTimer();
        return;
      }

      var at = now();
      var isDouble = lastRightDownAt !== null && (at - lastRightDownAt) <= DOUBLE_CLICK_MS;
      lastRightDownAt = isDouble ? null : at;
      rightDoubleClick = isDouble ? "pending" : false;

      if (isDouble) {
        scheduleClear(gesture);
      } else {
        cancelTimer();
      }
    }

    // Search once per double right-click. preventDefault runs only on that
    // second click, so a single right-click still opens the context menu.
    // Windows fires contextmenu after mouseup; Linux and macOS fire it on
    // mousedown, before mouseup. Whichever arrives first sends the query.
    // The state stays "sent" until both have been seen, so the later
    // contextmenu on Windows is still cancelled. A 1000ms timer covers a
    // click that never finishes.
    function onRightDoubleClick(event) {
      if (!event || !event.isTrusted) {
        return;
      }
      if (event.button !== RIGHT_BUTTON || !rightDoubleClick) {
        return;
      }

      if (rightDoubleClick === "pending") {
        var text = getSelectedText();
        if (!text) {
          // Nothing to search, so leave the menu alone. The other event in
          // this press can still send if the selection shows up there.
          return;
        }
        if (typeof event.preventDefault === "function") {
          event.preventDefault();
        }
        rightDoubleClick = "sent";
        notify(text);
      } else if (typeof event.preventDefault === "function") {
        // Already sent. Windows still delivers contextmenu after mouseup, and
        // the selection may already be gone. Cancel that menu anyway.
        event.preventDefault();
      }

      if (event.type === "mouseup") {
        sawMouseUp = true;
      } else if (event.type === "contextmenu") {
        sawContextMenu = true;
      }

      if (sawMouseUp && sawContextMenu) {
        clearGesture();
      }
    }

    function attach(target) {
      target.addEventListener("mousedown", onMouseDown, true);
      target.addEventListener("mouseup", onRightDoubleClick, true);
      target.addEventListener("contextmenu", onRightDoubleClick, true);

      return function detach() {
        target.removeEventListener("mousedown", onMouseDown, true);
        target.removeEventListener("mouseup", onRightDoubleClick, true);
        target.removeEventListener("contextmenu", onRightDoubleClick, true);
        cancelTimer();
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
      if (overrides.setTimer) options.setTimer = overrides.setTimer;
      if (overrides.clearTimer) options.clearTimer = overrides.clearTimer;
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
    GESTURE_TIMEOUT_MS: GESTURE_TIMEOUT_MS,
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
