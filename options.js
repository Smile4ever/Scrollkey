// Chrome has no "browser" namespace; its "chrome" APIs return promises in Manifest V3
globalThis.browser = globalThis.browser || globalThis.chrome;

const PREFS = {
	"scrollkey_scrollvaluedown": {
		"type": "keycode",
		"default": 74
	},
	"scrollkey_scrollvalueup": {
		"type": "keycode",
		"default": 75
	},
	"scrollkey_scrollvalue": {
		"type": "number",
		"default": 400
	},
	"scrollkey_scrollvalue_shift": {
		"type": "number",
		"default": 400
	},
	"scrollkey_scrollvalue_alt": {
		"type": "number",
		"default": 400
	},
	"scrollkey_horizontal_scroll": {
		"type": "checked",
		"default": false
	},
	"scrollkey_horizontal_scroll_shift": {
		"type": "checked",
		"default": false
	},
	"scrollkey_horizontal_scroll_alt": {
		"type": "checked",
		"default": false
	},
	"scrollkey_scroll_pagedown_pageup": {
		"type": "checked",
		"default": false
	},
	"scrollkey_blacklist": {
		"type": "value",
		"default": ""
	},
	"scrollkey_smooth_scrolling": {
		"type": "checked",
		"default": false
	}
};

// Keys that cannot be used as a scroll key: modifiers and keys with a special meaning in Scrollkey (g for gg/G)
const RESERVED_KEYCODES = [9, 16, 17, 18, 27, 71, 91, 92, 93, 224];

// Names for keyCodes that are not a letter or a digit
const KEY_NAMES = {
	8: "Backspace", 13: "Enter", 32: "Space", 33: "PageUp", 34: "PageDown", 35: "End", 36: "Home",
	37: "←", 38: "↑", 39: "→", 40: "↓", 45: "Insert", 46: "Delete",
	59: ";", 61: "=", 173: "-", 186: ";", 187: "=", 188: ",", 189: "-", 190: ".", 191: "/", 192: "`",
	219: "[", 220: "\\", 221: "]", 222: "'"
};

// The preferences as they are stored, to know whether there are unsaved changes
let savedValues = null;

function message(key){
	return browser.i18n.getMessage(key);
}

function control(p){
	return document.getElementById(p);
}

/// Key capture
function keyCodeToLabel(keyCode){
	if((keyCode >= 48 && keyCode <= 57) || (keyCode >= 65 && keyCode <= 90)) return String.fromCharCode(keyCode);
	if(keyCode >= 96 && keyCode <= 105) return "Num " + (keyCode - 96);
	if(keyCode >= 112 && keyCode <= 123) return "F" + (keyCode - 111);
	return KEY_NAMES[keyCode] || "Keycode " + keyCode;
}

function setKeyCode(element, keyCode){
	element.dataset.keycode = keyCode;
	element.value = keyCodeToLabel(keyCode);
}

function initKeyCapture(){
	for(let element of document.querySelectorAll(".keycapture")){
		element.addEventListener("keydown", (e) => {
			if(e.key === "Tab") return; // keep keyboard navigation working
			e.preventDefault();
			if(RESERVED_KEYCODES.includes(e.keyCode) || e.ctrlKey || e.altKey || e.metaKey) return;
			setKeyCode(element, e.keyCode);
			formChanged();
		});
	}
}

// Under every scroll value: the shortcuts, for example Shift+J / Shift+K
function updateShortcuts(){
	let down = keyCodeToLabel(getValue("scrollkey_scrollvaluedown"));
	let up = keyCodeToLabel(getValue("scrollkey_scrollvalueup"));
	for(let element of document.querySelectorAll(".shortcut")){
		let modifier = element.dataset.modifier ? element.dataset.modifier + "+" : "";
		let keys = [modifier + down, modifier + up];
		if(!modifier && getValue("scrollkey_scroll_pagedown_pageup")) keys.push("PageDown", "PageUp");
		element.replaceChildren();
		keys.forEach((key, i) => {
			if(i > 0) element.append(" / ");
			let kbd = document.createElement("kbd");
			kbd.textContent = key;
			element.appendChild(kbd);
		});
	}
}

