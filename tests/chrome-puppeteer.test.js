"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const test = require("node:test");

const puppeteer = require("puppeteer-core");

const extensionPath = path.resolve(__dirname, "..");
const chromePath = process.env.CHROME_PATH || "/usr/bin/google-chrome";

const PAGE_HTML = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Double Click Search</title></head>
<body>
  <p id="text" style="font: 32px sans-serif; margin: 40px;">page-token</p>
  <input id="field" style="font: 32px sans-serif; margin: 40px;" value="input-token">
</body>
</html>`;

function delay(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function listen(server, host) {
  return new Promise(function (resolve) {
    server.listen(0, host, function () { resolve(server.address()); });
  });
}

async function pageUrls(browser) {
  const pages = await browser.pages();
  const urls = [];
  for (const page of pages) {
    try {
      urls.push(page.url());
    } catch (error) {
      urls.push("");
    }
  }
  return urls;
}

async function waitForToken(browser, token, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const urls = await pageUrls(browser);
    const match = urls.find(function (url) { return url.includes(token); });
    if (match) {
      return match;
    }
    await delay(100);
  }
  return "";
}

async function assertNoToken(browser, token, timeoutMs) {
  const found = await waitForToken(browser, token, timeoutMs);
  assert.equal(found, "", "did not expect a search for " + token + " but opened " + found);
}

async function boxCenter(page, selector) {
  const handle = await page.$(selector);
  assert.ok(handle, "missing " + selector);
  const box = await handle.boundingBox();
  assert.ok(box, "missing box for " + selector);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box: box };
}

async function rightClick(page, x, y) {
  await page.mouse.move(x, y);
  await page.mouse.down({ button: "right" });
  await page.mouse.up({ button: "right" });
}

async function doubleRightClick(page, x, y) {
  await rightClick(page, x, y);
  await delay(70);
  await rightClick(page, x, y);
}

async function selectPageText(page) {
  await page.evaluate(function () {
    const el = document.querySelector("#text");
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
}

async function selectField(page) {
  await page.evaluate(function () {
    const field = document.querySelector("#field");
    field.focus();
    field.setSelectionRange(0, field.value.length);
    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
    }
  });
}

async function waitForOpenTabScript(browser, pageUrl) {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const target = browser.targets().find(function (item) {
      return item.type() === "service_worker" && item.url().includes("background-doubleclicksearch");
    });
    if (target) {
      try {
        const worker = await target.worker();
        const ready = await worker.evaluate(async function (url) {
          const tabs = await chrome.tabs.query({ url: ["http://*/*", "https://*/*"] });
          const tab = tabs.find(function (item) {
            return item.url && item.url.indexOf(url) === 0;
          });
          if (!tab) {
            return false;
          }
          const injected = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: function () { return Boolean(globalThis.__doubleClickSearch); },
          });
          return Boolean(injected[0] && injected[0].result);
        }, pageUrl);
        if (ready) {
          return;
        }
      } catch (error) {
        // The worker may still be starting.
      }
    }
    await delay(100);
  }
  throw new Error("content script was not injected into the already-open tab");
}

async function closeSearchTabs(browser, keep) {
  const pages = await browser.pages();
  for (const page of pages) {
    if (page === keep) {
      continue;
    }
    let url = "";
    try {
      url = page.url();
    } catch (error) {
      url = "";
    }
    if (url.startsWith("http://127.0.0.1") || url === "about:blank" || url === "") {
      continue;
    }
    await page.close();
  }
}

test("Chrome double right-click searches, and a single click or drag-select does not", { timeout: 90000 }, async function () {
  const server = http.createServer(function (req, res) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(PAGE_HTML);
  });
  const address = await listen(server, "127.0.0.1");
  const pageUrl = "http://127.0.0.1:" + address.port + "/";

  const browser = await puppeteer.launch({
    browser: "chrome",
    executablePath: chromePath,
    headless: true,
    pipe: true,
    enableExtensions: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  try {
    // Open the tab before the extension exists. enableExtensions plus pipe is
    // what Chrome requires for Extensions.loadUnpacked. onInstalled should
    // inject into this tab; the manifest script does not.
    const page = await browser.newPage();
    await page.goto(pageUrl, { waitUntil: "load" });
    await browser.installExtension(extensionPath);
    await waitForOpenTabScript(browser, pageUrl);

    const textPoint = await boxCenter(page, "#text");

    await selectPageText(page);
    await rightClick(page, textPoint.x, textPoint.y);
    await assertNoToken(browser, "page-token", 1200);
    await page.keyboard.press("Escape");

    await page.mouse.move(textPoint.box.x + 2, textPoint.y);
    await page.mouse.down({ button: "left" });
    await page.mouse.move(textPoint.box.x + textPoint.box.width - 2, textPoint.y, { steps: 8 });
    await page.mouse.up({ button: "left" });
    await rightClick(page, textPoint.x, textPoint.y);
    await assertNoToken(browser, "page-token", 1200);
    await page.keyboard.press("Escape");

    await selectPageText(page);
    // Linux Chrome still delivers the second mousedown. The Windows sequence,
    // where that mousedown never arrives, is replayed in tests/gesture.test.js.
    await doubleRightClick(page, textPoint.x, textPoint.y);
    const pageSearch = await waitForToken(browser, "page-token", 8000);
    assert.ok(pageSearch, "expected a search tab for the page selection, urls=" + (await pageUrls(browser)).join(" | "));
    await closeSearchTabs(browser, page);

    const fieldPoint = await boxCenter(page, "#field");
    await selectField(page);
    await doubleRightClick(page, fieldPoint.x, fieldPoint.y);
    const fieldSearch = await waitForToken(browser, "input-token", 8000);
    assert.ok(fieldSearch, "expected a search tab for the input selection, urls=" + (await pageUrls(browser)).join(" | "));
    await closeSearchTabs(browser, page);

    // A normal navigation uses the manifest content script, not onInstalled.
    await page.reload({ waitUntil: "load" });
    await waitForOpenTabScript(browser, pageUrl);
    const reloaded = await boxCenter(page, "#text");
    await selectPageText(page);
    await doubleRightClick(page, reloaded.x, reloaded.y);
    const afterNavigation = await waitForToken(browser, "page-token", 8000);
    assert.ok(afterNavigation, "expected a search after a normal page load, urls=" + (await pageUrls(browser)).join(" | "));
  } finally {
    await browser.close();
    await new Promise(function (resolve) { server.close(resolve); });
  }
});
