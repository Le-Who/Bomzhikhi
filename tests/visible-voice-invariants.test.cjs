'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const path = join(__dirname, '..', 'Bomzhikhi.plugin.js');
const make = runInNewContext(readFileSync(path,'utf8') + '\n;createDiscordAdapter', {module:{exports:{}}});
function fixture(action = () => {}, allowed = () => true) {
  const f = {states:{},roles:{},rows:[],channels:new Map(),counts:{},current:null,canView:true,canConnect:true,canMove:false};
  f.voice = {id:'voice',guild_id:'g',type:2,name:'Voice',userLimit:2,parent_id:'cat'};
  f.cat = {id:'cat',guild_id:'g',type:4,name:'Category'};
  f.rows=[f.voice];
  for(const ch of [f.voice,f.cat]) f.channels.set(ch.id,ch);
  const stores={
    SelectedGuildStore:{getGuildId:()=> 'g'}, SelectedChannelStore:{getVoiceChannelId:()=>f.current},
    GuildChannelStore:{getChannels:()=>({VOCAL:f.rows.map(channel=>({channel}))})},
    ChannelStore:{getChannel:id=>f.channels.get(id)},
    GuildRoleMemberCountStore:{getRoleMemberCount:()=>f.counts},
    VoiceStateStore:{getVoiceStatesForChannel:id=>{f.reads++;return f.states;}},
    UserStore:{getCurrentUser:()=>({id:'self'})},
    GuildMemberStore:{getMember:(_,id)=>{f.memberReads++;return {nick:id,roles:f.roles[id]?['r']:[]}}},
    PermissionStore:{can:(perm,ch)=>{const key=String(perm);if(key==='1048576') f.connectReads++;return ({1024:ch.visible===false||!allowed(ch.id)?false:f.canView,1048576:f.canConnect,16777216:f.canMove})[key]}}
  };
  f.reads=0;f.memberReads=0;f.connectReads=0;f.api=make({Webpack:{getStore:name=>stores[name],getByKeys:()=>({handleVoiceConnect(){action('join')},transitionTo(){action('open')}})}});
  return f;
}
const mask=(id,n)=>({userId:id,selfVideo:!!(n&2),selfStream:!!(n&4)});
test('finite-model row selection and aggregate counts; explicit trusted guild mock',()=>{
const f=fixture(); let cases=0;
for(let a=0;a<8;a++) for(let b=0;b<8;b++){
  f.states={a:mask('self',a), b:mask('peer',b)}; f.roles={self:!!(a&1),peer:!!(b&1)};
  for(const role of [null,'r','g']) for(let flags=0;flags<16;flags++) for(const connected of [false,true]) for(const exclude of [false,true]){
    const filters={cameraOnly:!!(flags&1),streamOnly:!!(flags&2),browseOccupied:!!(flags&4),joinableOnly:!!(flags&8)};
    f.current=connected?'voice':null; f.voice.userLimit=0;
    const excluded=new Set(exclude?['self','peer']:['self']); const userIds=['self','peer'];
    const roleOk=id=>role==='g'||(role==='r'&&f.roles[id]);
    const mediaOk=id=>(!filters.cameraOnly||f.states[id==='self'?'a':'b'].selfVideo)&&(!filters.streamOnly||f.states[id==='self'?'a':'b'].selfStream);
    const hits=userIds.filter(id=>(!role||roleOk(id))&&mediaOk(id));
    const matching=role||filters.cameraOnly||filters.streamOnly||(filters.browseOccupied&&!filters.joinableOnly);
    const show=!!(matching||filters.joinableOnly) && (connected?(!(filters.cameraOnly||filters.streamOnly)||hits.length>0):(!matching||hits.includes('peer')&&!exclude));
    const rows=f.api.getChannels('g',role,excluded,new Set(),filters);
    assert.equal(rows.length,Number(show),JSON.stringify({a,b,flags,connected,exclude,role}));
    if(show){const row=rows[0];assert.equal(row.occupantCount,2);assert.equal(row.matchCount,hits.length);
    assert.equal(row.excludedMatchCount,Number(exclude&&hits.includes('peer')));
    assert.equal(row.roleMatchCount,userIds.filter(roleOk).length);assert.equal(row.cameraCount,Number(!!(a&2))+Number(!!(b&2)));assert.equal(row.streamCount,Number(!!(a&4))+Number(!!(b&4)));
    assert.equal(row.connected,connected);assert.equal(row.joinable,!connected);
    const eligible=userIds.filter(id=>id==='self'||!exclude); const ordered=[...eligible.filter(roleOk),...eligible.filter(id=>!roleOk(id))];
    assert.deepEqual(Array.from(row.members,x=>x.id),ordered);}
    cases++;
  }
}assert.equal(cases,12288);
});
test('permission, category, guild gates precede roster reads; conditional joinability capacity',()=>{
const f=fixture();f.states={a:mask('peer',0)};
const read=(guild='g',exclude=new Set())=>f.api.getChannels(guild,null,new Set(),exclude,{joinableOnly:true});
for(const view of [false,null,undefined,0,1]){f.canView=view;assert.equal(read().length,0);assert.equal(f.reads,0);}
f.canView=true;assert.equal(read('other').length,0);assert.equal(read('g',new Set(['cat'])).length,0);assert.equal(f.reads,0);
for(const limit of [0,1,2])for(const connect of [false,true])for(const move of [false,true]){
 f.voice.userLimit=limit; f.canConnect=connect; f.canMove=move; assert.equal(read().length,Number(connect&&(limit!==1||move)));
}
});
test('partial count sort stable, permutation, no mutation; fallback preserves native order',()=>{
const f=fixture();const order=['b','g','a','c'];const roles=Object.freeze(order.map(id=>Object.freeze({id})));
for(const a of [undefined,-1,0,1,2])for(const b of [undefined,-1,0,1,2])for(const c of [undefined,-1,0,1,2]){
 f.counts={a,b,c,g:100};const known=order.filter(id=>id!=='g'&&Number.isSafeInteger(f.counts[id])&&f.counts[id]>=0);
 const oracle=known.length?['g',...[2,1,0].flatMap(x=>order.filter(id=>f.counts[id]===x)),...order.filter(id=>id!=='g'&&!known.includes(id))]:order;
 assert.deepEqual(Array.from(f.api.sortRolesByMembership('g',roles),x=>x.id),oracle);
}assert.deepEqual(roles.map(x=>x.id),order);
});
test('stale visibility projections and duplicate occupant identities',()=>{
const f=fixture();f.voice.userLimit=0;
f.states={a:mask('peer',2),b:mask('peer',4)};const rows=f.api.getChannels('g','g',new Set(),new Set());
assert.equal(rows.length,1);assert.equal(rows[0].occupantCount,1);assert.equal(rows[0].cameraCount,0);assert.equal(rows[0].streamCount,1);
f.canView=false;assert.equal(f.api.keepVisibleChannels('g',rows).length,0);
});

