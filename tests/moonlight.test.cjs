const changeSource = require("../test-support/change-source.cjs");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

// Offline model of committed element trees. Layout, portals and the concurrent scheduler use a separate real-React witness.
function panelProbe() {
    const host = require("../test-support/hook-tree.cjs")({
        elementType: "component",
        createElement: (component, props, ...children) => ({component, props, children})
    });
    let mounted = false, tree;
    return {
        React: host.React,
        render(element) {
            mounted = true;
            let previous, passes = 0;
            do {
                if (++passes > 10) throw new Error("component did not settle");
                previous = host.stateWrites();
                tree = host.render(element);
                host.runLayoutEffects();
                host.runEffects();
            } while (host.stateWrites() !== previous);
        },
        unmount() { mounted = false; host.unmount(); tree = undefined; },
        writes: host.stateWrites,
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
    let refusedLocalKey, refuseFavoriteRead = false;
    function guardFavoriteRead(key) {
        if (refuseFavoriteRead && key.endsWith("favoriteGuildIds-1002")) throw new Error("unavailable storage");
    }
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
        const changes = changeSource();
        return {...methods, ...changes.store(), emit: changes.emit, listenerCount: () => changes.size};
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
            findByExports(...keys) {
                if (!reactDomReady) throw new Error("Chunk still loading");
                if (!keys.every(key => key in ReactDOM)) return [];
                return [
                    {exports: {get createRoot() { throw new Error("Uninitialized export"); }}},
                    {exports: {createRoot: null}},
                    {exports: {Z: ReactDOM}}
                ];
            }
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
    const ptbContext = vm.createContext({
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
                getItem(key) { guardFavoriteRead(key); return preferences.get(key) ?? null; },
                setItem(key, value) {
                    if (key === refusedLocalKey) throw new Error("simulated storage quota");
                    preferences.set(key, value);
                }
            }
        }
    });

    vm.runInContext(readFileSync(join(extension, "webpackModules", "bomzhikhi.js"), "utf8"), ptbContext);
    assert.equal(document.getElementById("bomzhikhi-launcher"), undefined);
    reactDomReady = true;
    const chunkLoaded = moonlightEvents.get("chunkLoad");
    assert.equal(typeof chunkLoaded, "function");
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
    const ptbSheet = document.getElementById("bomzhikhi-moonlight-style").textContent;
    const adapterCss = vm.runInContext("css", ptbContext);
    assert.ok(adapterCss.length > 0 && ptbSheet.endsWith(adapterCss), "PTB appends its own host controls");
    // The PTB builder indents the embedded module by four spaces, including CSS template lines.
    const ptbCommonCss = ptbSheet.slice(0, -adapterCss.length).replace(/^ {4}/gm, "");
    const launcher = document.getElementById("bomzhikhi-launcher");
    assert.equal(launcher.textContent, "Бомжихи");
    launcher.onclick();
    assert.equal(rendered.props.guildId, "1001");
    assert.equal(launcher.attributes.get("aria-expanded"), "true");

    // Failing optional host configuration must not remove independent, local appearance controls.
    const ml = ptbContext.moonlight, readOption = ml.getConfigOption, writeOption = ml.setConfigOption;
    let missingOption, configWrites = 0;
    ml.getConfigOption = (id, key) => {
        if (missingOption === key || missingOption === "both") throw Error("synthetic read refusal");
        return readOption(id,key);
    };
    ml.setConfigOption = (...args) => { configWrites++; return writeOption(...args); };
    const descendants = n => [n, ...(n?.children ?? []).flatMap(descendants)];
    for (missingOption of ["ptbLauncherUpdates", "automaticPluginUpdates", "both"]) {
        assert.doesNotThrow(() => rendered.props.onOpenSettings({currentTarget: launcher}));
        const partial = document.body.children.find(n => n.tagName === "dialog" && n.open);
        const nodes = descendants(partial);
        assert.equal(nodes.filter(n => n?.tagName === "input").length, missingOption === "ptbLauncherUpdates" ? 3 : 2);
        assert.equal(nodes.some(n => n?.textContent === "Проверить при следующем запуске"), missingOption === "automaticPluginUpdates");
        const notes = nodes.filter(n => n?.tagName === "p").map(n => n.textContent ?? "").join(" ");
        assert.equal((notes.match(/Откройте настройки ещё раз/g) ?? []).length, 1);
        if (missingOption === "automaticPluginUpdates") assert.match(notes, /Полностью выйдите из PTB/);
        else {
            assert.match(notes, /Не удалось определить, поддерживает ли ярлык/);
            assert.doesNotMatch(notes, /выйдите|запустите|обновите ярлык/i);
        }
        assert.ok(!nodes.some(n => /synthetic/.test(n?.textContent)));
        const compact = partial.children[1].children[1].children[0];
        for (const value of [true,false]) {
            compact.checked = value; compact.onchange();
            assert.equal(rendered.props.compactRows, value);
        }
        partial.close();
    }
    missingOption = null;
    assert.equal(configWrites, 0);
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
    assert.match(controls[3].textContent, /Полностью выйдите из PTB.*через ярлык/);
    assert.equal(updateCheckbox.attributes.get("aria-describedby"), controls[3].id);
    updateCheckbox.checked = false;
    const save = updateCheckbox.onchange();
    assert.equal(updateCheckbox.disabled, true);
    await save;
    assert.equal(updateCheckbox.disabled, false);
    // A settings read can also fail between opening and clicking. Keep the last displayed
    // successful choice and do not overwrite an unknown preference.
    missingOption = "automaticPluginUpdates";
    updateCheckbox.checked = true; await updateCheckbox.onchange();
    assert.equal(configWrites, 1); assert.equal(updateCheckbox.checked, false);
    assert.match(modalStatus.textContent, /Не удалось прочитать/);
    missingOption = null; ml.getConfigOption = readOption; ml.setConfigOption = writeOption;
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
    assert.ok(legacyControls.children.some(n => /обновите ярлык из последнего комплекта/.test(n?.textContent)));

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

    function assertFavoriteReadRetry(readDisk) {
        refuseFavoriteRead = true;
        assert.equal(rendered.props.onToggleFavoriteGuild("1001"), false);
        assert.deepEqual(readDisk(), ["earlier"], "reading an existing key failed; never replace the other favorites");
        refuseFavoriteRead = false;
        assert.equal(rendered.props.onToggleFavoriteGuild("1001"), true);
        assert.deepEqual(readDisk(), ["earlier", "1001"]);
    }
    const favoriteKey = "favoriteGuildIds-1002";
    preferences.set("bomzhikhi:" + favoriteKey, '["earlier"]');
    assertFavoriteReadRetry(() => JSON.parse(preferences.get("bomzhikhi:" + favoriteKey)));

    const mixedFavoriteKey = "bomzhikhi:" + favoriteKey;
    const legacyBytes = '[ "1001", 42 ]';
    preferences.set(mixedFavoriteKey, legacyBytes);
    rendered.props.onAutoRefreshChannels(true); // re-read ordinary preferences before showing the picker
    assert.deepEqual(Array.from(rendered.props.favoriteGuildIds), ["1001"], "display valid historical stars");
    assert.equal(rendered.props.onToggleFavoriteGuild("1001"), false);
    assert.equal(preferences.get(mixedFavoriteKey), legacyBytes, "refuse to destroy an unknown entry");
    preferences.set(mixedFavoriteKey, '["1001"]');
    assert.equal(rendered.props.onToggleFavoriteGuild("1001"), true);
    assert.equal(preferences.get(mixedFavoriteKey), "[]");

    const idToTrack = "1152889909363875900";
    const trackingKey = "bomzhikhi:trackedUsers";
    refusedLocalKey = trackingKey;
    assert.equal(rendered.props.onTrackByQuery(idToTrack).status, "unavailable");
    assert.equal(preferences.has(trackingKey), false);
    assert.equal(Object.hasOwn(rendered.props.trackedUsers, idToTrack), false);
    refusedLocalKey = undefined;
    assert.equal(rendered.props.onTrackByQuery(idToTrack).status, "added");
    assert.equal(JSON.parse(preferences.get(trackingKey))[idToTrack], idToTrack);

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
    const saved = new Map([["automaticUpdates", false], [favoriteKey, ["earlier"]]]);
    let bdSheet;
    class FixtureBdApi {
        static React = probe.React;
        static Data = {load() {}};
        React = probe.React;
        ReactDOM = ReactDOM;
        Data = {load(k) { guardFavoriteRead(k); return saved.get(k); }, save: (k, v) => saved.set(k, v)};
        DOM = {addStyle(css) { bdSheet = css; }, removeStyle() {}};
        Webpack = {getStore: k => stores[k], getByKeys: () => undefined};
    }
    const module = {exports: {}};
    vm.runInNewContext(readFileSync(join(root, "Bomzhikhi.plugin.js"), "utf8"), {
        module, BdApi: FixtureBdApi, document, window, queueMicrotask,
        MutationObserver: class {observe() {} disconnect() {}}
    });
    const stock = new module.exports();
    stock.start();
    assert.equal(ptbCommonCss, bdSheet, "both running packages deliver the same launcher and panel CSS");
    stock.launcher.onclick();
    assertFavoriteReadRetry(() => Array.from(saved.get(favoriteKey)));
    await samePersonTrace();
    stock.stop();
    await assertUnmounted();
    assert.equal(rendered, undefined);

});

