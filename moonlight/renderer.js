const React = require("react");
const stores = require("common_stores");
const {spacepack} = require("spacepack_spacepack");
const logger = moonlight.getLogger("bomzhikhi");
const automaticPluginUpdates = "automaticPluginUpdates";

function findExport(modules, matches) {
    for (const {exports} of modules) {
        if (!exports || (typeof exports !== "object" && typeof exports !== "function")) continue;
        for (const key of [null, ...Object.keys(exports)]) {
            try {
                const value = key === null ? exports : exports[key];
                if (matches(value)) return value;
            } catch {
                // A lazy export can still be uninitialized while another module is ready.
            }
        }
    }
}

const Webpack = {
    getStore(name) {
        return stores[name];
    },
    getByKeys(...keys) {
        if (typeof keys.at(-1) !== "string") keys.pop();
        return findExport(spacepack.findByExports(...keys), candidate =>
            typeof candidate?.[keys[0]] === "function" && keys.every(key => candidate[key] !== undefined));
    },
    getByStrings(...strings) {
        if (typeof strings.at(-1) !== "string") strings.pop();
        return findExport(spacepack.findByCode(...strings), candidate => {
            if (typeof candidate !== "function") return false;
            const source = Function.prototype.toString.call(candidate);
            return strings.every(text => source.includes(text));
        });
    }
};

const localData = {
    loadForUpdate(key) {
        const value = moonlight.localStorage.getItem(`bomzhikhi:${key}`);
        return value === null ? undefined : JSON.parse(value);
    },
    load(key) {
        try {
            return localData.loadForUpdate(key);
        } catch (error) {
            logger.warn("Не удалось прочитать настройки Бомжих.", error);
        }
    },
    save(key, value) {
        try {
            moonlight.localStorage.setItem(`bomzhikhi:${key}`, JSON.stringify(value));
            return true;
        } catch (error) {
            logger.warn("Не удалось сохранить настройки Бомжих.", error);
            return false;
        }
    }
};

const css = `
    .bomzhikhi-moonlight-settings, .bomzhikhi-moonlight-toast {
        background: var(--background-secondary, #202025);
        color: var(--text-normal, #eee);
        border: 1px solid var(--background-modifier-accent, #555);
        border-radius: 10px;
        padding: 16px;
        font: 16px var(--font-primary, sans-serif);
    }
    .bomzhikhi-moonlight-settings {
        box-sizing: border-box;
        width: fit-content;
        max-width: min(380px, calc(100vw - 24px));
        max-height: calc(100vh - 24px);
        max-height: calc(100dvh - 24px);
        overflow: auto;
        overflow-wrap: anywhere;
        font-size: 14px;
        padding: 12px 14px;
    }
    .bomzhikhi-moonlight-settings [role="status"]:not(:empty) { margin-top: 8px; }
    .bomzhikhi-moonlight-settings::backdrop { background: rgb(0 0 0 / 55%); }
    .bomzhikhi-moonlight-settings h2 { font-size: 18px; margin: 0 0 8px; }
    .bomzhikhi-moonlight-settings label { display: flex; gap: 8px; margin: 6px 0; }
    .bomzhikhi-moonlight-settings input { flex: none; }
    .bomzhikhi-moonlight-settings p { margin: 0 0 6px 24px; color: var(--text-muted, #b5bac1); font-size: 13px; }
    .bomzhikhi-moonlight-settings footer { display: flex; flex-wrap: wrap; justify-content: end; gap: 6px; margin-top: 8px; }
    .bomzhikhi-moonlight-settings button {
        background: var(--brand-500, #5865f2); border-radius: 5px; color: #fff;
        cursor: pointer; min-width: 0; padding: 6px 10px;
    }
    .bomzhikhi-moonlight-toast {
        position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); z-index: 10000;
    }
`;

// Construct native controls without parsing text as markup.
function element(tag, properties, ...children) {
    const node = Object.assign(document.createElement(tag), properties);
    for (const child of children) if (child != null) node.append(child);
    return node;
}

