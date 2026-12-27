// The helper on this computer: the installer made for this extension's ID, its command, and the check.
// Used by the welcome tour and by Settings (both have the same element ids).
const HELPER_HOST = 'io.github.aliihjt.fourlii_os_for_chrome';
const SYSTEMS = {
    linux: {file: '4lii-helper.sh', template: 'helper/install.sh', run: path => `bash "${path}"`,
        terminal: 'Open a terminal (Ctrl+Alt+T), paste this and press Enter:',
        claude: 'curl -fsSL https://claude.ai/install.sh | bash', where: 'a terminal (Ctrl+Alt+T)'},
    mac: {file: '4lii-helper.sh', template: 'helper/install.sh', run: path => `bash "${path}"`,
        terminal: 'Open Terminal (Command+Space, type Terminal), paste this and press Enter:',
        claude: 'curl -fsSL https://claude.ai/install.sh | bash', where: 'Terminal'},
    win: {file: '4lii-helper.ps1', template: 'helper/install.ps1', run: path => `powershell -ExecutionPolicy Bypass -File "${path}"`,
        terminal: 'Open PowerShell (Windows key, type PowerShell), paste this and press Enter:',
        claude: 'irm https://claude.ai/install.ps1 | iex', where: 'PowerShell'},
};

async function system() {
    const {os} = await chrome.runtime.getPlatformInfo();
    return SYSTEMS[os] ? os : null;  // ChromeOS, Android and others can't run the helper
}

async function installer(os) {
    const text = async path => (await fetch(chrome.runtime.getURL(path))).text();
    const [template, host] = await Promise.all([text(SYSTEMS[os].template), text('helper/host.py')]);
    // split + join, not replace: the helper's code may hold "$&" and other replacement patterns
    return template.split('@@ID@@').join(chrome.runtime.id).split('@@HOST_PY@@').join(host.replace(/\n$/, ''));
}

// saves the installer in Downloads (always the same name) and gives back the full path
async function downloadInstaller(os) {
    const url = URL.createObjectURL(new Blob([await installer(os)], {type: 'application/octet-stream'}));
    try {
        const id = await chrome.downloads.download({url, filename: SYSTEMS[os].file, conflictAction: 'overwrite', saveAs: false});
        await new Promise((done, fail) => {
            const watch = change => {
                if (change.id !== id || !change.state) return;
                if (change.state.current === 'complete' || change.state.current === 'interrupted') {
                    chrome.downloads.onChanged.removeListener(watch);
                    change.state.current === 'complete' ? done() : fail(new Error('The download was stopped.'));
                }
            };
            chrome.downloads.onChanged.addListener(watch);
            chrome.downloads.search({id}).then(([item]) => item?.state === 'complete' && (chrome.downloads.onChanged.removeListener(watch), done()));
        });
        const [item] = await chrome.downloads.search({id});
        return item.filename;
    } finally {
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
}

// {ok, claude}: the helper answered (claude: Claude Code was found); throws when there is no helper
async function checkHelper() {
    return chrome.runtime.sendNativeMessage(HELPER_HOST, {kind: 'hello'});
}

function copyButton(button, text) {
    button.onclick = async () => {
        await navigator.clipboard.writeText(text());
        const was = button.textContent;
        button.textContent = 'Copied';
        setTimeout(() => (button.textContent = was), 1500);
    };
}

// wires the helper part of a page: #claude-cmd, #claude-copy, #get, #terminal, #run-cmd, #run-copy, #check, #status
async function helperPart() {
    const $ = id => document.getElementById(id);
    const os = await system();
    if (!os) {
        document.querySelectorAll('.needs-pc').forEach(e => (e.hidden = true));
        $('status').textContent = 'The helper runs on Windows, macOS and Linux. On this device, Claude can’t be asked from the panel.';
        return;
    }
    const info = SYSTEMS[os];
    $('claude-cmd').textContent = info.claude;
    document.querySelectorAll('.where').forEach(e => (e.textContent = info.where));
    copyButton($('claude-copy'), () => info.claude);
    copyButton($('run-copy'), () => $('run-cmd').textContent);
    $('get').onclick = async () => {
        $('get').disabled = true;
        try {
            const path = await downloadInstaller(os);
            $('terminal').textContent = info.terminal;
            $('run-cmd').textContent = info.run(path);
            $('run').hidden = false;
            $('status').textContent = 'When it says “The helper is installed”, press Check.';
        } catch (e) {
            $('status').textContent = `The installer couldn’t be saved: ${e.message}`;
        }
        $('get').disabled = false;
    };
    $('check').onclick = async () => {
        $('status').className = 'status';
        try {
            const got = await checkHelper();
            $('status').classList.add(got.claude ? 'good' : 'half');
            $('status').textContent = got.claude ? '✓ Connected. The panel can ask Claude now.' :
                `The helper works, but Claude Code isn’t on this computer yet. Run the command of step 2 in ${info.where}, sign in, then press Check again.`;
        } catch {
            $('status').classList.add('bad');
            $('status').textContent = 'No helper yet. Download the installer, run the command, then press Check again. Already done? Close Chrome completely and open it again.';
        }
    };
}
