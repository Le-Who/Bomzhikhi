// node panel-redraw-ab.cjs <baseline-checkout> <candidate-checkout-or-plugin.js>
// Runs the production Panel + adapter with synthetic, already-visible records. Not a paint benchmark.
"use strict";
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const assert = require("node:assert/strict"), hash = require("node:crypto"), {performance} = require("node:perf_hooks");
const [baseline, candidate] = process.argv.slice(2);
if (!candidate) throw Error("usage: node panel-redraw-ab.cjs <baseline-checkout> <candidate-checkout-or-plugin.js>");
const inputs = [baseline,candidate].map(p=>fs.statSync(p).isDirectory()?path.join(p,"Bomzhikhi.plugin.js"):p);
const sources = inputs.map((p,i)=>{const s=fs.readFileSync(p,"utf8");console.log(i?"candidate":"baseline",hash.createHash("sha256").update(s).digest("hex"),p);return s;});
const suite=fs.readFileSync(path.join(baseline,"tests","role-display.test.cjs"),"utf8");
const start=suite.indexOf("function mountPanel("), end=suite.indexOf("function openRolePicker(",start);
const construction="({type, props, children})", body=suite.slice(start,end);
assert.ok(start>=0 && end>start); assert.equal(body.split(construction).length,2,"createElement test-fixture changed");
// Only instrument the test renderer's creation hook; the two production files are executed unchanged.
const load=new Function("fs","vm","filename","count", body.replace(construction,"(count(type), {type,props,children})")+";return mountPanel;");
function all(t,p,out=[]) {if(Array.isArray(t)){for(const n of t)all(n,p,out);}else if(t&&typeof t==="object"){if(p(t))out.push(t);all(t.children,p,out);}return out;}
const byClass=c=>n=>n.props?.className?.split(" ").includes(c);
const signature=tree=>JSON.stringify(tree,(k,v)=>k==="ref"||typeof v==="function"?undefined:v);
const median=a=>[...a].sort((x,y)=>x-y)[a.length>>1];

