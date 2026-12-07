const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const releaseApi = "https://api.github.com/repos/Le-Who/Bomzhikhi/releases/latest";
const assetName = "Bomzhikhi.plugin.js";
const current = "1.4.0";
const next = "1.10.0";
const fourHours = 4 * 60 * 60 * 1000;

function addon(version, body = "module.exports = class { start() {} stop() {} }") {
    return `/**\r\n * @name Бомжихи\r\n * @version ${version}\r\n */\r\n${body}\r\n`;
}

async function settle(callback) {
    await callback();
    await new Promise(resolve => setImmediate(resolve));
}

function setup(t, {tagVersion = next, source = addon(tagVersion), filename = assetName, failReload = false,
    automaticUpdates = true, updateAsset = () => {}, updateRelease = () => {}, fetchRelease, fetchAsset} = {}) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "bomzhikhi-update-"));
    let plugin;
    t.after(() => {
        plugin?.stop();
        fs.rmSync(folder, {recursive: true, force: true});
    });
    const installedPath = path.join(folder, filename);
    const original = addon(current);
    fs.writeFileSync(installedPath, original);
    const store = new Map(Object.entries({automaticUpdates, guildPreferences: {}}));
    const requests = [];
    const reloads = [];
    const warnings = [];
    const toasts = [];
    const release = {
        tag_name: `v${tagVersion}`, draft: false, prerelease: false,
        assets: [{
            name: assetName,
            browser_download_url: `https://github.com/Le-Who/Bomzhikhi/releases/download/v${tagVersion}/${assetName}`,
            state: "uploaded",
            size: Buffer.byteLength(source),
            digest: `sha256:${crypto.createHash("sha256").update(source).digest("hex")}`
        }]
    };
    updateAsset(release.assets[0]);
    updateRelease(release);

    let loaded = {version: current, instance: {}};
    let enabled = true;
    let now = Date.now();
    let launchCheck;
    const timers = new Map();
    const api = {
        Webpack: {getStore() {}, getByKeys() {}},
        DOM: {addStyle() {}, removeStyle() {}},
        Data: {load: key => store.get(key), save: (key, value) => store.set(key, value)},
        Plugins: {
            folder,
            get: () => loaded,
            isEnabled: () => enabled,
            reload: filename => {
                reloads.push(filename);
                const version = /@version ([^\r\n]+)/.exec(fs.readFileSync(installedPath, "utf8"))[1];
                enabled = !(failReload && version !== current);
                loaded = {version, instance: enabled ? {} : undefined};
            },
            enable: () => { enabled = true; }
        },
        Net: {
            async fetch(url, options) {
                requests.push(url);
                if (url === releaseApi) {
                    assert.equal(new Headers(options.headers).get("User-Agent"), "Bomzhikhi-BetterDiscord");
                    if (fetchRelease) return fetchRelease(release);
                    return new Response(JSON.stringify(release));
                }
                if (fetchAsset) return fetchAsset(options);
                return new Response(source);
            }
        },
        UI: {buildSettingsPanel: panel => panel, showToast: (text, options) => toasts.push({text, ...options})},
        Logger: {warn: (...args) => warnings.push(args)}
    };

    const file = path.join(__dirname, "..", assetName);
    const Plugin = vm.runInNewContext(fs.readFileSync(file, "utf8") + "\nmodule.exports", {
        module: {}, require, TextDecoder, AbortController,
        BdApi: class { static React = {}; constructor() { return api; } },
        Date: class extends Date { static now() { return now; } },
        document: {body: {}, createElement: () => ({setAttribute() {}, remove() {}})},
        window: {addEventListener() {}, removeEventListener() {}},
        MutationObserver: class { observe() {} disconnect() {} },
        queueMicrotask: callback => { launchCheck = callback; },
        setInterval(callback, delay) {
            const id = Symbol();
            timers.set(id, {callback, delay});
            return id;
        },
        clearInterval: id => timers.delete(id)
    }, {filename: file});
    const meta = {filename, version: current, name: "Бомжихи"};
    plugin = new Plugin(meta);
    plugin.start();
    return {
        plugin, installedPath, original, source, api, store, requests, reloads, warnings, toasts,
        get now() { return now; },
        get intervals() { return [...timers.values()].map(timer => timer.delay); },
        run: () => settle(launchCheck),
        async tick(elapsed = 0) {
            now += elapsed;
            await Promise.all([...timers.values()].map(({callback}) => settle(callback)));
        },
        toggleAutomatic: value => plugin.getSettingsPanel().onChange(null, "automaticUpdates", value)
    };
}

