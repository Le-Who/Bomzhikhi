const changeSource = require("../test-support/change-source.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const filename = path.join(__dirname, "..", "Bomzhikhi.plugin.js");
const mountPanel = require("../test-support/panel-fixture.cjs").prepare({source: fs.readFileSync(filename, "utf8"), filename});
const crew = "👩‍🚀";
const iconHash = "0123456789abcdef0123456789abcdef";
const roles = [
    {id: "1001", name: "\u200B  " + crew + "  \u200B"},
    {id: "1002", name: "\u200B", unicodeEmoji: "♀️"},
    {id: "1003", name: "Поддержка", unicode_emoji: "🛡️"},
    {id: "1004", name: "\u2800", icon: iconHash},
    {id: "1005", name: "Участники"},
    {id: "1006", name: "\u200B"}
];

function openRolePicker(selectedId) {
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildRoleStore: {getSortedRoles: () => roles}
    };
    const preferences = {roleId: selectedId, favoriteRoleIds: ["1002"], excluded: {}, excludedCategories: {}};
    const {render} = mountPanel(stores, preferences);
    find(render(), node => hasClass(node, "bomzhikhi-role-button")).props.onClick();
    const panel = render();

    return {
        get selected() { return find(render(), node => hasClass(node, "bomzhikhi-role-selection")); },
        option: id => find(panel, node =>
            hasClass(node, "bomzhikhi-role-option") && node.props.title === `ID: ${id}`),
        favorites: find(panel, node => node.props?.["aria-labelledby"] === "bomzhikhi-favorites-heading")
    };
}

async function expectChangeFrames(source, flushFrames, expected) {
    await source.emitThenTick();
    assert.equal(flushFrames(), expected);
}

function hasClass(node, value) {
    return node.props?.className?.split(" ").includes(value);
}

test("the empty tracking tab accepts a manual query only when the add form is submitted", () => {
    const submitted = [];
    const handlers = {
        activeView: "tracked", trackedUsers: {},
        onTrackByQuery(query) {
            submitted.push(query);
            if (query === "@anna") {
                handlers.trackedUsers = {"1152889909363875900": "Анна"};
                return {status: "added", name: "Анна"};
            }
            return {status: "not-found"};
        },
        onClose: () => assert.fail("Escape should close the form first")
    };
    const {render, runEffects} = mountPanel({}, {roleId: null, favoriteRoleIds: [], excluded: {}, excludedCategories: {}},
        undefined, handlers);
    const trigger = () => action(render(), "Добавить пользователя");
    const form = () => find(render(), node => node.props?.id === "bomzhikhi-watch-add-form");
    const input = () => find(form(), node => node.type === "input");
    const type = value => input().props.onChange({target: {value}});
    assert.equal(form().props.hidden, true);
    trigger().props.onClick();
    assert.equal(trigger().props["aria-expanded"], true);
    type("@missing");
    assert.deepEqual(submitted, []);
    form().props.onSubmit({preventDefault() {}});
    assert.equal(input().props["aria-invalid"], true);
    assert.match(text(form()), /Имя не найдено/);
    const dialog = find(render(), node => node.props?.role === "dialog");
    dialog.props.onKeyDown({key: "Escape", nativeEvent: {}, preventDefault() {}, stopPropagation() {}});
    assert.equal(form().props.hidden, true);
    trigger().props.onClick();
    assert.equal(input().props.value, "");
    assert.equal(input().props["aria-invalid"], undefined);
    type("@anna");
    form().props.onSubmit({preventDefault() {}});
    assert.deepEqual(submitted, ["@missing", "@anna"]);
    assert.equal(form().props.hidden, true);
    runEffects();
    assert.match(text(render()), /Добавлено: Анна/);
});

function find(tree, predicate) {
    return findAll(tree, predicate)[0];
}

function findAll(tree, predicate) {
    if (typeof tree !== "object" || tree == null) return [];
    if (Array.isArray(tree)) return tree.flatMap(child => findAll(child, predicate));
    return (predicate(tree) ? [tree] : []).concat(findAll(tree.children, predicate));
}

function text(tree) {
    if (typeof tree === "string") return tree;
    if (Array.isArray(tree)) return tree.map(text).join("");
    return tree?.children ? text(tree.children) : "";
}

test("emoji-only role names preserve a joined glyph and plain roles still display their names", () => {
    const { option, selected } = openRolePicker("1001");
    assert.equal(text(find(option("1001"), node => hasClass(node, "bomzhikhi-role-name"))), crew);
    assert.equal(text(selected), crew);
    assert.equal(text(option("1005")), "Участники");
    assert.match(text(option("1006")), /Роль без видимого названия.*1006/);
});

test("a camel-case Unicode role icon renders in the selected and favorite roles", () => {
    const { selected, favorites } = openRolePicker("1002");
    assert.match(text(selected), /♀️/);
    assert.match(text(find(favorites, node => node.props?.title === "ID: 1002")), /♀️/);
});

test("a snake-case Unicode role icon renders alongside its name", () => {
    const { option } = openRolePicker("1003");
    assert.match(text(option("1003")), /🛡️/);
    assert.match(text(option("1003")), /Поддержка/);
});

test("uploaded role icons use the Discord CDN in the picker and selected role", () => {
    const picker = openRolePicker("1004");
    for (const displayed of [picker.option("1004"), picker.selected]) {
        const image = find(displayed, node => node.type === "img");
        assert.ok(image, "expected an uploaded role icon image");
        assert.ok(image.props.alt, "an image-only role needs a text alternative");
        const url = new URL(image.props.src);
        assert.equal(url.origin, "https://cdn.discordapp.com");
        assert.match(url.pathname, new RegExp(`^/role-icons/1004/${iconHash}\\.(?:png|webp)$`));
        assert.match(text(displayed), /1004/);
    }
    find(picker.selected, node => node.type === "img").props.onError();
    assert.match(text(picker.selected), /Роль без видимого названия.*1004/);
    assert.equal(find(picker.selected, node => node.type === "img"), undefined);
});

test("voice channel rows show total occupancy, capacity, and store updates", async t => {
    const limited = {id: "limited", type: 2, guild_id: "guild", name: "Limited", userLimit: 4};
    const unlimited = {id: "unlimited", type: 2, guild_id: "guild", name: "Unlimited", user_limit: 0};
    const snakeLimit = {id: "snake-limit", type: 2, guild_id: "guild", name: "Snake limit", user_limit: 8};
    const blocked = {id: "blocked", type: 2, guild_id: "guild", name: "Blocked", userLimit: 4};
    const moderator = {id: "moderator", type: 2, guild_id: "guild", name: "Moderator", userLimit: 1};
    const activeUsers = {
        limited: ["matching", "excluded", "another-role", "self"],
        unlimited: ["matching", "another-role"],
        "snake-limit": ["matching"],
        blocked: ["matching"],
        moderator: ["matching"]
    };
    const listeners = changeSource();
    const userListeners = changeSource();
    const usernames = {};
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        SelectedChannelStore: {getVoiceChannelId: () => "elsewhere"},
        GuildRoleStore: {getSortedRoles: () => roles},
        GuildChannelStore: {getChannels: () => ({
            VOCAL: [limited, unlimited, snakeLimit, blocked, moderator].map(channel => ({channel}))
        })},
        ChannelStore: {getChannel: () => undefined},
        VoiceStateStore: {
            getVoiceStatesForChannel: id => activeUsers[id].map(userId => ({userId})),
            ...listeners.store()
        },
        GuildMemberStore: {getMember: (_, id) => ({roles: id === "another-role" ? [] : ["1005"]})},
        PermissionStore: {can: (permission, channel) => {
            if (permission === (1n << 20n)) return channel !== blocked;
            if (permission === (1n << 24n)) return channel === moderator;
            return true;
        }},
        UserStore: {
            getCurrentUser: () => ({id: "self"}),
            getUser: id => ({username: usernames[id] ?? id}),
            ...userListeners.store()
        }
    };
    const preferences = {roleId: "1005", favoriteRoleIds: [], excluded: {excluded: "excluded"}, excludedCategories: {}};
    const {adapter, render, runEffects, flushFrames, stateWrites} = mountPanel(stores, preferences, {handleVoiceConnect() {}});
    const cleanup = runEffects();
    t.after(() => cleanup.forEach(callback => callback?.()));
    flushFrames();
    const row = id => find(render(), node => hasClass(node, "bomzhikhi-channel") && node.props.key === id);
    const occupancy = id => text(find(row(id), node => hasClass(node, "bomzhikhi-channel-occupancy")));

    const result = adapter.getChannels("guild", "1005", new Set(["excluded"]), new Set()).find(channel => channel.id === "limited");
    assert.deepEqual([result.occupantCount, result.userLimit, result.members.length], [4, 4, 3]);
    assert.equal(occupancy("limited"), "4/4");
    assert.match(text(row("limited")), /Нет мест/);
    openRoster(render, "Limited");
    assert.equal(text(find(row("limited"), node => hasClass(node, "bomzhikhi-member-name"))), "matching");
    assert.equal(occupancy("unlimited"), "2/∞");
    assert.equal(occupancy("snake-limit"), "1/8");
    assert.equal(occupancy("blocked"), "1/4");
    assert.match(text(row("blocked")), /Вход недоступен/);
    assert.equal(occupancy("moderator"), "1/1");
    assert.ok(action(row("moderator"), "Подключиться к каналу «Moderator»"));

    usernames.unrelated = "Someone else";
    await userListeners.emitThenTick();
    assert.equal(flushFrames(), 0);
    usernames.matching = "Updated name";
    await userListeners.emitThenTick();
    assert.equal(flushFrames(), 1);
    assert.equal(text(find(row("limited"), node => hasClass(node, "bomzhikhi-member-name"))), "Updated name");

    let scrollMeasurements = 0;
    const content = find(render(), node => node.props?.id === "bomzhikhi-channel-view");
    content.props.ref.current = {
        scrollTop: 10,
        getBoundingClientRect() {
            scrollMeasurements++;
            return {top: 0, bottom: 100};
        },
        querySelectorAll: () => []
    };
    const writesBeforeBurst = stateWrites();
    for (let i = 0; i < 500; i++) {
        listeners.emit();
    }
    await Promise.resolve();
    assert.equal(flushFrames(), 1);
    assert.equal(stateWrites(), writesBeforeBurst);
    assert.equal(scrollMeasurements, 0);

    activeUsers.limited = activeUsers.limited.filter(id => id !== "excluded");
    activeUsers.unlimited.push("excluded");
    await listeners.emitThenTick();
    assert.equal(occupancy("limited"), "4/4");
    assert.equal(flushFrames(), 1);
    assert.equal(occupancy("limited"), "3/4");
    assert.equal(occupancy("unlimited"), "3/∞");
    assert.equal(stateWrites(), writesBeforeBurst + 1);
    assert.equal(scrollMeasurements, 1);
    assert.ok(action(row("limited"), "Подключиться к каналу «Limited»"));
});

function mountVoiceSearch(t, {
    includeCurrent = false,
    currentLimit = 4,
    currentOccupants = ["matching", "another-role", "self"],
    otherOccupants = ["other-match"],
    membersWithOtherRole = ["another-role"],
    uncachedMembers = [],
    cameraUsers = [],
    streamUsers = [],
    voiceFlags = {},
    additionalChannels = [],
    blockedChannels = [],
    moveAllowedChannels = [],
    excluded = {},
    expandRoleMembersByDefault = false
} = {}) {
    const current = {id: "current", type: 2, guild_id: "guild", parent_id: "category", name: "Zulu", userLimit: currentLimit};
    const other = {id: "other", type: 2, guild_id: "guild", name: "Alpha"};
    const category = {id: "category", type: 4, guild_id: "guild", name: "Category"};
    const foreign = {...other, id: "foreign", guild_id: "another-guild", name: "Foreign"};
    const extra = additionalChannels.map(({id, name, userLimit}) => ({id, name, type: 2, guild_id: "guild", userLimit}));
    const connection = {id: current.id, listed: [...(includeCurrent ? [current, other] : [other]), ...extra]};
    const occupants = {current: currentOccupants, other: otherOccupants, foreign: ["matching"],
        ...Object.fromEntries(additionalChannels.map(({id, occupants}) => [id, occupants]))};
    const listeners = changeSource();
    const voiceCalls = [];
    const channels = new Map([current, other, category, foreign, ...extra].map(channel => [channel.id, channel]));
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        SelectedChannelStore: {
            getVoiceChannelId: () => connection.id,
            ...listeners.store()
        },
        GuildRoleStore: {getSortedRoles: () => [{id: "guild", name: "@everyone"}, ...roles]},
        GuildChannelStore: {getChannels: () => ({VOCAL: connection.listed.map(channel => ({channel}))})},
        ChannelStore: {getChannel: id => channels.get(id)},
        VoiceStateStore: {
            getVoiceStatesForChannel: id => (occupants[id] ?? []).map(userId => ({
                userId, selfVideo: cameraUsers.includes(userId), selfStream: streamUsers.includes(userId), ...voiceFlags[userId]
            })),
            ...listeners.store()
        },
        GuildMemberStore: {getMember: (_, id) => uncachedMembers.includes(id) ? undefined :
            {roles: [membersWithOtherRole.includes(id) ? "1003" : "1005"]}},
        PermissionStore: {can: (permission, channel) => {
            if (permission === (1n << 20n)) return !blockedChannels.includes(channel.id);
            if (permission === (1n << 24n)) return moveAllowedChannels.includes(channel.id);
            return true;
        }},
        UserStore: {getCurrentUser: () => ({id: "self"}), getUser: id => ({username: id})}
    };
    const preferences = {roleId: "1005", channelSort: "name", favoriteRoleIds: [], excluded, excludedCategories: {}};
    const {adapter, render, runEffects, runLayoutEffects, flushFrames, sortLabels} = mountPanel(stores, preferences, {
        handleVoiceConnect: ({channel}) => voiceCalls.push(channel.id)
    }, {
        expandRoleMembersByDefault,
        onCameraOnly: cameraOnly => { preferences.cameraOnly = cameraOnly; },
        onStreamOnly: streamOnly => { preferences.streamOnly = streamOnly; },
        onJoinableOnly: joinableOnly => { preferences.joinableOnly = joinableOnly; },
        onChannelSort: channelSort => { preferences.channelSort = channelSort; },
        onToggleFavorite: roleId => {
            preferences.favoriteRoleIds = preferences.favoriteRoleIds.includes(roleId)
                ? preferences.favoriteRoleIds.filter(id => id !== roleId) : [...preferences.favoriteRoleIds, roleId];
        },
        onRole: roleId => {
            preferences.roleId = roleId;
            preferences.roleFilterEnabled = true;
        },
        onRoleFilter: roleFilterEnabled => { preferences.roleFilterEnabled = roleFilterEnabled; },
        onExclude: ({id, name}) => { preferences.excluded = {...preferences.excluded, [id]: name}; },
        onRestore: id => {
            const excluded = {...preferences.excluded};
            delete excluded[id];
            preferences.excluded = excluded;
        }
    });
    const cleanup = runEffects();
    t.after(() => cleanup.forEach(callback => callback?.()));
    flushFrames();
    return {
        adapter, current, other, foreign, connection, preferences, render, runLayoutEffects, voiceCalls, sortLabels,
        refresh: () => expectChangeFrames(listeners, flushFrames, 1)
    };
}

function channelNames(panel) {
    return findAll(panel, node => hasClass(node, "bomzhikhi-channel-name")).map(text);
}

function currentHeading(panel) {
    return find(panel, node => /^h[1-6]$/.test(node.type) && text(node) === "Текущий голосовой канал");
}

function action(panel, label) {
    return find(panel, node => node.type === "button" && node.props?.["aria-label"] === label);
}

function summaryLabel(row) {
    return find(row, node => hasClass(node, "bomzhikhi-channel-toggle"))?.props?.["aria-description"];
}

function openRoster(render, name) {
    const button = action(render(), `Состав канала «${name}»`);
    if (!button.props["aria-expanded"]) button.props.onClick();
}

test("the role-member default is global, persists, and rerenders an open panel", () => {
    const {exports: Plugin} = vm.runInNewContext(
        fs.readFileSync(filename, "utf8") + "\nmodule",
        {module: {}},
        {filename}
    );
    const saved = new Map([["guildPreferences", {guild: {roleId: "1005"}}]]);
    const api = {
        Data: {load: key => saved.get(key), save: (key, value) => saved.set(key, value)},
        UI: {buildSettingsPanel: configuration => configuration}
    };
    const makePlugin = () => Object.assign(new Plugin(), {api});
    const preferenceId = "expandRoleMembersByDefault";
    const readSwitch = plugin => plugin.getSettingsPanel().settings.find(setting => setting.id === preferenceId);
    const plugin = makePlugin();
    let renders = 0;
    plugin.panelMount = {};
    plugin.renderPanel = () => { renders += 1; };

    assert.equal(readSwitch(plugin)?.value, false);
    plugin.getSettingsPanel().onChange(null, preferenceId, true);
    assert.equal(saved.get(preferenceId), true);
    assert.equal(readSwitch(makePlugin()).value, true);
    assert.equal(renders, 1);
    assert.equal(saved.get("guildPreferences").guild.roleId, "1005");
    plugin.getSettingsPanel().onChange(null, preferenceId, false);
    assert.equal(readSwitch(makePlugin()).value, false);
    assert.equal(renders, 2);
});

test("the card expands the full roster, with role matches first and self shown without actions", t => {
    const {render} = mountVoiceSearch(t, {currentOccupants: ["another-role", "self", "matching"]});
    const row = () => find(render(), node => hasClass(node, "bomzhikhi-channel") && node.props.key === "current");
    const button = () => action(row(), "Состав канала «Zulu»");
    const roster = () => find(row(), node => node.props?.id === button().props["aria-controls"]);
    assert.equal(text(find(row(), node => hasClass(node, "bomzhikhi-channel-occupancy"))), "3/4");
    assert.equal(button().props["aria-expanded"], false);
    assert.equal(roster().props.hidden, true);
    assert.equal(action(row(), "Исключить из результатов: matching"), undefined, "closed rosters are not mounted");
    assert.match(summaryLabel(row()), /^Участники с ролью \(2\)/);

    row().props.onClick({target: {closest: () => null}});
    assert.equal(button().props["aria-expanded"], true);
    const entries = findAll(roster(), node => hasClass(node, "bomzhikhi-member"));
    assert.deepEqual(Array.from(entries, entry => entry.props.key), ["self", "matching", "another-role"]);
    assert.deepEqual(Array.from(entries, entry => entry.props["data-has-role"]), [true, true, false]);
    assert.equal(text(entries[0]), "Вы");
    assert.equal(find(entries[0], node => node.type === "button"), undefined);
    assert.ok(find(entries[1], node => node.props?.["aria-label"] === "Есть выбранная роль"));
    assert.ok(action(entries[2], "Исключить из результатов: another-role"));
    assert.equal(action(entries[2], "Отслеживать: another-role").props.title, "Отслеживать");
    assert.equal(action(entries[2], "Исключить из результатов: another-role").props.title, "Исключить");
    row().props.onClick({target: {closest: () => ({})}});
    assert.equal(button().props["aria-expanded"], true);
    button().props.onClick();
    assert.equal(button().props["aria-expanded"], false);
});

test("other room controls retain one heading type when joining or leaving another room", async t => {
    const {connection, render, refresh} = mountVoiceSearch(t, {includeCurrent: true});
    const heading = name => find(render(), node => hasClass(node, "bomzhikhi-channel-title") && text(node) === name);
    const level = node => /^h[1-6]$/.test(node.type) ? Number(node.type[1]) :
        node.props.role === "heading" ? node.props["aria-level"] : null;
    const toggle = () => action(heading("Alpha"), "Состав канала «Alpha»");
    openRoster(render, "Alpha");
    const first = heading("Alpha");
    const id = toggle().props["aria-controls"];
    for (const current of ["current", null, "current"]) {
        connection.id = current; await refresh();
        const other = heading("Alpha");
        assert.equal(other.type, first.type, "a different room changing cannot replace the button’s heading ancestor");
        assert.equal(level(other), current ? 5 : 4);
        assert.equal(level(heading("Zulu")), current ? 5 : 4);
        assert.equal(toggle().type, "button");
        assert.equal(toggle().props["aria-expanded"], true);
        assert.equal(toggle().props["aria-controls"], id);
    }
});

test("the enabled member default opens current and other voice channel disclosures", t => {
    const {render} = mountVoiceSearch(t, {expandRoleMembersByDefault: true});
    const memberLists = findAll(render(), node => hasClass(node, "bomzhikhi-channel-members"));
    assert.deepEqual(memberLists.map(node => node.props.hidden), [false, false]);
});

test("a four-of-eight channel reports both role matches when one is excluded", t => {
    const {adapter, other, preferences, render, voiceCalls} = mountVoiceSearch(t, {
        currentLimit: 8,
        currentOccupants: ["matching", "excluded-match", "another-role", "self"],
        membersWithOtherRole: ["another-role", "self"],
        excluded: {"excluded-match": "excluded-match", "another-role": "another-role", "other-match": "other-match"}
    });
    const currentRow = () => find(render(), node => hasClass(node, "bomzhikhi-channel") && node.props.key === "current");
    openRoster(render, "Zulu");
    const memberDetails = () => find(currentRow(), node => hasClass(node, "bomzhikhi-channel-members"));
    const summary = () => summaryLabel(currentRow());

    assert.equal(text(find(currentRow(), node => hasClass(node, "bomzhikhi-channel-occupancy"))), "4/8");
    assert.match(summary(), /Участники с ролью \(2\).*Исключено:\s*1/);
    assert.ok(action(memberDetails(), "Исключить из результатов: matching"));
    for (const id of ["excluded-match", "another-role", "other-match", "self"]) {
        assert.equal(action(memberDetails(), `Исключить из результатов: ${id}`), undefined);
    }
    assert.deepEqual(channelNames(render()), ["Zulu"]);
    assert.equal(adapter.join("guild", other.id, preferences.roleId, new Set(Object.keys(preferences.excluded)), new Set()), false);

    action(memberDetails(), "Исключить из результатов: matching").props.onClick();
    assert.match(summary(), /Участники с ролью \(2\).*Исключено:\s*2/);
    assert.match(text(memberDetails()), /Вы/);
    assert.equal(action(memberDetails(), "Исключить из результатов: matching"), undefined);
    assert.deepEqual(channelNames(render()), ["Zulu"]);

    action(render(), "Вернуть в результаты: excluded-match").props.onClick();
    assert.match(summary(), /Участники с ролью \(2\).*Исключено:\s*1/);
    assert.ok(action(memberDetails(), "Исключить из результатов: excluded-match"));
    assert.deepEqual(voiceCalls, []);
});

