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
		"type": "value",
		"default": 400
	},
	"scrollkey_scrollvalue_shift": {
		"type": "value",
		"default": 400
	},
	"scrollkey_scrollvalue_alt": {
		"type": "value",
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

// Keys that cannot be used as a scroll key: modifiers and keys with a special meaning in Scrollkey
const RESERVED_KEYCODES = [16, 17, 18, 91, 92, 93, 224, 9, 27, 71];

/// Key capture
function keyCodeToLabel(keyCode, key){
	if(key && key.length === 1) return key.toUpperCase();
	if(key && key !== "Unidentified") return key;
	if((keyCode >= 48 && keyCode <= 57) || (keyCode >= 65 && keyCode <= 90)) return String.fromCharCode(keyCode);
	return "Keycode " + keyCode;
}

function setKeyCode(element, keyCode, key){
	element.dataset.keycode = keyCode;
	element.value = keyCodeToLabel(keyCode, key);
}

function initKeyCapture(){
	for(let element of document.querySelectorAll(".keycapture")){
		element.addEventListener("keydown", (e) => {
			if(e.key === "Tab") return; // keep keyboard navigation working
			e.preventDefault();
			if(RESERVED_KEYCODES.includes(e.keyCode)) return;
			setKeyCode(element, e.keyCode, e.key);
		});
	}
}

/// Preferences
function getValue(p){
	const element = document.getElementById(p);
	switch(PREFS[p].type){
		case "keycode":
			return parseInt(element.dataset.keycode, 10) || PREFS[p].default;
		case "checked":
			return element.checked;
		default:
			return element.value;
	}
}

function setValue(p, val){
	const element = document.getElementById(p);
	switch(PREFS[p].type){
		case "keycode":
			setKeyCode(element, parseInt(val, 10) || PREFS[p].default);
			break;
		case "checked":
			element.checked = val;
			break;
		default:
			element.value = val;
	}
}

function saveOptions(){
	const values = {};
	for(let p in PREFS) {
		values[p] = getValue(p);
	}

	if(values.scrollkey_scrollvaluedown === values.scrollkey_scrollvalueup){
		// Two identical keys make no sense, restore the defaults for both
		values.scrollkey_scrollvaluedown = PREFS.scrollkey_scrollvaluedown.default;
		values.scrollkey_scrollvalueup = PREFS.scrollkey_scrollvalueup.default;
		setValue("scrollkey_scrollvaluedown", values.scrollkey_scrollvaluedown);
		setValue("scrollkey_scrollvalueup", values.scrollkey_scrollvalueup);
	}

	browser.storage.sync.set(values)
		.then(() => browser.runtime.sendMessage({action: "notify", data: browser.i18n.getMessage("notify_preferences_saved")}))
		.catch(console.error);
}

function restoreOptions() {
	browser.storage.sync.get(Object.keys(PREFS)).then((result) => {
		for(let p in PREFS) {
			setValue(p, p in result ? result[p] : PREFS[p].default);
		}
	}).catch(console.error);
}

function i18n(){
	for(let element of document.querySelectorAll("[data-i18n]")){
		const message = browser.i18n.getMessage(element.getAttribute("data-i18n"));
		// Keep the English text from the HTML when there is no translation
		if(message){
			element.textContent = message;
		}
	}
}

function init(){
	restoreOptions();
	i18n();
	initKeyCapture();
	document.querySelector("form").style.display = "block";
	document.querySelector(".refreshOptions").style.display = "none";
}

window.addEventListener("DOMContentLoaded", init, { passive: true });
document.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); saveOptions(); }, { passive: false });
