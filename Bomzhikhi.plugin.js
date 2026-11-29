/**
 * @name Бомжихи
 * @author Codex
 * @description Голосовые каналы по роли участников. Быстрое подключение, избранные роли и исключения для участников и категорий.
 * @version 1.4.4
 * @source https://github.com/Le-Who/Bomzhikhi
 */

const UPDATE_REPO = "https://github.com/Le-Who/Bomzhikhi";
const RELEASE_API = "https://api.github.com/repos/Le-Who/Bomzhikhi/releases/latest";
const RELEASE_ASSET = "Bomzhikhi.plugin.js";
const PLUGIN_NAME = "Бомжихи";
const UPDATE_INTERVAL = 4 * 60 * 60 * 1000;
const MAX_ASSET_SIZE = 1024 * 1024;
const STABLE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function newerStableVersion(candidate, installed) {
    if (!STABLE_VERSION.test(candidate) || !STABLE_VERSION.test(installed)) return false;
    const currentParts = installed.split(".").map(BigInt);
    const nextParts = candidate.split(".").map(BigInt);
    const differingPart = nextParts.findIndex((part, index) => part !== currentParts[index]);
    return differingPart !== -1 && nextParts[differingPart] > currentParts[differingPart];
}

function updateMetadataMatches(source, version) {
    const header = /^\uFEFF?\/\*\*[\s\S]*?\*\//.exec(source)?.[0];
    if (!header) return false;
    const fields = [...header.matchAll(/^\s*\*\s+@(name|version)[\t ]+([^\r\n]+)$/gm)];
    return fields.length === 2 && fields.some(([, key, value]) => key === "name" && value.trim() === PLUGIN_NAME) &&
        fields.some(([, key, value]) => key === "version" && value.trim() === version);
}

function createReleaseUpdater(api, meta, isAutomaticEnabled) {
    const filename = meta?.filename;
    const installed = meta?.version;
    if (meta?.name !== PLUGIN_NAME || typeof installed !== "string" || !STABLE_VERSION.test(installed) ||
        typeof filename !== "string" || !/^[^\\/:]+\.plugin\.js$/.test(filename) || !api.Net?.fetch) return null;

    const fs = require("fs");
    const path = require("path");
    const filenamePath = path.join(api.Plugins.folder, filename);
    const backupPath = filenamePath + ".previous";
    let activeCheck;
    let timer;
    let stopped = false;

    function canInstall({controller, manual}) {
        return !controller.signal.aborted && (manual || isAutomaticEnabled()) && api.Plugins.isEnabled(filename) &&
            api.Plugins.get(filename)?.version === installed;
    }

    async function check(request) {
        const {signal} = request.controller;
        const options = {signal, timeout: 15000};
        const response = await api.Net.fetch(RELEASE_API, {
            ...options,
            headers: {Accept: "application/vnd.github+json", "User-Agent": "Bomzhikhi-BetterDiscord"},
            redirect: "error"
        });
        if (response.status === 404) return "no-release";
        if (!response.ok) throw new Error(`GitHub Releases: HTTP ${response.status}`);
        const release = await response.json();
        const tag = release?.tag_name;
        if (release?.draft !== false || release?.prerelease !== false ||
            typeof tag !== "string" || !tag.startsWith("v")) return "no-release";
        const version = tag.slice(1);
        if (!STABLE_VERSION.test(version)) return "no-release";
        if (!newerStableVersion(version, installed)) return "current";
        if (api.Data.load("rejectedUpdateVersion") === version ||
            !Array.isArray(release.assets) || !canInstall(request)) return;

        const assetUrl = `${UPDATE_REPO}/releases/download/${tag}/${RELEASE_ASSET}`;
        const assets = release.assets.filter(asset => asset?.name === RELEASE_ASSET);
        if (assets.length !== 1) return;
        const [asset] = assets;
        if (asset.browser_download_url !== assetUrl || asset.state !== "uploaded" ||
            !Number.isInteger(asset.size) || asset.size < 1 || asset.size > MAX_ASSET_SIZE ||
            !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) return;

        // BetterDiscord's filesystem shim maps lstat to stat, so check the resolved paths.
        const folder = fs.realpathSync(api.Plugins.folder);
        if (fs.realpathSync(filenamePath) !== path.join(folder, filename)) return;
        const original = fs.readFileSync(filenamePath, "utf8");
        if (!updateMetadataMatches(original, installed)) return;

        const download = await api.Net.fetch(assetUrl, options);
        if (!download.ok) throw new Error(`GitHub Releases asset: HTTP ${download.status}`);
        const bytes = new Uint8Array(await download.arrayBuffer());
        if (bytes.byteLength !== asset.size) throw new Error("Release asset size does not match");
        const digest = require("crypto").createHash("sha256").update(bytes).digest("hex");
        if (asset.digest !== `sha256:${digest}`) throw new Error("Release asset digest does not match");
        const source = new TextDecoder("utf-8", {fatal: true, ignoreBOM: true}).decode(bytes);
        if (!updateMetadataMatches(source, version)) throw new Error("Release asset metadata does not match");
        require("vm").compileFunction(source, ["require", "module", "exports", "__filename", "__dirname"]);

        if (!canInstall(request) || fs.realpathSync(filenamePath) !== path.join(folder, filename) ||
            fs.readFileSync(filenamePath, "utf8") !== original) return;
        if (fs.existsSync(backupPath)) fs.unlinkSync(backupPath);
        fs.writeFileSync(backupPath, original, {flag: "wx"});

        // BetterDiscord v1.14.5 treats replacing an addon via rename as removal and disables it.
        try {
            fs.writeFileSync(filenamePath, source);
            api.Plugins.reload(filename);
            const loaded = api.Plugins.get(filename);
            if (loaded?.version !== version || !loaded.instance || !api.Plugins.isEnabled(filename)) {
                throw new Error(`BetterDiscord could not start version ${version}`);
            }
        } catch (error) {
            fs.writeFileSync(filenamePath, original);
            api.Plugins.reload(filename);
            if (!api.Plugins.isEnabled(filename)) api.Plugins.enable(filename);
            api.Data.save("rejectedUpdateVersion", version);
            api.Logger?.warn("Восстановлена предыдущая версия Бомжихи", error);
            return "restored";
        }
        api.UI.showToast?.(`Бомжихи обновлены до версии ${version}`, {type: "success", forceShow: request.manual});
        return "installed";
    }

    function showCheckError() {
        api.UI.showToast?.("Не удалось проверить или установить обновление Бомжих.", {type: "error", forceShow: true});
    }

    async function checkForUpdates(request) {
        const {signal} = request.controller;
        try {
            if (!canInstall(request)) {
                if (request.manual) showCheckError();
                return;
            }
            const now = Date.now();
            if (!request.manual) {
                const lastCheck = api.Data.load("lastReleaseCheck");
                if (typeof lastCheck === "number" && now >= lastCheck && now - lastCheck < UPDATE_INTERVAL) return;
            }
            api.Data.save("lastReleaseCheck", now);
            const result = await check(request);
            if (!request.manual || result === "installed" || (signal.aborted && result !== "restored")) return;
            if (result === "current" || result === "no-release") {
                const message = result === "current"
                    ? "Установлена актуальная версия плагина «Бомжихи»."
                    : "Новых стабильных версий плагина «Бомжихи» нет.";
                api.UI.showToast?.(message, {type: "info", forceShow: true});
            } else {
                showCheckError();
            }
        } catch (error) {
            if (signal.aborted) return;
            api.Logger?.warn("Не удалось обновить Бомжихи", error);
            if (request.manual) showCheckError();
        } finally {
            activeCheck = null;
        }
    }

    function run(manual = false) {
        if (stopped || (!manual && timer === undefined)) return;
        if (activeCheck?.controller.signal.aborted) return activeCheck.done.then(() => run(manual));

        const request = activeCheck ?? {controller: new AbortController(), manual: false};
        if (manual && !request.manual) {
            request.manual = true;
            api.UI.showToast?.("Проверяем обновления Бомжих…", {type: "info", forceShow: true});
        }
        if (!activeCheck) {
            activeCheck = request;
            request.done = checkForUpdates(request);
        }
        return request.done;
    }

    function stopAutomatic() {
        clearInterval(timer);
        timer = undefined;
        if (stopped || !activeCheck?.manual) activeCheck?.controller.abort();
    }

    return {
        start() {
            if (stopped || timer !== undefined) return;
            timer = setInterval(run, UPDATE_INTERVAL);
            queueMicrotask(run);
        },
        stopAutomatic,
        checkNow: () => run(true),
        stop() {
            stopped = true;
            stopAutomatic();
        }
    };
}

