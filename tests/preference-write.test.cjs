const assert = require("node:assert/strict");
const test = require("node:test");
const Plugin = require("../Bomzhikhi.plugin.js");

function userSession() {
    const disk = new Map(), events = [], messages = [];
    let mode = "legacy", guild = "alpha";
    function open() {
        let props;
        const api = {
            Data: {
                load: key => disk.get(key),
                save(key, value) {
                    events.push(key);
                    if (mode === "throw") throw new Error("synthetic storage refusal");
                    if (mode === "refuse") return false;
                    disk.set(key, structuredClone(value));
                    if (mode === "ack") return true;
                }
            },
            UI: {buildSettingsPanel: panel => panel, showToast: (message, options) => messages.push([message, options.type])},
            React: {createElement: (_, value) => value}
        };
        const plugin = Object.assign(new Plugin(), {
            api, guildId: guild, preferences: disk.get("guildPreferences") ?? {}, Panel() {},
            panelMount: {render(value) { props = value; }},
            adapter: {getGuildId: () => guild, getGuildChoices: () => [{id: guild, name: "Example"}], getCurrentUserId: () => "self"}
        });
        plugin.renderPanel();
        return {plugin, props: () => props};
    }
    return {open, disk, events, messages, mode: value => { mode = value; }, guild: value => { guild = value; }};
}

const entry = {id:"17", name:"Example"};
const actions = [
    ["favorite server", c => c.props().onToggleFavoriteGuild("alpha"), c => c.props().favoriteGuildIds.includes("alpha"), () => {}],
    ["pause updates", c => c.props().onAutoRefreshChannels(false), c => !c.props().autoRefreshChannels, () => {}],
    ["update interval", c => c.props().onChannelRefreshSeconds(12), c => c.props().channelRefreshSeconds === 12, () => {}],
    ["appearance", c => c.plugin.getSettingsPanel().onChange(null, "compactRows", true), c => c.props().compactRows, () => {}],
    ["exclude person", c => c.props().onExclude(entry), c => Object.hasOwn(c.props().preferences.excluded, entry.id), () => {}],
    ["restore person", c => c.props().onRestore(entry.id), c => !Object.hasOwn(c.props().preferences.excluded, entry.id), c => c.props().onExclude(entry)],
    ["exclude category", c => c.props().onSetCategoryExcluded(entry, true), c => Object.hasOwn(c.props().preferences.excludedCategories, entry.id), () => {}],
    ["restore category", c => c.props().onSetCategoryExcluded(entry, false), c => !Object.hasOwn(c.props().preferences.excludedCategories, entry.id), c => c.props().onSetCategoryExcluded(entry, true)]
];
test("ordinary settings and exclusions report one failed write, keep old state, and can retry", () => {
    for (const [label, activate, applied, setup] of actions) for (const fail of ["refuse","throw"]) {
        const s = userSession(), c = s.open(); setup(c);
        assert.equal(applied(c), false, label + ": precondition");
        s.mode(fail);
        const writes = s.events.length;
        assert.equal(activate(c), false, label + ": explicit failure, no uncaught exception");
        assert.equal(s.events.length, writes + 1, "one attempted write");
        assert.equal(applied(c), false, label + ": rejected value cannot affect current panel");
        assert.equal(applied(s.open()), false, label + ": rejected value cannot affect reopened panel");
        assert.equal(s.messages.length, 1);
        assert.equal(s.messages[0][1], "error");
        assert.match(s.messages[0][0], /Не удалось сохранить/);
        assert.doesNotMatch(s.messages[0][0], /synthetic|Error|17/);
        s.mode(fail === "throw" ? "ack" : "legacy"); // undefined is a compatible return from an ordinary host write
        activate(c);
        assert.equal(s.messages.length, 1);
        assert.equal(applied(c), true);
        assert.equal(applied(s.open()), true);
    }
});
test("a stale exclusion control cannot write a former guild, even before its selection notification", () => {
    const s = userSession(), c = s.open();
    const old = c.props();
    s.guild("beta");  // host changed; the selection notification hasn't yet changed plugin.guildId
    old.onSetCategoryExcluded(entry, true);
    old.onExclude(entry);
    assert.deepEqual(s.events, []);
    c.plugin.guildId = "beta";
    c.plugin.renderPanel();
    old.onSetCategoryExcluded(entry, true);
    assert.deepEqual(s.events, []);
    c.props().onSetCategoryExcluded(entry, true);
    assert.deepEqual(Object.keys(s.disk.get("guildPreferences")), ["beta"]);
    assert.equal(s.messages.length, 0);
});
