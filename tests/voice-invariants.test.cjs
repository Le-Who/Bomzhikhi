const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const test = require("node:test");
const {compileFunction} = require("node:vm");

const filename = join(__dirname, "..", "Bomzhikhi.plugin.js");
const createAdapter = compileFunction(readFileSync(filename, "utf8") +
    "\nreturn createDiscordAdapter;", ["module"], {filename})({});

function setup(voice, {room = {}, members = {}, can = () => true} = {}) {
    const channel = {id: "room", name: "Room", guild_id: "g", type: 2, ...room};
    const stores = {
        SelectedGuildStore: {getGuildId: () => "g"},
        SelectedChannelStore: {getVoiceChannelId: () => null},
        GuildStore: {getGuilds: () => ({g: {id: "g", name: "Guild"}})},
        GuildChannelStore: {getChannels: () => ({VOCAL: [{channel}]})},
        ChannelStore: {getChannel: id => id === "room" ? channel : undefined},
        UserStore: {getCurrentUser: () => ({id: "self"})},
        VoiceStateStore: voice,
        GuildMemberStore: {getMember: (_, id) => members[id]},
        PermissionStore: {can}
    };
    const calls = [];
    const actions = {handleVoiceConnect: () => calls.push("join"), transitionTo: () => calls.push("open")};
    return {channel, calls, adapter: createAdapter({Webpack: {getStore: name => stores[name], getByKeys: () => actions}})};
}

const state = {channelId: "room", userId: "u", discoverable: true};
const hint = new Map([["u", {guildId: "g", channelId: "room"}]]);
const roster = () => ({u: state});

for (const [name, overrides] of Object.entries({
    "global denial overrides the index": {
        getDiscoverableVoiceStateForUser: () => ({...state, discoverable: false}),
        getAllVoiceStates: () => ({g: roster()})
    },
    "guild denial overrides a roster hint": {getDiscoverableVoiceState: () => ({discoverable: false})},
    "another user's global state": {getDiscoverableVoiceStateForUser: () => ({...state, userId: "v"})},
    "another user's roster entry": {getVoiceStatesForChannel: () => ({u: {...state, userId: "v"}})},
    "conflicting array entries": {getVoiceStatesForChannel: () => [state, {...state, discoverable: false}]},
    "conflicting array entries in reverse order": {getVoiceStatesForChannel: () => [{...state, discoverable: false}, state]},
    "unreadable roster": {getVoiceStatesForChannel() { throw Error("offline"); }}
})) {
    test("tracking hides the room and rejects stale buttons for " + name, () => {
        const {adapter, calls} = setup({getVoiceStatesForChannel: roster, ...overrides});
        assert.deepEqual(adapter.getTrackingSnapshot({u: "User"}, hint).entries, [{id: "u", name: "User"}]);
        assert.equal(adapter.openTrackedChannel("u", "g", "room"), false);
        assert.equal(adapter.joinTrackedChannel("u", "g", "room"), false);
        assert.deepEqual(calls, []);
    });
}

test("tracked actions recheck the panel session after reading a fresh location", () => {
    let current = true;
    const {adapter, calls} = setup({getDiscoverableVoiceStateForUser() {
        current = false;
        return state;
    }});
    for (const action of ["openTrackedChannel", "joinTrackedChannel"]) {
        current = true;
        assert.equal(adapter[action]("u", "g", "room", () => current), false);
        assert.equal(current, false);
        assert.equal(adapter[action]("u", "g", "room", () => true), true);
    }
    assert.deepEqual(calls, ["open", "join"]);
});

test("a scan stops searching a covered guild once every user is found, but still checks other guilds", () => {
    const reads = [];
    const guilds = {a: {id: "a", name: "A"}, b: {id: "b", name: "B"}};
    const rooms = ["a1", "a2", "b1", "b2"].map(id => ({id, guild_id: id[0], type: 2}));
    const stores = {
        GuildStore: {getGuilds: () => guilds},
        GuildChannelStore: {getChannels: g => ({VOCAL: rooms.filter(r => r.guild_id === g).map(channel => ({channel}))})},
        ChannelStore: {getChannel: id => rooms.find(r => r.id === id)},
        PermissionStore: {can: () => true},
        VoiceStateStore: {getVoiceStatesForChannel(id) {
            reads.push(id);
            if (id === "b1") return null;
            return id === "a1" ? [{...state, channelId: id}] : {};
        }}
    };
    const adapter = createAdapter({Webpack: {getStore: name => stores[name], getByKeys: () => undefined}});
    const scan = adapter.scanTrackingRosters({u: "User"});
    let step;
    do { step = scan.next(); } while (!step.done);
    assert.deepEqual(step.value.checkedGuilds.map(g => g.id), ["a", "b"]);
    assert.deepEqual(step.value.matches.get("u"), {guildId: "a", channelId: "a1"});
    assert.deepEqual(reads, ["a1", "b1", "b2"]);
});

