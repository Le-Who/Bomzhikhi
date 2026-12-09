const assert = require("node:assert/strict");
const test = require("node:test");
const Plugin = require("../Bomzhikhi.plugin.js");
const createAdapter = require("node:vm").runInNewContext(
    require("node:fs").readFileSync(require.resolve("../Bomzhikhi.plugin.js"), "utf8") + "\ncreateDiscordAdapter",
    {module: {}});

function userSession() {
    const disk = new Map(), events = [], messages = [];
    let mode = "legacy", guild = "alpha";
    function open() {
        let props;
        const roles = {getSortedRoles: () => [{id:"1001"}, {id:"1002"}]};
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
            api, loadLegacyPreferences: () => undefined, guildId: guild, preferences: disk.get("guildPreferences") ?? {}, trackedUsers: disk.get("trackedUsers") ?? {}, Panel() {},
            panelMount: {render(value) { props = value; }},
            adapter: createAdapter({Webpack: {getByKeys: () => undefined, getStore: name => ({
                SelectedGuildStore: {getGuildId: () => guild}, GuildRoleStore: roles,
                GuildStore: {getGuilds: () => ({[guild]: {id: guild, name: "Example"}})}, UserStore: {getCurrentUser: () => ({id:"self"})}
            })[name]}})
        });
        plugin.renderPanel();
        return {plugin, roles, props: () => props};
    }
    return {open, disk, events, messages, mode: value => { mode = value; }, guild: value => { guild = value; }};
}

