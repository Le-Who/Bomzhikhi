const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const filename = path.join(__dirname, "..", "Bomzhikhi.plugin.js");
const {createDiscordAdapter, BomzhikhiPanel} = vm.runInNewContext(
    fs.readFileSync(filename, "utf8") + "\n({createDiscordAdapter, BomzhikhiPanel})",
    {module: {}}, {filename}
);

const self = "1152889909363875900";
const target = "1152889909363875901";
const uncached = "1152889909363875902";
const legacy = "1152889909363875903";

function setup(userStore, data) {
    const saved = [];
    const api = {
        Webpack: {getStore: name => name === "UserStore" ? userStore : undefined, getByKeys: () => undefined},
        Data: {save: (key, value) => saved.push({key, value: Object.fromEntries(Object.entries(value))}), ...data}
    };
    const plugin = Object.assign(new BomzhikhiPanel(), {
        api, adapter: createDiscordAdapter(api), panelMount: {}, trackedUsers: {}, renderPanel() {}
    });
    return {plugin, saved, add: query => plugin.trackUserByQuery(query, self)};
}

test("manual tracking saves uncached IDs as strings and accepts Discord mention syntax", () => {
    const {add, saved} = setup({
        getCurrentUser: () => ({id: self}),
        getUser: id => id === target ? {id, globalName: "Former voice member"} : undefined,
        getUsers() { throw Error("ID lookup must not scan the directory"); }
    });
    assert.equal(add(`  ${uncached}  `).name, uncached);
    assert.equal(add(`<@!${target}>`).name, "Former voice member");
    assert.equal(add(`<@${target}>`).status, "duplicate");
    assert.equal(add(self).status, "self");
    for (const query of [1152889909363875901, "18446744073709551616", "00000000000000001", "1234", "<@&1152889909363875901>"]) {
        assert.equal(add(query).status, "invalid");
    }
    assert.deepEqual(saved.at(-1), {key: "trackedUsers", value: {
        [uncached]: uncached, [target]: "Former voice member"
    }});
    assert.equal(saved.length, 2);
});

test("username lookup uses the exact modern username and never a display name or legacy tag", () => {
    const account = {id: target, username: "friend.name", globalName: "Display Name", discriminator: "0"};
    const users = {
        [target]: account,
        [legacy]: {id: legacy, username: "friend.name", globalName: "friend.name", discriminator: "1234"},
        [uncached]: {id: uncached, username: "other", globalName: "friend", discriminator: "0"},
        [self]: {id: self, username: "myself", discriminator: "0"}
    };
    const {add, saved} = setup({getCurrentUser: () => users[self], getUsers: () => users});
    assert.equal(add("@friend").status, "not-found");
    assert.equal(add("@friend.name#1234").status, "invalid");
    assert.equal(add("@friend..name").status, "invalid");
    assert.equal(add("@myself").status, "self");
    users[uncached].username = account.username;
    assert.equal(add("@friend.name").status, "ambiguous");
    users[uncached].username = "other";
    assert.equal(add(" @Friend.Name ").name, "Display Name");
    account.username = "renamed";
    assert.equal(add("@friend.name").status, "not-found");
    assert.equal(add("@renamed").status, "duplicate");
    assert.deepEqual(saved.map(entry => entry.value), [{[target]: "Display Name"}]);
});

test("a numeric @username can use the native exact tag lookup when the local directory getter is absent", () => {
    const {add, saved} = setup({
        getCurrentUser: () => ({id: self}),
        findByTag: username => ({id: target, username, hasUniqueUsername: () => true})
    });
    assert.equal(add(`@${uncached}`).status, "added");
    assert.deepEqual(saved[0].value, {[target]: uncached});
});

test("manual tracking rejects an account switch and storage failure without changing saved tracking", () => {
    let current = self;
    const {plugin, add, saved} = setup({
        getCurrentUser: () => ({id: current}),
        getUsers() {
            current = legacy;
            return {[target]: {id: target, username: "friend", discriminator: "0"}};
        }
    });
    assert.equal(add("@friend").status, "unavailable");
    assert.deepEqual(saved, []);
    assert.deepEqual(plugin.trackedUsers, {});

    const unavailable = setup({getCurrentUser: () => ({id: self})}, {
        save() { throw Error("Preferences are unavailable"); }
    });
    assert.equal(unavailable.add(target).status, "unavailable");
    assert.deepEqual(unavailable.plugin.trackedUsers, {});
});