test("@everyone includes the current user and uncached voice participants without making self excludable", t => {
    const {render, preferences} = mountVoiceSearch(t, {
        currentOccupants: ["uncached", "self"],
        uncachedMembers: ["uncached", "self"]
    });
    openRoster(render, "Zulu");
    const currentRow = () => find(render(), node => hasClass(node, "bomzhikhi-channel") && node.props.key === "current");
    const memberSummary = () => summaryLabel(currentRow());

    assert.match(memberSummary(), /^Участники с ролью \(0\)/);
    assert.equal(findAll(currentRow(), node => node.props?.["data-has-role"] === true).length, 0);
    preferences.roleId = "guild";
    assert.match(memberSummary(), /^Участники с ролью \(2\)/);
    assert.equal(findAll(currentRow(), node => node.props?.["data-has-role"] === true).length, 2);
    assert.ok(action(currentRow(), "Исключить из результатов: uncached"));
    assert.equal(action(currentRow(), "Исключить из результатов: self"), undefined);
});

test("the current voice channel appears above results even when absent from the guild voice list", t => {
    const {render} = mountVoiceSearch(t);
    openRoster(render, "Zulu");
    const panel = render();

    assert.ok(currentHeading(panel), "expected the current voice channel section");
    assert.deepEqual(channelNames(panel), ["Zulu", "Alpha"]);
    assert.ok(action(panel, "Исключить из результатов: matching"));
    assert.equal(action(panel, "Подключиться к каналу «Zulu»"), undefined);
});

test("the current voice channel remains available when excluding and restoring its only matching member", t => {
    const {render, voiceCalls} = mountVoiceSearch(t, {includeCurrent: true});
    const excludeMatching = "Исключить из результатов: matching";

    openRoster(render, "Zulu");
    openRoster(render, "Alpha");
    let panel = render();
    assert.ok(action(panel, "Исключить из результатов: another-role"));
    assert.equal(action(panel, "Исключить из результатов: self"), undefined);
    action(panel, excludeMatching).props.onClick();
    panel = render();
    assert.equal(action(panel, excludeMatching), undefined);
    assert.ok(action(panel, "Вернуть в результаты: matching"));
    action(panel, "Исключить из результатов: other-match").props.onClick();

    panel = render();
    assert.deepEqual(channelNames(panel), ["Zulu"]);
    assert.ok(currentHeading(panel));
    assert.equal(text(find(panel, node => hasClass(node, "bomzhikhi-channel-occupancy"))), "3/4");
    action(panel, "Вернуть в результаты: matching").props.onClick();
    panel = render();
    assert.ok(action(panel, excludeMatching));
    assert.equal(action(panel, "Вернуть в результаты: matching"), undefined);
    assert.deepEqual(voiceCalls, []);
});

test("joining a search result moves it to the current voice section without duplicating it", async t => {
    const {current, other, connection, render, voiceCalls, refresh} = mountVoiceSearch(t);
    const joinOther = "Подключиться к каналу «Alpha»";
    const joinButton = action(render(), joinOther);

    await joinButton.props.onClick();
    assert.deepEqual(voiceCalls, [other.id]);
    connection.id = other.id;
    connection.listed = [current, other];
    await joinButton.props.onClick();
    await refresh();

    const panel = render();
    assert.ok(currentHeading(panel));
    assert.deepEqual(channelNames(panel), ["Alpha", "Zulu"]);
    assert.equal(action(panel, joinOther), undefined);
    assert.ok(action(panel, "Подключиться к каналу «Zulu»"));
    assert.deepEqual(voiceCalls, [other.id]);
});

test("the current voice channel respects the selected server, excluded categories, and role selection", async t => {
    const {current, other, foreign, connection, preferences, render, refresh} = mountVoiceSearch(t);

    connection.id = foreign.id;
    connection.listed = [other, foreign];
    await refresh();
    assert.equal(currentHeading(render()), undefined);
    assert.deepEqual(channelNames(render()), ["Alpha"]);

    connection.id = current.id;
    connection.listed = [current, other];
    preferences.excludedCategories = {category: "Category"};
    await refresh();
    assert.equal(currentHeading(render()), undefined);
    assert.deepEqual(channelNames(render()), ["Alpha"]);

    preferences.excludedCategories = {};
    preferences.roleId = null;
    assert.equal(currentHeading(render()), undefined);
    assert.deepEqual(channelNames(render()), []);
});

test("camera search matches role and webcam on the same person and rechecks the filter when joining", async t => {
    const cameraUsers = ["another-role", "other-match"];
    const {preferences, render, refresh, voiceCalls} = mountVoiceSearch(t, {
        cameraUsers, streamUsers: ["matching"]
    });
    const checkbox = () => find(render(), node => node.type === "input" && node.props.type === "checkbox");
    assert.equal(checkbox().props.checked, false);
    checkbox().props.onChange({target: {checked: true}});
    assert.equal(checkbox().props.checked, true);
    let panel = render();
    assert.deepEqual(channelNames(panel), ["Alpha"]);
    assert.match(summaryLabel(panel), /Участники с ролью и камерой \(1\)/);
    const join = action(panel, "Подключиться к каналу «Alpha»");
    cameraUsers.pop();
    await join.props.onClick();
    assert.deepEqual(voiceCalls, []);
    await refresh();
    assert.deepEqual(channelNames(render()), []);

    action(render(), "Сбросить роль").props.onClick();
    assert.equal(preferences.roleId, null);
    openRoster(render, "Zulu");
    panel = render();
    assert.deepEqual(channelNames(panel), ["Zulu"]);
    assert.match(summaryLabel(panel), /Участники с камерой \(1\)/);
    assert.ok(action(panel, "Исключить из результатов: another-role"));
    assert.ok(action(panel, "Исключить из результатов: matching"));
});

test("unknown or newly listed room sort falls back to availability, then name", t => {
    const {preferences, render, sortLabels} = mountVoiceSearch(t, {
        additionalChannels: [{id: "z", name: "Zen", occupants: ["m"]}, {id: "b", name: "Beta", occupants: ["n"]}],
        blockedChannels: ["other"]
    });
    const expected = ["Zulu", "Beta", "Zen", "Alpha"]; // pinned; joinable by name; blocked
    for (const key of [null, "removed", "__proto__", "constructor", "future"]) {
        preferences.channelSort = key;
        assert.deepEqual(channelNames(render()), expected);
    }
    // Future visible mode added to the label registry without a matching implementation.
    for (const key of ["future", "constructor"]) {
        Object.defineProperty(sortLabels, key, {value: "Будущий режим", enumerable: true});
        preferences.channelSort = key;
        assert.deepEqual(channelNames(render()), expected);
    }
});

test("role sorts put joinable channels ahead, then compare count or share of all occupants", t => {
    const {preferences, render} = mountVoiceSearch(t, {
        additionalChannels: [
            {id: "count", name: "Count", occupants: ["m1", "m2", "m3", "other1", "other2"]},
            {id: "share", name: "Share", occupants: ["m4", "m5"]},
            {id: "blocked", name: "Blocked", occupants: ["m6", "m7", "m8", "m9"]}
        ],
        membersWithOtherRole: ["other1", "other2"],
        blockedChannels: ["blocked"]
    });
    preferences.channelSort = "roleCount";
    assert.deepEqual(channelNames(render()), ["Zulu", "Count", "Share", "Alpha", "Blocked"]);
    preferences.channelSort = "perspective";
    assert.deepEqual(channelNames(render()), ["Zulu", "Share", "Alpha", "Count", "Blocked"]);
});

test("perspective uses every real occupant and preserves joinability, exact ratios and role-count ties", t => {
    const {preferences, render} = mountVoiceSearch(t, {
        currentOccupants: ["self"],
        otherOccupants: ["alpha"],
        additionalChannels: [
            {id: "share", name: "Share", occupants: ["share-a", "share-b"]},
            {id: "equal", name: "Tie", occupants: ["tie-a", "tie-b"]},
            {id: "middle", name: "Middle", userLimit: 20, occupants: ["middle-a", "middle-b", "other-a"]},
            {id: "count", name: "Count", userLimit: 12, occupants: ["count-a", "count-b", "count-c", "other-b", "other-c"]},
            {id: "full", name: "Full", userLimit: 1, occupants: ["full-a"]},
            {id: "blocked", name: "Blocked", occupants: ["blocked-a", "blocked-b"]},
            {id: "move", name: "Move", userLimit: 1, occupants: ["move-a"]},
            {id: "empty", name: "Empty", occupants: []}
        ],
        membersWithOtherRole: ["other-a", "other-b", "other-c"],
        cameraUsers: ["self", "alpha", "share-a", "tie-a", "middle-a", "count-a", "full-a", "blocked-a", "move-a"],
        streamUsers: ["self", "alpha", "share-a", "tie-a", "middle-a", "count-a", "full-a", "blocked-a", "move-a"],
        excluded: {"middle-b": "Excluded role holder", "other-b": "Excluded other occupant"},
        blockedChannels: ["blocked"],
        moveAllowedChannels: ["move"]
    });
    const sort = () => find(render(), node => node.type === "select" && node.props["aria-label"] === "Порядок каналов");
    const roleBadge = (id) => {
        const row = find(render(), node => node.props?.["data-channel-id"] === id);
        return find(row, node => node.props?.["data-kind"] === "role");
    };
    sort().props.onChange({target: {value: "roleCount"}});
    assert.deepEqual(channelNames(render()), ["Zulu", "Count", "Middle", "Share", "Tie", "Alpha", "Move", "Blocked", "Full"]);
    assert.equal(text(roleBadge("middle")), "2");
    sort().props.onChange({target: {value: "perspective"}});
    assert.deepEqual(channelNames(render()), ["Zulu", "Share", "Tie", "Alpha", "Move", "Middle", "Count", "Blocked", "Full"]);
    assert.equal(text(roleBadge("middle")), "2/3 · 67%");
    assert.match(roleBadge("count").props.title, /3 из 5/);

    preferences.cameraOnly = true;
    preferences.streamOnly = true;
    assert.deepEqual(channelNames(render()), ["Zulu", "Share", "Tie", "Alpha", "Move", "Middle", "Count", "Blocked", "Full"]);
    assert.equal(text(roleBadge("middle")), "2/3 · 67%");
    assert.match(summaryLabel(find(render(), node => node.props?.["data-channel-id"] === "middle")), /2 из 3/);
    find(render(), node => node.props?.id === "bomzhikhi-role-heading").props.onClick();
    assert.equal(sort().props.value, "perspective");
    assert.deepEqual(channelNames(render()), ["Zulu", "Alpha", "Count", "Middle", "Move", "Share", "Tie", "Blocked", "Full"]);
    assert.equal(roleBadge("middle"), undefined);
    assert.match(text(render()), /Фильтр роли выключен.*доступности и названию/);
});

test("the favorite button keeps one SVG shape while changing pressed state and its tooltip", t => {
    const {render} = mountVoiceSearch(t);
    const star = () => action(render(), "Избранная роль");
    const shape = () => find(star(), node => node.type === "path").props.d;
    const geometry = shape();
    assert.equal(star().props["aria-pressed"], false);
    assert.equal(star().props.title, "Добавить роль в избранное");
    star().props.onClick();
    assert.equal(star().props["aria-pressed"], true);
    assert.equal(star().props.title, "Убрать роль из избранного");
    assert.equal(shape(), geometry);
    star().props.onClick();
    assert.equal(star().props["aria-pressed"], false);
});

test("an empty pinned channel displays no percentage in perspective mode", t => {
    const {preferences, render} = mountVoiceSearch(t, {
        currentOccupants: [], otherOccupants: [],
        additionalChannels: [{id: "occupied", name: "Occupied", occupants: ["other-match"]}]
    });
    preferences.channelSort = "perspective";
    const panel = render();
    assert.deepEqual(channelNames(panel), ["Zulu", "Occupied"]);
    const current = find(panel, node => node.props?.["data-channel-id"] === "current");
    const badge = find(current, node => node.props?.["data-kind"] === "role");
    assert.equal(text(badge), "0/0");
    assert.equal(badge.props.title, "0 из 0 в канале с выбранной ролью");
});

test("the role picker keeps Discord order while counts load and sorts using one guild request", async t => {
    const listeners = changeSource();
    const counts = {};
    let resolveRequest;
    let requests = 0;
    let countReads = 0;
    let rosterReads = 0;
    const request = new Promise(resolve => { resolveRequest = resolve; });
    const guildRoles = [...roles, {id: "guild", name: "@everyone"}];
    const channel = {id: "voice", name: "Voice", guild_id: "guild", type: 2};
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildRoleStore: {getSortedRoles: () => guildRoles},
        GuildChannelStore: {getChannels: () => ({VOCAL: [{channel}]})},
        VoiceStateStore: {getVoiceStatesForChannel() { rosterReads++; return [{userId: "member"}]; }},
        GuildMemberStore: {getMember: () => ({roles: ["1005"]})},
        PermissionStore: {can: () => true},
        UserStore: {getCurrentUser: () => ({id: "self"})},
        GuildRoleMemberCountStore: {
            getRoleMemberCount() { countReads++; return counts; },
            shouldFetch: () => !Object.hasOwn(counts, "1001"),
            ...listeners.store()
        }
    };
    const preferences = {roleId: "1005", favoriteRoleIds: ["1004", "1006"], excluded: {}, excludedCategories: {}};
    const {adapter, render, runEffects, flushFrames} = mountPanel(stores, preferences, null, {}, () => async guildId => {
        assert.equal(guildId, "guild");
        requests++;
        await request;
        Object.assign(counts, {"1001": 4, "1003": 50, "1006": 0});
        listeners.emit();
    });
    find(render(), node => hasClass(node, "bomzhikhi-role-button")).props.onClick();
    render();
    const cleanup = runEffects();
    t.after(() => cleanup.forEach(callback => callback?.()));
    flushFrames();
    const order = () => findAll(render(), node => hasClass(node, "bomzhikhi-role-option"))
        .map(node => node.props.title.replace("ID: ", ""));
    assert.deepEqual(order(), ["1004", "1006", "1001", "1002", "1003", "1005", "guild"]);
    const search = () => find(render(), node => node.props?.["aria-label"] === "Поиск по названию, эмодзи или ID роли");
    const countsBeforeTyping = countReads;
    search().props.onChange({target: {value: "Поддержка"}});
    assert.deepEqual(order(), ["1003"]);
    search().props.onChange({target: {value: ""}});
    assert.equal(countReads, countsBeforeTyping);
    await adapter.requestRoleMemberCounts("guild");
    assert.equal(requests, 1);

    resolveRequest();
    await request;
    await Promise.resolve();
    assert.equal(flushFrames(), 1);
    assert.deepEqual(order(), ["1006", "1004", "guild", "1003", "1001", "1002", "1005"]);
    assert.equal(rosterReads, 1, "loading role counts does not refresh channel rosters");
    await adapter.requestRoleMemberCounts("guild");
    assert.equal(requests, 1);
});

test("initial tracking view does not scan channel rosters", () => {
    let reads = 0;
    const channel = {id: "voice", name: "Voice", guild_id: "guild", type: 2};
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildRoleStore: {getSortedRoles: () => roles},
        GuildChannelStore: {getChannels: () => ({VOCAL: [{channel}]})},
        PermissionStore: {can: () => true},
        UserStore: {getCurrentUser: () => ({id: "self"})},
        VoiceStateStore: {getVoiceStatesForChannel() { reads++; return [{userId: "member"}]; }},
        GuildMemberStore: {getMember: () => ({roles: ["1005"]})}
    };
    const preferences = {roleId: "1005", favoriteRoleIds: [], excluded: {}, excludedCategories: {}};
    const handlers = {activeView: "tracked"};
    const {render} = mountPanel(stores, preferences, undefined, handlers);
    assert.equal(reads, 0);
    handlers.activeView = "channels";
    assert.deepEqual(channelNames(render()), ["Voice"]);
    assert.equal(reads, 1);
});

test("role toggle keeps the selected role and combines independently with other filters", t => {
    const {preferences, render} = mountVoiceSearch(t, {
        currentOccupants: ["self"],
        otherOccupants: ["matching"],
        additionalChannels: [
            {id: "other-role", name: "Other role", occupants: ["another-role"]},
            {id: "empty", name: "Empty", occupants: []}
        ],
        cameraUsers: ["another-role"]
    });
    const toggle = () => find(render(), node => node.props?.id === "bomzhikhi-role-heading");
    const picker = () => find(render(), node => node.props?.id === "bomzhikhi-role-picker");
    assert.equal(toggle().props["aria-pressed"], true, "a saved role is active by default");
    assert.deepEqual(channelNames(render()), ["Zulu", "Alpha"]);
    toggle().props.onClick();
    assert.equal(preferences.roleId, "1005");
    assert.equal(toggle().props["aria-pressed"], false);
    assert.equal(picker(), undefined);
    assert.deepEqual(channelNames(render()), ["Zulu", "Alpha", "Other role"]);

    preferences.cameraOnly = true;
    assert.deepEqual(channelNames(render()), ["Other role"]);
    toggle().props.onClick();
    assert.equal(toggle().props["aria-pressed"], true);
    assert.deepEqual(channelNames(render()), []);

    toggle().props.onClick();
    find(render(), node => hasClass(node, "bomzhikhi-role-button")).props.onClick();
    const role = find(picker(), node => hasClass(node, "bomzhikhi-role-option") && node.props.title === "ID: 1003");
    role.props.onClick();
    assert.equal(preferences.roleId, "1003");
    assert.equal(toggle().props["aria-pressed"], true);
    assert.deepEqual(channelNames(render()), ["Other role"]);
    action(render(), "Сбросить роль").props.onClick();
    assert.equal(preferences.roleId, null);
    assert.equal(toggle().props["aria-pressed"], undefined);
    toggle().props.onClick();
    assert.ok(picker(), "with no selection, the role control opens the picker");
});

test("participant profile links use the corresponding service and keep clicks inside the link", t => {
    const id = "1152889909363875900";
    const {render} = mountVoiceSearch(t, {otherOccupants: [id]});
    openRoster(render, "Alpha");
    const panel = render();
    const links = findAll(panel, node => node.type === "a");
    assert.deepEqual(Array.from(links, link => link.props.href), [
        `https://discord-sensor.com/members/${id}`,
        `https://discord-tracker.com/profile/${id}`
    ]);
    let stopped = 0;
    for (const link of links) {
        assert.equal(link.props.target, "_blank");
        assert.match(link.props.rel, /noopener/);
        assert.match(link.children[0].props.src, /^data:image\//);
        link.props.onClick({stopPropagation() { stopped++; }});
    }
    assert.equal(stopped, links.length);
});

test("camera and stream filters combine on one participant while badges count everyone in the room", t => {
    const both = ["same-person"];
    const {preferences, render} = mountVoiceSearch(t, {
        currentOccupants: [],
        otherOccupants: ["camera-only", "stream-only"],
        additionalChannels: [{id: "mixed", name: "Beta", occupants: [...both, "another-role"]}],
        cameraUsers: [...both, "camera-only", "another-role"],
        streamUsers: [...both, "stream-only", "another-role"]
    });
    preferences.streamOnly = true;
    assert.deepEqual(channelNames(render()), ["Alpha", "Beta"]);
    preferences.cameraOnly = true;
    openRoster(render, "Beta");
    const panel = render();
    assert.deepEqual(channelNames(panel), ["Beta"]);
    assert.match(summaryLabel(panel), /Участники с ролью, камерой и стримом \(1\)/);
    assert.match(summaryLabel(panel), /Включённые камеры: 2\. Активные стримы: 2/);
    assert.ok(action(panel, "Исключить из результатов: another-role"));
    preferences.roleId = null;
    assert.doesNotMatch(summaryLabel(render()), /выбранной ролью/);
});

test("camera and free-slot sorting put joinable rooms first and filter out unavailable rooms on request", t => {
    const {preferences, render} = mountVoiceSearch(t, {
        otherOccupants: ["m1"],
        additionalChannels: [
            {id: "camera", name: "Many cameras", occupants: ["m2", "m3"], userLimit: 3},
            {id: "blocked", name: "Blocked", occupants: ["m4", "m5", "m6"]},
            {id: "empty", name: "Empty", occupants: [], userLimit: 8}
        ],
        cameraUsers: ["m2", "m3", "m4", "m5", "m6"],
        blockedChannels: ["blocked"]
    });
    preferences.channelSort = "cameras";
    assert.deepEqual(channelNames(render()), ["Zulu", "Many cameras", "Alpha", "Blocked"]);
    preferences.roleId = null;
    preferences.joinableOnly = true;
    preferences.channelSort = "freeSlots";
    assert.deepEqual(channelNames(render()), ["Zulu", "Alpha", "Empty", "Many cameras"]);
});

test("tracked names survive leaving voice or losing server/channel visibility", async t => {
    const id = "1152889909363875900";
    const listeners = changeSource();
    let underTest = {channelId: "voice"};
    let allowed = true;
    let guildPresent = true;
    let queries = 0;
    const subscriptions = listeners.store();
    const channels = {
        voice: {id: "voice", name: "Green room", type: 2, guild_id: "second"},
        stage: {id: "stage", name: "Stage", type: 13, guild_id: "second"},
        dm: {id: "dm", name: "Private", type: 3}
    };
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        ChannelStore: {getChannel: key => channels[key]},
        GuildStore: {...subscriptions, getGuild: key => key === "second" && guildPresent ? {name: "Second server"} : undefined},
        VoiceStateStore: {...subscriptions, getDiscoverableVoiceStateForUser() { queries++; return underTest; },
            getVoiceStateForUser() { throw Error("must only use the discoverable API when supplied"); }},
        PermissionStore: {...subscriptions, can: () => allowed},
        UserStore: {getCurrentUser: () => ({id: "self"}), getUser: () => ({username: "Current name"})}
    };
    const removed = [];
    const handlers = {activeView: "channels", trackedUsers: {[id]: "Saved name"},
        onViewChange: view => { handlers.activeView = view; },
        onUntrack: removedId => { removed.push(removedId); delete handlers.trackedUsers[removedId]; }
    };
    const preferences = {roleId: "absent", favoriteRoleIds: [], excluded: {[id]: "Excluded"}, excludedCategories: {}, streamOnly: true};
    const {render, runEffects, flushFrames} = mountPanel(stores, preferences, null, handlers);
    render();
    const initialCleanups = runEffects();
    assert.equal(queries, 0);
    find(render(), node => node.type === "button" && text(node) === "Отслеживаемые").props.onClick();
    initialCleanups.forEach(cleanup => cleanup?.());
    render();
    const cleanups = runEffects();
    t.after(() => cleanups.forEach(cleanup => cleanup?.()));
    const watched = () => find(render(), node => node.props?.id === "bomzhikhi-tracked-view");
    assert.match(text(watched()), /Current nameSecond server \/ Green room/);
    assert.equal(findAll(watched(), node => node.type === "a").length, 2);

    const refresh = () => expectChangeFrames(listeners, flushFrames, 1);
    for (const state of [{channelId: "dm"}, {channelId: "voice", discoverable: false}, undefined]) {
        underTest = state;
        await refresh();
        assert.match(text(watched()), /Current nameНе найден в доступных голосовых данных/);
    }
    underTest = {channelId: "stage"};
    await refresh();
    assert.match(text(watched()), /Second server \/ Stage/);
    allowed = false;
    await refresh();
    assert.match(text(watched()), /Current nameНе найден в доступных голосовых данных/);
    allowed = true;
    guildPresent = false;
    await refresh();
    assert.match(text(watched()), /Current nameНе найден в доступных голосовых данных/);
    action(watched(), "Перестать отслеживать: Current name").props.onClick();
    assert.deepEqual(removed, [id]);
});