const normalizeRoleName = name => name
    .replace(/[\p{Default_Ignorable_Code_Point}\p{Cf}\u115f\u1160\u2800\u3164\uffa0]/gu, "")
    .replace(/\p{White_Space}+/gu, " ")
    .replace(/\p{Cc}/gu, "")
    .trim()
    .toLocaleLowerCase("ru");

function createDiscordAdapter(api) {
    const webpack = api.Webpack;
    let selectedGuild;
    let selectedChannel;
    let guildChannels;
    let channels;
    let guildRoles;
    let guildMembers;
    let voiceStates;
    let permissions;
    let users;
    let voiceConnect;

    function refresh() {
        selectedGuild ??= webpack.getStore("SelectedGuildStore");
        selectedChannel ??= webpack.getStore("SelectedChannelStore");
        guildChannels ??= webpack.getStore("GuildChannelStore");
        channels ??= webpack.getStore("ChannelStore");
        guildRoles ??= webpack.getStore("GuildRoleStore");
        guildMembers ??= webpack.getStore("GuildMemberStore");
        voiceStates ??= webpack.getStore("VoiceStateStore");
        permissions ??= webpack.getStore("PermissionStore");
        users ??= webpack.getStore("UserStore");
        if (!isFunction(voiceConnect?.handleVoiceConnect)) {
            voiceConnect = webpack.getByKeys("handleVoiceConnect", {searchExports: true});
        }
    }


    const VIEW_CHANNEL = 1n << 10n;
    const CONNECT = 1n << 20n;
    const MOVE_MEMBERS = 1n << 24n;
    const GUILD_VOICE = 2;
    const GUILD_CATEGORY = 4;
    const isFunction = (value) => typeof value === "function";
    const hasVoiceAction = () => isFunction(voiceConnect?.handleVoiceConnect);
    const getGuildId = () => selectedGuild?.getGuildId?.() || null;

    refresh();

    function getProblem() {
        const missing = [
            [isFunction(selectedGuild?.getGuildId), "выбранный сервер"],
            [isFunction(selectedChannel?.getVoiceChannelId), "текущий голосовой канал"],
            [isFunction(channels?.getChannel) && (isFunction(guildChannels?.getChannels) ||
                isFunction(channels?.getMutableGuildChannelsForGuild)), "каналы"],
            [isFunction(guildRoles?.getSortedRoles) || isFunction(guildRoles?.getRolesSnapshot), "роли"],
            [isFunction(guildMembers?.getMember), "участники"],
            [isFunction(voiceStates?.getVoiceStatesForChannel), "голосовые подключения"],
            [isFunction(permissions?.can), "права доступа"],
            [isFunction(users?.getCurrentUser) && isFunction(users?.getUser), "пользователи"],
            [hasVoiceAction(), "действие подключения"]
        ].filter(([available]) => !available).map(([, name]) => name);

        return missing.length ? `Не удалось получить данные Discord (${missing.join(", ")}).` : null;
    }

    function getRoles(guildId) {
        if (!guildId || guildId !== getGuildId()) return [];
        const roles = guildRoles?.getSortedRoles?.(guildId) ?? guildRoles?.getRolesSnapshot?.(guildId);
        return Object.values(roles ?? {})
            .filter(role => typeof role?.id === "string")
            .map(role => ({
                id: role.id,
                name: typeof role.name === "string" ? role.name : "",
                icon: role.icon,
                unicodeEmoji: [role.unicodeEmoji, role.unicode_emoji].find(value =>
                    typeof value === "string" && normalizeRoleName(value)) ?? ""
            }));
    }

    function can(permission, channel) {
        return permissions?.can?.(permission, channel) === true;
    }

    function isVisibleVoice(channel, guildId) {
        return channel?.type === GUILD_VOICE && channel.guild_id === guildId && can(VIEW_CHANNEL, channel);
    }

    function getVoiceCandidates(guildId, guildChannelList = guildChannels?.getChannels?.(guildId)) {
        const vocal = guildChannelList?.VOCAL;
        return Array.isArray(vocal) ? vocal.map((item) => item?.channel) :
            Object.values(channels?.getMutableGuildChannelsForGuild?.(guildId) ?? {});
    }

    function isVisibleCategory(category, guildId) {
        return category?.type === GUILD_CATEGORY && category.guild_id === guildId &&
            typeof category.id === "string" && category.id !== "null" && can(VIEW_CHANNEL, category);
    }

    function getVisibleCategory(guildId, categoryId) {
        const category = categoryId ? channels?.getChannel?.(categoryId) : null;
        return isVisibleCategory(category, guildId) ? category : null;
    }

    function isExcludedCategory(channel, excludedCategoryIds) {
        return Boolean(channel?.parent_id && excludedCategoryIds?.has(channel.parent_id));
    }

    function getCategories(guildId) {
        if (!guildId || guildId !== getGuildId()) return [];
        const guildChannelList = guildChannels?.getChannels?.(guildId);
        const categoryEntries = guildChannelList?.[GUILD_CATEGORY];
        let candidates;
        if (Array.isArray(categoryEntries)) {
            candidates = categoryEntries.map((item) => item?.channel);
        } else {
            const entries = Object.values(channels?.getMutableGuildChannelsForGuild?.(guildId) ?? {});
            candidates = entries.filter((channel) => channel?.type === GUILD_CATEGORY);
            if (!candidates.length) {
                const parentIds = new Set();
                for (const channel of getVoiceCandidates(guildId, guildChannelList)) {
                    if (channel?.parent_id && isVisibleVoice(channel, guildId)) parentIds.add(channel.parent_id);
                }
                candidates = [...parentIds].map((id) => channels?.getChannel?.(id)).filter(Boolean);
            }
            candidates.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
        }

        const categories = new Map();
        for (const category of candidates) {
            if (isVisibleCategory(category, guildId) && !categories.has(category.id)) {
                categories.set(category.id, {id: category.id, name: category.name});
            }
        }
        return [...categories.values()];
    }


    function getVoiceUserIds(channelId) {
        return new Set(Object.values(voiceStates?.getVoiceStatesForChannel?.(channelId) ?? {})
            .map((state) => state?.userId)
            .filter((id) => typeof id === "string"));
    }

    function getMatchingOccupants(guildId, roleId, occupants, selfId, excludedIds) {
        const matches = [];
        for (const id of occupants) {
            if (id === selfId || excludedIds?.has(id)) continue;
            const member = guildMembers?.getMember?.(guildId, id);
            if (roleId === guildId || member?.roles?.includes(roleId)) matches.push({id, member});
        }
        return matches;
    }

    function getUserLimit(channel) {
        return channel.userLimit ?? channel.user_limit ?? 0;
    }

    function canJoin(channel, occupantCount, userLimit) {
        return hasVoiceAction() && can(CONNECT, channel) &&
            (userLimit <= 0 || occupantCount < userLimit || can(MOVE_MEMBERS, channel));
    }

    function getChannels(guildId, roleId, excludedIds, excludedCategoryIds) {
        if (!roleId || !guildId || guildId !== getGuildId()) return [];
        const selfId = users?.getCurrentUser?.()?.id;
        if (!selfId) return [];
        const currentChannelId = selectedChannel?.getVoiceChannelId?.();
        const candidates = getVoiceCandidates(guildId);
        const currentChannel = currentChannelId
            ? channels?.getChannel?.(currentChannelId) ?? candidates.find(channel => channel?.id === currentChannelId)
            : null;
        const voiceChannels = currentChannel
            ? [currentChannel, ...candidates.filter(channel => channel?.id !== currentChannelId)]
            : candidates;
        const results = [];

        for (const channel of voiceChannels) {
            if (isExcludedCategory(channel, excludedCategoryIds) || !isVisibleVoice(channel, guildId)) continue;
            const connected = currentChannelId === channel.id;
            const occupants = getVoiceUserIds(channel.id);
            const matches = getMatchingOccupants(guildId, roleId, occupants, selfId, excludedIds);
            if (!connected && !matches.length) continue;
            const members = matches.map(({id, member}) => {
                const user = users?.getUser?.(id);
                return {id, name: member?.nick || user?.globalName || user?.username || id};
            });
            const category = getVisibleCategory(guildId, channel.parent_id);
            const occupantCount = occupants.size;
            const userLimit = getUserLimit(channel);
            results.push({
                id: channel.id,
                name: channel.name,
                category: category?.name ?? null,
                categoryId: category?.id ?? null,
                connected,
                occupantCount,
                userLimit,
                joinable: !connected && canJoin(channel, occupantCount, userLimit),
                members
            });
        }
        return results;
    }

    function subscribe(stores, listener) {
        const observed = [...new Set(stores)].filter((store) =>
            isFunction(store?.addChangeListener) && isFunction(store?.removeChangeListener));
        let active = true;
        let queued = false;
        const onChange = () => {
            if (queued) return;
            queued = true;
            queueMicrotask(() => {
                queued = false;
                if (active) listener();
            });
        };
        for (const store of observed) store.addChangeListener(onChange);
        return () => {
            if (!active) return;
            active = false;
            for (const store of observed) store.removeChangeListener(onChange);
        };
    }

    return {
        refresh,
        getGuildId,
        getProblem,
        getRoles,
        getCategories,
        getChannels,
        subscribeGuild(listener) {
            let previousGuildId = getGuildId();
            return subscribe([selectedGuild], () => {
                const guildId = getGuildId();
                if (guildId === previousGuildId) return;
                previousGuildId = guildId;
                listener();
            });
        },
        subscribeContent(listener) {
            return subscribe([
                voiceStates, selectedChannel, permissions, channels, guildChannels, guildRoles, guildMembers, users
            ], listener);
        },
        join(guildId, channelId, roleId, excludedIds, excludedCategoryIds) {
            if (!guildId || guildId !== getGuildId()) return false;
            try {
                const channel = channels?.getChannel?.(channelId);
                if (isExcludedCategory(channel, excludedCategoryIds) || !isVisibleVoice(channel, guildId)) return false;
                if (selectedChannel?.getVoiceChannelId?.() === channelId) return false;
                const occupants = getVoiceUserIds(channelId);
                if (!canJoin(channel, occupants.size, getUserLimit(channel))) return false;
                if (roleId != null) {
                    const selfId = users?.getCurrentUser?.()?.id;
                    if (!selfId || !getMatchingOccupants(guildId, roleId, occupants, selfId, excludedIds).length) {
                        return false;
                    }
                }
                const request = voiceConnect.handleVoiceConnect({channel, connected: false});
                // The native confirmation promise can remain pending when its dialog is dismissed.
                Promise.resolve(request).catch((error) => {
                    console.warn("[Bomzhikhi]", error);
                    api.UI?.showToast?.("Не удалось подключиться к голосовому каналу.", {type: "error"});
                });
                return request !== false;
            } catch {
                return false;
            }
        }
    };
}