function buildSettingsPanel({settings, onChange}, showToast, setPreferenceStatus) {
    const panel = element("div");
    function addSwitch(name, checked, change, container = panel) {
        const checkbox = element("input", {type: "checkbox", checked});
        checkbox.onchange = () => change(checkbox);
        container.append(element("label", null, checkbox, name));
        return checkbox;
    }

    for (const {type, id, name, value} of settings) {
        if (type !== "switch" || id === "automaticUpdates") continue;
        let committed = value;
        addSwitch(name, value, checkbox => {
            const requested = checkbox.checked;
            const failed = onChange(null, id, requested) === false;
            if (failed) checkbox.checked = committed;
            else committed = requested;
            setPreferenceStatus(panel, id, failed);
        });
    }

    const releases = element("a", {href: "https://github.com/Le-Who/Bomzhikhi/releases",
        target: "_blank", rel: "noopener noreferrer", textContent: "Выпуски на GitHub"});
    const version = element("p", null, `Установленная версия ${installedVersion}. `, releases);
    const unreadable = Symbol();
    const getOption = name => {
        try { return moonlight.getConfigOption("bomzhikhi", name); } catch { return unreadable; }
    };
    const launcher = getOption("ptbLauncherUpdates");
    const hasLauncher = launcher === true;
    const readError = "Не удалось прочитать настройки обновлений. Откройте настройки ещё раз.";
    const updateControls = hasLauncher ? panel : element("details", null,
        element("summary", {textContent: "Обновления через ярлык Discord PTB с Бомжихами"}));
    const initial = getOption(automaticPluginUpdates);
    let lastShown = initial !== false;
    const updates = initial === unreadable ? null : addSwitch("Проверять обновления «Бомжих» при запуске", lastShown, async checkbox => {
        const saved = getOption(automaticPluginUpdates);
        if (saved === unreadable) {
            checkbox.checked = lastShown;
            showToast(readError);
            return;
        }
        checkbox.disabled = true;
        try {
            await moonlight.setConfigOption("bomzhikhi", automaticPluginUpdates, checkbox.checked);
            lastShown = checkbox.checked;
        } catch (error) {
            checkbox.checked = lastShown = saved !== false;
            logger.warn("Не удалось сохранить настройку обновлений Бомжих.", error);
            showToast("Не удалось сохранить настройку обновлений «Бомжих».");
        } finally {
            checkbox.disabled = false;
        }
    }, updateControls);
    const note = element("p", {id: "bomzhikhi-ptb-update-note"});
    const restartHint = "Полностью выйдите из PTB и запустите его через ярлык «Discord PTB с Бомжихами».";
    note.textContent = launcher === unreadable
        ? "Не удалось определить, поддерживает ли ярлык проверку обновлений. Откройте настройки ещё раз."
        : initial === unreadable ? readError + " " + restartHint : restartHint;
    updates?.setAttribute("aria-describedby", note.id);
    updateControls.append(note);
    panel.append(version);
    if (!hasLauncher) {
        if (launcher !== unreadable) updateControls.append(element("p",
            {textContent: "Для разовой проверки обновите ярлык из последнего комплекта PTB."}));
        panel.append(updateControls);
        return {panel};
    }
    const check = element("button", {type: "button", textContent: "Проверить при следующем запуске"});
    check.onclick = async () => {
        check.disabled = true;
        try {
            await moonlight.setConfigOption("bomzhikhi", "ptbUpdateRequestedAt", Date.now());
            showToast(`Проверка запланирована. ${restartHint}`);
        } catch (error) {
            logger.warn("Не удалось запланировать проверку обновлений Бомжих.", error);
            showToast("Не удалось запланировать проверку обновлений.");
        } finally {
            check.disabled = false;
        }
    };
    check.setAttribute("aria-describedby", note.id);
    return {panel, check};
}