test("tracking reads the cold local voice index and validates cross-server actions again on click", () => {
    const id = "1152889909363875900";
    const guilds = {
        first: {id: "first", name: "Home"},
        second: {id: "second", name: "Remote"},
        third: {id: "third", name: "Unloaded"}
    };
    const channels = {
        hidden: {id: "hidden", guild_id: "first", type: 2, name: "Hidden"},
        stage: {id: "stage", guild_id: "second", type: 13, name: "Stage", userLimit: 2}
    };
    let location = {userId: id, channelId: "stage", discoverable: true};
    let connect = true;
    let visible = true, mounted = true, closeOnPermissionRead = false;
    let occupants = {[id]: location};
    const hidden = {userId: id, channelId: "hidden", discoverable: true};
    const calls = [];
    const reveals = [];
    const stores = {
        UserStore: {getCurrentUser: () => ({id: "self"})},
        SelectedGuildStore: {getGuildId: () => "first"},
        ChannelStore: {getChannel: channelId => channels[channelId]},
        GuildStore: {getGuilds: () => guilds},
        VoiceStateStore: {
            getAllVoiceStates: () => ({first: {[id]: hidden}, second: {[id]: location}, third: {},
                stranger: {[id]: {channelId: "missing"}}}),
            getDiscoverableVoiceStateForUser: () => hidden,
            getDiscoverableVoiceState: (guildId) => guildId === "second" ? location : hidden,
            getVoiceStatesForChannel: () => occupants
        },
        PermissionStore: {can(permission, channel) {
            if (closeOnPermissionRead) mounted = false;
            return channel.id !== "hidden" && (permission === 1n << 10n ? visible : permission === 1n << 20n && connect);
        }}
    };
    const preferences = {roleId: null, favoriteRoleIds: [], excluded: {}, excludedCategories: {}};
    const {adapter, render, timerCount} = mountPanel(stores, preferences, {
        handleVoiceConnect: ({channel}) => calls.push(channel.id)
    }, {activeView: "tracked", trackedUsers: {[id]: "Tracked"}, isRoomPanelCurrent: () => mounted,
        onUntrack: () => calls.push("removed"), onRevealSidebar: (channelId, previousPath, guildId) => reveals.push([guildId, channelId])}, needle => {
        assert.equal(needle, "transitionTo -");
        return pathname => calls.push(pathname);
    });
    const watched = () => find(render(), node => node.props?.id === "bomzhikhi-tracked-view");
    assert.equal(text(find(watched(), node => node.type === "summary")), "Данные серверов —/3");
    assert.match(text(watched()), /Remote \/ Stage/);
    assert.doesNotMatch(text(watched()), /Unloaded|Hidden/);
    assert.equal(timerCount(), 0);
    const open = action(watched(), "Открыть канал «Stage» на сервере «Remote»");
    const enter = action(watched(), "Войти в канал «Stage» на сервере «Remote»");
    const remove = action(watched(), "Перестать отслеживать: Tracked");
    for (const button of [open, enter, remove]) {
        assert.equal(button.props.title, button.props["aria-label"]);
        assert.equal(find(button, node => node.type === "svg")?.props["aria-hidden"], true);
        assert.equal(text(button), "");
    }
    assert.equal(enter.props.disabled, false);
    open.props.onClick();
    assert.deepEqual(calls, ["/channels/second/stage"]);
    assert.deepEqual(reveals, [["second", "stage"]]);
    enter.props.onClick();
    enter.props.onClick();
    assert.deepEqual(calls, ["/channels/second/stage", "stage"]);

    connect = false;
    assert.equal(adapter.joinTrackedChannel(id, "second", "stage"), false);
    connect = true;
    occupants = {...occupants, other: {userId: "other"}};
    assert.equal(adapter.joinTrackedChannel(id, "second", "stage"), false);
    visible = false;
    open.props.onClick();
    assert.match(text(watched()), /Не удалось открыть канал/);
    assert.doesNotMatch(text(watched()), /Remote \/ Stage/);
    visible = true;
    location = undefined;
    assert.equal(adapter.openTrackedChannel(id, "second", "stage"), false);
    assert.equal(adapter.joinTrackedChannel(id, "second", "stage"), false);
    assert.deepEqual(calls, ["/channels/second/stage", "stage"]);
    assert.deepEqual(reveals, [["second", "stage"]]);

    assert.equal(adapter.isVisibleSidebarChannel("second", "stage"), true);

    // The surface can close inside a host getter, after the click's entry check.
    location = {userId: id, channelId: "stage", discoverable: true};
    closeOnPermissionRead = true;
    open.props.onClick();
    remove.props.onClick();
    assert.deepEqual(calls, ["/channels/second/stage", "stage"], "late open and removal are both inert");
    assert.deepEqual(reveals, [["second", "stage"]], "no reveal for an expired owner");
});

test("server data checks include locally visible empty rooms and can find a tracked user from a room roster", () => {
    const id = "1152889909363875900";
    const guilds = Object.fromEntries(Array.from({length: 32}, (_, i) => [
        `guild${i}`, {id: `guild${i}`, name: `Server ${i}`}
    ]));
    const rooms = Object.fromEntries(Object.keys(guilds).map((guildId, i) => [
        `voice${i}`, {id: `voice${i}`, guild_id: guildId, name: `Room ${i}`, type: i === 29 ? 13 : 2}
    ]));
    const index = Object.fromEntries(Object.keys(guilds).map((guildId, i) => [
        guildId, i < 10 ? {other: {channelId: `voice${i}`, discoverable: true}} : {}
    ]));
    const stageLocation = {userId: id, channelId: "voice29", discoverable: true};
    const rosterReads = [];
    const calls = [];
    let newlyLoaded = false;
    let stageRoster = {};
    let rosterUnavailable = false;
    const stores = {
        UserStore: {getCurrentUser: () => ({id: "self"})},
        GuildStore: {getGuilds: () => guilds},
        ChannelStore: {
            getChannel: channelId => rooms[channelId],
            getMutableGuildChannelsForGuild: guildId => {
                const i = Number(guildId.slice(5));
                if (i === 30 && !newlyLoaded) return {};
                return {[`voice${i}`]: rooms[`voice${i}`]};
            }
        },
        PermissionStore: {can: (_, room) => room.id !== "voice31"},
        VoiceStateStore: {
            getAllVoiceStates: () => index,
            getVoiceStatesForChannel(channelId) {
                if (rosterUnavailable) throw Error("Roster temporarily unavailable");
                rosterReads.push(channelId);
                return channelId === "voice29" ? stageRoster : {};
            }
        }
    };
    const preferences = {roleId: null, favoriteRoleIds: [], excluded: {}, excludedCategories: {}};
    const {adapter, render, runEffects, flushFrames} = mountPanel(stores, preferences, null,
        {activeView: "tracked", trackedUsers: {[id]: "Tracked"}}, () => path => calls.push(path));
    const coverage = () => text(find(render(), node => node.type === "summary"));
    const refresh = () => action(render(), "Обновить данные серверов");
    const status = () => text(find(render(), node => hasClass(node, "bomzhikhi-refresh-feedback")));
    assert.equal(coverage(), "Данные серверов —/32");
    assert.equal(rosterReads.length, 0);
    runEffects();
    while (flushFrames()) {}
    assert.equal(coverage(), "Данные серверов 30/32");
    assert.match(text(render()), /Не найден в доступных голосовых данных/);
    assert.equal(rosterReads.length, 30);

    stageRoster = {[id]: stageLocation};
    newlyLoaded = true;
    refresh().props.onClick();
    refresh().props.onClick();
    assert.match(status(), /Проверяем/);
    while (flushFrames()) {}
    assert.equal(coverage(), "Данные серверов 31/32");
    assert.match(status(), /Данные клиента проверены/);
    assert.match(text(render()), /Server 29 \/ Room 29/);
    assert.equal(rosterReads.includes("voice31"), false);
    const open = action(render(), "Открыть канал «Room 29» на сервере «Server 29»");
    open.props.onClick();
    assert.deepEqual(calls, ["/channels/guild29/voice29"]);

    index.guild29[id] = {...stageLocation, discoverable: false};
    assert.equal(adapter.openTrackedChannel(id, "guild29", "voice29"), false);
    refresh().props.onClick();
    assert.match(status(), /Проверяем/);
    while (flushFrames()) {}
    assert.equal(coverage(), "Данные серверов 31/32");
    assert.match(status(), /Данные клиента проверены/);
    assert.match(text(render()), /Не найден в доступных голосовых данных/);
    assert.doesNotMatch(text(render()), /Room 29/);

    rosterUnavailable = true;
    refresh().props.onClick();
    while (flushFrames()) {}
    assert.match(status(), /Не удалось завершить проверку/);
    rosterUnavailable = false;
    refresh().props.onClick();
    while (flushFrames()) {}
    assert.match(status(), /Данные клиента проверены/);
});

test("a failed local snapshot keeps only saved-name editing, not stale actions or an invented absence", () => {
    const id = "100000000000000051", name = "Локальная запись";
    const props = {activeView:"channels", trackedUsers:{[id]:name}, onTrackByQuery:() => assert.fail("unexpected lookup")};
    const p = mountPanel({UserStore:{getCurrentUser:() => ({id:"local"})}},
        {favoriteRoleIds:[], excluded:{}, excludedCategories:{}}, null, props);
    let fails = true, reads = 0, scans = 0, opens = 0, notify;
    p.adapter.getTrackingSnapshot = () => {
        reads++; if (fails) throw Error("internal fixture detail");
        return {entries:[{id, name}], guildCount:0};
    };
    p.adapter.scanTrackingRosters = () => { scans++; return null; };
    p.adapter.subscribeTracked = cb => { notify = cb; return () => {}; };
    p.adapter.openMemberProfile = () => { opens++; return true; };
    props.activeView = "tracked";
    const commit = () => { const tree = p.render(); p.runLayoutEffects(); p.runEffects(); return tree; };
    const retry = () => action(p.render(), "Обновить данные серверов").props.onClick();
    const isSafe = tree => {
        assert.match(text(tree), /Данные временно недоступны/);
        assert.doesNotMatch(text(tree), /Не найден в доступных голосовых данных|internal fixture/);
        assert.ok(action(tree, "Перестать отслеживать: " + name));
        assert.equal(action(tree, "Открыть профиль Discord: " + name), undefined);
        assert.ok(action(tree, "Добавить пользователя"), "local list editing remains independent");
    };
    isSafe(commit()); assert.equal(reads, 1); assert.equal(scans, 0);
    props.trackedUsers = {...props.trackedUsers, "second-local":"Ещё одна запись"};
    isSafe(commit()); assert.equal(reads, 1, "a local edit is not a retry");
    retry(); isSafe(commit()); assert.equal(reads, 2);
    fails = false; retry(); let tree = commit();
    assert.match(text(tree), /Не найден в доступных голосовых данных/);
    const old = action(tree, "Открыть профиль Discord: " + name).props.onClick;
    const click = {stopPropagation(){}, currentTarget:{closest:() => null}};
    fails = true; notify(); p.flushFrames(); old(click); assert.equal(opens, 0, "invalid before the fallback commits");
    isSafe(commit()); notify(); assert.equal(p.flushFrames(), 0);
    fails = false; retry(); tree = commit(); old(click); assert.equal(opens, 0, "recovery does not revive old clicks");
    action(tree, "Открыть профиль Discord: " + name).props.onClick(click); assert.equal(opens, 1);
    assert.equal(scans, 0); assert.equal(reads, 5); p.unmount();
});

test("pre-frame failures leave the saved list editable and require an explicit retry", () => {
    const trackedUsers = {"100000000000000051": "Локальная запись"};
    const stores = {UserStore:{getCurrentUser: () => ({id:"local"})}, GuildStore:{getGuilds: () => ({})}};
    let current = true;
    const panel = mountPanel(stores, {favoriteRoleIds:[], excluded:{}, excludedCategories:{}}, null,
        {activeView:"tracked", trackedUsers, isRoomPanelCurrent:() => current});
    let phase, attempts = 0;
    const maybeFail = where => { if (phase === where) throw Error("fixture-only internal detail"); };
    panel.adapter.refresh = () => maybeFail("prepare");
    panel.adapter.scanTrackingRosters = () => {
        attempts++; maybeFail("create");
        return {next: () => ({done:true, value:{checkedGuilds:[]}})};
    };
    const feedback = () => text(find(panel.render(), n => hasClass(n, "bomzhikhi-refresh-feedback")));
    const retry = () => action(panel.render(), "Обновить данные серверов").props.onClick();
    const settle = () => { while (panel.flushFrames()) {} };
    panel.runEffects(); settle();
    for (const where of ["prepare", "create"]) {
        phase = where;
        const before = attempts;
        retry();
        assert.match(feedback(), /Не удалось завершить проверку/);
        assert.ok(action(panel.render(), "Перестать отслеживать: Локальная запись"));
        assert.equal(panel.flushFrames(), 0);
        assert.equal(attempts, before + (where === "create" ? 1 : 0));
        phase = null; retry(); settle();
        assert.match(feedback(), /Данные клиента проверены/);
        assert.equal(attempts, before + (where === "create" ? 2 : 1));
    }
    const prior = attempts;
    const priorStatus = feedback();
    panel.adapter.refresh = () => { current = false; };
    retry();
    assert.equal(attempts, prior, "leaving during preparation does not start new work");
    current = true;
    panel.adapter.refresh = () => {};
    panel.adapter.scanTrackingRosters = () => { current = false; throw Error("departed"); };
    retry();
    assert.equal(feedback(), priorStatus, "nothing published by the previous view");
    assert.equal(panel.flushFrames(), 0);
});

test("the watchlist saves only unique IDs and fallback names, and compact mode is a global setting", () => {
    const {exports: Plugin} = vm.runInNewContext(
        fs.readFileSync(filename, "utf8") + "\nmodule", {module: {}}, {filename}
    );
    const saved = new Map();
    const api = {
        Data: {load: key => saved.get(key), save: (key, value) => saved.set(key, value)},
        UI: {buildSettingsPanel: configuration => configuration},
        React: {createElement: (_, props) => props}
    };
    const id = "1152889909363875900";
    const plugin = Object.assign(new Plugin(), {api, guildId: "guild", preferences: {}, trackedUsers: {},
        panelMount: {render() {}}, Panel() {}});
    const settings = plugin.getSettingsPanel();
    assert.equal(settings.settings.find(setting => setting.id === "compactRows").value, false);
    settings.onChange(null, "compactRows", true);
    assert.equal(plugin.getSettingsPanel().settings.find(setting => setting.id === "compactRows").value, true);
    plugin.updateTrackedUsers(id, "Fallback");
    plugin.updateTrackedUsers(id, "Duplicate");
    assert.deepEqual(Object.entries(saved.get("trackedUsers")), [[id, "Fallback"]]);
    plugin.updateTrackedUsers(id);
    assert.deepEqual(Object.entries(saved.get("trackedUsers")), []);
});

test("pausing channel refresh keeps rows and rosters in place while tracking stays live", async t => {
    const makeChannel = name => ({id: name, name, guild_id: "guild", type: 2});
    const channels = new Map(["Alpha", "Beta", "Gamma"].map(name => [name, makeChannel(name)]));
    const occupants = {Alpha: ["tracked"], Beta: ["one", "two"], Gamma: []};
    const muted = new Set(["tracked"]);
    const hidden = new Set();
    const voiceSubscriptions = changeSource();
    const accessSubscriptions = changeSource();
    const voiceCalls = [];
    let reads = 0;
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        SelectedChannelStore: {getVoiceChannelId: () => null},
        GuildStore: {getGuild: () => ({name: "Server"})},
        GuildRoleStore: {getSortedRoles: () => roles},
        GuildChannelStore: {...accessSubscriptions.store(), getChannels: () => ({VOCAL: [...channels.values()].map(channel => ({channel}))})},
        ChannelStore: {...accessSubscriptions.store(), getChannel: id => channels.get(id)},
        VoiceStateStore: {
            ...voiceSubscriptions.store(),
            getVoiceStatesForChannel: id => {
                reads++;
                return (occupants[id] ?? []).map(userId => ({userId, selfMute: muted.has(userId)}));
            },
            getDiscoverableVoiceStateForUser: userId => {
                const channelId = Object.keys(occupants).find(key => occupants[key].includes(userId));
                return channelId ? {channelId} : null;
            }
        },
        PermissionStore: {...accessSubscriptions.store(), can: (permission, channel) =>
            permission !== (1n << 10n) || !hidden.has(channel.id)},
        GuildMemberStore: {getMember: () => ({roles: ["1005"]})},
        UserStore: {getCurrentUser: () => ({id: "self"}), getUser: id => ({username: id})}
    };
    const preferences = {roleId: "1005", channelSort: "roleCount", favoriteRoleIds: [], excluded: {}, excludedCategories: {hidden: "Hidden"}};
    const handlers = {
        trackedUsers: {"tracked": "Tracked"},
        onViewChange: view => { handlers.activeView = view; },
        onAutoRefreshChannels: enabled => { handlers.autoRefreshChannels = enabled; },
        onChannelSort: sort => { preferences.channelSort = sort; },
        onCameraOnly: enabled => { preferences.cameraOnly = enabled; }
    };
    const {render, runEffects, flushFrames} = mountPanel(stores, preferences, {
        handleVoiceConnect: ({channel}) => voiceCalls.push(channel.id)
    }, handlers);
    let cleanups = [];
    t.after(() => cleanups.forEach(cleanup => cleanup?.()));
    const restartEffects = () => {
        cleanups.forEach(cleanup => cleanup?.());
        render();
        cleanups = runEffects();
        flushFrames();
    };
    const change = (subscriptions, frames) => expectChangeFrames(subscriptions, flushFrames, frames);
    const toggle = () => find(render(), node => hasClass(node, "bomzhikhi-list-auto-refresh")).children[0];
    const selectTab = label => find(render(), node => node.type === "button" &&
        Object.hasOwn(node.props, "aria-pressed") && text(node) === label).props.onClick();
    restartEffects();
    assert.equal(toggle().props.checked, true);
    assert.deepEqual(channelNames(render()), ["Beta", "Alpha"]);
    openRoster(render, "Alpha");
    toggle().props.onChange({target: {checked: false}});
    restartEffects();
    const readsBeforeVoiceChanges = reads;

    occupants.Alpha = ["one", "two"];
    occupants.Beta = [];
    occupants.Gamma = ["tracked"];
    muted.clear();
    await change(voiceSubscriptions, 0);
    assert.deepEqual(channelNames(render()), ["Beta", "Alpha"]);
    assert.ok(action(render(), "Исключить из результатов: tracked"));
    assert.ok(find(render(), node => node.props?.["aria-label"] === "Микрофон отключён участником"));
    const genuineCounts = () => findAll(render(), node => node.props?.["data-kind"] === "role").map(text);
    assert.deepEqual(genuineCounts(), ["2", "1"]);

    selectTab("Отслеживаемые");
    restartEffects();
    assert.match(text(find(render(), node => node.props?.id === "bomzhikhi-tracked-view")), /Server \/ Gamma/);
    occupants.Alpha.push("tracked");
    occupants.Gamma = [];
    await change(voiceSubscriptions, 1);
    assert.match(text(find(render(), node => node.props?.id === "bomzhikhi-tracked-view")), /Server \/ Alpha/);
    occupants.Alpha.pop();
    occupants.Gamma = ["tracked"];
    selectTab("Каналы");
    restartEffects();
    const byName = find(render(), node => node.type === "select" && node.props["aria-label"] === "Порядок каналов");
    byName.props.onChange({target: {value: "name"}});
    assert.deepEqual(channelNames(render()), ["Alpha", "Beta"]);
    assert.equal(reads, readsBeforeVoiceChanges, "paused list never reads voice states on ordinary events or sorting");

    await action(render(), "Подключиться к каналу «Beta»").props.onClick();
    assert.deepEqual(voiceCalls, [], "joining still rechecks the live voice state");

    action(render(), "Обновить список каналов").props.onClick();
    restartEffects();
    assert.equal(toggle().props.checked, false);
    assert.deepEqual(channelNames(render()), ["Alpha", "Gamma"]);
    assert.deepEqual(genuineCounts(), ["2", "1"]);
    assert.equal(action(render(), "Исключить из результатов: tracked"), undefined);
    assert.equal(find(render(), node => node.props?.["aria-label"] === "Микрофон отключён участником"), undefined);

    const beforeMove = reads;
    channels.get("Gamma").parent_id = "hidden";
    await accessSubscriptions.emitThenTick();
    toggleExclusionDetails(render, "bomzhikhi-filters", true);
    toggleExclusionDetails(render, "bomzhikhi-category-exclusions", true);
    restartEffects();
    assert.deepEqual(channelNames(render()), ["Alpha"], "a queued move to an excluded category survives opening the filters");
    channels.get("Alpha").userLimit = 4;
    await change(accessSubscriptions, 1);
    assert.equal(text(find(render(), node => hasClass(node, "bomzhikhi-channel-occupancy"))), "2/4");
    assert.equal(reads, beforeMove, "moving rooms or changing capacity does not reread a paused roster");

    hidden.add("Gamma");
    channels.delete("Alpha");
    const readsBeforeAccessChanges = reads;
    await change(accessSubscriptions, 1);
    assert.deepEqual(channelNames(render()), []);
    assert.equal(reads, readsBeforeAccessChanges, "dropping inaccessible cards does not refresh the roster");

    occupants.Beta = ["one"];
    await change(voiceSubscriptions, 0);
    assert.deepEqual(channelNames(render()), []);
    toggle().props.onChange({target: {checked: true}});
    restartEffects();
    assert.deepEqual(channelNames(render()), ["Beta"]);
    assert.equal(toggle().props.checked, true);
});

