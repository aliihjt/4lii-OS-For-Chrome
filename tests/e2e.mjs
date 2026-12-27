// The whole way, in a real Chromium: install the extension, the welcome tour opens, its installer sets up the helper,
// Check says connected, the panel asks (a pretend Claude Code answers), the start page and its switch.
// Run: node tests/e2e.mjs [folder for pictures]
import {createRequire} from 'node:module';
import {execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const {chromium} = createRequire(import.meta.url)('playwright');

const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const EXT = path.join(ROOT, 'extension');
const shots = process.argv[2];
const home = fs.mkdtempSync(path.join(os.tmpdir(), '4lii-e2e-'));
const profile = path.join(home, '.config', 'chromium');  // Chromium looks for helpers in its own folder: NativeMessagingHosts
fs.mkdirSync(path.join(home, '.local', 'bin'), {recursive: true});
fs.copyFileSync(path.join(ROOT, 'tests', 'fake-claude'), path.join(home, '.local', 'bin', 'claude'));
fs.chmodSync(path.join(home, '.local', 'bin', 'claude'), 0o755);

let failed = 0;
const check = (ok, what) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
    if (!ok) failed++;
};
const picture = async (page, name) => shots && page.screenshot({path: path.join(shots, `${name}.png`)});

// the extension's ID comes from its key
const key = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).key;
const want = [...crypto.createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32)].map(c => String.fromCharCode(97 + parseInt(c, 16))).join('');

// a page to read
const site = fs.mkdtempSync(path.join(os.tmpdir(), '4lii-site-'));
fs.writeFileSync(path.join(site, 'index.html'), `<!DOCTYPE html><title>Green tea</title><main><h1>Green tea</h1><p>${'Green tea is made from leaves that are not withered or oxidized. '.repeat(20)}</p></main>`);
const server = spawn('python3', ['-m', 'http.server', '8765', '--bind', '127.0.0.1', '--directory', site], {stdio: 'ignore'});
await new Promise(r => setTimeout(r, 800));

