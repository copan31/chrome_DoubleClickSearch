"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const gesture = require("../content-scripts/content-doubleclicksearch.js");

const RIGHT = gesture.RIGHT_BUTTON;
const LEFT = 0;
const MIDDLE = 1;

function createTarget() {
  const listeners = {
    mousedown: [],
    mouseup: [],
    auxclick: [],
    contextmenu: [],
  };
  return {
    addEventListener(type, fn) {
      (listeners[type] = listeners[type] || []).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners[type] || [];
      const index = list.indexOf(fn);
      if (index >= 0) {
        list.splice(index, 1);
      }
    },
    dispatch(event) {
      (listeners[event.type] || []).slice().forEach(function (fn) {
        fn(event);
      });
    },
    listenerCount(type) {
      return (listeners[type] || []).length;
    },
  };
}

function harness(selectedText) {
  let time = 0;
  const sent = [];
  const target = createTarget();
  const readSelection = typeof selectedText === "function" ? selectedText : function () { return selectedText; };

  const controller = gesture.createDoubleClickSearch({
    selectedText: readSelection,
    sendSearch(text) {
      sent.push(text);
    },
    now() {
      return time;
    },
  });
  controller.attach(target);

  function fire(type, button, extra) {
    const event = Object.assign({
      type: type,
      button: button,
      isTrusted: true,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    }, extra || {});
    target.dispatch(event);
    return event;
  }

  return {
    sent: sent,
    target: target,
    setTime(value) {
      time = value;
    },
    fire: fire,
  };
}

test("DOUBLE_CLICK_MS is 350", function () {
  assert.equal(gesture.DOUBLE_CLICK_MS, 350);
  assert.equal(gesture.VERSION, "2.0.2");
});

test("Windows: down, up, auxclick, contextmenu, up, contextmenu searches once", function () {
  const h = harness("alpha");
  // Owner's log, shifted so the first mousedown is t=0. The second
  // mousedown never arrives; 225ms separate the two contextmenu events.
  const down = h.fire("mousedown", RIGHT, { detail: 1 });
  h.setTime(82);
  const up1 = h.fire("mouseup", RIGHT, { detail: 1 });
  const aux = h.fire("auxclick", RIGHT, { detail: 1 });
  const menu1 = h.fire("contextmenu", RIGHT, { detail: 0 });
  h.setTime(307);
  const up2 = h.fire("mouseup", RIGHT, { detail: 0 });
  const menu2 = h.fire("contextmenu", RIGHT, { detail: 0 });

  assert.deepEqual(h.sent, ["alpha"]);
  assert.equal(down.defaultPrevented, false);
  assert.equal(up1.defaultPrevented, false);
  assert.equal(aux.defaultPrevented, false);
  assert.equal(menu1.defaultPrevented, false);
  assert.equal(up2.defaultPrevented, false);
  assert.equal(menu2.defaultPrevented, true);
});

test("Linux/macOS: down, contextmenu, up, down, contextmenu, up searches once", function () {
  const h = harness("beta");
  h.setTime(0);
  const down1 = h.fire("mousedown", RIGHT);
  const menu1 = h.fire("contextmenu", RIGHT);
  const up1 = h.fire("mouseup", RIGHT);
  h.setTime(200);
  const down2 = h.fire("mousedown", RIGHT);
  const menu2 = h.fire("contextmenu", RIGHT);
  const up2 = h.fire("mouseup", RIGHT);

  assert.deepEqual(h.sent, ["beta"]);
  assert.equal(down1.defaultPrevented, false);
  assert.equal(menu1.defaultPrevented, false);
  assert.equal(up1.defaultPrevented, false);
  assert.equal(down2.defaultPrevented, false);
  assert.equal(menu2.defaultPrevented, true);
  assert.equal(up2.defaultPrevented, false);
});