function instance(source,C,K) {
    const rooms=Array.from({length:C},(_,i)=>({id:"c"+i,name:"Канал "+i,type:2,guild_id:"guild"}));
    const cats=Array.from({length:K},(_,i)=>({id:"k"+i,name:["Берёза","Берёза".normalize("NFD"),"\u200b","Маяк "+i][i%4],type:4,guild_id:"guild"}));
    const lists={VOCAL:rooms.map(channel=>({channel})),4:cats.map(channel=>({channel}))};
    const rosters=new Map(rooms.map(({id})=>[id,Array.from({length:4},(_,j)=>({userId:id+"u"+j,selfMute:false,selfVideo:j%2===0}))]));
    let elements=0, svg=0, categoryReads=0;const watchers=new Set();
    const mount=load({readFileSync:()=>source},vm,"Bomzhikhi.plugin.js",type=>{elements++;svg+=Number(type==="svg");});
    const stores={SelectedGuildStore:{getGuildId:()=>"guild"},GuildRoleStore:{getSortedRoles:()=>[{id:"guild",name:"@everyone"}]},
        GuildChannelStore:{getChannels:()=>lists},ChannelStore:{getChannel:id=>rooms.find(c=>c.id===id)||cats.find(c=>c.id===id)},
        PermissionStore:{can:()=>true},UserStore:{getCurrentUser:()=>({id:"self"})},GuildMemberStore:{getMember:(_,id)=>({nick:id,roles:["guild"]})},
        VoiceStateStore:{getVoiceStatesForChannel:id=>rosters.get(id),addChangeListener:f=>watchers.add(f),removeChangeListener:f=>watchers.delete(f)}};
    const m=mount(stores,{roleId:C?"guild":null,favoriteRoleIds:[],excluded:{},excludedCategories:{}},undefined,{autoRefreshChannels:true});
    const real=m.adapter.getCategories;m.adapter.getCategories=id=>{categoryReads++;return real(id);};
    let tree=m.render(),outerElement,toggleElement;const clean=m.runEffects();
    const outer = {open:false}, inner = {open:false};
    function draw(){tree=m.render();}
    function toggleOuter(open){
        outer.open=open;
        // Older baselines had no listener on the outer native <details>.
        outerElement.props.onToggle?.({target:outer,currentTarget:outer});
        draw();
    }
    function toggle(open){
        assert.equal(outer.open,true,"the native outer disclosure must be open before toggling its child");
        inner.open=open;
        toggleElement.props.onToggle({target:inner,currentTarget:inner});
        draw();
    }
    function check(open){
        const cards=all(tree,n=>n.props?.["data-channel-id"]).map(n=>n.props["data-channel-id"]);
        assert.deepEqual(cards,rooms.map(r=>r.id));   // numeric Russian collation, no omitted/duplicate rows
        const options=all(tree,byClass("bomzhikhi-category-option"));
        assert.deepEqual(options.map(n=>n.props.title),open?cats.map(c=>"ID: "+c.id):[]);
        [outerElement]=all(tree,byClass("bomzhikhi-filters"));assert.ok(outerElement);
        [toggleElement]=all(tree,byClass("bomzhikhi-category-exclusions"));assert.ok(toggleElement);
        assert.equal(Boolean(outer.open && inner.open),open,"check the native visible disclosure state");
        return signature(tree);
    }
    async function unchanged(){
        assert.ok(watchers.size);const before=[m.stateWrites(),elements,svg];
        for(const cb of watchers)cb();await Promise.resolve();assert.equal(m.flushFrames(),1);
        assert.deepEqual([m.stateWrites(),elements,svg],before);
    }
    return {draw,toggleOuter,toggle,check,unchanged,counts:()=>[elements,svg,categoryReads],stop:()=>clean.forEach(fn=>fn?.())};
}
function measure(label,subjects,action,batch=16,reset=()=>{}) {
    const samples=[[],[]], counts=[[],[]];
    for(let pair=0;pair<20;pair++)for(const j of pair%2?[1,0]:[0,1]){
        const x=subjects[j];reset(x);const a=x.counts(),t=performance.now();
        for(let n=0;n<batch;n++)action(x);
        const ms=(performance.now()-t)/batch, b=x.counts(), delta=b.map((v,i)=>(v-a[i])/batch);
        if(pair>=3){samples[j].push(ms);counts[j].push(delta);}
    }
    for(const cs of counts)for(const c of cs)assert.deepEqual(c,cs[0]); // same amount of actual work in every sample
    const [a,b]=counts.map(cs=>cs[0]);if(a[1] && !b[1])assert.equal(a[0]-b[0],2*a[1],"svg + path eliminated, no other element lost");
    assert.equal(a[2],b[2]);if(label!=="first-open")assert.equal(a[2],0);
    console.log(label, ...samples.map(v=>median(v).toFixed(4)),samples[1].filter((n,i)=>n<samples[0][i]).length+"/17 pairs",
        "elements",a[0],b[0],"svg",a[1],b[1],"categoryReads",a[2],b[2]);
}
(async()=>{
    for(const [c,k] of [[1,0],[16,0],[100,0],[0,0],[0,8],[0,32],[0,100],[16,32]]){
        const pair=sources.map(s=>instance(s,c,k));console.log("rooms/categories",c,k);
        const same=open=>assert.equal(pair[0].check(open),pair[1].check(open),"different ordered accessible output, labels, attributes or SVG");
        try{
            same(false);
            if(c){for(const x of pair)await x.unchanged();same(false);console.log("unchanged store event: 0 state writes / 0 nodes, both");}
            measure("closed",pair,x=>x.draw());
            if(!c||k){
                // Measure the same inner first-open work in both versions, with its ancestor already open.
                for(const x of pair)x.toggleOuter(true);same(false);
                for(const x of pair)x.toggle(true);same(true);for(const x of pair)x.toggle(false);same(false);
                measure("first-open",pair,x=>x.toggle(true),1,x=>x.toggle(false));same(true);
                measure("open-redraw",pair,x=>x.draw());same(true);
                for(const x of pair)x.toggle(false);same(false);
                for(const x of pair)x.toggleOuter(false);same(false);
            }
        } finally{for(const x of pair)x.stop();}
    }
})().catch(e=>{console.error(e);process.exitCode=1;});
