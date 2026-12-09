// Synthetic React hooks and already-visible local stores; never starts the host plugin.
const vm = require("node:vm");

module.exports = function mountPanel(
    {source, filename = "Bomzhikhi.plugin.js", createElement = (type, props, ...children) => ({type, props, children})},
    stores, preferences, voiceConnect, handlers = {}, getByStrings
) {
    const state = [];
    const effects = [];
    const layoutEffects = [], committedLayoutDeps = [];
    const frames = new Map();
    const timers = new Map();
    let time = 0;
    let nextTimer = 0;
    let nextFrame = 0;
    let cursor = 0;
    let stateWrites = 0, unchangedDispatches = 0;
    const React = {
        createElement,
        useState(initial) {
            const index = cursor++;
            if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
            return [state[index], value => {
                const next = typeof value === "function" ? value(state[index]) : value;
                if (!Object.is(state[index], next)) stateWrites++;
                else unchangedDispatches++;
                state[index] = next;
            }];
        },
        useMemo(callback, dependencies) {
            const index = cursor++;
            const previous = state[index];
            if (previous && dependencies.every((value, position) => Object.is(value, previous.dependencies[position]))) {
                return previous.value;
            }
            const value = callback();
            state[index] = {dependencies, value};
            return value;
        },
        useRef(current) {
            const index = cursor++;
            if (!(index in state)) state[index] = {current};
            return state[index];
        },
        useEffect: callback => effects.push(callback),
        useLayoutEffect: (callback, deps) => layoutEffects.push({callback, deps})
    };
    const window = {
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
    const { createDiscordAdapter, createPanel, CHANNEL_SORTS } = vm.runInNewContext(
        source + "\n({ createDiscordAdapter, createPanel, CHANNEL_SORTS })",
        {module: {}, window, queueMicrotask},
        {filename}
    );
    const api = {React, Webpack: {getStore: name => stores[name], getByKeys: () => voiceConnect, getByStrings}};
    const adapter = createDiscordAdapter(api);
    const Panel = createPanel(api, adapter);
    function renderChildren(node) {
        if (Array.isArray(node)) return node.map(renderChildren);
        if (node === null || typeof node !== "object") return node;
        if (typeof node.type === "function") return renderChildren(node.type(node.props));
        return { ...node, children: renderChildren(node.children) };
    }
    const render = () => {
        cursor = 0;
        effects.length = 0;
        layoutEffects.length = 0;
        return renderChildren(Panel({guildId: "guild", preferences, ...handlers}));
    };
    render();
    return {
        api, adapter, sortLabels: CHANNEL_SORTS,
        render,
        stateWrites: () => stateWrites,
        unchangedDispatches: () => unchangedDispatches,
        runEffects: () => effects.map(effect => effect()),
        runLayoutEffects: () => layoutEffects.forEach(({callback, deps}, i) => {
            const old = committedLayoutDeps[i];
            committedLayoutDeps[i] = deps;
            if (!old || !deps || old.length !== deps.length || deps.some((v, j) => !Object.is(v, old[j]))) callback();
        }),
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
};
