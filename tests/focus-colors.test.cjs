const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");
const test = require("node:test");

const source = join(__dirname, "..", "Bomzhikhi.plugin.js");
const css = runInNewContext(readFileSync(source, "utf8") + "\npanelCss", {module: {}});
const root = "#bomzhikhi-root", button = root + " .bomzhikhi-channel-button";
function block(selector) {
    const marker = "\n" + selector + " {";
    const start = css.indexOf(marker);
    return start < 0 ? "" : css.slice(start + marker.length, css.indexOf("}", start));
}
const vars = selector => Object.fromEntries([...block(selector).matchAll(/(--[\w-]+):\s*(#[\da-f]+);/gi)].map(m => m.slice(1)));
const token = (selector, prop) => block(selector).match(new RegExp(prop + ":\\s*var\\((--[\\w-]+)\\)"))?.[1];
function luminance(hex) {
    assert.ok(hex, "missing theme color");
    const rgb = hex.slice(1);
    const full = rgb.length === 3 ? [...rgb].map(c => c + c).join("") : rgb;
    const linear = full.match(/../g).map(c => parseInt(c, 16) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
    return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
}

test("the inset focus ring stays distinguishable while joining in both built-in themes", () => {
    const dark = vars(root), enabled = token(button + ":focus-visible", "outline-color");
    const pending = button + ':is(:disabled, [aria-disabled="true"])';
    for (const light of [false, true]) {
        const palette = light ? {...dark, ...vars(".theme-light " + root)} : dark;
        const override = light && token(".theme-light " + button + '[aria-disabled="true"]:focus-visible', "outline-color");
        for (const [state, bg, fg] of [
            ["idle", token(button, "background"), enabled],
            ["hover", token(button + ':hover:not(:disabled, [aria-disabled="true"])', "background"), enabled],
            ["pending", token(pending, "background"), override || enabled]
        ]) {
            const pair = [luminance(palette[fg]), luminance(palette[bg])].sort((a, b) => a - b);
            const contrast = (pair[1] + .05) / (pair[0] + .05);
            assert.ok(contrast >= 3, (light ? "light " : "dark ") + state + ": " + contrast.toFixed(2));
        }
    }
});

test("active toolbar filters have a non-color mark in forced colors, separate from keyboard focus", () => {
    const mark = css.match(/@media\s*\(forced-colors:\s*active\)\s*\{\s*#bomzhikhi-root \.bomzhikhi-filter-switch\[data-active="true"\]::after\s*\{([^}]+)\}/)?.[1];
    assert.ok(mark, "only active filters receive the mark");
    assert.match(mark, /content:\s*""/); // no second label exposed to assistive technology
    assert.match(mark, /border-bottom:\s*2px solid currentColor/);
    assert.match(mark, /position:\s*absolute/); // no size change on toggle
    assert.match(block(root + " .bomzhikhi-filter-switch:has(input:focus-visible)"), /outline:\s*2px solid/);
});
