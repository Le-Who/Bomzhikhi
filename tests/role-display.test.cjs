const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const filename = path.join(__dirname, "..", "Bomzhikhi.plugin.js");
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

function mountPanel(stores, preferences, voiceConnect, handlers = {}) {
    const state = [];
    const effects = [];
    const frames = new Map();
    let nextFrame = 0;
    let cursor = 0;
    const React = {
        createElement: (type, props, ...children) => ({type, props, children}),
        useState(initial) {
            const index = cursor++;
            if (!(index in state)) state[index] = initial;
            return [state[index], value => {
                state[index] = typeof value === "function" ? value(state[index]) : value;
            }];
        },
        useMemo(callback, dependencies) {
            const index = cursor++;
            const previous = state[index];
            if (previous && dependencies.every((value, position) => Object.is(value, previous.dependencies[position]))) {
                return previous.value;
            }
            const value = callback();
            state[index] = {dependencies, value};
            return value;
        },
        useRef: current => ({current}),
        useEffect: callback => effects.push(callback),
        useLayoutEffect() {}
    };
    const window = {
        requestAnimationFrame(callback) {
            frames.set(++nextFrame, callback);
            return nextFrame;
        },
        cancelAnimationFrame: id => frames.delete(id)
    };
    const { createDiscordAdapter, createPanel } = vm.runInNewContext(
        fs.readFileSync(filename, "utf8") + "\n({ createDiscordAdapter, createPanel })",
        {module: {}, BdApi: {React}, window, queueMicrotask},
        {filename}
    );
    const api = {Webpack: {getStore: name => stores[name], getByKeys: () => voiceConnect}};
    const adapter = createDiscordAdapter(api);
    const Panel = createPanel(api, adapter);
    function renderChildren(node) {
        if (Array.isArray(node)) return node.map(renderChildren);
        if (node === null || typeof node !== "object") return node;
        if (typeof node.type === "function") return renderChildren(node.type(node.props));
        return { ...node, children: renderChildren(node.children) };
    }
    const render = () => {
        cursor = 0;
        effects.length = 0;
        return renderChildren(Panel({guildId: "guild", preferences, ...handlers}));
    };
    render();
    return {
        adapter,
        render,
        runEffects: () => effects.map(effect => effect()),
        flushFrames() {
            const queued = [...frames.values()];
            frames.clear();
            queued.forEach(callback => callback());
            return queued.length;
        }
    };
}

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

function hasClass(node, value) {
    return node.props?.className?.split(" ").includes(value);
}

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
    const listeners = new Set();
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
            addChangeListener: callback => listeners.add(callback),
            removeChangeListener: callback => listeners.delete(callback)
        },
        GuildMemberStore: {getMember: (_, id) => ({roles: id === "another-role" ? [] : ["1005"]})},
        PermissionStore: {can: (permission, channel) => {
            if (permission === (1n << 20n)) return channel !== blocked;
            if (permission === (1n << 24n)) return channel === moderator;
            return true;
        }},
        UserStore: {getCurrentUser: () => ({id: "self"}), getUser: id => ({username: id})}
    };
    const preferences = {roleId: "1005", favoriteRoleIds: [], excluded: {excluded: "excluded"}, excludedCategories: {}};
    const {adapter, render, runEffects, flushFrames} = mountPanel(stores, preferences, {handleVoiceConnect() {}});
    const cleanup = runEffects();
    t.after(() => cleanup.forEach(callback => callback?.()));
    flushFrames();
    const row = id => find(render(), node => hasClass(node, "bomzhikhi-channel") && node.props.key === id);
    const occupancy = id => text(find(row(id), node => hasClass(node, "bomzhikhi-channel-occupancy")));

    const result = adapter.getChannels("guild", "1005", new Set(["excluded"]), new Set()).find(channel => channel.id === "limited");
    assert.deepEqual([result.occupantCount, result.userLimit, result.members.length], [4, 4, 1]);
    assert.equal(occupancy("limited"), "4 из 4");
    assert.match(text(row("limited")), /Нет мест/);
    assert.equal(text(find(row("limited"), node => hasClass(node, "bomzhikhi-member-name"))), "matching");
    assert.equal(occupancy("unlimited"), "2 · без лимита");
    assert.equal(occupancy("snake-limit"), "1 из 8");
    assert.equal(occupancy("blocked"), "1 из 4");
    assert.match(text(row("blocked")), /Вход недоступен/);
    assert.equal(occupancy("moderator"), "1 из 1");
    assert.ok(action(row("moderator"), "Подключиться к каналу «Moderator»"));

    activeUsers.limited = activeUsers.limited.filter(id => id !== "another-role");
    for (const notify of listeners) notify();
    await Promise.resolve();
    assert.equal(occupancy("limited"), "4 из 4");
    assert.equal(flushFrames(), 1);
    assert.equal(occupancy("limited"), "3 из 4");
    assert.match(text(row("limited")), /Подключиться/);
});

