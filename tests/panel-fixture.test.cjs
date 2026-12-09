const assert = require("node:assert/strict");
const test = require("node:test");
const panel = require("../test-support/panel-fixture.cjs");

test("prepared subjects retain their source, not previous mount globals", () => {
    const source = label => `
        const CHANNEL_SORTS = globalThis;
        const createDiscordAdapter = () => ({});
        const createPanel = () => () => ${JSON.stringify(label)};
    `;
    const subject = {source: source("A"), filename: "fixture-one.js"};
    const make = panel.prepare(subject);
    const first = make({}, {});
    first.sortLabels.marker = true;
    subject.source = source("B");
    const second = make({}, {});
    assert.equal(second.sortLabels.marker, undefined);
    assert.deepEqual([first.render(), second.render(), panel(subject, {}, {}).render()], ["A", "A", "B"]);
    const broken = panel.prepare({source: 'throw Error("fixture failure");', filename: "fixture-error.js"});
    assert.throws(() => broken({}, {}), e => e.message === "fixture failure" && e.stack.includes("fixture-error.js"));
});