function movablePanel(saveMode = "ok", readPosition, onObserve) {
    const probe = panelProbe(), attempted = [], errors = [], observers = [], capture = new Set();
    const viewport = {clientWidth: 400, clientHeight: 300}, bag = {panelPosition: {x: 20, y: 30}};
    function target() {
        const fns = new Map();
        return {addEventListener(k, f, o) {
            fns.set(k, f); o?.signal?.addEventListener("abort", () => fns.delete(k), {once: true});
        }, fire(type, details = {}) { fns.get(type)?.({type, ...details}); }};
    }
    const window = {...target(), requestAnimationFrame: () => 1, cancelAnimationFrame() {}, setTimeout: () => 1, clearTimeout() {}};
    const document = {documentElement: viewport}, api = {React: probe.React,
        Data: {load: k => k === "panelPosition" && readPosition ? readPosition(bag[k]) : bag[k], save: (k, v) => {
            attempted.push([k, v.x, v.y]); if (saveMode === "false") return false;
            if (saveMode === "throw") throw Error("test detail"); bag[k] = {...v};
        }}, UI: {showToast: (t, o) => errors.push([t, o?.type])}, Webpack: {getStore: () => undefined, getByKeys() {}, getByStrings() {}}};
    class ResizeObserver { constructor(f) {this.f = f; observers.push(this)} observe() {onObserve?.(this)} disconnect() {this.closed = true} }
    const source = readFileSync(join(__dirname, "..", "Bomzhikhi.plugin.js"), "utf8");
    let panel, title;
    const create = probe.React.createElement;
    // bind the two actual dialog/header refs before its layout effects, leaving unrelated DOM unmounted
    probe.React.createElement = (c, p, ...children) => {
        if (p?.className === "bomzhikhi-panel") p.ref.current = panel;
        if (p?.className === "bomzhikhi-header-main") p.ref.current = title;
        return create(c, p, ...children);
    };
    // Keep one factory across close/reopen, matching the shipped plugin lifecycle.
    const Component = vm.runInNewContext(source + "\ncreatePanel(api, createDiscordAdapter(api))",
        {module: {}, api, window, document, ResizeObserver, AbortController, queueMicrotask});
    function open() {
        const css = new Map(); panel = {offsetWidth: 160, offsetHeight: 100, classList:{add(){}}, style:{setProperty:(k,v)=>css.set(k,v)}, focus(){},
            getBoundingClientRect:()=>({left:parseFloat(css.get("--bomzhikhi-left") || 20), top:parseFloat(css.get("--bomzhikhi-top") || 30)})};
        title = {...target(), setPointerCapture: id => capture.add(id), hasPointerCapture:id=>capture.has(id), releasePointerCapture:id=>capture.delete(id)};
        probe.render({component:Component,props:{guildId:"g",preferences:{roleId:null,favoriteRoleIds:[],excluded:{},excludedCategories:{}}}});
    }
    open();
    return {open, close:()=>probe.unmount(), rect:()=>Object.values(panel.getBoundingClientRect()), view:viewport,
        resize:()=>window.fire("resize"), observer:()=>observers.at(-1), capture,
        pointer:(kind, id=1, x=25, y=35, opts={})=>title.fire(kind,{pointerId:id,clientX:x,clientY:y,isPrimary:true,button:0,...opts}),
        attempted,errors,bag,allow:()=>{saveMode="ok"}};
}

