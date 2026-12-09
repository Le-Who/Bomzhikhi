const changeSource = require("../test-support/change-source.cjs");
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

test("catalog failure is distinct from a known snapshot; same-data recovery notifies exactly once", async () => {
    const listeners = changeSource();
    let unavailable = false, needsRetry = false, notices = 0;
    const store = {
        getGuilds() { if (unavailable) throw Error("synthetic read refusal"); return {a: guild("a")}; },
        ...listeners.store()
    };
    const adapter = make({Webpack:{getStore:n=>n==="GuildStore"?store:undefined,getByKeys:()=>undefined}});
    const stop = adapter.subscribeGuild(() => { notices++; needsRetry=false; }, () => needsRetry);
    const event = async () => { await listeners.emitThenTick(); };
    await event(); assert.equal(notices,0);
    unavailable=true; await event(); await event(); assert.equal(notices,1);
    unavailable=false; await event(); await event(); assert.equal(notices,2);
    needsRetry=true; await event(); await event(); assert.equal(notices,3,"a refusal first seen from the picker also recovers");
    stop(); await event(); assert.equal(notices,3);
});

test("the first open reads the catalog only after looking up late host stores", () => {
    const Plugin=require("../Bomzhikhi.plugin.js"); let registered=false,props;
    const p=Object.assign(new Plugin(),{guildId:"a", preferences:{}, Panel(){},placeElements(){},
        launcher:{setAttribute(){}},adapter:{refresh(){registered=true},getGuildChoices:()=>registered?[guild("a")]:[]},
        api:{React:{createElement:(component,value)=>value},ReactDOM:{createRoot:()=>({render:value=>{props=value}})},Data:{load(){}}}});
    p.renderPanel();
    assert.deepEqual(props.guildChoices,[guild("a")]);
});

test("an open ordinary picker with a failed catalog offers retry; text, but not rows or stale actions, can survive", () => {
    const Plugin = require("../Bomzhikhi.plugin.js");
    for (const kind of ["guild", "role"]) for (const outcome of ["recover", "other guild", "other account", "close"]) {
        let selected = "a", owner = {}, name = "Before", fail = false, ui, reads = 0, writes = 0;
        const h = (type, props, ...children) => ({type, props, children});
        const mount = {render: tree => { ui = tree; }, unmount: () => { ui = null; }};
        const p = Object.assign(new Plugin(), {guildId:"a", activeView:"channels", preferences:{}, Panel(){}, placeElements(){},
            launcher:{setAttribute(){}, focus(){}}, panelHost:{querySelector:() => ({value:"Сыр", parentElement:{id:`bomzhikhi-${kind}-picker`}})},
            api:{React:{createElement:h}, ReactDOM:{createRoot:() => mount}, Data:{load(){}, save(){writes++;}}},
            adapter:{refresh(){}, resetBrowsedGuild(){}, getRoomSession:() => owner, getCurrentUserId:() => "owned",
                getGuildId(){if (fail) throw Error("test details must be private"); return selected;},
                getGuildChoices(){reads++; return [{id:selected, name}];},
                getGuildSnapshot(){return {guildId:this.getGuildId(), choices:this.getGuildChoices()};}}});
        p.panelGuildScope = {panel:p.panelHost};
        p.renderPanel(); const old = ui.props;
        p.panelGuildScope.readIntervalDraft = () => ({text:"12", skipBlur:true});
        fail = true; p.updateGuild();
        assert.equal(ui.type, "section");
        const [status, retry, close] = ui.children;
        assert.equal(status.props.role, "status"); assert.deepEqual(status.children, ["Список серверов временно недоступен."]);
        assert.deepEqual(retry.children, ["Повторить"]); assert.deepEqual(close.children, ["Закрыть"]);
        retry.props.onClick(); assert.equal(ui.children[1], retry);
        if (outcome === "close") close.props.onClick();
        if (outcome === "other account") owner = {};
        if (outcome === "other guild") selected = "b";
        fail = false; name = "After";
        if (outcome === "close" || outcome === "other account") {
            retry.props.onClick(); assert.equal(ui, null); p.updateGuild(); p.renderPanel();
        } else retry.props.onClick();
        const firstFocus = ui.props.focusOnOpen;
        // Another normal snapshot can replace the scheduled recovery render before its commit.
        p.updateGuild({guildId:selected, choices:[{id:selected, name:"After"}]});
        assert.equal(ui.props.focusOnOpen, firstFocus);
        assert.deepEqual(ui.props.intervalDraft, outcome === "recover" ? {text:"12", skipBlur:true} : undefined);
        assert.deepEqual(ui.props.guildChoices, [{id:selected, name:"After"}]);
        assert.deepEqual(ui.props.searchDraft, outcome === "recover" ? {kind,text:"Сыр"} : null);
        const count = reads; retry.props.onClick(); assert.equal(old.onBrowseGuild("a"), false);
        assert.equal(reads, count); assert.equal(writes, 0);
    }
});