test('duplicate non-current candidates do not duplicate visible rows or accepted roster reads',()=>{
 const f=fixture();const a=f.voice,b={...a,id:'second',name:'Voice'},c={...a,id:'third',name:'Voice'};
 f.states={a:mask('peer',4)};f.rows=[a,b,a,c,b,b,a];f.reads=0;
 const actual=f.api.getChannels('g','g',new Set(),new Set());assert.deepEqual(Array.from(actual,x=>x.id),['voice','second','third']);assert.equal(f.reads,3);
});
test('rejected stale candidate does not suppress an eligible duplicate',()=>{
 const f=fixture();const ok=f.voice;f.states={a:mask('peer',4)};
 for(const stale of [{...ok,visible:false},{...ok,guild_id:'other'},{...ok,type:0},{...ok,parent_id:'skip'},{...ok,userLimit:1}]){
   f.rows=[stale,ok]; const rows=f.api.getChannels('g','g',new Set(),new Set(['skip']),{joinableOnly:true});
   assert.deepEqual(Array.from(rows,x=>[x.id,x.userLimit]),[['voice',2]]);
 }
});
test('current record precedes others; cached denial wins; missing current record uses valid list entry',()=>{
 const f=fixture();f.states={a:mask('peer',4)};f.current='voice';
 const a=f.voice,b={...a,id:'second'},stale={...a,visible:false};f.rows=[b,stale,a];
 const read=()=>Array.from(f.api.getChannels('g','g',new Set(),new Set()),x=>[x.id,x.connected]);
 assert.deepEqual(read(),[['voice',true],['second',false]]);
 f.channels.set('voice',stale);assert.deepEqual(read(),[['second',false]]);
 f.channels.delete('voice');assert.deepEqual(read(),[['voice',true],['second',false]]);
});

