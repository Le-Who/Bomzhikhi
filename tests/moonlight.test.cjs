const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

// Small synchronous component runner for this host test. No DOM layout or network.
function panelProbe() {
    let cursor, slots = [], effects = [], mounted = false, tree, writes = 0;
    const changed = (old, deps) => !old || !deps || deps.length !== old.length || deps.some((v, i) => !Object.is(v, old[i]));
    const React = {
        createElement: (component, props, ...children) => ({component, props, children}),
        useRef(current) { const i = cursor++; return slots[i] ??= {current}; },
        useMemo(f, deps) { const i = cursor++; if (changed(slots[i]?.deps, deps)) slots[i] = {deps, value: f()}; return slots[i].value; },
        useState(init) {
            const slot = React.useRef(undefined);
            if (!slot.initialized) { slot.current = typeof init === "function" ? init() : init; slot.initialized = true; }
            return [slot.current, value => {
                const next = typeof value === "function" ? value(slot.current) : value;
                if (!Object.is(next, slot.current)) { slot.current = next; writes++; }
            }];
        },
        useEffect(f, deps) {
            const i = cursor++;
            if (!changed(slots[i]?.deps, deps)) return;
            effects.push(() => { slots[i]?.clean?.(); slots[i] = {deps, clean: f()}; });
        }
    };
    React.useLayoutEffect = React.useEffect;
    return {
        React,
        render({component, props}) {
            mounted = true;
            let previous, passes = 0;
            do {
                if (++passes > 10) throw new Error("component did not settle");
                previous = writes; cursor = 0; tree = component(props);
                effects.splice(0).forEach(f => f());
            } while (writes !== previous);
        },
        unmount() { mounted = false; slots.forEach(slot => slot?.clean?.()); slots = []; tree = undefined; },
        writes: () => writes,
        rows() {
            const ids = [];
            function visit(node) {
                if (Array.isArray(node)) return node.forEach(visit);
                if (node?.props?.["data-channel-id"]) ids.push(node.props["data-channel-id"]);
                if (node?.children) visit(node.children);
            }
            if (mounted) visit(tree);
            return ids;
        }
    };
}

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
    let refusedLocalKey;
    let waitForConfigWrite;
    const events = new Map();
    const moonlightEvents = new Map();
    const scheduled = new Map();
    let nextTimer = 0;
    let reactDomReady = false;
    const errors = [];
    const probe = panelProbe(), frames = new Map();
    const room = {id: "room", guild_id: "1001", name: "Fixture room", type: 2};
    let canView = true, cameraA = false, reads = 0;
    function store(methods) {
        const listeners = new Set();
        return {...methods, addChangeListener: f => listeners.add(f), removeChangeListener: f => listeners.delete(f),
            emit: () => listeners.forEach(f => f()), listenerCount: () => listeners.size};
    }
    const stores = {
        SelectedChannelStore: {getVoiceChannelId: () => null},
        GuildRoleStore: {getSortedRoles: () => [{id: "role", name: "Role"}]},
        GuildChannelStore: {getChannels: () => ({VOCAL: [{channel: room}]})},
        GuildMemberStore: {getMember: (_, id) => ({roles: id === "A" ? ["role"] : [], nick: id})},
        ChannelStore: {getChannel: id => id === "room" ? room : undefined},
        PermissionStore: store({can: permission => permission === 1024n ? canView : true}),
        VoiceStateStore: store({getVoiceStatesForChannel: id => {
            assert.equal(id, "room"); assert.ok(canView, "must not read a room after access was withdrawn");
            reads++;
            return {A: {userId: "A", selfVideo: cameraA}, B: {userId: "B", selfVideo: true}};
        }}),
        GuildStore: {getGuilds: () => ({1001: {id: "1001", name: "Example"}})},
        SelectedGuildStore: {getGuildId: () => "1001"},
        UserStore: {getCurrentUser: () => ({id: "1002"})}
    };
    const ReactDOM = {
        createRoot() {
            return {
                render(element) { rendered = element; probe.render(element); },
                unmount() { probe.unmount(); rendered = undefined; }
            };
        }
    };
    const dependencies = {
        react: probe.React,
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
        requestAnimationFrame(cb) {const id = ++nextTimer; frames.set(id, cb); return id;},
        cancelAnimationFrame(id) {frames.delete(id);},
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
        queueMicrotask,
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
                setItem(key, value) {
                    if (key === refusedLocalKey) throw new Error("simulated storage quota");
                    preferences.set(key, value);
                }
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
    const statusIn = element => element.children.find(node => node.attributes.get("role") === "status");
    const modalStatus = statusIn(dialog);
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
    assert.equal(statusIn(document.body), undefined, "a modal result must not be placed in the inert document");
    assert.ok(modalStatus, "the live region exists inside the dialog before the action");
    assert.equal(statusIn(dialog), modalStatus);
    const scheduledMessage = /^Проверка запланирована\. .*выйдите из PTB.*ярлык «Discord PTB с Бомжихами»/;
    assert.match(modalStatus.textContent, scheduledMessage);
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
    const reopenedStatus = statusIn(reopened);
    assert.equal(reopenedStatus.textContent, "Не удалось сохранить настройку обновлений «Бомжих».");
    assert.equal(statusIn(document.body), undefined);
    refuseConfigSave = false;
    const [repeatCheck, done] = reopened.children[2].children;
    await repeatCheck.onclick();
    assert.equal(statusIn(reopened), reopenedStatus);
    assert.match(reopenedStatus.textContent, scheduledMessage);
    assert.equal([...scheduled.values()].filter(x => x.delay === 3500).length, 0);

    // Closing does not announce an old result twice; a genuinely late result is not lost.
    let finish;
    waitForConfigWrite = () => new Promise(resolve => { finish = resolve; });
    const late = repeatCheck.onclick();
    done.onclick();
    assert.equal(reopened.parentNode, null);
    assert.equal(statusIn(document.body), undefined);
    finish();
    await late;
    waitForConfigWrite = undefined;
    assert.match(statusIn(document.body).textContent, scheduledMessage);
    assert.equal([...scheduled.values()].filter(x => x.delay === 3500).length, 1);

    const [globalTimer, globalNotice] = [...scheduled].find(([, x]) => x.delay === 3500);
    scheduled.delete(globalTimer);
    globalNotice.callback();

    // A write outlives modal A. Native close events can arrive after B opens.
    rendered.props.onOpenSettings({currentTarget: launcher});
    const modalA = document.body.children.find(node => node.tagName === "dialog" && node.open);
    const [checkA, doneA] = modalA.children[2].children;
    waitForConfigWrite = () => new Promise(resolve => { finish = resolve; });
    const lateA = checkA.onclick();
    const deliverCloseA = modalA.closeListener;
    modalA.closeListener = undefined;
    doneA.onclick();
    assert.equal(modalA.open, false);
    delete config.extensions.bomzhikhi.config.ptbLauncherUpdates;
    rendered.props.onOpenSettings({currentTarget: launcher});
    const unmanaged = document.body.children.find(element => element.tagName === "dialog" && element.open);
    deliverCloseA();
    assert.equal(modalA.parentNode, null);
    assert.equal(unmanaged.open, true);
    finish();
    await lateA;
    waitForConfigWrite = undefined;
    assert.match(statusIn(unmanaged).textContent, scheduledMessage);
    assert.equal(statusIn(document.body), undefined);
    assert.ok(![...scheduled.values()].some(x => x.delay === 3500));
    assert.equal(unmanaged.children[1].children.filter(node => node.tagName === "label").length, 2);
    assert.equal(unmanaged.children[2].children.length, 1);
    assert.equal(unmanaged.children[2].children[0].textContent, "Готово");
    const legacyControls = unmanaged.children[1].children.find(node => node.tagName === "details");
    assert.match(legacyControls.children[0].textContent, /ярлык Discord PTB/);
    assert.equal(legacyControls.children[1].children[0].checked, false);

    // An ordinary setting must reflect committed storage, including a late retry after reopening.
    const compactKey = "bomzhikhi:compactRows";
    const compactIn = modal => modal.children[1].children[1].children[0];
    const tryCompact = (control, checked) => { control.checked = checked; control.onchange(); };
    const beforeFailure = compactIn(unmanaged);
    const feedback = statusIn(unmanaged);
    const notices = [];
    Object.defineProperty(feedback, "textContent", {
        get: () => notices.at(-1),
        set: value => { notices.push(value); }
    });
    refusedLocalKey = compactKey;
    tryCompact(beforeFailure, false);
    assert.equal(beforeFailure.checked, true, "refused compact setting must snap back");
    assert.equal(rendered.props.compactRows, true);
    assert.equal(preferences.get(compactKey), "true");
    assert.equal(notices.length, 1, "exactly one user-facing failure for this action");
    assert.match(notices[0], /не удалось сохранить/i);

    config.extensions.bomzhikhi.config.ptbLauncherUpdates = true;
    rendered.props.onOpenSettings({currentTarget: launcher});
    const retryModal = document.body.children.find(node => node.tagName === "dialog" && node.open);
    const retryCompact = compactIn(retryModal);
    assert.equal(retryCompact.checked, true);
    refusedLocalKey = undefined;
    tryCompact(retryCompact, false);
    assert.equal(rendered.props.compactRows, false);
    assert.equal(preferences.get(compactKey), "false");
    refusedLocalKey = compactKey;
    tryCompact(retryCompact, true);
    assert.equal(retryCompact.checked, false, "rollback follows the latest successful value, not initial value");
    assert.equal(preferences.get(compactKey), "false");
    refusedLocalKey = undefined;

    // A successful retry clears only this field's most recent failure in this dialog.
    const retryStatus = statusIn(retryModal);
    const failure = retryStatus.textContent;
    assert.match(failure, /не удалось сохранить/i);
    tryCompact(retryCompact, true);
    assert.equal(retryStatus.textContent, "", "a saved retry must dismiss its own stale error");
    assert.equal(preferences.get(compactKey), "true");

    const expand = retryModal.children[1].children[0].children[0];
    refusedLocalKey = compactKey;
    tryCompact(retryCompact, false);
    refusedLocalKey = "bomzhikhi:expandRoleMembersByDefault";
    tryCompact(expand, true);
    refusedLocalKey = undefined;
    tryCompact(retryCompact, false);
    assert.equal(retryStatus.textContent, failure, "the identical error now belongs to the other field");
    tryCompact(expand, true);
    assert.equal(retryStatus.textContent, "");

    for (const [refuse, expected] of [[false, scheduledMessage], [true, /не удалось запланировать/i]]) {
        refusedLocalKey = compactKey;
        tryCompact(retryCompact, true);
        refusedLocalKey = undefined;
        refuseConfigSave = refuse;
        await retryModal.children[2].children[0].onclick();
        const notice = retryStatus.textContent;
        assert.match(notice, expected);
        tryCompact(retryCompact, true);
        assert.equal(retryStatus.textContent, notice, "retry must preserve the newer action's feedback");
        tryCompact(retryCompact, false);
    }
    refuseConfigSave = false;

    async function samePersonTrace() {
        // Drive the *built renderer*, its real panel and its store subscriptions.
        const flushFrames = () => {
            for (const [id, f] of [...frames]) { frames.delete(id); f(); }
            if (rendered) probe.render(rendered);
        };
        const flushDelay = delay => {
            const matching = [...scheduled].filter(([, x]) => x.delay === delay);
            assert.equal(matching.length, 1);
            for (const [id, {callback}] of matching) { scheduled.delete(id); callback(); }
        };
        rendered.props.onRole("role");
        rendered.props.onCameraOnly(true);
        rendered.props.onChannelRefreshSeconds(5);
        assert.deepEqual(probe.rows(), [], "role A plus only camera B must not match");
        cameraA = true;
        stores.VoiceStateStore.emit();
        await Promise.resolve();
        assert.equal(frames.size, 0);
        flushDelay(5000); flushFrames();
        assert.deepEqual(probe.rows(), ["room"], "one person has both role and camera");
        canView = false;
        const readsAtRevocation = reads;
        stores.PermissionStore.emit();
        await Promise.resolve();
        assert.ok([...scheduled.values()].some(x => x.delay === 5000));
        flushFrames(); // permission change is not delayed to the roster refresh
        assert.deepEqual(probe.rows(), []);
        assert.equal(reads, readsAtRevocation);
        stores.PermissionStore.emit();
        await Promise.resolve();
        assert.ok(frames.size > 0, "frame genuinely pending at unload");
    }
    await samePersonTrace();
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
    async function assertUnmounted() {
        const writesAfterUnload = probe.writes();
        assert.equal(frames.size, 0);
        assert.ok(![...scheduled.values()].some(x => x.delay === 5000));
        stores.VoiceStateStore.emit(); stores.PermissionStore.emit();
        await Promise.resolve();
        assert.equal(stores.VoiceStateStore.listenerCount(), 0);
        assert.equal(stores.PermissionStore.listenerCount(), 0);
        assert.equal(probe.writes(), writesAfterUnload);
        assert.deepEqual(probe.rows(), []);
    }
    await assertUnmounted();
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

    // Replay the identical trace against the as-shipped BetterDiscord entrypoint.
    // Neither harness exposes a native client, network, updater or real account.
    cameraA = false; canView = true;
    const saved = new Map([["automaticUpdates", false]]);
    class FixtureBdApi {
        static React = probe.React;
        static Data = {load() {}};
        React = probe.React;
        ReactDOM = ReactDOM;
        Data = {load: k => saved.get(k), save: (k, v) => saved.set(k, v)};
        DOM = {addStyle() {}, removeStyle() {}};
        Webpack = {getStore: k => stores[k], getByKeys: () => undefined};
    }
    const module = {exports: {}};
    vm.runInNewContext(readFileSync(join(root, "Bomzhikhi.plugin.js"), "utf8"), {
        module, BdApi: FixtureBdApi, document, window, queueMicrotask,
        MutationObserver: class {observe() {} disconnect() {}}
    });
    const stock = new module.exports();
    stock.start();
    stock.launcher.onclick();
    await samePersonTrace();
    stock.stop();
    await assertUnmounted();
    assert.equal(rendered, undefined);

});
