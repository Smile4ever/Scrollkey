"use strict";
// Runs options.html and options.js in jsdom with a fake browser API
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const ROOT = path.join(__dirname, "..");
const HTML = fs.readFileSync(path.join(ROOT, "options.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
const SOURCE = fs.readFileSync(path.join(ROOT, "options.js"), "utf8");
const MESSAGES = JSON.parse(fs.readFileSync(path.join(ROOT, "_locales/en/messages.json"), "utf8"));
const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

async function page(stored){
	const dom = new JSDOM(HTML, { url: "moz-extension://scrollkey/options.html", runScripts: "outside-only" });
	const w = dom.window;
	let store = Object.assign({}, stored);
	w.browser = {
		storage: {
			sync: {
				get: async () => Object.assign({}, store),
				set: async (values) => { store = Object.assign({}, store, values); }
			},
			onChanged: { addListener: () => {} }
		},
		runtime: { getManifest: () => ({ version: "3.2.0" }) },
		i18n: { getMessage: (key) => MESSAGES[key] ? MESSAGES[key].message : "" }
	};
	w.eval(SOURCE);
	await tick();

	const $ = (selector) => w.document.querySelector(selector);
	const input = (element, value) => {
		if(element.type === "checkbox") element.checked = value;
		else element.value = value;
		element.dispatchEvent(new w.Event("input", { bubbles: true }));
	};
	const pressKey = (element, keyCode, key) => {
		element.dispatchEvent(new w.KeyboardEvent("keydown", { keyCode, key, bubbles: true, cancelable: true }));
	};
	const save = async () => {
		$("form").dispatchEvent(new w.Event("submit", { cancelable: true }));
		await tick();
	};
	return { w, $, input, pressKey, save, store: () => store };
}

test("options: shows the stored preferences, with the default for missing ones", async () => {
	const p = await page({ scrollkey_scrollvalue: "250", scrollkey_smooth_scrolling: true });
	assert.strictEqual(p.$("#optionsform").hidden, false);
	assert.strictEqual(p.$("#scrollkey_scrollvalue").value, "250");
	assert.strictEqual(p.$("#scrollkey_scrollvalue_shift").value, "400");
	assert.strictEqual(p.$("#scrollkey_smooth_scrolling").checked, true);
	assert.strictEqual(p.$("#scrollkey_scrollvaluedown").value, "J");
	assert.strictEqual(p.$("#version").textContent, "3.2.0");
	assert.strictEqual(p.$("button.save").disabled, true);
});

test("options: the shortcuts show the chosen keys", async () => {
	const p = await page({ scrollkey_scrollvaluedown: 78, scrollkey_scrollvalueup: 77 });
	assert.strictEqual(p.$('.shortcut[data-modifier="Shift"]').textContent, "Shift+N / Shift+M");
	p.pressKey(p.$("#scrollkey_scrollvalueup"), 85, "u");
	assert.strictEqual(p.$('.shortcut[data-modifier=""]').textContent, "N / U");
	p.input(p.$("#scrollkey_scroll_pagedown_pageup"), true);
	assert.strictEqual(p.$('.shortcut[data-modifier=""]').textContent, "N / U / PageDown / PageUp");
});

test("options: changes enable the save bar, saving stores them as numbers", async () => {
	const p = await page({});
	p.input(p.$("#scrollkey_scrollvalue"), "300");
	assert.strictEqual(p.$("button.save").disabled, false);
	assert.strictEqual(p.$("#save_status").textContent, MESSAGES.unsaved_changes.message);

	await p.save();
	assert.strictEqual(p.store().scrollkey_scrollvalue, 300);
	assert.strictEqual(p.$("button.save").disabled, true);
	assert.strictEqual(p.$("#save_status").textContent, MESSAGES.notify_preferences_saved.message);
});

test("options: undo changes restores the saved preferences", async () => {
	const p = await page({ scrollkey_blacklist: "evernote.com" });
	p.input(p.$("#scrollkey_blacklist"), "");
	p.input(p.$("#scrollkey_horizontal_scroll_alt"), true);
	p.$("#revert_changes").click();
	assert.strictEqual(p.$("#scrollkey_blacklist").value, "evernote.com");
	assert.strictEqual(p.$("#scrollkey_horizontal_scroll_alt").checked, false);
	assert.strictEqual(p.$("button.save").disabled, true);
});

test("options: press a key to choose it; modifiers and g are ignored", async () => {
	const p = await page({});
	const down = p.$("#scrollkey_scrollvaluedown");
	p.pressKey(down, 16, "Shift");
	p.pressKey(down, 71, "g");
	assert.strictEqual(down.value, "J");
	p.pressKey(down, 40, "ArrowDown");
	assert.strictEqual(down.value, "↓");
	await p.save();
	assert.strictEqual(p.store().scrollkey_scrollvaluedown, 40);
});

test("options: the same key for down and up restores the default keys", async () => {
	const p = await page({});
	p.pressKey(p.$("#scrollkey_scrollvaluedown"), 75, "k");
	await p.save();
	assert.strictEqual(p.store().scrollkey_scrollvaluedown, 74);
	assert.strictEqual(p.store().scrollkey_scrollvalueup, 75);
	assert.strictEqual(p.$("#scrollkey_scrollvaluedown").value, "J");
});

test("options: restore defaults fills in the defaults, saving keeps them", async () => {
	const p = await page({ scrollkey_scrollvalue: 100, scrollkey_scrollvaluedown: 78, scrollkey_blacklist: "a.com" });
	p.$("#restore_defaults").click();
	assert.strictEqual(p.$("#scrollkey_scrollvalue").value, "400");
	assert.strictEqual(p.$("button.save").disabled, false);
	await p.save();
	assert.strictEqual(p.store().scrollkey_scrollvalue, 400);
	assert.strictEqual(p.store().scrollkey_scrollvaluedown, 74);
	assert.strictEqual(p.store().scrollkey_blacklist, "");
});

test("options: an empty or invalid scroll value is saved as the default", async () => {
	const p = await page({});
	p.input(p.$("#scrollkey_scrollvalue_shift"), "");
	p.input(p.$("#scrollkey_scrollvalue"), "250");
	await p.save();
	assert.strictEqual(p.store().scrollkey_scrollvalue_shift, 400);
});