const panelCss = `
#bomzhikhi-root {
    --bomzhikhi-panel: #25262b;
    --bomzhikhi-surface: #2e3036;
    --bomzhikhi-input: #1c1d21;
    --bomzhikhi-hover: #3c3e47;
    --bomzhikhi-selected: #353e55;
    --bomzhikhi-selected-hover: #404d69;
    --bomzhikhi-border: #525762;
    --bomzhikhi-text: #f5f6fa;
    --bomzhikhi-muted: #bec3ce;
    --bomzhikhi-focus: #9ab8ff;
    --bomzhikhi-primary: #a2aef2;
    --bomzhikhi-primary-text: #181b35;
    --bomzhikhi-primary-hover: #bbc4ff;
    --bomzhikhi-error: #ffa4ab;
    color-scheme: dark;
}
.theme-light #bomzhikhi-root {
    --bomzhikhi-panel: #f8f9fc;
    --bomzhikhi-surface: #eef0f5;
    --bomzhikhi-input: #ffffff;
    --bomzhikhi-hover: #e1e5ef;
    --bomzhikhi-selected: #e0e7fc;
    --bomzhikhi-selected-hover: #d6e1fc;
    --bomzhikhi-border: #a4abba;
    --bomzhikhi-text: #202432;
    --bomzhikhi-muted: #4a5263;
    --bomzhikhi-focus: #29418b;
    --bomzhikhi-primary: #3c4eb7;
    --bomzhikhi-primary-text: #fff;
    --bomzhikhi-primary-hover: #3445a0;
    --bomzhikhi-error: #a21c32;
    color-scheme: light;
}
#bomzhikhi-root .bomzhikhi-panel {
    position: fixed;
    inset-inline-end: 18px;
    inset-block-end: 72px;
    z-index: 10000;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    width: min(420px, calc(100vw - 36px));
    max-height: calc(100vh - 90px);
    max-height: calc(100dvh - 90px);
    color: var(--bomzhikhi-text);
    background: var(--bomzhikhi-panel);
    border: 1px solid var(--bomzhikhi-border);
    border-radius: 14px;
    box-shadow: 0 12px 36px #0006;
    overflow: hidden;
    font: 14px/1.45 var(--font-primary, sans-serif);
}
body:has([aria-modal="true"]:not(#bomzhikhi-root *, [hidden], [aria-hidden="true"])) #bomzhikhi-root .bomzhikhi-panel {
    visibility: hidden;
    pointer-events: none;
}
#bomzhikhi-root .bomzhikhi-panel.bomzhikhi-positioned {
    inset: auto;
    left: var(--bomzhikhi-left);
    top: var(--bomzhikhi-top);
}
#bomzhikhi-root .bomzhikhi-panel * { box-sizing: border-box; }
#bomzhikhi-root .bomzhikhi-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding-inline-end: 16px;
    border-bottom: 1px solid var(--bomzhikhi-border);
}
#bomzhikhi-root .bomzhikhi-title {
    flex: 1;
    align-self: stretch;
    display: flex;
    align-items: center;
    margin: 0;
    padding: 13px 16px;
    font-size: 17px;
    font-weight: 700;
    cursor: grab;
    touch-action: none;
    user-select: none;
}
#bomzhikhi-root .bomzhikhi-title:active { cursor: grabbing; }
#bomzhikhi-root .bomzhikhi-content { min-height: 0; overflow: auto; padding: 15px 16px; }
#bomzhikhi-root :is(.bomzhikhi-section, .bomzhikhi-category-exclusions) + .bomzhikhi-section { margin-top: 17px; }
#bomzhikhi-root .bomzhikhi-section-title { margin: 0 0 6px; font-size: 13px; font-weight: 650; }
#bomzhikhi-root .bomzhikhi-button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: 100%;
    min-height: 32px;
    padding: 4px 9px;
    border: 1px solid transparent;
    border-radius: 6px;
    color: inherit;
    background: var(--bomzhikhi-surface);
    font: inherit;
    text-align: start;
    cursor: pointer;
}
#bomzhikhi-root .bomzhikhi-button:hover:not(:disabled):not([aria-disabled="true"]) {
    background: var(--bomzhikhi-hover);
}
#bomzhikhi-root .bomzhikhi-button:is(:disabled, [aria-disabled="true"]) { cursor: default; }
#bomzhikhi-root :is(.bomzhikhi-button, .bomzhikhi-search, .bomzhikhi-panel, .bomzhikhi-section-title):focus-visible {
    outline: 2px solid var(--bomzhikhi-focus);
    outline-offset: -2px;
}
#bomzhikhi-root .bomzhikhi-close { min-width: 32px; justify-content: center; font-size: 21px; line-height: 1; }
#bomzhikhi-root .bomzhikhi-role-controls, #bomzhikhi-root .bomzhikhi-results-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
}
#bomzhikhi-root .bomzhikhi-role-button { flex: 1; min-width: 0; justify-content: space-between; }
#bomzhikhi-root .bomzhikhi-favorite-button, #bomzhikhi-root .bomzhikhi-refresh { flex: none; font-size: 12px; }
#bomzhikhi-root .bomzhikhi-favorite-button { justify-content: center; min-width: 32px; font-size: 16px; }
#bomzhikhi-root .bomzhikhi-favorite-button[aria-pressed="true"] { background: var(--bomzhikhi-selected); border-color: var(--bomzhikhi-border); }
#bomzhikhi-root .bomzhikhi-results-header { flex-wrap: wrap; }
#bomzhikhi-root .bomzhikhi-results-header .bomzhikhi-section-title { margin: 0; margin-inline-end: auto; }
#bomzhikhi-root .bomzhikhi-results-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    max-width: 100%;
}
#bomzhikhi-root .bomzhikhi-channel-sort {
    min-height: 32px;
    max-width: 100%;
    padding: 4px 6px;
    border: 1px solid var(--bomzhikhi-border);
    border-radius: 6px;
    color: var(--bomzhikhi-text);
    background: var(--bomzhikhi-surface);
    font: inherit;
    font-size: 12px;
}
#bomzhikhi-root .bomzhikhi-channel-sort:focus-visible {
    outline: 2px solid var(--bomzhikhi-focus);
    outline-offset: -2px;
}
#bomzhikhi-root .bomzhikhi-role-scroll { max-height: 164px; overflow: auto; margin-top: 6px; }
#bomzhikhi-root .bomzhikhi-role-group-title { margin: 5px 8px 2px; font-size: 11px; color: var(--bomzhikhi-muted); }
#bomzhikhi-root .bomzhikhi-category-exclusions .bomzhikhi-members { max-height: 164px; overflow: auto; }
#bomzhikhi-root .bomzhikhi-category-option { display: flex; align-items: flex-start; gap: 8px; padding: 5px; cursor: pointer; }
#bomzhikhi-root .bomzhikhi-category-label { display: grid; min-width: 0; overflow-wrap: anywhere; }
#bomzhikhi-root .bomzhikhi-category-option input { flex: none; margin: 3px 0; accent-color: var(--bomzhikhi-primary); }
#bomzhikhi-root .bomzhikhi-category-option input:focus-visible, #bomzhikhi-root .bomzhikhi-exclusions summary:focus-visible {
    outline: 2px solid var(--bomzhikhi-focus);
    outline-offset: 2px;
}
#bomzhikhi-root .bomzhikhi-refresh-feedback:empty { margin: 0; }
#bomzhikhi-root .bomzhikhi-role-picker {
    padding: 7px;
    margin-top: 5px;
    border: 1px solid var(--bomzhikhi-border);
    border-radius: 8px;
    background: var(--bomzhikhi-surface);
}
#bomzhikhi-root .bomzhikhi-search {
    display: block;
    width: 100%;
    min-height: 34px;
    padding: 5px 8px;
    color: inherit;
    background: var(--bomzhikhi-input);
    border: 0;
    border-radius: 5px;
    font: inherit;
}
#bomzhikhi-root .bomzhikhi-search::placeholder { color: var(--bomzhikhi-muted); opacity: 1; }
#bomzhikhi-root :is(.bomzhikhi-role-list, .bomzhikhi-channels, .bomzhikhi-members) { padding: 0; margin: 0; list-style: none; }
#bomzhikhi-root .bomzhikhi-role-option {
    width: 100%;
    min-width: 0;
    flex-direction: column;
    align-items: flex-start;
    gap: 0;
    overflow-wrap: anywhere;
    white-space: normal;
}
#bomzhikhi-root .bomzhikhi-role-selection {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    min-width: 0;
}
#bomzhikhi-root .bomzhikhi-role-label {
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    min-width: 0;
}
#bomzhikhi-root .bomzhikhi-role-icon {
    flex: none;
    width: 18px;
    height: 18px;
    object-fit: contain;
}
#bomzhikhi-root .bomzhikhi-role-name { max-width: 100%; color: var(--bomzhikhi-text); overflow-wrap: anywhere; }
#bomzhikhi-root .bomzhikhi-role-id { max-width: 100%; color: var(--bomzhikhi-muted); font-size: 11px; overflow-wrap: anywhere; }
#bomzhikhi-root .bomzhikhi-role-option[aria-pressed="true"] {
    border-color: var(--bomzhikhi-border);
    border-inline-start: 3px solid var(--bomzhikhi-focus);
    padding-inline-start: 7px;
    background: var(--bomzhikhi-selected);
    font-weight: 700;
}
#bomzhikhi-root .bomzhikhi-role-option[aria-pressed="true"]:hover:not(:disabled):not([aria-disabled="true"]) {
    background: var(--bomzhikhi-selected-hover);
}
#bomzhikhi-root .bomzhikhi-channel {
    padding: 8px 10px;
    margin: 0 0 6px;
    border-radius: 8px;
    background: var(--bomzhikhi-surface);
}
#bomzhikhi-root .bomzhikhi-channel-group + .bomzhikhi-channel-group { margin-top: 12px; }
#bomzhikhi-root .bomzhikhi-channel-title { margin: 0; font-size: inherit; font-weight: 650; }
#bomzhikhi-root .bomzhikhi-channel-header { position: relative; display: flex; align-items: flex-start; gap: 10px; }
#bomzhikhi-root .bomzhikhi-channel-heading { flex: 1; min-width: 0; }
#bomzhikhi-root .bomzhikhi-channel-button {
    flex: none;
    min-height: 32px;
    padding-inline: 10px;
    color: var(--bomzhikhi-primary-text);
    background: var(--bomzhikhi-primary);
    font-size: 12px;
    font-weight: 650;
    text-align: center;
}
#bomzhikhi-root .bomzhikhi-channel-button::after { content: ""; position: absolute; inset: 0; }
#bomzhikhi-root .bomzhikhi-channel-button:hover:not(:disabled):not([aria-disabled="true"]) {
    background: var(--bomzhikhi-primary-hover);
}
#bomzhikhi-root .bomzhikhi-channel-button:focus-visible { outline-color: var(--bomzhikhi-primary-text); outline-offset: -4px; }
#bomzhikhi-root .bomzhikhi-channel-button:is(:disabled, [aria-disabled="true"]) {
    color: var(--bomzhikhi-muted);
    background: var(--bomzhikhi-hover);
}
@media (max-width: 355px) {
    #bomzhikhi-root .bomzhikhi-channel-header { flex-wrap: wrap; gap: 6px; }
    #bomzhikhi-root .bomzhikhi-channel-heading { flex-basis: 100%; }
}
#bomzhikhi-root .bomzhikhi-channel-name { display: block; font-weight: 650; overflow-wrap: anywhere; }
#bomzhikhi-root .bomzhikhi-channel-label { min-width: 0; overflow-wrap: anywhere; white-space: normal; }
#bomzhikhi-root .bomzhikhi-tag { flex: none; color: var(--bomzhikhi-muted); font-size: 11px; font-weight: 500; }
#bomzhikhi-root .bomzhikhi-tag[data-state="connected"] { color: var(--bomzhikhi-text); font-weight: 650; }
#bomzhikhi-root .bomzhikhi-members { margin-top: 4px; }
#bomzhikhi-root .bomzhikhi-member {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 9px;
    min-height: 32px;
    padding-inline-start: 5px;
}
#bomzhikhi-root .bomzhikhi-member-name { min-width: 0; overflow-wrap: anywhere; }
#bomzhikhi-root .bomzhikhi-member .bomzhikhi-button { min-height: 28px; flex: none; font-size: 12px; }
#bomzhikhi-root .bomzhikhi-muted { margin-block: 4px; color: var(--bomzhikhi-muted); font-size: 12px; }
#bomzhikhi-root :is(.bomzhikhi-channel-category, .bomzhikhi-channel-occupancy) { margin-inline: 0; overflow-wrap: anywhere; }
#bomzhikhi-root .bomzhikhi-error { color: var(--bomzhikhi-error); }
#bomzhikhi-root .bomzhikhi-exclusions { margin-top: 17px; }
#bomzhikhi-root .bomzhikhi-exclusions summary {
    cursor: pointer;
    font-weight: 650;
    padding: 4px;
}
`;