/// Preferences
function getValue(p){
	const element = control(p);
	switch(PREFS[p].type){
		case "keycode":
			return parseInt(element.dataset.keycode, 10) || PREFS[p].default;
		case "number": {
			let value = parseInt(element.value, 10);
			return isNaN(value) || value < 1 ? PREFS[p].default : value;
		}
		case "checked":
			return element.checked;
		default:
			return element.value;
	}
}

function setValue(p, val){
	const element = control(p);
	switch(PREFS[p].type){
		case "keycode":
			setKeyCode(element, parseInt(val, 10) || PREFS[p].default);
			break;
		case "number":
			element.value = parseInt(val, 10) || PREFS[p].default;
			break;
		case "checked":
			element.checked = val;
			break;
		default:
			element.value = val;
	}
}

function getFormValues(){
	const values = {};
	for(let p in PREFS) values[p] = getValue(p);
	return values;
}

function setFormValues(values){
	for(let p in PREFS) setValue(p, p in values ? values[p] : PREFS[p].default);
	formChanged();
}

function getDefaults(){
	const values = {};
	for(let p in PREFS) values[p] = PREFS[p].default;
	return values;
}

async function getPreferences(){
	const result = await browser.storage.sync.get(Object.keys(PREFS));
	const values = getDefaults();
	for(let p in PREFS){
		if(p in result && result[p] !== "") values[p] = result[p];
	}
	// Older versions stored numbers as text
	for(let p in PREFS){
		if(PREFS[p].type === "keycode" || PREFS[p].type === "number") values[p] = parseInt(values[p], 10) || PREFS[p].default;
	}
	return values;
}

function isDirty(){
	return savedValues != null && JSON.stringify(getFormValues()) !== JSON.stringify(savedValues);
}

/// Save bar
function formChanged(statusText){
	updateShortcuts();
	let dirty = isDirty();
	let status = document.querySelector("#save_status");
	if(statusText) status.textContent = statusText;
	else if(dirty) status.textContent = message("unsaved_changes");
	else if(status.textContent === message("unsaved_changes")) status.textContent = "";
	document.querySelector(".savebar").classList.toggle("dirty", dirty);
	document.querySelector("button.save").disabled = !dirty;
	document.querySelector("#revert_changes").disabled = !dirty;
}

async function saveOptions(){
	const values = getFormValues();

	if(values.scrollkey_scrollvaluedown === values.scrollkey_scrollvalueup){
		// Two identical keys make no sense, restore the defaults for both
		values.scrollkey_scrollvaluedown = PREFS.scrollkey_scrollvaluedown.default;
		values.scrollkey_scrollvalueup = PREFS.scrollkey_scrollvalueup.default;
	}

	try{
		await browser.storage.sync.set(values);
		savedValues = values;
		setFormValues(values);
		formChanged(message("notify_preferences_saved"));
	}catch(error){
		console.error(error);
	}
}

async function restoreOptions(){
	try{
		savedValues = await getPreferences();
		setFormValues(savedValues);
	}catch(error){
		console.error(error);
	}
}

function i18n(){
	for(let element of document.querySelectorAll("[data-i18n]")){
		const text = message(element.getAttribute("data-i18n"));
		// Keep the English text from the HTML when there is no translation
		if(text){
			element.textContent = text;
		}
	}
}

async function init(){
	i18n();
	initKeyCapture();
	document.querySelector("#version").textContent = browser.runtime.getManifest().version;
	await restoreOptions();
	document.querySelector("form").hidden = false;
	document.querySelector(".refreshOptions").hidden = true;
}

const form = document.querySelector("form");
form.addEventListener("input", () => formChanged());
form.addEventListener("change", () => formChanged());
form.addEventListener("submit", (e) => { e.preventDefault(); saveOptions(); });

document.querySelector("#revert_changes").addEventListener("click", () => setFormValues(savedValues));
document.querySelector("#restore_defaults").addEventListener("click", () => setFormValues(getDefaults()));

// Ask before closing the tab with unsaved changes
window.addEventListener("beforeunload", (e) => {
	if(isDirty()) e.preventDefault();
});

// Preferences changed somewhere else (another options tab, or Sync): show them when there are no unsaved changes here
browser.storage.onChanged.addListener(async (changes, area) => {
	if(area !== "sync" || savedValues == null) return;
	let dirty = isDirty();
	savedValues = await getPreferences();
	if(!dirty) setFormValues(savedValues);
	else formChanged();
});

if(document.readyState === "loading") window.addEventListener("DOMContentLoaded", init);
else init();
