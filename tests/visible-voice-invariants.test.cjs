'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const path = join(__dirname, '..', 'Bomzhikhi.plugin.js');
const make = runInNewContext(readFileSync(path,'utf8') + '\n;createDiscordAdapter', {module:{exports:{}}});
function fixture() {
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
    PermissionStore:{can:(perm,ch)=>{const key=String(perm);if(key==='1048576') f.connectReads++;return ({1024:ch.visible===false?false:f.canView,1048576:f.canConnect,16777216:f.canMove})[key]}}
  };
  f.reads=0;f.memberReads=0;f.connectReads=0;f.api=make({Webpack:{getStore:name=>stores[name],getByKeys:()=>({handleVoiceConnect(){}})}});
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
