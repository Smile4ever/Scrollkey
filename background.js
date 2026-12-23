// Chrome has no "browser" namespace; its "chrome" APIs return promises in Manifest V3
globalThis.browser = globalThis.browser || globalThis.chrome;

///Messages
// listen for messages from the content or options script
browser.runtime.onMessage.addListener(function(message) {
	switch (message.action) {
		case "notify":
			notify(message.data);
			break;
		default:
			break;
	}
});

/// Toolbar button (Firefox only, the Chrome build has no button)
// A click on the button opens the options, and its context menu has "Preferences"
if(browser.action && browser.action.onClicked){
	browser.action.onClicked.addListener(() => browser.runtime.openOptionsPage());
}

// Firefox for Android has no menus
if(browser.menus){
	// Menus are kept while the background page sleeps, so they are created once after installing or updating
	browser.runtime.onInstalled.addListener(() => {
		browser.menus.removeAll().then(() => {
			browser.menus.create({
				id: "scrollkey-preferences",
				title: browser.i18n.getMessage("preferences"),
				contexts: ["action"]
			});
		});
	});

	browser.menus.onClicked.addListener((info) => {
		if(info.menuItemId === "scrollkey-preferences") browser.runtime.openOptionsPage();
	});
}

/// Helper functions
function notify(message){
	if(!message) return;

	// browser.extension.getURL is not available in Manifest V3, use browser.runtime.getURL
	browser.notifications.create(message.substring(0, 20),
	{
		type: "basic",
		iconUrl: browser.runtime.getURL("icons/scrollkey-128.png"),
		title: "Scrollkey",
		message: message
	}).catch(console.error);
}
