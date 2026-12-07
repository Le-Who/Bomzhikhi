const {mkdirSync, readFileSync, writeFileSync} = require("node:fs");
const {join} = require("node:path");

const readSource = path => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const plugin = readSource(join(__dirname, "..", "Bomzhikhi.plugin.js"));
const version = readSource(join(__dirname, "version.txt")).trim();
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error("Expected an X.Y.Z PTB version in moonlight/version.txt");
}

const target = join(__dirname, "..", "dist", "moonlight", "bomzhikhi");
const webpackModules = join(target, "webpackModules");
mkdirSync(webpackModules, {recursive: true});
writeFileSync(join(target, "index.js"), readSource(join(__dirname, "index.js")));
writeFileSync(join(target, "manifest.json"), JSON.stringify({
    $schema: "https://moonlight-mod.github.io/manifest.schema.json",
    id: "bomzhikhi",
    version,
    apiLevel: 2,
    environment: "desktop",
    meta: {
        name: "Бомжихи",
        tagline: "Поиск голосовых каналов по ролям, камерам и стримам",
        authors: ["Codex"],
        source: "https://github.com/Le-Who/Bomzhikhi"
    },
    dependencies: ["common", "spacepack"],
    settings: {
        automaticPluginUpdates: {
            type: "boolean",
            displayName: "Проверять обновления через ярлык Discord PTB с Бомжихами",
            default: true
        }
    }
}, null, 2) + "\n");

const entry = readSource(join(__dirname, "renderer.js"));
writeFileSync(join(webpackModules, "bomzhikhi.js"), [
    '"use strict";\n',
    "function loadBomzhikhi(BdApi) {\n    const module = {exports: {}};\n",
    plugin.trimEnd().replace(/^.+$/gm, "    $&"),
    "\n    return module.exports;\n}\n\n",
    `const installedVersion = ${JSON.stringify(version)};\n`,
    entry
].join(""));
console.log(target);
