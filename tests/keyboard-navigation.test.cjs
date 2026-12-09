const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");
const test = require("node:test");

const path = join(__dirname, "..", "Bomzhikhi.plugin.js");
const createPanel = runInNewContext(readFileSync(path, "utf8") + "\ncreatePanel", {module: {}}, {filename: path});

// Render the two real pickers without a host client. Only focus, querySelectorAll,
// and React's basic state/ref semantics matter to this keyboard contract.
function openPicker(kind, query = "", saveRole) {
    let cursor = 0, focus = null;
    const slots = [], selected = [];
    function slot(init) {
        const i = cursor++;
        if (!(i in slots)) slots[i] = init();
        return i;
    }
    const React = {
        createElement: (type, props, ...children) => ({type, props, children}),
        useMemo: f => f(), useEffect() {}, useLayoutEffect() {},
        useRef(value) { return slots[slot(() => ({current: value}))]; },
        useState(value) {
            const i = slot(() => typeof value === "function" ? value() : value);
            return [slots[i], next => { slots[i] = typeof next === "function" ? next(slots[i]) : next; }];
        }
    };
    const choices = ["Alpha", "Beta", "Gamma"].map((name, i) => ({id: String(i + 1), name, unicodeEmoji: ""}));
    const panel = createPanel({React}, {
        getRoles: () => choices, sortRolesByMembership: (_, roles) => roles, getProblem: () => null
    });
    const props = {guildChoices: choices, guildId: "1", favoriteGuildIds: ["3"], onBrowseGuild: id => selected.push(id),
        preferences: {favoriteRoleIds: ["3"], excluded: {}, excludedCategories: {}}, onRole: id => { selected.push(id); return saveRole?.(id); }};
    const render = () => { cursor = 0; return panel(props); };
    function find(node, pred) {
        if (Array.isArray(node)) { for (const child of node) { const found = find(child, pred); if (found) return found; } }
        else if (node?.type) return pred(node) ? node : find(node.children, pred);
    }
    const hasClass = (node, name) => node.props?.className?.split(" ").includes("bomzhikhi-" + name);
    find(render(), node => hasClass(node, kind + "-button")).props.onClick();
    const getPicker = () => find(render(), node => hasClass(node, kind + "-picker"));
    if (query) find(getPicker(), node => node.type === "input").props.onChange({target: {value: query}});
    const picker = getPicker(), field = find(picker, node => node.type === "input");
    const button = label => ({focus() { focus = label; }});
    const search = button("search"), options = [], other = button("favorite");
    find(picker, node => {
        if (hasClass(node, kind + "-option")) {
            const label = kind === "role" ? choices.find(item => node.props.title === "ID: " + item.id).name
                : node.children.at(-1);
            options.push(button(label));
        }
        return false;
    });
    field.props.ref.current = search;
    picker.props.ref.current = {querySelectorAll(selector) {
        assert.equal(selector, ".bomzhikhi-" + kind + "-option");
        return options;
    }};
    const key = (key, target, flags = {}) => {
        let handled = false;
        focus = null;
        picker.props.onKeyDown({key, target, nativeEvent: {}, ...flags, preventDefault() { handled = true; }});
        return [handled, focus];
    };
    return {key, search, options, other, selected, getPicker, find, hasClass};
}

for (const kind of ["role", "guild"]) {
    test(kind + " picker: keyboard focus moves through options but leaves search editing untouched", () => {
        const {key, search, options: [a, b, c], other, selected} = openPicker(kind);
        const ignored = [false, null];
        assert.deepEqual(key("Home", search), ignored);
        assert.deepEqual(key("End", search), ignored);
        assert.deepEqual(key("ArrowDown", search), [true, "Gamma"]);
        assert.deepEqual(key("ArrowUp", search), [true, "Beta"]);
        assert.deepEqual(key("ArrowUp", a), [true, "search"]);
        assert.deepEqual(key("ArrowDown", b), [true, "Beta"]);
        assert.deepEqual(key("ArrowDown", c), [true, "Beta"]);
        assert.deepEqual(key("Home", b), [true, "Gamma"]);
        assert.deepEqual(key("End", b), [true, "Beta"]);
        assert.deepEqual(key("Home", other), ignored);
        assert.deepEqual(key("End", b, {nativeEvent: {isComposing: true}}), ignored);
        assert.deepEqual(key("ArrowDown", search, {defaultPrevented: true}), ignored);
        assert.deepEqual(key("Enter", b), ignored); // native button activation, no double selection
        assert.deepEqual(key("Enter", search), [true, null]);
        assert.deepEqual(selected, ["3"]); // the first visible item, from favorites
        const empty = openPicker(kind, "No matching choice");
        for (const k of ["ArrowDown", "ArrowUp", "Home", "End", "Enter"]) {
            assert.deepEqual(empty.key(k, empty.search), ignored);
        }
        assert.deepEqual(empty.selected, []);
    });
}

test("role choice preserves the filter after a refused save and closes only after a successful retry", () => {
    for (const keypress of [false, true]) for (const ok of [true, undefined]) {
        let outcome = false;
        const h = openPicker("role", "et", () => outcome);
        const choose = () => keypress ? h.key("Enter", h.search) :
            h.find(h.getPicker(), node => h.hasClass(node, "role-option")).props.onClick();
        choose();
        assert.equal(h.find(h.getPicker(), node => node.type === "input")?.props.value, "et");
        assert.deepEqual(h.selected, ["2"]);
        outcome = ok;
        choose();
        assert.equal(h.getPicker(), undefined);
        assert.deepEqual(h.selected, ["2", "2"]);
    }
});
