// Synchronous, explicit-commit test renderer. Keys are scoped to their sibling list;
// function components own separate hooks. This is not a DOM or concurrent renderer.
module.exports = function hookTree({elementType = "type",
    createElement = (type, props, ...children) => ({[elementType]: type, props, children})} = {}) {
    let previous = new Map(), ordered = [], owner, index, writes = 0, unchanged = 0;
    const types = new WeakMap(); let nextType = 0;
    const equal = (a,b) => a && b && a.length === b.length && a.every((x,i) => Object.is(x,b[i]));
    const slot = () => { const i = index++; return owner.slots[i] ??= {}; };
    function effect(phase, fn, deps) { Object.assign(slot(), {phase, fn, deps}); }
    function stop(s) {
        const clean = s.clean; delete s.clean; delete s.active;
        if (typeof clean === "function") clean();
    }
    function discard(frame) {
        frame.alive = false;
        for (const s of frame.slots) if (s.active) stop(s);
    }
    const React = {
        createElement, Fragment: Symbol.for("react.fragment"),
        useRef(value) { return slot().ref ??= {current:value}; },
        useState(init) {
            const s = slot(), frame = owner;
            if (!("set" in s)) {
                s.value = typeof init === "function" ? init() : init;
                s.set = input => {
                    if (!frame.alive) return;
                    const value = typeof input === "function" ? input(s.value) : input;
                    if (Object.is(s.value, value)) unchanged++;
                    else {s.value = value; writes++;}
                };
            }
            return [s.value,s.set];
        },
        useMemo(fn,deps) {
            const s = slot();
            if (!equal(s.deps,deps)) { s.value = fn(); s.deps = deps; }
            return s.value;
        },
        useEffect: (fn,deps) => effect("passive",fn,deps),
        useLayoutEffect: (fn,deps) => effect("layout",fn,deps)
    };
    function render(root) {
        const next = new Map(), finished = [];
        function visit(node, path) {
            if (Array.isArray(node)) return node.map((child,i) => {
                return visit(child, path + (child?.key != null || child?.props?.key != null ? "" : "/" + i));
            });
            if (!node || typeof node !== "object") return node;
            const type = node[elementType], key = node.key ?? node.props?.key;
            if (key != null) path += "/$" + String(key).replace(/~/g,"~0").replace(/\//g,"~1");
            if (type === React.Fragment) return visit(node.children,path + "/fragment");
            if (typeof type === "function") {
                if (!types.has(type)) types.set(type, ++nextType);
                const id = path + "/@" + types.get(type);
                const frame = previous.get(id) ?? {slots:[],alive:true};
                next.set(id,frame);
                const outer = owner, cursor = index;
                owner = frame; index = 0;
                let output;
                try {
                    const props = {...node.props};
                    delete props.key;
                    if (node.children?.length) props.children = node.children.length === 1 ? node.children[0] : node.children;
                    output = type(props);
                } finally { owner = outer; index = cursor; }
                const result = visit(output,id);
                finished.push(frame); // Child setup precedes parent setup.
                return result;
            }
            return {...node, children:visit(node.children,path + "/" + String(type))};
        }
        const tree = visit(root,"");
        for (const [id,frame] of previous) if (!next.has(id)) discard(frame);
        previous = next; ordered = finished;
        return tree;
    }
    function flush(phase) {
        const slots = ordered.flatMap(f => f.slots.filter(s => s.phase === phase));
        for (const s of slots) if (s.active && !equal(s.committed,s.deps)) stop(s);
        return slots.map(s => {
            if (!s.active) {
                s.clean = s.fn(); s.committed = s.deps; s.active = {};
            }
            const generation = s.active;
            return () => { if (s.active === generation) stop(s); };
        });
    }
    function unmount() { for (const frame of previous.values()) discard(frame); previous.clear(); ordered = []; }
    return {React,render,unmount,runEffects:()=>flush("passive"),runLayoutEffects:()=>flush("layout"),
        stateWrites:()=>writes,unchangedDispatches:()=>unchanged};
};