test('impossible media profiles skip enrichment only after per-person deduplication',()=>{
 const f=fixture(), filters={cameraOnly:true,streamOnly:true};
 for (const current of [null,'voice']) for (const role of [null,'r']) {
   f.current=current;f.roles={peer:true};
   const read=()=>(f.memberReads=0,f.api.getChannels('g',role,new Set(),null,filters));
   f.states={a:mask('peer',6),b:mask('peer',2),c:mask('other',4)};
   assert.equal(read().length,0);assert.equal(f.memberReads,0);
   f.states.b=mask('peer',6);
   const rows=read();assert.equal(rows.length,1);assert.equal(f.memberReads,2);
   assert.deepEqual(Array.from(rows[0].members,m=>m.id),['peer','other']);
 }
});

test('empty rooms cannot match people; connected rooms and joinable-only mode keep their exceptions',()=>{
 const f=fixture();
 for(const role of [null,'r'])for(let bits=0;bits<16;bits++)for(const connected of [false,true])for(const allowed of [false,true]){
  const camera=Boolean(bits&1),stream=Boolean(bits&2),browse=Boolean(bits&4),join=Boolean(bits&8);
  const match=Boolean(role||camera||stream||(browse&&!join)),active=match||join;
  f.current=connected?'voice':null;f.canConnect=allowed;f.connectReads=0;
  const rows=f.api.getChannels('g',role,null,null,{cameraOnly:camera,streamOnly:stream,browseOccupied:browse,joinableOnly:join});
  assert.equal(rows.length,Number(active&&(connected?!(camera||stream):!match&&join&&allowed)));
  assert.equal(f.connectReads,Number(active&&!connected&&!match),'a room already ruled out by matching need not ask if it can be joined');
 }
 f.current=null;f.canView=false;f.reads=0;
 assert.equal(f.api.getChannels('g','r',null,null,{}).length,0);assert.equal(f.reads,0);
});

test('ordinary results reject unaddressable rooms without looking them up or consuming their state',()=>{
 const f=fixture(), a={...f.voice,id:'A/1'}, b={...f.voice,id:' B '}, hidden={...f.voice,id:'hide',visible:false};
 const bad=[null,undefined,'','  ',3,{}], malformed=bad.map(id=>({...f.voice,id}));
 const lookups=[], cached=f.channels.get.bind(f.channels); f.channels.get=id=>(lookups.push(id),cached(id));
 for(const ch of [a,b,hidden,...malformed]) f.channels.set(ch.id,ch);
 const rows=()=>f.api.getChannels('g',null,null,null,{joinableOnly:true});
 const keys=xs=>Array.from(xs,x=>[x.id,x.connected]);
 for(const selected of bad){
   f.current=selected; f.rows=[a,...malformed,b,hidden]; f.reads=0; lookups.length=0;
   assert.deepEqual(keys(rows()),[['A/1',false],[' B ',false]]);assert.equal(f.reads,2);
   assert.ok(!lookups.some(id=>bad.includes(id)),'no selected or row lookup using a malformed ID');
 }
 f.current=' B ';f.rows=[a,b,b];f.reads=0;const saved=rows();assert.equal(f.reads,2);
 // The exact current key, including spaces, is not the other valid opaque key 'B'.
 const twin={...b,id:'B'};f.channels.set(twin.id,twin);f.rows=[a,twin,b,b];
 assert.deepEqual(keys(rows()),[[' B ',true],['A/1',false],['B',false]]);
 f.current=null;assert.deepEqual(keys(rows()),[['A/1',false],['B',false],[' B ',false]]);
 // A store keyed by the selected ID may transiently return some other room, even one not listed.
 f.current=a.id;f.rows=[b,a];f.channels.set(a.id,twin);
 assert.deepEqual(keys(rows()),[['A/1',true],[' B ',false]]); // use A from the valid listing; never insert the wrong B.
 f.rows=[b];assert.deepEqual(keys(rows()),[[' B ',false]]);
 f.rows=[b,twin,a];assert.deepEqual(keys(rows()),[['A/1',true],[' B ',false],['B',false]]);
 f.current=null;
 assert.deepEqual(keys(saved),[[' B ',true],['A/1',false]]);
 f.channels.set(a.id,{...a,visible:false});lookups.length=0;
 assert.deepEqual(keys(f.api.keepVisibleChannels('g',[...malformed,...saved])),[[' B ',true]]);
 assert.ok(!lookups.some(id=>bad.includes(id)),'a paused malformed row must not trigger an address lookup');
 f.channels.set(b.id,{...b,id:'other'});assert.deepEqual(keys(f.api.keepVisibleChannels('g',saved)),[]);
 f.current=null;f.rows=malformed;f.reads=0;assert.deepEqual(keys(rows()),[]);assert.equal(f.reads,0);
});

