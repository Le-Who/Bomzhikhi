const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");
const test = require("node:test");
const hookTree = require("../test-support/hook-tree.cjs");

const path = join(__dirname, "..", "Bomzhikhi.plugin.js");
const createPanel = runInNewContext(readFileSync(path, "utf8") + "\ncreatePanel", {module: {}}, {filename: path});

// Render the two real pickers without a host client. Only focus, querySelectorAll,
// and React's basic state/ref semantics matter to this keyboard contract.
function openPicker(kind, query = "", saveRole, names = ["Alpha", "Beta", "Gamma"]) {
    const hooks = hookTree();
    const selected = [];
    let focus = null, closes = 0;
    const choices = names.map((name, i) => ({id: String(i + 1), name, unicodeEmoji: ""}));
    const panel = createPanel({React: hooks.React}, {
        getRoles: () => choices, sortRolesByMembership: (_, roles) => roles, getProblem: () => null
    });
    const props = {onClose: () => closes++, guildChoices: choices, guildId: "1", favoriteGuildIds: ["3"], onBrowseGuild: id => selected.push(id), onToggleFavoriteGuild: () => true,
        preferences: {favoriteRoleIds: ["3"], excluded: {}, excludedCategories: {}}, onRole: id => { selected.push(id); return saveRole?.(id); }};
    const render = () => hooks.render({type: panel, props});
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
            // The focus surrogate below represents this actual rendered option, not an arbitrary focusable node.
            assert.equal(node.type, "button", "picker options support native keyboard activation");
            assert.ok(!node.props.disabled, "an available picker option can receive focus");
            const label = kind === "role" ? find(node, child => hasClass(child, "role-name"))?.children[0]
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
    const escape = (flags = {}) => {
        let consumed = 0;
        find(render(), n => n.props?.role === "dialog").props.onKeyDown({key:"Escape", nativeEvent:{}, ...flags,
            preventDefault() { consumed++; }, stopPropagation() { consumed++; }});
        return consumed;
    };
    return {key, search, options, other, selected, getPicker, find, hasClass, render, escape, closes: () => closes};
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

test("holding Enter is one confirmation even after a failed write; arrows can still repeat", () => {
    const h = openPicker("role", "", () => false);
    assert.deepEqual(h.key("Enter", h.search), [true, null]);
    assert.deepEqual(h.key("Enter", h.search, {repeat: true}), [true, null]);
    const option = Object.assign(h.options[0], {matches: selector => selector === ".bomzhikhi-role-option"});
    assert.deepEqual(h.key("Enter", option, {repeat: true}), [true, null]);
    assert.deepEqual(h.key("Enter", option), [false, null]); // native button activates once, on the first keydown
    assert.deepEqual(h.key("ArrowDown", option, {repeat: true}), [true, "Alpha"]);
    assert.deepEqual(h.selected, ["3"]);
    assert.deepEqual(h.key("Enter", h.search), [true, null]);
    assert.deepEqual(h.selected, ["3", "3"]);
});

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

for (const kind of ["role", "guild"]) {
    test(kind + " picker: a held Escape dismisses one layer, a fresh Escape dismisses the next", () => {
        const h = openPicker(kind);
        assert.equal(h.escape({nativeEvent:{isComposing:true}}), 0);
        assert.ok(h.getPicker());
        assert.equal(h.escape(), 2); assert.equal(h.getPicker(), undefined); assert.equal(h.closes(), 0);
        for(let i=0;i<3;i++) assert.equal(h.escape({repeat:true}), 2); // Never bubble into the host.
        assert.equal(h.closes(), 0);
        assert.equal(h.escape({repeat:false}), 2); assert.equal(h.closes(), 1);
    });
    test(kind + " picker: an IME-owned 229 confirmation/cancel does not choose a row or lose input", () => {
        const h = openPicker(kind, "ёж", undefined, ["Ёж","Ёжик","Лиса"]);
        const processKey = {nativeEvent:{isComposing:false, keyCode:229}};
        assert.deepEqual(h.key("Enter", h.search, processKey), [false,null]);
        assert.equal(h.escape(processKey), 0); assert.ok(h.getPicker()); assert.deepEqual(h.selected, []);
        assert.deepEqual(h.key("Tab",h.search), [false,null]);
        assert.deepEqual(h.key("Enter",h.search,{nativeEvent:{isComposing:false,keyCode:13}}), [true,null]);
        assert.deepEqual(h.selected, ["1"]);
    });
}

test("a retired search callback cannot reopen its picker or alter the other draft", () => {
    for (const kind of ["role", "guild"]) {
        const other = kind === "role" ? "guild" : "role";
        const h = openPicker(kind, "old");
        const control = name => h.find(h.render(), node => h.hasClass(node, name));
        const input = name => h.find(control(name + "-picker"), node => node.type === "input");
        const retired = input(kind).props.onChange;
        control(other + "-button").props.onClick();
        input(other).props.onChange({target: {value: "current"}});
        retired({target: {value: "late"}});
        assert.equal(control(kind + "-picker"), undefined);
        assert.equal(input(other).props.value, "current");
        if (kind === "role") {
            // Reopening the same kind must not reconnect a callback from the retired field.
            control("role-button").props.onClick();
            assert.equal(input("role").props.value, "");
            input("role").props.onChange({target:{value:"fresh"}});
            retired({target:{value:"from the first field"}});
            assert.equal(input("role").props.value, "fresh");
        }
    }
});

test('a catalog error dialog handles Escape as one layer and respects IME and an already consumed key', () => {
    const Plugin = require('../Bomzhikhi.plugin.js'), p = new Plugin();
    let tree, closed = 0;
    p.api = {React:{createElement:(type,props,...children) => ({type,props,children})}};
    p.panelMount = {render: element => { tree=element; }};
    p.launcher = {setAttribute(){}};
    p.catalogFocusGuard = () => () => false;
    p.placeElements = () => {};
    p.closePanel = () => { closed++; };
    p.showCatalogUnavailable();
    const press = opts => {
        let prevented=0, stopped=0;
        tree.props.onKeyDown({key:'Escape', preventDefault(){ prevented++; }, stopPropagation(){ stopped++; }, ...opts});
        return [closed,prevented,stopped];
    };
    assert.deepEqual(press({defaultPrevented:true}),[0,0,0]);
    const innerDialog = {}, panel = {};
    assert.deepEqual(press({target:{closest:()=>innerDialog},currentTarget:panel}),[0,0,0]);
    assert.deepEqual(press({nativeEvent:{isComposing:true}}),[0,0,0]);
    assert.deepEqual(press({nativeEvent:{keyCode:229}}),[0,0,0]);
    assert.deepEqual(press({key:'Tab'}),[0,0,0]);
    assert.deepEqual(press({repeat:true}),[0,1,1]);
    assert.deepEqual(press({}),[1,1,1]);
});

test("a held Enter on a moved guild star cannot undo its first toggle", () => {
    const h = openPicker("guild");
    const star = h.find(h.getPicker(), node => node.props?.["data-guild-favorite-id"] !== undefined);
    assert.ok(star.type === "button" && !star.props.disabled);
    const target = {dataset: {guildFavoriteId: star.props["data-guild-favorite-id"]}};
    assert.deepEqual(h.key("Enter", target), [false, null]); // native first activation
    assert.deepEqual(h.key("Enter", target, {repeat:true}), [true, null]);
    assert.deepEqual(h.key(" ", target, {repeat:true}), [false, null]); // never interfere with Space
    assert.deepEqual(h.key("Enter", target, {repeat:true, nativeEvent:{isComposing:true}}), [false, null]);
});
