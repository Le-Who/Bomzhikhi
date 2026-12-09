const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");
const make = runInNewContext(readFileSync(join(__dirname, "..", "Bomzhikhi.plugin.js"), "utf8") + "\ncreateDiscordAdapter", {module: {}, queueMicrotask});
const guild = id => ({id, name: id});
function fixture() {
    const s = {native: null, catalog: {}, enumerations: 0};
    const stores = {SelectedGuildStore: {getGuildId: () => s.native}, GuildStore: {getGuilds: () => s.catalog}};
    s.client = make({Webpack: {getStore: k => stores[k], getByKeys: () => undefined}});
    s.set = entries => {
        s.catalog = new Proxy(entries, {ownKeys(obj) { s.enumerations++; return Reflect.ownKeys(obj); }});
    };
    return s;
}

test("a known current guild needs no catalogue traversal, including manual browsing and returning to DMs", () => {
    const s = fixture(), read = () => s.client.getGuildId();
    s.set({a: guild("a"), b: guild("b")}); s.native = "a";
    assert.equal(read(), "a");
    assert.equal(s.client.browseGuild("b"), true);
    s.enumerations = 0; s.native = null;
    assert.equal(read(), "b");
    s.client.resetBrowsedGuild();
    assert.equal(read(), "a");
    s.native = "b";
    assert.equal(read(), "b");
    assert.equal(s.enumerations, 0);
});
test("a temporarily empty catalog preserves manual selection; a nonempty replacement clears lost selection", () => {
    const s = fixture(), read = () => s.client.getGuildId(), both = {a: guild("a"), b: guild("b")};
    s.set(both); s.native = "a"; assert.equal(read(), "a"); assert.equal(s.client.browseGuild("b"), true);
    for (const empty of [{}, Object.create({a: guild("a")}), Object.defineProperty({}, "a", {value: guild("a")}),
                         {[Symbol("a")]: guild("a")}]) {
        s.set(empty); assert.equal(read(), null);
        s.set(both); assert.equal(read(), "b");
    }
    s.set({a: guild("a"), b: {...guild("b"), unavailable: true}}); assert.equal(read(), "a");
    s.set(both); assert.equal(read(), "a");
    s.catalog = undefined; s.native = "native-before-store"; assert.equal(read(), s.native);
    s.set(Object.assign(Object.create(null), {b: guild("b"), a: guild("a")}));
    s.native = null; assert.equal(read(), "a");
});

test("shared store bursts stay distinct; stopping one subscription cancels its queued delivery only", async () => {
    let name = "First", account = "A", role = "Role";
    const listeners = new Set(), calls = [];
    const store = {
        getGuildId: () => "g", getGuilds: () => ({g: {id: "g", name}}),
        getCurrentUser: () => ({id: account}), getSortedRoles: () => [{id: "r", name: role}],
        addChangeListener: cb => listeners.add(cb), removeChangeListener: cb => listeners.delete(cb)
    };
    const sources = {SelectedGuildStore: store, GuildStore: store, SortedGuildStore: store, GuildRoleStore: store, UserStore: store};
    const adapter = make({Webpack: {getStore: key => sources[key], getByKeys: () => undefined}});
    const notify = (...args) => calls.push(args), burst = () => { for (const cb of listeners) { cb(1); cb(2); } };
    const guildOff = adapter.subscribeGuild(notify), roleOff = adapter.subscribeRoles(notify);
    assert.equal(listeners.size, 3);
    burst(); await Promise.resolve(); assert.deepEqual(calls, []);
    name = "Second"; account = "B"; role = "Next"; burst();
    assert.deepEqual(calls, []); await Promise.resolve(); assert.deepEqual(calls, [[], [], []]);
    calls.length = 0;
    name = "Last"; account = "C"; role = "Final"; burst();
    guildOff(); guildOff(); assert.equal(listeners.size, 1);
    await Promise.resolve(); assert.deepEqual(calls, [[]], "only the role subscription survives");
    role = "Retired"; burst(); roleOff(); assert.equal(listeners.size, 0);
    await Promise.resolve(); assert.deepEqual(calls, [[]]);
});

test("role count ordering keeps equal and unknown roles stable; unusable counts return the original array", () => {
    const reads = [], roles = ["x", "u", "g", "z", "x", "g", "y"].map((id, i) => ({id, i}));
    let values = [undefined, undefined, 9, -1, undefined, 0, "1"];
    const counts = new Proxy({}, {get(_, id) { reads.push(id); return values.shift(); }});
    const adapter = make({Webpack: {getStore: name => name === "GuildRoleMemberCountStore"
        ? {getRoleMemberCount: () => counts} : undefined, getByKeys: () => undefined}});
    assert.equal(adapter.sortRolesByMembership("g", roles), roles);
    reads.length = 0;
    values = [0, null, 0, 5, 5, null, 0];
    const sorted = adapter.sortRolesByMembership("g", roles);
    assert.notEqual(sorted, roles);
    assert.deepEqual(reads, roles.map(r => r.id), "one count read per input role, even for duplicate IDs");
    [2, 5, 0, 3, 4, 6, 1].forEach((source, i) => assert.equal(sorted[i], roles[source]));
});
