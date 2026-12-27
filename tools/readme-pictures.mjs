// Makes docs/pictures/hero.png for the README: a page and the panel beside it, with REAL answers from Claude Code.
// The answers come first from the real helper (host.py + Claude Code signed in on this computer), outside the browser,
// for the same words the panel sends; the browser then shows exactly those answers (tests/fake-claude, mode replay),
// as a browser started by a test may not reach Claude Code's sign-in. Run: node tools/readme-pictures.mjs
import {createRequire} from 'node:module';
import {spawn, execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const {chromium} = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const EXT = path.join(ROOT, 'extension');
const OUT = path.join(ROOT, 'docs', 'pictures');
const claude = execFileSync('bash', ['-lc', 'command -v claude'], {encoding: 'utf8'}).trim();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), '4lii-pictures-'));

// the helper, as the installer would set it up, pointing at this checkout's host.py
fs.mkdirSync(path.join(profile, 'NativeMessagingHosts'));
const id = 'nlcolbclmfekfmklhcmljgkacmnmfpbn';
const runner = path.join(profile, 'host');
fs.writeFileSync(runner, `#!/bin/sh\nexec python3 "${path.join(EXT, 'helper', 'host.py')}" "$@"\n`, {mode: 0o755});
fs.writeFileSync(path.join(profile, 'NativeMessagingHosts', 'io.github.aliihjt.fourlii_os_for_chrome.json'),
    JSON.stringify({name: 'io.github.aliihjt.fourlii_os_for_chrome', description: 'pictures', path: runner, type: 'stdio', allowed_origins: [`chrome-extension://${id}/`]}));