test('ordinary presentation remains addressable when a visible room or category label is temporarily malformed',()=>{
 const f=fixture(), a={...f.voice,id:'one1234',name:''}, b={...f.voice,id:'two1234',name:'\u200B'};
 f.rows=[a,b];for(const c of f.rows) f.channels.set(c.id,c);
 const get=()=>f.api.getChannels('g',null,null,null,{joinableOnly:true});
 for(const invalid of [undefined,null,'',' \t','\u200B',{},17n]){
   a.name=f.cat.name=invalid;const rows=get();
   assert.deepEqual(Array.from(rows,x=>[x.id,x.name,x.category]),
     [['one1234','Канал без названия · …e1234',null],['two1234','Канал без названия · …o1234',null]]);
   assert.doesNotThrow(()=>JSON.stringify(rows));assert.equal(a.name,invalid);
 }
 a.name='  🪶 Берёза  ';b.name='Вернулась';f.cat.name='Группа';const before=get();
 assert.deepEqual(Array.from(before,x=>x.name),['  🪶 Берёза  ','Вернулась']);
 f.cat.name={temporary:true};const paused=f.api.keepVisibleChannels('g',before);
 assert.deepEqual(Array.from(paused,x=>[x.name,x.category]),[['  🪶 Берёза  ',null],['Вернулась',null]]);
 f.cat.name='Новая группа';assert.deepEqual(Array.from(f.api.keepVisibleChannels('g',paused),x=>x.category),['Новая группа','Новая группа']);
});

test('ordinary actions require a fresh exact row, irrespective of labels or previous visibility',()=>{
 const denied=new Set(), calls=[], f=fixture(type=>calls.push(type),id=>!denied.has(id));
 const a={...f.voice,id:'a',name:'Одинаковое'}, b={...a,id:'b'};
 const rows=()=>f.api.getChannels('g',null,null,null,{joinableOnly:true}), ids=xs=>Array.from(xs,r=>r.id);
 const act=id=>[f.api.openChannelOnServer('g',id),f.api.join('g',id,null,null,null,{joinableOnly:true})];
 f.rows=[a,b];f.channels.set(a.id,a);f.channels.set(b.id,b);
 const saved=rows();assert.deepEqual(ids(saved),['a','b']);assert.deepEqual(act(a.id),[true,true]);
 for(const scenario of ['removed','denied']){
   f.rows=scenario==='removed'?[b]:[a,b];if(scenario==='denied')denied.add(a.id);
   f.channels.set(a.id,b);f.current=a.id;
   assert.deepEqual(ids(rows()),['b']);assert.deepEqual(ids(f.api.keepVisibleChannels('g',saved)),['b']);
   f.current=null;calls.length=0;const reads=f.reads;
   assert.deepEqual(act(saved[0].id),[false,false]);assert.deepEqual(calls,[]);assert.equal(f.reads,reads);
   assert.deepEqual(act(b.id),[true,true]);assert.deepEqual(calls,['open','join']);
 }
 f.channels.set(a.id,a);calls.length=0;assert.deepEqual(act(a.id),[false,false]);assert.deepEqual(calls,[]);
 denied.clear();assert.deepEqual(act(a.id),[true,true]);assert.deepEqual(calls,['open','join']);
});