test("shared limited room is checked once per snapshot and checked again on click", () => {
    let reads = 0;
    let states = {u: state, v: {...state, userId: "v"}};
    const {adapter, calls} = setup({
        getDiscoverableVoiceStateForUser: id => ({...state, userId: id}),
        getVoiceStatesForChannel() { reads++; return states; }
    }, {room: {userLimit: 3}, can: permission => permission !== 1n << 24n});
    const snapshot = () => adapter.getTrackingSnapshot({u: "U", v: "V"}).entries.map(row => row.joinable);
    assert.deepEqual(snapshot(), [true, true]);
    assert.equal(reads, 1);
    states.w = {...state, userId: "w"};
    assert.equal(adapter.joinTrackedChannel("u", "g", "room"), false);
    states = null;
    assert.deepEqual(snapshot(), [false, false]);
    assert.equal(adapter.joinTrackedChannel("u", "g", "room"), false);
    assert.equal(adapter.join("g", "room", null, null, null, {joinableOnly: true}), false);
    assert.deepEqual(calls, []);
});

test("roster hints share one read and count occupants identified only by the roster key", () => {
    let reads = 0;
    const {adapter} = setup({getVoiceStatesForChannel() {
        reads++;
        return {u: state, v: {channelId: "room", discoverable: true}};
    }}, {room: {userLimit: 2}, can: permission => permission !== 1n << 24n});
    const hints = new Map([...hint, ["v", hint.get("u")]]);
    const {entries} = adapter.getTrackingSnapshot({u: "U", v: "V"}, hints);
    assert.deepEqual(entries.map(e => [e.channelId, e.joinable]), [["room", false], ["room", false]]);
    assert.equal(reads, 1);
    assert.equal(adapter.joinTrackedChannel("v", "g", "room"), false);
});

test("paused rows recheck capacity, join permissions and excluded parents without reading new rosters", () => {
    let allowed = true;
    let reads = 0;
    const {adapter, channel} = setup({getVoiceStatesForChannel() { reads++; return roster(); }}, {room: {userLimit: 2},
        can: permission => permission === 1024n || (allowed && permission !== 1n << 24n)});
    const [row] = adapter.getChannels("g", "g");
    const frozen = [{...row, userLimit: 1, joinable: false}];
    assert.deepEqual(adapter.keepVisibleChannels("g", frozen), [row]);
    assert.equal(frozen[0].userLimit, 1);
    allowed = false;
    assert.deepEqual(adapter.keepVisibleChannels("g", frozen, new Set(), true), []);
    assert.equal(adapter.keepVisibleChannels("g", frozen)[0].joinable, false);
    allowed = true;
    channel.parent_id = "hidden";
    assert.deepEqual(adapter.keepVisibleChannels("g", frozen, new Set(["hidden"])), []);
    assert.equal(reads, 1);
});

test("invalid keyed roster values cannot create a match or justify a join", () => {
    const {adapter, calls} = setup({getVoiceStatesForChannel: () => ({
        a: true, b: "oops", c: [], metadata: {}, " ": {channelId: "room"}, empty: {userId: ""}
    })});
    assert.deepEqual(adapter.getChannels("g", "g"), []);
    assert.equal(adapter.join("g", "room", "g"), false);
    assert.deepEqual(calls, []);
});

test("wrong-room states and malformed roles cannot add search matches", () => {
    const {adapter} = setup({getVoiceStatesForChannel: () => [state, {...state, channelId: "old", userId: "v"}]}, {
        members: {u: {roles: {}}, v: {roles: ["r"]}}
    });
    const rows = adapter.getChannels("g", "g");
    assert.deepEqual(rows.map(row => [row.id, row.occupantCount]), [["room", 1]]);
    assert.deepEqual(adapter.getChannels("g", "r"), []);
    assert.equal(adapter.join("g", "room", "r"), false);
});

test("two peers with independent exclusions agree on filter matches, counts and actual join actions", () => {
    const states = {}, members = {};
    const {adapter, calls} = setup({getVoiceStatesForChannel: () => states}, {members});
    for (let bits = 0; bits < 2048; bits++) {
        const excluded = new Set();
        const people = ["u", "v"].map((id, index) => {
            const flags = (bits >> (index * 4)) & 15;
            if (flags & 8) excluded.add(id);
            states[id] = {userId: id, selfVideo: !!(flags & 2), selfStream: !!(flags & 4)};
            members[id] = {roles: flags & 1 ? ["r"] : []};
            return {id, flags};
        });
        const mask = bits >> 8;
        const role = mask & 1 ? "r" : null;
        const filters = {browseOccupied: !role, cameraOnly: !!(mask & 2), streamOnly: !!(mask & 4)};
        const matches = people.filter(p => (p.flags & mask) === mask);
        const visible = matches.some(p => !excluded.has(p.id));
        const rows = adapter.getChannels("g", role, excluded, null, filters);
        assert.equal(rows.length, Number(visible), "search case " + bits);
        assert.equal(adapter.join("g", "room", role, excluded, null, filters), visible, "join case " + bits);
        assert.equal(calls.length, Number(visible));
        calls.length = 0;
        if (!visible) continue;
        const [row] = rows;
        const count = flag => people.filter(p => p.flags & flag).length;
        assert.deepEqual([row.occupantCount, row.roleMatchCount, row.cameraCount, row.streamCount,
            row.matchCount, row.excludedMatchCount], [2, role ? count(1) : 0, count(2), count(4),
            matches.length, matches.filter(p => excluded.has(p.id)).length], "counts case " + bits);
        assert.deepEqual(row.members.map(m => m.id), people.filter(p => !excluded.has(p.id))
            .sort((a, b) => role ? (b.flags & 1) - (a.flags & 1) : 0).map(p => p.id));
    }
});
