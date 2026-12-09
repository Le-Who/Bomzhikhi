const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");
const make = runInNewContext(readFileSync(join(__dirname, "..", "Bomzhikhi.plugin.js"), "utf8") + "\ncreateDiscordAdapter", {module: {}});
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
