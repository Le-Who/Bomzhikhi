// Local, trusted checkout sources only. No client, network, React mount, or host credentials.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {performance} = require('node:perf_hooks');
const {load, setup} = require('./visible-rooms.cjs');

const profiles = [
    ['ordinary150', 150, 4, 5], ['ordinary500', 500, 4, 5],
    ['dense500', 500, 4, 1], ['empty500', 500, 0, 5]
];
const modes = ['cold', 'first', 'stable', 'change', 'tail', 'replace'];
const round = x => +x.toFixed(4);
function median(values) {
    const sorted = [...values].sort((a, b) => a - b), n = sorted.length;
    return (sorted[(n-1) >> 1] + sorted[n >> 1]) / 2;
}

function legacyStamp(initial) {
    let saved = JSON.stringify(initial);
    return rows => {
        const next = JSON.stringify(rows);
        if (next === saved) return false;
        saved = next;
        return true;
    };
}

function variants(dirs) {
    const [base, candidate] = dirs.map(dir => {
        const file = path.join(dir, 'Bomzhikhi.plugin.js');
        return {...load(file), text: fs.readFileSync(file, 'utf8')};
    });
    // This intentionally models only the historical ordinary-channel JSON update, not arbitrary versions.
    if (!base.text.includes('let channelProjection = autoRefreshChannels ? JSON.stringify(channelResults) : null;') ||
        !/const next = JSON\.stringify\(results\);\s*if \(next !== channelProjection\) \{\s*captureScroll\(\);\s*channelProjection = next;/.test(base.text))
        throw Error('BASE is not the expected JSON change detector. Review the checkout before comparing it.');
    const start = '    const roomKeys =', end = '    const focusConnected =';
    const left = candidate.text.indexOf(start), right = candidate.text.indexOf(end);
    if (left < 0 || right < left || candidate.text.lastIndexOf(start) !== left || candidate.text.lastIndexOf(end) !== right ||
        !candidate.text.includes('const changedRooms = autoRefreshChannels ? roomChanged(channelResults) : null;') ||
        !candidate.text.includes('if (changedRooms(results))'))
        throw Error('CANDIDATE does not expose the expected roomChanged region/call sites. Review the harness, not the timing.');
    const block = candidate.text.slice(left, right);
    candidate.stamp = vm.compileFunction(block + '\nreturn roomChanged;')();
    candidate.blockSha256 = createHash('sha256').update(block).digest('hex');
    base.stamp = legacyStamp;
    return [base, candidate];
}

function workload(variant, [, n, per, period], timed) {
    const f = setup(n, per, period), adapter = variant.make(f.api);
    const get = () => adapter.getChannels('g', 'r', null, null, {});
    const catalog = f.api.Webpack.getStore('ChannelStore');
    const rooms = Array.from({length:n}, (_, i) => catalog.getChannel('c'+i));
    const tail = n-1-(n-1)%period;
    let flip = false, stamp = variant.stamp(get());
    const now = timed ? () => performance.now() : () => 0;
    function event(mode) {
        if (mode === 'first') stamp = variant.stamp(get()); // Untimed reset for the first comparison.
        if (mode === 'change' || mode === 'tail' || mode === 'replace') {
            flip = !flip;
            if (mode === 'change') rooms[0].name = flip ? 'Новое' : rooms[0].id;
            if (mode === 'tail') rooms[tail].name = flip ? 'Последняя правка' : rooms[tail].id;
            if (mode === 'replace') rooms.forEach((r, i) => { r.name = flip ? 'Обновлено '+i : r.id; });
        }
        const begin = now(), rows = get(), mid = now();
        let changed = false;
        if (mode === 'cold') stamp = variant.stamp(rows);
        else changed = stamp(rows);
        const end = now();
        return timed ? {total:end-begin, stage:end-mid, signal:2*rows.length + Number(changed)} : {rows, changed};
    }
    return {event, expected:f.expected};
}

function check(variant, profile, mode) {
    const {event, expected} = workload(variant, profile, false);
    for (let i = 0; i < 2; i++) {
        const {rows, changed} = event(mode);
        const renames = ['change','tail','replace'].includes(mode);
        assert.equal(changed, renames && expected.length > 0, profile[0]+' '+mode);
        assert.deepEqual(rows, expected.map((r, j) => {
            if (!i && mode === 'replace') return {...r, name:'Обновлено '+r.id.slice(1)};
            if (!i && mode === 'change' && !j) return {...r, name:'Новое'};
            if (!i && mode === 'tail' && j === expected.length-1) return {...r, name:'Последняя правка'};
            return r;
        }), profile[0]+' '+mode+' output');
    }
}

function measure(arms, profile, mode, reverse) {
    const jobs = arms.map(arm => workload(arm, profile, true)), total = [[],[]], stage = [[],[]], raw = [];
    const sinks = [0, 0];
    for (let j = 0; j < 13; j++) {
        const pair = [];
        for (const i of (j + Number(reverse)) % 2 ? [1,0] : [0,1]) {
            const totals = [], stages = [];
            for (let k = 0; k < 3; k++) {
                const sample = jobs[i].event(mode);
                totals.push(sample.total); stages.push(sample.stage);
                // Consume the scalar output outside the timer; do not retain three whole projections.
                sinks[i] = (Math.imul(33, sinks[i]) ^ sample.signal) >>> 0;
            }
            if (j < 3) continue;
            const t = median(totals);
            total[i].push(t); stage[i].push(median(stages));
            pair[i] = round(t);
        }
        if (j >= 3) raw.push(pair);
    }
    assert.equal(sinks[0], sinks[1], profile[0]+' '+mode+' measured outputs diverged');
    // Match the original receipt: medians use timed blocks, paired deltas/wins use displayed rounded pairs.
    return {name:profile[0],mode,total:total.map(v => round(median(v))),stage:stage.map(v => round(median(v))),
        delta:round(median(raw.map(([a,b]) => b-a))),wins:raw.filter(([a,b]) => b<a).length,n:raw.length,raw};
}

const usage = 'Usage: node bench/room-stamp-ab.cjs [--reverse] [--smoke] BASE_CHECKOUT CANDIDATE_CHECKOUT\n' +
    '--smoke runs correctness only on ordinary150, with no timings. See bench/README.md.';
const args = process.argv.slice(2), dirs = args.filter(x => !x.startsWith('-'));
if (args.length === 1 && ['--help','-h'].includes(args[0])) console.log(usage);
else if (dirs.length !== 2 || args.some(x => x.startsWith('-') && !['--smoke','--reverse'].includes(x))) {
    console.error(usage); process.exitCode = 2;
} else {
    const arms = variants(dirs), smoke = args.includes('--smoke'), reverse = args.includes('--reverse');
    const selected = smoke ? profiles.slice(0,1) : profiles;
    for (const profile of selected) for (const mode of modes) for (const arm of arms) check(arm, profile, mode);
    console.log(JSON.stringify({node:process.version,v8:process.versions.v8,platform:process.platform,arch:process.arch,
        sha256:arms.map(a=>a.sha256),stampSha256:arms[1].blockSha256,preflight:'passed',profiles:selected.map(p=>p[0]),modes,smoke,reverse}));
    if (!smoke) for (const profile of selected) for (const mode of modes)
        console.log(JSON.stringify(measure(arms, profile, mode, reverse)));
}