test("a single right-click does not search and does not cancel the menu", function () {
  const h = harness("alpha");
  h.setTime(0);
  const down = h.fire("mousedown", RIGHT, { detail: 1 });
  h.setTime(82);
  const up = h.fire("mouseup", RIGHT, { detail: 1 });
  const aux = h.fire("auxclick", RIGHT, { detail: 1 });
  const menu = h.fire("contextmenu", RIGHT, { detail: 0 });

  assert.deepEqual(h.sent, []);
  assert.equal(down.defaultPrevented, false);
  assert.equal(up.defaultPrevented, false);
  assert.equal(aux.defaultPrevented, false);
  assert.equal(menu.defaultPrevented, false);
});

test("a right-click right after a drag-select does not search", function () {
  const h = harness("alpha");
  h.setTime(0);
  h.fire("mousedown", LEFT);
  h.setTime(40);
  h.fire("mouseup", LEFT);
  h.setTime(70);
  const menu = h.fire("contextmenu", RIGHT);

  assert.deepEqual(h.sent, []);
  assert.equal(menu.defaultPrevented, false);
});

test("a left or middle press between two right-clicks cancels the pair", function () {
  const h = harness("alpha");
  h.setTime(0);
  h.fire("contextmenu", RIGHT);
  h.setTime(80);
  h.fire("mousedown", LEFT);
  h.setTime(140);
  const afterLeft = h.fire("contextmenu", RIGHT);
  assert.deepEqual(h.sent, []);
  assert.equal(afterLeft.defaultPrevented, false);

  // The click after the left press armed a new pair. Start far enough
  // past that arm that only the middle press can explain a miss.
  h.setTime(600);
  h.fire("contextmenu", RIGHT);
  h.setTime(660);
  h.fire("mousedown", MIDDLE);
  h.setTime(720);
  const afterMiddle = h.fire("contextmenu", RIGHT);
  assert.deepEqual(h.sent, []);
  assert.equal(afterMiddle.defaultPrevented, false);
});

test("right-clicks more than 350ms apart do not search", function () {
  const h = harness("alpha");
  h.setTime(0);
  h.fire("contextmenu", RIGHT);
  h.setTime(gesture.DOUBLE_CLICK_MS + 1);
  const second = h.fire("contextmenu", RIGHT);

  assert.deepEqual(h.sent, []);
  assert.equal(second.defaultPrevented, false);
});

test("a second contextmenu at exactly 350ms searches", function () {
  const h = harness("alpha");
  h.setTime(0);
  h.fire("contextmenu", RIGHT);
  h.setTime(gesture.DOUBLE_CLICK_MS);
  const second = h.fire("contextmenu", RIGHT);

  assert.deepEqual(h.sent, ["alpha"]);
  assert.equal(second.defaultPrevented, true);
});

test("a third quick right-click does not search again", function () {
  const h = harness("alpha");
  h.setTime(0);
  h.fire("contextmenu", RIGHT);
  h.setTime(100);
  const second = h.fire("contextmenu", RIGHT);
  h.setTime(180);
  const third = h.fire("contextmenu", RIGHT);

  assert.deepEqual(h.sent, ["alpha"]);
  assert.equal(second.defaultPrevented, true);
  assert.equal(third.defaultPrevented, false);
});

test("two separate double right-clicks search twice", function () {
  const h = harness("alpha");
  h.setTime(0);
  h.fire("contextmenu", RIGHT);
  h.setTime(100);
  h.fire("contextmenu", RIGHT);
  h.setTime(500);
  h.fire("contextmenu", RIGHT);
  h.setTime(600);
  h.fire("contextmenu", RIGHT);

  assert.deepEqual(h.sent, ["alpha", "alpha"]);
});

test("a double right-click with no selection leaves the menu alone", function () {
  const h = harness("");
  h.setTime(0);
  h.fire("contextmenu", RIGHT);
  h.setTime(120);
  const second = h.fire("contextmenu", RIGHT);

  assert.deepEqual(h.sent, []);
  assert.equal(second.defaultPrevented, false);
});

