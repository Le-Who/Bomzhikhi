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

function mountPanel(stores, preferences, voiceConnect) {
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
        return renderChildren(Panel({guildId: "guild", preferences}));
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
    if (typeof tree !== "object" || tree == null) return undefined;
    if (Array.isArray(tree)) {
        for (const child of tree) {
            const match = find(child, predicate);
            if (match) return match;
        }
        return undefined;
    }
    return predicate(tree) ? tree : find(tree.children, predicate);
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
    const activeUsers = {
        limited: ["matching", "excluded", "another-role", "self"],
        unlimited: ["matching", "another-role"],
        "snake-limit": ["matching"]
    };
    const listeners = new Set();
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        SelectedChannelStore: {getVoiceChannelId: () => "elsewhere"},
        GuildRoleStore: {getSortedRoles: () => roles},
        GuildChannelStore: {getChannels: () => ({VOCAL: [limited, unlimited, snakeLimit].map(channel => ({channel}))})},
        ChannelStore: {getChannel: () => undefined},
        VoiceStateStore: {
            getVoiceStatesForChannel: id => activeUsers[id].map(userId => ({userId})),
            addChangeListener: callback => listeners.add(callback),
            removeChangeListener: callback => listeners.delete(callback)
        },
        GuildMemberStore: {getMember: (_, id) => ({roles: id === "another-role" ? [] : ["1005"]})},
        PermissionStore: {can: permission => permission !== (1n << 24n)},
        UserStore: {getCurrentUser: () => ({id: "self"}), getUser: id => ({username: id})}
    };
    const preferences = {roleId: "1005", favoriteRoleIds: [], excluded: {excluded: "excluded"}, excludedCategories: {}};
    const {adapter, render, runEffects, flushFrames} = mountPanel(stores, preferences, {handleVoiceConnect() {}});
    const cleanup = runEffects();
    t.after(() => cleanup.forEach(callback => callback?.()));
    flushFrames();
    const row = id => find(render(), node => hasClass(node, "bomzhikhi-channel") && node.props.key === id);
    const occupancy = id => text(find(row(id), node => hasClass(node, "bomzhikhi-channel-occupancy")));

    const [result] = adapter.getChannels("guild", "1005", new Set(["excluded"]), new Set());
    assert.deepEqual([result.occupantCount, result.userLimit, result.members.length], [4, 4, 1]);
    assert.equal(occupancy("limited"), "4 из 4");
    assert.match(text(row("limited")), /Вход недоступен/);
    assert.equal(text(find(row("limited"), node => hasClass(node, "bomzhikhi-member-name"))), "matching");
    assert.equal(occupancy("unlimited"), "2 · без лимита");
    assert.equal(occupancy("snake-limit"), "1 из 8");

    activeUsers.limited = activeUsers.limited.filter(id => id !== "another-role");
    for (const notify of listeners) notify();
    await Promise.resolve();
    assert.equal(occupancy("limited"), "4 из 4");
    assert.equal(flushFrames(), 1);
    assert.equal(occupancy("limited"), "3 из 4");
    assert.match(text(row("limited")), /Подключиться/);
});