test("the list refresh preference is global and separate from plugin updates", () => {
    const {exports: Plugin} = vm.runInNewContext(
        fs.readFileSync(filename, "utf8") + "\nmodule", {module: {}}, {filename}
    );
    const saved = new Map([["automaticUpdates", true]]);
    let props;
    const api = {
        Data: {load: key => saved.get(key), save: (key, value) => saved.set(key, value)},
        React: {createElement: (_, props) => props}
    };
    const makePlugin = guildId => Object.assign(new Plugin(), {api, guildId, preferences: {},
        panelMount: {render(next) { props = next; }}, Panel() {}});
    makePlugin("first").renderPanel();
    assert.equal(props.autoRefreshChannels, true);
    props.onAutoRefreshChannels(false);
    assert.equal(saved.get("autoRefreshChannels"), false);
    assert.equal(saved.get("automaticUpdates"), true);
    makePlugin("second").renderPanel();
    assert.equal(props.autoRefreshChannels, false);
    assert.equal(props.channelRefreshSeconds, 0);
    props.onChannelRefreshSeconds(12);
    props.onChannelRefreshSeconds(-1);
    props.onChannelRefreshSeconds(4.5);
    makePlugin("third").renderPanel();
    assert.equal(props.channelRefreshSeconds, 12);
});

test("an ordinary list subscription does not dispatch already-current state on mount or a filter change", t => {
    let reads = 0;
    const stores = {
        UserStore: {getCurrentUser: () => ({id: "self"})},
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildRoleStore: {getSortedRoles: () => []},
        GuildChannelStore: {getChannels: () => { reads++; return {VOCAL: []}; }}
    };
    for (const initial of ["channels", "tracked"]) {
        reads = 0;
        const preferences = {cameraOnly: true, favoriteRoleIds: [], excluded: {}, excludedCategories: {}};
        const handlers = {activeView: initial, autoRefreshChannels: false,
            onStreamOnly: value => { preferences.streamOnly = value; }};
        const h = mountPanel(stores, preferences, null, handlers);
        let cleanup = [];
        t.after(() => cleanup.forEach(stop => stop?.()));
        function commit(view) {
            handlers.activeView = view;
            cleanup.forEach(stop => stop?.());
            const tree = h.render();
            cleanup = h.runEffects();
            return tree;
        }
        commit(initial);
        assert.equal(reads, initial === "tracked" ? 0 : 1);
        if (initial === "tracked") commit("channels");
        assert.equal(reads, 1);
        commit("tracked");
        const tree = commit("channels");
        assert.equal(reads, 1, "a paused round trip retains the already-open ordinary result");
        const streams = find(tree, node => node.type === "label" && text(node) === "Стримы");
        find(streams, node => node.type === "input").props.onChange({target: {checked: true}});
        commit("channels");
        assert.equal(reads, 2, "changing a visible filter must read the new result");
        assert.equal(h.unchangedDispatches(), 0, "passive setup must not enqueue a redundant render");
    }
});

test("timed channel refresh coalesces events, keeps access live and cancels scheduled reads", async t => {
    const channel = {id: "voice", name: "Voice", guild_id: "guild", type: 2};
    const voice = changeSource();
    const access = changeSource();
    let occupants = ["one"];
    let allowed = true;
    let reads = 0;
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        SelectedChannelStore: {getVoiceChannelId: () => null},
        GuildRoleStore: {getSortedRoles: () => roles},
        GuildChannelStore: {getChannels: () => ({VOCAL: [{channel}]})},
        ChannelStore: {getChannel: () => channel},
        PermissionStore: {...access.store(), can: () => allowed},
        UserStore: {getCurrentUser: () => ({id: "self"}), getUser: id => ({username: id})},
        GuildMemberStore: {getMember: () => ({roles: ["1005"]})},
        VoiceStateStore: {...voice.store(), getVoiceStatesForChannel: () => {
            reads++;
            return occupants.map(userId => ({userId}));
        }}
    };
    const preferences = {roleId: "1005", channelSort: "roleCount", favoriteRoleIds: [], excluded: {}, excludedCategories: {}};
    const handlers = {
        channelRefreshSeconds: 5,
        onChannelRefreshSeconds: seconds => { handlers.channelRefreshSeconds = seconds; },
        onAutoRefreshChannels: enabled => { handlers.autoRefreshChannels = enabled; },
        onViewChange: view => { handlers.activeView = view; }
    };
    const {render, runEffects, flushFrames, advanceTime, timerCount} = mountPanel(stores, preferences, null, handlers);
    let cleanup = [];
    t.after(() => cleanup.forEach(callback => callback?.()));
    const restart = () => {
        cleanup.forEach(callback => callback?.());
        render();
        cleanup = runEffects();
        flushFrames();
    };
    const emit = async (listeners = voice) => {
        await listeners.emitThenTick();
    };
    const counts = () => findAll(render(), node => node.props?.["data-kind"] === "role").map(text);
    const toggle = enabled => find(render(), node => hasClass(node, "bomzhikhi-list-auto-refresh"))
        .children[0].props.onChange({target: {checked: enabled}});
    const pick = value => find(render(), node => node.props?.["aria-label"] === "Интервал автообновления списка")
        .props.onChange({target: {value}});
    const input = () => find(render(), node => node.props?.["aria-label"] === "Интервал в секундах");
    restart();
    const initialReads = reads;
    advanceTime(20000);
    assert.equal(flushFrames(), 0);
    assert.equal(reads, initialReads);
    occupants = ["one", "two"];
    await emit();
    const acceptModeChange = handlers.onAutoRefreshChannels;
    handlers.onAutoRefreshChannels = () => false; // target refused to persist the pause
    toggle(false);
    handlers.onAutoRefreshChannels = acceptModeChange;
    advanceTime(5000);
    assert.equal(flushFrames(), 1, "a failed pause must not consume the pending roster update");
    assert.deepEqual(counts(), ["2"]);
    assert.equal(flushFrames(), 0);
    await emit();
    advanceTime(3000);
    occupants.push("three");
    await emit();
    assert.equal(timerCount(), 1);
    toggleExclusionDetails(render, "bomzhikhi-filters", true);
    toggleExclusionDetails(render, "bomzhikhi-category-exclusions", true);
    restart();
    advanceTime(1999);
    assert.equal(flushFrames(), 0);
    assert.deepEqual(counts(), ["2"]);
    advanceTime(1);
    assert.equal(flushFrames(), 1);
    assert.deepEqual(counts(), ["3"]);
    assert.equal(reads, initialReads + 2);

    occupants.pop();
    await emit();
    action(render(), "Обновить список каналов").props.onClick();
    restart();
    assert.equal(timerCount(), 0);
    assert.deepEqual(counts(), ["2"]);
    assert.equal(handlers.channelRefreshSeconds, 5);

    allowed = false;
    await emit(access);
    flushFrames();
    assert.deepEqual(channelNames(render()), []);
    const readsAfterManual = reads;
    assert.equal(readsAfterManual, initialReads + 3);
    toggle(false);
    restart();
    assert.equal(timerCount(), 0);
    allowed = true;
    occupants = ["one"];
    await emit();
    advanceTime(20000);
    assert.equal(timerCount(), 0);
    assert.equal(reads, readsAfterManual);
    toggle(true);
    restart();
    assert.deepEqual(counts(), ["1"]);

    pick("custom");
    input().props.onBlur({target: {value: "0"}});
    assert.equal(handlers.channelRefreshSeconds, 5);
    pick("custom");
    input().props.onBlur({target: {value: "12"}});
    restart();
    assert.equal(handlers.channelRefreshSeconds, 12);
    occupants.push("two");
    await emit();
    assert.equal(timerCount(), 1);
    handlers.activeView = "tracked";
    restart();
    assert.equal(timerCount(), 0);
    const readsBeforeTracking = reads;
    occupants.push("three");
    await emit();
    advanceTime(24000);
    assert.equal(flushFrames(), 0);
    assert.equal(reads, readsBeforeTracking);
    handlers.activeView = "channels";
    restart();
    assert.deepEqual(counts(), ["1"]);
    assert.equal(timerCount(), 1);
    advanceTime(12000);
    assert.equal(flushFrames(), 1);
    assert.deepEqual(counts(), ["3"]);
    const changeInterval = value => {
        pick(value);
        cleanup.forEach(callback => callback?.());
        render();
        cleanup = runEffects(); // do not consume the first frame of the new effect
    };
    const beforeChange = reads;
    occupants.push("four");
    await emit();
    assert.equal(timerCount(), 1);
    changeInterval("0");
    assert.equal(timerCount(), 0);
    assert.equal(reads, beforeChange);
    assert.equal(flushFrames(), 1, "Сразу must deliver a timed update even without another event");
    assert.deepEqual(counts(), ["4"]);
    assert.equal(reads, beforeChange + 1);
    assert.equal(flushFrames(), 0);

    // Opposite race: leave immediate mode after a store notification, before its frame.
    occupants.push("five");
    await emit();
    changeInterval("5");
    assert.equal(flushFrames(), 0, "the old immediate frame was cancelled");
    assert.equal(timerCount(), 1);
    advanceTime(4999);
    assert.equal(flushFrames(), 0);
    advanceTime(1);
    assert.equal(flushFrames(), 1);
    assert.deepEqual(counts(), ["5"]);
    assert.equal(reads, beforeChange + 2);

    changeInterval("0");
    assert.equal(flushFrames(), 0, "a clean transition does not read the list again");
    allowed = false;
    await emit(access);
    toggleExclusionDetails(render, "bomzhikhi-filters", false);
    restart();
    assert.deepEqual(channelNames(render()), [], "replacing a subscription cannot drop pending access changes");
    allowed = true;
    await emit(access);
    flushFrames();
    assert.deepEqual(counts(), ["5"]);
    changeInterval("5");
    allowed = false;
    await emit(access);
    flushFrames();
    assert.deepEqual(channelNames(render()), []);
    changeInterval("0");
    assert.deepEqual(channelNames(render()), [], "switching to immediate cannot restore a hidden row before its frame");
    allowed = true;
    await emit(access);
    flushFrames();
    assert.deepEqual(counts(), ["5"], "restored permission reveals the row even if the roster is unchanged");
    changeInterval("5");
    occupants.pop();
    await emit();
    changeInterval("0");
    await emit(); // a genuine additional change coalesces with the transition frame
    const finalReads = reads;
    cleanup.forEach(callback => callback?.());
    cleanup = [];
    assert.equal(flushFrames(), 0, "unmount cancels even the inherited pending frame");
    advanceTime(10000);
    assert.equal(reads, finalReads);
    assert.equal(timerCount(), 0);
    assert.equal(voice.size, 0);
    assert.equal(access.size, 0);
});

test("browsing another server keeps Discord navigation unchanged and verifies membership and join permissions", async () => {
    const available = {
        guild: {id: "guild", name: "Первый сервер"},
        second: {id: "second", name: "Второй сервер"},
        third: {id: "third", name: "Другой сервер"}
    };
    const channels = {
        firstVoice: {id: "firstVoice", name: "First voice", type: 2, guild_id: "guild"},
        secondVoice: {id: "secondVoice", name: "Second voice", type: 2, guild_id: "second"},
        thirdVoice: {id: "thirdVoice", name: "Third voice", type: 2, guild_id: "third"}
    };
    let nativeGuildId = "guild";
    let allowConnect = true;
    const requests = [];
    const nextView = [];
    const membershipListeners = changeSource();
    const nativeListeners = changeSource();
    const stores = {
        SelectedGuildStore: {...nativeListeners.store(), getGuildId: () => nativeGuildId},
        SelectedChannelStore: {getVoiceChannelId: () => "firstVoice"},
        GuildStore: {...membershipListeners.store(), getGuilds: () => available},
        ChannelStore: {getChannel: id => channels[id]},
        GuildChannelStore: {getChannels: id => ({
            VOCAL: Object.values(channels).filter(channel => channel.guild_id === id).map(channel => ({channel}))
        })},
        GuildRoleStore: {getSortedRoles: id => [{id: `role:${id}`, name: `Role of ${id}`}]},
        GuildMemberStore: {getMember: () => ({roles: ["role:second"]})},
        VoiceStateStore: {getVoiceStatesForChannel: () => [{userId: "participant"}]},
        PermissionStore: {can: permission => (permission !== (1n << 20n)) || allowConnect},
        UserStore: {getCurrentUser: () => ({id: "self"})}
    };
    const preferences = {roleId: null, favoriteRoleIds: [], excluded: {}, excludedCategories: {}};
    const handlers = {guildChoices: Object.values(available), onBrowseGuild: id => adapter.browseGuild(id)};
    const {adapter, render} = mountPanel(stores, preferences, {
        handleVoiceConnect: ({channel}) => requests.push(channel.id)
    }, handlers);
    const ids = new Set();
    const chooser = find(render(), node => hasClass(node, "bomzhikhi-guild-button"));
    assert.match(chooser.props["aria-label"], /Первый сервер/);
    chooser.props.onClick();
    const search = find(render(), node => node.props?.["aria-label"] === "Поиск сервера");
    search.props.onChange({target: {value: "второй"}});
    const options = findAll(render(), node => hasClass(node, "bomzhikhi-guild-option"));
    assert.equal(options.length, 1);
    options[0].props.onClick();
    assert.equal(nativeGuildId, "guild");
    assert.equal(adapter.getGuildId(), "second");
    assert.equal(adapter.getRoles("guild").length, 0);
    assert.equal(adapter.getRoles("second")[0].id, "role:second");
    const result = adapter.getChannels("second", "role:second", ids, ids);
    assert.deepEqual(Array.from(result, room => [room.id, room.connected]), [["secondVoice", false]]);
    assert.equal(adapter.join("second", "firstVoice", "role:second", ids, ids), false);
    allowConnect = false;
    assert.equal(adapter.join("second", "secondVoice", "role:second", ids, ids), false);
    allowConnect = true;
    assert.equal(adapter.join("second", "secondVoice", "role:second", ids, ids), true);
    assert.deepEqual(requests, ["secondVoice"]);

    const unsubscribe = adapter.subscribeGuild(() => nextView.push(adapter.getGuildId()));
    nativeGuildId = "third";
    await nativeListeners.emitThenTick();
    assert.equal(adapter.getGuildId(), "second");
    const savedMembership = {...available};
    for (const id of Object.keys(available)) delete available[id];
    assert.equal(adapter.getGuildId(), null);
    Object.assign(available, savedMembership);
    assert.equal(adapter.getGuildId(), "second", "temporary empty membership preserves the manual selection");
    delete available.second;
    await membershipListeners.emitThenTick();
    assert.deepEqual(nextView, ["second", "third"]);
    assert.equal(adapter.join("second", "secondVoice", "role:second", ids, ids), false);
    assert.equal(adapter.browseGuild("second"), false);
    nativeGuildId = null;
    adapter.resetBrowsedGuild();
    assert.equal(adapter.getGuildId(), "third", "DMs can retain the last open joined guild");
    unsubscribe();
    assert.equal(nativeListeners.size, 0);
    assert.equal(membershipListeners.size, 0);
});

test("the roster labels each participant's own camera and stream independently of role", t => {
    const {render} = mountVoiceSearch(t, {
        currentOccupants: ["both", "camera-only", "stream-only", "neither"],
        membersWithOtherRole: ["both", "camera-only"],
        cameraUsers: ["both", "camera-only"],
        streamUsers: ["both", "stream-only"]
    });
    openRoster(render, "Zulu");
    const row = find(render(), node => node.props?.["data-channel-id"] === "current");
    const statuses = id => {
        const person = find(row, node => hasClass(node, "bomzhikhi-member") && node.props.key === id);
        const media = find(person, node => hasClass(node, "bomzhikhi-member-media"));
        return findAll(media, node => node.props?.role === "img").map(node => {
            assert.equal(node.props.title, node.props["aria-label"]);
            return node.props["aria-label"];
        });
    };
    assert.deepEqual(statuses("both"), ["Камера включена", "Стримит"]);
    assert.deepEqual(statuses("camera-only"), ["Камера включена"]);
    assert.deepEqual(statuses("stream-only"), ["Стримит"]);
    assert.deepEqual(statuses("neither"), []);
});

test("opening the role picker reveals its selected favorite once and respects subsequent manual scrolling", async t => {
    const favoriteRoles = Array.from({length: 25}, (_, index) => ({id: String(2000 + index), name: `Роль ${index}`}));
    const selected = favoriteRoles.at(-1).id;
    let counts = {};
    const listeners = changeSource();
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildRoleStore: {getSortedRoles: () => [...favoriteRoles, ...roles]},
        GuildRoleMemberCountStore: {
            getRoleMemberCount: () => counts,
            ...listeners.store()
        }
    };
    const preferences = {roleId: selected, favoriteRoleIds: favoriteRoles.map(role => role.id), excluded: {}, excludedCategories: {}};
    const {render, runEffects, flushFrames, runLayoutEffects} = mountPanel(stores, preferences);
    const open = () => find(render(), node => hasClass(node, "bomzhikhi-role-button")).props.onClick();
    open();
    let options;
    let geometryReads = 0;
    const scroll = {
        scrollTop: 0,
        getBoundingClientRect: () => ({top: 0, bottom: 120}),
        querySelector: () => ({
            getBoundingClientRect: () => {
                geometryReads++;
                const index = options.findIndex(node => node.props["aria-pressed"]);
                const top = index * 30 - scroll.scrollTop;
                return {top, bottom: top + 30};
            }
        })
    };
    const layout = () => {
        const panel = render();
        const roleScroll = find(panel, node => hasClass(node, "bomzhikhi-role-scroll"));
        roleScroll.props.ref.current = scroll;
        options = findAll(roleScroll, node => hasClass(node, "bomzhikhi-role-option"));
        runLayoutEffects();
        return roleScroll;
    };
    layout();
    const cleanup = runEffects();
    t.after(() => cleanup.forEach(callback => callback?.()));
    assert.equal(scroll.scrollTop, 630);
    flushFrames();
    layout();
    assert.equal(geometryReads, 1, "unchanged order does not remeasure the selected role");

    const notify = () => expectChangeFrames(listeners, flushFrames, 1);
    counts = {[selected]: 25};
    await notify();
    const roleScroll = layout();
    assert.equal(scroll.scrollTop, 0, "late count data can move the role into a different part of the list");
    scroll.scrollTop = 80;
    roleScroll.props.onScroll({currentTarget: scroll});
    counts = {};
    await notify();
    layout();
    assert.equal(scroll.scrollTop, 80);
    assert.equal(geometryReads, 2);
});

test("the guild picker follows Discord's sidebar order within favorites and search results", async t => {
    const available = {
        guild: {id: "guild", name: "Alpha"},
        middle: {id: "middle", name: "Zulu"},
        favorite: {id: "favorite", name: "Yankee"},
        last: {id: "last", name: "Beta"},
        offline: {id: "offline", name: "Offline", unavailable: true}
    };
    let flatIds = ["middle", "last", "favorite", "outside", "last", "offline"];
    const folders = [{guildIds: ["favorite", "middle"]}, {guildIds: ["last"]}];
    const listeners = changeSource();
    const preferences = {roleId: null, favoriteRoleIds: [], excluded: {}, excludedCategories: {}};
    const handlers = {
        favoriteGuildIds: ["favorite", "last", "outside"],
        onToggleFavoriteGuild: id => {
            handlers.favoriteGuildIds = handlers.favoriteGuildIds.includes(id)
                ? handlers.favoriteGuildIds.filter(guildId => guildId !== id) : [...handlers.favoriteGuildIds, id];
        },
        onBrowseGuild: () => assert.fail("the favorite action must not select a guild")
    };
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildStore: {getGuilds: () => available},
        SortedGuildStore: {
            getFlattenedGuildIds: () => flatIds,
            getGuildFolders: () => folders,
            ...listeners.store()
        }
    };
    const {adapter, render} = mountPanel(stores, preferences, undefined, handlers);
    handlers.guildChoices = adapter.getGuildChoices();
    let guildUpdates = 0;
    const unsubscribe = adapter.subscribeGuild(() => {
        guildUpdates++;
        handlers.guildChoices = adapter.getGuildChoices();
    });
    t.after(unsubscribe);
    find(render(), node => hasClass(node, "bomzhikhi-guild-button")).props.onClick();
    const ordered = () => findAll(render(), node => hasClass(node, "bomzhikhi-guild-option"))
        .map(node => text(node.children.at(-1)));
    assert.deepEqual(Array.from(handlers.guildChoices, guild => guild.id), ["middle", "last", "favorite", "guild"]);
    assert.deepEqual(ordered(), ["Beta", "Yankee", "Zulu", "Alpha"]);
    const newFavorite = action(render(), "Избранный сервер: Zulu");
    assert.equal(newFavorite.props["aria-pressed"], false);
    newFavorite.props.onClick();
    assert.equal(action(render(), "Избранный сервер: Zulu").props["aria-pressed"], true);
    assert.deepEqual(ordered(), ["Zulu", "Beta", "Yankee", "Alpha"]);
    const search = () => find(render(), node => node.props?.["aria-label"] === "Поиск сервера");
    search().props.onChange({target: {value: "a"}});
    assert.deepEqual(ordered(), ["Beta", "Yankee", "Alpha"]);

    await listeners.emitThenTick();
    assert.equal(guildUpdates, 0);

    flatIds = undefined;
    await listeners.emitThenTick();
    assert.deepEqual(ordered(), ["Yankee", "Beta", "Alpha"]);
    delete available.favorite;
    await listeners.emitThenTick();
    assert.deepEqual(ordered(), ["Beta", "Alpha"]);
});

test("favorite guild settings persist per Discord user and reject stale account or membership", () => {
    const {exports: Plugin} = vm.runInNewContext(
        fs.readFileSync(filename, "utf8") + "\nmodule", {module: {}}, {filename}
    );
    const saved = new Map();
    let props;
    let account = "first-user";
    const choices = [{id: "guild", name: "Guild"}, {id: "next", name: "Next guild"}];
    const api = {
        Data: {load: key => saved.get(key), save: (key, value) => saved.set(key, value)},
        React: {createElement: (_, props) => props}
    };
    const adapter = {getCurrentUserId: () => account, getGuildChoices: () => choices};
    const render = () => {
        Object.assign(new Plugin(), {api, adapter, guildId: "guild", preferences: {},
            panelMount: {render(next) { props = next; }}, Panel() {}}).renderPanel();
    };
    render();
    props.onToggleFavoriteGuild("next");
    assert.deepEqual(Array.from(props.favoriteGuildIds), ["next"]);
    const staleToggle = props.onToggleFavoriteGuild;
    account = "second-user";
    staleToggle("guild");
    render();
    assert.deepEqual(Array.from(props.favoriteGuildIds), []);
    props.onToggleFavoriteGuild("nonmember");
    assert.equal(saved.has("favoriteGuildIds-second-user"), false);
    account = "first-user";
    render();
    assert.deepEqual(Array.from(props.favoriteGuildIds), ["next"]);
});

