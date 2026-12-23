"use strict";
// Runs background.js with a fake browser API
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SOURCE = fs.readFileSync(path.join(__dirname, "..", "background.js"), "utf8");
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function run(options){
	const calls = { menus: [], optionsOpened: 0, notifications: [] };
	const listeners = {};
	const on = (name) => ({ addListener: (f) => { listeners[name] = f; } });
	const browser = {
		runtime: {
			onMessage: on("message"),
			onInstalled: on("installed"),
			openOptionsPage: () => { calls.optionsOpened++; },
			getURL: (file) => "moz-extension://scrollkey/" + file
		},
		i18n: { getMessage: (key) => key },
		notifications: { create: async (id, o) => { calls.notifications.push(o); } }
	};
	browser.action = { onClicked: on("actionClicked") };
	if(options.firefox){
		browser.menus = {
			removeAll: async () => {},
			create: (item) => { calls.menus.push(item); },
			onClicked: on("menuClicked")
		};
	}
	vm.runInNewContext(SOURCE, { browser, globalThis: { browser }, console });
	return { calls, listeners };
}

test("background: Firefox has Preferences in the menu of the toolbar button", async () => {
	const { calls, listeners } = run({ firefox: true });
	listeners.installed({ reason: "install" });
	await tick();
	assert.deepStrictEqual(JSON.parse(JSON.stringify(calls.menus)), [{ id: "scrollkey-preferences", title: "preferences", contexts: ["action"] }]);

	listeners.menuClicked({ menuItemId: "scrollkey-preferences" });
	listeners.actionClicked();
	assert.strictEqual(calls.optionsOpened, 2);
});

test("background: Chrome has the toolbar button without an extra menu item, and notifications", async () => {
	const { calls, listeners } = run({ firefox: false });
	assert.strictEqual(listeners.installed, undefined);
	listeners.actionClicked();
	assert.strictEqual(calls.optionsOpened, 1);
	listeners.message({ action: "notify", data: "Saved preferences" });
	await tick();
	assert.strictEqual(calls.notifications[0].message, "Saved preferences");
	assert.strictEqual(calls.notifications[0].iconUrl, "moz-extension://scrollkey/icons/scrollkey-128.png");
});
