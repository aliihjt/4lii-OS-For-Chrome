// The 4lii OS start page. Turned off in Settings, a new tab shows the browser's own page instead.
const $ = id => document.getElementById(id);

chrome.storage.local.get({startpage: true, engine: 'duck'}).then(async ({startpage, engine}) => {
    if (!startpage) {
        const tab = await chrome.tabs.getCurrent();
        chrome.tabs.update(tab.id, {url: 'chrome://new-tab-page/'});
        return;
    }
    document.body.hidden = false;
    for (const [id, [name]] of Object.entries(ENGINES)) $('engine').append(new Option(name, id));
    $('engine').value = ENGINES[engine] ? engine : 'duck';
    $('words').focus();
});
$('engine').addEventListener('change', () => {
    chrome.storage.local.set({engine: $('engine').value});
    $('words').focus();
});

$('search').addEventListener('submit', event => {
    event.preventDefault();
    const words = $('words').value.trim();
    if (!words) return;
    const address = /^https?:\/\/\S+$/i.test(words) ? words : /^[^\s/?#]+\.[^\s/?#.]{2,}([/?#]\S*)?$/.test(words) || /^localhost(:\d+)?(\/\S*)?$/.test(words) ? `https://${words}`.replace('https://localhost', 'http://localhost') : '';
    location.href = address || ENGINES[$('engine').value][1] + encodeURIComponent(words);
});

chrome.topSites.get(sites => {
    const shown = sites.filter(s => /^https?:/.test(s.url) && !/webstore/.test(s.url)).slice(0, 12);
    $('empty').hidden = shown.length > 0;
    for (const {url, title} of shown) {
        const a = document.createElement('a'), tile = document.createElement('span'), img = document.createElement('img'), name = document.createElement('b');
        a.href = url;
        a.title = title || url;
        img.src = chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(url)}&size=64`);
        img.alt = '';
        name.textContent = title?.split(/ [|·–—-] /)[0] || new URL(url).hostname.replace(/^www\./, '');
        tile.append(img);
        a.append(tile, name);
        $('sites').append(a);
    }
});