test("a missing guild registry is not a thrown read: native selection supplies no list or room permission", () => {
    const room = {id:"room", type:2, guild_id:"a", name:"Synthetic"};
    const stores = {SelectedGuildStore:{getGuildId:()=>"a"}, UserStore:{getCurrentUser:()=>({id:"A"})},
        GuildChannelStore:{getChannels:()=>({VOCAL:[{channel:room}]})}, ChannelStore:{getChannel:()=>room}};
    const adapter = make({Webpack:{getStore:key=>stores[key], getByKeys:()=>undefined}});
    assert.equal(adapter.getGuildId(), "a"); assert.equal(adapter.getGuildChoices().length, 0);
    assert.equal(adapter.browseGuild("a"), false);
    assert.equal(adapter.getChannels("a", null, {}, {}, {joinableOnly:true}).length, 0);
    assert.equal(adapter.isVisibleSidebarChannel("a", "room"), false);
    stores.GuildStore = {getGuilds:()=>({a:guild("a")})};
    adapter.refresh(); assert.deepEqual(Array.from(adapter.getGuildChoices(), item=>item.id), ["a"]);
    assert.equal(adapter.getChannels("a", null, {}, {}, {joinableOnly:true}).length, 0);
});

test("recovery chooses and lists from one snapshot; an unreadable reply is not a confirmed empty registry", () => {
    let catalog = {a:guild("a"), b:guild("b")}, reads = 0, replace = false;
    const registry = {getGuilds() { reads++; const value = catalog; if (replace) catalog = {a:guild("a")}; return value; }};
    const stores = {GuildStore:registry, SelectedGuildStore:{getGuildId:()=>"a"}};
    const adapter = make({Webpack:{getStore:key=>stores[key], getByKeys:()=>undefined}});
    assert.ok(adapter.browseGuild("b"));
    for (const invalid of [null, undefined, "", false]) {
        catalog = invalid; assert.equal(adapter.getGuildSnapshot(), null);
    }
    catalog = {a:guild("a"), b:{id:"b", unavailable:false}};
    assert.equal(adapter.getGuildSnapshot(), null, "a selected ID absent from the confirmed display list cannot restore a draft");
    for (const empty of [[], {}]) {
        catalog = empty; const snap = adapter.getGuildSnapshot();
        assert.equal(snap.guildId, null); assert.equal(snap.choices.length, 0);
    }
    catalog = {a:guild("a"), b:guild("b")}; replace = true; reads = 0;
    const first = adapter.getGuildSnapshot(), next = adapter.getGuildSnapshot();
    assert.equal(reads, 2);
    assert.equal(first.guildId, "b"); assert.deepEqual(Array.from(first.choices, g=>g.id), ["a","b"]);
    assert.equal(next.guildId, "a"); assert.deepEqual(Array.from(next.choices, g=>g.id), ["a"]);
});

