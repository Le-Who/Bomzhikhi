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