const entry = {id:"17", name:"Example"};
const actions = [
    ["add saved name", c => c.props().onTrack(entry), c => Object.hasOwn(c.props().trackedUsers, entry.id), () => {}],
    ["remove saved name", c => c.props().onUntrack(entry.id), c => !Object.hasOwn(c.props().trackedUsers, entry.id), c => c.props().onTrack(entry)],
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

test("named exclusions save and redraw only for a real change; a renamed item keeps its new label", () => {
    for (const kind of ["person", "category"]) {
        const s = userSession(), c = s.open();
        const field = kind === "person" ? "excluded" : "excludedCategories";
        const put = (props, item) => kind === "person" ? props.onExclude(item) : props.onSetCategoryExcluded(item, true);
        const drop = (props, item) => kind === "person" ? props.onRestore(item.id) : props.onSetCategoryExcluded(item, false);
        const read = () => c.props().preferences[field];
        const old = c.props(), renamed = {...entry, name:"Новая метка"};
        let renders = 0; const render = c.plugin.panelMount.render;
        c.plugin.panelMount.render = (...args) => { renders++; return render(...args); };
        put(old, entry); assert.equal(read()[entry.id], entry.name);
        put(old, {...entry});
        s.mode("refuse"); put(old, {...entry}); // repeat a now-stale UI control, not a new save
        assert.deepEqual([s.events.length, renders, s.messages.length], [1,1,0]);
        put(c.props(), renamed); // a genuine rename must attempt storage and keep old label on failure
        assert.equal(read()[entry.id], entry.name);
        assert.deepEqual([s.events.length, renders, s.messages.length], [2,1,1]);
        s.mode("ack"); put(c.props(), renamed); assert.equal(read()[entry.id], renamed.name);
        put(c.props(), {...renamed}); assert.equal(s.open().props().preferences[field][entry.id], renamed.name);
        drop(c.props(), renamed); drop(c.props(), renamed);
        for (const item of [{id:"", name:"bad"}, {id:"   ", name:"bad"}, {id:"23", name:null}]) put(c.props(), item);
        assert.equal(Object.hasOwn(read(),entry.id),false);
        assert.deepEqual([s.events.length, renders, s.messages.length], [4,3,1]);
    }
});

test("duplicate filter notifications stay quiet; selecting a disabled role still re-enables it", () => {
    for (const [field, callback, initial] of [
        ["roleFilterEnabled","onRoleFilter",true], ["cameraOnly","onCameraOnly",false],
        ["streamOnly","onStreamOnly",false], ["joinableOnly","onJoinableOnly",false]
    ]) {
        const s = userSession(), c = s.open(), old = c.props();
        old[callback](initial);  // includes an absent, implicitly default preference
        assert.deepEqual(s.events, []);
        old[callback](!initial); const changed = c.props();
        s.mode("refuse"); old[callback](!initial);
        assert.equal(c.props(), changed, "no redundant render");
        assert.deepEqual([s.events.length,s.messages.length],[1,0]);
        assert.equal(changed[callback](initial), false);
        assert.equal(s.open().props().preferences[field], !initial);
        s.mode("ack"); changed[callback](initial);
        assert.equal(s.open().props().preferences[field], initial);
        assert.deepEqual([s.events.length,s.messages.length],[3,1]);
        s.guild("other"); old[callback](!initial); assert.equal(s.events.length,3);
    }
    const s = userSession(), c = s.open();
    c.props().onRole("1001"); const selected=c.props();
    s.mode("refuse"); selected.onRole("1001");
    assert.equal(c.props(),selected); assert.deepEqual([s.events.length,s.messages.length],[1,0]);
    s.mode("ack"); selected.onRoleFilter(false); c.props().onRole("1001");
    let saved=s.open().props().preferences;
    assert.deepEqual([saved.roleId,saved.roleFilterEnabled],["1001",true]);
    c.props().onRole("1002"); c.props().onRoleFilter(false); c.props().onRole(null);
    saved=s.open().props().preferences;
    assert.deepEqual([saved.roleId,saved.roleFilterEnabled],[null,true]);
    c.props().onRole(null); assert.equal(s.events.length,6);
});

test("a stale picker cannot save a deleted role; a rename retains identity and clearing needs no role", () => {
    const s = userSession(), c = s.open(), roles = [{id:"1001",name:"one"}, {id:"1002",name:"two"}];
    let reads = 0;
    c.roles.getSortedRoles = () => { reads++; return roles; };
    c.props().onRole("1001");
    const shown = c.props(), removed = roles.pop(), before = s.events.length;
    assert.equal(shown.onRole(removed.id), false, "keep the picker open");
    assert.equal(s.events.length, before);
    assert.equal(s.disk.get("guildPreferences").alpha.roleId, "1001");
    removed.name = "renamed";
    roles.push(removed);
    assert.equal(shown.onRole(removed.id), true);
    assert.equal(s.disk.get("guildPreferences").alpha.roleId, "1002");
    roles.length = 0;
    assert.equal(c.plugin.getPreferences("alpha").roleId, "1002", "do not erase an unavailable saved choice");
    for (const accessor of [undefined, () => null, () => { throw Error("synthetic temporary store failure"); }]) {
        c.roles.getSortedRoles = accessor;
        assert.equal(c.props().onRole("1002"), false, "no unverified choice, even when the role source fails");
        assert.equal(c.plugin.getPreferences("alpha").roleId, "1002");
    }
    const beforeReset = reads; assert.equal(c.props().onRole(null), true);
    assert.equal(reads, beforeReset);
    assert.equal(s.disk.get("guildPreferences").alpha.roleId, null);
    assert.deepEqual(s.messages, []);
});

test("a departed panel cannot save ordinary controls, even in the same guild after reopening", () => {
    const invalid = [];
    for (const cause of ["guild", "account", "closed", "reopened"]) {
        const s = userSession(), c = s.open(), p = c.plugin;
        const old = c.props(); let live = old, reads = 0;
        c.roles.getSortedRoles = () => { reads++; return [{id:"1001"},{id:"1002"}]; };
        Object.assign(p.adapter, {refresh(){}, resetBrowsedGuild(){}});
        Object.assign(p, {placeElements(){}, launcher:{setAttribute(){}}});
        p.panelMount.unmount = () => {};
        p.api.ReactDOM = {createRoot: () => ({render(v){live=v;},unmount(){}})};
        if (cause === "guild") s.guild("beta"); // before the selection notification
        if (cause === "account") p.adapter.getCurrentUserId = () => "second";
        if (cause === "closed" || cause === "reopened") p.closePanel(false);
        if (cause === "reopened") p.renderPanel();
        for (const [key, ...args] of [
            ["onRole","1001"], ["onChannelSort","name"], ["onToggleFavorite","1001"],
            ["onCameraOnly",true], ["onExclude",entry], ["onSetCategoryExcluded",entry,true],
            ["onToggleFavoriteGuild","alpha"], ["onAutoRefreshChannels",false], ["onChannelRefreshSeconds",12]
        ]) {
            const before=s.events.length;
            if (old[key](...args) !== false || s.events.length !== before) invalid.push(cause + ":" + key);
        }
        if (reads !== 0) invalid.push(cause + ":read roles");
        if (cause === "reopened") {
            assert.equal(live.onRole("1002"),true,"the new mount can still commit a present role");
            assert.equal(live.onExclude({id:"18",name:"Другая"}),true);
        }
    }
    assert.deepEqual(invalid, []);
});

test("no-op controls avoid unrelated enumeration; writes preserve raw siblings but display stays normalized", () => {
    for (const size of [4,256]) {
        const s = userSession(), c = s.open(), p = c.plugin, control = c.props();
        const names = Object.fromEntries(Array.from({length:size},(_,i)=>["u"+i,"Имя "+i]));
        let scans = 0, reads = 0;
        const raw = {roleId:"1001", roleFilterEnabled:0, cameraOnly:1, favoriteRoleIds:["x","x",null],
            excluded:new Proxy(names, {ownKeys(t){scans++;return Reflect.ownKeys(t);}}), excludedCategories:{c:"До"}};
        p.preferences.alpha = raw; s.disk.set("guildPreferences", {alpha:raw});
        c.roles.getSortedRoles = () => { reads++; return [{id:"1001"}]; };
        control.onRole("1001"); control.onCameraOnly(false); control.onRoleFilter(true);
        assert.equal(reads,1,"unchanged role still revalidates against the role source");
        assert.equal(scans,0,"unchanged scalars did not enumerate unrelated names");
        assert.equal(p.preferences.alpha,raw);
        names.u0="После"; raw.cameraOnly=true; raw.excludedCategories.c="Сейчас"; names.invalid=3; raw.excluded=names; // Make the backing object plain before the fixture clones a successful write.
        s.mode("refuse"); assert.equal(control.onCameraOnly(false),false); assert.equal(p.preferences.alpha,raw);
        s.mode("ack"); assert.equal(control.onCameraOnly(false),true);
        const saved=s.disk.get("guildPreferences").alpha;
        assert.deepEqual([saved.cameraOnly,saved.excluded.u0,saved.excludedCategories.c,saved.favoriteRoleIds],[false,"После","Сейчас",["x","x",null]]);
        assert.equal(saved.excluded.invalid,3,"a camera write is not a migration");
        assert.deepEqual(c.props().preferences.favoriteRoleIds,["x"]);
        assert.equal(Object.hasOwn(c.props().preferences.excluded,"invalid"),false,"unknown values are still hidden from the UI");
        assert.deepEqual([s.events.length,s.messages.length],[2,1]);
    }
});

test("the selectable role is verified afresh without building unrelated presentation data", () => {
    const session = userSession(), c = session.open(), a = c.plugin.adapter;
    let labels = 0, fallback = 0;
    const role = id => ({id, get name() { labels++; return "Название"; }});
    const list = {one:role("1001"), two:null, three:role("1002"), four:role("1002"), wrong:role(23)};
    c.roles.getSortedRoles = () => list;
    c.roles.getRolesSnapshot = () => { fallback++; return {eight:role("1008")}; };
    assert.equal(c.props().onRole("1002"), true);
    assert.equal(labels, 0, "checking a current ID does not project names/icons/emoji");
    assert.equal(fallback, 0);
    assert.equal(a.hasRole("beta", "1001"), false);
    assert.equal(a.hasRole("alpha", 23), false);
    assert.equal(a.hasRole("alpha", "23"), false);
    delete list.three;
    assert.equal(a.hasRole("alpha", "1002"), true, "the other entry with this ID remains");
    delete list.four;
    assert.equal(c.props().onRole("1002"), false);
    c.roles.getSortedRoles = () => []; // An authoritative empty list must not fall back.
    assert.deepEqual(Array.from(a.getRoles("alpha", null)), []);
    assert.equal(a.hasRole("alpha", "1008"), false);
    assert.equal(fallback, 0);
    c.roles.getSortedRoles = () => null; // Try exactly the same native fallback as the picker.
    assert.equal(a.hasRole("alpha", "1008"), true);
    assert.deepEqual(Array.from(a.getRoles("alpha", null), r => r.id), ["1008"]);
    assert.equal(fallback, 2);
    c.roles.getRolesSnapshot = () => undefined;
    assert.equal(a.getRoles("alpha", null), null);
    assert.deepEqual(Array.from(a.getRoles("alpha")), []);
    assert.equal(a.hasRole("alpha", "1008"), false);
    c.roles.getSortedRoles = () => {throw Error("synthetic read failed");};
    assert.equal(c.props().onRole("1001"), false);
    assert.throws(() => a.getRoles("alpha", null), /synthetic read failed/);
    c.roles.getSortedRoles = () => {session.guild("beta"); return list;};
    assert.equal(c.props().onRole("1001"), false, "selection changed inside the store read");
    assert.equal(session.events.length, 1);
    assert.equal(session.disk.get("guildPreferences").alpha.roleId, "1002");
    assert.deepEqual(session.messages, []);
});

test("retired panel controls do not affect a replacement window or a later visit to the same guild", () => {
    const s = userSession(), c = s.open(), p = c.plugin, effects = [];
    p.placeElements = () => {};
    p.closePanel = () => effects.push("close");
    p.openSettings = () => effects.push("settings");
    p.revealSidebar = guild => { effects.push("reveal:" + guild); };
    p.activeView = "channels";
    p.renderPanel();
    const original = c.props();
    p.panelMount = {...p.panelMount};
    p.renderPanel();
    original.onClose();
    original.onOpenSettings({});
    original.onViewChange("tracked");
    original.onRevealSidebar("channel", "old path", "alpha");
    assert.equal(original.onBrowseGuild("alpha"), false);
    assert.deepEqual(effects, []);
    assert.equal(p.activeView, "channels");
    const firstVisit = c.props();
    s.guild("beta"); p.updateGuild();
    firstVisit.onRevealSidebar("channel", "original path", "beta"); // navigation completed in the same window
    s.guild("alpha"); p.updateGuild();
    firstVisit.onClose(); firstVisit.onOpenSettings({});
    assert.deepEqual(effects, ["reveal:beta"]);
    c.props().onOpenSettings({}); c.props().onClose();
    assert.deepEqual(effects, ["reveal:beta", "settings", "close"]);
});

test("a stale visible filter updates from storage without writing back another guild", () => {
    const s = userSession(), c = s.open(), key = "guildPreferences";
    const configured = {alpha:{cameraOnly:true, streamOnly:true, future:{opaque:1}}, beta:{future:[2]}};
    s.disk.set(key, configured);
    assert.equal(c.props().preferences.cameraOnly, false);
    c.props().onCameraOnly(true);
    assert.equal(c.props().preferences.cameraOnly, true);
    assert.equal(c.props().preferences.streamOnly, true);
    assert.deepEqual(s.events, [], "the desired flag was already saved");
    const old = c.props();
    s.disk.set(key, {alpha:{cameraOnly:false, future:{opaque:9}}, beta:{future:[3]}, gamma:{key:"new"}});
    old.onCameraOnly(true);  // an explicit value that previously matched the display but now differs on disk
    assert.deepEqual(s.disk.get(key), {alpha:{cameraOnly:true, future:{opaque:9}}, beta:{future:[3]}, gamma:{key:"new"}});
    const original = s.disk.get(key); let switchOnRead = true;
    c.plugin.api.Data.loadForUpdate = k => {
        if (switchOnRead && k === key) { switchOnRead=false; s.guild("elsewhere"); }
        return s.disk.get(k);
    };
    assert.equal(c.props().onCameraOnly(false), false);
    assert.equal(s.disk.get(key), original, "an inactive selected server cannot write after a reentrant read");
});

test("a refused read never replaces a guild document and retries from storage, not screen defaults", () => {
    const s = userSession(), c = s.open(), key = "guildPreferences";
    const doc = {alpha:{future:"keep"}, beta:{keep:true}};
    let reads = 0, mode = "error";
    s.disk.set(key,doc);
    c.plugin.api.Data.loadForUpdate = k => {
        if (k !== key) return s.disk.get(k);
        reads++;
        if (mode === "error") throw Error("synthetic read failed");
        return mode === "unknown" ? [123] : s.disk.get(k);
    };
    for (mode of ["error","unknown"]) {
        assert.equal(c.props().onCameraOnly(true),false);
        assert.deepEqual(s.events,[]);
        assert.equal(s.disk.get(key),doc);
        assert.equal(c.props().preferences.cameraOnly,false);
    }
    assert.equal(reads,2);
    assert.equal(s.messages.length,2);
    assert.ok(s.messages.every(([message,type]) => type==="error" && !/synthetic|123|error/i.test(message)));
    mode="ok";s.mode("refuse");
    assert.equal(c.props().onCameraOnly(true),false);assert.equal(s.disk.get(key),doc);
    s.mode("ack");c.props().onCameraOnly(true);
    assert.deepEqual(s.disk.get(key),{alpha:{future:"keep",cameraOnly:true},beta:{keep:true}});
    c.plugin.guildId=null;const before=reads;
    assert.equal(c.props().onCameraOnly(false),false);
    assert.equal(reads,before,"retired guild must not make even the strict read");
});

test("role stars follow the displayed intent and edits never discard unknown neighboring records", () => {
    const s=userSession(),c=s.open(),key="guildPreferences",old=c.props();
    s.disk.set(key,{alpha:{favoriteRoleIds:["new-role",77],excludedCategories:{future:{version:3}}}});
    old.onToggleFavorite("new-role"); // Screen originally showed this role without a star.
    assert.deepEqual(s.events,[]);
    assert.deepEqual(c.props().preferences.favoriteRoleIds,["new-role"]);
    c.props().onToggleFavorite("new-role");
    c.props().onSetCategoryExcluded({id:"known",name:"A"},true);
    assert.deepEqual(s.disk.get(key),{alpha:{favoriteRoleIds:[77],excludedCategories:{future:{version:3},known:"A"}}});
    const doc={alpha:{excludedCategories:["unrecognized"]},beta:{keep:true}};s.disk.set(key,doc);
    assert.equal(c.props().onSetCategoryExcluded({id:"known",name:"B"},true),false);
    assert.equal(s.disk.get(key),doc);
});

test("an unavailable presentation preference cannot block opening, write defaults, or turn on uncertain refresh", () => {
    const keys = ["compactRows", "expandRoleMembersByDefault", "autoRefreshChannels", "channelRefreshSeconds"];
    for (const key of keys) for (const originalAuto of [false, true]) {
        const s = userSession();
        for (const [k, value] of Object.entries({compactRows:true, expandRoleMembersByDefault:true,
            autoRefreshChannels:originalAuto, channelRefreshSeconds:12})) s.disk.set(k, value);
        const c = s.open(), data = c.plugin.api.Data, read = data.load;
        data.load = k => { if (k === key) throw Error("unavailable"); return read(k); };
        c.plugin.renderPanel(); // An existing mount can also redraw while a setting is unreadable.
        const unknownRefresh = key === "autoRefreshChannels" || key === "channelRefreshSeconds";
        assert.equal(c.props().autoRefreshChannels, unknownRefresh ? false : originalAuto);
        assert.equal(c.props().channelRefreshSeconds, key === "channelRefreshSeconds" ? null : 12);
        assert.equal(c.props().compactRows, key !== "compactRows");
        assert.equal(c.props().expandRoleMembersByDefault, key !== "expandRoleMembersByDefault");
        assert.deepEqual(s.events, [], "unreadable data was never replaced by a default");
        if (key === "channelRefreshSeconds") {
            s.mode("refuse");
            assert.equal(c.props().onChannelRefreshSeconds(0), false, "unknown is not a confirmed zero");
            assert.equal(s.disk.get(key), 12);
            assert.equal(s.messages.length, 1);
        }
        data.load = read;
        const again = s.open().props();
        assert.equal(again.autoRefreshChannels, originalAuto);
        assert.equal(again.channelRefreshSeconds, 12);
        assert.equal(again.compactRows, true);
        assert.equal(again.expandRoleMembersByDefault, true);
    }
    const missing = userSession().open().props();
    assert.equal(missing.autoRefreshChannels, true);
    assert.equal(missing.channelRefreshSeconds, 0);
});

test("malformed refresh policy stays paused until the user repairs the specific preference", () => {
    for (const [flag, interval, afterRepair] of [[true, -1, true], [false, "5", false], ["false", null, false]]) {
        const s = userSession();
        s.disk.set("autoRefreshChannels", flag);
        s.disk.set("channelRefreshSeconds", interval);
        const c = s.open();
        assert.equal(c.props().autoRefreshChannels, false);
        assert.equal(c.props().channelRefreshSeconds, null, "unknown is not a confirmed immediate interval");
        assert.deepEqual(s.events, []);
        s.mode("refuse");
        assert.equal(c.props().onChannelRefreshSeconds(0), false);
        assert.equal(s.disk.get("channelRefreshSeconds"), interval);
        assert.equal(c.props().channelRefreshSeconds, null);
        s.mode("ack");
        c.props().onChannelRefreshSeconds(0);
        assert.equal(s.disk.get("channelRefreshSeconds"), 0);
        assert.equal(s.disk.get("autoRefreshChannels"), flag, "repairing the interval does not change the flag");
        assert.equal(c.props().autoRefreshChannels, afterRepair);
        assert.equal(c.props().channelRefreshSeconds, 0);
    }
});

test("a temporarily unavailable settings service does not hide the ordinary panel or overwrite its flags", () => {
    const session = userSession(), {plugin, props} = session.open(), data = plugin.api.Data;
    session.disk.set("compactRows", true);
    session.disk.set("autoRefreshChannels", false);
    plugin.getUpdateSettings = undefined; // This check is independent of the optional release controls.
    let refused = true;
    Object.defineProperty(plugin.api, "Data", {get() {
        if (refused) throw Error("temporary settings service failure");
        return data;
    }});
    const compact = () => plugin.getSettingsPanel().settings.find(setting => setting.id === "compactRows").value;
    plugin.renderPanel();
    assert.deepEqual([compact(), props().compactRows, props().autoRefreshChannels, props().channelRefreshSeconds],
        [false, false, false, null]);
    refused = false;
    plugin.renderPanel();
    assert.deepEqual([compact(), props().compactRows, props().autoRefreshChannels, props().channelRefreshSeconds],
        [true, true, false, 0]);
    assert.deepEqual(session.events, []);
});