test("opening a voice room on its server uses native navigation independently of joining", () => {
    const blocked = {id: "blocked", name: "Blocked", type: 2, guild_id: "second"};
    const full = {id: "full", name: "Full", type: 2, guild_id: "second", userLimit: 1};
    const current = {id: "current", name: "Current", type: 2, guild_id: "second"};
    const foreign = {id: "foreign", name: "Foreign", type: 2, guild_id: "guild"};
    const channels = {blocked, full, current, foreign};
    const hidden = new Set();
    const routes = [];
    const joins = [];
    const reveals = [];
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        SelectedChannelStore: {getVoiceChannelId: () => "current"},
        GuildStore: {getGuilds: () => ({guild: {id: "guild", name: "Discord"}, second: {id: "second", name: "Second"}})},
        ChannelStore: {getChannel: id => channels[id]},
        GuildChannelStore: {getChannels: () => ({VOCAL: [blocked, full, current, foreign].map(channel => ({channel}))})},
        GuildRoleStore: {getSortedRoles: id => [{id, name: "@everyone"}]},
        VoiceStateStore: {getVoiceStatesForChannel: id => [{userId: id === "current" ? "self" : "member"}]},
        PermissionStore: {can: (permission, channel) => {
            if (permission === (1n << 10n)) return !hidden.has(channel.id);
            if (permission === (1n << 20n)) return channel.id !== "blocked";
            return false;
        }},
        UserStore: {getCurrentUser: () => ({id: "self"})}
    };
    const preferences = {roleId: "second", favoriteRoleIds: [], excluded: {}, excludedCategories: {}};
    const handlers = {
        onRevealSidebar: id => reveals.push(id),
        onClose: () => assert.fail("navigating must leave the panel open")
    };
    const {adapter, render} = mountPanel(stores, preferences, {
        handleVoiceConnect: (...args) => joins.push(args)
    }, handlers, token => {
        assert.equal(token, "transitionTo -");
        return path => routes.push(path);
    });
    assert.equal(adapter.browseGuild("second"), true);
    handlers.guildId = "second";
    assert.deepEqual(channelNames(render()), ["Current", "Blocked", "Full"]);
    let stopped = 0;
    const click = {stopPropagation: () => { stopped++; }};
    for (const name of ["Blocked", "Full", "Current"]) {
        const panel = render();
        assert.equal(action(panel, `Подключиться к каналу «${name}»`), undefined);
        const open = action(panel, `Открыть на сервере: «${name}»`);
        assert.equal(open.props.title, open.props["aria-label"]);
        open.props.onClick(click);
        assert.equal(action(render(), `Состав канала «${name}»`).props["aria-expanded"], false);
    }
    hidden.add("blocked");
    action(render(), "Открыть на сервере: «Blocked»").props.onClick(click);
    assert.match(text(render()), /Не удалось открыть канал на сервере/);
    assert.equal(adapter.openChannelOnServer("second", "foreign"), false);
    assert.equal(stopped, 4);
    assert.deepEqual(routes, ["/channels/second/blocked", "/channels/second/full", "/channels/second/current"]);
    assert.deepEqual(joins, []);
    assert.deepEqual(reveals, ["blocked", "full", "current"]);
});

test("sidebar reveal waits for the target route and centers only the voice heading in its scrollable navigation", () => {
    const frames = new Map();
    const timers = new Map();
    let nextId = 0;
    let unsubscribeCount = 0;
    let expandCalls = 0;
    let currentGuild = "old";
    let nowChanged;
    let centered = 0;
    const navigation = {
        clientHeight: 300, scrollHeight: 2200, clientTop: 0, overflowY: "auto",
        get scrollTop() { return centered; }, set scrollTop(top) { centered = top; },
        getBoundingClientRect: () => ({top: 40}),
        contains: element => element === navigation || element === sidebar
    };
    const heading = {
        getClientRects: () => [1],
        getBoundingClientRect: () => ({top: 40 + 1200 - centered, height: 28})
    };
    const sidebar = {
        parentElement: navigation, clientHeight: 1000, overflowY: "visible",
        closest: () => navigation, getClientRects: () => [1],
        querySelector(selector) {
            if (selector === 'a[href="/channels/new/voice"]' && centered >= 1050) return heading;
            return null;
        },
        querySelectorAll: selector => selector.includes("channels___") ? [sample] : []
    };
    const sample = {parentElement: sidebar, getAttribute: () => "channels___another"};
    heading.parentElement = sidebar;
    const document = {body: {}, getElementById: id => id === "channels" ? sidebar : null, addEventListener() {}};
    const window = {
        location: {pathname: "/channels/old/previous"},
        requestAnimationFrame: callback => { frames.set(++nextId, callback); return nextId; },
        cancelAnimationFrame: id => frames.delete(id),
        setTimeout: callback => { timers.set(++nextId, callback); return nextId; },
        clearTimeout: id => timers.delete(id),
        getComputedStyle: element => ({overflowY: element.overflowY}),
        addEventListener() {}
    };
    const reveal = vm.runInNewContext(fs.readFileSync(filename, "utf8") + "\nrevealChannelInSidebar", {
        module: {}, document, window, AbortController,
        MutationObserver: class { observe() {} disconnect() {} }
    });
    const adapter = {
        getNativeGuildId: () => currentGuild,
        isVisibleSidebarChannel: () => true,
        isSidebarItemInGuild: (guild, id) => guild === "new" && id === "another",
        revealSidebarCategory: () => { expandCalls++; return true; },
        getSidebarChannelPosition: () => ({section: 2, row: 4}),
        subscribeSidebarChanges: callback => {
            nowChanged = callback;
            return () => { unsubscribeCount++; };
        }
    };
    const tick = () => {
        const queued = [...frames.values()];
        frames.clear();
        queued.forEach(callback => callback());
    };
    const cancel = reveal({ReactUtils: {getInternalInstance: () => ({ref: {current: {
        getScrollerNode: () => navigation,
        getScrollPosition(section, row) {
            assert.deepEqual([section, row], [2, 4]);
            return [1200, 260];
        }
    }}})}}, adapter, "new", "voice", window.location.pathname);
    tick();
    assert.equal(centered, 0);
    currentGuild = "new";
    window.location.pathname = "/channels/new/voice";
    nowChanged();
    tick();
    assert.equal(expandCalls, 1);
    tick();
    assert.equal(centered, 1200, "the native row offset realizes the virtual channel");
    tick();
    assert.equal(centered, 1064, "the clickable heading, not its 260px roster, is centered");
    tick();
    assert.equal(timers.size, 0);
    assert.equal(unsubscribeCount, 1);
    cancel();
    assert.equal(unsubscribeCount, 1);
});

test("sidebar input setup failure rolls back all earlier resources and disarms late notifications", () => {
    const failure = Error("input attachment refused"), signals = [], timers = new Set();
    let observer = 0, subscribers = 0, frames = 0, routeReads = 0, cancelled = 0, notify, queued;
    const document = {body:{}, addEventListener(type, fn, {signal}) {
        signals.push(signal);
        if (type === "touchstart") throw failure;
    }};
    const window = {
        get location() { routeReads++; return {pathname:"/old"}; },
        requestAnimationFrame: fn => { queued = fn; return ++frames; }, cancelAnimationFrame() { cancelled++; },
        setTimeout: fn => { timers.add(fn); return fn; }, clearTimeout: fn => timers.delete(fn)
    };
    const adapter = {subscribeSidebarChanges(listener) { notify = listener; subscribers++; listener(); return () => subscribers--; }};
    const reveal = vm.runInNewContext(fs.readFileSync(filename, "utf8") + "\nrevealChannelInSidebar",
        {module:{}, document, window, AbortController, MutationObserver:class {
            observe(){ observer++; } disconnect(){ observer--; }
        }});
    assert.throws(() => reveal({}, adapter, "synthetic", "row", "/old"), err => err === failure);
    notify(); // Even a source retaining its listener must not schedule more work.
    queued(); // Deliver the already captured callback despite cancellation in this synthetic host.
    assert.deepEqual([observer, subscribers, timers.size, frames, cancelled, routeReads], [0,0,0,1,1,0]);
    assert.ok(signals.every(signal => signal.aborted));
});

test("the launcher floats when a banner covers it and stays in the sidebar behind a dialog", () => {
    const banner = {};
    const panelContent = {};
    let hit = banner;
    let modalOpen = false;
    let sidebarMeasurements = 0;
    const app = {
        append(element) {
            element.parentNode = this;
            element.nextElementSibling = null;
        },
        contains: element => element === channels,
        querySelector: selector => selector === "#channels" ? channels : null
    };
    const sidebar = {parentElement: app};
    const channels = {
        parentElement: sidebar,
        getClientRects() { sidebarMeasurements++; return [{}]; },
        closest: () => null,
        before(element) {
            element.parentNode = sidebar;
            element.nextElementSibling = this;
        }
    };
    const classes = new Set();
    const launcher = {
        get isConnected() { return Boolean(this.parentNode); },
        classList: {
            contains: name => classes.has(name),
            toggle: (name, add) => add ? classes.add(name) : classes.delete(name)
        },
        contains: element => launcher === element,
        getBoundingClientRect: () => ({left: 10, top: 20, width: 80, height: 40})
    };
    const document = {
        getElementById: () => app,
        querySelector: () => modalOpen ? {} : null,
        elementFromPoint(x, y) {
            assert.deepEqual([x, y], [50, 40]);
            return hit;
        }
    };
    const Plugin = vm.runInNewContext(fs.readFileSync(filename, "utf8") + "\nmodule.exports", {module: {}, document});
    const plugin = Object.assign(new Plugin(), {
        guildId: "guild", launcher, panelHost: {contains: element => element === panelContent}
    });

    plugin.placeElements();
    assert.ok(classes.has("bomzhikhi-launcher-floating"));
    assert.equal(launcher.parentNode, app);

    modalOpen = true;
    plugin.placeElements();
    assert.ok(classes.has("bomzhikhi-launcher-floating"));

    modalOpen = false;
    hit = launcher;
    plugin.placeElements();
    assert.equal(launcher.nextElementSibling, channels);
    assert.equal(classes.size, 0);

    hit = panelContent;
    plugin.placeElements();
    assert.equal(classes.size, 0);

    modalOpen = true;
    const sidebarMeasurementsBeforeModal = sidebarMeasurements;
    hit = banner;
    plugin.placeElements();
    assert.equal(classes.size, 0);
    assert.equal(sidebarMeasurements, sidebarMeasurementsBeforeModal);
});

test("an open panel keeps its host through empty guild state and app mount replacement", () => {
    let guild = "old";
    let renders = 0;
    let unmounts = 0;
    let resets = 0;
    const makeApp = () => ({append(element) { element.parentNode = this; }, querySelector: () => null});
    let app = makeApp();
    const document = {body: makeApp(), getElementById: id => id === "app-mount" ? app : null};
    const Plugin = vm.runInNewContext(fs.readFileSync(filename, "utf8") + "\nmodule.exports", {module: {}, document});
    const host = {parentNode: app};
    const launcher = {remove() {}, setAttribute() {}, classList: {toggle() {}}};
    const panelMount = {unmount() { unmounts++; }};
    const plugin = Object.assign(new Plugin(), {
        api: {}, guildId: "old", launcher, panelHost: host, panelMount,
        adapter: {getGuildId: () => guild, refresh() {}, resetBrowsedGuild() { resets++; }},
        renderPanel() { renders++; }
    });
    guild = null;
    app = makeApp();
    plugin.updateGuild();
    assert.equal(host.hidden, true);
    assert.equal(host.parentNode, app);
    assert.equal(plugin.panelMount, panelMount);
    assert.equal(unmounts, 0);
    guild = "new";
    plugin.updateGuild();
    assert.equal(host.hidden, false);
    assert.equal(plugin.guildId, "new");
    assert.equal(renders, 1);
    plugin.closePanel(false);
    assert.equal(plugin.panelMount, null);
    assert.equal(unmounts, 1);
    assert.equal(resets, 1);
    guild = "other";
    plugin.updateGuild();
    assert.equal(renders, 1, "a manually closed panel does not reopen");
});

test("roster displays independent mute and deaf states with server overrides per icon", t => {
    const {render} = mountVoiceSearch(t, {
        currentOccupants: ["mixed", "deaf", "mute", "neither", "self"],
        voiceFlags: {
            mixed: {selfMute: true, mute: true, selfDeaf: true},
            deaf: {selfDeaf: true, deaf: true},
            mute: {selfMute: true},
            self: {selfDeaf: true}
        },
        cameraUsers: ["mixed"]
    });
    openRoster(render, "Zulu");
    const panel = render();
    const statuses = id => {
        const row = find(panel, node => hasClass(node, "bomzhikhi-member") && node.props.key === id);
        return findAll(row, node => typeof node.props?.["data-source"] === "string").map(node => {
            assert.equal(node.props.title, node.props["aria-label"]);
            return [node.props["data-kind"], node.props["data-source"], node.props.title];
        });
    };
    assert.deepEqual(statuses("mixed"), [
        ["mute", "server", "Микрофон отключён сервером"], ["deaf", "self", "Наушники отключены участником"]
    ]);
    assert.deepEqual(statuses("deaf"), [["deaf", "server", "Наушники отключены сервером"]]);
    assert.deepEqual(statuses("mute"), [["mute", "self", "Микрофон отключён участником"]]);
    assert.deepEqual(statuses("neither"), []);
    assert.deepEqual(statuses("self"), [["deaf", "self", "Наушники отключены участником"]]);
    assert.ok(find(panel, node => node.props?.["aria-label"] === "Камера включена"));
});

test("Discord profile buttons use participant context and restore focus without toggling the roster", async () => {
    const self = "1152889909363875900";
    const member = "1242889909363875900";
    const tracked = "1352889909363875900";
    const excluded = "1452889909363875900";
    const channels = {
        home: {id: "home", name: "Home", guild_id: "guild", type: 2},
        tracked: {id: "tracked", name: "Away", guild_id: "second", type: 13}
    };
    const guilds = {guild: {id: "guild", name: "Home"}, second: {id: "second", name: "Away"}};
    const calls = [];
    let trackedVisible = true;
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        SelectedChannelStore: {getVoiceChannelId: () => "home"},
        GuildStore: {getGuilds: () => guilds, getGuild: id => guilds[id]},
        GuildChannelStore: {getChannels: () => ({VOCAL: [{channel: channels.home}]})},
        ChannelStore: {getChannel: id => channels[id]},
        GuildRoleStore: {getSortedRoles: () => [{id: "guild", name: "@everyone"}]},
        PermissionStore: {can: (_, channel) => channel.id !== "tracked" || trackedVisible},
        UserStore: {getCurrentUser: () => ({id: self}), getUser: id => ({username: id === member ? "Member" : id})},
        VoiceStateStore: {
            getVoiceStatesForChannel: () => [self, member, excluded].map(userId => ({userId})),
            getDiscoverableVoiceStateForUser: () => ({channelId: "tracked"})
        }
    };
    const preferences = {roleId: "guild", favoriteRoleIds: [], excluded: {[excluded]: "Excluded"}, excludedCategories: {}};
    const handlers = {trackedUsers: {[tracked]: "Tracked"}};
    let hostReply;
    const {api, render, flushFrames} = mountPanel(stores, preferences, undefined, handlers, needle => {
        assert.equal(needle, 'type:"USER_PROFILE_MODAL_OPEN"');
        return options => { calls.push(options); return hostReply; };
    });
    openRoster(render, "Home");
    let stopped = 0;
    let focuses = 0;
    const click = {stopPropagation() { stopped++; }, currentTarget: {isConnected: true, closest() { return this; },
        focus(options) { assert.equal(options.preventScroll, true); focuses++; }}};
    await action(render(), "Открыть профиль Discord: Member").props.onClick(click);
    assert.equal(action(render(), "Состав канала «Home»").props["aria-expanded"], true);
    await action(render(), "Открыть профиль Discord: Вы").props.onClick(click);
    await action(render(), "Открыть профиль Discord: Excluded").props.onClick(click);
    handlers.activeView = "tracked";
    await action(render(), `Открыть профиль Discord: ${tracked}`).props.onClick(click);
    trackedVisible = false;
    await action(render(), `Открыть профиль Discord: ${tracked}`).props.onClick(click);
    assert.equal(stopped, 5);
    assert.deepEqual(calls.map(({userId, guildId, channelId}) => [userId, guildId, channelId]), [
        [member, "guild", "home"], [self, "guild", "home"], [excluded, "guild", undefined],
        [tracked, "second", "tracked"], [tracked, undefined, undefined]
    ]);
    calls[0].onModalClose();
    assert.equal(flushFrames(), 1);
    assert.equal(focuses, 0, "a superseded room profile must not move focus");
    calls[1].onModalClose();
    flushFrames();
    assert.equal(focuses, 0, "a later profile from the exclusions list supersedes room profiles");
    calls[2].onModalClose();
    flushFrames();
    assert.equal(focuses, 0, "a newer profile opened from another view supersedes the ordinary one");
    calls[3].onModalClose();
    flushFrames();
    assert.equal(focuses, 0, "the earlier profile in that view is stale too");
    calls[4].onModalClose();
    flushFrames();
    assert.equal(focuses, 1, "only the last profile can restore focus");
    click.currentTarget.isConnected = false;
    calls[4].onModalClose();
    flushFrames();
    assert.equal(focuses, 1);

    handlers.activeView = "channels";
    const messages = [];
    api.UI = {showToast: message => messages.push(message)};
    for (const panelStillOpen of [false, true]) {
        const owner = {isConnected: true};
        const target = {isConnected: true, closest: () => owner};
        let finish;
        hostReply = new Promise(done => { finish = done; });
        const pending = action(render(), "Открыть профиль Discord: Member").props.onClick({currentTarget: target, stopPropagation() {}});
        target.isConnected = false; // the row may disappear in the same panel, too
        owner.isConnected = panelStillOpen;
        finish(false);
        await pending;
        assert.equal(messages.length, Number(panelStillOpen));
    }
    const unavailable = mountPanel(stores, preferences);
    assert.equal(await unavailable.adapter.openMemberProfile(member), false);
});

test("a deferred native dialog reports a refusal only for the current ordinary action and panel", async () => {
    const room = {id: "v", name: "Room", type: 2, guild_id: "guild"}, id = "1242889909363875900";
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"}, SelectedChannelStore: {getVoiceChannelId: () => null},
        GuildRoleStore: {getSortedRoles: () => [{id: "guild", name: "@everyone"}]},
        GuildChannelStore: {getChannels: () => ({VOCAL: [{channel: room}]})}, ChannelStore: {getChannel: () => room},
        PermissionStore: {can: () => true}, VoiceStateStore: {getVoiceStatesForChannel: () => [{userId: id}]},
        UserStore: {getCurrentUser: () => ({id: "self"}), getUser: () => ({username: "Member"})}
    };
    const calls = [], messages = [];
    const defer = () => new Promise((resolve, reject) => calls.push({resolve, reject}));
    let current = true;
    const {api, render} = mountPanel(stores, {roleId: "guild", excluded: {}, excludedCategories: {}},
        {handleVoiceConnect: defer, openUserProfileModal: defer},
        {expandRoleMembersByDefault: true, isRoomPanelCurrent: () => current});
    api.UI = {showToast: m => messages.push(m)};
    const event = {stopPropagation() {}, currentTarget: {closest: () => ({isConnected: true})}};
    for (const kind of ["Подключиться к каналу", "Открыть профиль Discord:"]) {
        const click = () => find(render(), n => n.type === "button" && n.props?.["aria-label"]?.startsWith(kind)).props.onClick(event);
        const first = click();
        await Promise.resolve(); // The voice prompt may stay pending even after its initiating button is free.
        const second = click();
        assert.equal(calls.length, 2);
        calls[1].resolve(true); await second;
        calls[0].reject(Error("old native reply")); await first; await Promise.resolve();
        assert.deepEqual(messages, []);
        calls.length = 0;
        const third = click(); calls[0].reject(Error("current refusal")); await third; await Promise.resolve();
        assert.equal(messages.length, 1, "a genuine current failure remains visible");
        calls.length = messages.length = 0;
        const fourth = click(); current = false; calls[0].reject(Error("retired panel")); await fourth; await Promise.resolve();
        assert.deepEqual(messages, []);
        current = true; calls.length = 0;
    }
});

test("profile cache updates only refresh tracking when a watched display name changes", async t => {
    const id = "1152889909363875900";
    const userListeners = changeSource();
    let cachedUser = {username: "Участник"};
    let indexReads = 0;
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildStore: {getGuilds: () => ({guild: {id: "guild", name: "Server"}})},
        UserStore: {
            getCurrentUser: () => ({id: "self"}),
            getUser: key => key === id ? cachedUser : null,
            ...userListeners.store()
        },
        VoiceStateStore: {getAllVoiceStates: () => (++indexReads, {})}
    };
    const preferences = {roleId: null, favoriteRoleIds: [], excluded: {}, excludedCategories: {}};
    const emitProfileUpdate = userListeners.emit;
    const {render, runEffects, flushFrames} = mountPanel(
        stores, preferences, {openUserProfileModal: emitProfileUpdate},
        {activeView: "tracked", trackedUsers: {[id]: "Участник"}}
    );
    let cleanups = runEffects();
    t.after(() => cleanups.forEach(cleanup => cleanup?.()));

    flushFrames();
    cleanups.forEach(cleanup => cleanup?.());
    const profile = action(render(), "Открыть профиль Discord: Участник");
    cleanups = runEffects();
    const initialReads = indexReads;
    cachedUser = {...cachedUser, avatar: "new-avatar"};
    await profile.props.onClick({stopPropagation() {}, currentTarget: {isConnected: true, closest() { return this; }}});
    assert.equal(flushFrames(), 0);
    assert.equal(indexReads, initialReads);

    cachedUser = {...cachedUser, globalName: "Новое имя"};
    emitProfileUpdate();
    await Promise.resolve();
    assert.equal(flushFrames(), 1);
    assert.ok(action(render(), "Открыть профиль Discord: Новое имя"));
});