test("panel dragging ignores stationary or foreign pointers and persists the position actually visible after resize", () => {
    const h = movablePanel(); assert.deepEqual(h.rect(), [20,30]);
    h.pointer("pointerdown",2,25,35,{isPrimary:false}); h.pointer("pointerdown",3,25,35,{button:1}); assert.equal(h.capture.size,0);
    h.pointer("pointerdown");h.pointer("pointermove");h.pointer("pointerup");assert.deepEqual(h.attempted,[]);
    h.pointer("pointerdown");h.pointer("pointerdown",2);h.pointer("pointermove",2,200,201);h.pointer("pointerup",2);assert.deepEqual(h.rect(),[20,30]);
    h.pointer("pointermove",1,999,999);assert.deepEqual(h.rect(),[240,200]);h.view.clientWidth=180;h.view.clientHeight=90;h.resize();
    assert.deepEqual(h.rect(),[20,0]);h.pointer("pointerup");h.pointer("lostpointercapture");assert.deepEqual(h.attempted,[["panelPosition",20,0]]);
    h.close();assert.equal(h.observer().closed,true);h.open();assert.deepEqual(h.rect(),[20,0]);h.close();
});

for (const mode of ["false","throw"]) test("panel position survives " + mode + " storage failure in this plugin session and retries once", () => {
    const h = movablePanel(mode); h.pointer("pointerdown"); h.pointer("pointermove",1,100,125); h.pointer("pointerup"); h.pointer("lostpointercapture");
    assert.deepEqual(h.rect(),[95,120]);assert.deepEqual(h.bag.panelPosition,{x:20,y:30});
    assert.equal(h.errors.length,1);assert.equal(h.errors[0][1],"error");assert.match(h.errors[0][0],/сохранить/);assert.doesNotMatch(h.errors[0][0],/test detail|panelPosition/);
    h.close();h.open();assert.deepEqual(h.rect(),[95,120]);h.allow();
    h.pointer("pointerdown",1,98,122);h.pointer("pointercancel",1,98,122);assert.equal(h.attempted.length,1);
    h.pointer("pointerdown",1,98,122);h.pointer("pointerup",1,98,122);h.pointer("lostpointercapture");
    assert.equal(h.attempted.length,2);assert.equal(h.errors.length,1);assert.deepEqual(h.bag.panelPosition,{x:95,y:120});
    h.close();h.bag.panelPosition={x:7,y:8};h.open();assert.deepEqual(h.rect(),[7,8]);h.close();
});

