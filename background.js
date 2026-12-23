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