// a page to read (our own words)
const site = fs.mkdtempSync(path.join(os.tmpdir(), '4lii-site-'));
fs.writeFileSync(path.join(site, 'index.html'), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Why green tea tastes bitter</title>
<style>body{margin:0;font:17px/1.7 Georgia,serif;color:#222;background:#fbfaf7}header{padding:18px 48px;border-bottom:1px solid #e5e1d8;font:600 15px system-ui;color:#5b6b3a}
main{max-width:620px;margin:0 auto;padding:36px 32px}h1{font:700 34px/1.2 system-ui;margin:0 0 8px}.by{color:#777;font:14px system-ui;margin-bottom:26px}</style></head>
<body><header>Tea Notes</header><main><article><h1>Why green tea tastes bitter, and how to stop it</h1><p class="by">A short guide for every day</p>
<p>Green tea is made from the same plant as black tea, but its leaves are heated soon after picking, so they do not oxidize. That keeps their fresh, grassy taste and most of their catechins, the substances that give green tea its slight bitterness.</p>
<p>Most bitter cups come from water that is too hot. Boiling water pulls the catechins out fast and burns the delicate flavour. Water between 70 and 80 °C is enough: let a boiled kettle rest for about three minutes.</p>
<p>Time matters as much as heat. Two minutes is usually right for loose leaves; after that the cup turns harsh. Small leaves, like those in many tea bags, need even less.</p>
<p>Use about one teaspoon of leaves for a cup, and good water: very hard water dulls the taste. The same leaves can be brewed two or three times, often tasting sweeter the second time.</p>
<p>Green tea has caffeine too, roughly a third to half of what a cup of coffee has, so a late evening cup may keep some people awake.</p></article></main></body></html>`);
const server = spawn('python3', ['-m', 'http.server', '8766', '--bind', '127.0.0.1', '--directory', site], {stdio: 'ignore'});
await new Promise(r => setTimeout(r, 800));

// 1. real answers: the page's words as the panel reads them (its <article>), asked through the real helper
const article_text = fs.readFileSync(path.join(site, 'index.html'), 'utf8').match(/<article>([\s\S]*)<\/article>/)[1]
    .replace(/<\/(h1|p)>/g, '\n\n').replace(/<[^>]+>/g, '').trim();
const ask = message => {
    const raw = Buffer.from(JSON.stringify(message));
    const head = Buffer.alloc(4);
    head.writeUInt32LE(raw.length);
    const out = execFileSync('python3', [path.join(EXT, 'helper', 'host.py')], {input: Buffer.concat([head, raw]), env: {...process.env, FOURLII_CLAUDE: claude}, timeout: 170_000});
    const got = JSON.parse(out.subarray(4).toString());
    if (!got.ok) throw new Error(`Claude didn't answer: ${got.error}`);
    return got.text;
};
const page = {title: 'Why green tea tastes bitter', site: 'tea-notes.example', text: article_text};
const answers = {
    'Sum up this page: what it is about in one sentence, then the points that matter, at most six short lines starting with a dash.': ask({...page, kind: 'summary'}),
};
answers['Say in natural, everyday Persian what this page says: its main content in full if it is short, else the important parts.'] =
    ask({...page, kind: 'translate', language: 'fa', before: [{question: 'Sum up this page', answer: Object.values(answers)[0]}]});
const answersFile = path.join(profile, 'answers.json');
fs.writeFileSync(answersFile, JSON.stringify(answers));

// 2. the browser shows them
const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, deviceScaleFactor: 2,
    env: {...process.env, FOURLII_CLAUDE: path.join(ROOT, 'tests', 'fake-claude'), FAKE_MODE: 'replay', FAKE_ANSWERS: answersFile},
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--host-resolver-rules=MAP tea-notes.example 127.0.0.1'],
});
try {
    let [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent('serviceworker');
    const article = await context.newPage();
    await article.setViewportSize({width: 760, height: 860});
    await article.goto('http://tea-notes.example:8766/');
    const tabId = await worker.evaluate(async () => (await chrome.tabs.query({url: 'http://tea-notes.example:8766/*'}))[0].id);
    const panel = await context.newPage();
    await panel.setViewportSize({width: 400, height: 860});
    await panel.emulateMedia({colorScheme: 'light'});
    await panel.goto(`chrome-extension://${id}/panel.html?tab=${tabId}`);
    await panel.waitForFunction(() => document.getElementById('title').textContent.startsWith('Why green tea'));
    for (const [n, kind] of [[1, 'summary'], [2, 'translate']]) {
        await panel.click(`[data-kind=${kind}]`);
        await panel.waitForFunction(k => document.querySelectorAll('#talk .copy').length === k || document.querySelector('#talk .wrong'), n, {timeout: 170_000});
        const wrong = await panel.$('#talk .wrong');
        if (wrong) throw new Error(`Claude didn't answer: ${await wrong.textContent()}`);
    }
    await panel.evaluate(() => document.getElementById('talk').scrollTo(0, 0));
    const left = (await article.screenshot()).toString('base64');
    const right = (await panel.screenshot()).toString('base64');
    console.log(await panel.$$eval('#talk p', ps => ps.map(p => p.textContent).join('\n---\n')));

    // the two side by side, in a plain browser frame
    const frame = await context.newPage();
    await frame.setViewportSize({width: 1221, height: 960});
    await frame.setContent(`<body style="margin:0;padding:30px;background:#e9edf3;font:13px system-ui">
<div style="width:1161px;border-radius:14px;overflow:hidden;box-shadow:0 12px 40px rgb(0 0 0/.16);background:#fff">
<div style="height:40px;background:#dee3ea;display:flex;align-items:center;gap:8px;padding:0 14px">
<span style="width:12px;height:12px;border-radius:50%;background:#ff5f57"></span><span style="width:12px;height:12px;border-radius:50%;background:#febc2e"></span><span style="width:12px;height:12px;border-radius:50%;background:#28c840"></span>
<span style="margin-inline-start:18px;background:#fff;border-radius:8px;padding:5px 14px;color:#555;flex:1">tea-notes.example/</span></div>
<div style="display:flex"><img src="data:image/png;base64,${left}" style="width:760px;height:860px;display:block">
<img src="data:image/png;base64,${right}" style="width:400px;height:860px;display:block;border-left:1px solid #dde"></div></div></body>`);
    await frame.screenshot({path: path.join(OUT, 'hero.png')});
    console.log('docs/pictures/hero.png');
} finally {
    await context.close();
    server.kill();
    fs.rmSync(profile, {recursive: true, force: true});
    fs.rmSync(site, {recursive: true, force: true});
}
