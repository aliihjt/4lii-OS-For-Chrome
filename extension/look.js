// the one colour the person picked (Settings), on every page of the extension
const COLOURS = {ocean: '#1a73b8', sunset: '#c2461e', aurora: '#6b5ce0', rain: '#3d63c9', rose: '#c2417d', forest: '#23805a'};
function paint(name) {
    document.documentElement.style.setProperty('--accent', COLOURS[name] ?? COLOURS.ocean);
}
chrome.storage.local.get({colour: 'ocean'}).then(({colour}) => paint(colour));
chrome.storage.onChanged.addListener(change => change.colour && paint(change.colour.newValue));
