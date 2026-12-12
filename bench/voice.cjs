// node bench/voice.cjs [path-to-baseline-plugin.js]
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {compileFunction} = require("node:vm");

const userIdAt = index => String(100000000000000000n + BigInt(index));

function fixture(filename, rooms, people, watched, task) {
    const source = readFileSync(filename, "utf8");
    const create = compileFunction(source + "\nreturn createDiscordAdapter;", ["module"], {filename})({});
    const channels = {}, rosters = {}, users = {}, tracked = {}, hints = new Map();
    const guilds = {home: {id: "home", name: "Server"}};
    let reads = 0;
    for (let i = 0; i < rooms; i++) {
        const id = "room" + i;
        channels[id] = {id, guild_id: "home", name: id, type: 2, userLimit: 99};
        const roster = rosters[id] = {};
        for (let j = 0; j < people; j++) {
            const userId = userIdAt(i * people + j);
            users[userId] = {nick: "User " + userId, roles: j % 3 ? [] : ["role"]};
            roster[userId] = {userId, channelId: id, discoverable: true, selfVideo: j % 2 === 0};
            if (!i && j < watched) {
                tracked[userId] = users[userId].nick;
                hints.set(userId, {guildId: "home", channelId: id});
            }
        }
    }
    if (watched > people) tracked[userIdAt(rooms * people)] = "Offline";
    const vocal = Object.values(channels).map(channel => ({channel}));
    const stores = {
        SelectedGuildStore: {getGuildId: () => "home"},
        SelectedChannelStore: {getVoiceChannelId: () => null},
        GuildStore: {getGuilds: () => guilds},
        GuildChannelStore: {getChannels: () => ({VOCAL: vocal})},
        ChannelStore: {getChannel: id => channels[id]},
        PermissionStore: {can: permission => permission !== 1n << 24n},
        GuildMemberStore: {getMember: (_, id) => users[id]},
        UserStore: {getCurrentUser: () => ({id: "self"})},
        VoiceStateStore: {
            getDiscoverableVoiceStateForUser: id => task === "hints" ? undefined : rosters.room0[id],
            getVoiceStatesForChannel(id) { reads++; return rosters[id]; }
        }
    };
    const adapter = create({Webpack: {getStore: key => stores[key], getByKeys: () => ({handleVoiceConnect() {}})}});
    return {
        reads: () => reads,
        channels: () => adapter.getChannels("home", "role", null, null, {cameraOnly: true}),
        tracking: () => adapter.getTrackingSnapshot(tracked),
        hints: () => adapter.getTrackingSnapshot(tracked, hints),
        scan() {
            const scan = adapter.scanTrackingRosters(tracked);
            let step;
            do { step = scan.next(); } while (!step.done);
            return {...step.value, matches: [...step.value.matches]};
        }
    };
}

const files = [process.argv[2], join(__dirname, "..", "Bomzhikhi.plugin.js")].filter(Boolean);
for (const [task, rooms, people, watched, iterations] of [
    ["channels", 100, 10, 0, 100],
    ["tracking", 1, 10, 5, 5000],
    ["tracking", 1, 99, 99, 60],
    ["hints", 1, 99, 99, 60],
    ["scan", 100, 10, 10, 500],
    ["scan", 100, 10, 11, 500]
]) {
    const sides = files.map(file => fixture(file, rooms, people, watched, task));
    const expected = sides[0][task]();
    if (task === "channels") assert.ok(expected.length === rooms && expected.every((row, i) =>
        row.id === "room" + i && row.members.length === people && row.matchCount === 2));
    if (task === "tracking" || task === "hints") assert.ok(expected.entries.length === watched &&
        expected.entries.every((entry, i) => entry.id === userIdAt(i) && entry.channelId === "room0" &&
            entry.guildId === "home" && entry.joinable === (people < 99)));
    if (task === "scan") {
        assert.deepEqual(expected.matches, Array.from({length: Math.min(people, watched)},
            (_, i) => [userIdAt(i), {guildId: "home", channelId: "room0"}]));
        assert.deepEqual(expected.checkedGuilds.map(guild => guild.id), ["home"]);
    }
    function batch(side) {
        const before = side.reads();
        let chars = 0, result;
        const start = performance.now();
        for (let i = 0; i < iterations; i++) {
            result = side[task]();
            chars += JSON.stringify(result).length;
        }
        const ms = (performance.now() - start) / iterations;
        assert.deepEqual(result, expected);
        assert.equal(chars, JSON.stringify(expected).length * iterations);
        return {ms, reads: (side.reads() - before) / iterations};
    }
    sides.forEach(batch);
    const samples = Array.from({length: 7}, (_, round) => round % 2
        ? [...sides].reverse().map(batch).reverse() : sides.map(batch));
    console.log(JSON.stringify({task, rooms, people, watched, iterations, samples}));
}
