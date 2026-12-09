// One healthy, synchronous store signal. Delivery iterates the live Set just like the host doubles it replaces.
module.exports = function changeSource() {
    const listeners = new Set();
    const emit = () => { for (const listener of listeners) listener(); };
    return {
        store() {
            return {
                addChangeListener: fn => listeners.add(fn),
                removeChangeListener: fn => listeners.delete(fn)
            };
        },
        emit,
        emitThenTick() { emit(); return Promise.resolve(); },
        get size() { return listeners.size; }
    };
};
