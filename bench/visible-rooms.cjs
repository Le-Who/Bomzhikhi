// Run: node visible-rooms.cjs BASE.plugin.js [CANDIDATE.plugin.js]
// Reports read-only local-store projection costs, not Discord/Electron startup or rendering.
'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const hash = x => crypto.createHash('sha256').update(x).digest('hex');
function load(filename) {
    const bytes = fs.readFileSync(filename);
    const module = {exports: {}};
    vm.compileFunction(bytes.toString(), ['module'], {filename})(module);
    const plugin = new module.exports(); // No client startup, network, or platform stores.
    return {sha256: hash(bytes), make: api => plugin.createAdapter(api)};
}
function setup(channels, perChannel, period, occupiedEvery = 1) {
    const members = new Map(), states = new Map(), byId = new Map(), vocal = [];
    const membership = {g: {id: 'g', name: 'G'}};
    const expected = [];
    for (let i = 0; i < channels; ++i) {
        const id = 'c' + i, cat = 'category' + i % 4, ordered = [[], []], group = Object.create(null);
        const room = {type: 2, id, guild_id: 'g', parent_id: cat, name: id};
        byId.set(cat, {type: 4, id: cat, guild_id: 'g', name: cat});
        byId.set(id, room); vocal.push({channel: room}); states.set(id, group);
        let cameras = 0, streams = 0;
        for (let j = 0, count = i % occupiedEvery ? 0 : perChannel; j < count; ++j) {
            const u = 'u'+i+'_'+j;
            const hasRole = period > 0 && i % period === 0 && j % 2 === 0;
            const camera = j % 2 === 0, stream = j % 3 === 1;
            const mute = j % 11 === 0 ? 'server' : null, deaf = j % 7 === 3 ? 'self' : null;
            const nick = j % 3 === 0 ? null : 'Nick ' + u;
            members.set(u,{roles: hasRole ? ['r'] : [], nick});
            group[u] = {userId:u, channelId:id, selfVideo:camera, selfStream:stream, mute:mute==='server', selfDeaf:deaf==='self'};
            cameras += Number(camera); streams += Number(stream);
            ordered[Number(!hasRole)].push({id:u,name:nick ?? 'User '+u,hasRole,self:false,camera,stream,mute,deaf});
        }
        const matches = ordered[0].length;
        if (matches) expected.push({id,name:id,category:cat,categoryId:cat,connected:false,occupantCount:perChannel,
            userLimit:0,joinable:true,roleMatchCount:matches,matchCount:matches,excludedMatchCount:0,
            cameraCount:cameras,streamCount:streams,members:ordered.flat()});
    }
    const reads = {rosters:0,members:0,permissions:0,categories:0,names:0};
    let counted = false;
    const stores = {
        SelectedGuildStore:{getGuildId:()=>'g'}, SelectedChannelStore:{getVoiceChannelId:()=>null},
        GuildStore:{getGuilds:()=>membership}, GuildChannelStore:{getChannels:()=>({VOCAL:vocal})},
        ChannelStore:{getChannel:id=>{if(counted)reads.categories++;return byId.get(id)}},
        GuildMemberStore:{getMember:(_,id)=>{if(counted)reads.members++;return members.get(id)}},
        UserStore:{getCurrentUser:()=>({id:'self'}),getUser:id=>{if(counted)reads.names++;return {username:'User '+id}}},
        VoiceStateStore:{getVoiceStatesForChannel:id=>{if(counted)reads.rosters++;return states.get(id)}},
        PermissionStore:{can:()=>{if(counted)reads.permissions++;return true}}
    };
    return {api:{Webpack:{getStore:k=>stores[k], getByKeys:()=>({handleVoiceConnect(){}})}}, expected,
        count(fn){counted=true;try{fn();return {...reads}}finally{counted=false}}};
}
const median = xs => [...xs].sort((a,b)=>a-b)[xs.length>>1];
const tidy = value => +value.toFixed(5);
let sink=0;
function measure(work, inner) {
    const start = process.hrtime.bigint();
    for(let i=0;i<inner;i++)sink ^= work[i % work.length]().length;
    return Number(process.hrtime.bigint()-start)/1e6/inner;
}
function main(files, scale) {
    assert.ok(files.length===1 || files.length===2, 'Usage: node visible-rooms.cjs [--scale] BASE.plugin.js [CANDIDATE.plugin.js]');
    const variants=files.map(load), blocks=11;
    console.log(JSON.stringify({engine:process.version,v8:process.versions.v8,platform:process.platform,arch:process.arch,
        sha256:variants.map(v=>v.sha256),blocks,orders:'AB/BA alternating',
        first:'first getChannels per fresh adapter; pre-parsed source, JIT warm; setup excluded',
        repeat:'same adapter, public getChannels, unchanged visible snapshot, no React cache'}));
    const cases = scale
        ? [150,250,500].flatMap(n => [['empty',n,0,1],['mostly-empty',n,4,17,8],['dense',n,4,1]])
        : [['empty',256,0,1],['rejected',256,16,0],['normal',32,5,5],['sparse',256,16,41],['dense',256,16,1],['crowded',12,200,1]];
    for (const [scenario,channels,per,period,occupiedEvery = 1] of cases) {
        const f=setup(channels,per,period,occupiedEvery), inner = channels*per>1000 ? 5 : 32;
        const mk = variant => {
            const adapter=variant.make(f.api);
            return () => adapter.getChannels('g','r',null,null,{});
        };
        const hot=variants.map(mk);
        const reads=variants.map((v,i)=>{
            const fresh=setup(channels,per,period,occupiedEvery), a=v.make(fresh.api);
            const counters=fresh.count(()=>assert.deepEqual(a.getChannels('g','r',null,null,{}),fresh.expected));
            assert.deepEqual(hot[i](), f.expected);
            return counters;
        });
        for(let j=0;j<12;j++)for(const fun of hot) {
            const actual = fun();
            if(j === 0 || j === 11) assert.deepEqual(actual, f.expected, "incorrect repeated result: " + scenario);
        }
        for(const mode of ['first','repeat']) {
            const times=variants.map(()=>[]);
            for(let b=0;b<blocks;b++) {
                // Construct all fresh adapters outside the timer; read each one exactly once.
                const work=variants.map((v,i)=>mode==='first'?Array.from({length:inner},()=>mk(v)):[hot[i]]);
                for(let j=0;j<variants.length;j++) {
                    const i=(b+j)%variants.length;
                    times[i].push(measure(work[i], inner));
                }
            }
            const ratios = times.length===2 ? times[0].map((a,j)=>a/times[1][j]) : null;
            console.log(JSON.stringify({scenario,mode,channels,per,occupiedEvery,rows:f.expected.length,inner,
                expectSha256:hash(JSON.stringify(f.expected)),storeReadsPerCall:reads,
                ms:times.map(x=>x.map(tidy)),medianMs:times.map(x=>tidy(median(x))),
                ...(ratios?{pairedRatio:tidy(median(ratios)),candidateWins:ratios.filter(x=>x>1).length}:{})}));
        }
    }
}
module.exports = {load, setup};

function cli(args) {
    const scale = args[0] === '--scale';
    if (scale) args.shift();
    const usage = 'Usage: node visible-rooms.cjs [--scale] BASE.plugin.js [CANDIDATE.plugin.js]\n' +
        'Paths are relative to your current directory or absolute. Trusted plugin files only.\n' +
        'One file: baseline. Two: paired A/B. Output: JSONL on stdout. See README.md.';
    if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
        console.log(usage);
    } else if (!args.length || args.length > 2 || args.some(arg => arg.startsWith('-'))) {
        console.error(usage);
        process.exitCode = 2;
    } else {
        main(args, scale);
    }
}
if (require.main === module) cli(process.argv.slice(2));
