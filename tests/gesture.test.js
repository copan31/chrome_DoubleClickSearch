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
    contextmenu: [],
  };
  return {
    addEventListener(type, fn) {
      listeners[type].push(fn);
    },
    removeEventListener(type, fn) {
      const index = listeners[type].indexOf(fn);
      if (index >= 0) {
        listeners[type].splice(index, 1);
      }
    },
    dispatch(event) {
      listeners[event.type].slice().forEach(function (fn) {
        fn(event);
      });
    },
    listenerCount(type) {
      return listeners[type].length;
    },
  };
}

function harness(selectedText) {
  let time = 0;
  const sent = [];
  const timers = [];
  let nextTimer = 1;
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
    setTimer(fn, delay) {
      const id = nextTimer++;
      timers.push({ id: id, fn: fn, at: time + delay });
      return id;
    },
    clearTimer(id) {
      const index = timers.findIndex(function (timer) { return timer.id === id; });
      if (index >= 0) {
        timers.splice(index, 1);
      }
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
    // Run timers that are due at the current clock. A 0ms clear must not
    // win against a contextmenu that is still part of this click.
    flushDue() {
      const due = timers
        .filter(function (timer) { return timer.at <= time; })
        .sort(function (a, b) { return a.at - b.at; });
      due.forEach(function (timer) {
        const index = timers.indexOf(timer);
        if (index >= 0) {
          timers.splice(index, 1);
          timer.fn();
        }
      });
    },
  };
}

function windowsClick(h, button) {
  const down = h.fire("mousedown", button);
  const up = h.fire("mouseup", button);
  const menu = h.fire("contextmenu", button);
  return { down: down, up: up, menu: menu };
}

function linuxClick(h, button) {
  const down = h.fire("mousedown", button);
  const menu = h.fire("contextmenu", button);
  const up = h.fire("mouseup", button);
  return { down: down, menu: menu, up: up };
}

test("DOUBLE_CLICK_MS is 350", function () {
  assert.equal(gesture.DOUBLE_CLICK_MS, 350);
});

test("Windows: down, up, contextmenu, down, up, contextmenu searches once", function () {
  const h = harness("alpha");
  h.setTime(0);
  const first = windowsClick(h, RIGHT);
  h.setTime(200);
  h.flushDue();
  const second = windowsClick(h, RIGHT);

  assert.deepEqual(h.sent, ["alpha"]);
  assert.equal(first.down.defaultPrevented, false);
  assert.equal(first.up.defaultPrevented, false);
  assert.equal(first.menu.defaultPrevented, false);
  assert.equal(second.down.defaultPrevented, false);
  assert.equal(second.up.defaultPrevented, true);
  assert.equal(second.menu.defaultPrevented, true);
});

test("Windows contextmenu is still cancelled if it arrives on a later turn", function () {
  let reads = 0;
  const h = harness(function () {
    reads += 1;
    return reads === 1 ? "alpha" : "";
  });
  h.setTime(0);
  windowsClick(h, RIGHT);
  h.setTime(200);
  h.fire("mousedown", RIGHT);
  const up = h.fire("mouseup", RIGHT);
  h.flushDue();
  const menu = h.fire("contextmenu", RIGHT);

  assert.deepEqual(h.sent, ["alpha"]);
  assert.equal(up.defaultPrevented, true);
  assert.equal(menu.defaultPrevented, true);
});

test("Linux/macOS: down, contextmenu, up, down, contextmenu, up searches once", function () {
  const h = harness("beta");
  h.setTime(0);
  const first = linuxClick(h, RIGHT);
  h.setTime(200);
  const second = linuxClick(h, RIGHT);

  assert.deepEqual(h.sent, ["beta"]);
  assert.equal(first.down.defaultPrevented, false);
  assert.equal(first.menu.defaultPrevented, false);
  assert.equal(first.up.defaultPrevented, false);
  assert.equal(second.down.defaultPrevented, false);
  assert.equal(second.menu.defaultPrevented, true);
  assert.equal(second.up.defaultPrevented, true);
});

test("a single right-click does not search and does not cancel the menu", function () {
  const h = harness("alpha");
  h.setTime(0);
  const click = windowsClick(h, RIGHT);

  assert.deepEqual(h.sent, []);
  assert.equal(click.down.defaultPrevented, false);
  assert.equal(click.up.defaultPrevented, false);
  assert.equal(click.menu.defaultPrevented, false);
});

test("a right-click right after a drag-select does not search", function () {
  const h = harness("alpha");
  h.setTime(0);
  h.fire("mousedown", LEFT);
  h.setTime(40);
  h.fire("mouseup", LEFT);
  h.setTime(70);
  const click = windowsClick(h, RIGHT);

  assert.deepEqual(h.sent, []);
  assert.equal(click.up.defaultPrevented, false);
  assert.equal(click.menu.defaultPrevented, false);
});

