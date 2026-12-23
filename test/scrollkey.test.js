"use strict";
// Runs scrollkey.js (the content script) in jsdom with a fake browser API
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const SOURCE = fs.readFileSync(path.join(__dirname, "..", "scrollkey.js"), "utf8");
const DEFAULT_HTML = '<body><p>x</p><input id="i"><div id="ce" contenteditable="true">t</div></body>';
const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

async function page(url, stored, html){
	const dom = new JSDOM(html || DEFAULT_HTML, { url, runScripts: "outside-only" });
	const w = dom.window;
	const scrolls = [];
	const messages = [];
	const listeners = [];
	let store = Object.assign({}, stored);

	w.scrollBy = (o) => scrolls.push(o);
	w.scrollTo = (o) => scrolls.push({ to: o });
	w.innerHeight = 500;
	Object.defineProperty(w.document.documentElement, "scrollHeight", { value: 3000, configurable: true });
	w.browser = {
		storage: { sync: { get: async () => store }, onChanged: { addListener: (f) => listeners.push(f) } },
		runtime: { sendMessage: async (m) => messages.push(m) },
		i18n: { getMessage: (k) => k }
	};
	w.eval(SOURCE);
	await tick();

	const key = (keyCode, options, target) => {
		const event = new w.KeyboardEvent("keydown", Object.assign({ keyCode, bubbles: true, cancelable: true }, options));
		(target || w.document.body).dispatchEvent(event);
		return event.defaultPrevented;
	};
	const change = async (newStore) => {
		store = Object.assign({}, newStore);
		listeners.forEach((f) => f({}, "sync"));
		await tick();
	};
	const el = (id) => w.document.getElementById(id);
	return { w, scrolls, messages, key, change, el };
}

test("scrollkey: j and k scroll the default value", async () => {
	const p = await page("https://example.com/");
	assert.ok(p.key(74));
	assert.strictEqual(p.scrolls[0].top, 400);
	assert.ok(p.key(75));
	assert.strictEqual(p.scrolls[1].top, -400);
});

test("scrollkey: shift and alt scroll, ctrl is ignored", async () => {
	const p = await page("https://example.com/", { scrollkey_scrollvalue_shift: 100, scrollkey_scrollvalue_alt: 200 });
	p.key(74, { shiftKey: true });
	p.key(74, { altKey: true });
	p.key(74, { ctrlKey: true });
	assert.deepStrictEqual(p.scrolls.map((s) => s.top), [100, 200]);
});

test("scrollkey: no scrolling while typing in a text field", async () => {
	const p = await page("https://example.com/");
	p.el("i").focus();
	p.key(74, {}, p.el("i"));
	p.el("ce").focus();
	p.key(74, {}, p.el("ce"));
	assert.strictEqual(p.scrolls.length, 0);
});

test("scrollkey: no scrolling in a rich text editor with an editable body (Evernote, firefoxaddons#152)", async () => {
	const p = await page("about:blank", {}, '<body contenteditable="true">note</body>');
	p.key(74);
	assert.strictEqual(p.scrolls.length, 0);
});

test("scrollkey: blacklist with newlines and www", async () => {
	const p = await page("https://www.evernote.com/client/web", { scrollkey_blacklist: "facebook.com\nevernote.com" });
	p.key(74);
	assert.strictEqual(p.scrolls.length, 0);
});

test("scrollkey: blacklist covers subdomains and changes apply without reloading", async () => {
	const p = await page("https://app.evernote.com/", { scrollkey_blacklist: "facebook.com, evernote.com" });
	p.key(74);
	assert.strictEqual(p.scrolls.length, 0);
	await p.change({});
	p.key(74);
	assert.strictEqual(p.scrolls.length, 1);
	await p.change({ scrollkey_blacklist: "evernote.com" });
	p.key(74);
	assert.strictEqual(p.scrolls.length, 1);
});

test("scrollkey: blacklist doesn't match other domains that end with the same text", async () => {
	const p = await page("https://notevernote.com/", { scrollkey_blacklist: "evernote.com" });
	p.key(74);
	assert.strictEqual(p.scrolls.length, 1);
});

test("scrollkey: custom keys and values, also when stored as strings (firefoxaddons#81)", async () => {
	const p = await page("https://example.com/", { scrollkey_scrollvaluedown: "78", scrollkey_scrollvalueup: "77", scrollkey_scrollvalue: "250" });
	p.key(74);
	p.key(78);
	p.key(77);
	assert.deepStrictEqual(p.scrolls.map((s) => s.top), [250, -250]);
});

test("scrollkey: gg scrolls to the top, G to the bottom", async () => {
	const p = await page("https://example.com/");
	p.key(71);
	assert.strictEqual(p.scrolls.length, 0);
	p.key(71);
	assert.strictEqual(p.scrolls.at(-1).to.top, 0);
	p.key(71, { shiftKey: true });
	assert.strictEqual(p.scrolls.at(-1).to.top, 3000);
});

test("scrollkey: PageDown and PageUp only when enabled", async () => {
	let p = await page("https://example.com/");
	assert.ok(!p.key(34));
	assert.strictEqual(p.scrolls.length, 0);

	p = await page("https://example.com/", { scrollkey_scroll_pagedown_pageup: true });
	assert.ok(p.key(34));
	assert.ok(p.key(33));
	assert.deepStrictEqual(p.scrolls.map((s) => s.top), [400, -400]);
});

test("scrollkey: notification when the page cannot scroll, only once", async () => {
	const p = await page("https://example.com/");
	Object.defineProperty(p.w.document.documentElement, "scrollHeight", { value: 0 });
	assert.ok(!p.key(74));
	p.key(74);
	assert.strictEqual(p.messages.length, 1);
	assert.strictEqual(p.messages[0].data, "notify_tip_vertical");
});