function mountVoiceSearch(t, {
    includeCurrent = false,
    currentLimit = 4,
    currentOccupants = ["matching", "another-role", "self"],
    otherOccupants = ["other-match"],
    membersWithOtherRole = ["another-role"],
    uncachedMembers = [],
    excluded = {},
    expandRoleMembersByDefault = false
} = {}) {
    const current = {id: "current", type: 2, guild_id: "guild", parent_id: "category", name: "Zulu", userLimit: currentLimit};
    const other = {id: "other", type: 2, guild_id: "guild", name: "Alpha"};
    const category = {id: "category", type: 4, guild_id: "guild", name: "Category"};
    const foreign = {...other, id: "foreign", guild_id: "another-guild", name: "Foreign"};
    const connection = {id: current.id, listed: includeCurrent ? [current, other] : [other]};
    const occupants = {current: currentOccupants, other: otherOccupants, foreign: ["matching"]};
    const listeners = new Set();
    const voiceCalls = [];
    const channels = new Map([current, other, category, foreign].map(channel => [channel.id, channel]));
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        SelectedChannelStore: {
            getVoiceChannelId: () => connection.id,
            addChangeListener: callback => listeners.add(callback),
            removeChangeListener: callback => listeners.delete(callback)
        },
        GuildRoleStore: {getSortedRoles: () => [{id: "guild", name: "@everyone"}, ...roles]},
        GuildChannelStore: {getChannels: () => ({VOCAL: connection.listed.map(channel => ({channel}))})},
        ChannelStore: {getChannel: id => channels.get(id)},
        VoiceStateStore: {getVoiceStatesForChannel: id => (occupants[id] ?? []).map(userId => ({userId}))},
        GuildMemberStore: {getMember: (_, id) => uncachedMembers.includes(id) ? undefined :
            {roles: [membersWithOtherRole.includes(id) ? "1003" : "1005"]}},
        PermissionStore: {can: () => true},
        UserStore: {getCurrentUser: () => ({id: "self"}), getUser: id => ({username: id})}
    };
    const preferences = {roleId: "1005", channelSort: "name", favoriteRoleIds: [], excluded, excludedCategories: {}};
    const {adapter, render, runEffects, flushFrames} = mountPanel(stores, preferences, {
        handleVoiceConnect: ({channel}) => voiceCalls.push(channel.id)
    }, {
        expandRoleMembersByDefault,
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
        adapter, current, other, foreign, connection, preferences, render, voiceCalls,
        async refresh() {
            for (const notify of listeners) notify();
            await Promise.resolve();
            assert.equal(flushFrames(), 1);
        }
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

test("voice rows collapse matching members separately from total channel occupancy", t => {
    const {render} = mountVoiceSearch(t);
    const currentRow = find(render(), node => hasClass(node, "bomzhikhi-channel") && node.props.key === "current");
    const memberDetails = find(currentRow, node => node.type === "details");
    assert.equal(text(find(currentRow, node => hasClass(node, "bomzhikhi-channel-occupancy"))), "3 из 4");
    assert.ok(memberDetails, "expected a member disclosure");
    assert.ok(!memberDetails.props?.open, "the member disclosure starts collapsed");
    assert.equal(text(find(memberDetails, node => node.type === "summary")).trim(), "Участники с ролью (2)");
    assert.match(text(memberDetails), /У вас есть эта роль\./);
    assert.ok(action(memberDetails, "Исключить из результатов: matching"));
    assert.equal(action(memberDetails, "Исключить из результатов: another-role"), undefined);
    assert.equal(action(memberDetails, "Исключить из результатов: self"), undefined);
});

test("the enabled member default opens current and other voice channel disclosures", t => {
    const {render} = mountVoiceSearch(t, {expandRoleMembersByDefault: true});
    const memberLists = findAll(render(), node => hasClass(node, "bomzhikhi-channel-members"));
    assert.deepEqual(memberLists.map(node => node.props.open), [true, true]);
});

test("a four-of-eight channel reports both role matches when one is excluded", t => {
    const {adapter, other, preferences, render, voiceCalls} = mountVoiceSearch(t, {
        currentLimit: 8,
        currentOccupants: ["matching", "excluded-match", "another-role", "self"],
        membersWithOtherRole: ["another-role", "self"],
        excluded: {"excluded-match": "excluded-match", "another-role": "another-role", "other-match": "other-match"}
    });
    const currentRow = () => find(render(), node => hasClass(node, "bomzhikhi-channel") && node.props.key === "current");
    const memberDetails = () => find(currentRow(), node => node.type === "details");
    const summary = () => text(find(memberDetails(), node => node.type === "summary")).trim();

    assert.equal(text(find(currentRow(), node => hasClass(node, "bomzhikhi-channel-occupancy"))), "4 из 8");
    assert.match(summary(), /Участники с ролью \(2\).*Исключено:\s*1/);
    assert.ok(action(memberDetails(), "Исключить из результатов: matching"));
    for (const id of ["excluded-match", "another-role", "other-match", "self"]) {
        assert.equal(action(memberDetails(), `Исключить из результатов: ${id}`), undefined);
    }
    assert.deepEqual(channelNames(render()), ["Zulu"]);
    assert.equal(adapter.join("guild", other.id, preferences.roleId, new Set(Object.keys(preferences.excluded)), new Set()), false);

    action(memberDetails(), "Исключить из результатов: matching").props.onClick();
    assert.match(summary(), /Участники с ролью \(2\).*Исключено:\s*2/);
    assert.match(text(memberDetails()), /Вернуть участников можно в разделе «Исключения»\./);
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
    const currentMembers = () => {
        const currentRow = find(render(), node => hasClass(node, "bomzhikhi-channel") && node.props.key === "current");
        return find(currentRow, node => node.type === "details");
    };
    const memberSummary = () => text(find(currentMembers(), node => node.type === "summary")).trim();

    assert.equal(memberSummary(), "Участники с ролью (0)");
    assert.match(text(currentMembers()), /В канале нет участников с этой ролью\./);
    preferences.roleId = "guild";
    assert.equal(memberSummary(), "Участники с ролью (2)");
    assert.match(text(currentMembers()), /У вас есть эта роль\./);
    assert.ok(action(currentMembers(), "Исключить из результатов: uncached"));
    assert.equal(action(currentMembers(), "Исключить из результатов: self"), undefined);
});

test("the current voice channel appears above results even when absent from the guild voice list", t => {
    const {render} = mountVoiceSearch(t);
    const panel = render();

    assert.ok(currentHeading(panel), "expected the current voice channel section");
    assert.deepEqual(channelNames(panel), ["Zulu", "Alpha"]);
    assert.ok(action(panel, "Исключить из результатов: matching"));
    assert.equal(action(panel, "Подключиться к каналу «Zulu»"), undefined);
});

test("the current voice channel remains available when excluding and restoring its only matching member", t => {
    const {render, voiceCalls} = mountVoiceSearch(t, {includeCurrent: true});
    const excludeMatching = "Исключить из результатов: matching";

    let panel = render();
    assert.equal(action(panel, "Исключить из результатов: another-role"), undefined);
    assert.equal(action(panel, "Исключить из результатов: self"), undefined);
    action(panel, excludeMatching).props.onClick();
    panel = render();
    assert.equal(action(panel, excludeMatching), undefined);
    assert.ok(action(panel, "Вернуть в результаты: matching"));
    action(panel, "Исключить из результатов: other-match").props.onClick();

    panel = render();
    assert.deepEqual(channelNames(panel), ["Zulu"]);
    assert.ok(currentHeading(panel));
    assert.equal(text(find(panel, node => hasClass(node, "bomzhikhi-channel-occupancy"))), "3 из 4");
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