test("cached Join control rechecks the current voice facts before requesting a native join", async () => {
    const cases = [
        ["unchanged", s => {}, true],
        ["guild left", s => { s.member = false; }, false],
        ["view withdrawn", s => { s.view = false; }, false],
        ["connect withdrawn", s => { s.connect = false; }, false],
        ["role removed", s => { s.role = false; }, false],
        ["matching peer left", s => { s.occupants = []; }, false],
        ["matching camera off", s => { s.camera = false; }, false],
        ["already joined", s => { s.current = "room"; }, false],
        ["last slot taken", s => { s.occupants.push("second"); }, false],
        ["account switch on the same server invalidates its old Join control", s => { s.user = "other"; }, false],
        ["session ended before an unfiltered join", s => { s.user = null; }, false, true],
        ["limited room's occupancy source disappeared", (s, stores) => { delete stores.VoiceStateStore.getVoiceStatesForChannel; }, false, true],
        ["full limited room explicitly allows MOVE with CONNECT", s => { s.move = true; s.occupants.push("second"); }, true, true],
        ["missing capacity does not veto a known MOVE with CONNECT", (s, stores) => { s.move = true; delete stores.VoiceStateStore.getVoiceStatesForChannel; }, true, true],
        ["MOVE never replaces VIEW", s => { s.move = true; s.view = false; s.occupants.push("second"); }, false, true],
        ["MOVE never replaces CONNECT", s => { s.move = true; s.connect = false; s.occupants.push("second"); }, false, true],
        ["MOVE cannot establish a required participant match when the source is missing", (s, stores) => { s.move = true; delete stores.VoiceStateStore.getVoiceStatesForChannel; }, false],
        ["limited room returns a valid empty roster", (s, stores) => { stores.VoiceStateStore.getVoiceStatesForChannel = () => ({}); }, true, true],
        ["unlimited room does not require an occupancy source", (s, stores, room) => { room.userLimit = 0; delete stores.VoiceStateStore.getVoiceStatesForChannel; }, true, true],
        ["an occupied room frees a seat before a second click", s => { s.occupants.push("second"); }, true, true]
    ];
    const outcomes = [];
    for (const [label, change, shouldJoin, onlyJoinable] of cases) {
        const s = {member: true, view: true, connect: true, role: true, camera: true, user: "self", current: null, occupants: ["peer"]};
        const room = {id:"room", type:2, guild_id:"guild", name:"Room", userLimit:2};
        const stores = {
            SelectedGuildStore:{getGuildId:()=>"guild"}, SelectedChannelStore:{getVoiceChannelId:()=>s.current},
            GuildStore:{getGuilds:()=>s.member?{guild:{id:"guild",name:"G"}}:{}},
            GuildChannelStore:{getChannels:()=>({VOCAL:[{channel:room}]})},
            ChannelStore:{getChannel:id=>id===room.id?room:undefined},
            GuildRoleStore:{getSortedRoles:()=>[{id:"1005",name:"Member"}]},
            GuildMemberStore:{getMember:()=>({roles:s.role?["1005"]:[]})},
            UserStore:{getCurrentUser:()=>s.user?{id:s.user}:null, getUser:id=>({username:id})},
            VoiceStateStore:{getVoiceStatesForChannel:()=>s.occupants.map(userId=>({userId,selfVideo:s.camera}))},
            PermissionStore:{can:p=>p===(1n<<10n)?s.view:p===(1n<<20n)?s.connect:p===(1n<<24n)&&s.move===true}
        };
        const calls = [];
        const prefs = {roleId:onlyJoinable?null:"1005",joinableOnly:!!onlyJoinable,cameraOnly:!onlyJoinable,
            excluded:{},excludedCategories:{},favoriteRoleIds:[]};
        const {render} = mountPanel(stores, prefs, {handleVoiceConnect:({channel})=>calls.push(channel.id)});
        const button = action(render(), "Подключиться к каналу «Room»");
        assert.ok(button, label + ": fixture must start visibly joinable");
        change(s, stores, room);
        if (label === "an occupied room frees a seat before a second click") {
            await button.props.onClick();
            assert.deepEqual(calls, [], "the cached button must not request a join while full");
            s.occupants.pop();
        }
        await button.props.onClick(); // saved action, no render or effects since the fixture changed
        outcomes.push([label, calls.join(",")]);
    }
    assert.deepEqual(outcomes, cases.map(([label,,shouldJoin])=>[label,shouldJoin?"room":""]));
});

test("role search and duplicate IDs agree across canonically identical Russian spellings", () => {
    const canonical = "Зелёный", decomposed = canonical.normalize("NFD");
    assert.notEqual(canonical, decomposed);
    const list = [{id: "1001", name: canonical}, {id: "1002", name: decomposed}, {id: "1003", name: "Зеленый"}];
    const {render} = mountPanel({
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildRoleStore: {getSortedRoles: () => list}
    }, {roleId: "1001", favoriteRoleIds: [], excluded: {}, excludedCategories: {}});
    find(render(), node => hasClass(node, "bomzhikhi-role-button")).props.onClick();
    const search = query => {
        find(render(), node => node.props?.["aria-label"] === "Поиск по названию, эмодзи или ID роли")
            .props.onChange({target: {value: query}});
        return findAll(render(), node => hasClass(node, "bomzhikhi-role-option"));
    };
    for (const spelling of [canonical.toUpperCase(), decomposed, "з" + "\u200b" + "елёный"]) {
        const rows = search(spelling);
        assert.deepEqual(rows.map(row => row.props.title), ["ID: 1001", "ID: 1002"]);
        assert.deepEqual(rows.map(row => text(find(row, node => hasClass(node, "bomzhikhi-role-id")))), ["1001", "1002"]);
        assert.deepEqual(rows.map(row => text(find(row, node => hasClass(node, "bomzhikhi-role-name")))), [canonical, decomposed]);
    }
    assert.deepEqual(search("Зеленый").map(row => row.props.title), ["ID: 1003"], "е and ё remain distinct");
    assert.deepEqual(search("<@&1002>").map(row => row.props.title), ["ID: 1002"], "exact ID remains exact");
});

test("guild picker finds a canonical equivalent without selecting the different е spelling", () => {
    const canonical = "Берёзовый", original = canonical.normalize("NFD");
    assert.notEqual(canonical, original);
    const guilds = {guild: {id: "guild", name: "Маяк"}, birch: {id: "birch", name: original},
        other: {id: "other", name: "Березовый"}};
    const selected = [];
    const handlers = { onBrowseGuild: id => {selected.push(id); return true;} };
    const {adapter, render} = mountPanel({
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildStore: {getGuilds: () => guilds}
    }, {roleId: null, favoriteRoleIds: [], excluded: {}, excludedCategories: {}}, undefined, handlers);
    handlers.guildChoices = adapter.getGuildChoices();
    find(render(), node => hasClass(node, "bomzhikhi-guild-button")).props.onClick();
    const input = find(render(), node => node.props?.["aria-label"] === "Поиск сервера");
    input.props.onChange({target: {value: canonical.toUpperCase()}});
    const hits = findAll(render(), node => hasClass(node, "bomzhikhi-guild-option"));
    assert.deepEqual(hits.map(node => text(node.children.at(-1))), [original]);
    hits[0].props.onClick();
    assert.deepEqual(selected, ["birch"]);
});

test("excluded profile identities reuse unchanged content without reusing restore actions or guild context", async () => {
    const first = "345678901234567890", second = "345678901234567891";
    const preferences = {roleId: null, favoriteRoleIds: [], excluded: {[first]: "Первый"}, excludedCategories: {}};
    const restored = [], opened = [];
    const handlers = {guildId: "a", onRestore: id => restored.push(["old", id])};
    const open = () => {
        const panel = mountPanel({}, preferences, undefined, handlers);
        panel.adapter.openMemberProfile = async (id, context) => { opened.push([id, context.guildId]); return true; };
        return panel;
    };
    const profile = (tree, name) => action(tree, "Открыть профиль Discord: " + name);
    const clickProfile = (tree, name) => profile(tree, name).props.onClick({currentTarget: {isConnected: true, closest() { return this; }}, stopPropagation() {}});
    let panel = open(), tree = panel.render(), identity = profile(tree, "Первый").props;
    preferences.excluded = {...preferences.excluded};
    handlers.onRestore = id => restored.push(["new", id]);
    tree = panel.render();
    assert.equal(profile(tree, "Первый").props, identity); // the fixture's memo was not evicted
    action(tree, "Вернуть в результаты: Первый").props.onClick();
    assert.deepEqual(restored, [["new", first]]);
    preferences.excluded[first] = "Новое имя";
    tree = panel.render();
    assert.equal(profile(tree, "Первый"), undefined);
    assert.ok(profile(tree, "Новое имя"));
    delete preferences.excluded[first];
    preferences.excluded[second] = "Новое имя"; // same visible label, different person
    tree = panel.render();
    await clickProfile(tree, "Новое имя");
    handlers.guildId = "b";
    tree = panel.render();
    await clickProfile(tree, "Новое имя");
    assert.deepEqual(opened, [[second, "a"], [second, "b"]]);
    identity = profile(tree, "Новое имя").props;
    panel = open(); // fresh mount has no dependency on the old panel's memo
    tree = panel.render();
    assert.notEqual(profile(tree, "Новое имя").props, identity);
    await clickProfile(tree, "Новое имя");
    assert.deepEqual(opened.at(-1), [second, "b"]);
});

test("guild search keeps the current choices and keyboard selection after a same-array rename, reorder or removal", () => {
    const choices = [{id: "a", name: "Сосна"}, {id: "b", name: "Ёлка"}, {id: "c", name: "Ёж"}];
    const selected = [], handlers = {guildChoices: choices, favoriteGuildIds: ["c"],
        onBrowseGuild: id => {selected.push(id); return true;}};
    const {render} = mountPanel({}, {roleId: null, favoriteRoleIds: [], excluded: {}, excludedCategories: {}}, undefined, handlers);
    const button = tree => find(tree, node => hasClass(node, "bomzhikhi-guild-button"));
    const input = tree => find(tree, node => node.props?.["aria-label"] === "Поиск сервера");
    const ids = tree => findAll(tree, node => hasClass(node, "bomzhikhi-guild-row")).map(node => node.props.key);
    const type = value => input(render()).props.onChange({target: {value}});
    let focused = 0;
    button(render()).props.ref.current = {isConnected: true, focus() { focused++; }};
    button(render()).props.onClick();
    type("е\u0308"); // decomposed uppercase/lowercase variations share the existing normalizer
    assert.deepEqual(ids(render()), ["c", "b"]);
    choices[0].name = "Ёжик";
    choices.splice(2, 1);
    choices.reverse();
    let tree = render(); // same query and same Array identity, but the old favorite is gone
    assert.deepEqual(ids(tree), ["b", "a"]);
    const search = input(tree), target = {};
    search.props.ref.current = target;
    find(tree, node => node.props?.id === "bomzhikhi-guild-picker").props.onKeyDown({
        key: "Enter", target, nativeEvent: {}, preventDefault() {}
    });
    assert.deepEqual(selected, ["b"]);
    assert.equal(input(render()), undefined);
    assert.equal(focused, 1);
    handlers.guildChoices = [{id: "new", name: "Ёлка"}];
    button(render()).props.onClick();
    type("ё");
    assert.deepEqual(ids(render()), ["new"]);
    type(" \u200b ");
    assert.deepEqual(ids(render()), ["new"]);
});

test("outer display padding preserves exact role ID and mention lookup ahead of name matches", () => {
    const roles = [
        {id:"1001",name:"Команда"}, {id:"1002",name:"ID 1001"}, {id:"1003",name:"<@&9999>"},
        {id:"1004",name:"<@&1001>"}, {id:"1005",name:"9999"}
    ];
    const {render} = mountPanel({
        SelectedGuildStore:{getGuildId:()=>"guild"}, GuildRoleStore:{getSortedRoles:()=>roles}
    }, {roleId:null,favoriteRoleIds:[],excluded:{},excludedCategories:{}});
    find(render(), node=>hasClass(node,"bomzhikhi-role-button")).props.onClick();
    const ids = value => {
        find(render(),n=>n.props?.["aria-label"]==="Поиск по названию, эмодзи или ID роли").props.onChange({target:{value}});
        return findAll(render(),node=>hasClass(node,"bomzhikhi-role-option")).map(n=>n.props.title);
    };
    for (const pad of ["\u200b","\u2060","\u2800"," \u200b \t"]) {
        assert.deepEqual(ids(pad+"1001"+pad),["ID: 1001"]);
        assert.deepEqual(ids(pad+"<@&1001>"+pad),["ID: 1001"]);
        assert.deepEqual(ids(pad+"<@&9999>"+pad),[]);
        assert.deepEqual(ids(pad+"9999"+pad),["ID: 1003","ID: 1005"]); // absent bare ID still searches names
    }
    assert.deepEqual(ids("<@&10\u200b01>"),["ID: 1004"]); // don't construct exact IDs from fragments
    assert.deepEqual(ids("ID 1001"),["ID: 1002"]);
});

test("Escape from the role picker returns focus to the button which actually opened it", () => {
    const {render} = mountPanel({GuildRoleStore: {getSortedRoles: () => roles}},
        {excluded: {}, excludedCategories: {}, favoriteRoleIds: []});
    const focused = [];
    const header = {isConnected: true, focus: () => focused.push("header")};
    const opener = find(render(), node => hasClass(node, "bomzhikhi-role-button")).props.ref;
    opener.current = {isConnected: true, focus: () => focused.push("selection")};
    find(render(), node => node.props?.id === "bomzhikhi-role-heading").props.onClick({currentTarget: header});
    const panel = render();
    assert.ok(find(panel, node => node.props?.id === "bomzhikhi-role-picker"));
    panel.props.onKeyDown({key: "Escape", nativeEvent: {}, preventDefault() {}, stopPropagation() {}});
    assert.deepEqual(focused, ["header"]);
    assert.equal(find(render(), node => node.props?.id === "bomzhikhi-role-picker"), undefined);
});

test("guild picker recovers a removed option, but respects focus that has already left", async () => {
    const choices = [{id: "guild", name: "A"}, {id: "two", name: "B"}];
    for (const movedAway of [false, "tab", "blur-to-page", "unmount-blur"]) {
        const handlers = {guildChoices: [...choices], favoriteGuildIds: []};
        const {render, runLayoutEffects} = mountPanel({}, {excluded: {}, excludedCategories: {}, favoriteRoleIds: []}, null, handlers);
        find(render(), node => hasClass(node, "bomzhikhi-guild-button")).props.onClick();
        const picker = find(render(), node => hasClass(node, "bomzhikhi-guild-picker"));
        const body = {}, other = {}, doc = {body, hasFocus: () => true};
        const option = {isConnected: true, ownerDocument: doc};
        const search = {focus() { doc.activeElement = this; }};
        find(picker, node => node.type === "input").props.ref.current = search;
        runLayoutEffects(); // commit the opened picker before changing its existing array
        picker.props.onFocus?.({target: option});
        if (movedAway) {
            doc.activeElement = movedAway === "tab" ? other : body;
            picker.props.onBlur?.({target: option, currentTarget: {contains: () => false}, relatedTarget: movedAway === "tab" ? other : null});
            if (movedAway !== "unmount-blur") await Promise.resolve(); // allow an explicit blur before removal
        }
        handlers.guildChoices.pop(); // same object, not a replacement
        doc.activeElement = body; // removed focus, or the element previously reached by Tab subsequently disappeared
        option.isConnected = false;
        render();
        runLayoutEffects();
        await Promise.resolve();
        assert.equal(doc.activeElement, movedAway && movedAway !== "unmount-blur" ? body : search);
    }
});

test("moved room disclosure retains focus only for the same accessible regrouped row", () => {
    for (const scenario of ["moved", "other room", "same group", "removed", "external focus"]) {
        const {render, runLayoutEffects} = mountPanel({UserStore:{getCurrentUser:() => ({id:"owner"})}},
            {excluded:{}, excludedCategories:{}, favoriteRoleIds:[]});
        const body = {}, outside = {}, doc = {body, hasFocus:() => true};
        const old = {dataset:{channelId:"one", state:"ordinary"}};
        const row = {dataset:{channelId:scenario === "other room" ? "two" : "one",
            state:scenario === "same group" ? "ordinary" : "current"}};
        const next = {focus(options) { assert.equal(options.preventScroll, true); doc.activeElement = this; }};
        const target = {ownerDocument:doc, isConnected:true, closest:() => old,
            classList:{contains:name => name === "bomzhikhi-channel-toggle"}, getAttribute:() => "roster-one"};
        doc.getElementById = id => id === "roster-one" && scenario !== "removed" ? {closest:() => row} : null;
        row.querySelector = selector => selector === ".bomzhikhi-channel-toggle" ? next : null;
        const tree = render();
        runLayoutEffects();
        find(tree, n => n.props?.id === "bomzhikhi-channel-view").props.ref.current = {contains:n => n === row};
        find(tree, n => hasClass(n, "bomzhikhi-results")).props.onFocus?.({target});
        doc.activeElement = scenario === "external focus" ? outside : body;
        target.isConnected = false;
        render();
        runLayoutEffects();
        assert.equal(doc.activeElement, scenario === "moved" ? next : scenario === "external focus" ? outside : body, scenario);
    }
});

test("room counters share only decorative glyphs, never their labels or live join actions", async t => {
    const blocked = [];
    const {render, voiceCalls} = mountVoiceSearch(t, {cameraUsers: ["matching"], blockedChannels: blocked});
    const tree = render(), cameras = findAll(tree, node =>
        hasClass(node, "bomzhikhi-channel-counter") && node.props["data-kind"] === "camera");
    assert.equal(cameras.length, 2);
    assert.notEqual(cameras[0].props.title, cameras[1].props.title);
    const icons = cameras.map(counter => counter.children[0]);
    assert.equal(icons[0].type, "svg");
    assert.equal(icons[0].props, icons[1].props);
    assert.equal(icons[0].props["aria-hidden"], true);
    assert.equal(icons[0].props.stroke, "currentColor");
    assert.equal(icons[0].props.onClick, undefined);
    assert.equal(icons[0].props.ref, undefined);
    const old = action(tree, "Подключиться к каналу «Alpha»");
    blocked.push("other");
    await old.props.onClick();
    assert.deepEqual(voiceCalls, []);
    blocked.pop();
    await action(render(), "Подключиться к каналу «Alpha»").props.onClick();
    assert.deepEqual(voiceCalls, ["other"]);
});

function toggleExclusionDetails(render, name, open) {
    const element = {open};
    find(render(), node => hasClass(node, name)).props.onToggle?.({target: element, currentTarget: element});
}

test("category labels follow in-place store edits, checkbox changes and lost access; closed filters never read categories", async () => {
    const records = ["Берёза", "Берёза".normalize("NFD"), "Ель"].map((name,i) =>
        ({id: String(8001+i), type: 4, guild_id: "guild", name}));
    const entries=records.map(channel=>({channel})); const listeners=changeSource(), denied=new Set();
    const prefs={roleId:null,favoriteRoleIds:[],excluded:{},excludedCategories:{}};
    const calls=[], handlers={onSetCategoryExcluded:(category,value)=>calls.push([category.id,category.name,value])};
    const {adapter,render,runEffects,flushFrames}=mountPanel({
        SelectedGuildStore:{getGuildId:()=>"guild"},GuildChannelStore:{getChannels:()=>({4:entries})},
        PermissionStore:{can:(_,channel)=>!denied.has(channel.id), ...listeners.store()}
    },prefs,undefined,handlers);
    let reads=0;const read=adapter.getCategories;adapter.getCategories=id=>{reads++;return read(id);};
    toggleExclusionDetails(render, "bomzhikhi-filters", true);
    const toggle = open => toggleExclusionDetails(render, "bomzhikhi-category-exclusions", open);
    const options=()=>new Map(findAll(render(), n=>hasClass(n,"bomzhikhi-category-option")).map(n=>[n.props.title.slice(4),n]));
    const showsId=node=>Boolean(find(node,n=>hasClass(n,"bomzhikhi-role-id")));
    const checked=node=>find(node,n=>n.type==="input").props.checked;
    assert.equal(options().size,0); render(); assert.equal(reads,0);
    toggle(true);let rows=options();assert.deepEqual([...rows.keys()],["8001","8002","8003"]);
    assert.deepEqual([...rows.values()].map(showsId),[true,true,false]);
    // Old display data is still valid; the host passed a different action owner.
    const previousAction = handlers.onSetCategoryExcluded, latestCalls = [];
    handlers.onSetCategoryExcluded = (category, value) => latestCalls.push([category.id, value]);
    find(options().get("8001"), n => n.type === "input").props.onChange({target: {checked: true}});
    assert.deepEqual(latestCalls, [["8001", true]], "the unchanged label must invoke its current action");
    assert.deepEqual(calls, []);
    handlers.onSetCategoryExcluded = previousAction;
    const cleanup=runEffects();try {
        prefs.excludedCategories["8002"]=records[1].name;
        rows=options();assert.equal(checked(rows.get("8002")),true);
        records[0].name="Осина";denied.add("8002");entries.reverse();
        await listeners.emitThenTick();assert.ok(flushFrames());
        rows=options();assert.deepEqual([...rows.keys()],["8003","8001","8002"]);
        assert.deepEqual([...rows.values()].map(showsId),[false,false,false]);
        const unavailable=rows.get("8002");assert.match(text(unavailable),/Недоступна/);assert.ok(checked(unavailable));
        find(unavailable,n=>n.type==="input").props.onChange({target:{checked:false}});
        assert.deepEqual(calls,[["8002",records[1].name,false]]);
        assert.match(text(rows.get("8001")),/Осина/);
    } finally {cleanup.forEach(cb=>cb?.());}
    toggle(false);const before=reads;assert.equal(options().size,0);render();assert.equal(reads,before);
});

test("role changed between render and subscription is shown without waiting for another edit", async () => {
    let name = "Before";
    const listeners = changeSource();
    const roleStore = {getSortedRoles: () => [{id: "r", name}],
        ...listeners.store()};
    const {render, runEffects, flushFrames} = mountPanel(
        {SelectedGuildStore: {getGuildId: () => "guild"}, GuildRoleStore: roleStore},
        {roleId: "r", favoriteRoleIds: [], excluded: {}, excludedCategories: {}});
    const selectedName = () => text(find(render(), node => node.props?.id === "bomzhikhi-role-selection"));
    assert.equal(selectedName(), "Before");
    name = "After";
    const cleanup = runEffects();
    listeners.emit(); // same new payload, already observed while subscribing
    await Promise.resolve();
    assert.equal(flushFrames(), 1);
    assert.equal(selectedName(), "After");
    await listeners.emitThenTick();
    assert.equal(flushFrames(), 0);
    cleanup.forEach(stop => stop?.());
});