test("untrusted events do not arm, reset, or search", function () {
  const h = harness("alpha");
  h.setTime(0);
  const fakeMenu = h.fire("contextmenu", RIGHT, { isTrusted: false });
  h.setTime(80);
  h.fire("contextmenu", RIGHT, { isTrusted: false });
  assert.deepEqual(h.sent, []);
  assert.equal(fakeMenu.defaultPrevented, false);

  h.setTime(200);
  h.fire("contextmenu", RIGHT);
  h.setTime(250);
  h.fire("mousedown", LEFT, { isTrusted: false });
  h.setTime(300);
  const menu = h.fire("contextmenu", RIGHT);
  assert.deepEqual(h.sent, ["alpha"]);
  assert.equal(menu.defaultPrevented, true);
});

test("readSelectedText prefers the page selection, then a field", function () {
  const fromPage = gesture.readSelectedText(
    { getSelection: function () { return { toString: function () { return " from page "; } }; } },
    { activeElement: { value: "field text", selectionStart: 0, selectionEnd: 5 } }
  );
  assert.equal(fromPage, " from page ");

  const fromField = gesture.readSelectedText(
    { getSelection: function () { return { toString: function () { return ""; } }; } },
    { activeElement: { value: "abcdefghij", selectionStart: 2, selectionEnd: 6 } }
  );
  assert.equal(fromField, "cdef");

  const emptyField = gesture.readSelectedText(
    { getSelection: function () { return null; } },
    { activeElement: { value: "abcdefghij", selectionStart: 2, selectionEnd: 2 } }
  );
  assert.equal(emptyField, "");

  const notAField = gesture.readSelectedText(
    { getSelection: function () { return { toString: function () { return ""; } }; } },
    { activeElement: { value: 12, selectionStart: 0, selectionEnd: 1 } }
  );
  assert.equal(notAField, "");
});

test("sendSearch swallows a reloaded extension", async function () {
  const previous = globalThis.chrome;
  try {
    delete globalThis.chrome;
    assert.doesNotThrow(function () { gesture.sendSearch("hi"); });

    globalThis.chrome = {
      runtime: {
        sendMessage: function () {
          throw new Error("Extension context invalidated.");
        },
      },
    };
    assert.doesNotThrow(function () { gesture.sendSearch("hi"); });

    globalThis.chrome = {
      runtime: {
        sendMessage: function () {
          return Promise.reject(new Error("closed"));
        },
      },
    };
    gesture.sendSearch("hi");
    gesture.sendSearch("");
    await new Promise(function (resolve) { setImmediate(resolve); });
  } finally {
    if (previous === undefined) {
      delete globalThis.chrome;
    } else {
      globalThis.chrome = previous;
    }
  }
});

test("injecting twice keeps a single listener", function () {
  const doc = createTarget();
  const win = {};
  let time = 0;
  const sent = [];

  gesture.installContentScript(win, doc, {
    selectedText: function () { return "alpha"; },
    sendSearch: function (text) { sent.push(text); },
    now: function () { return time; },
  });
  gesture.installContentScript(win, doc, {
    selectedText: function () { return "alpha"; },
    sendSearch: function (text) { sent.push(text); },
    now: function () { return time; },
  });

  assert.equal(doc.listenerCount("mousedown"), 1);
  assert.equal(doc.listenerCount("contextmenu"), 1);
  assert.equal(doc.listenerCount("mouseup"), 0);
  assert.equal(win[gesture.INSTALL_KEY].version, "2.0.2");

  function fire(type, button) {
    doc.dispatch({
      type: type,
      button: button,
      isTrusted: true,
      defaultPrevented: false,
      preventDefault: function () { this.defaultPrevented = true; },
    });
  }

  time = 0;
  fire("mousedown", RIGHT);
  fire("mouseup", RIGHT);
  fire("auxclick", RIGHT);
  fire("contextmenu", RIGHT);
  time = 200;
  fire("mouseup", RIGHT);
  fire("contextmenu", RIGHT);

  assert.deepEqual(sent, ["alpha"]);
});
