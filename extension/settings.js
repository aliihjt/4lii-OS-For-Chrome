// the person's choices: the "In …" language, the start page, where it searches, the colour (#language, #startpage, #engine-pick, #colours)
async function settingsPart() {
    const $ = id => document.getElementById(id);
    const now = await chrome.storage.local.get({language: 'fa', startpage: true, engine: 'duck', colour: 'ocean'});
    if ($('language')) {
        for (const [code, name] of Object.entries(LANGUAGES)) $('language').append(new Option(name, code));
        $('language').value = LANGUAGES[now.language] ? now.language : 'fa';
        $('language').onchange = () => chrome.storage.local.set({language: $('language').value});
    }
    if ($('startpage')) {
        $('startpage').checked = now.startpage;
        $('startpage').onchange = () => chrome.storage.local.set({startpage: $('startpage').checked});
    }
    if ($('engine-pick')) {
        for (const [id, [name]] of Object.entries(ENGINES)) $('engine-pick').append(new Option(name, id));
        $('engine-pick').value = ENGINES[now.engine] ? now.engine : 'duck';
        $('engine-pick').onchange = () => chrome.storage.local.set({engine: $('engine-pick').value});
    }
    if ($('colours')) {
        for (const [name, hex] of Object.entries(COLOURS)) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'swatch';
            b.style.background = hex;
            b.title = name[0].toUpperCase() + name.slice(1);
            b.setAttribute('aria-label', b.title);
            b.setAttribute('aria-pressed', String(name === now.colour));
            b.onclick = () => {
                chrome.storage.local.set({colour: name});
                $('colours').querySelectorAll('.swatch').forEach(s => s.setAttribute('aria-pressed', String(s === b)));
            };
            $('colours').append(b);
        }
    }
}