function manualCheck(plugin) {
    const settings = plugin.getSettingsPanel();
    const button = settings.settings.find(setting => setting.type === "button" && setting.children === "Проверить обновления");
    assert.ok(button, "expected a manual update button");
    assert.ok(!button.disabled, "expected the manual update button to be enabled");
    return settle(() => button.onClick());
}

function pauseDownload() {
    let reportStart;
    let finish;
    const signals = [];
    const started = new Promise(resolve => { reportStart = resolve; });
    const finished = new Promise(resolve => { finish = resolve; });
    return {
        started, finish, signals,
        async fetchAsset({signal}) {
            signals.push(signal);
            reportStart();
            await finished;
            return new Response(addon(next));
        }
    };
}

test("plugin settings offer a manual update check that bypasses cooldown with automatic updates off", async t => {
    const env = setup(t, {automaticUpdates: false});
    env.store.set("lastReleaseCheck", env.now);

    await manualCheck(env.plugin);

    assert.equal(env.requests.length, 2);
    assert.deepEqual(env.reloads, [assetName]);
    assert.equal(fs.readFileSync(env.installedPath, "utf8"), env.source);
    assert.equal(env.store.get("automaticUpdates"), false);
    assert.deepEqual(env.intervals, []);
    assert.equal(env.toasts[0].type, "info");
    assert.match(env.toasts[0].text, /Проверяем обновления/);
    assert.equal(env.toasts[0].forceShow, true);
    assert.equal(env.toasts.at(-1).type, "success");
    assert.ok(env.toasts.at(-1).text.includes(next));
    assert.equal(env.toasts.at(-1).forceShow, true);
});

test("a manual check reports a request error and can immediately retry to confirm the installed version", async t => {
    let fail = true;
    const env = setup(t, {
        automaticUpdates: false,
        tagVersion: current,
        fetchRelease: release => fail ? new Response(null, {status: 503}) : new Response(JSON.stringify(release))
    });

    await manualCheck(env.plugin);
    assert.equal(env.toasts.at(-1).type, "error");
    assert.match(env.toasts.at(-1).text, /Не удалось/);

    fail = false;
    await manualCheck(env.plugin);
    assert.equal(env.toasts.at(-1).type, "info");
    assert.match(env.toasts.at(-1).text, /актуальная версия/);
    assert.deepEqual(env.requests, [releaseApi, releaseApi]);
    assert.deepEqual(env.reloads, []);
});

test("manual clicks join an active automatic check and install once after automatic updates are turned off", async t => {
    const download = pauseDownload();
    const env = setup(t, {fetchAsset: download.fetchAsset});
    const background = env.run();
    await download.started;

    const first = manualCheck(env.plugin);
    const second = manualCheck(env.plugin);
    env.toggleAutomatic(false);
    download.finish();
    await Promise.all([background, first, second]);

    assert.deepEqual(download.signals.map(signal => signal.aborted), [false]);
    assert.equal(env.requests.length, 2);
    assert.deepEqual(env.reloads, [assetName]);
    assert.deepEqual(env.toasts.map(toast => toast.type), ["info", "success"]);
    assert.deepEqual(env.intervals, []);
});

test("automatic checks retain the background cooldown and resume when re-enabled", async t => {
    const env = setup(t, {tagVersion: current});
    assert.deepEqual(env.intervals, [fourHours]);
    await env.run();
    await env.tick(fourHours - 1);
    assert.deepEqual(env.requests, [releaseApi]);
    await env.tick(1);
    assert.deepEqual(env.requests, [releaseApi, releaseApi]);
    assert.deepEqual(env.toasts, []);

    env.toggleAutomatic(false);
    assert.deepEqual(env.intervals, []);
    await env.tick(fourHours);
    assert.equal(env.requests.length, 2);
    env.toggleAutomatic(true);
    assert.deepEqual(env.intervals, [fourHours]);
    await env.run();
    assert.deepEqual(env.requests, [releaseApi, releaseApi, releaseApi]);
});

test("installs the verified uploaded asset in the actual loaded filename once", async t => {
    const env = setup(t, {filename: "Bomzhikhi (1).plugin.js", source: "\uFEFF" + addon(next)});
    await Promise.all([env.run(), env.run()]);
    await env.run();
    assert.equal(env.requests.length, 2);
    assert.equal(fs.readFileSync(env.installedPath, "utf8"), env.source);
    assert.equal(fs.readFileSync(env.installedPath + ".previous", "utf8"), env.original);
    assert.equal(env.api.Plugins.get().version, next);
    assert.equal(env.toasts.length, 1);
});

