const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

test("Moonlight loads the built extension, preserves its update setting and cleans up on unload", async () => {
    const root = join(__dirname, "..");
    execFileSync(process.execPath, [join(root, "moonlight", "build.cjs")]);
    const extension = join(root, "dist", "moonlight", "bomzhikhi");
    const manifest = JSON.parse(readFileSync(join(extension, "manifest.json"), "utf8"));
    const {webpackModules} = require(join(extension, "index.js"));
    assert.equal(manifest.version, readFileSync(join(root, "moonlight", "version.txt"), "utf8").trim());
    assert.equal(manifest.apiLevel, 2);
    assert.equal(manifest.environment, "desktop");
    assert.deepEqual(manifest.dependencies, ["common", "spacepack"]);
    assert.equal(manifest.settings.automaticPluginUpdates.type, "boolean");
    assert.equal(manifest.settings.automaticPluginUpdates.default, true);
    assert.equal(webpackModules.bomzhikhi.entrypoint, true);

    let rendered;
    const elements = [];
    function element(tagName) {
        const node = {
            tagName,
            classList: {toggle() {}},
            attributes: new Map(),
            children: [],
            append(...children) {
                for (const child of children) {
                    if (typeof child === "object") child.parentNode = this;
                    this.children.push(child);
                }
            },
            setAttribute(name, value) { this.attributes.set(name, value); },
            querySelector() { return null; },
            remove() {
                if (this.parentNode) {
                    this.parentNode.children = this.parentNode.children.filter(child => child !== this);
                    this.parentNode = null;
                }
            },
            addEventListener(name, callback) { this[name + "Listener"] = callback; },
            showModal() { this.open = true; },
            close() { this.open = false; this.closeListener?.(); },
            focus() {}
        };
        elements.push(node);
        return node;
    }

    const preferences = new Map([["bomzhikhi:lastStartedVersion", '"0.0.0"']]);
    const config = {extensions: {common: true, bomzhikhi: {enabled: true, config: {ptbLauncherUpdates: true}}}};
    let storedConfig = JSON.stringify(config);
    let refuseConfigSave = false;
    let waitForConfigWrite;
    const events = new Map();
    const moonlightEvents = new Map();
    const scheduled = new Map();
    let nextTimer = 0;
    let reactDomReady = false;
    const errors = [];
    const stores = {
        GuildStore: {getGuilds: () => ({1001: {id: "1001", name: "Example"}})},
        SelectedGuildStore: {getGuildId: () => "1001"},
        UserStore: {getCurrentUser: () => ({id: "1002"})}
    };
    const ReactDOM = {
        createRoot() {
            return {
                render(element) { rendered = element; },
                unmount() { rendered = undefined; }
            };
        }
    };
    const dependencies = {
        react: {createElement: (component, props) => ({component, props})},
        common_stores: stores,
        spacepack_spacepack: {spacepack: {
            findByExports: (...keys) => reactDomReady && keys.every(key => key in ReactDOM)
                ? [{exports: {Z: ReactDOM}}]
                : []
        }}
    };
    const document = {
        body: element("body"),
        head: element("head"),
        createElement: element,
        getElementById: id => elements.find(node => node.id === id)
    };
    const window = {
        addEventListener(name, callback) { events.set(name, callback); },
        removeEventListener(name) { events.delete(name); },
        setTimeout(callback, delay) {
            const timer = ++nextTimer;
            scheduled.set(timer, {callback, delay});
            return timer;
        },
        clearTimeout(timer) { scheduled.delete(timer); }
    };
    vm.runInNewContext(readFileSync(join(extension, "webpackModules", "bomzhikhi.js"), "utf8"), {
        require: id => {
            assert.ok(Object.hasOwn(dependencies, id), `Unexpected runtime dependency ${id}`);
            return dependencies[id];
        },
        MutationObserver: class {observe() {} disconnect() {}},
        document,
        window,
        moonlight: {
            getLogger: () => ({error: (...args) => errors.push(args), warn: (...args) => errors.push(args)}),
            getConfigOption(extensionId, option) {
                assert.equal(extensionId, "bomzhikhi");
                return config.extensions.bomzhikhi.config?.[option];
            },
            async setConfigOption(extensionId, option, value) {
                assert.equal(extensionId, "bomzhikhi");
                if (waitForConfigWrite) await waitForConfigWrite(option);
                if (refuseConfigSave) throw new Error("Could not save configuration");
                config.extensions.bomzhikhi.config[option] = value;
                storedConfig = JSON.stringify(config);
            },
            events: {
                addEventListener(name, callback) { moonlightEvents.set(name, callback); },
                removeEventListener(name) { moonlightEvents.delete(name); }
            },
            localStorage: {
                getItem: key => preferences.get(key) ?? null,
                setItem: (key, value) => preferences.set(key, value)
            }
        }
    });

    assert.equal(document.getElementById("bomzhikhi-launcher"), undefined);
    reactDomReady = true;
    const chunkLoaded = moonlightEvents.get("chunkLoad");
    chunkLoaded();
    chunkLoaded();
    const shortTimers = [...scheduled].filter(([, {delay}]) => delay < 1000);
    assert.equal(shortTimers.length, 1);
    const [[id, {callback}]] = shortTimers;
    scheduled.delete(id);
    callback();
    assert.equal(preferences.get("bomzhikhi:lastStartedVersion"), JSON.stringify(manifest.version));
    const versionNotice = document.body.children.find(node => node.attributes.get("role") === "status");
    assert.equal(versionNotice.textContent, `Бомжихи · установлена версия ${manifest.version}`);
    assert.equal(scheduled.size, 1);
    const [[noticeTimer, {callback: dismissNotice}]] = scheduled;
    scheduled.delete(noticeTimer);
    dismissNotice();
    assert.equal(scheduled.size, 0);
    assert.equal(moonlightEvents.size, 0);
    assert.deepEqual(errors, []);
    const launcher = document.getElementById("bomzhikhi-launcher");
    assert.equal(launcher.textContent, "Бомжихи");
    launcher.onclick();
    assert.equal(rendered.props.guildId, "1001");
    assert.equal(launcher.attributes.get("aria-expanded"), "true");

    rendered.props.onOpenSettings({currentTarget: launcher});
    const dialog = document.body.children.find(element => element.tagName === "dialog");
    assert.equal(dialog.open, true);
    const [, compactRows] = dialog.children[1].children;
    const [checkbox] = compactRows.children;
    checkbox.checked = true;
    checkbox.onchange();
    assert.equal(preferences.get("bomzhikhi:compactRows"), "true");
    assert.equal(rendered.props.compactRows, true);

    const controls = dialog.children[1].children;
    assert.equal(controls.filter(node => node.tagName === "label").length, 3);
    const [check] = dialog.children[2].children;
    assert.equal(check.textContent, "Проверить при следующем запуске");
    assert.ok(controls.some(node => node.children[0]?.includes?.(manifest.version)));
    const [updateCheckbox] = controls[2].children;
    assert.equal(updateCheckbox.checked, true);
    assert.equal(updateCheckbox.attributes.get("aria-describedby"), controls[3].id);
    updateCheckbox.checked = false;
    const save = updateCheckbox.onchange();
    assert.equal(updateCheckbox.disabled, true);
    await save;
    assert.equal(updateCheckbox.disabled, false);
    assert.deepEqual(JSON.parse(storedConfig), {
        extensions: {common: true, bomzhikhi: {enabled: true, config: {ptbLauncherUpdates: true, automaticPluginUpdates: false}}}
    });
    assert.equal(preferences.has("bomzhikhi:automaticUpdates"), false);
    await check.onclick();
    assert.ok(Number.isSafeInteger(JSON.parse(storedConfig).extensions.bomzhikhi.config.ptbUpdateRequestedAt));

    rendered.props.onOpenSettings({currentTarget: launcher});
    const reopened = document.body.children.find(element => element.tagName === "dialog");
    const [reopenedUpdateCheckbox] = reopened.children[1].children[2].children;
    assert.equal(reopenedUpdateCheckbox.checked, false);
    refuseConfigSave = true;
    reopenedUpdateCheckbox.checked = true;
    await reopenedUpdateCheckbox.onchange();
    assert.equal(reopenedUpdateCheckbox.checked, false);
    assert.equal(reopenedUpdateCheckbox.disabled, false);
    assert.equal(errors.length, 1);
    assert.ok(document.body.children.some(node => node.attributes.get("role") === "status"));

    delete config.extensions.bomzhikhi.config.ptbLauncherUpdates;
    rendered.props.onOpenSettings({currentTarget: launcher});
    const unmanaged = document.body.children.find(element => element.tagName === "dialog");
    assert.equal(unmanaged.children[1].children.filter(node => node.tagName === "label").length, 2);
    assert.equal(unmanaged.children[2].children.length, 1);
    assert.equal(unmanaged.children[2].children[0].textContent, "Готово");
    const legacyControls = unmanaged.children[1].children.find(node => node.tagName === "details");
    assert.match(legacyControls.children[0].textContent, /ярлык Discord PTB/);
    assert.equal(legacyControls.children[1].children[0].checked, false);

    // Unload while two genuine UI actions are waiting on independent writes.
    config.extensions.bomzhikhi.config.ptbLauncherUpdates = true;
    rendered.props.onOpenSettings({currentTarget: launcher});
    const pendingDialog = document.body.children.find(element => element.tagName === "dialog");
    const pendingToggle = pendingDialog.children[1].children[2].children[0];
    const pendingCheck = pendingDialog.children[2].children[0];
    const deferred = new Map();
    refuseConfigSave = false;
    waitForConfigWrite = key => new Promise((resolve, reject) => deferred.set(key, {resolve, reject}));
    pendingToggle.checked = true;
    const saving = pendingToggle.onchange();
    const checking = pendingCheck.onclick();
    assert.equal(deferred.size, 2);
    events.get("pagehide")();
    for (const [settle, completion] of [
        [() => deferred.get("automaticPluginUpdates").reject(new Error("write failed")), saving],
        [() => deferred.get("ptbUpdateRequestedAt").resolve(), checking]
    ]) {
        settle();
        await completion;
        assert.ok(!document.body.children.some(node => node.attributes.get("role") === "status"),
            "a settings write must not show a notification after unload");
        assert.equal(scheduled.size, 0, "a settings write must not recreate the dismissal timer");
    }
    assert.equal(pendingDialog.parentNode, null);
    assert.equal(rendered, undefined);
    assert.equal(launcher.parentNode, null);
    assert.equal(document.head.children.length, 0);
    assert.equal(dialog.open, false);
    assert.equal(dialog.parentNode, null);
    assert.equal(reopened.open, false);
    assert.equal(reopened.parentNode, null);
    assert.equal(unmanaged.parentNode, null);
});