function createBdApi(ReactDOM) {
    let style;
    let settingsModal;
    let toast;
    let toastTimer;
    const UI = {
        buildSettingsPanel: config => buildSettingsPanel(config, UI.showToast, (panel, id, failed) => {
            const modal = settingsModal;
            if (modal?.panel !== panel || !modal.dialog.open) return;
            if (failed) modal.failedPreference = id;
            else if (modal.failedPreference === id) {
                modal.failedPreference = null;
                modal.status.textContent = "";
            }
        }),
        showConfirmationModal(title, {panel, check}, {confirmText}) {
            settingsModal?.dialog.close();
            const dialog = element("dialog", {className: "bomzhikhi-moonlight-settings"});
            dialog.setAttribute("aria-labelledby", "bomzhikhi-settings-title");
            const heading = element("h2", {id: "bomzhikhi-settings-title", textContent: title});
            const button = element("button", {type: "button", textContent: confirmText, onclick: () => dialog.close()});
            const footer = element("footer", null, check, button);
            const status = document.createElement("div");
            status.setAttribute("role", "status");
            dialog.append(heading, panel, footer, status);
            dialog.addEventListener("close", () => {
                dialog.remove();
                if (settingsModal?.dialog === dialog) settingsModal = null;
            }, {once: true});
            settingsModal = {dialog, panel, status};
            document.body.append(dialog);
            dialog.showModal();
        },
        showToast(message) {
            if (!style) return; // An asynchronous settings write may finish after unload.
            // The rest of the document is inert while this native modal is open.
            if (settingsModal?.dialog.open) {
                settingsModal.failedPreference = null;
                settingsModal.status.textContent = message;
                return;
            }
            if (!toast) {
                toast = element("div", {className: "bomzhikhi-moonlight-toast"});
                toast.setAttribute("role", "status");
                document.body.append(toast);
            }
            toast.textContent = message;
            window.clearTimeout(toastTimer);
            toastTimer = window.setTimeout(() => {
                toast?.remove();
                toast = null;
            }, 3500);
        }
    };
    const DOM = {
        addStyle(pluginCss) {
            style = document.createElement("style");
            style.id = "bomzhikhi-moonlight-style";
            style.textContent = pluginCss + css;
            document.head.append(style);
        },
        removeStyle() {
            settingsModal?.dialog.close();
            window.clearTimeout(toastTimer);
            toast?.remove();
            toast = null;
            style?.remove();
            style = null;
        }
    };
    return class BdApi {
        static React = React;
        static Data = {load: () => undefined};
        React = React;
        ReactDOM = ReactDOM;
        ReactUtils = {
            getInternalInstance(element) {
                const key = Object.keys(element).find(key => key.startsWith("__reactFiber$"));
                return key ? element[key] : null;
            }
        };
        Data = localData;
        DOM = DOM;
        Logger = logger;
        UI = UI;
        Webpack = Webpack;
    };
}

let plugin;
let reactRoot;
let startupTask;
let startupDeadline;

function tryStart(reportMissing = false) {
    try {
        const guildStore = typeof stores.GuildStore?.getGuilds === "function";
        const selectedGuildStore = typeof stores.SelectedGuildStore?.getGuildId === "function";
        const userStore = typeof stores.UserStore?.getCurrentUser === "function";
        const storesReady = guildStore && selectedGuildStore && userStore;
        if (storesReady || reportMissing) reactRoot ??= Webpack.getByKeys("createRoot");
        const createRoot = typeof reactRoot?.createRoot === "function";
        if (!document.body || !storesReady || !createRoot) {
            if (reportMissing) {
                logger.error("Не удалось запустить Бомжих.", {
                    GuildStore: guildStore, SelectedGuildStore: selectedGuildStore, UserStore: userStore, createRoot
                });
            }
            return false;
        }
        const BdApi = createBdApi(reactRoot);
        const Bomzhikhi = loadBomzhikhi(BdApi);
        const instance = new Bomzhikhi();
        instance.start();
        plugin = instance;
        const previousVersion = localData.load("lastStartedVersion");
        if (previousVersion !== installedVersion) {
            localData.save("lastStartedVersion", installedVersion);
            if (typeof previousVersion === "string") {
                new BdApi().UI.showToast(`Бомжихи · установлена версия ${installedVersion}`);
            }
        }
    } catch (error) {
        if (!plugin && !reportMissing) return false;
        logger.error("Не удалось запустить Бомжих в moonlight.", error);
    }
    return true;
}

function cancelStartup() {
    window.clearTimeout(startupTask);
    window.clearTimeout(startupDeadline);
    window.removeEventListener("load", scheduleStartup);
    moonlight.events.removeEventListener("chunkLoad", scheduleStartup);
}

function scheduleStartup() {
    if (startupTask !== undefined) return;
    // Moonlight emits chunkLoad before the chunk's modules are executed.
    startupTask = window.setTimeout(() => {
        startupTask = undefined;
        if (tryStart()) cancelStartup();
    }, 100);
}

window.addEventListener("pagehide", () => {
    cancelStartup();
    plugin?.stop();
}, {once: true});
if (!tryStart()) {
    window.addEventListener("load", scheduleStartup, {once: true});
    moonlight.events.addEventListener("chunkLoad", scheduleStartup);
    startupDeadline = window.setTimeout(() => {
        cancelStartup();
        tryStart(true);
    }, 20000);
}