const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, viewport: {width: 1100, height: 800}, deviceScaleFactor: shots ? 2 : 1, acceptDownloads: true,
    env: {...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), XDG_DATA_HOME: path.join(home, '.local', 'share'), PATH: '/usr/bin:/bin'},
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
try {
    let [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent('serviceworker');
    const id = new URL(worker.url()).host;
    check(id === want, `the extension's ID is fixed by its key (${id})`);

    // 1. the welcome tour opens by itself
    let welcome = context.pages().find(p => p.url().includes('welcome.html'));
    welcome ??= await context.waitForEvent('page', {predicate: p => p.url().includes('welcome.html'), timeout: 10_000});
    await welcome.waitForLoadState();
    check(true, 'the welcome tour opened after the install');
    await welcome.emulateMedia({colorScheme: 'light'});
    await picture(welcome, 'welcome-1');
    await welcome.click('#next');
    check((await welcome.textContent('#claude-cmd')) === 'curl -fsSL https://claude.ai/install.sh | bash', 'step 1 gives the Claude Code command for Linux');
    await picture(welcome, 'welcome-2');
    await welcome.click('#next');

    // 2. no helper yet: Check says so
    await welcome.click('#check');
    await welcome.waitForFunction(() => document.getElementById('status').textContent.length > 0);
    check((await welcome.getAttribute('#status', 'class')).includes('bad'), 'Check before the install: no helper yet');

    // 3. the installer: downloaded by the button, then run like the person would
    const made = await welcome.evaluate(() => installer('linux'));
    check(made.includes(`ID="${want}"`), 'the installer carries this extension’s ID');
    await welcome.click('#get');
    await welcome.waitForSelector('#run:not([hidden])', {timeout: 15_000});
    const command = await welcome.textContent('#run-cmd');
    // (Playwright saves downloads under a random name; Chrome itself keeps 4lii-helper.sh in Downloads)
    const saved = command.match(/^bash "(.+)"$/)?.[1];
    check(saved && fs.readFileSync(saved, 'utf8') === made, `the button saved the installer and shows its command: ${command}`);
    await picture(welcome, 'welcome-3');
    const script = path.join(home, 'Downloads', '4lii-helper.sh');
    fs.mkdirSync(path.dirname(script), {recursive: true});
    fs.writeFileSync(script, made);
    const out = execFileSync('bash', [script], {env: {HOME: home, PATH: '/usr/bin:/bin:/usr/local/bin', LANG: 'C.UTF-8'}, encoding: 'utf8'});
    check(out.includes('The helper is installed'), 'the installer ran');

    await welcome.click('#check');
    await welcome.waitForFunction(() => document.getElementById('status').classList.contains('good'), null, {timeout: 15_000}).catch(() => {});
    check((await welcome.textContent('#status')).includes('Connected'), 'Check after the install: connected');
    // for the picture: the path a real Chrome shows (Playwright's own is a random temporary file)
    if (shots) await welcome.evaluate(() => (document.getElementById('run-cmd').textContent = 'bash "/home/you/Downloads/4lii-helper.sh"'));
    await picture(welcome, 'welcome-3-done');
    await welcome.click('#next');
    await welcome.selectOption('#language', 'en');
    await picture(welcome, 'welcome-4');

    // 4. the panel asks about a page
    const article = await context.newPage();
    await article.goto('http://127.0.0.1:8765/');
    const tabId = await worker.evaluate(async () => (await chrome.tabs.query({url: 'http://127.0.0.1:8765/*'}))[0].id);
    const panel = await context.newPage();
    await panel.setViewportSize({width: 400, height: 720});
    await panel.goto(`chrome-extension://${id}/panel.html?tab=${tabId}`);
    await panel.waitForFunction(() => document.getElementById('title').textContent === 'Green tea');
    check((await panel.textContent('#translate')) === 'In English', 'the language from the tour is on the button');
    await panel.click('[data-kind=summary]');
    await panel.waitForSelector('#talk .copy', {timeout: 30_000});
    const said = await panel.$$eval('#talk p', ps => ps.map(p => p.textContent));
    check(said[0] === 'Sum up this page' && /^Answer to: Sum up this page/.test(said[1]), `the panel shows Claude's answer: ${said[1]?.slice(0, 60)}`);
    await panel.fill('#words', 'Who makes it?');
    await panel.press('#words', 'Enter');
    await panel.waitForFunction(() => document.querySelectorAll('#talk .copy').length === 2, null, {timeout: 30_000});
    check((await panel.$$eval('#talk p', ps => ps.at(-1).textContent)) === 'Answer to: Who makes it?', 'a typed question is answered too');
    await picture(panel, 'panel');

    // the helper missing: the panel says so and links to the tour
    fs.rmSync(path.join(profile, 'NativeMessagingHosts'), {recursive: true});
    await panel.click('[data-kind=simple]');
    await panel.waitForSelector('#talk .setup', {timeout: 15_000});
    check((await panel.getAttribute('#talk .setup', 'href')) === 'welcome.html#helper', 'without the helper the panel links to its setup');

    // 5. the start page, then turned off
    const tab = await context.newPage();
    await tab.goto('chrome://newtab/');
    await tab.waitForSelector('#search', {state: 'visible'});
    check(tab.url().startsWith(`chrome-extension://${id}/start.html`) || (await tab.title()) === 'New tab', 'a new tab is the 4lii OS start page');
    await picture(tab, 'start');
    await worker.evaluate(() => chrome.storage.local.set({startpage: false}));
    const plain = await context.newPage();
    await plain.goto('chrome://newtab/');
    await plain.waitForURL(u => !String(u).includes('start.html'), {timeout: 10_000}).catch(() => {});
    check(plain.url().startsWith('chrome://new-tab-page'), `turned off, a new tab is the browser's own (${plain.url()})`);

    // 6. Settings
    const settings = await context.newPage();
    await settings.goto(`chrome-extension://${id}/options.html`);
    await settings.waitForFunction(() => document.getElementById('status').textContent.length > 0);
    check(!(await settings.isChecked('#startpage')), 'Settings shows the start page as off');
    await picture(settings, 'settings');
} catch (e) {
    console.error(e);
    failed++;
} finally {
    await context.close();
    server.kill();
    fs.rmSync(home, {recursive: true, force: true});
    fs.rmSync(site, {recursive: true, force: true});
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
