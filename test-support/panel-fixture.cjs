// Synthetic React hooks and already-visible local stores; never starts the host plugin.
const vm = require("node:vm");
const hookTree = require("./hook-tree.cjs");

const entry = "\n({ createDiscordAdapter, createPanel, CHANNEL_SORTS })";
const defaultFilename = "Bomzhikhi.plugin.js";

module.exports = mountPanel.bind(null, null); // Existing cold benchmark path.
module.exports.prepare = ({source, filename = defaultFilename, createElement}) =>
    mountPanel.bind(null, new vm.Script(source + entry, {filename}), {createElement});

function mountPanel(
    script, {source, filename = defaultFilename, createElement = (type, props, ...children) => ({type, props, children})},
    stores, preferences, voiceConnect, handlers = {}, getByStrings
) {
    const hooks = hookTree({createElement});
    const frames = new Map();
    const timers = new Map();
    let time = 0;
    let nextTimer = 0;
    let nextFrame = 0;
    const window = {
        performance: {now: () => time},
        requestAnimationFrame(callback) {
            frames.set(++nextFrame, callback);
            return nextFrame;
        },
        cancelAnimationFrame: id => frames.delete(id),
        setTimeout(callback, delay) {
            timers.set(++nextTimer, {callback, due: time + delay});
            return nextTimer;
        },
        clearTimeout: id => timers.delete(id)
    };
    const sandbox = {module: {}, window, queueMicrotask};
    const {createDiscordAdapter, createPanel, CHANNEL_SORTS} = script ? script.runInNewContext(sandbox)
        : vm.runInNewContext(source + entry, sandbox, {filename});
    const api = {React:hooks.React, Webpack: {getStore: name => stores[name], getByKeys: () => voiceConnect, getByStrings}};
    const adapter = createDiscordAdapter(api);
    const Panel = createPanel(api, adapter);
    const render = () => hooks.render({type:Panel, props:{guildId:"guild", preferences, ...handlers}});
    render();
    return {
        api, adapter, sortLabels: CHANNEL_SORTS, render, unmount: hooks.unmount,
        stateWrites: hooks.stateWrites, unchangedDispatches: hooks.unchangedDispatches,
        runEffects: hooks.runEffects, runLayoutEffects: hooks.runLayoutEffects,
        advanceTime(ms) {
            const target = time + ms;
            for (;;) {
                const next = [...timers.entries()].sort(([, a], [, b]) => a.due - b.due)[0];
                if (!next || next[1].due > target) break;
                const [id, timer] = next;
                time = timer.due;
                timers.delete(id);
                timer.callback();
            }
            time = target;
        },
        timerCount: () => timers.size,
        flushFrames() {
            const queued = [...frames.values()];
            frames.clear();
            queued.forEach(callback => callback());
            return queued.length;
        }
    };
}