test("one ordinary event publishes one coherent catalog and retains no delivery after stop", async () => {
    let counts=0, nativeReads=0, source, next, notices=0;
    const a={a:guild("a")}, b={b:guild("b")}, events=changeSource(), frames=[];
    source=a;
    const store={getGuilds(){counts++;const value=source;if(next){source=next;next=null;}return value;},
        ...events.store()};
    const api=make({Webpack:{getStore:n=>n==="GuildStore"?store:n==="SelectedGuildStore"?{getGuildId:()=>{nativeReads++;return "a";}}:undefined,
        getByKeys:()=>undefined}});
    const emit=async()=>{await events.emitThenTick()};
    const stop=api.subscribeGuild(()=>{notices++;},undefined,frame=>frames.push(frame&&[frame.guildId,...frame.choices.map(g=>g.id)]));
    counts=nativeReads=0; next=b;
    await emit(); assert.equal(counts,1); assert.equal(nativeReads,1); assert.equal(frames.length,0,"unchanged sample does not mix the next one into its choices");
    await emit(); assert.equal(JSON.stringify(frames),JSON.stringify([["b","b"]]));
    source=null; await emit(); await emit(); assert.equal(frames.at(-1),null);
    source={}; await emit(); assert.equal(JSON.stringify(frames.at(-1)),JSON.stringify([null]));
    source=b; await emit(); assert.equal(JSON.stringify(frames.at(-1)),JSON.stringify(["b","b"]));
    stop(); source=a; await emit(); assert.equal(frames.length,4); assert.equal(notices,0);
});

test("a second outage after a manual recovery is not suppressed by the earlier failed event", async () => {
    let readable=true, showingFailure=false;
    const handlers=changeSource(), deliveries=[], cyclic={};cyclic.self=cyclic;
    const store={getGuilds(){if(!readable)throw Error("unavailable");return {a:{...guild("a"), icon:9n, acronym:cyclic}};},
        ...handlers.store()};
    const adapter=make({Webpack:{getStore:n=>n==="GuildStore"?store:undefined,getByKeys:()=>undefined}});
    const stop=adapter.subscribeGuild(()=>assert.fail("unexpected separate account signal"),()=>showingFailure,snapshot=>{
        showingFailure=!snapshot; deliveries.push(snapshot?.guildId ?? null);
    });
    const event=async()=>{await handlers.emitThenTick()};
    readable=false;await event();await event();
    assert.deepEqual(deliveries,[null]);
    readable=true;const restored=adapter.getGuildSnapshot();showingFailure=false;
    assert.equal(restored.choices[0].name,"a");assert.equal(restored.choices[0].icon,undefined);
    assert.equal(restored.choices[0].acronym,undefined);
    readable=false;await event();await event();
    assert.deepEqual(deliveries,[null,null]);
    readable=true;await event();await event();stop();
    assert.deepEqual(deliveries,[null,null,"a"]);
});

test("a failed catalogue attachment retires exactly its own callbacks, even if the source partially attached", async () => {
    for (const rejected of ["catalog", "account"]) for (const after of [false, true]) {
        const external = () => {}, sets = new Map();
        let notifications = 0, name = "one";
        const source = (tag, methods) => {
            const listeners = new Set([external]);
            sets.set(tag, listeners);
            return {...methods, addChangeListener(callback) {
                if (tag !== rejected || after) { listeners.add(callback); callback(); }
                if (tag === rejected) throw Error("refused " + rejected);
            }, removeChangeListener(callback) { listeners.delete(callback); }};
        };
        const stores = {SelectedGuildStore:source("selected", {getGuildId:()=>"g"}),
            GuildStore:source("catalog", {getGuilds:()=>({g:{id:"g",name}})}),
            UserStore:source("account", {getCurrentUser:()=>({id:"a"})})};
        const a = make({Webpack:{getStore:n=>stores[n],getByKeys:()=>undefined}});
        assert.throws(()=>a.subscribeGuild(()=>notifications++), new RegExp("refused " + rejected));
        name = "two";
        for (const listeners of sets.values()) {
            for (const fn of listeners) fn();
            assert.deepEqual([...listeners],[external]);
        }
        await Promise.resolve();
        assert.equal(notifications,0,"the failed attach may already have queued an update");
    }
});