test("custom interval retains failed input until an explicit retry or edit", () => {
    let accept = false;
    const writes = [];
    const handlers = {
        panelScope: {}, channelRefreshSeconds: 5, onChannelRefreshSeconds: value => {
            writes.push(value);
            if (!accept && writes.length === 1) field().props.onBlur({target});
            return accept;
        }
    };
    const {render, runLayoutEffects} = mountPanel({}, {excluded: {}, excludedCategories: {}, favoriteRoleIds: []}, null, handlers);
    const control = label => find(render(), n => n.props?.["aria-label"] === label);
    const field = () => control("Интервал в секундах");
    const open = () => control("Интервал автообновления списка").props.onChange({target: {value: "custom"}});
    const target = {value: "2.5", reportValidity() { return this.value === "12"; }};
    const key = (key, nativeEvent = {}, repeat = false) => field().props.onKeyDown({key, nativeEvent, repeat,
        currentTarget: target, preventDefault() {}, stopPropagation() {}});
    open();
    key("Enter");
    target.value = "12";
    field().props.onChange({target});
    key("Enter", {isComposing: true}); key("Enter", {keyCode: 229}); key("Enter", {}, true);
    assert.deepEqual(writes, []);
    key("Enter");
    assert.deepEqual(writes, [12]); assert.equal(field().props.value, "12");
    runLayoutEffects();
    const suspended = handlers.panelScope.readIntervalDraft();
    assert.equal(suspended.text, "12"); assert.equal(suspended.skipBlur, true);
    const fresh = mountPanel({}, {excluded:{}, excludedCategories:{}, favoriteRoleIds:[]}, null,
        {...handlers, panelScope:{}, intervalDraft:suspended, channelRefreshSeconds:30});
    const recovered = find(fresh.render(), n => n.props?.["aria-label"] === "Интервал в секундах");
    assert.equal(recovered.props.value, "12"); assert.equal(recovered.props.autoFocus, false);
    recovered.props.onBlur({target});
    assert.deepEqual(writes, [12], "mounting the recovered editor or leaving it is not consent to retry");
    field().props.onBlur({target});
    assert.deepEqual(writes, [12], "leaving a failed edit is not a retry");
    // A refused draft belongs to this open panel, even while its channels view is hidden.
    handlers.channelRefreshSeconds = 30;
    handlers.activeView = "tracked";
    render();
    handlers.activeView = "channels";
    assert.equal(field()?.props.value, "12", "returning must not replace the refused draft with the new saved interval");
    assert.deepEqual(writes, [12], "visiting another tab is not consent to retry");
    accept = true;
    key("Enter");
    assert.deepEqual(writes, [12, 12]);
    open(); target.value = "7"; field().props.onChange({target}); key("Escape");
    assert.equal(field(), undefined); assert.deepEqual(writes, [12, 12]);
    open();
    field().props.onBlur({target: {value: "2.0000000000000001"}});
    assert.deepEqual(writes, [12, 12], "a fractional decimal must not be rounded to a different saved interval");
});

test("category changed before the filter subscribed is corrected, but unchanged controls stay still", () => {
    for (const mutate of [false, true]) {
        let name = "Original";
        const {render, runEffects, stateWrites} = mountPanel({
            SelectedGuildStore: {getGuildId: () => "guild"},
            GuildChannelStore: {getChannels: () => ({4: [{channel: {id: "4", type: 4, name, guild_id: "guild"}}]})},
            PermissionStore: {can: () => true}
        }, {favoriteRoleIds: [], excluded: {}, excludedCategories: {}});
        toggleExclusionDetails(render, "bomzhikhi-filters", true);
        toggleExclusionDetails(render, "bomzhikhi-category-exclusions", true);
        const label = () => text(find(render(), n => hasClass(n, "bomzhikhi-category-label")));
        assert.equal(label(), "Original");
        if (mutate) name = "Renamed";
        const writes = stateWrites(), cleanup = runEffects();
        assert.equal(stateWrites() - writes, Number(mutate));
        assert.equal(label(), name);
        cleanup.forEach(cancel => cancel?.());
    }
});

test("collapsing outer exclusions pauses category reads; reopening preserves disclosure and shows current choices", async () => {
    let name = "Original";
    const listeners = changeSource();
    const {adapter, render, runEffects, flushFrames} = mountPanel({
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildChannelStore: {getChannels: () => ({4: [{channel: {id: "4", type: 4, name, guild_id: "guild"}}]})},
        PermissionStore: {can: () => true, ...listeners.store()}
    }, {favoriteRoleIds: [], excluded: {}, excludedCategories: {}});
    let reads = 0;
    const get = adapter.getCategories;
    adapter.getCategories = guild => { reads++; return get(guild); };
    const open = (className, value) => toggleExclusionDetails(render, className, value);
    const label = () => text(find(render(), node => hasClass(node, "bomzhikhi-category-label")));
    open("bomzhikhi-filters", true);
    assert.equal(reads, 0);
    open("bomzhikhi-category-exclusions", true);
    assert.equal(label(), "Original");
    open("bomzhikhi-filters", false); // The nested <details> stays open in the DOM.
    name = "Renamed while closed";
    render();
    const cleanup = runEffects();
    const previous = reads;
    try {
        for (let i = 0; i < 8; i++) {
            await listeners.emitThenTick();
            flushFrames();
        }
        assert.equal(reads, previous, "events while the outer group is collapsed must not scan categories");
    } finally { cleanup.forEach(cancel => cancel?.()); }
    open("bomzhikhi-filters", true);
    assert.equal(label(), name);
    open("bomzhikhi-category-exclusions", false);
    open("bomzhikhi-filters", false);
    open("bomzhikhi-filters", true);
    assert.equal(find(render(), node => hasClass(node, "bomzhikhi-category-label")), undefined);
});

test("filter key snapshots preserve sorted membership, don't reread on rename or reorder, and don't mutate prior guilds", () => {
    const first=Object.create(null); for(const id of ["z","10","__proto__","02","constructor","a"]) first[id]=id;
    Object.defineProperty(first,"nonenumerable",{value:"skip"});first[Symbol("not an ID")]="skip";
    const categories={y:"Утро",x:"Вечер"}, prefs={roleId:null,cameraOnly:true,favoriteRoleIds:[],excluded:first,excludedCategories:categories};
    const handlers={guildId:"old"}, calls=[];
    const {adapter,render,runLayoutEffects}=mountPanel({UserStore:{getCurrentUser:()=>({id:"self"})}},prefs,undefined,handlers);
    adapter.getChannels=(guild,role,people,cats)=>{calls.push({guild,people,cats});return [];};
    handlers.guildId="A";
    const commit=()=>{const tree=render();runLayoutEffects();return tree;};
    commit();const snap=calls.at(-1);assert.equal(snap.guild,"A");
    assert.deepEqual([...snap.people],Object.keys(first).sort());assert.deepEqual([...snap.cats],["x","y"]);
    const count=calls.length;first.z="Переименован";delete first.a;first.a="Другой";prefs.excludedCategories={x:"Утро",y:"Вечер"};
    assert.match(text(commit()),/Переименован/);assert.equal(calls.length,count,"cosmetic edits must not force the channel reader");
    delete first.z;first.r="Добавлен";commit();assert.equal(calls.length,count+1);
    assert.equal(snap.people.has("r"),false);assert.equal(snap.people.has("z"),true);
    assert.deepEqual([...calls.at(-1).people],Object.keys(first).sort());assert.equal(calls.at(-1).cats,snap.cats);
    // Equal-size edits in another guild, on the same native object, cannot leave old IDs behind.
    handlers.guildId="B";delete first.r;first.b="Б";delete prefs.excludedCategories.x;prefs.excludedCategories.w="Новое";
    commit();const last=calls.at(-1);assert.equal(last.guild,"B");
    assert.deepEqual([...last.people],Object.keys(first).sort());assert.deepEqual([...last.cats],["w","y"]);
    assert.deepEqual([...snap.cats],["x","y"]);assert.equal(last.people.has("r"),false);
    const after=calls.length;commit();assert.equal(calls.length,after);
});

test("exclusions restore focus only when their focused row really disappears in an open section", () => {
    for (const kind of ["category", "participant"]) for (const path of ["retry", "external", "closed", "tabbed", "inactive"]) {
        const isCategory = kind === "category";
        const key = isCategory ? "excludedCategories" : "excluded";
        const prefs = {excluded: {}, excludedCategories: {}, favoriteRoleIds: []};
        prefs[key] = {"17": "Original"};
        let accepted = false;
        const save = () => {
            if (!accepted) return false;
            prefs[key] = {};
            return true;
        };
        const {render, runLayoutEffects} = mountPanel({}, prefs, null, {onRestore: save, onSetCategoryExcluded: save});
        toggleExclusionDetails(render, "bomzhikhi-filters", true);
        if (isCategory) toggleExclusionDetails(render, "bomzhikhi-category-exclusions", true);
        const scope = () => find(render(), node => hasClass(node, "bomzhikhi-" + kind + "-exclusions"));
        const row = () => isCategory ? find(scope(), node => node.type === "input") :
            find(scope(), node => node.props?.["aria-label"]?.startsWith("Вернуть в результаты:"));
        const section = find(render(), node => hasClass(node, isCategory ? "bomzhikhi-category-exclusions" : "bomzhikhi-filters"));
        const doc = {body: {}, hasFocus: () => path !== "inactive"};
        const control = {isConnected: true, ownerDocument: doc};
        const summary = {focus() { doc.activeElement = this; }};
        find(section, node => node.type === "summary").props.ref.current = summary;
        doc.activeElement = control;
        runLayoutEffects();
        scope().props.onFocus?.({target: control});
        const activate = () => isCategory ? row().props.onChange({target: {checked: false}}) : row().props.onClick();
        if (path === "retry") {
            activate(); render(); runLayoutEffects();
            assert.ok(row(), "rejected removal kept the same row");
            assert.equal(doc.activeElement, control, kind + ": rejected removal must not move focus");
            accepted = true;
            activate();
        } else {
            prefs[key] = {"17": "Renamed"};
            render(); runLayoutEffects();
            assert.ok(row());
            assert.equal(doc.activeElement, control, "rename with the same row key doesn't move focus");
            if (path === "tabbed") scope().props.onBlur?.({relatedTarget: {}, currentTarget: {contains: () => false}});
            if (path === "closed") toggleExclusionDetails(render, "bomzhikhi-filters", false);
            prefs[key] = {}; // ordinary external edit/other action, not a click in this section
        }
        assert.equal(row(), undefined);
        control.isConnected = false; doc.activeElement = doc.body;
        render(); runLayoutEffects();
        assert.equal(doc.activeElement, ["retry", "external"].includes(path) ? summary : doc.body, kind + ": " + path);
    }
});

test("open role picker keeps exact group order and scroll ownership through in-place favorite changes and text input", () => {
    const items=[{id:"2001",name:"Сосна"},{id:"2002",name:"Берёза"},{id:"2003",name:"Берёза".normalize("NFD")}];
    const favorites=["2003","2002"], selected=[];
    const prefs={roleId:"2001",favoriteRoleIds:favorites,excluded:{},excludedCategories:{}};
    const {render,runLayoutEffects}=mountPanel({SelectedGuildStore:{getGuildId:()=>"guild"},
        GuildRoleStore:{getSortedRoles:()=>items}},prefs,undefined,{onRole:id=>selected.push(id)});
    const cls=(tree,k)=>find(tree,n=>hasClass(n,"bomzhikhi-"+k)), tree=()=>render();
    const type=q=>find(tree(),n=>n.props?.["aria-label"]==="Поиск по названию, эмодзи или ID роли")
        .props.onChange({target:{value:q}});
    const ids=()=>findAll(tree(),n=>hasClass(n,"bomzhikhi-role-option")).map(n=>n.props.title.slice(4));
    cls(tree(),"role-button").props.onClick();
    let measures=0;
    const scroll={scrollTop:0,getBoundingClientRect:()=>({top:0,bottom:200}),querySelector:()=>({
        getBoundingClientRect:()=>{measures++;return {top:40,bottom:60};}})};
    function layout(){const pane=cls(tree(),"role-scroll");pane.props.ref.current=scroll;runLayoutEffects();return pane;}
    layout();assert.deepEqual(ids(),["2002","2003","2001"]);assert.equal(measures,1);
    favorites.reverse();layout();assert.equal(measures,1,"reordering saved IDs alone cannot move a displayed row");
    favorites.splice(0,2,"2003");layout();assert.deepEqual(ids(),["2003","2001","2002"]);assert.equal(measures,2);
    scroll.scrollTop=25;layout().props.onScroll({currentTarget:scroll});favorites.splice(0,1,"2002");
    layout();assert.deepEqual(ids(),["2002","2001","2003"]);assert.equal(measures,2,"manual scrolling wins");
    type(" ");assert.deepEqual(ids(),["2002","2001","2003"]);
    for (const invisible of [" \u200b ", "\u2060", "\u115f", "\u200d"]) {
        type(invisible);assert.deepEqual(ids(),["2002","2001","2003"], "a visually empty search must not move the favorite below another role");
    }
    type("Берёза".normalize("NFD"));assert.deepEqual(ids(),["2002","2003"]);type("");
    favorites.splice(0,1,"2003");type("\u200b");const t=tree(), input=find(t,n=>n.props?.type==="search"), target={};
    input.props.ref.current=target;cls(t,"role-picker").props.onKeyDown({key:"Enter",target,nativeEvent:{},preventDefault(){}});
    assert.deepEqual(selected,["2003"]);assert.equal(cls(tree(),"role-picker"),undefined);
});

test("a refreshed channel list anchors to the earliest surviving visible room, even if remounted", async t => {
    const ui = mountVoiceSearch(t);
    const row = (id, top) => ({dataset: {channelId: id}, top,
        getBoundingClientRect() { return {top: this.top, bottom: this.top + 20}; }});
    let rows;
    const content = {scrollTop: 100, querySelectorAll: () => rows, contains: node => rows.includes(node),
        getBoundingClientRect: () => ({top: 0, bottom: 80})};
    find(ui.render(), node => node.props?.id === "bomzhikhi-channel-view").props.ref.current = content;
    ui.runLayoutEffects();
    for (const [edit, expected] of [
        [((a, b) => {a.top += 11; return [a, b];}), 111],
        [((a, b) => [row(a.dataset.channelId, 29), b]), 126],
        [((a, b) => {b.top += 13; return [b];}), 113],
        [((a, b) => {a.dataset.channelId = "other"; return [row("current", 47), a];}), 144],
        [(() => []), 100]
    ]) {
        content.scrollTop = 100;
        const a = row("current", 3), b = row("other", 31);
        rows = [row("offscreen", -20), a, b, row("boundary", 80)];
        ui.connection.id = ui.connection.id === "current" ? "other" : "current";
        await ui.refresh();
        rows = edit(a, b);
        ui.render(); ui.runLayoutEffects();
        assert.equal(content.scrollTop, expected);
    }
});

test("excluded names keep Russian lexical order and stable equivalent labels after an in-place rename", () => {
    const first = 345678901234560000n, names = ["Я2", "Я12", "Ё", "Ё", "Е", "и", "Й", "й", "ё", "É", "é"];
    const entries = Array.from({length: 130}, (_,i) => [String(first+BigInt(i)), names[i % names.length]]);
    const prefs = {favoriteRoleIds: [], excluded: Object.fromEntries(entries), excludedCategories: {}};
    const restored = [];
    const {render} = mountPanel({}, prefs, null, {onRestore: id => restored.push(id)});
    const check = () => {
        const expected = Object.entries(prefs.excluded).sort((a,b) => a[1].localeCompare(b[1], "ru"));
        const buttons = findAll(render(), n => n.props?.["aria-label"]?.startsWith("Вернуть в результаты:"));
        assert.deepEqual(buttons.map(b => b.props["aria-label"]), expected.map(([,v]) => "Вернуть в результаты: " + v));
        for (const button of buttons) button.props.onClick();
        assert.deepEqual(restored.splice(0), expected.map(([id]) => id));
    };
    check();
    prefs.excluded[String(first)] = "Аист";
    check();
    prefs.excluded = Object.fromEntries(Object.entries(prefs.excluded).slice(0, 7));
    check();
});

test("a server star follows a successful reorder without reclaiming focus from another window or dialog", () => {
    for (const saved of [false, true]) for (const destination of ["dialog", "window", "reordered"]) {
        const handlers = {guildChoices: [{id: "guild", name: "Example"}], favoriteGuildIds: [],
            onToggleFavoriteGuild: () => saved};
        const {render, runLayoutEffects} = mountPanel({}, {favoriteRoleIds: [], excluded: {}, excludedCategories: {}}, null, handlers);
        find(render(), n => hasClass(n, "bomzhikhi-guild-button")).props.onClick();
        let picker;
        const draw = () => { picker = find(render(), n => hasClass(n, "bomzhikhi-guild-picker")); };
        const body = {}, dialog = {}, doc = {body, hasFocus: () => destination !== "window"};
        const old = {ownerDocument: doc, isConnected: true, dataset: {guildFavoriteId: "guild"}};
        const next = {...old, focus() { doc.activeElement = next; picker.props.onFocus({target: next}); }};
        draw();
        picker.props.ref.current = {querySelectorAll: () => [next]};
        runLayoutEffects();
        doc.activeElement = old;
        picker.props.onFocus({target: old});
        find(picker, n => n.props?.["data-guild-favorite-id"] === "guild").props.onClick({currentTarget: old});
        doc.activeElement = destination === "dialog" ? dialog : body;
        if (destination !== "reordered") picker.props.onBlur({target: old, relatedTarget: destination === "dialog" ? dialog : null,
            currentTarget: {contains: () => false}});
        if (destination === "reordered" && saved) old.isConnected = false;
        handlers.favoriteGuildIds = saved ? ["guild"] : []; // real parent supplies a fresh array, even on unrelated redraw
        draw(); runLayoutEffects();
        assert.equal(doc.activeElement, destination === "dialog" ? dialog : destination === "reordered" && saved ? next : body);
    }
});

test("a paused ordinary panel drops its mounted snapshot on a notified identity change, including coalesced A-B-A", async () => {
    for (const ids of [["A","A"], ["B"], [null], ["B","A"]]) {
        let user = "A", paints = 0, unmounts = 0;
        const listeners = changeSource();
        const {adapter} = mountPanel({SelectedGuildStore: {getGuildId: () => "guild"}, UserStore: {
            getCurrentUser: () => user && {id:user}, ...listeners.store()
        }}, {favoriteRoleIds: [], excluded: {}, excludedCategories: {}});
        const Plugin = vm.runInNewContext(fs.readFileSync(filename, "utf8") + "\nmodule.exports", {module:{}});
        const plugin = Object.assign(new Plugin(), {adapter, guildId: "guild", activeView:"channels", preferences: {},
            api:{React:{createElement:()=>({})}, Data:{load:key=>key==="autoRefreshChannels"?false:undefined}},
            launcher:{setAttribute(){}}, panelMount:{render(){paints++}, unmount(){unmounts++}}});
        const stop = adapter.subscribeGuild(() => plugin.updateGuild());
        try {
            plugin.renderPanel();
            for (const id of ids) { user = id; listeners.emit(); }
            await Promise.resolve();
            assert.equal(unmounts, Number(ids.includes(null)||ids.includes("B")));
            assert.equal(paints,1,"no automatic replacement or old-account repaint");
        } finally { stop(); }
    }
});


test("failed ordinary manual refresh replaces old success without a hidden retry", () => {
    let reads = 0, refuse = false, current = true, actor = "A";
    const stores = new Proxy({}, {get(_, name) {
        if (name === "UserStore") return {getCurrentUser:() => ({id:actor})};
        if (name === "SortedGuildStore") {
            reads++;
            if (refuse) throw Error("private lookup detail");
        }
    }});
    const handlers = {autoRefreshChannels:false, isRoomPanelCurrent:() => current};
    const {render, adapter} = mountPanel(stores, {excluded:{}, excludedCategories:{}, favoriteRoleIds:[]}, null, handlers);
    handlers.panelOwner = adapter.getRoomSession();
    const press = () => action(render(), "Обновить список каналов").props.onClick();
    const status = () => text(find(find(render(), n => n.props?.id === "bomzhikhi-channel-view"),
        n => hasClass(n, "bomzhikhi-refresh-feedback")));
    reads = 0; press(); assert.match(status(), /обновлены частично|обновлён/);
    refuse = true; press();
    assert.equal(status(), "Не удалось обновить список каналов. Попробуйте ещё раз.");
    assert.equal(reads, 2, "showing the error is not another manual attempt");
    refuse = false; press(); assert.match(status(), /обновлены частично|обновлён/);
    const oldPress = action(render(), "Обновить список каналов").props.onClick;
    actor = "B"; oldPress(); press(); // The host has not notified the still-open panel, even after a local render.
    assert.equal(reads, 3);
    current = false; press();
    assert.equal(reads, 3, "only a fresh click in the current panel can retry");
});

test("role source failures disable only the picker and recover by notification or manual refresh", async t => {
    const listeners = changeSource();
    let phase = "throw";
    const native = [{id:"1", name:"Альфа"}, {id:"2", name:"Бета"}];
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildRoleStore: {
            getSortedRoles() {
                if (phase === "throw") throw Error("private test detail");
                return phase === "ready" ? native : phase === "empty" ? [] : undefined;
            },
            ...listeners.store()
        }
    };
    const saved = {roleId:"2", favoriteRoleIds:[], excluded:{}, excludedCategories:{}};
    const p = mountPanel(stores, saved), draw = p.render, byClass = c => find(draw(), n => hasClass(n,"bomzhikhi-"+c));
    const status = () => findAll(draw(), n => n.props?.role === "status").map(text)
        .filter(line => line.includes("Роли временно недоступны."));
    const change = async value => {phase=value; await listeners.emitThenTick(); p.flushFrames();};
    const clean = p.runEffects(); t.after(() => clean.forEach(fn => fn?.()));
    assert.equal(byClass("role-button").props.disabled,true); assert.equal(status().length,1);
    assert.match(status()[0],/Обновить список каналов/); assert.doesNotMatch(text(draw()),/private test detail/);
    assert.ok(byClass("refresh")); assert.ok(byClass("settings"));
    await change("ready"); assert.equal(status().length,0); assert.equal(byClass("role-button").props.disabled,false);
    byClass("role-button").props.onClick(); assert.equal(findAll(draw(),n=>hasClass(n,"bomzhikhi-role-option")).length,2);
    await change("throw"); assert.equal(status().length,1,"no duplicate closed/open notice");
    assert.equal(findAll(draw(),n=>hasClass(n,"bomzhikhi-role-option")).length,0,"no stale choices");
    assert.doesNotMatch(text(draw()),/Роли не найдены|Сохранённая роль недоступна/);
    await change("empty"); assert.equal(status().length,0,"verified empty result is not a read failure");
    assert.match(text(draw()),/Роли не найдены/);
    await change("missing"); assert.equal(status().length,1,"no snapshot is not a verified empty result");
    phase="ready"; byClass("refresh").props.onClick(); assert.equal(status().length,0);
    assert.deepEqual(findAll(draw(),n=>hasClass(n,"bomzhikhi-role-option")).map(n=>n.props.title),["ID: 1","ID: 2"]);
    assert.equal(saved.roleId,"2","failed reads never erase a saved choice");
});

test("a throwing optional count store keeps native picker order and later accepts fresh counts", async t => {
    const listeners = changeSource(), native=[{id:"1", name:"Альфа"}, {id:"2", name:"Бета"}];
    let phase = "throw", remoteLookups = 0;
    const p = mountPanel({
        SelectedGuildStore:{getGuildId:()=>"guild"}, GuildRoleStore:{getSortedRoles:()=>native},
        GuildRoleMemberCountStore:{
            getRoleMemberCount() {
                if (phase==="throw") throw Error("count unavailable");
                if (phase==="entry") return {get 2(){throw Error("count unavailable");}};
                return {1:0,2:9};
            },
            shouldFetch(){throw Error("counts not ready");},
            ...listeners.store()
        }
    }, {roleId:"2", favoriteRoleIds:[], excluded:{}, excludedCategories:{}}, undefined, {}, () => {remoteLookups++;});
    const order=()=>findAll(p.render(),n=>hasClass(n,"bomzhikhi-role-option")).map(n=>n.props.title);
    find(p.render(),n=>hasClass(n,"bomzhikhi-role-button")).props.onClick(); assert.deepEqual(order(),["ID: 1","ID: 2"]);
    const clean=p.runEffects();t.after(()=>clean.forEach(fn=>fn?.()));
    await p.adapter.requestRoleMemberCounts("guild"); assert.equal(remoteLookups,0);
    for (const [mode,expected] of [["entry",["ID: 1","ID: 2"]],["ready",["ID: 2","ID: 1"]]]) {
        phase=mode;await listeners.emitThenTick();p.flushFrames();assert.deepEqual(order(),expected);
    }
});

