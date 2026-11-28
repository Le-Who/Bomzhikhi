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

function openRolePicker(selectedId) {
    const state = [];
    let cursor = 0;
    const React = {
        createElement: (type, props, ...children) => ({type, props, children}),
        useState(initial) {
            const index = cursor++;
            if (!(index in state)) state[index] = initial;
            return [state[index], value => { state[index] = value; }];
        },
        useMemo: callback => callback(),
        useRef: current => ({current}),
        useEffect() {},
        useLayoutEffect() {}
    };
    const { createDiscordAdapter, createPanel } = vm.runInNewContext(
        fs.readFileSync(filename, "utf8") + "\n({ createDiscordAdapter, createPanel })",
        { module: {}, BdApi: {React} },
        {filename}
    );
    const stores = {
        SelectedGuildStore: {getGuildId: () => "guild"},
        GuildRoleStore: {getSortedRoles: () => roles}
    };
    const api = {Webpack: {getStore: name => stores[name], getByKeys: () => undefined}};
    const Panel = createPanel(api, createDiscordAdapter(api));
    const preferences = {roleId: selectedId, favoriteRoleIds: ["1002"], excluded: {}, excludedCategories: {}};
    function renderChildren(node) {
        if (Array.isArray(node)) return node.map(renderChildren);
        if (node === null || typeof node !== "object") return node;
        if (typeof node.type === "function") return renderChildren(node.type(node.props));
        return { ...node, children: renderChildren(node.children) };
    }
    const render = () => {
        cursor = 0;
        return renderChildren(Panel({guildId: "guild", preferences}));
    };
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