test("failed drag setup releases an already attached resize observer", () => {
    const failure = Error("observe refused"); let observer;
    assert.throws(() => movablePanel("ok", undefined, value => { observer = value; throw failure; }), err => err === failure);
    assert.equal(observer.closed, true);
});

test("panel teardown releases capture, disconnects resize and does not save an unfinished drag", () => {
    const h = movablePanel();h.pointer("pointerdown");h.pointer("pointermove",1,100,120);assert.ok(h.capture.has(1));
    h.close();assert.equal(h.observer().closed,true);assert.equal(h.capture.size,0);h.pointer("pointerup");assert.equal(h.attempted.length,0);
    const lastRect = h.rect(); h.view.clientWidth = 161; h.view.clientHeight = 101;
    h.observer().f(); // A host that holds an already disconnected observer must not move the detached panel.
    assert.deepEqual(h.rect(), lastRect);
});

test("resizing during an active captured drag commits its visible, clamped drop point", () => {
    const h = movablePanel();h.pointer("pointerdown");h.pointer("pointermove",1,999,999);
    assert.deepEqual(h.rect(),[240,200]);h.view.clientWidth=180;h.view.clientHeight=90;h.observer().f();
    assert.deepEqual(h.rect(),[20,0]);h.pointer("pointerup");assert.deepEqual(h.attempted,[["panelPosition",20,0]]);
    h.close();
});

test("unavailable saved coordinates do not prevent opening, overwrite the position or suppress a later successful read", () => {
    let reads = 0;
    const h = movablePanel("ok", value => {
        if (++reads === 1) throw new Error("appearance store unavailable");
        return value;
    });
    assert.equal(reads, 1);
    assert.deepEqual(h.rect(), [20, 30]);
    assert.deepEqual(h.attempted, []);
    h.close();
    h.bag.panelPosition = {x: 82, y: 91};
    h.open();
    assert.equal(reads, 2);
    assert.deepEqual(h.rect(), [82, 91]);
    assert.deepEqual(h.attempted, []);
    assert.deepEqual(h.errors, []);
    h.close();
});
