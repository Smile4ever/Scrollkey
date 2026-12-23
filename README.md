Scrollkey
=============

Scroll pages vertically (down and up) and horizontally (left and right) in VIM style, using j and k shortcuts.

Due to technical limitations, Scrollkey does not work on:
- about: pages
- addons.mozilla.org
- error pages

## Features
* Some websites already register j and k shortcuts. Therefore, these alternative shortcuts are included:
    * scroll down: shift+j, alt+j
    * scroll up: shift+k, alt+k
* Change the scroll amount to anything you like.
* In the Scrollkey preferences you can set custom values for normal (j, k), shift (shift+j, shift+k) and alt (alt+j, alt+k).
* Use the normal scroll value as the scroll value for PageUp and PageDown.
* Change the scrolling method from vertical to horizontal for a shortcut
* Choose other keys instead of j and k.
* Scroll to the top with gg, scroll to the bottom with G (shift+g).
* Disable Scrollkey on specific websites (and their subdomains) using the domain blacklist.
* Scrollkey does not react while you are typing in a text field or rich text editor.

## Download

* Firefox: https://addons.mozilla.org/firefox/addon/scrollkey/
* Releases (Firefox and Chrome zips): https://github.com/Smile4ever/Scrollkey/releases

## Development

* `npm install` installs the test dependencies
* `npm test` runs the tests
* `npm run build` builds `web-ext-artifacts/scrollkey-<version>.firefox.zip` and `.chrome.zip`

The repository can be loaded in Firefox as a temporary add-on without building it. When a commit with a new version in `manifest.json` (and a matching section in `CHANGELOG.md`) is pushed to master, GitHub Actions creates the tag and the release.