function createPanel(api, adapter) {
    const React = BdApi.React;
    const { createElement: h, useEffect, useLayoutEffect, useMemo, useRef, useState } = React;
    const collator = new Intl.Collator("ru", { numeric: true, sensitivity: "base" });
    const compareByName = (a, b) => collator.compare(a.name, b.name) ||
        collator.compare(a.category ?? "", b.category ?? "") ||
        (a.id > b.id ? 1 : a.id < b.id ? -1 : 0);

    const trimRolePadding = name => name.replace(
        /^[\p{White_Space}\u115f\u1160\u200b\u2060\u2800\u3164\ufeff\uffa0]+|[\p{White_Space}\u115f\u1160\u200b\u2060\u2800\u3164\ufeff\uffa0]+$/gu,
        ""
    );

    function RoleLabel({role}) {
        const [failedIcon, setFailedIcon] = useState(null);
        const icon = role?.iconUrl && role.iconUrl !== failedIcon ? role.iconUrl : null;
        const label = role ? role.label || (!icon && "Роль без видимого названия") : "Выбрать роль";

        return h("span", { className: "bomzhikhi-role-label" },
            icon && h("img", {
                className: "bomzhikhi-role-icon", src: icon,
                alt: label ? "" : "Роль со значком",
                onError: () => setFailedIcon(icon)
            }),
            label && h("span", { className: "bomzhikhi-role-name" }, label));
    }

    return function Panel({
        guildId, preferences, onRole, onExclude, onRestore, onClose, onToggleFavorite, onSetCategoryExcluded, onChannelSort
    }) {
        const [revision, setRevision] = useState(0);
        const [manualRefresh, setManualRefresh] = useState(0);
        const [categoriesOpen, setCategoriesOpen] = useState(false);
        const [roleQuery, setRoleQuery] = useState(null);
        const [joinStatus, setJoinStatus] = useState(null);
        const panelRef = useRef(null);
        const titleRef = useRef(null);
        const searchRef = useRef(null);
        const roleButtonRef = useRef(null);
        const resultsRef = useRef(null);
        const exclusionsRef = useRef(null);
        const categorySummaryRef = useRef(null);
        const pendingJoin = useRef(null);
        const roleId = preferences.roleId;
        const channelSort = preferences.channelSort === "name" ? "name" : "availability";
        const excluded = preferences.excluded;
        const favoriteIds = new Set(preferences.favoriteRoleIds);
        const excludedCategories = preferences.excludedCategories;
        const excludedCategoryIds = useMemo(() => new Set(Object.keys(excludedCategories)), [excludedCategories]);
        const roles = useMemo(() => {
            const names = new Map();
            const items = adapter.getRoles(guildId).map(role => {
                const searchName = normalizeRoleName(role.name);
                const searchEmoji = normalizeRoleName(role.unicodeEmoji);
                const name = searchName ? trimRolePadding(role.name) : "";
                const emoji = searchEmoji && searchEmoji !== searchName ? trimRolePadding(role.unicodeEmoji) : "";
                const label = [emoji, name].filter(Boolean).join(" ");
                const nameKey = searchName || searchEmoji;
                const iconUrl = /^\d+$/.test(role.id) && typeof role.icon === "string" && /^[\da-z_-]+$/i.test(role.icon)
                    ? `https://cdn.discordapp.com/role-icons/${role.id}/${role.icon}.webp?size=32`
                    : null;
                names.set(nameKey, (names.get(nameKey) ?? 0) + 1);
                return { ...role, searchName, searchEmoji, nameKey, label, iconUrl };
            });
            return items.map(role => ({
                ...role,
                showId: !role.nameKey || names.get(role.nameKey) > 1
            }));
        }, [guildId, revision, manualRefresh]);
        const selectedRole = roles.find(role => role.id === roleId);
        const pickerOpen = roleQuery !== null;
        const matchingRoles = useMemo(() => {
            const input = (roleQuery ?? "").trim();
            const exactId = input.match(/^(?:<@&(\d+)>|(\d+))$/);
            if (exactId) {
                const role = roles.find(role => role.id === (exactId[1] ?? exactId[2]));
                if (role) return [role];
                if (exactId[1]) return [];
            }
            const query = normalizeRoleName(input);
            return roles.filter(role => role.searchName.includes(query) || role.searchEmoji.includes(query));
        }, [roles, roleQuery]);
        const groupedFavorites = !roleQuery?.trim();
        const favoriteRoles = groupedFavorites ? matchingRoles.filter(role => favoriteIds.has(role.id)) : [];
        const otherRoles = groupedFavorites ? matchingRoles.filter(role => !favoriteIds.has(role.id)) : matchingRoles;
        const matchingChannels = useMemo(() => {
            if (!selectedRole) return [];
            return adapter.getChannels(guildId, roleId, new Set(Object.keys(excluded)), excludedCategoryIds);
        }, [guildId, roleId, selectedRole, excluded, excludedCategoryIds, revision, manualRefresh]);
        const currentChannel = matchingChannels.find(channel => channel.connected);
        const otherChannels = useMemo(() => matchingChannels.filter(channel => !channel.connected).sort(channelSort === "name"
            ? compareByName
            : (a, b) => Number(b.joinable) - Number(a.joinable) || compareByName(a, b)
        ), [matchingChannels, channelSort]);
        const categories = useMemo(() => {
            if (!categoriesOpen) return [];
            const available = adapter.getCategories(guildId);
            const known = new Set(available.map(category => category.id));
            return available.concat(Object.entries(excludedCategories)
                .filter(([id]) => !known.has(id))
                .map(([id, name]) => ({ id, name, unavailable: true })));
        }, [guildId, excludedCategories, revision, manualRefresh, categoriesOpen]);
        const categoryNames = new Map();
        for (const category of categories) {
            const key = normalizeRoleName(category.name);
            categoryNames.set(key, (categoryNames.get(key) ?? 0) + 1);
        }

        useEffect(() => {
            let frame = null;
            const refresh = () => {
                if (frame !== null) return;
                frame = window.requestAnimationFrame(() => {
                    frame = null;
                    setRevision(current => current + 1);
                });
            };
            const unsubscribe = adapter.subscribeContent(refresh);
            refresh();
            return () => {
                unsubscribe();
                if (frame !== null) window.cancelAnimationFrame(frame);
            };
        }, [guildId, manualRefresh]);

        useLayoutEffect(() => {
            const panel = panelRef.current;
            const title = titleRef.current;
            const saved = api.Data.load("panelPosition");
            let position = Number.isFinite(saved?.x) && Number.isFinite(saved?.y) ? saved : null;
            let drag = null;
            let maxX;
            let maxY;

            const applyPosition = point => {
                const x = Math.min(Math.max(point.x, 0), maxX);
                const y = Math.min(Math.max(point.y, 0), maxY);
                panel.style.setProperty("--bomzhikhi-left", `${x}px`);
                panel.style.setProperty("--bomzhikhi-top", `${y}px`);
                panel.classList.add("bomzhikhi-positioned");
                return { x, y };
            };

            const startDrag = event => {
                if (drag || !event.isPrimary || event.button !== 0) return;
                fitPanel();
                const bounds = panel.getBoundingClientRect();
                title.setPointerCapture(event.pointerId);
                drag = {
                    pointerId: event.pointerId,
                    offsetX: event.clientX - bounds.left,
                    offsetY: event.clientY - bounds.top,
                    moved: false
                };
            };

            const moveDrag = event => {
                if (event.pointerId !== drag?.pointerId) return;
                position = applyPosition({
                    x: event.clientX - drag.offsetX,
                    y: event.clientY - drag.offsetY
                });
                drag.moved = true;
            };

            const finishDrag = event => {
                if (event.pointerId !== drag?.pointerId) return;
                const { moved } = drag;
                drag = null;
                if (moved) api.Data.save("panelPosition", position);
            };

            const fitPanel = () => {
                const viewport = document.documentElement;
                maxX = Math.max(0, viewport.clientWidth - panel.offsetWidth);
                maxY = Math.max(0, viewport.clientHeight - panel.offsetHeight);
                if (position) applyPosition(position);
            };

            const sizeObserver = new ResizeObserver(fitPanel);
            sizeObserver.observe(panel);
            fitPanel();
            panel.focus();
            const listeners = new AbortController();
            const { signal } = listeners;
            window.addEventListener("resize", fitPanel, { signal });
            title.addEventListener("pointerdown", startDrag, { signal });
            title.addEventListener("pointermove", moveDrag, { signal });
            title.addEventListener("pointerup", finishDrag, { signal });
            title.addEventListener("pointercancel", finishDrag, { signal });
            title.addEventListener("lostpointercapture", finishDrag, { signal });
            return () => {
                sizeObserver.disconnect();
                listeners.abort();
                if (drag && title.hasPointerCapture(drag.pointerId)) title.releasePointerCapture(drag.pointerId);
            };
        }, []);

        useEffect(() => {
            if (pickerOpen) searchRef.current?.focus();
        }, [pickerOpen]);

        useEffect(() => () => {
            pendingJoin.current = null;
        }, [guildId]);

        const closePicker = () => {
            setRoleQuery(null);
            roleButtonRef.current?.focus();
        };

        const selectRole = (id) => {
            onRole(id);
            closePicker();
        };

        const refreshResults = () => {
            adapter.refresh();
            setManualRefresh(current => current + 1);
        };

        const renderRoleList = list => h("ul", { className: "bomzhikhi-role-list" }, list.map(role =>
            h("li", { key: role.id },
                h("button", {
                    type: "button", className: "bomzhikhi-button bomzhikhi-role-option",
                    "aria-pressed": role.id === roleId, title: `ID: ${role.id}`,
                    onClick: () => selectRole(role.id)
                },
                h(RoleLabel, {role}),
                role.showId && h("small", { className: "bomzhikhi-role-id bomzhikhi-muted" }, role.id)))));

        const handleEscape = (event) => {
            if (event.key !== "Escape" || event.defaultPrevented) return;
            event.preventDefault();
            event.stopPropagation();
            if (pickerOpen) closePicker();
            else onClose();
        };

        const join = async (channel) => {
            if (pendingJoin.current) return;
            const request = { guildId, channelId: channel.id };
            pendingJoin.current = request;
            setJoinStatus({ ...request, text: "Подключение…", pending: true });
            let joined = false;
            try {
                joined = await adapter.join(guildId, channel.id, roleId, new Set(Object.keys(excluded)), excludedCategoryIds);
            } catch (error) {
                console.error("[Bomzhikhi] Voice connection failed", error);
            }
            if (pendingJoin.current !== request) return;
            pendingJoin.current = null;
            setJoinStatus(joined ? null : { ...request, text: "Не удалось подключиться к каналу.", pending: false });
        };

        const problem = adapter.getProblem();
        const visibleJoinStatus = joinStatus?.guildId === guildId ? joinStatus : null;
        const exclusionEntries = Object.entries(excluded).sort((a, b) => a[1].localeCompare(b[1], "ru"));

        const renderChannel = (channel, heading) =>
            h(channel.connected ? "div" : "li", { key: channel.id, className: "bomzhikhi-channel" },
                h("div", { className: "bomzhikhi-channel-header" },
                    h("div", { className: "bomzhikhi-channel-heading" },
                        h(heading, { className: "bomzhikhi-channel-title" },
                            h("span", { className: "bomzhikhi-channel-name bomzhikhi-channel-label" }, channel.name)),
                        channel.category && h("p", { className: "bomzhikhi-muted bomzhikhi-channel-category" }, channel.category),
                        h("p", { className: "bomzhikhi-muted bomzhikhi-channel-occupancy" },
                            channel.userLimit > 0
                                ? `${channel.occupantCount} из ${channel.userLimit}`
                                : `${channel.occupantCount} · без лимита`)),
                    channel.connected || !channel.joinable
                        ? h("span", {
                            className: "bomzhikhi-tag bomzhikhi-muted",
                            "data-state": channel.connected ? "connected" : "unavailable"
                        }, channel.connected ? "Вы здесь" : "Вход недоступен")
                        : h("button", {
                            type: "button", className: "bomzhikhi-button bomzhikhi-channel-button",
                            "aria-label": `Подключиться к каналу «${channel.name}»`,
                            "aria-disabled": visibleJoinStatus?.pending || undefined,
                            onClick: () => join(channel)
                        }, "Подключиться")),
                channel.members.length
                    ? h("ul", { className: "bomzhikhi-members", "aria-label": `Участники канала «${channel.name}»` },
                        channel.members.map(member => h("li", { key: member.id, className: "bomzhikhi-member" },
                            h("span", { className: "bomzhikhi-member-name" }, member.name),
                            h("button", {
                                type: "button", className: "bomzhikhi-button",
                                "aria-label": `Исключить из результатов: ${member.name}`,
                                onClick: () => {
                                    resultsRef.current?.focus();
                                    onExclude(member);
                                }
                            }, "Исключить"))))
                    : h("p", { className: "bomzhikhi-muted", role: "status" }, "Здесь нет участников, подходящих под фильтры."));

        return h("section", {
            className: "bomzhikhi-panel", role: "dialog", "aria-labelledby": "bomzhikhi-title",
            tabIndex: -1, ref: panelRef, onKeyDown: handleEscape
        },
        h("header", { className: "bomzhikhi-header" },
            h("h2", { id: "bomzhikhi-title", className: "bomzhikhi-title", ref: titleRef }, "Бомжихи"),
            h("button", {
                type: "button", className: "bomzhikhi-button bomzhikhi-close", "aria-label": "Закрыть", onClick: onClose
            }, "×")),
        h("div", { className: "bomzhikhi-content" },
            h("section", { className: "bomzhikhi-section", "aria-labelledby": "bomzhikhi-role-heading" },
                h("h3", { id: "bomzhikhi-role-heading", className: "bomzhikhi-section-title" }, "Роль сервера"),
                h("div", { className: "bomzhikhi-role-controls" },
                h("button", {
                    type: "button", className: "bomzhikhi-button bomzhikhi-role-button",
                    ref: roleButtonRef, "aria-expanded": pickerOpen,
                    "aria-controls": pickerOpen ? "bomzhikhi-role-picker" : undefined,
                    disabled: roles.length === 0,
                    onClick: () => pickerOpen ? closePicker() : setRoleQuery("")
                },
                h("span", { className: "bomzhikhi-role-selection", title: selectedRole ? `ID: ${selectedRole.id}` : undefined },
                    h(RoleLabel, {role: selectedRole}),
                    selectedRole?.showId && h("small", { className: "bomzhikhi-role-id bomzhikhi-muted" }, selectedRole.id)),
                h("span", { "aria-hidden": true }, pickerOpen ? "▴" : "▾")),
                selectedRole && h("button", {
                    type: "button", className: "bomzhikhi-button bomzhikhi-favorite-button",
                    "aria-label": "Избранная роль", "aria-pressed": favoriteIds.has(roleId),
                    title: favoriteIds.has(roleId) ? "Убрать роль из избранного" : "Добавить роль в избранное",
                    onClick: () => onToggleFavorite(roleId)
                }, h("span", { "aria-hidden": true }, favoriteIds.has(roleId) ? "★" : "☆"))),
                pickerOpen && h("div", { className: "bomzhikhi-role-picker", id: "bomzhikhi-role-picker" },
                    h("input", {
                        type: "search", className: "bomzhikhi-search", ref: searchRef,
                        placeholder: "Название, эмодзи или ID роли", "aria-label": "Поиск по названию, эмодзи или ID роли",
                        value: roleQuery, onChange: event => setRoleQuery(event.target.value),
                        onKeyDown: event => {
                            if (event.key !== "Enter" || event.nativeEvent.isComposing || matchingRoles.length === 0) return;
                            event.preventDefault();
                            selectRole((favoriteRoles[0] ?? matchingRoles[0]).id);
                        }
                    }),
                    matchingRoles.length
                        ? h("div", { className: "bomzhikhi-role-scroll" },
                            favoriteRoles.length > 0 && h("section", { "aria-labelledby": "bomzhikhi-favorites-heading" },
                                h("h4", { className: "bomzhikhi-role-group-title", id: "bomzhikhi-favorites-heading" }, "Избранные роли"),
                                renderRoleList(favoriteRoles)),
                            otherRoles.length > 0 && h("div", null,
                                favoriteRoles.length > 0 && h("h4", { className: "bomzhikhi-role-group-title" }, "Другие роли"),
                                renderRoleList(otherRoles)))
                        : h("p", { className: "bomzhikhi-muted", role: "status" }, "Роли не найдены."))),
            h("details", {
                className: "bomzhikhi-exclusions bomzhikhi-category-exclusions",
                onToggle: event => setCategoriesOpen(event.currentTarget.open)
            },
                h("summary", { ref: categorySummaryRef }, `Исключённые категории (${excludedCategoryIds.size})`),
                categoriesOpen && (categories.length > 0
                    ? h(React.Fragment, null,
                        h("p", { className: "bomzhikhi-muted" }, "Отметьте категории, чтобы скрыть их голосовые каналы из результатов."),
                        h("ul", { className: "bomzhikhi-members" }, categories.map(category => {
                            const key = normalizeRoleName(category.name);
                            return h("li", { key: category.id },
                                h("label", { className: "bomzhikhi-category-option", title: `ID: ${category.id}` },
                                    h("input", {
                                        type: "checkbox", checked: excludedCategoryIds.has(category.id),
                                        onChange: event => {
                                            const checked = event.target.checked;
                                            if (category.unavailable && !checked) categorySummaryRef.current?.focus();
                                            onSetCategoryExcluded({ id: category.id, name: category.name }, checked);
                                        }
                                    }),
                                    h("span", { className: "bomzhikhi-category-label" },
                                        h("span", null, key ? trimRolePadding(category.name) : "Категория без видимого названия"),
                                        (!key || categoryNames.get(key) > 1) &&
                                            h("small", { className: "bomzhikhi-role-id" }, category.id),
                                        category.unavailable && h("small", { className: "bomzhikhi-tag" }, "Недоступна"))));
                        })))
                    : h("p", { className: "bomzhikhi-muted" }, "На сервере нет доступных категорий."))),
            h("section", { className: "bomzhikhi-section", "aria-labelledby": "bomzhikhi-results-heading" },
                h("div", { className: "bomzhikhi-results-header" },
                    h("h3", {
                        className: "bomzhikhi-section-title", id: "bomzhikhi-results-heading", tabIndex: -1, ref: resultsRef
                    }, "Каналы"),
                    h("div", { className: "bomzhikhi-results-actions" },
                        h("select", {
                            className: "bomzhikhi-channel-sort", "aria-label": "Порядок каналов",
                            value: channelSort, onChange: event => onChannelSort(event.target.value)
                        },
                        h("option", { value: "availability" }, "Сначала доступные"),
                        h("option", { value: "name" }, "По названию")),
                        h("button", {
                            type: "button", className: "bomzhikhi-button bomzhikhi-refresh", onClick: refreshResults
                        }, "Обновить"))),
                h("p", { className: "bomzhikhi-muted bomzhikhi-refresh-feedback", role: "status" },
                    manualRefresh > 0 && h("span", { key: manualRefresh },
                        problem ? "Данные обновлены частично." : "Список обновлён.")),
                problem && h("p", { className: "bomzhikhi-muted bomzhikhi-error", role: "status" }, problem),
                visibleJoinStatus && h("p", {
                    className: visibleJoinStatus.pending ? "bomzhikhi-muted" : "bomzhikhi-muted bomzhikhi-error", role: "status"
                }, visibleJoinStatus.text),
                !problem && !currentChannel && !otherChannels.length && h("p", { className: "bomzhikhi-muted", role: "status" },
                    !roles.length ? "Роли сервера пока недоступны."
                        : !selectedRole ? (roleId ? "Сохранённая роль недоступна. Выберите другую." : "Выберите роль, чтобы увидеть её участников в голосовых каналах.")
                        : "Сейчас в доступных каналах нет участников с этой ролью."),
                currentChannel && h("section", {
                    className: "bomzhikhi-channel-group", "aria-labelledby": "bomzhikhi-current-channel-heading"
                },
                    h("h4", { className: "bomzhikhi-section-title", id: "bomzhikhi-current-channel-heading" }, "Текущий голосовой канал"),
                    renderChannel(currentChannel, "h5")),
                otherChannels.length > 0 && h("div", { className: "bomzhikhi-channel-group" },
                    currentChannel && h("h4", { className: "bomzhikhi-section-title", id: "bomzhikhi-other-channels-heading" }, "Другие каналы"),
                    h("ul", {
                        className: "bomzhikhi-channels",
                        "aria-labelledby": currentChannel ? "bomzhikhi-other-channels-heading" : undefined
                    }, otherChannels.map(channel => renderChannel(channel, currentChannel ? "h5" : "h4"))))),
            h("details", { className: "bomzhikhi-exclusions" },
                h("summary", { ref: exclusionsRef }, `Исключённые участники (${exclusionEntries.length})`),
                exclusionEntries.length
                    ? h("ul", { className: "bomzhikhi-members" }, exclusionEntries.map(([id, name]) =>
                        h("li", { key: id, className: "bomzhikhi-member" },
                            h("span", { className: "bomzhikhi-member-name" }, name),
                            h("button", {
                                type: "button", className: "bomzhikhi-button",
                                "aria-label": `Вернуть в результаты: ${name}`,
                                onClick: () => {
                                    exclusionsRef.current?.focus();
                                    onRestore(id);
                                }
                            }, "Вернуть"))))
                    : h("p", { className: "bomzhikhi-muted" }, "Список пуст."))));
    };
}