test("a refusing source cannot leave later independent listeners active after stop", async () => {
    let notifications = 0, retained;
    const normal = new Set(), accounts = new Set(), removals = [];
    const stores = {
        VoiceStateStore:{addChangeListener:f=>{retained=f},removeChangeListener(){removals.push("voice");throw Error("fixture refusal")}},
        SelectedChannelStore:{addChangeListener:f=>normal.add(f),removeChangeListener:f=>normal.delete(f)},
        UserStore:{getCurrentUser:()=>({id:"a"}),addChangeListener:f=>accounts.add(f),removeChangeListener:f=>accounts.delete(f)}
    };
    const a = make({Webpack:{getStore:n=>stores[n],getByKeys:()=>undefined}});
    const stop = a.subscribeChannelRosters(()=>notifications++);
    retained(); stop(); stop(); retained();
    await Promise.resolve();
    assert.deepEqual([notifications,normal.size,accounts.size,removals],[0,0,0,["voice"]]);
});

test("role subscriptions read only their own selected catalogue and clear a retired catalogue once", async t => {
    let active="a",version=0;const reads=[],calls=[],listeners=changeSource();
    const data={SelectedGuildStore:{getGuildId:()=>active},GuildRoleStore:{
        getSortedRoles:id=>{reads.push(id);return [{id:id+"r",name:id+version}]},
        ...listeners.store()}};
    const client=make({Webpack:{getStore:id=>data[id],getByKeys:()=>undefined}});
    const take=()=>[reads.splice(0),calls.splice(0)], fire=()=>listeners.emit();
    const sub=(id,previous)=>{const done=client.subscribeRoles(()=>calls.push(id),previous,id);t.after(done);return done;};
    const known=JSON.stringify(client.getRoles("a"));reads.length=0;
    const offA=sub("a",known),offB=sub("b","[]");assert.deepEqual(take(),[["a"],[]]);
    fire();active="b";await Promise.resolve();assert.deepEqual(take(),[["b"],["a","b"]],"queued change uses delivery-time scope");
    version++;fire();fire();await Promise.resolve();assert.deepEqual(take(),[["b"],["b"]]);
    const offHidden=sub("a",undefined),offNull=sub(null,undefined);assert.deepEqual(take(),[[],[]]);
    active="a";fire();await Promise.resolve();assert.deepEqual(take(),[["a","a"],["a","b","a"]]);
    active="b";fire();active="a";await Promise.resolve();assert.deepEqual(take(),[["a","a"],[]],"unchanged final snapshot emits nothing");
    offA();offB();offHidden();offNull();
    const offFresh=sub("a",undefined);take();version++;fire();offFresh();
    await Promise.resolve();assert.deepEqual(take(),[[],[]],"unmount cancels already queued work");
    sub("a",undefined);assert.deepEqual(take(),[["a"],[]]);version++;fire();await Promise.resolve();assert.deepEqual(take(),[["a"],["a"]]);
});

test("unreadable optional guild decorations preserve ordinary names, neighbours and the subscription fingerprint", async () => {
    const a=guild("a"), b={...guild("b"), icon:null, acronym:"Б"}, catalog={a,b}, source=changeSource();
    const adapter=make({Webpack:{getStore:n=>n==="GuildStore"?{...source.store(),getGuilds:()=>catalog}:undefined,
        getByKeys:()=>undefined}});
    const read=()=>JSON.stringify(adapter.getGuildSnapshot().choices), original=read();
    assert.equal(original,JSON.stringify([a,b]));
    const deliveries=[], stop=adapter.subscribeGuild(()=>{},undefined,s=>deliveries.push(s?.choices.map(x=>x.id).join()??null));
    try {
        for (const key of ["icon","acronym"]) {
            let reads=0;Object.defineProperty(a,key,{configurable:true,get(){reads++;throw Error("unreadable decoration")}});
            assert.equal(read(),original);assert.equal(reads,1);
            await source.emitThenTick();assert.deepEqual(deliveries,[]);delete a[key];
            a[key]=null;await source.emitThenTick();assert.equal(read(),JSON.stringify([a,b]));
            delete a[key];await source.emitThenTick();assert.equal(read(),original);
            assert.deepEqual(deliveries.splice(0),["a,b","a,b"]);
        }
        Object.defineProperty(a,"name",{configurable:true,get(){throw Error("required label")}});
        assert.throws(read,/required label/);await source.emitThenTick();assert.deepEqual(deliveries,[null]);
        delete a.name;a.name="a";await source.emitThenTick();assert.deepEqual(deliveries,[null,"a,b"]);
    } finally { stop(); }
});
