// Chrome has no "browser" namespace; its "chrome" APIs return promises in Manifest V3
globalThis.browser = globalThis.browser || globalThis.chrome;

/// Constants
const UP = -1;
const DOWN = 1;
const KEYCODE_G = 71;
const KEYCODE_PAGEUP = 33;
const KEYCODE_PAGEDOWN = 34;
const DOUBLE_KEYDOWN_THRESHOLD = 250;

const DEFAULTS = {
	scrollkey_horizontal_scroll: false,
	scrollkey_horizontal_scroll_shift: false,
	scrollkey_horizontal_scroll_alt: false,
	scrollkey_scrollvaluedown: 74, // j
	scrollkey_scrollvalueup: 75, // k
	scrollkey_scrollvalue: 400,
	scrollkey_scrollvalue_shift: 400,
	scrollkey_scrollvalue_alt: 400,
	scrollkey_scroll_pagedown_pageup: false,
	scrollkey_blacklist: "",
	scrollkey_smooth_scrolling: false
};

/// State
let prefs = Object.assign({}, DEFAULTS);
let blacklist = [];
let registered = false;
let alreadyNotifiedStatus = "";
let lastG = 0;

/// Preferences
function toNumber(value, defaultValue){
	const n = parseInt(value, 10);
	return isNaN(n) ? defaultValue : n;
}

function parseBlacklist(value){
	// Accept commas, spaces and newlines as separators
	return String(value || "")
		.split(/[\s,]+/)
		.map((site) => site.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split("/")[0])
		.filter((site) => site.length > 0);
}

function applyPrefs(result){
	prefs = Object.assign({}, DEFAULTS);
	for(let p in DEFAULTS){
		if(result[p] !== undefined && result[p] !== ""){
			prefs[p] = result[p];
		}
	}

	for(let p of ["scrollkey_scrollvaluedown", "scrollkey_scrollvalueup", "scrollkey_scrollvalue", "scrollkey_scrollvalue_shift", "scrollkey_scrollvalue_alt"]){
		prefs[p] = toNumber(prefs[p], DEFAULTS[p]);
	}

	blacklist = parseBlacklist(prefs.scrollkey_blacklist);
}

function isBlacklisted(){
	let hostname = window.location.hostname;
	if(!hostname){
		// about:blank / srcdoc frames inherit the origin of their parent
		try{
			hostname = window.top.location.hostname;
		}catch(ex){
			return false;
		}
	}
	hostname = hostname.toLowerCase().replace(/^www\./, "");

	// Blacklisting example.com also blacklists all subdomains of example.com
	return blacklist.some((site) => hostname === site || hostname.endsWith("." + site));
}

function updateRegistration(){
	const shouldRegister = !isBlacklisted();
	if(shouldRegister && !registered){
		window.addEventListener("keydown", onKeydown);
		registered = true;
	}else if(!shouldRegister && registered){
		window.removeEventListener("keydown", onKeydown);
		registered = false;
	}
}

function init(){
	browser.storage.sync.get(Object.keys(DEFAULTS)).then((result) => {
		applyPrefs(result);
		updateRegistration();
	}).catch(console.error);

	// Apply changed preferences (including the blacklist) without reloading the page
	browser.storage.onChanged.addListener((changes, area) => {
		if(area !== "sync") return;
		browser.storage.sync.get(Object.keys(DEFAULTS)).then((result) => {
			applyPrefs(result);
			updateRegistration();
		}).catch(console.error);
	});
}
init();

function sendMessage(action, data){
	browser.runtime.sendMessage({"action": action, "data": data}).catch(() => {});
}

/// Focus handling
function getDeepActiveElement(doc){
	let active = doc.activeElement;
	while(active && active.shadowRoot && active.shadowRoot.activeElement){
		active = active.shadowRoot.activeElement;
	}
	return active;
}

function isEditable(element){
	if(!element) return false;
	if(element.isContentEditable) return true;
	if(element.closest){
		const editableHost = element.closest("[contenteditable]");
		if(editableHost && editableHost.getAttribute("contenteditable") !== "false") return true;
	}

	const tagName = element.tagName ? element.tagName.toLowerCase() : "";
	if(tagName === "input" || tagName === "textarea" || tagName === "select") return true;

	const role = element.getAttribute ? element.getAttribute("role") : null;
	return role === "textbox" || role === "searchbox" || role === "combobox";
}

