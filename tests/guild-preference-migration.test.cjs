'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// Run the ordinary panel lifecycle with a synchronous local data host. No client, network or updater.
function fixture() {
    const legacy = Object.freeze({alpha: Object.freeze({roleId: 'saved-role', cameraOnly: true})});
    const key = 'guildPreferences', state = {writes: 0, legacyReads: 0, subscriptions: 0, destination: undefined, mode: 'ok'};
    const document = {createElement: () => ({setAttribute() {}, remove() {}})};
    const source = fs.readFileSync(path.join(__dirname, '..', 'Bomzhikhi.plugin.js'), 'utf8');
    const Panel = vm.runInNewContext(source + '\n;BomzhikhiPanel', {document, module: {}});
    const api = {
        DOM: {addStyle() {}, removeStyle() {}},
        Data: {
            load: k => k === key ? state.destination : undefined,
            save(k, value) {
                assert.equal(k, key); state.writes++;
                if (state.mode === 'refuse') return false;
                if (state.mode === 'throw') throw Error('synthetic storage failure');
                state.destination = structuredClone(value);
                if (state.mode === 'committed-then-threw') throw Error('synthetic missing acknowledgement');
            }
        }
    };
    function open() {
        const p = new Panel();
        p.createAdapter = () => ({getGuildId: () => null, subscribeGuild: () => {
            state.subscriptions++; return () => state.subscriptions--;
        }});
        p.loadLegacyPreferences = k => { assert.equal(k, key); state.legacyReads++; return legacy; };
        p.start(api, {});
        assert.equal(state.subscriptions, 1, 'startup reached its normal subscription');
        return p;
    }
    return {state, legacy, open};
}

for (const mode of ['throw', 'refuse', 'committed-then-threw']) {
    test('ordinary guild preferences survive a migration that reports ' + mode, () => {
        const {state, legacy, open} = fixture();
        state.mode = mode;
        const first = open();
        assert.equal(first.getPreferences('alpha').roleId, 'saved-role');
        assert.equal(first.getPreferences('alpha').cameraOnly, true);
        assert.equal(state.writes, 1);
        assert.equal(state.destination === undefined, mode !== 'committed-then-threw');
        first.stop();
        assert.equal(state.subscriptions, 0);
        state.mode = 'ok';
        const second = open();
        assert.equal(second.getPreferences('alpha').roleId, 'saved-role');
        const imports = mode === 'committed-then-threw' ? 1 : 2;
        assert.equal(state.writes, imports);
        assert.equal(state.legacyReads, imports);
        second.stop();
        state.destination.alpha.roleId = 'new-choice';
        const third = open();
        assert.equal(third.getPreferences('alpha').roleId, 'new-choice');
        assert.equal(state.writes, imports);
        assert.equal(state.legacyReads, imports);
        assert.equal(legacy.alpha.roleId, 'saved-role', 'the original is never rewritten or removed');
        third.stop();
    });
}

test('an existing current key is authoritative even for intentionally empty settings', () => {
    for (const saved of [null, [], {}, {alpha:{roleId:'current'}}]) {
        const {state, open} = fixture();
        state.destination = saved;
        const p = open();
        assert.equal(p.getPreferences('alpha').roleId, saved?.alpha?.roleId ?? null);
        assert.equal(state.legacyReads, 0);
        assert.equal(state.writes, 0);
        p.stop();
    }
});