test("skips older, equal, prerelease and overridden assets before downloading", async t => {
    for (const options of [
        {tagVersion: "1.3.9"}, {tagVersion: current}, {tagVersion: "2.0.0-rc.1"},
        {updateRelease: release => { release.prerelease = true; }},
        {updateAsset: asset => { asset.browser_download_url = "https://other.example/Bomzhikhi.plugin.js"; }},
        {updateAsset: asset => { delete asset.digest; }}
    ]) {
        const env = setup(t, options);
        await env.run();
        assert.deepEqual(env.requests, [releaseApi]);
        assert.equal(fs.readFileSync(env.installedPath, "utf8"), env.original);
        assert.equal(fs.existsSync(env.installedPath + ".previous"), false);
    }
});

test("BetterDiscord rejects PTB release tags and assets returned as latest", async t => {
    const ptbTag = "ptb-v12.5.0";
    const ptbAsset = "Bomzhikhi-PTB-Plugin-12.5.0.zip";
    for (const [name, updateRelease] of [
        ["PTB prerelease", release => {
            release.tag_name = ptbTag;
            release.prerelease = true;
        }],
        ["PTB tag mistakenly marked stable", release => { release.tag_name = ptbTag; }],
        ["PTB asset under a stable BetterDiscord tag", release => {
            release.assets[0].name = ptbAsset;
            release.assets[0].browser_download_url =
                `https://github.com/Le-Who/Bomzhikhi/releases/download/${release.tag_name}/${ptbAsset}`;
        }]
    ]) {
        await t.test(name, async subtest => {
            const env = setup(subtest, {automaticUpdates: false, updateRelease});
            await manualCheck(env.plugin);
            assert.deepEqual(env.requests, [releaseApi]);
            assert.deepEqual(env.reloads, []);
            assert.equal(fs.readFileSync(env.installedPath, "utf8"), env.original);
            assert.equal(fs.existsSync(env.installedPath + ".previous"), false);
        });
    }
});

test("rejects asset contents with a bad digest, wrong metadata or invalid syntax", async t => {
    for (const options of [
        {updateAsset: asset => { asset.digest = "sha256:" + "0".repeat(64); }},
        {source: addon("1.9.0")},
        {source: addon(next, "module.exports = class { start(")}
    ]) {
        const env = setup(t, options);
        await env.run();
        assert.equal(env.warnings.length, 1);
        assert.equal(fs.readFileSync(env.installedPath, "utf8"), env.original);
        assert.equal(fs.existsSync(env.installedPath + ".previous"), false);
    }
});

test("restores and re-enables the old plugin if the release fails to start", async t => {
    const env = setup(t, {failReload: true});
    await env.run();
    assert.equal(fs.readFileSync(env.installedPath, "utf8"), env.original);
    assert.equal(env.api.Plugins.get().version, current);
    assert.equal(env.api.Plugins.isEnabled(), true);
    assert.equal(env.store.get("rejectedUpdateVersion"), next);
    env.store.delete("lastReleaseCheck");
    await env.run();
    assert.equal(env.requests.length, 3);
    assert.equal(env.toasts.length, 0);
});

test("turning off automatic updates during a background download aborts it and prevents replacement", async t => {
    const download = pauseDownload();
    const env = setup(t, {fetchAsset: download.fetchAsset});
    const check = env.run();
    await download.started;
    env.toggleAutomatic(false);
    download.finish();
    await check;
    assert.deepEqual(download.signals.map(signal => signal.aborted), [true]);
    assert.equal(fs.readFileSync(env.installedPath, "utf8"), env.original);
    assert.equal(fs.existsSync(env.installedPath + ".previous"), false);
});

test("stopping the plugin during a manual download aborts it and prevents replacement", async t => {
    const download = pauseDownload();
    const env = setup(t, {automaticUpdates: false, fetchAsset: download.fetchAsset});
    const check = manualCheck(env.plugin);
    await download.started;
    env.plugin.stop();
    download.finish();
    await check;
    assert.deepEqual(download.signals.map(signal => signal.aborted), [true]);
    assert.equal(fs.readFileSync(env.installedPath, "utf8"), env.original);
    assert.equal(fs.existsSync(env.installedPath + ".previous"), false);
    assert.deepEqual(env.toasts.map(toast => toast.type), ["info"]);
});