const launcherCss = `
#bomzhikhi-launcher {
    box-sizing: border-box;
    display: block;
    flex: 0 0 auto;
    width: calc(100% - 16px);
    margin: 6px 8px;
    padding: 6px 10px;
    border: 1px solid var(--border-subtle, #555867);
    border-radius: 6px;
    background: var(--background-mod-subtle, #33353f);
    color: var(--text-normal, #f2f3f5);
    font: 600 13px/1.4 var(--font-primary, sans-serif);
    text-align: center;
    cursor: pointer;
}
#bomzhikhi-launcher:hover, #bomzhikhi-launcher[aria-expanded="true"] {
    background: var(--background-mod-strong, #454753);
}
#bomzhikhi-launcher:focus-visible {
    outline: 2px solid var(--focus-primary, #5b8cff);
    outline-offset: 2px;
}
#bomzhikhi-launcher.bomzhikhi-launcher-floating {
    position: fixed;
    z-index: 10;
    inset: 72px auto auto 50%;
    width: max-content;
    max-width: calc(100vw - 32px);
    transform: translateX(-50%);
    margin: 0;
    background: var(--background-floating, #282930);
}
body:has([role="dialog"][aria-modal="true"]:not(#bomzhikhi-root *)) #bomzhikhi-launcher.bomzhikhi-launcher-floating,
[aria-hidden="true"] #bomzhikhi-launcher.bomzhikhi-launcher-floating {
    display: none;
}
`;

