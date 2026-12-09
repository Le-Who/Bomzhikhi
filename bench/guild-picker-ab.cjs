// node guild-picker-ab.cjs <baseline-checkout> <candidate-checkout-or-plugin.js>
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");
const {performance} = require("node:perf_hooks");
const [base, target] = process.argv.slice(2);
if (!base || !target) throw Error("Usage: node guild-picker-ab.cjs <baseline-checkout> <candidate-checkout-or-plugin.js>");
const paths = [base, target].map(p => fs.statSync(p).isDirectory() ? path.join(p, "Bomzhikhi.plugin.js") : p);
const sources = paths.map(p => fs.readFileSync(p, "utf8"));
for (let i = 0; i < paths.length; i++)
    console.log(i ? "candidate" : "baseline", crypto.createHash("sha256").update(sources[i]).digest("hex"), paths[i]);
const suite = fs.readFileSync(path.join(base, "tests", "role-display.test.cjs"), "utf8");
const start = suite.indexOf("function mountPanel("), end = suite.indexOf("function openRolePicker(", start);
if (start < 0 || end < 0) throw Error("mountPanel fixture not found");
const fixture = new Function("fs", "vm", "filename", suite.slice(start,end) + ";return mountPanel;");
const pressed = ["с", "се", "сер", "серв", "серве", "сервер", "серве", "серв"];
const median = v => [...v].sort((a,b) => a-b)[v.length >> 1];

function find(node, predicate) {
    if (Array.isArray(node)) {
        for (const child of node) { const hit = find(child, predicate); if (hit) return hit; }
        return;
    }
    if (!node || typeof node !== "object") return;
    return predicate(node) ? node : find(node.children, predicate);
}
function instance(source, n) {
    const guildChoices = Array.from({length:n}, (_,i) => ({
        id: "g"+i, acronym:"G"+i,
        name: ["Се\u200bРвеР ", "Лига ", "Quiet ", "Quiet "][i%4]+i
    }));
    const selected = [];
    const mount = fixture({readFileSync: () => source}, vm, "Bomzhikhi.plugin.js");
    const panel = mount({}, {roleId:null, favoriteRoleIds:[], excluded:{}, excludedCategories:{}}, undefined, {
        guildChoices, favoriteGuildIds:["g4","g8"], onBrowseGuild(id) {selected.push(id);return true;}
    });
    let tree = panel.render();
    const button = () => find(tree, n => n.props?.["aria-label"]?.startsWith("Выбрать сервер"));
    const input = () => find(tree, n => n.props?.["aria-label"] === "Поиск сервера");
    const rerender = () => {tree = panel.render();};
    return {
        rerender, open() {button().props.onClick();rerender();},
        type(q) {input().props.onChange({target:{value:q}});rerender();},
        select() {
            const row = find(tree, n => n.props?.className?.split(" ").includes("bomzhikhi-guild-option"));
            assert.ok(row); row.props.onClick(); rerender();
            assert.equal(selected.at(-1),"g4"); assert.equal(input(),undefined);
        }
    };
}
function report(n, label, a, b) {
    console.log(n, label, median(a).toFixed(4), median(b).toFixed(4),
        b.filter((x,i)=>x<a[i]).length+"/"+a.length, "pairs");
}
for (const n of [20,100,200]) {
    const subjects = sources.map(s=>instance(s,n)), measures = subjects.map(()=>[[],[],[]]);
    for (let repeat=0; repeat<21; repeat++) {
        for (const j of repeat%2 ? [1,0] : [0,1]) {
            const subject=subjects[j], t0=performance.now();
            subject.open(); const t1=performance.now();
            for (const q of pressed) subject.type(q);
            const t2=performance.now();subject.select();const t3=performance.now();
            if(repeat>=4) [t1-t0,t2-t1,t3-t0].forEach((v,i)=>measures[j][i].push(v));
        }
    }
    ["open","eight-keys","open-type-select"].forEach((label,i)=>report(n,label,measures[0][i],measures[1][i]));
    for (const isOpen of [false,true]) {
        if(isOpen) for(const subject of subjects) {subject.open();subject.type("нет такого сервера");}
        const times=[[],[]];
        for(let repeat=0;repeat<20;repeat++) for(const j of repeat%2 ? [1,0] : [0,1]) {
            const t=performance.now();for(let k=0;k<40;k++)subjects[j].rerender();
            if(repeat>=3)times[j].push((performance.now()-t)/40);
        }
        report(n,isOpen?"unchanged-negative":"closed",times[0],times[1]);
    }
}
