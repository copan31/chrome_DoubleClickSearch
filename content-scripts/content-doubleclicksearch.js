(function () {
  "use strict";

  var RIGHT_BUTTON = 2;
  // contextmenu is fired for the same press as mousedown, but not always
  // before mouseup. Only that following menu event should be cancelled.
  var CONTEXT_MENU_WINDOW_MS = 400;
  var suppressContextMenuUntil = 0;

  function selectedText() {
    var selection = typeof window.getSelection === "function" ? window.getSelection() : null;
    var fromDocument = selection ? selection.toString() : "";
    if (fromDocument) {
      return fromDocument;
    }

    // Inputs and textareas keep their selection on the control, and
    // window.getSelection() is empty for that selection in some Chrome versions.
    var field = document.activeElement;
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
    try {
      var pending = chrome.runtime.sendMessage({ text: text });
      if (pending && typeof pending.catch === "function") {
        pending.catch(function () {});
      }
    } catch (e) {
      // The extension was reloaded while this page stayed open.
    }
  }

  document.addEventListener(
    "mousedown",
    function (event) {
      // event.detail is the consecutive click count for this button, using
      // the system double-click interval and distance. Selecting text is a
      // left-button gesture, so a later right-click stays at detail 1 and
      // must not search or cancel the context menu.
      if (!event.isTrusted || event.button !== RIGHT_BUTTON || event.detail !== 2) {
        return;
      }

      suppressContextMenuUntil = Date.now() + CONTEXT_MENU_WINDOW_MS;
      sendSearch(selectedText());
    },
    true
  );

  document.addEventListener(
    "contextmenu",
    function (event) {
      if (!event.isTrusted || event.button !== RIGHT_BUTTON) {
        return;
      }
      if (Date.now() > suppressContextMenuUntil) {
        return;
      }
      suppressContextMenuUntil = 0;
      event.preventDefault();
    },
    true
  );
})();