// Only react to shortcuts when the user is not typing and nothing else has focus
function shouldIgnoreEvent(event){
	if(event.defaultPrevented || event.isComposing) return true;

	const doc = document;
	if(doc.designMode === "on") return true;

	const active = getDeepActiveElement(doc);
	const target = event.composedPath ? event.composedPath()[0] : event.target;
	if(isEditable(active) || isEditable(target)) return true;

	// Keep the original behaviour: only scroll when no element (other than the page itself) has focus
	return active && active !== doc.body && active !== doc.documentElement;
}

/// Scrolling
function getScrollValue(id){
	if (id == 1) return prefs.scrollkey_scrollvalue_shift;
	if (id == 2) return prefs.scrollkey_scrollvalue_alt;
	return prefs.scrollkey_scrollvalue;
}

function getHorizontalScroll(id){
	if (id == 1) return prefs.scrollkey_horizontal_scroll_shift;
	if (id == 2) return prefs.scrollkey_horizontal_scroll_alt;
	return prefs.scrollkey_horizontal_scroll;
}

function getScrollBehaviour(){
	return prefs.scrollkey_smooth_scrolling ? "smooth" : "auto";
}

function notifyOnce(status){
	// Don't show the same notification twice in a row for this page
	if(alreadyNotifiedStatus !== status){
		sendMessage("notify", browser.i18n.getMessage(status));
	}
	alreadyNotifiedStatus = status;
}

function scrollDownOrUp(id, factor){
	const scrollValue = getScrollValue(id);
	const body = document.body;
	const root = document.documentElement;
	if(!body || !root) return false;

	if(getHorizontalScroll(id)){
		window.scrollBy({
			left: scrollValue * factor,
			behavior: getScrollBehaviour(),
		});

		const limit = Math.max(body.scrollWidth, body.offsetWidth, root.clientWidth, root.scrollWidth, root.offsetWidth) - window.innerWidth;
		if(limit <= 0){
			// "This page cannot be scrolled horizontally. Change the preferences to scroll vertically or try another shortcut."
			notifyOnce("notify_tip_horizontal");
			return false;
		}
	}else{
		window.scrollBy({
			top: scrollValue * factor,
			behavior: getScrollBehaviour(),
		});

		// https://stackoverflow.com/questions/17688595/finding-the-maximum-scroll-position-of-a-page
		const limit = Math.max(body.scrollHeight, body.offsetHeight, root.clientHeight, root.scrollHeight, root.offsetHeight) - window.innerHeight;
		if(limit <= 0){
			// "This page cannot be scrolled vertically. Change the preferences to scroll horizontally or try another shortcut."
			notifyOnce("notify_tip_vertical");
			return false;
		}
	}

	return true;
}

function onKeydown(event){
	if (event.ctrlKey || event.metaKey || shouldIgnoreEvent(event)){
		return;
	}

	// modifier: normal = 0, shift = 1, alt = 2
	let modifier = -1;
	if(!event.shiftKey && !event.altKey) modifier = 0;
	if(event.shiftKey && !event.altKey) modifier = 1;
	if(event.altKey && !event.shiftKey) modifier = 2;
	if(modifier === -1) return;

	const keyCode = event.keyCode;
	let ok = false;

	if(keyCode == prefs.scrollkey_scrollvaluedown){
		ok = scrollDownOrUp(modifier, DOWN);
	}else if(keyCode == prefs.scrollkey_scrollvalueup){
		ok = scrollDownOrUp(modifier, UP);
	}else if(keyCode == KEYCODE_G && modifier === 0){
		// gg = scroll to top
		const now = Date.now();
		if(now - lastG < DOUBLE_KEYDOWN_THRESHOLD){
			window.scrollTo({top: 0, behavior: getScrollBehaviour()});
		}
		lastG = now;
	}else if(keyCode == KEYCODE_G && modifier === 1){
		// G = shift + g = scroll to bottom
		window.scrollTo({top: document.documentElement.scrollHeight, behavior: getScrollBehaviour()});
	}else if(modifier === 0 && prefs.scrollkey_scroll_pagedown_pageup){
		if(keyCode == KEYCODE_PAGEDOWN){
			ok = scrollDownOrUp(0, DOWN);
		}else if(keyCode == KEYCODE_PAGEUP){
			ok = scrollDownOrUp(0, UP);
		}
	}

	// don't allow for double actions for a single event
	if(ok){
		event.preventDefault();
	}
}