function getLauncherAnchor(channels, launcher) {
    // Discord anchors its top unread bar to a wrapper immediately before the scroller.
    let previous = channels?.previousElementSibling;
    if (previous === launcher) previous = launcher.previousElementSibling;
    const unreadWrapper = '[class^="positionedContainer_"], [class*=" positionedContainer_"]';
    return previous?.matches(unreadWrapper) ? previous : channels;
}

function isPreferenceId(id) {
    return typeof id === "string" && id.trim().length > 0;
}

function normalizeSavedNames(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([id, name]) =>
        isPreferenceId(id) && typeof name === "string"));
}

module.exports = class Bomzhikhi {
    constructor(meta) {
        this.meta = meta;
    }

    start() {
        if (this.api) return;
        this.api = new BdApi("Bomzhikhi");
        try {
            this.adapter = createDiscordAdapter(this.api);
            this.Panel = createPanel(this.api, this.adapter);
            this.preferences = this.loadPreferences();
            this.api.DOM.addStyle(launcherCss + panelCss);

            this.launcher = document.createElement("button");
            this.launcher.id = "bomzhikhi-launcher";
            this.launcher.type = "button";
            this.launcher.textContent = "Бомжихи";
            this.launcher.title = "Голосовые каналы по роли";
            this.launcher.setAttribute("aria-controls", "bomzhikhi-root");
            this.launcher.setAttribute("aria-haspopup", "dialog");
            this.launcher.setAttribute("aria-expanded", "false");
            this.launcher.onclick = () => {
                if (this.panelMount) this.closePanel(true);
                else if (this.guildId) this.renderPanel();
            };

            this.panelHost = document.createElement("div");
            this.panelHost.id = "bomzhikhi-root";
            this.scheduleLayout = () => {
                if (this.layoutFrame || !this.guildId) return;
                this.layoutFrame = requestAnimationFrame(() => {
                    this.layoutFrame = 0;
                    this.placeElements();
                });
            };
            this.sidebarSizeObserver = typeof ResizeObserver === "function"
                ? new ResizeObserver(this.scheduleLayout)
                : null;
            this.sidebarStyleObserver = new MutationObserver(this.scheduleLayout);
            this.observer = new MutationObserver(records => {
                if (!this.guildId) return;
                if (!this.panelHost.isConnected || !this.launcher.isConnected ||
                    (this.sidebar && !this.sidebar.isConnected) ||
                    (!this.launcher.classList.contains("bomzhikhi-launcher-floating") &&
                        this.launcher.nextElementSibling !== getLauncherAnchor(this.sidebar, this.launcher))) {
                    this.scheduleLayout();
                    return;
                }
                if (this.sidebar && this.panelHost.parentNode !== document.body) return;
                const selector = "#app-mount, #channels";
                for (const record of records) {
                    for (const node of record.addedNodes) {
                        if (node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector))) {
                            this.scheduleLayout();
                            return;
                        }
                    }
                }
            });
            this.observer.observe(document.body, {childList: true, subtree: true});
            window.addEventListener("resize", this.scheduleLayout);
            this.unsubscribeGuild = this.adapter.subscribeGuild(() => this.updateGuild());
            this.updateGuild();
        } catch (error) {
            this.stop();
            throw error;
        }
        try {
            this.releaseUpdater = createReleaseUpdater(this.api, this.meta,
                () => this.api.Data.load("automaticUpdates") !== false);
            if (this.api.Data.load("automaticUpdates") !== false) this.releaseUpdater?.start();
        } catch (error) {
            this.api.Logger?.warn("Не удалось запустить проверку обновлений", error);
        }
    }

    getSettingsPanel() {
        const api = this.api ?? new BdApi("Bomzhikhi");
        return api.UI.buildSettingsPanel({
            settings: [
                {
                    type: "switch",
                    id: "automaticUpdates",
                    name: "Автоматические обновления",
                    note: "Проверять GitHub Releases и устанавливать новые стабильные версии плагина.",
                    value: api.Data.load("automaticUpdates") !== false
                },
                {
                    type: "button",
                    id: "checkUpdates",
                    name: "Проверка обновлений",
                    note: "Проверить GitHub Releases и установить новый стабильный выпуск, если он доступен.",
                    children: "Проверить обновления",
                    disabled: !this.releaseUpdater,
                    onClick: () => this.releaseUpdater?.checkNow()
                }
            ],
            onChange: (_category, id, enabled) => {
                if (id !== "automaticUpdates") return;
                api.Data.save(id, enabled);
                if (enabled) {
                    api.Data.save("lastReleaseCheck", 0);
                    this.releaseUpdater?.start();
                } else {
                    this.releaseUpdater?.stopAutomatic();
                }
            }
        });
    }

    stop() {
        if (!this.api) return;
        this.releaseUpdater?.stop();
        this.releaseUpdater = null;
        this.unsubscribeGuild?.();
        this.unsubscribeGuild = null;
        this.observer?.disconnect();
        this.observer = null;
        this.sidebarSizeObserver?.disconnect();
        this.sidebarSizeObserver = null;
        this.sidebarStyleObserver?.disconnect();
        this.sidebarStyleObserver = null;
        this.sidebar = null;
        if (this.scheduleLayout) window.removeEventListener("resize", this.scheduleLayout);
        if (this.layoutFrame) cancelAnimationFrame(this.layoutFrame);
        this.layoutFrame = 0;
        this.closePanel(false);
        if (this.launcher) this.launcher.onclick = null;
        this.launcher?.remove();
        this.panelHost?.remove();
        this.api.DOM.removeStyle();
        this.guildId = null;
        this.launcher = null;
        this.panelHost = null;
        this.Panel = null;
        this.preferences = null;
        this.adapter = null;
        this.api = null;
    }

    updateGuild() {
        if (!this.api) return;
        const guildId = this.adapter.getGuildId() || null;
        if (this.guildId === guildId) return;

        this.guildId = guildId;
        if (!guildId) {
            this.closePanel(false);
            this.launcher.remove();
            this.panelHost.remove();
            this.sidebarSizeObserver?.disconnect();
            this.sidebarStyleObserver?.disconnect();
            this.sidebar = null;
            return;
        }

        this.placeElements();
        if (this.panelMount) {
            this.adapter.refresh();
            this.renderPanel();
        }
    }

    placeElements() {
        if (!this.guildId) return;
        const app = document.getElementById("app-mount") || document.body;
        if (this.panelHost.parentNode !== app) app.append(this.panelHost);

        const channels = this.sidebar && app.contains(this.sidebar)
            ? this.sidebar
            : app.querySelector("#channels");
        if (this.sidebar !== channels) {
            this.sidebarSizeObserver?.disconnect();
            this.sidebarStyleObserver?.disconnect();
            this.sidebar = channels;
            if (channels) this.sidebarSizeObserver?.observe(channels);
            for (let element = channels; element; element = element.parentElement) {
                this.sidebarStyleObserver?.observe(element, {
                    attributes: true,
                    attributeFilter: ["class", "style", "hidden", "aria-hidden"]
                });
                if (element === app) break;
            }
        }
        const useSidebar = channels?.getClientRects().length > 0 &&
            (channels.checkVisibility?.({visibilityProperty: true}) ?? true);
        const hadFocus = document.activeElement === this.launcher;
        this.launcher.classList.toggle("bomzhikhi-launcher-floating", !useSidebar);
        if (useSidebar) {
            const anchor = getLauncherAnchor(channels, this.launcher);
            if (this.launcher.nextElementSibling !== anchor) anchor.before(this.launcher);
        } else {
            const baseSelector = '[class^="baseLayer_"], [class*=" baseLayer_"]';
            const fallback = channels?.closest(baseSelector) || app.querySelector(baseSelector) || app;
            if (this.launcher.parentNode !== fallback) fallback.append(this.launcher);
        }
        if (hadFocus && document.activeElement !== this.launcher) this.launcher.focus();
    }

    loadPreferences() {
        const key = "guildPreferences";
        const saved = this.api.Data.load(key);
        if (saved !== undefined) {
            return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
        }
        const legacy = BdApi.Data.load("VoiceRoleNavigator", key);
        if (!legacy || typeof legacy !== "object" || Array.isArray(legacy)) return {};
        this.api.Data.save(key, legacy);
        return legacy;
    }

    getPreferences(guildId) {
        const raw = Object.hasOwn(this.preferences, guildId) ? this.preferences[guildId] : null;
        const saved = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
        const favoriteRoleIds = Array.isArray(saved.favoriteRoleIds)
            ? [...new Set(saved.favoriteRoleIds.filter(isPreferenceId))]
            : [];
        return {
            ...saved,
            roleId: isPreferenceId(saved.roleId) ? saved.roleId : null,
            channelSort: saved.channelSort === "name" ? "name" : "availability",
            excluded: normalizeSavedNames(saved.excluded),
            favoriteRoleIds,
            excludedCategories: normalizeSavedNames(saved.excludedCategories)
        };
    }

    updatePreferences(guildId, update) {
        if (!this.panelMount || guildId !== this.guildId) return;
        const current = this.getPreferences(guildId);
        const next = update(current);
        if (next === current) return;
        const preferences = {...this.preferences, [guildId]: next};
        this.api.Data.save("guildPreferences", preferences);
        this.preferences = preferences;
        this.renderPanel();
    }

    renderPanel() {
        const guildId = this.guildId;
        if (!guildId) return;
        if (!this.panelMount) {
            this.adapter.refresh();
            this.placeElements();
            this.panelMount = this.api.ReactDOM.createRoot(this.panelHost);
            this.launcher.setAttribute("aria-expanded", "true");
        }
        this.panelMount.render(this.api.React.createElement(this.Panel, {
            key: guildId,
            guildId,
            preferences: this.getPreferences(guildId),
            onRole: roleId => this.updatePreferences(guildId, prefs => ({...prefs, roleId})),
            onChannelSort: channelSort => this.updatePreferences(guildId, prefs => {
                if ((channelSort !== "availability" && channelSort !== "name") || prefs.channelSort === channelSort) return prefs;
                return {...prefs, channelSort};
            }),
            onExclude: ({id, name}) => this.updatePreferences(guildId, prefs => ({
                ...prefs,
                excluded: {...prefs.excluded, [id]: name}
            })),
            onRestore: id => this.updatePreferences(guildId, prefs => {
                if (!Object.hasOwn(prefs.excluded, id)) return prefs;
                const {[id]: removed, ...excluded} = prefs.excluded;
                return {...prefs, excluded};
            }),
            onToggleFavorite: roleId => this.updatePreferences(guildId, prefs => {
                if (!isPreferenceId(roleId)) return prefs;
                const favoriteRoleIds = prefs.favoriteRoleIds.includes(roleId)
                    ? prefs.favoriteRoleIds.filter(id => id !== roleId)
                    : [...prefs.favoriteRoleIds, roleId];
                return {...prefs, favoriteRoleIds};
            }),
            onSetCategoryExcluded: ({id, name}, excluded) => this.updatePreferences(guildId, prefs => {
                if (!isPreferenceId(id) || typeof excluded !== "boolean") return prefs;
                if (excluded) {
                    if (typeof name !== "string" ||
                        (Object.hasOwn(prefs.excludedCategories, id) && prefs.excludedCategories[id] === name)) return prefs;
                    return {...prefs, excludedCategories: {...prefs.excludedCategories, [id]: name}};
                }
                if (!Object.hasOwn(prefs.excludedCategories, id)) return prefs;
                const {[id]: removed, ...excludedCategories} = prefs.excludedCategories;
                return {...prefs, excludedCategories};
            }),
            onClose: () => {
                if (this.guildId === guildId) this.closePanel(true);
            }
        }));
    }

    closePanel(restoreFocus) {
        if (!this.panelMount) return;
        this.panelMount.unmount();
        this.panelMount = null;
        this.launcher.setAttribute("aria-expanded", "false");
        if (restoreFocus) {
            this.placeElements();
            this.launcher.focus();
        }
    }
};