test('unnamed ordinary rooms alone, alongside literal names, or after a source update remain selectable by exact ID',()=>{
 const f=fixture(), bare='Канал без названия',a={...f.voice,id:'11000000000000001234',name:null},
 b={...a,id:'22000000000000001234',name:'\u200b'}, native={...a,id:'named',name:'  Канал  без названия  '},
 fake={...a,id:'literal',name:bare+' · …100…1234'}, z={...a,id:'alpha',name:'Яр'}, y={...a,id:'omega',name:'Альфа'};
 const read=(list)=>{f.rows=list;for(const row of list)f.channels.set(row.id,row);
   return Array.from(f.api.getChannels('g',null,null,null,{joinableOnly:true}),r=>[r.id,r.name]);};
 assert.deepEqual(read([a,{...native,visible:false}]),[[a.id,bare]]);
 assert.deepEqual(read([a,native]),[[a.id,bare+' · …1234'],[native.id,native.name]]);
 const pair=read([a,b,native,fake,z,y]), names=new Map(pair);
 assert.deepEqual(pair.map(([id])=>id),[a.id,b.id,native.id,fake.id,z.id,y.id]);
 assert.deepEqual([names.get(native.id),names.get(fake.id),names.get(z.id),names.get(y.id)],[native.name,fake.name,z.name,y.name]);
 assert.equal(names.get(a.id),bare+' · (…100…1234)');
 assert.equal(new Set(pair.map(([,name])=>name.trim().replace(/\s+/g,' '))).size,pair.length);
 for(const row of [a,b]){assert.ok(names.get(row.id).includes('1234'));assert.ok(!names.get(row.id).includes(row.id));
   assert.equal(f.api.openChannelOnServer('g',row.id),true);}
 assert.deepEqual(read([b,y,fake,a,z,native]).map(([id,name])=>name===names.get(id)),Array(6).fill(true));
 const opaque=[{...a,id:'aa'},{...a,id:'(aa)'},{...a,id:'actual',name:bare+' · aa'}];
 const first=new Map(read(opaque));assert.equal(new Set(first.values()).size,3);
 assert.deepEqual(new Map(read([...opaque].reverse())),first);
 a.name=' И́ней ';b.name='Починилось';assert.deepEqual(read([b,a]),[[b.id,b.name],[a.id,a.name]]);
});

test('a visible category returned for a different parent key is never substituted for the room parent',()=>{
 const calls=[], f=fixture(k=>calls.push(k)), a=f.cat, b={...a,id:'sibling'};
 f.current=f.voice.id;
 const read=()=>f.api.getChannels('g',null,null,null,{joinableOnly:true});
 const project=rows=>Array.from(rows,r=>[r.id,r.connected,r.categoryId,r.category]);
 const categories=()=>Array.from(f.api.getCategories('g'),r=>[r.id,r.name]);
 const initial=read();
 assert.deepEqual(project(initial),[[f.voice.id,true,a.id,a.name]]);
 assert.deepEqual(categories(),[[a.id,a.name]]);
 // Both are ordinarily visible. Equality of their names does not make B a valid reply for key A.
 for(const entry of [b,{...b,name:'Other label'},{...b,visible:false},undefined]){
   f.channels.set(a.id,entry);
   assert.deepEqual(project(read()),[[f.voice.id,true,null,null]]);
   assert.deepEqual(project(f.api.keepVisibleChannels('g',initial)),[[f.voice.id,true,null,null]]);
   assert.deepEqual(categories(),[]);
 }
 f.channels.set(a.id,a);
 assert.deepEqual(project(f.api.keepVisibleChannels('g',initial)),project(initial));
 assert.deepEqual(categories(),[[a.id,a.name]]);assert.deepEqual(calls,[]);
});
