const assert = require('node:assert/strict');
const test = require('node:test');
const Plugin = require('../Bomzhikhi.plugin.js');
const expand = 'expandRoleMembersByDefault', compact = 'compactRows';

test('appearance settings preserve order, strict booleans, and save-before-render', () => {
    const plugin = new Plugin(), saved = Object.assign(Object.create(null), {[expand]:true,[compact]:'true'});
    const events = [];
    plugin.api = {Data: {
        load(key) { events.push(['load',key]); return saved[key]; },
        save(key,value) { events.push(['save',key,value]); saved[key] = value; }
    }, UI: {buildSettingsPanel: spec => spec}};
    plugin.getUpdateSettings = undefined; // Optional host extension absent; never invoke the updater.
    plugin.renderPanel = () => events.push(['render',saved[expand],saved[compact]]);
    let {settings,onChange} = plugin.getSettingsPanel();
    assert.deepEqual(events.splice(0),[['load',expand],['load',compact]]);
    assert.deepEqual(settings, [
        {type:'switch',id:expand,name:'Раскрывать участников по умолчанию',value:true},
        {type:'switch',id:compact,name:'Компактные карточки каналов',value:false}
    ]);
    for (const key of [null,'__proto__','toString',new String(compact)]) onChange(null,key,true);
    for (const value of [null,undefined,1,'true',new Boolean(false)]) onChange(null,compact,value);
    assert.deepEqual(events.splice(0),[]);
    plugin.panelMount = null;
    onChange(null,compact,true);
    assert.deepEqual(events.splice(0),[['save',compact,true]]);
    plugin.panelMount = {};
    onChange(null,expand,false);
    onChange(null,expand,false); // Preserve original repeated-save behavior, not an invented no-op.
    assert.deepEqual(events.splice(0),[['save',expand,false],['render',false,true],['save',expand,false],['render',false,true]]);
    assert.deepEqual(settings.map(x=>x.value),[true,false]); // previously returned descriptor never mutated
    assert.deepEqual(plugin.getSettingsPanel().settings.map(x=>x.value),[false,true]);
});

test('unreadable automatic update settings do not block independent controls or invent a value', () => {
    const p = new Plugin(), writes = [];
    let missing = true, checks = 0;
    p.releaseUpdater = {checkNow() { checks++; }};
    p.api = {Data: {load(key) {
        if (key === 'automaticUpdates' && missing) throw Error('synthetic read refusal');
        return false;
    }, save(key, v) { writes.push([key,v]); }}, UI: {buildSettingsPanel: spec => spec}};
    const spec = p.getSettingsPanel();
    assert.ok(spec.settings.find(s => s.id === 'compactRows'));
    assert.equal(spec.settings.find(s => s.id === 'automaticUpdates'), undefined);
    const manual = spec.settings.find(s => s.id === 'checkUpdates');
    assert.equal(manual.disabled, false);
    assert.match(manual.note, /установить/); assert.match(manual.note, /прочитать/); assert.doesNotMatch(manual.note, /synthetic/);
    assert.deepEqual(writes, []); assert.equal(checks, 0);
    spec.onChange(null,'compactRows',true);
    assert.deepEqual(writes,[['compactRows',true]]);
    p.releaseUpdater = undefined;
    assert.equal(p.getSettingsPanel().settings.find(s => s.id === 'checkUpdates').disabled, true);
    missing = false;
    assert.equal(p.getSettingsPanel().settings.find(s => s.id === 'automaticUpdates').value, false);
    assert.deepEqual(writes,[['compactRows',true]]); assert.equal(checks, 0);
});
