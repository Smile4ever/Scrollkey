"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const LOCALES = fs.readdirSync(path.join(ROOT, "_locales"));
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const en = JSON.parse(read("_locales/en/messages.json"));

test("locales: every messages.json is valid JSON", () => {
	for(let locale of LOCALES){
		assert.doesNotThrow(() => JSON.parse(read("_locales/" + locale + "/messages.json")), locale);
	}
});

test("locales: every data-i18n key in options.html is in the English messages", () => {
	let keys = [...read("options.html").matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
	assert.ok(keys.length > 0);
	for(let key of keys) assert.ok(en[key], "Missing English message: " + key);
});

test("locales: every getMessage key in the scripts is in the English messages", () => {
	for(let file of ["scrollkey.js", "options.js", "background.js"]){
		for(let m of read(file).matchAll(/getMessage\("([^"]+)"\)/g)){
			assert.ok(en[m[1]], "Missing English message in " + file + ": " + m[1]);
		}
	}
	// notifyOnce() passes these keys
	for(let key of ["notify_tip_horizontal", "notify_tip_vertical"]) assert.ok(en[key], key);
});

test("locales: the manifest description exists in every locale", () => {
	for(let locale of LOCALES){
		let messages = JSON.parse(read("_locales/" + locale + "/messages.json"));
		assert.ok(messages.extensionDescription, locale);
	}
});