test("a left or middle press cancels a right-click that was still waiting", function () {
  const h = harness("alpha");
  h.setTime(0);
  h.fire("mousedown", RIGHT);
  h.fire("mouseup", RIGHT);
  h.fire("contextmenu", RIGHT);

  h.setTime(100);
  h.fire("mousedown", LEFT);
  h.setTime(150);
  const afterLeft = windowsClick(h, RIGHT);
  assert.deepEqual(h.sent, []);
  assert.equal(afterLeft.menu.defaultPrevented, false);

  h.setTime(400);
  h.fire("mousedown", RIGHT);
  h.setTime(500);
  h.fire("mousedown", MIDDLE);
  h.setTime(560);
  const afterMiddle = linuxClick(h, RIGHT);
  assert.deepEqual(h.sent, []);
  assert.equal(afterMiddle.menu.defaultPrevented, false);
});

test("right-clicks more than 350ms apart do not search", function () {
  const h = harness("alpha");
  h.setTime(0);
  windowsClick(h, RIGHT);
  h.setTime(gesture.DOUBLE_CLICK_MS + 1);
  const second = windowsClick(h, RIGHT);

  assert.deepEqual(h.sent, []);
  assert.equal(second.menu.defaultPrevented, false);
});

test("a second right-click at exactly 350ms searches", function () {
  const h = harness("alpha");
  h.setTime(0);
  linuxClick(h, RIGHT);
  h.setTime(gesture.DOUBLE_CLICK_MS);
  linuxClick(h, RIGHT);

  assert.deepEqual(h.sent, ["alpha"]);
});

test("two separate double right-clicks search twice", function () {
  const h = harness("alpha");
  h.setTime(0);
  windowsClick(h, RIGHT);
  h.setTime(100);
  windowsClick(h, RIGHT);
  h.setTime(300);
  windowsClick(h, RIGHT);
  h.setTime(400);
  windowsClick(h, RIGHT);

  assert.deepEqual(h.sent, ["alpha", "alpha"]);
});

test("a double right-click with no selection leaves the menu alone", function () {
  const h = harness("");
  h.setTime(0);
  windowsClick(h, RIGHT);
  h.setTime(120);
  const second = windowsClick(h, RIGHT);

  assert.deepEqual(h.sent, []);
  assert.equal(second.up.defaultPrevented, false);
  assert.equal(second.menu.defaultPrevented, false);
});

test("untrusted events do not arm, reset, or search", function () {
  const h = harness("alpha");
  h.setTime(0);
  h.fire("mousedown", RIGHT, { isTrusted: false });
  h.setTime(80);
  h.fire("mousedown", RIGHT, { isTrusted: false });
  const fakeUp = h.fire("mouseup", RIGHT, { isTrusted: false });
  const fakeMenu = h.fire("contextmenu", RIGHT, { isTrusted: false });
  assert.deepEqual(h.sent, []);
  assert.equal(fakeUp.defaultPrevented, false);
  assert.equal(fakeMenu.defaultPrevented, false);

  h.setTime(200);
  h.fire("mousedown", RIGHT);
  h.setTime(250);
  h.fire("mousedown", LEFT, { isTrusted: false });
  h.setTime(300);
  windowsClick(h, RIGHT);
  assert.deepEqual(h.sent, ["alpha"]);
});

test("a finished double-click does not suppress the next single right-click", function () {
  const h = harness("alpha");
  h.setTime(0);
  windowsClick(h, RIGHT);
  h.setTime(200);
  windowsClick(h, RIGHT);
  h.setTime(500);
  const later = windowsClick(h, RIGHT);

  assert.deepEqual(h.sent, ["alpha"]);
  assert.equal(later.menu.defaultPrevented, false);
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

    let rejected = false;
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
    assert.equal(rejected, false);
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
  const overrides = {
    selectedText: function () { return "alpha"; },
    sendSearch: function (text) { sent.push(text); },
    now: function () { return time; },
    setTimer: function () { return 1; },
    clearTimer: function () {},
  };

  gesture.installContentScript(win, doc, overrides);
  gesture.installContentScript(win, doc, overrides);

  assert.equal(doc.listenerCount("mousedown"), 1);
  assert.equal(doc.listenerCount("mouseup"), 1);
  assert.equal(doc.listenerCount("contextmenu"), 1);
  assert.equal(win[gesture.INSTALL_KEY].version, "2.0.1");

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
  fire("contextmenu", RIGHT);
  time = 100;
  fire("mousedown", RIGHT);
  fire("mouseup", RIGHT);
  fire("contextmenu", RIGHT);

  assert.deepEqual(sent, ["alpha"]);
});