test("the optional count predicate cannot admit a second request or release another request's slot", async () => {
    let adapter, seen=0, requests=0, nested, resume;
    const pending=new Promise(done=>{resume=done;});
    const panel=mountPanel({
        SelectedGuildStore:{getGuildId:()=>"guild"},
        GuildRoleMemberCountStore:{shouldFetch(){
            if (++seen === 1) nested=adapter.requestRoleMemberCounts("guild");
            return true;
        }}
    }, {favoriteRoleIds:[], excluded:{}, excludedCategories:{}}, undefined, {}, () => async () => {requests++;await pending;});
    adapter=panel.adapter;
    const first=adapter.requestRoleMemberCounts("guild");
    const repeat=adapter.requestRoleMemberCounts("guild");
    try { assert.equal(requests,1); assert.equal(seen,1); }
    finally { resume(); await Promise.all([first,nested,repeat]); }
    await adapter.requestRoleMemberCounts("guild");
    assert.deepEqual([requests,seen],[2,2],"the owning request releases its slot");
});

test("queued view work commits only while its original mount and observed session still own it", () => {
    for (const mode of ["current", "closed", "session-round-trip"]) {
        let current = "A", mounted = true, queued, samples = 0, steps = 0, identityReads = 0;
        const listeners = changeSource();
        const props = {activeView: "channels", trackedUsers: {item: "Fixture"}, isRoomPanelCurrent: () => mounted};
        const f = mountPanel({UserStore: {
            getCurrentUser: () => (++identityReads, {id: current}),
            ...listeners.store()
        }}, {excluded: {}, excludedCategories: {}, favoriteRoleIds: []}, null, props);
        const stop = f.adapter.subscribeGuild(() => {});
        f.adapter.getTrackingSnapshot = () => (++samples, {entries: [], guildCount: 0});
        f.adapter.scanTrackingRosters = () => ({next: () => (++steps, {done: true, value: {checkedGuilds: []}})});
        f.adapter.subscribeTracked = cb => { queued = cb; return () => {}; };
        props.activeView = "tracked";
        f.render(); f.runLayoutEffects();
        const cleanups = f.runEffects();
        queued();
        if (mode === "closed") mounted = false;
        if (mode === "session-round-trip") for (const id of ["B", "A"]) {
            current = id;
            listeners.emit();
        }
        samples = steps = identityReads = 0;
        const before = f.stateWrites();
        f.flushFrames();
        const progressed = f.stateWrites() > before;
        assert.deepEqual([samples, steps, identityReads, progressed],
            mode === "current" ? [1, 1, 1, true] : [0, 0, 0, false], mode);
        for (const dispose of cleanups) dispose?.();
        stop();
    }
});

test("guild favorite membership is inspected only when matching rows exist", () => {
    let iterations = 0;
    const favoriteGuildIds = ["g"], values = favoriteGuildIds[Symbol.iterator].bind(favoriteGuildIds);
    favoriteGuildIds[Symbol.iterator] = () => { iterations++; return values(); };
    const {render} = mountPanel({}, {favoriteRoleIds: [], excluded: {}, excludedCategories: {}}, null,
        {guildChoices: [{id:"g", name:"Сервер"}], favoriteGuildIds});
    const trigger = find(render(), node => node.props?.["aria-label"]?.startsWith("Выбрать сервер"));
    assert.equal(iterations, 0);
    trigger.props.onClick();
    const input = find(render(), node => node.props?.["aria-label"] === "Поиск сервера");
    assert.ok(iterations > 0);
    iterations = 0;
    input.props.onChange({target:{value:"нет совпадений"}});
    const tree = render();
    assert.ok(find(tree, node => node.props?.role === "status" && text(node) === "Серверы не найдены."));
    assert.equal(iterations, 0);
});

test("local exclusion actions distinguish ambiguous names and colliding saved ID suffixes", () => {
    const names = {100001234: "Ёж", 200001234: "Е\u0308ж", 300009876: "ёж", 400001111: "\u200B", 500002222: "Маяк"};
    const calls = [], {render} = mountPanel({}, {excluded:names, excludedCategories:{}, favoriteRoleIds:[]}, null,
        {onRestore: id => calls.push(id)});
    toggleExclusionDetails(render, "bomzhikhi-filters", true);
    const row = id => find(render(), n => n.type === "li" && n.props?.key === id);
    for (const [id, name, hint] of [["100001234","Ёж","ID 100001234"], ["200001234","Е\u0308ж","ID 200001234"],
        ["300009876","ёж","ID …9876"], ["400001111","Без имени","ID …1111"], ["500002222","Маяк",null]]) {
        const element = row(id), badge = find(element, n => n.type === "small");
        assert.equal(badge ? text(badge) : null, hint);
        if (badge) assert.equal(badge.props.title, `ID: ${id}`);
        action(element, `Вернуть в результаты: ${name}${hint ? ", " + hint : ""}`).props.onClick();
    }
    assert.deepEqual(calls, Object.keys(names));
    delete names[200001234];
    assert.equal(text(find(row("100001234"), n => n.type === "small")), "ID …1234");
    names[300009876] = "Другая";
    assert.ok(action(row("100001234"), "Вернуть в результаты: Ёж"));
    assert.equal(find(row("100001234"), n => n.type === "small"), undefined);
});

test("panel setup failure detaches prior groups and cancels work before reentrant removal", () => {
    for (const fault of ["visible-frame", "visible-timer", "categories", "hidden-third"]) {
        const hidden = fault === "hidden-third", categories = fault === "categories";
        const panel = mountPanel({}, {cameraOnly: true, excluded: {}, excludedCategories: {}, favoriteRoleIds: []},
            undefined, {activeView: hidden ? "tracked" : "channels", channelRefreshSeconds: hidden || fault === "visible-timer" ? 15 : 0});
        const error = new Error(fault), trace = [], subscribers = new Set();
        let afterAccess = false;
        const attach = (kind, callback) => {
            trace.push("+" + kind);
            if (hidden ? kind === "access" : !categories && kind === "roles") throw error;
            subscribers.add(callback);
            if (kind === "rosters" && !hidden) callback();
            return () => {
                subscribers.delete(callback);
                trace.push("-" + kind);
                if (kind === "rosters" && !hidden) callback();
            };
        };
        panel.adapter.subscribeRoles = cb => attach("roles", cb);
        panel.adapter.subscribeChannelRosters = cb => attach("rosters", cb);
        panel.adapter.subscribeChannelAccess = cb => { const stop = attach("access", cb); afterAccess = true; return stop; };
        panel.adapter.getCategories = () => { if (categories && afterAccess) throw error; return []; };
        if (categories) {
            toggleExclusionDetails(panel.render, "bomzhikhi-filters", true);
            toggleExclusionDetails(panel.render, "bomzhikhi-category-exclusions", true);
        }
        panel.render();
        assert.throws(panel.runEffects, actual => actual === error, fault);
        assert.deepEqual(trace, hidden ? ["+roles", "+rosters", "+access", "-roles", "-rosters"] :
            categories ? ["+rosters", "+access", "-rosters", "-access"] : ["+rosters", "+access", "+roles", "-rosters", "-access"], fault);
        assert.equal(subscribers.size, 0, fault);
        assert.equal(panel.timerCount(), 0, fault);
        panel.advanceTime(20000);
        assert.equal(panel.flushFrames(), 0, fault);
    }
});

test("role name collisions use the complete current catalogue before grouping or searching", t => {
    let current = "guild", reads = 0;
    const source = [
        {id:"9001", name:"Ёж"}, {id:"9002", name:"Е\u0308Ж"},
        {id:"9003", name:"\u200bёж"}, {id:"9004", name:"\u2800", unicodeEmoji:"🛡️"}
    ];
    const pane = mountPanel({SelectedGuildStore:{getGuildId:()=>current},
        GuildRoleStore:{getSortedRoles:()=>{ reads++; return source; }}},
        {roleId:"9003", favoriteRoleIds:["9002"], excluded:{}, excludedCategories:{}});
    t.after(pane.unmount);
    const cls = kind => find(pane.render(), n => hasClass(n,"bomzhikhi-"+kind));
    const ids = () => findAll(pane.render(),n=>hasClass(n,"bomzhikhi-role-option")).map(row =>
        [row.props.title.slice(4), !!find(row,n=>hasClass(n,"bomzhikhi-role-id"))]);
    cls("role-button").props.onClick();
    assert.deepEqual(ids(), [["9002",true],["9001",true],["9003",true],["9004",false]]);
    const query = value => find(pane.render(),n=>n.props?.placeholder==="Название, эмодзи или ID роли")
        .props.onChange({target:{value}});
    query("е\u0308ж"); assert.deepEqual(ids(), [["9001",true],["9002",true],["9003",true]]);
    source.splice(1,2); source[0].name = "Е\u0308ж"; cls("refresh").props.onClick();
    assert.deepEqual(ids(), [["9001",false]], "the last surviving alias does not retain an old ID hint");
    query("🛡"); assert.deepEqual(ids(), [["9004",false]]);
    const count = reads; current="other"; cls("refresh").props.onClick(); assert.deepEqual(ids(), []);
    assert.equal(reads,count,"a stale panel cannot read the new server's catalogue");
});

test("an icon failure lasts for the unchanged asset, not a subsequent return to that asset", t => {
    const guild={id:"101", name:"Имя сервера", icon:"aa"}, role={id:"901", name:"", icon:"aa"};
    const pane=mountPanel({SelectedGuildStore:{getGuildId:()=>guild.id},GuildRoleStore:{getSortedRoles:()=>[role]}},
        {roleId:role.id, favoriteRoleIds:[], excluded:{}, excludedCategories:{}}, undefined,
        {guildId:guild.id, guildChoices:[guild]});
    t.after(pane.unmount);
    const node=cls=>find(pane.render(),n=>hasClass(n,cls)), image=cls=>find(node(cls),n=>n.type==="img");
    const kinds=["bomzhikhi-guild-button","bomzhikhi-role-selection"];
    const change=hash=>{guild.icon=role.icon=hash;node("bomzhikhi-refresh").props.onClick();};
    for(const kind of kinds)image(kind).props.onError();
    for(const kind of kinds)assert.ok(!image(kind),"an unchanged bad asset does not retry on unrelated renders");
    assert.match(text(node(kinds[1])),/Роль без видимого названия/);
    change("bb");const oldImages=kinds.map(kind=>image(kind));
    for(const img of oldImages)assert.match(img.props.src,/\/bb\.webp/);
    change("aa");
    for(const kind of kinds)assert.match(image(kind)?.props.src??"",/\/aa\.webp/,"returning to the original asset permits one new load");
    oldImages.forEach(img=>img.props.onError()); // stale completion cannot suppress the new asset
    for(const kind of kinds)assert.match(image(kind)?.props.src??"",/\/aa\.webp/);
    assert.equal(image(kinds[0]).props.alt,"");
    assert.equal(image(kinds[1]).props.alt,"Роль со значком");
});

test('a partially loaded category keeps the picker usable and does not write without a choice', () => {
    const partial = {id:'a1234', name:{temporary:true}, guild_id:'guild', type:4};
    const normal = {id:'b1234', name:'  Секция 🚀 ', guild_id:'guild', type:4};
    const writes = [];
    const {render} = mountPanel({SelectedGuildStore:{getGuildId:()=> 'guild'}, PermissionStore:{can:()=>true},
        GuildChannelStore:{getChannels:()=>({4:[partial, normal].map(channel=>({channel}))})}},
        {roleId:null,favoriteRoleIds:[],excluded:{},excludedCategories:{}}, undefined,
        {onSetCategoryExcluded:(row,on)=>writes.push([row.id,row.name,on])});
    toggleExclusionDetails(render, 'bomzhikhi-filters', true);
    const open = value => toggleExclusionDetails(render, 'bomzhikhi-category-exclusions', value);
    const options = () => findAll(render(), n=>hasClass(n, 'bomzhikhi-category-option'));
    open(true);
    let rows = options();
    assert.deepEqual(rows.map(text), ['Категория без видимого названияa1234', 'Секция 🚀']);
    assert.deepEqual(writes, []);
    find(rows[1], n=>n.type==='input').props.onChange({target:{checked:true}});
    open(false); partial.name='Вернулась'; open(true);
    assert.equal(text(options()[0]), partial.name);
    assert.deepEqual(writes, [[normal.id,normal.name,true]]);
});

test("same-name guild choices and their stars stay distinguishable without labeling unique names", () => {
    const guild = (id, name) => ({id, name});
    const a = guild("1000011234", "Йога Маяк"), b = guild("1000021234", "И\u0306ога\u00a0Маяк"), literal = guild("77","Йога  Маяк · …11234");
    const choices = [a, b, literal], handlers = {guildChoices: choices, favoriteGuildIds: [b.id]};
    const {render} = mountPanel({}, {roleId:null, favoriteRoleIds:[], excluded:{}, excludedCategories:{}}, undefined, handlers);
    find(render(), n => hasClass(n, "bomzhikhi-guild-button")).props.onClick();
    const labelRows = () => findAll(render(), n => hasClass(n, "bomzhikhi-guild-row")).map(row => {
        const button = find(row, n => hasClass(n, "bomzhikhi-guild-option"));
        const name = text(button.children.at(-1));
        const star = find(row, n => n.props?.["data-guild-favorite-id"] !== undefined);
        assert.equal(star.props["aria-label"], "Избранный сервер: " + name);
        return [star.props["data-guild-favorite-id"], name];
    });
    const first = labelRows();
    assert.deepEqual(first.map(([id])=>id), [b.id,a.id,literal.id]);
    assert.equal(new Set(first.map(([,name])=>name.normalize("NFC").replace(/\p{White_Space}+/gu," "))).size, 3);
    assert.equal(first[2][1], literal.name);
    for (const [id,name] of first.slice(0,2)) {
        assert.ok(name.includes(id.slice(-5)) && !name.includes(id));
    }
    const query = value => find(render(), n => n.props?.["aria-label"] === "Поиск сервера").props.onChange({target:{value}});
    query("И\u0306ОГА"); assert.deepEqual(labelRows(), first);
    query("11234"); assert.deepEqual(labelRows(), [[literal.id,literal.name]]); // search actual names, never generated tags
    query("маяк"); assert.deepEqual(labelRows(), first);
    query("");
    choices.reverse(); handlers.favoriteGuildIds = [];
    assert.deepEqual(labelRows(), [first[2],first[0],first[1]]);
    a.name = "Новое";
    assert.deepEqual(labelRows(), [[literal.id,literal.name],[b.id,b.name],[a.id,a.name]]);
});

test("an unreadable role icon cannot remove valid roles or change the fingerprint for an absent icon", async t => {
    const source = changeSource(), a = {id:"301",name:"Ёж"}, b = {id:"plain",name:"",icon:null};
    const c = {id:"302",name:"Свет",icon:"Good_Hash1",unicode_emoji:"🛡️"}, d = {id:"303",name:" ",icon:""};
    const stores = {SelectedGuildStore:{getGuildId:()=>"guild"},
        GuildRoleStore:{...source.store(),getSortedRoles:()=>[a,b,c,d,{id:99,name:"invalid"}]}};
    const h = mountPanel(stores,{roleId:null,favoriteRoleIds:[],excluded:{},excludedCategories:{}});
    const fingerprint = () => JSON.stringify(h.adapter.getRoles("guild"));
    const expected = JSON.stringify([{...a,unicodeEmoji:""},{...b,unicodeEmoji:""},
        {id:c.id,name:c.name,icon:c.icon,unicodeEmoji:"🛡️"},{...d,unicodeEmoji:""}]);
    assert.equal(fingerprint(),expected);
    let n=0; const stop=h.adapter.subscribeRoles(()=>n++,expected,"guild");
    t.after(stop);
    const cycle={};cycle.self=cycle;
    for(const value of [1n,cycle,{toJSON(){throw Error("decorative object must not run")}},3,true]) {
        a.icon=value;
        assert.equal(fingerprint(),expected);
        await source.emitThenTick();assert.equal(n,0);
    }
    let gets=0;
    Object.defineProperty(a,"icon",{configurable:true,get(){gets++;throw Error("unavailable");}});
    assert.equal(fingerprint(),expected);assert.equal(gets,1);
    await source.emitThenTick();assert.equal(n,0);
    delete a.icon;
    a.icon=null; await source.emitThenTick();assert.equal(n,1,"explicit null still differs from absent");
    a.icon="Good_Hash2";await source.emitThenTick();assert.equal(n,2);
    await source.emitThenTick();assert.equal(n,2);
    assert.deepEqual(Array.from(h.adapter.getRoles("other")),[]);
});

test("room refresh compares accepted values, not host object identity, and drops withdrawn rows", async t => {
    const changes = changeSource(), nick = ["Alpha"];
    const rooms = ["first", "last"].map(id => ({id, type: 2, guild_id: "guild", name: id}));
    let visible = true, rosterReads = 0;
    const p = mountPanel({
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildChannelStore: {getChannels: () => ({VOCAL: rooms.map(channel => ({channel}))})},
        ChannelStore: {getChannel: id => rooms.find(row => row.id === id)},
        GuildRoleStore: {getSortedRoles: () => [{id: "role", name: "R"}]},
        UserStore: {getCurrentUser: () => ({id: "self"})},
        GuildMemberStore: {getMember: (_, id) => ({nick: id === "last" ? nick : id, roles: ["role"]})},
        PermissionStore: {can: () => visible},
        VoiceStateStore: {...changes.store(), getVoiceStatesForChannel(id) {
            assert.ok(visible); rosterReads++; return [{userId: id}];
        }}
    }, {roleId: "role", excluded: {}, favoriteRoleIds: [], excludedCategories: {}}, null, {expandRoleMembersByDefault: true});
    t.after(p.unmount);
    p.runEffects(); p.flushFrames();
    async function update(change, expectedWrites) {
        const before = p.stateWrites(); change(); await changes.emitThenTick();
        assert.equal(p.flushFrames(), 1);
        assert.equal(p.stateWrites() - before, expectedWrites);
    }
    const lastRow = () => find(p.render(), node => node.props?.["data-channel-id"] === "last");
    assert.match(text(lastRow()), /Alpha/);
    await update(() => {}, 0);
    await update(() => { nick[0] = "Beta"; }, 1); // The older DTO points to this same array.
    await update(() => {}, 0);
    assert.match(text(lastRow()), /Beta/);
    const beforeDeny = rosterReads;
    await update(() => { visible = false; }, 1);
    assert.equal(rosterReads, beforeDeny);
    assert.equal(lastRow(), undefined);
    await update(() => { visible = true; }, 1);
    assert.match(text(lastRow()), /Beta/);
    await update(() => {}, 0);
    await update(() => { rooms[1].name = "Renamed"; }, 1);
});

test("optional role emoji aliases preserve the first visible value without hiding verified roles", () => {
    const role = {id:"role", name:"Поддержка"}, fallback = " 🛡️ ", primary = "👩‍🚀";
    const panel = mountPanel({SelectedGuildStore:{getGuildId:()=>"guild"}, GuildRoleStore:{getSortedRoles:()=>[role]}},
        {roleId:null,favoriteRoleIds:[],excluded:{},excludedCategories:{}});
    const read = () => panel.adapter.getRoles("guild")[0];
    const boom = () => { throw Error("unreadable fixture"); };
    Object.defineProperty(role, "unicode_emoji", {configurable:true, get:boom});
    role.unicodeEmoji = primary;
    assert.equal(read().unicodeEmoji, primary);
    role.unicodeEmoji = "\u200b\u2800";
    assert.equal(read().unicodeEmoji, "");
    Object.defineProperty(role,"unicodeEmoji",{configurable:true,get:boom});
    assert.equal(read().name, "Поддержка");
    Object.defineProperty(role,"unicode_emoji",{configurable:true,value:fallback});
    assert.equal(read().unicodeEmoji, fallback);
    delete role.unicodeEmoji; delete role.unicode_emoji;
    assert.equal(read().unicodeEmoji, "");
    Object.defineProperty(role,"name",{get:boom}); // Required identity and label are not decorations.
    assert.throws(read, /unreadable fixture/);
    panel.unmount();
});

test("repeated role IDs have one choice, preserve only agreed display fields and recover on the next catalog", async () => {
    const a = {id:"11", name:"Ёлка", icon:"aa", unicodeEmoji:"🌲"};
    const b = {id:"11", name:"Берёза", icon:"bb", unicodeEmoji:"🌲"};
    const twins = [{id:"12", name:"Дуб"}, {id:"13", name:"Дуб"}];
    let list = [a, twins[0], b, twins[1]];
    const updates = changeSource(), preferences = {roleId:"11", favoriteRoleIds:[], excluded:{}, excludedCategories:{}};
    const {render, runEffects, flushFrames, unmount} = mountPanel({
        SelectedGuildStore:{getGuildId:()=>"guild"}, GuildRoleStore:{getSortedRoles:()=>list,...updates.store()}
    }, preferences);
    try {
        find(render(), node => hasClass(node, "bomzhikhi-role-button")).props.onClick();
        runEffects();
        const options = () => findAll(render(), node => hasClass(node, "bomzhikhi-role-option"));
        const first = () => options().find(node => node.props.title === "ID: 11");
        const image = node => find(node, child => child.type === "img")?.props.src;
        const replace = async rows => { list=rows; await updates.emitThenTick(); flushFrames(); render(); };
        assert.deepEqual(options().map(node => node.props.title), ["ID: 11","ID: 12","ID: 13"]);
        assert.equal(text(first()), "🌲"); assert.equal(image(first()), undefined);
        assert.deepEqual(options().slice(1).map(text), ["Дуб12","Дуб13"]);
        await replace([b, ...twins, a, b]); // No majority vote, no preference for the last record.
        assert.equal(text(first()), "🌲"); assert.equal(image(first()), undefined);
        await replace([{...a, name:" " + a.name.normalize("NFD") + " "}, a, ...twins]);
        assert.equal(text(first()), "🌲 Ёлка"); assert.match(image(first()), /\/11\/aa\.webp/);
        await replace([...twins, b]);
        assert.equal(text(first()), "🌲 Берёза"); assert.match(image(first()), /\/11\/bb\.webp/);
        assert.deepEqual(options().map(node => node.props.title), ["ID: 12","ID: 13","ID: 11"]);
    } finally { unmount(); }
});
