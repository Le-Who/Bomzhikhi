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

function addon(version, body = "module.exports = class { start() {} stop() {} }") {
    return `/**\r\n * @name Бомжихи\r\n * @version ${version}\r\n */\r\n${body}\r\n`;
}

function setup(t, {tagVersion = next, source = addon(tagVersion), filename = assetName, failReload = false,
    updateAsset = () => {}, updateRelease = () => {}, fetchAsset} = {}) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "bomzhikhi-update-"));
    t.after(() => fs.rmSync(folder, {recursive: true, force: true}));
    const installedPath = path.join(folder, filename);
    const original = addon(current);
    fs.writeFileSync(installedPath, original);
    const store = new Map();
    const requests = [];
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
    let launchCheck;
    const file = path.join(__dirname, "..", assetName);
    const createUpdater = vm.runInNewContext(fs.readFileSync(file, "utf8") + "\ncreateReleaseUpdater", {
        module: {}, require, TextDecoder, AbortController,
        queueMicrotask: callback => { launchCheck = callback; },
        setInterval() { return 1; },
        clearInterval() {}
    }, {filename: file});
    const api = {
        Data: {load: key => store.get(key), save: (key, value) => store.set(key, value)},
        Plugins: {
            folder,
            get: () => loaded,
            isEnabled: () => enabled,
            reload: () => {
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
                    return new Response(JSON.stringify(release));
                }
                if (fetchAsset) return fetchAsset(options);
                return new Response(source);
            }
        },
        UI: {showToast: text => toasts.push(text)},
        Logger: {warn: (...args) => warnings.push(args)}
    };

    const updater = createUpdater(api, {filename, version: current, name: "Бомжихи"}, () => store.get("enabled") !== false);
    updater.start();
    t.after(() => updater.stop());
    return {updater, run: () => launchCheck(), installedPath, original, source, api, store, requests, warnings, toasts};
}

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

test("disabling during download aborts the request and prevents replacement", async t => {
    let finishDownload;
    let downloadStarted;
    const started = new Promise(resolve => { downloadStarted = resolve; });
    const env = setup(t, {fetchAsset({signal}) {
        return new Promise(resolve => {
            finishDownload = () => {
                assert.equal(signal.aborted, true);
                resolve(new Response(addon(next)));
            };
            downloadStarted();
        });
    }});
    const check = env.run();
    await started;
    env.updater.stop();
    finishDownload();
    await check;
    assert.equal(fs.readFileSync(env.installedPath, "utf8"), env.original);
    assert.equal(fs.existsSync(env.installedPath + ".previous"), false);
});
