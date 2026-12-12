/**
 * @name Бомжихи
 * @author Codex
 * @description Поиск голосовых каналов по ролям, камерам и стримам. Быстрое подключение и список отслеживаемых участников.
 * @version 1.12.1
 * @source https://github.com/Le-Who/Bomzhikhi
 */

const MEMBER_PROFILES = [
    {
        label: "Discord Sensor",
        url: "https://discord-sensor.com/members/",
        icon: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAABCFBMVEX///8ODxI7Rv9ZY/86Rf9dZ/9WYP9BTP9bZf89SP9SXP9GUf9TXv9ETv9vRf83Qv9NV/+EV/9OWf9/U/92S/+CVf9xR/9JVP/b3f96Tv/r7P9faf/X2f8QEBaIW//6+/8UEh++wv+1uv/y8/9/h//N0P8UFidweP9uSNkaHkwoH0ZjP9klHE3IzP/Dx/+Smf9lb/97g/+Hjv+qr/+ip/9SXO49RK0pLm0dIEYWGS5MVe4tM3qVnP88QqXj5f81O5IxNpY+LW9kRLl/VfA5KmRDS743P71dPcRGTsszJlpMNJE4QMteQK5RNa4mLIAYGjY6KHFiQcRlP+RUNcQkKoAsH18oLpY1PLPn7LxIAAADcElEQVRYhe2WW1vaQBCGCZAEEkMAUxMISDgICCIiHkBb66lYtSJilf//T7ozu0kANwg+T++YS8g73+zs7LcbCq1jHf87slarVGpZ2S/B5f32QSwWISFJdrtYXhHPHYqxGOVJAkna2OjsrIBbh6LHI04SKEoltyRe6NrivD4kUJSjwjJ8tmLP6TM8nU7XlujnzoE4y0sUBz6ZjnzaiZYozusrrn46SWJ/MX8xpX98ctrr5/P93unJGdUnvKlYi/hyzeOPz/OCF/nzM8STpmmKi0biu8f/qAozUT1hvKkeLliAx/90uUbDzXTJeFUNXgSdH7L8U6z76vomlUp9u7m+wtUMk5RXO0F8DviIq39b394GnsRm/RZroLyqBu1lhen/gq+vtn2exAh+GyCuaTU+X2b6kSrlU1N8JvNGfuyTCjSSQOMPZJFNPyyg4fL1OuUzmT1YBOhrmlzit5DyWMAL8vVbRxCctybwxh2UAPqyLHPbWLAp/5t8eI/8g0M30HkgvGFACY8aJtB4x9KivHROvvuD+o47RU6T8MYTbCXgJHijsMOOf49MAOx/quHP4R4kGJNp2EU8Hm9xEuyz8/csCM/Qv/r0JDeNra0t+Icl4HWxxI4/KbwB2/cyneAVEpCSHMTj8aPgBBt5mmBztgLCJzBBHBN0eUtg9tMnheL0OD7vAJ+AfxCPh4ucBDnmP6SJwo03vTRGwBsCNBH5MO80XDD7xG2E6Rt7JVTHhE/gNlI+esFJULAlBfwPjtIeTu8T8yTnCfgEDNKA8irX39vUfRUQfoHpzYzfcJTHgCdeBewh8FG+IxSZ+w5hljEBmZ4m9t8t4C/lo/zDlGXufQanaYS4Ybh4Ao5zVQ4jHw24XzrAE/cdYOMzlKd4ArfkkepHbT4fyins8riEr++bvv4Y6hfemb4eeD1V0sz9qamO7rB9xt2ImirT1wMcjYSFOJjvpTsBvq0zfV3XF9xN373bY9IXZuJ54Navt4P5UKHm3R7qe8/He5O4py8ufCRkJZcn9mlOhrvV6u5wogIeRlzXeFM8FS2X16j7yez4ubz+yfVO5jHN9DVZc3lfn2tFc2FFqL4sf+TNpd5Z2Rpz/w+8veyTs2hPrd9rv7RE+X6K2rz+Ac/FFkW5VDFdfa1TWvWpSyObK3a7xdzXHtvrWMcq8Q+8zm8q/7k8aAAAAABJRU5ErkJggg=="
    },
    {
        label: "Discord Tracker",
        url: "https://discord-tracker.com/profile/",
        icon: "data:image/svg+xml;base64,PHN2ZyBwcmVzZXJ2ZUFzcGVjdFJhdGlvPSJub25lIiBvdmVyZmxvdz0idmlzaWJsZSIgc3R5bGU9ImRpc3BsYXk6IGJsb2NrOyIgd2lkdGg9IjMyIiBoZWlnaHQ9IjMyIiB2aWV3Qm94PSIwIDAgMzIgMzIiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxnIGlkPSJDb250YWluZXIiPgo8ZyBjbGlwLXBhdGg9InVybCgjY2xpcDBfMF8xMTUxKSI+CjxyZWN0IHdpZHRoPSIzMiIgaGVpZ2h0PSIzMiIgcng9IjE2IiBmaWxsPSJ1cmwoI3BhaW50MF9yYWRpYWxfMF8xMTUxKSIvPgo8ZyBpZD0iSWNvbiBDb250YWluZXIiPgo8cGF0aCBpZD0iVW5pb24iIGQ9Ik00LjQzMzIgMTZDNC40MzMxMSA5LjYxMjE4IDkuNjExMTMgNC40MzQyMyAxNS45OTkgNC40MzQyNkMyMi4zODY5IDQuNDM0NDggMjcuNTY1OSA5LjYxMzQxIDI3LjU2NjEgMTYuMDAxNEMyNy41NjYgMTguNzA0NyAyNi42MzU2IDIxLjE4ODkgMjUuMDgxNSAyMy4xNTgxTDI2LjgwMyAyNC44Nzk2QzI3LjM2MTggMjQuODQ5MyAyNy45MzEzIDI1LjA0NTIgMjguMzU4MSAyNS40NzIxTDM0LjM3ODIgMzEuNDkzNUMzNS4xNzQ3IDMyLjI5MDcgMzUuMTc1OCAzMy41ODM3IDM0LjM3ODkgMzQuMzgwNkMzMy41ODE5IDM1LjE3NzIgMzIuMjg4OCAzNS4xNzY0IDMxLjQ5MTggMzQuMzhMMjUuNDcxNyAyOC4zNTg1QzI1LjA0NDYgMjcuOTMxMyAyNC44NDc5IDI3LjM2MTggMjQuODc4NSAyNi44MDI3TDIzLjE1NzcgMjUuMDgxOUMyMS4xODg0IDI2LjYzNjIgMTguNzAzOSAyNy41NjcxIDE2LjAwMDMgMjcuNTY3MUM5LjYxMjMyIDI3LjU2NyA0LjQzMzM5IDIyLjM4OCA0LjQzMzIgMTZaTTE1Ljk5OSA3LjE1NDk3QzExLjExNDIgNy4xNTUwMiA3LjE1NTI2IDExLjExNTMgNy4xNTUyOCAxNkM3LjE1NTU2IDIwLjg4NDkgMTEuMTE1NSAyNC44NDQ5IDE2LjAwMDMgMjQuODQ1MUMyMC44ODQ5IDI0Ljg0NDkgMjQuODQ0NyAyMC44ODU0IDI0Ljg0NDcgMTYuMDAwN0MyNC44NDQ1IDExLjExNTggMjAuODgzOCA3LjE1NTE2IDE1Ljk5OSA3LjE1NDk3WiIgZmlsbD0iI0VBRUFFQSIvPgo8L2c+CjxwYXRoIGlkPSJJY29uIFBhdGgiIG9wYWNpdHk9IjAuNiIgZD0iTTE5LjE4MzcgMTAuMDQ5NEMxOC4xNjg4IDkuOTkwMDcgMTcuMTIxOSAxMC4wNjM4IDE2LjA4MDQgMTAuMjcwOEMxNi4wNjMyIDEwLjI3NzYgMTYuMDQ5MyAxMC4yOTA1IDE2LjA0MTcgMTAuMzA2OEMxNi4wMDE1IDEwLjU1NjkgMTUuOTY1MyAxMC44NzY4IDE1Ljk1MTMgMTEuMTE3MUMxNC44NTUgMTEuMzU5MSAxMy43OTc0IDExLjc1NzMgMTIuODEzOSAxMi4yOTg1QzEyLjY0MjUgMTIuMTIwOSAxMi40MDY2IDExLjkxMDYgMTIuMjA0OSAxMS43NTE2QzEyLjE5MzYgMTEuNzQxNiAxMi4xNzE3IDExLjc0MjcgMTIuMTUyMSAxMS43NTAxQzExLjIzMjcgMTIuMjgxNSAxMC40MDM3IDEyLjkxNDEgOS42NzM0OSAxMy42MzA2QzkuNjY2OTUgMTMuNjMzMSA5LjY2Mjc2IDEzLjY0MTggOS42NTg1NyAxMy42NTA1QzguODM2NjYgMTYuODU4NiA5LjI3NjU1IDE5LjUxMzIgMTAuNDM5MSAyMS44NjcyQzEwLjQ0MzggMjEuODc5NiAxMC40NTUgMjEuODg5NyAxMC40NzA1IDIxLjg5MUMxMS45NTcgMjIuMjcxMyAxMy4yNzU3IDIyLjM0NDQgMTQuNTE3OSAyMi4yNTQxQzE0LjUzOTggMjIuMjUzIDE0LjU1NzEgMjIuMjM5NCAxNC41NTg5IDIyLjIyNDRDMTQuNjkxMiAyMS43ODI5IDE0Ljc5MDMgMjEuMzMyNiAxNC44NDk2IDIwLjg3NThDMTQuODUzMyAyMC44NDU5IDE0LjgzMDggMjAuODI1OSAxNC44MDIzIDIwLjgyOTVDMTQuMzc4MSAyMC44MzI2IDEzLjk2NDEgMjAuODAzMyAxMy41NDcyIDIwLjc0NjZDMTMuNTE2NCAyMC43NDQgMTMuNTAyMyAyMC43MDY2IDEzLjUxNDggMjAuNjgwNUMxMy41Njc5IDIwLjYwMzUgMTMuNjE4NyAyMC41MjAzIDEzLjY3MTggMjAuNDQzM0MxMy42ODAyIDIwLjQyNTkgMTMuNjk5OCAyMC40MTg1IDEzLjcxNTIgMjAuNDE5OUMxNi4zMzI0IDIwLjU1MjQgMTguNzU3NCAxOS42MzkzIDIwLjYxMSAxNy44MjMyQzIwLjYyMTcgMTcuODEyIDIwLjY0MTMgMTcuODA0NiAyMC42NTkxIDE3LjgxMjJDMjAuNzUyMSAxNy44NDEyIDIwLjg0MjggMTcuODY0MSAyMC45MzU4IDE3Ljg5MzFDMjAuOTY5IDE3LjkwMiAyMC45ODMxIDE3LjkzOTQgMjAuOTU1MSAxNy45NjQyQzIwLjY4ODEgMTguMjg1NSAyMC4zODczIDE4LjU3NjggMjAuMDY2NCAxOC44NTQ0QzIwLjA0MjYgMTguODcwNCAyMC4wNDc4IDE4LjkwNDEgMjAuMDYxNCAxOC45MjAzQzIwLjQxMzggMTkuMjIyMSAyMC43ODUzIDE5LjQ5NTIgMjEuMTY5NCAxOS43NDIzQzIxLjE5MTQgMTkuNzQxMSAyMS4yMTM0IDE5Ljc0IDIxLjIzMDYgMTkuNzI2NEMyMi4yMzA0IDE4Ljk3MjQgMjMuMTczMiAxOC4wNDc3IDI0LjAzOTcgMTYuNzgxM0MyNC4wNTA1IDE2Ljc3MDEgMjQuMDUyMyAxNi43NTUyIDI0LjA0NzYgMTYuNzQyN0MyMy4yNzEyIDEzLjgwODkgMjEuNTgzNCAxMS42NDU2IDE5LjIxNDYgMTAuMDUyMUMxOS4yMDU3IDEwLjA0ODMgMTkuMTk2OCAxMC4wNDQ1IDE5LjE4MzcgMTAuMDQ5NFpNMTQuNDA3NCAxOC42NzA3QzEzLjczNDEgMTguOTI0MyAxMi45NDg5IDE4LjU0MzQgMTIuNjc0MSAxNy44MTM2QzEyLjM5OTMgMTcuMDgzOCAxMi43MjUyIDE2LjI4NDUgMTMuNDExNSAxNi4wMjYxQzE0LjEwNDMgMTUuNzY1MiAxNC44Nzg5IDE2LjE1NzIgMTUuMTQ0OCAxNi44ODMyQzE1LjQxOTYgMTcuNjEzIDE1LjA5MzcgMTguNDEyMyAxNC40MDc0IDE4LjY3MDdaTTE4Ljk2MzEgMTYuOTU1MkMxOC4yODk5IDE3LjIwODcgMTcuNTA0NyAxNi44Mjc4IDE3LjIyOTkgMTYuMDk4MUMxNi45NTUxIDE1LjM2ODMgMTcuMjgxIDE0LjU2OSAxNy45NjczIDE0LjMxMDZDMTguNjYwMSAxNC4wNDk3IDE5LjQzNDYgMTQuNDQxNyAxOS43MDA2IDE1LjE2NzdDMTkuOTc1NCAxNS44OTc1IDE5LjY1NiAxNi42OTQzIDE4Ljk2MzEgMTYuOTU1MloiIGZpbGw9IiNFQUVBRUEiLz4KPC9nPgo8L2c+CjxkZWZzPgo8cmFkaWFsR3JhZGllbnQgaWQ9InBhaW50MF9yYWRpYWxfMF8xMTUxIiBjeD0iMCIgY3k9IjAiIHI9IjEiIGdyYWRpZW50VW5pdHM9InVzZXJTcGFjZU9uVXNlIiBncmFkaWVudFRyYW5zZm9ybT0idHJhbnNsYXRlKDE2IDE2KSByb3RhdGUoOTApIHNjYWxlKDE2KSI+CjxzdG9wIHN0b3AtY29sb3I9IiM0QzkxRjkiLz4KPHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjNjQ1OEYyIi8+CjwvcmFkaWFsR3JhZGllbnQ+CjxjbGlwUGF0aCBpZD0iY2xpcDBfMF8xMTUxIj4KPHJlY3Qgd2lkdGg9IjMyIiBoZWlnaHQ9IjMyIiByeD0iMTYiIGZpbGw9IndoaXRlIi8+CjwvY2xpcFBhdGg+CjwvZGVmcz4KPC9zdmc+Cg=="
    }
];
const CHANNEL_SORTS = {
    availability: "Сначала доступные",
    name: "По названию",
    roleCount: "По числу участников с ролью",
    perspective: "По перспективе",
    cameras: "По активным камерам",
    freeSlots: "По свободным местам"
};
const CHANNEL_REFRESH_PRESETS = new Map([[0, "Сразу"], [5, "5 с"], [15, "15 с"], [30, "30 с"], [60, "60 с"]]);
const MAX_CHANNEL_REFRESH_SECONDS = Math.floor(2147483647 / 1000);
function isChannelRefreshInterval(value) {
    return Number.isInteger(value) && value >= 0 && value <= MAX_CHANNEL_REFRESH_SECONDS;
}
function customRefreshSeconds(text) {
    const seconds = Number(text);
    if (seconds <= 0 || !isChannelRefreshInterval(seconds)) return;
    const parts = /^(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(text);
    if (!parts) return;
    const [, whole, fraction = "", exponent = "0"] = parts;
    // A rounded Number can look integral. In decimal notation only trailing zeroes may cross the point.
    const fractionalDigits = fraction.length - Number(exponent);
    if (fractionalDigits <= 0 || !/[1-9]/.test((whole + fraction).slice(-fractionalDigits))) return seconds;
}
const normalizeChannelSort = value =>
    typeof value === "string" && Object.hasOwn(CHANNEL_SORTS, value) ? value : "availability";
// The embedded build omits @addon-only blocks used by BetterDiscord and Moonlight.
// @addon-only
const UPDATE_REPO = "https://github.com/Le-Who/Bomzhikhi";
const RELEASE_API = "https://api.github.com/repos/Le-Who/Bomzhikhi/releases/latest";
const RELEASE_ASSET = "Bomzhikhi.plugin.js";
const PLUGIN_NAME = "Бомжихи";
const UPDATE_INTERVAL = 4 * 60 * 60 * 1000;
const MAX_ASSET_SIZE = 1024 * 1024;
const STABLE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function newerStableVersion(candidate, installed) {
    if (!STABLE_VERSION.test(candidate) || !STABLE_VERSION.test(installed)) return false;
    const currentParts = installed.split(".").map(BigInt);
    const nextParts = candidate.split(".").map(BigInt);
    const differingPart = nextParts.findIndex((part, index) => part !== currentParts[index]);
    return differingPart !== -1 && nextParts[differingPart] > currentParts[differingPart];
}

function updateMetadataMatches(source, version) {
    const header = /^\uFEFF?\/\*\*[\s\S]*?\*\//.exec(source)?.[0];
    if (!header) return false;
    const fields = [...header.matchAll(/^\s*\*\s+@(name|version)[\t ]+([^\r\n]+)$/gm)];
    return fields.length === 2 && fields.some(([, key, value]) => key === "name" && value.trim() === PLUGIN_NAME) &&
        fields.some(([, key, value]) => key === "version" && value.trim() === version);
}

function createReleaseUpdater(api, meta, isAutomaticEnabled) {
    const filename = meta?.filename;
    const installed = meta?.version;
    if (meta?.name !== PLUGIN_NAME || typeof installed !== "string" || !STABLE_VERSION.test(installed) ||
        typeof filename !== "string" || !/^[^\\/:]+\.plugin\.js$/.test(filename) || !api.Net?.fetch) return null;

    const fs = require("fs");
    const path = require("path");
    const filenamePath = path.join(api.Plugins.folder, filename);
    const backupPath = filenamePath + ".previous";
    let activeCheck;
    let timer;
    let stopped = false;

    function canInstall({controller, manual}) {
        return !controller.signal.aborted && (manual || isAutomaticEnabled()) && api.Plugins.isEnabled(filename) &&
            api.Plugins.get(filename)?.version === installed;
    }

    async function check(request) {
        const {signal} = request.controller;
        const options = {signal, timeout: 15000};
        const response = await api.Net.fetch(RELEASE_API, {
            ...options,
            headers: {Accept: "application/vnd.github+json", "User-Agent": "Bomzhikhi-BetterDiscord"},
            redirect: "error"
        });
        if (response.status === 404) return "no-release";
        if (!response.ok) throw new Error(`GitHub Releases: HTTP ${response.status}`);
        const release = await response.json();
        const tag = release?.tag_name;
        if (release?.draft !== false || release?.prerelease !== false ||
            typeof tag !== "string" || !tag.startsWith("v")) return "no-release";
        const version = tag.slice(1);
        if (!STABLE_VERSION.test(version)) return "no-release";
        if (!newerStableVersion(version, installed)) return "current";
        if (api.Data.load("rejectedUpdateVersion") === version ||
            !Array.isArray(release.assets) || !canInstall(request)) return;

        const assetUrl = `${UPDATE_REPO}/releases/download/${tag}/${RELEASE_ASSET}`;
        const assets = release.assets.filter(asset => asset?.name === RELEASE_ASSET);
        if (assets.length !== 1) return;
        const [asset] = assets;
        if (asset.browser_download_url !== assetUrl || asset.state !== "uploaded" ||
            !Number.isInteger(asset.size) || asset.size < 1 || asset.size > MAX_ASSET_SIZE ||
            !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) return;

        // BetterDiscord's filesystem shim maps lstat to stat, so check the resolved paths.
        const folder = fs.realpathSync(api.Plugins.folder);
        if (fs.realpathSync(filenamePath) !== path.join(folder, filename)) return;
        const original = fs.readFileSync(filenamePath, "utf8");
        if (!updateMetadataMatches(original, installed)) return;

        const download = await api.Net.fetch(assetUrl, options);
        if (!download.ok) throw new Error(`GitHub Releases asset: HTTP ${download.status}`);
        const bytes = new Uint8Array(await download.arrayBuffer());
        if (bytes.byteLength !== asset.size) throw new Error("Release asset size does not match");
        const digest = require("crypto").createHash("sha256").update(bytes).digest("hex");
        if (asset.digest !== `sha256:${digest}`) throw new Error("Release asset digest does not match");
        const source = new TextDecoder("utf-8", {fatal: true, ignoreBOM: true}).decode(bytes);
        if (!updateMetadataMatches(source, version)) throw new Error("Release asset metadata does not match");
        require("vm").compileFunction(source, ["require", "module", "exports", "__filename", "__dirname"]);

        if (!canInstall(request) || fs.realpathSync(filenamePath) !== path.join(folder, filename) ||
            fs.readFileSync(filenamePath, "utf8") !== original) return;
        if (fs.existsSync(backupPath)) fs.unlinkSync(backupPath);
        fs.writeFileSync(backupPath, original, {flag: "wx"});

        // BetterDiscord v1.14.5 treats replacing an addon via rename as removal and disables it.
        try {
            fs.writeFileSync(filenamePath, source);
            api.Plugins.reload(filename);
            const loaded = api.Plugins.get(filename);
            if (loaded?.version !== version || !loaded.instance || !api.Plugins.isEnabled(filename)) {
                throw new Error(`BetterDiscord could not start version ${version}`);
            }
        } catch (error) {
            fs.writeFileSync(filenamePath, original);
            api.Plugins.reload(filename);
            if (!api.Plugins.isEnabled(filename)) api.Plugins.enable(filename);
            api.Data.save("rejectedUpdateVersion", version);
            api.Logger?.warn("Восстановлена предыдущая версия Бомжихи", error);
            return "restored";
        }
        api.UI.showToast?.(`Бомжихи обновлены до версии ${version}`, {type: "success", forceShow: request.manual});
        return "installed";
    }

    function showCheckError() {
        api.UI.showToast?.("Не удалось проверить или установить обновление Бомжих.", {type: "error", forceShow: true});
    }

    async function checkForUpdates(request) {
        const {signal} = request.controller;
        try {
            if (!canInstall(request)) {
                if (request.manual) showCheckError();
                return;
            }
            const now = Date.now();
            if (!request.manual) {
                const lastCheck = api.Data.load("lastReleaseCheck");
                if (typeof lastCheck === "number" && now >= lastCheck && now - lastCheck < UPDATE_INTERVAL) return;
            }
            api.Data.save("lastReleaseCheck", now);
            const result = await check(request);
            if (!request.manual || result === "installed" || (signal.aborted && result !== "restored")) return;
            if (result === "current" || result === "no-release") {
                const message = result === "current"
                    ? "Установлена актуальная версия плагина «Бомжихи»."
                    : "Новых стабильных версий плагина «Бомжихи» нет.";
                api.UI.showToast?.(message, {type: "info", forceShow: true});
            } else {
                showCheckError();
            }
        } catch (error) {
            if (signal.aborted) return;
            api.Logger?.warn("Не удалось обновить Бомжихи", error);
            if (request.manual) showCheckError();
        } finally {
            activeCheck = null;
        }
    }

    function run(manual = false) {
        if (stopped || (!manual && timer === undefined)) return;
        if (activeCheck?.controller.signal.aborted) return activeCheck.done.then(() => run(manual));

        const request = activeCheck ?? {controller: new AbortController(), manual: false};
        if (manual && !request.manual) {
            request.manual = true;
            api.UI.showToast?.("Проверяем обновления Бомжих…", {type: "info", forceShow: true});
        }
        if (!activeCheck) {
            activeCheck = request;
            request.done = checkForUpdates(request);
        }
        return request.done;
    }

    function stopAutomatic() {
        clearInterval(timer);
        timer = undefined;
        if (stopped || !activeCheck?.manual) activeCheck?.controller.abort();
    }

    return {
        start() {
            if (stopped || timer !== undefined) return;
            timer = setInterval(run, UPDATE_INTERVAL);
            queueMicrotask(run);
        },
        stopAutomatic,
        checkNow: () => run(true),
        stop() {
            stopped = true;
            stopAutomatic();
        }
    };
}

// @end-addon-only
const normalizeRoleName = name => name
    .replace(/[\p{Default_Ignorable_Code_Point}\p{Cf}\u115f\u1160\u2800\u3164\uffa0]/gu, "")
    .replace(/\p{White_Space}+/gu, " ")
    .replace(/\p{Cc}/gu, "")
    .trim()
    .normalize("NFC")
    .toLocaleLowerCase("ru");

// Only already-displayed choices enter here. Use the shortest distinct common suffix width.
function distinctIdHints(ids) {
    let width = 4;
    const suffix = id => id.length > width ? "…" + id.slice(-width) : id;
    while (ids.some(id => id.length > width) && new Set(ids.map(suffix)).size < ids.length) width++;
    return ids.map(suffix);
}

function labelUnnamedRooms(rows, unnamed) {
    const base = "Канал без названия";
    const baseKey = normalizeRoleName(base), occupied = new Set();
    for (const {name} of rows) if (name !== null) {
        const key = normalizeRoleName(name);
        if (key.startsWith(baseKey)) occupied.add(key);
    }
    if (unnamed.length === 1 && !occupied.has(baseKey)) {
        unnamed[0].name = base;
        return;
    }
    // Native labels may literally match a generated label; resolve such ties independently of arrival order.
    if (occupied.size) unnamed.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const ids = unnamed.map(row => row.id), hints = distinctIdHints(ids);
    // When IDs differ only near the start, retain the distinguishing end of the prefix, not a full ID.
    const short = hints.map(hint => hint.length <= 9 ? hint : "…" + hint.replace(/^…/, "").slice(0, 3) + "…" + hint.slice(-4));
    const compact = new Set(short.map(normalizeRoleName)).size === short.length ? short : null;
    const ranks = compact ? null : new Map([...ids].sort().map((id, i) => [id, i + 1]));
    for (const [index, row] of unnamed.entries()) {
        let hint = compact ? compact[index] : `…${row.id.slice(-4)} №${ranks.get(row.id)}`;
        while (occupied.has(normalizeRoleName(base + " · " + hint))) hint = "(" + hint + ")";
        row.name = base + " · " + hint;
        occupied.add(normalizeRoleName(row.name));
    }
}

function isImeKey(event) {
    const key = event.nativeEvent ?? event;
    return key.isComposing || key.keyCode === 229;
}

function consumeEscape(event) {
    if (event.key !== "Escape" || event.defaultPrevented || isImeKey(event)) return false;
    const layer = event.target?.closest?.('dialog, [role="dialog"], [role="alertdialog"]');
    if (layer && layer !== event.currentTarget) return false;
    event.preventDefault();
    event.stopPropagation();
    return !event.repeat; // A held key belongs to the first layer and must not close the next one.
}

// Stop every attempted binding, including an add that attached before it threw.
function withSubscriptions(attach) {
    const cleanups = [];
    const stop = () => {
        for (const cleanup of cleanups.splice(0)) {
            try { cleanup(); } catch { /* One failed removal must not strand other observers. */ }
        }
    };
    try { attach(cleanup => cleanups.push(cleanup)); }
    catch (error) { stop(); throw error; }
    return stop;
}

// @addon-only
function createDiscordAdapter(api) {
    const webpack = api.Webpack;
    let selectedGuild;
    let selectedChannel;
    let guilds;
    let sortedGuilds;
    let guildChannels;
    let channels;
    let guildRoles;
    let guildRoleMemberCounts;
    let fetchGuildRoleMemberCounts;
    let guildMembers;
    let voiceStates;
    let permissions;
    let users;
    let voiceConnect;
    let transitionToChannelPath;
    let openUserProfileModal;
    let categoryCollapse;
    let voiceCategoryCollapse;
    let channelList;
    let dispatchCategory;
    let browsedGuildId = null;
    let lastNativeGuildId = null;
    const pendingRoleCounts = new Set();
    let rosterUserNames = new Map();

    function refresh() {
        selectedGuild ??= webpack.getStore("SelectedGuildStore");
        selectedChannel ??= webpack.getStore("SelectedChannelStore");
        guilds ??= webpack.getStore("GuildStore");
        sortedGuilds ??= webpack.getStore("SortedGuildStore");
        guildChannels ??= webpack.getStore("GuildChannelStore");
        channels ??= webpack.getStore("ChannelStore");
        guildRoles ??= webpack.getStore("GuildRoleStore");
        guildRoleMemberCounts ??= webpack.getStore("GuildRoleMemberCountStore");
        guildMembers ??= webpack.getStore("GuildMemberStore");
        voiceStates ??= webpack.getStore("VoiceStateStore");
        permissions ??= webpack.getStore("PermissionStore");
        users ??= webpack.getStore("UserStore");
        if (!isFunction(voiceConnect?.handleVoiceConnect)) {
            voiceConnect = webpack.getByKeys("handleVoiceConnect", {searchExports: true});
        }
    }


    const VIEW_CHANNEL = 1n << 10n;
    const CONNECT = 1n << 20n;
    const MOVE_MEMBERS = 1n << 24n;
    const GUILD_VOICE = 2;
    const GUILD_CATEGORY = 4;
    const GUILD_STAGE_VOICE = 13;
    const isFunction = (value) => typeof value === "function";
    const hasVoiceAction = () => isFunction(voiceConnect?.handleVoiceConnect);
    const getNativeGuildId = () => selectedGuild?.getGuildId?.() || null;
    // An unreadable decoration must not hide an otherwise usable item; null and absent stay distinct.
    function readOptionalText(item, key) {
        try {
            const value = item[key];
            return value == null || typeof value === "string" ? value : undefined;
        } catch { return undefined; }
    }
    const isListedGuild = guild => typeof guild?.id === "string" && typeof guild.name === "string" && !guild.unavailable;

    function guildChoicesFrom(catalog) {
        const available = new Map();
        for (const guild of Object.values(catalog ?? {})) {
            if (!isListedGuild(guild)) continue;
            const {id, name} = guild;
            available.set(id, {id, name, icon: readOptionalText(guild, "icon"), acronym: readOptionalText(guild, "acronym")});
        }
        let order = sortedGuilds?.getFlattenedGuildIds?.();
        if (!Array.isArray(order) || !order.length) {
            const folders = sortedGuilds?.getGuildFolders?.();
            order = Array.isArray(folders) ? folders.flatMap(folder => Array.isArray(folder?.guildIds) ? folder.guildIds : []) : [];
        }
        const ordered = [];
        for (const id of order) {
            const guild = available.get(id);
            if (!guild) continue;
            ordered.push(guild);
            available.delete(id);
        }
        return ordered.concat([...available.values()]);
    }

    const getGuildChoices = () => guildChoicesFrom(guilds?.getGuilds?.());

    const getCurrentUserId = () => {
        try { return users?.getCurrentUser?.()?.id ?? null; }
        catch { return null; }
    };
    let ordinaryOwner = null;
    function getRoomSession(id = getCurrentUserId()) {
        ordinaryOwner = roomSessionFor(ordinaryOwner, id);
        return ordinaryOwner;
    }
    function getRosterUserName(id, fallback = id) {
        const user = users?.getUser?.(id);
        return user?.globalName || user?.username || fallback;
    }

    function resolveTrackingUser(query) {
        if (typeof query !== "string") return {status: "invalid"};
        const input = query.trim();
        const mention = /^<@!?(\d+)>$/.exec(input);
        if (mention || /^\d+$/.test(input)) {
            const id = mention?.[1] ?? input;
            return isDiscordUserId(id) ? {status: "found", id, name: getRosterUserName(id)} : {status: "invalid"};
        }
        const username = input.replace(/^@/, "").toLowerCase();
        if (!/^[a-z0-9_.]{2,32}$/.test(username) || username.includes("..")) return {status: "invalid"};
        const matches = user => isDiscordUserId(user?.id) && user.username === username &&
            (isFunction(user.hasUniqueUsername) ? user.hasUniqueUsername() : user.discriminator === "0" || user.discriminator === 0);
        const directory = users?.getUsers?.();
        let user;
        if (directory && typeof directory === "object") {
            for (const id in directory) {
                if (!Object.hasOwn(directory, id) || !matches(directory[id])) continue;
                const candidate = directory[id];
                if (user && user.id !== candidate.id) return {status: "ambiguous"};
                user = candidate;
            }
        } else {
            const candidate = users?.findByTag?.(username);
            if (matches(candidate)) user = candidate;
        }
        return user ? {status: "found", id: user.id, name: user.globalName || user.username} : {status: "not-found"};
    }

    function guildIdFrom(nativeGuildId, available) {
        if (!available) return nativeGuildId;
        // A known enumerable guild proves this snapshot is not temporarily empty.
        const known = nativeGuildId || browsedGuildId || lastNativeGuildId;
        const listed = typeof known === "string" && Object.prototype.propertyIsEnumerable.call(available, known);
        if (!listed && !Object.keys(available).length) return null;
        if (nativeGuildId && available[nativeGuildId] && !available[nativeGuildId].unavailable) {
            lastNativeGuildId = nativeGuildId;
        }
        if (browsedGuildId && available[browsedGuildId] && !available[browsedGuildId].unavailable) return browsedGuildId;
        browsedGuildId = null;
        if (lastNativeGuildId && available[lastNativeGuildId] && !available[lastNativeGuildId].unavailable) return lastNativeGuildId;
        return Object.values(available).find(guild => guild?.id && !guild.unavailable)?.id ?? null;
    }

    const getGuildId = () => guildIdFrom(getNativeGuildId(), guilds?.getGuilds?.());
    function getGuildSnapshot() {
        const native = getNativeGuildId(), hasCatalog = isFunction(guilds?.getGuilds);
        const catalog = hasCatalog ? guilds.getGuilds() : undefined;
        if (hasCatalog && (catalog === null || typeof catalog !== "object")) return null;
        const choices = guildChoicesFrom(catalog); // Sorting may fail; do not change the browsed selection until it succeeds.
        const guildId = guildIdFrom(native, catalog) || null;
        if (hasCatalog && guildId && !choices.some(choice => choice.id === guildId)) return null;
        return {native, guildId, choices};
    }

    function browseGuild(id) {
        if (!getGuildChoices().some(guild => guild.id === id)) return false;
        browsedGuildId = id;
        return true;
    }

    refresh();

    function getProblem() {
        const missing = [
            [isFunction(selectedGuild?.getGuildId), "выбранный сервер"],
            [isFunction(selectedChannel?.getVoiceChannelId), "текущий голосовой канал"],
            [isFunction(channels?.getChannel) && (isFunction(guildChannels?.getChannels) ||
                isFunction(channels?.getMutableGuildChannelsForGuild)), "каналы"],
            [isFunction(guildRoles?.getSortedRoles) || isFunction(guildRoles?.getRolesSnapshot), "роли"],
            [isFunction(guildMembers?.getMember), "участники"],
            [isFunction(voiceStates?.getVoiceStatesForChannel), "голосовые подключения"],
            [isFunction(permissions?.can), "права доступа"],
            [isFunction(users?.getCurrentUser) && isFunction(users?.getUser), "пользователи"],
            [hasVoiceAction(), "действие подключения"]
        ].filter(([available]) => !available).map(([, name]) => name);

        return missing.length ? `Не удалось получить данные Discord (${missing.join(", ")}).` : null;
    }

    function getRoleList(guildId) {
        if (!guildId || guildId !== getGuildId()) return [];
        const roles = guildRoles?.getSortedRoles?.(guildId) ?? guildRoles?.getRolesSnapshot?.(guildId);
        return roles == null ? null : Object.values(roles);
    }

    function readRoleEmoji(role, key) {
        const value = readOptionalText(role, key);
        return value && normalizeRoleName(value) ? value : "";
    }

    function getRoles(guildId, unavailable = []) {
        const roles = getRoleList(guildId);
        if (roles === null) return unavailable;
        return roles
            .filter(role => typeof role?.id === "string")
            .map(role => ({
                id: role.id,
                name: typeof role.name === "string" ? role.name : "",
                icon: readOptionalText(role, "icon"),
                unicodeEmoji: readRoleEmoji(role, "unicodeEmoji") || readRoleEmoji(role, "unicode_emoji")
            }));
    }

    function sortRolesByMembership(guildId, roles) {
        if (!roles.length) return roles;
        const knownCounts = new Map();
        try {
            const counts = guildRoleMemberCounts?.getRoleMemberCount?.(guildId);
            if (!counts) return roles;
            for (const {id} of roles) {
                const count = counts[id];
                if (id !== guildId && Number.isSafeInteger(count) && count >= 0) knownCounts.set(id, count);
            }
        } catch { return roles; } // Counts only improve ordering; never discard the verified roles.
        if (!knownCounts.size) return roles;

        const ranked = roles.map(role => [role.id === guildId ? Infinity : knownCounts.get(role.id) ?? -1, role]);
        return ranked.sort((a, b) => b[0] - a[0]).map(([, role]) => role);
    }

    async function requestRoleMemberCounts(guildId) {
        if (guildId !== getGuildId() || pendingRoleCounts.has(guildId)) return;
        pendingRoleCounts.add(guildId);
        try {
            if (guildRoleMemberCounts?.shouldFetch?.(guildId) !== true) return;
            fetchGuildRoleMemberCounts ??= webpack.getByStrings?.("GUILD_ROLE_MEMBER_COUNT_FETCH_START", {searchExports: true});
            if (isFunction(fetchGuildRoleMemberCounts)) await fetchGuildRoleMemberCounts(guildId);
        } catch {
            // The picker can still use the native role order when Discord cannot load counts.
        } finally {
            pendingRoleCounts.delete(guildId);
        }
    }

    function can(permission, channel) {
        return permissions?.can?.(permission, channel) === true;
    }

    function isVisibleVoice(channel, guildId, includeStages = false) {
        return (channel?.type === GUILD_VOICE || (includeStages && channel?.type === GUILD_STAGE_VOICE)) &&
            channel.guild_id === guildId && can(VIEW_CHANNEL, channel);
    }

    // Presentation only: keep a valid host label verbatim; never stringify a partially loaded field.
    const roomLabel = value => typeof value === "string" &&
        /[^\p{White_Space}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u115f\u1160\u2800\u3164\uffa0]/u.test(value) ? value : null;
    function keepVisibleChannels(guildId, results, excludedCategoryIds, joinableOnly) {
        if (guildId !== getGuildId()) return [];
        const visible = [];
        for (const result of results) {
            const id = result?.id;
            if (!isNonblankId(id)) continue;
            const channel = channels?.getChannel?.(id);
            if (channel?.id !== id || !isVisibleVoice(channel, guildId) || isExcludedCategory(channel, excludedCategoryIds)) continue;
            const userLimit = getUserLimit(channel);
            const joinable = !result.connected && canJoin(channel, result.occupantCount, userLimit);
            if (joinableOnly && !joinable && !result.connected) continue;
            const category = getVisibleCategory(guildId, channel.parent_id);
            const categoryId = category?.id ?? null;
            const categoryName = roomLabel(category?.name);
            visible.push(result.categoryId === categoryId && result.category === categoryName &&
                result.joinable === joinable && result.userLimit === userLimit
                ? result : {...result, categoryId, category: categoryName, joinable, userLimit});
        }
        return visible.length === results.length && visible.every((result, index) => result === results[index])
            ? results : visible;
    }

    function getTrackedChannel(channelId, guildId, membership) {
        const channel = channelId && channels?.getChannel?.(channelId);
        if (!channel?.guild_id || channel.id !== channelId ||
            !isVisibleVoice(channel, guildId ?? channel.guild_id, true)) return null;
        if (membership === undefined) membership = guilds?.getGuilds?.();
        const guild = membership ? membership[channel.guild_id] : guilds?.getGuild?.(channel.guild_id);
        return guild && !guild.unavailable ? {channel, guild} : null;
    }

    const denied = (state, id) => state?.discoverable === false || (state?.userId != null && state.userId !== id);
    const rosterMatchesUser = (state, id, channelId) =>
        state?.discoverable === true && state.channelId === channelId && !denied(state, id);

    function indexRoster(states) {
        if (!Array.isArray(states)) return states;
        const index = Object.create(null);
        for (const state of states) {
            const id = state?.userId;
            if (typeof id !== "string") continue;
            // An array with contradictory states cannot establish a unique location.
            const previous = index[id];
            index[id] = previous && (previous.channelId !== state.channelId || previous.discoverable !== state.discoverable)
                ? {userId: id, discoverable: false} : state;
        }
        return index;
    }

    // Keep reads local to one synchronous snapshot. A click always starts a new lookup.
    function trackingLookup() {
        const membership = guilds?.getGuilds?.() ?? null;
        const available = Object.values(membership ?? {}).filter(isListedGuild);
        const index = voiceStates?.getAllVoiceStates?.();
        const records = new Map();
        const rosters = new Map();
        const hasGuildLookup = isFunction(voiceStates?.getDiscoverableVoiceState);

        function roster(channelId) {
            if (!rosters.has(channelId)) rosters.set(channelId, indexRoster(readRoster(channelId)));
            return rosters.get(channelId);
        }

        function find(id, hint) {
            const global = isFunction(voiceStates?.getDiscoverableVoiceStateForUser)
                ? voiceStates.getDiscoverableVoiceStateForUser(id) : voiceStates?.getVoiceStateForUser?.(id);
            if (denied(global, id)) return null;
            const direct = getTrackedChannel(global?.channelId, null, membership);
            if (direct) return direct;

            let found = Boolean(global?.channelId);
            for (const {id: guildId} of available) {
                if (!index && !records.has(guildId)) records.set(guildId, voiceStates?.getVoiceStates?.(guildId));
                const indexed = (index ? index[guildId] : records.get(guildId))?.[id];
                if (!indexed) continue;
                if (denied(indexed, id)) {
                    found = true;
                    continue;
                }
                if (!indexed.channelId) continue;
                found = true;
                const state = hasGuildLookup ? voiceStates.getDiscoverableVoiceState(guildId, id) : indexed;
                if (denied(state, id) || (!hasGuildLookup && state.discoverable !== true)) continue;
                const location = getTrackedChannel(state?.channelId, guildId, membership);
                if (location) return location;
            }
            if (found || !hint) return null;

            const {guildId, channelId} = hint;
            const state = voiceStates?.getDiscoverableVoiceState?.(guildId, id);
            if (denied(state, id)) return null;
            if (state?.channelId) return getTrackedChannel(state.channelId, guildId, membership);
            if (denied(voiceStates?.getVoiceState?.(guildId, id), id) ||
                denied(voiceStates?.getVoiceStateForUser?.(id), id)) return null;
            const location = getTrackedChannel(channelId, guildId, membership);
            if (!location) return null;
            const entry = roster(channelId)?.[id];
            return rosterMatchesUser(entry, id, channelId) ? location : null;
        }
        return {find, roster, guildCount: membership ? available.length : null};
    }

    function getTrackingSnapshot(trackedUsers, rosterMatches) {
        const {find, roster, guildCount} = trackingLookup();
        const rooms = new Map();
        const current = selectedChannel?.getVoiceChannelId?.();
        const entries = Object.entries(trackedUsers).map(([id, savedName]) => {
            const name = getRosterUserName(id, savedName);
            const location = find(id, rosterMatches?.get(id));
            if (!location) return {id, name};
            const {channel, guild} = location;
            const channelId = channel.id;
            if (!rooms.has(channelId)) {
                const connected = current === channelId;
                rooms.set(channelId, {guildId: channel.guild_id, guildName: guild.name, channelId,
                    channelName: channel.name, connected, joinable: !connected && canJoinTrackedChannel(channel, roster)});
            }
            return {id, name, ...rooms.get(channelId)};
        });
        return {entries, guildCount};
    }

    function scanTrackingRosters(trackedUsers) {
        if (!isFunction(voiceStates?.getVoiceStatesForChannel) || !isFunction(guilds?.getGuilds) ||
            !isFunction(permissions?.can) || !isFunction(channels?.getChannel) ||
            !(isFunction(guildChannels?.getChannels) || isFunction(channels?.getMutableGuildChannelsForGuild))) return null;
        return scanAvailableRosters(getGuildChoices(), new Set(Object.keys(trackedUsers)));
    }

    function* scanAvailableRosters(guildChoices, remaining) {
        const checkedGuilds = [];
        const matches = new Map();
        for (const guild of guildChoices) {
            yield;
            const checked = new Set();
            const candidates = channels.getMutableGuildChannelsForGuild?.(guild.id);
            for (const candidate of candidates ? Object.values(candidates) : getVoiceCandidates(guild.id)) {
                yield;
                const channelId = candidate?.id;
                if (checked.has(channelId) || !getTrackedChannel(channelId, guild.id)) continue;
                const states = voiceStates.getVoiceStatesForChannel(channelId);
                if (!states || typeof states !== "object") continue;
                checked.add(channelId);
                const entries = indexRoster(states);
                for (const id of remaining) {
                    if (rosterMatchesUser(entries[id], id, channelId)) {
                        matches.set(id, {guildId: guild.id, channelId});
                        remaining.delete(id);
                    }
                }
                // Once every location is known, one readable roster per guild proves coverage.
                if (!remaining.size) break;
            }
            if (checked.size) checkedGuilds.push(guild);
        }
        return {checkedGuilds, matches, guildCount: guildChoices.length};
    }

    function getCurrentTrackedChannel(userId, guildId, channelId) {
        const channel = trackingLookup().find(userId, {guildId, channelId})?.channel;
        return channel?.id === channelId && channel.guild_id === guildId ? channel : null;
    }

    function getVoiceCandidates(guildId, guildChannelList = guildChannels?.getChannels?.(guildId)) {
        const vocal = guildChannelList?.VOCAL;
        return Array.isArray(vocal) ? vocal.map((item) => item?.channel) :
            Object.values(channels?.getMutableGuildChannelsForGuild?.(guildId) ?? {});
    }

    function isVisibleCategory(category, guildId) {
        return category?.type === GUILD_CATEGORY && category.guild_id === guildId &&
            typeof category.id === "string" && category.id !== "null" && can(VIEW_CHANNEL, category);
    }

    function categoryAtParentId(id) {
        const entry = id ? channels?.getChannel?.(id) : null;
        return entry?.id === id ? entry : null;
    }

    function getVisibleCategory(guildId, categoryId) {
        const category = categoryAtParentId(categoryId);
        return isVisibleCategory(category, guildId) ? category : null;
    }

    function isExcludedCategory(channel, excludedCategoryIds) {
        return Boolean(channel?.parent_id && excludedCategoryIds?.has(channel.parent_id));
    }

    function getCategories(guildId) {
        if (!guildId || guildId !== getGuildId()) return [];
        const guildChannelList = guildChannels?.getChannels?.(guildId);
        const categoryEntries = guildChannelList?.[GUILD_CATEGORY];
        let candidates;
        if (Array.isArray(categoryEntries)) {
            candidates = categoryEntries.map((item) => item?.channel);
        } else {
            const entries = Object.values(channels?.getMutableGuildChannelsForGuild?.(guildId) ?? {});
            candidates = entries.filter((channel) => channel?.type === GUILD_CATEGORY);
            if (!candidates.length) {
                const parentIds = new Set();
                for (const channel of getVoiceCandidates(guildId, guildChannelList)) {
                    if (channel?.parent_id && isVisibleVoice(channel, guildId)) parentIds.add(channel.parent_id);
                }
                candidates = [...parentIds].map(categoryAtParentId).filter(Boolean);
            }
            candidates.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
        }

        const categories = new Map();
        for (const category of candidates) {
            if (isVisibleCategory(category, guildId) && !categories.has(category.id)) {
                categories.set(category.id, {id: category.id, name: typeof category.name === "string" ? category.name : ""});
            }
        }
        return [...categories.values()];
    }


    function readRoster(channelId) {
        try {
            const states = voiceStates?.getVoiceStatesForChannel?.(channelId);
            return states && typeof states === "object" ? states : null;
        } catch {
            return null;
        }
    }

    function getVoiceOccupants(channelId, read = readRoster) {
        const states = read(channelId);
        if (!states) return null;
        const occupants = new Map();
        const keyed = !Array.isArray(states);
        for (const key in states) {
            if (!Object.hasOwn(states, key)) continue;
            const state = states[key];
            if (!state || typeof state !== "object" || Array.isArray(state)) continue;
            if (state.channelId !== undefined && state.channelId !== channelId) continue;
            const id = state.userId ?? (keyed && state.channelId === channelId ? key : null);
            if (isNonblankId(id)) occupants.set(id, state);
        }
        return occupants;
    }

    function hasMatchingMedia(occupants, {cameraOnly, streamOnly}) {
        for (const state of occupants.values()) {
            if ((!cameraOnly || state.selfVideo === true) && (!streamOnly || state.selfStream === true)) return true;
        }
        return false;
    }

    function getMatchingOccupants(guildId, roleId, occupants, selfId, excludedIds, {cameraOnly, streamOnly}) {
        const members = [], others = [];
        let roleMatchCount = 0, matchCount = 0, excludedMatchCount = 0, visibleMatchCount = 0;
        let cameraCount = 0, streamCount = 0;
        for (const [id, state] of occupants) {
            const camera = state.selfVideo === true;
            const stream = state.selfStream === true;
            if (camera) cameraCount++;
            if (stream) streamCount++;
            const member = guildMembers?.getMember?.(guildId, id);
            const hasRole = Boolean(roleId && (roleId === guildId ||
                (Array.isArray(member?.roles) && member.roles.includes(roleId))));
            if (hasRole) roleMatchCount++;
            const self = id === selfId;
            const excluded = !self && excludedIds?.has(id);
            if (!excluded) {
                const mute = state.mute === true ? "server" : state.selfMute === true ? "self" : null;
                const deaf = state.deaf === true ? "server" : state.selfDeaf === true ? "self" : null;
                (hasRole ? members : others).push({id, name: self ? "Вы" : member?.nick, hasRole, self, camera, stream, mute, deaf});
            }
            if ((roleId && !hasRole) || (cameraOnly && !camera) || (streamOnly && !stream)) continue;
            matchCount++;
            if (excluded) excludedMatchCount++;
            else if (!self) visibleMatchCount++;
        }
        return {members: members.concat(others), roleMatchCount, matchCount, excludedMatchCount, visibleMatchCount,
            cameraCount, streamCount};
    }

    function getUserLimit(channel) {
        return channel.userLimit ?? channel.user_limit ?? 0;
    }

    function canJoin(channel, occupantCount, userLimit) {
        return hasVoiceAction() && can(CONNECT, channel) &&
            (userLimit <= 0 || occupantCount < userLimit || can(MOVE_MEMBERS, channel));
    }

    function canJoinTrackedChannel(channel, read) {
        const limit = getUserLimit(channel);
        const count = limit > 0 ? getVoiceOccupants(channel.id, read)?.size : 0;
        return count !== undefined && canJoin(channel, count, limit);
    }

    function connectToVoice(channel, feedbackCurrent) {
        const request = voiceConnect.handleVoiceConnect({channel, connected: false});
        // The native confirmation promise can remain pending when its dialog is dismissed.
        Promise.resolve(request).catch((error) => {
            console.warn("[Bomzhikhi]", error);
            if (feedbackCurrent && !feedbackCurrent()) return;
            api.UI?.showToast?.("Не удалось подключиться к голосовому каналу.", {type: "error"});
        });
        return request !== false;
    }

    function navigateToChannel(guildId, channelId, canAct) {
        if (!isFunction(transitionToChannelPath)) {
            const navigation = webpack.getByKeys?.("transitionTo", "replaceWith", "getHistory", {searchExports: true});
            transitionToChannelPath = isFunction(navigation?.transitionTo)
                ? navigation.transitionTo.bind(navigation)
                : webpack.getByStrings?.("transitionTo -", {searchExports: true});
        }
        if (!isFunction(transitionToChannelPath) || (canAct && !canAct())) return false;
        return transitionToChannelPath(`/channels/${encodeURIComponent(guildId)}/${encodeURIComponent(channelId)}`) !== false;
    }

    function getChannels(guildId, roleId, excludedIds, excludedCategoryIds, filters = {}) {
        rosterUserNames = new Map();
        const mediaFiltered = filters.cameraOnly || filters.streamOnly;
        const matchingRequired = roleId || mediaFiltered || (filters.browseOccupied && !filters.joinableOnly);
        if ((!matchingRequired && !filters.joinableOnly) || !guildId || guildId !== getGuildId()) return [];
        const selfId = getCurrentUserId();
        if (!selfId) return [];
        const selected = selectedChannel?.getVoiceChannelId?.();
        const currentChannelId = isNonblankId(selected) ? selected : null;
        const candidates = getVoiceCandidates(guildId);
        const currentChannel = currentChannelId ? channels?.getChannel?.(currentChannelId) : null;
        const voiceChannels = currentChannelId
            ? (currentChannel?.id === currentChannelId ? [currentChannel] : candidates.filter(channel => channel?.id === currentChannelId))
                .concat(candidates.filter(channel => channel?.id !== currentChannelId))
            : candidates;
        const results = [];
        let unnamed;
        const emittedIds = voiceChannels.length > 1 ? new Set() : null;

        for (const channel of voiceChannels) {
            const id = channel?.id;
            if (!isNonblankId(id) || isExcludedCategory(channel, excludedCategoryIds) || !isVisibleVoice(channel, guildId)) continue;
            if (emittedIds?.has(id)) continue;
            const connected = currentChannelId === id;
            const occupants = getVoiceOccupants(id);
            if (!occupants) continue;
            const occupantCount = occupants.size;
            if (!occupantCount && matchingRequired && !connected) continue;
            const userLimit = getUserLimit(channel);
            const joinable = !connected && canJoin(channel, occupantCount, userLimit);
            if (!connected && filters.joinableOnly && !joinable) continue;
            if (mediaFiltered && !hasMatchingMedia(occupants, filters)) continue;
            const {members, visibleMatchCount, ...matches} = getMatchingOccupants(guildId, roleId, occupants, selfId, excludedIds, filters);
            if (connected ? mediaFiltered && !matches.matchCount : matchingRequired && !visibleMatchCount) continue;
            for (const member of members) {
                if (member.name) continue;
                member.name = getRosterUserName(member.id);
                rosterUserNames.set(member.id, member.name);
            }
            const category = getVisibleCategory(guildId, channel.parent_id);
            emittedIds?.add(id);
            const row = {
                id,
                name: roomLabel(channel.name),
                category: roomLabel(category?.name),
                categoryId: category?.id ?? null,
                connected,
                occupantCount,
                userLimit,
                joinable,
                ...matches,
                members
            };
            results.push(row);
            if (row.name === null) (unnamed ??= []).push(row);
        }
        if (unnamed) labelUnnamedRooms(results, unnamed);
        return results;
    }

    function subscribe(stores, listener, beforeQueue) {
        const observed = [...new Set(stores)].filter(store =>
            isFunction(store?.addChangeListener) && isFunction(store?.removeChangeListener));
        let queued = false;
        const onChange = () => {
            if (!listener) return;
            beforeQueue?.();
            if (queued) return;
            queued = true;
            queueMicrotask(() => {
                queued = false;
                listener?.();
            });
        };
        return withSubscriptions(own => {
            own(() => { listener = beforeQueue = null; });
            for (const store of observed) {
                own(() => store.removeChangeListener(onChange));
                store.addChangeListener(onChange);
            }
        });
    }

    function subscribeDistinct(stores, read, listener, rendered, needsRecovery, key) {
        const keyOf = key ?? (value => value);
        let previous = rendered ?? keyOf(read());
        const check = () => {
            const value = read(), next = keyOf(value);
            if (next === previous && !needsRecovery?.(next)) return;
            previous = next;
            if (key) listener(value); else listener();
        };
        const unsubscribe = subscribe(stores, check);
        if (rendered !== undefined) {
            // A store may change while registering the listener; compare once it is attached.
            try { check(); } catch (error) { unsubscribe(); throw error; }
        }
        return unsubscribe;
    }

    return {
        refresh,
        getGuildId,
        getNativeGuildId,
        getGuildChoices,
        getGuildSnapshot,
        getCurrentUserId,
        getRoomSession,
        isCurrentRoomSession: owner => Boolean(owner && owner === ordinaryOwner),
        browseGuild,
        resetBrowsedGuild() { browsedGuildId = null; },
        getProblem,
        getRoles,
        hasRole: (guildId, roleId) => typeof roleId === "string" && getRoleList(guildId)?.some(role => role?.id === roleId) === true,
        sortRolesByMembership,
        requestRoleMemberCounts,
        getCategories,
        getTrackingSnapshot,
        resolveTrackingUser,
        scanTrackingRosters,
        subscribeTracked(listener, trackedUsers) {
            const names = new Map(Object.entries(trackedUsers).map(([id, savedName]) => [id, getRosterUserName(id, savedName)]));
            return withSubscriptions(own => {
                own(subscribe([voiceStates, selectedGuild, selectedChannel, permissions, channels, guilds], listener));
                own(subscribe([users], () => {
                    let changed = false;
                    for (const [id, name] of names) {
                        const next = getRosterUserName(id, trackedUsers[id]);
                        if (next === name) continue;
                        names.set(id, next);
                        changed = true;
                    }
                    if (changed) listener();
                }));
            });
        },
        getChannels,
        keepVisibleChannels,
        subscribeGuild(listener, catalogUnavailable, onCatalogFrame) {
            return withSubscriptions(own => {
                own(subscribeDistinct([selectedGuild, guilds, sortedGuilds],
                    () => {
                        try {
                            const frame = getGuildSnapshot();
                            return frame && {frame, key: JSON.stringify(frame)};
                        } catch { return null; }
                    }, sample => onCatalogFrame ? onCatalogFrame(sample?.frame ?? null) : listener(), undefined,
                    key => catalogUnavailable && (key !== null ? catalogUnavailable() : onCatalogFrame && !catalogUnavailable()),
                    sample => sample?.key ?? null));
                let previous = getRoomSession();
                own(subscribe([users], () => {
                    if (previous !== ordinaryOwner) { previous = ordinaryOwner; listener(); }
                }, getRoomSession));
            });
        },
        subscribeChannelRosters(listener) {
            return withSubscriptions(own => {
                own(subscribe([voiceStates, selectedChannel, guildMembers], listener));
                let accountId = getCurrentUserId();
                own(subscribe([users], () => {
                    const nextAccountId = getCurrentUserId();
                    let changed = nextAccountId !== accountId;
                    accountId = nextAccountId;
                    for (const [id, name] of rosterUserNames) {
                        const next = getRosterUserName(id);
                        if (next === name) continue;
                        rosterUserNames.set(id, next);
                        changed = true;
                    }
                    if (changed) listener();
                }));
            });
        },
        subscribeChannelAccess(listener) {
            return subscribe([permissions, channels, guildChannels], listener);
        },
        subscribeRoles(listener, rendered, guildId) {
            const read = () => readPanelRoles(getRoles, guildId === undefined ? getGuildId() : guildId);
            return subscribeDistinct([guildRoles], () => JSON.stringify(read()), listener, rendered);
        },
        subscribeRoleCounts(listener) {
            return subscribe([guildRoleMemberCounts], listener);
        },
        subscribeSidebarChanges(listener) {
            return subscribe([selectedGuild, selectedChannel, channels, permissions], listener);
        },
        isVisibleSidebarChannel(guildId, channelId) {
            const available = guilds?.getGuilds?.();
            if (available && (!available[guildId] || available[guildId].unavailable)) return false;
            const channel = channels?.getChannel?.(channelId);
            return channel?.id === channelId && isVisibleVoice(channel, guildId, true);
        },
        isSidebarItemInGuild(guildId, channelId) {
            return channels?.getChannel?.(channelId)?.guild_id === guildId;
        },
        getSidebarChannelPosition(guildId, channelId) {
            channelList ??= webpack.getStore("ChannelListStore");
            const list = channelList?.getGuildWithoutChangingGuildActionRows?.(guildId)?.guildChannels;
            return list?.getSectionRowsFromChannel?.(channelId)?.find(({section, row}) =>
                Number.isInteger(section) && section >= 0 && Number.isInteger(row) && row >= 0);
        },
        revealSidebarCategory(guildId, channelId) {
            const channel = channels?.getChannel?.(channelId);
            if (channel?.id !== channelId || !isVisibleVoice(channel, guildId, true)) return false;
            categoryCollapse ??= webpack.getStore("CategoryCollapseStore");
            voiceCategoryCollapse ??= webpack.getStore("ChannelListVoiceCategoryStore");
            const parentId = channel.parent_id;
            const expandParent = parentId && categoryCollapse?.isCollapsed?.(parentId);
            const expandVoice = guilds?.getGuild?.(guildId)?.optInEnabled === true &&
                voiceCategoryCollapse?.isVoiceCategoryCollapsed?.(guildId);
            if (!expandParent && !expandVoice) return false;
            dispatchCategory ??= webpack.getByKeys?.("dispatch", "subscribe", "wait", {searchExports: true});
            if (!isFunction(dispatchCategory?.dispatch)) return false;
            if (expandParent) dispatchCategory.dispatch({type: "CATEGORY_EXPAND", id: parentId});
            if (expandVoice) dispatchCategory.dispatch({type: "VOICE_CATEGORY_EXPAND", guildId, expand: true});
            return true;
        },
        openChannelOnServer(guildId, channelId) {
            if (!isNonblankId(channelId) || !guildId || guildId !== getGuildId()) return false;
            try {
                const channel = channels?.getChannel?.(channelId);
                if (channel?.id !== channelId) return false;
                if (!isVisibleVoice(channel, guildId)) return false;
                return navigateToChannel(guildId, channelId);
            } catch {
                return false;
            }
        },
        openTrackedChannel(userId, guildId, channelId, canAct) {
            try {
                return Boolean(getCurrentTrackedChannel(userId, guildId, channelId)) && navigateToChannel(guildId, channelId, canAct);
            } catch {
                return false;
            }
        },
        joinTrackedChannel(userId, guildId, channelId, canAct) {
            try {
                const channel = getCurrentTrackedChannel(userId, guildId, channelId);
                if (!channel || selectedChannel?.getVoiceChannelId?.() === channelId ||
                    !canJoinTrackedChannel(channel) || (canAct && !canAct())) return false;
                return connectToVoice(channel, canAct);
            } catch {
                return false;
            }
        },
        async openMemberProfile(userId, {guildId, channelId, onModalClose, canAct} = {}) {
            if (!isDiscordUserId(userId)) return false;
            try {
                const membership = guilds?.getGuilds?.();
                if (guildId && membership && (!membership[guildId] || membership[guildId].unavailable)) {
                    guildId = undefined;
                    channelId = undefined;
                }
                if (channelId) {
                    const channel = channels?.getChannel?.(channelId);
                    if (!channel || channel.guild_id !== guildId || !can(VIEW_CHANNEL, channel)) {
                        guildId = undefined;
                        channelId = undefined;
                    }
                }
                if (!isFunction(openUserProfileModal)) {
                    const profiles = webpack.getByKeys?.("openUserProfileModal", {searchExports: true});
                    openUserProfileModal = isFunction(profiles?.openUserProfileModal)
                        ? profiles.openUserProfileModal.bind(profiles)
                        : webpack.getByStrings?.('type:"USER_PROFILE_MODAL_OPEN"', {searchExports: true});
                }
                if (!isFunction(openUserProfileModal) || (canAct && !canAct())) return false;
                return await openUserProfileModal({userId, guildId, channelId, onModalClose}) !== false;
            } catch {
                return false;
            }
        },
        join(guildId, channelId, roleId, excludedIds, excludedCategoryIds, filters = {}, feedbackCurrent) {
            if (!isNonblankId(channelId) || !guildId || guildId !== getGuildId()) return false;
            try {
                const channel = channels?.getChannel?.(channelId);
                if (channel?.id !== channelId) return false;
                if (isExcludedCategory(channel, excludedCategoryIds) || !isVisibleVoice(channel, guildId)) return false;
                if (selectedChannel?.getVoiceChannelId?.() === channelId) return false;
                const userLimit = getUserLimit(channel);
                const selfId = getCurrentUserId();
                if (!selfId) return false;
                const occupants = getVoiceOccupants(channelId);
                // Unknown occupancy cannot establish a free seat or a participant match.
                if (!canJoin(channel, occupants?.size ?? userLimit, userLimit)) return false;
                if (roleId != null || filters.cameraOnly || filters.streamOnly || (filters.browseOccupied && !filters.joinableOnly)) {
                    if (!occupants || !getMatchingOccupants(guildId, roleId, occupants, selfId, excludedIds, filters).visibleMatchCount) {
                        return false;
                    }
                }
                return connectToVoice(channel, feedbackCurrent);
            } catch {
                return false;
            }
        }
    };
}

// @end-addon-only
const hostModalSelector = ':is([aria-modal="true"], .bd-modal-wrapper):not([hidden], [aria-hidden="true"], #bomzhikhi-root *)';
// Each row is [token, dark, light]; an omitted light value inherits the dark default.
const themeDeclarations = column => [
    ["panel", "#1a1b23", "#fcfbff"],
    ["surface", "#242630", "#f2f0f8"],
    ["input", "#181922", "#fff"],
    ["hover", "#303241", "#e8e4f2"],
    ["border", "#404252", "#bdb7cb"],
    ["control-border", "#746f86", "#8e859c"],
    ["divider", "#323442", "#dbd6e6"],
    ["text", "#f6f4fb", "#242133"],
    ["muted", "#b4b5c7", "#5c576f"],
    ["accent", "#c2b4ff", "#5c40ad"],
    ["focus", "#c4b7ff", "#6545c5"],
    ["selected", "#322b4b", "#ebe2fd"],
    ["primary", "#6c50cd", "#6046bc"],
    ["primary-hover", "#765ad3", "#5138a8"],
    ["primary-text", "#fff"],
    ["favorite", "#ffd479", "#835707"],
    ["connected", "#a5eedc", "#245e55"],
    ["connected-surface", "#1e3031", "#e7f5f0"],
    ["connected-border", "#447973", "#80a89b"],
    ["error", "#ffb0bb", "#a02140"],
    ["camera", "#96eac5", "#17674e"],
    ["stream", "#a8ccff", "#23588d"]
].reduce((css, token) => token[column] ? css + `
    --bomzhikhi-${token[0]}: ${token[column]};` : css, "");
const scope = "#bomzhikhi-root";
const panelCss = `
${scope} {${themeDeclarations(1)}
    color-scheme: dark;
}
.theme-light #bomzhikhi-root {${themeDeclarations(2)}
    color-scheme: light;
}
${scope} .bomzhikhi-panel {
    position: fixed;
    inset-inline-end: 18px;
    inset-block-end: 72px;
    z-index: 10000;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    width: min(420px, calc(100vw - 36px));
    max-height: calc(100vh - 90px);
    max-height: calc(100dvh - 90px);
    color: var(--bomzhikhi-text);
    background: var(--bomzhikhi-panel);
    border: 1px solid var(--bomzhikhi-border);
    border-radius: 16px;
    box-shadow: 0 16px 48px #10101a50;
    overflow: hidden;
    font: 14px/1.4 var(--font-primary, "Segoe UI", sans-serif);
}
body:has(${hostModalSelector}) #bomzhikhi-root .bomzhikhi-panel {
    z-index: 0;
    interactivity: inert;
    pointer-events: none;
}
@supports not (interactivity: inert) {
    body:has(${hostModalSelector}) #bomzhikhi-root .bomzhikhi-panel {
        visibility: hidden;
    }
}
${scope} .bomzhikhi-panel.bomzhikhi-positioned {
    inset: auto;
    left: var(--bomzhikhi-left);
    top: var(--bomzhikhi-top);
}
${scope} .bomzhikhi-panel * { box-sizing: border-box; }
${scope} .bomzhikhi-header {
    display: flex;
    align-items: center;
    padding-inline-end: 14px;
    border-bottom: 1px solid var(--bomzhikhi-divider);
}
${scope} .bomzhikhi-header-main {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 12px 10px;
    cursor: grab;
    touch-action: none;
    user-select: none;
}
${scope} .bomzhikhi-header-main:active { cursor: grabbing; }
${scope} .bomzhikhi-guild-avatar {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    color: var(--bomzhikhi-accent);
    background: var(--bomzhikhi-selected);
    border-radius: 8px;
    overflow: hidden;
    font-size: 12px;
    font-weight: 750;
}
${scope} .bomzhikhi-guild-avatar img { width: 100%; height: 100%; object-fit: cover; }
${scope} .bomzhikhi-header .bomzhikhi-guild-button {
    flex: none;
    margin-inline-start: 14px;
    padding: 2px;
    width: 36px;
    height: 36px;
}
${scope} .bomzhikhi-guild-button[aria-expanded="true"] { border-color: var(--bomzhikhi-accent); }
${scope} .bomzhikhi-guild-picker {
    padding: 9px 14px;
    border-bottom: 1px solid var(--bomzhikhi-divider);
}
${scope} .bomzhikhi-guild-options {
    display: grid;
    gap: 3px;
    list-style: none;
    margin: 5px 0 0;
    padding: 0;
    max-height: min(200px, 32vh);
    overflow: auto;
}
${scope} .bomzhikhi-guild-picker .bomzhikhi-guild-option {
    width: 100%;
    justify-content: flex-start;
    border-color: transparent;
    overflow-wrap: anywhere;
}
${scope} .bomzhikhi-guild-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 4px;
}
${scope} .bomzhikhi-guild-group-title {
    padding: 4px 8px 1px;
    color: var(--bomzhikhi-muted);
    font-size: 12px;
    font-weight: 650;
}
${scope} .bomzhikhi-guild-option[aria-pressed="true"] {
    background: var(--bomzhikhi-selected);
    border-color: var(--bomzhikhi-accent);
}
${scope} :is(.bomzhikhi-title, .bomzhikhi-subtitle) { margin: 0; }
${scope} .bomzhikhi-title { font-size: 18px; font-weight: 750; line-height: 1.2; }
${scope} .bomzhikhi-subtitle { color: var(--bomzhikhi-muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
${scope} .bomzhikhi-header-main > div { min-width: 0; }
${scope} .bomzhikhi-content {
    overflow-anchor: none;
    min-height: 0;
    padding: 0 14px;
    overflow: auto;
    overscroll-behavior: contain;
}
${scope} :is(.bomzhikhi-content, .bomzhikhi-role-scroll, .bomzhikhi-filters-body, .bomzhikhi-category-exclusions .bomzhikhi-members) {
    scrollbar-color: var(--bomzhikhi-border) transparent;
    scrollbar-width: thin;
}
${scope} .bomzhikhi-toolbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
    padding-block: 11px;
    border-bottom: 1px solid var(--bomzhikhi-divider);
}
${scope} .bomzhikhi-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
}
${scope} .bomzhikhi-panel svg { width: 16px; height: 16px; flex: none; }
${scope} .bomzhikhi-view-switches {
    display: flex;
    gap: 4px;
    padding: 0 14px;
    border-bottom: 1px solid var(--bomzhikhi-divider);
}
${scope} .bomzhikhi-view-switches .bomzhikhi-button {
    border: 0;
    border-radius: 4px 4px 0 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: var(--bomzhikhi-muted);
    font-size: 12px;
}
${scope} .bomzhikhi-view-switches .bomzhikhi-button[aria-pressed="true"] {
    border-bottom-color: var(--bomzhikhi-accent);
    color: var(--bomzhikhi-text);
}
${scope} .bomzhikhi-panel [hidden] { display: none; }
${scope} .bomzhikhi-watchlist { padding-block: 8px 12px; }
${scope} .bomzhikhi-watchlist .bomzhikhi-member { min-height: 45px; }
${scope} .bomzhikhi-watch-identity { flex: 1; min-width: 0; overflow-wrap: anywhere; }
${scope} .bomzhikhi-watch-identity .bomzhikhi-member-identity { flex-wrap: nowrap; }
${scope} .bomzhikhi-watch-location { display: block; }
${scope} .bomzhikhi-watch-coverage { margin-block-end: 8px; position: relative; }
${scope} .bomzhikhi-watch-coverage summary {
    cursor: pointer;
    padding-block: 6px;
    margin-inline-end: 36px;
}
${scope} .bomzhikhi-watch-coverage:has(.bomzhikhi-watch-add) summary { margin-inline-end: calc(42px + 8em); }
${scope} .bomzhikhi-watch-tools { display: flex; justify-content: flex-end; gap: 5px; }
${scope} .bomzhikhi-watch-coverage:has(details) .bomzhikhi-watch-tools {
    position: absolute;
    inset-block-start: 0;
    inset-inline-end: 0;
}
${scope} .bomzhikhi-watch-add { min-height: 30px; }
${scope} .bomzhikhi-watch-refresh {
    inline-size: 30px;
    block-size: 30px;
    padding: 5px;
}
${scope} .bomzhikhi-watch-refresh svg { inline-size: 16px; block-size: 16px; }
${scope} .bomzhikhi-watch-coverage p { margin-block: 6px; overflow-wrap: anywhere; }
${scope} .bomzhikhi-watch-add-form { margin-block-end: 8px; }
${scope} .bomzhikhi-watch-add-fields { display: flex; flex-wrap: wrap; gap: 5px; }
${scope} .bomzhikhi-watch-add-fields input { flex: 1 1 140px; min-width: 0; }
${scope} .bomzhikhi-watch-actions { display: flex; align-items: center; flex: none; gap: 4px; }
${scope} .bomzhikhi-member-actions { display: flex; flex: none; gap: 3px; }
${scope} .bomzhikhi-member-actions .bomzhikhi-button { padding-inline: 5px; }
${scope} .bomzhikhi-filter-switches {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 5px;
}
${scope} .bomzhikhi-filter-switches .bomzhikhi-filter-switch {
    position: relative;
    padding-inline: 4px;
    gap: 4px;
    font-size: 12px;
    color: var(--bomzhikhi-muted);
}
${scope} .bomzhikhi-filter-switches .bomzhikhi-filter-switch[data-active="true"] {
    border-color: var(--bomzhikhi-accent);
    background: var(--bomzhikhi-selected);
    color: var(--bomzhikhi-accent);
}
@media (forced-colors: active) {
    ${scope} .bomzhikhi-filter-switch[data-active="true"]::after {
        content: "";
        position: absolute;
        inset: auto 20% 4px;
        border-bottom: 2px solid currentColor;
        pointer-events: none;
    }
}
${scope} .bomzhikhi-filter-switch:has(input:focus-visible) {
    outline: 2px solid var(--bomzhikhi-focus);
    outline-offset: -2px;
}
${scope} :is(.bomzhikhi-availability-filter, .bomzhikhi-list-auto-refresh) {
    display: flex;
    align-items: center;
    justify-self: start;
    gap: 7px;
    color: var(--bomzhikhi-muted);
    font-size: 12px;
    cursor: pointer;
}
${scope} :is(.bomzhikhi-availability-filter, .bomzhikhi-list-auto-refresh) input {
    margin: 0;
    accent-color: var(--bomzhikhi-primary);
}
${scope} .bomzhikhi-refresh-options {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px 9px;
    margin-bottom: 8px;
}
${scope} .bomzhikhi-refresh-options :is(select, input[type="number"]) {
    font: inherit;
    font-size: 12px;
    min-height: 28px;
    padding: 2px 5px;
    border: 1px solid var(--bomzhikhi-control-border);
    border-radius: 5px;
    background: var(--bomzhikhi-surface);
    color: var(--bomzhikhi-text);
}
${scope} .bomzhikhi-refresh-options input[type="number"] { width: 76px; }
${scope} .bomzhikhi-section-title { margin: 0 0 6px; font-size: 13px; font-weight: 700; }
${scope} .bomzhikhi-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-height: 34px;
    max-width: 100%;
    padding: 4px 9px;
    border: 1px solid var(--bomzhikhi-control-border);
    border-radius: 7px;
    background: var(--bomzhikhi-surface);
    color: var(--bomzhikhi-text);
    font: inherit;
    font-weight: 600;
    text-align: start;
    cursor: pointer;
}
${scope} .bomzhikhi-button:hover:not(:disabled, [aria-disabled="true"]),
${scope} .bomzhikhi-channel-sort:hover {
    background: var(--bomzhikhi-hover);
}
${scope} .bomzhikhi-button:is(:disabled, [aria-disabled="true"]) { color: var(--bomzhikhi-muted); cursor: default; }
${scope} :is(.bomzhikhi-button, .bomzhikhi-search, .bomzhikhi-channel-sort, .bomzhikhi-panel, .bomzhikhi-section-title, summary, input):focus-visible {
    outline: 2px solid var(--bomzhikhi-focus);
    outline-offset: -2px;
}
${scope} :is(.bomzhikhi-close, .bomzhikhi-settings, .bomzhikhi-favorite-button, .bomzhikhi-reset-role, .bomzhikhi-refresh) {
    flex: none;
    width: 34px;
    padding-inline: 0;
    font-size: 20px;
    line-height: 1;
}
${scope} :is(.bomzhikhi-close, .bomzhikhi-settings) { border-color: transparent; background: transparent; color: var(--bomzhikhi-muted); }
${scope} :is(.bomzhikhi-close, .bomzhikhi-settings):hover { color: var(--bomzhikhi-text); }
${scope} .bomzhikhi-role-controls,
${scope} .bomzhikhi-results-header,
${scope} .bomzhikhi-results-actions {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
}
${scope} .bomzhikhi-role-button { flex: 1; min-width: 0; justify-content: space-between; }
${scope} .bomzhikhi-role-button > span[aria-hidden="true"] { flex: none; color: var(--bomzhikhi-muted); }
${scope} .bomzhikhi-role-button[aria-expanded="true"] {
    border-color: var(--bomzhikhi-accent);
    background: var(--bomzhikhi-selected);
}
${scope} .bomzhikhi-favorite-button { color: var(--bomzhikhi-muted); }
${scope} .bomzhikhi-favorite-button[aria-pressed="true"] {
    color: var(--bomzhikhi-favorite);
    border-color: currentColor;
    background: color-mix(in srgb, currentColor 16%, var(--bomzhikhi-surface));
}
${scope} .bomzhikhi-favorite-button[aria-pressed="true"] svg { fill: currentColor; }
${scope} .bomzhikhi-role-picker {
    grid-column: 1 / -1;
    padding: 7px;
    border: 1px solid var(--bomzhikhi-border);
    border-radius: 8px;
    background: var(--bomzhikhi-surface);
}
${scope} .bomzhikhi-search {
    width: 100%;
    min-height: 34px;
    padding: 5px 9px;
    border: 1px solid var(--bomzhikhi-control-border);
    border-radius: 6px;
    background: var(--bomzhikhi-input);
    color: var(--bomzhikhi-text);
    font: inherit;
}
${scope} .bomzhikhi-search::placeholder { color: var(--bomzhikhi-muted); opacity: 1; }
${scope} .bomzhikhi-role-scroll { max-height: 164px; margin-top: 5px; overflow: auto; overflow-anchor: none; }
${scope} .bomzhikhi-role-group-title { margin: 5px 6px 2px; color: var(--bomzhikhi-muted); font-size: 12px; }
${scope} :is(.bomzhikhi-role-list, .bomzhikhi-channels, .bomzhikhi-members) { padding: 0; margin: 0; list-style: none; }
${scope} .bomzhikhi-role-option {
    width: 100%;
    flex-direction: column;
    align-items: flex-start;
    gap: 0;
    padding-inline: 8px;
    border-color: transparent;
    background: transparent;
}
${scope} .bomzhikhi-role-option[aria-pressed="true"] {
    border-inline-start-color: var(--bomzhikhi-accent);
    background: var(--bomzhikhi-selected);
}
${scope} :is(.bomzhikhi-role-selection, .bomzhikhi-category-label) { display: grid; min-width: 0; overflow-wrap: anywhere; }
${scope} .bomzhikhi-role-label { display: flex; align-items: center; gap: 6px; min-width: 0; }
${scope} .bomzhikhi-role-icon { flex: none; width: 18px; height: 18px; object-fit: contain; }
${scope} .bomzhikhi-role-name { min-width: 0; overflow-wrap: anywhere; }
${scope} .bomzhikhi-role-id { color: var(--bomzhikhi-muted); font-size: 11px; overflow-wrap: anywhere; }
${scope} .bomzhikhi-results { padding-block: 10px 12px; }
${scope} .bomzhikhi-results-header { flex-wrap: wrap; justify-content: space-between; margin-bottom: 9px; }
${scope} .bomzhikhi-results-title { display: flex; align-items: center; gap: 6px; }
${scope} .bomzhikhi-results-title .bomzhikhi-section-title { margin: 0; font-size: 15px; }
${scope} :is(.bomzhikhi-results-count, .bomzhikhi-filters-count) {
    min-width: 20px;
    border-radius: 5px;
    padding: 1px 5px;
    background: var(--bomzhikhi-surface);
    color: var(--bomzhikhi-muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    text-align: center;
}
${scope} .bomzhikhi-results-actions { flex-wrap: wrap; }
${scope} .bomzhikhi-channel-sort {
    min-width: 0;
    max-width: 100%;
    min-height: 34px;
    padding-inline: 7px 4px;
    border: 1px solid var(--bomzhikhi-control-border);
    border-radius: 7px;
    color: var(--bomzhikhi-text);
    background: var(--bomzhikhi-surface);
    font: 600 12px/1.4 var(--font-primary, "Segoe UI", sans-serif);
    cursor: pointer;
}
${scope} .bomzhikhi-refresh-feedback:empty { margin: 0; }
${scope} .bomzhikhi-channel-group + .bomzhikhi-channel-group { margin-top: 11px; }
${scope} .bomzhikhi-channel-group > .bomzhikhi-section-title { color: var(--bomzhikhi-muted); font-size: 12px; }
${scope} .bomzhikhi-channels { display: grid; gap: 7px; }
${scope} .bomzhikhi-channel {
    position: relative;
    min-width: 0;
    padding: 8px 9px;
    border: 1px solid var(--bomzhikhi-divider);
    border-radius: 9px;
    background: var(--bomzhikhi-surface);
    cursor: pointer;
}
${scope} .bomzhikhi-channel:hover { border-color: var(--bomzhikhi-control-border); }
${scope} .bomzhikhi-channel:has(.bomzhikhi-channel-toggle:focus-visible) {
    outline: 2px solid var(--bomzhikhi-focus);
    outline-offset: -2px;
}
${scope} .bomzhikhi-channel-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    padding: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: inherit;
}
${scope} .bomzhikhi-channel[data-state="connected"] {
    border-color: var(--bomzhikhi-connected-border);
    background: var(--bomzhikhi-connected-surface);
}
${scope} .bomzhikhi-channel-header { display: flex; align-items: flex-start; gap: 8px; }
${scope} .bomzhikhi-channel-heading {
    display: grid;
    flex: 1;
    min-width: 0;
    gap: 2px;
}
${scope} .bomzhikhi-channel-title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    overflow-wrap: anywhere;
}
${scope} .bomzhikhi-channel-title svg { color: var(--bomzhikhi-muted); }
${scope} .bomzhikhi-channel-access { display: flex; align-items: center; gap: 7px; flex: none; }
${scope} .bomzhikhi-action-icon {
    flex: none;
    width: 32px;
    min-height: 32px;
    padding: 0;
    color: var(--bomzhikhi-muted);
}
${scope} .bomzhikhi-channel-category { padding-inline-start: 22px; }
${scope} :is(.bomzhikhi-channel-category, .bomzhikhi-channel-occupancy) {
    margin: 1px 0 0;
    overflow-wrap: anywhere;
    font-size: 12px;
}
${scope} .bomzhikhi-channel-occupancy { font-variant-numeric: tabular-nums; }
${scope} .bomzhikhi-channel-button {
    border-color: transparent;
    background: var(--bomzhikhi-primary);
    color: var(--bomzhikhi-primary-text);
    font-size: 12px;
}
${scope} .bomzhikhi-channel-button:hover:not(:disabled, [aria-disabled="true"]) { background: var(--bomzhikhi-primary-hover); }
${scope} .bomzhikhi-channel-button:focus-visible { outline-color: var(--bomzhikhi-primary-text); }
.theme-light #bomzhikhi-root .bomzhikhi-channel-button[aria-disabled="true"]:focus-visible { outline-color: var(--bomzhikhi-focus); }
${scope} .bomzhikhi-channel-button:is(:disabled, [aria-disabled="true"]) {
    background: var(--bomzhikhi-hover);
    border-color: var(--bomzhikhi-border);
}
${scope} .bomzhikhi-tag { color: var(--bomzhikhi-muted); font-size: 12px; }
${scope} .bomzhikhi-channel-header .bomzhikhi-tag {
    flex: none;
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    min-height: 32px;
    border: 1px solid var(--bomzhikhi-border);
    border-radius: 6px;
    font-weight: 650;
}
${scope} .bomzhikhi-tag[data-state="connected"] {
    border-color: var(--bomzhikhi-connected-border);
    color: var(--bomzhikhi-connected);
}
${scope} .bomzhikhi-channel-members {
    margin-top: 4px;
    padding-top: 4px;
    border-top: 1px solid var(--bomzhikhi-divider);
    cursor: default;
}
${scope} :is(.bomzhikhi-category-exclusions, .bomzhikhi-filters) > summary {
    display: flex;
    align-items: center;
    gap: 7px;
    min-height: 30px;
    border-radius: 5px;
    padding: 3px 5px;
    list-style: none;
    cursor: pointer;
}
${scope} summary::-webkit-details-marker { display: none; }
${scope} :is(.bomzhikhi-category-exclusions, .bomzhikhi-filters) > summary::before {
    content: "";
    flex: none;
    width: 6px;
    height: 6px;
    margin: 0 3px 2px 1px;
    border: solid currentColor;
    border-width: 0 1.5px 1.5px 0;
    transform: rotate(-45deg);
}
${scope} :is(.bomzhikhi-category-exclusions, .bomzhikhi-filters)[open] > summary::before {
    transform: rotate(45deg);
}
${scope} summary:hover { background: var(--bomzhikhi-hover); }
${scope} .bomzhikhi-channel-counters {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    margin-top: 4px;
    color: var(--bomzhikhi-muted);
    font-size: 12px;
    gap: 4px;
}
${scope} .bomzhikhi-channel-counter {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 2px 5px;
    border-radius: 5px;
    font-variant-numeric: tabular-nums;
    background: color-mix(in srgb, currentColor 10%, transparent);
}
${scope} .bomzhikhi-channel-counter svg { width: 13px; height: 13px; }
${scope} .bomzhikhi-channel-counter[data-kind="role"] { color: var(--bomzhikhi-accent); }
${scope} .bomzhikhi-channel-counter[data-kind="camera"] { color: var(--bomzhikhi-camera); }
${scope} .bomzhikhi-channel-counter[data-kind="stream"] { color: var(--bomzhikhi-stream); }
${scope} .bomzhikhi-channel-counter[data-empty="true"] { color: var(--bomzhikhi-muted); background: transparent; }
${scope} .bomzhikhi-hidden-count { font-size: 11px; }
${scope} .bomzhikhi-panel[data-compact="true"] .bomzhikhi-channels { gap: 4px; }
${scope} .bomzhikhi-panel[data-compact="true"] .bomzhikhi-channel { padding-block: 4px; }
${scope} .bomzhikhi-panel[data-compact="true"] .bomzhikhi-channel-members { margin-top: 1px; }
${scope} .bomzhikhi-member[data-has-role="true"] { color: var(--bomzhikhi-accent); }
${scope} .bomzhikhi-member-role {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 5px;
    background: var(--bomzhikhi-selected);
}
${scope} .bomzhikhi-member-media {
    display: inline-flex;
    align-items: center;
    flex: none;
    gap: 4px;
}
${scope} .bomzhikhi-member-media [data-kind="camera"] { color: var(--bomzhikhi-camera); }
${scope} .bomzhikhi-member-media [data-kind="stream"] { color: var(--bomzhikhi-stream); }
${scope} .bomzhikhi-member-media [data-source="self"] { color: var(--bomzhikhi-muted); }
${scope} .bomzhikhi-member-media [data-source="server"] { color: var(--bomzhikhi-error); }
${scope} .bomzhikhi-member-media svg { display: block; }
${scope} .bomzhikhi-channel-members .bomzhikhi-member-actions .bomzhikhi-button {
    width: 29px;
    min-height: 29px;
}
${scope} .bomzhikhi-member {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 7px;
    min-height: 31px;
    padding: 2px 2px 2px 5px;
}
${scope} .bomzhikhi-member + .bomzhikhi-member { border-top: 1px solid var(--bomzhikhi-divider); }
${scope} .bomzhikhi-member-name { min-width: 0; overflow-wrap: anywhere; }
${scope} .bomzhikhi-member-open {
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
}
${scope} .bomzhikhi-member-open:hover { text-decoration: underline; }
${scope} .bomzhikhi-member-open:focus-visible {
    outline: 2px solid var(--bomzhikhi-focus);
    outline-offset: 2px;
    border-radius: 2px;
}
${scope} .bomzhikhi-member-identity {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
    min-width: 0;
}
${scope} .bomzhikhi-member-profiles { display: inline-flex; gap: 4px; flex: none; }
${scope} .bomzhikhi-member-profiles .bomzhikhi-button {
    width: 24px;
    padding-inline: 0;
}
@media (hover: hover) and (pointer: fine) {
    ${scope} .bomzhikhi-member:not(:hover, :focus-within) :is(.bomzhikhi-member-profiles, .bomzhikhi-member-actions) {
        opacity: 0;
        pointer-events: none;
    }
}
${scope} .bomzhikhi-member-profiles img { width: 16px; height: 16px; object-fit: contain; }
${scope} .bomzhikhi-member .bomzhikhi-button:where(:not(.bomzhikhi-action-icon)) {
    flex: none;
    min-height: 26px;
    padding-block: 2px;
    background: transparent;
    color: var(--bomzhikhi-muted);
    font-size: 12px;
}
${scope} .bomzhikhi-member .bomzhikhi-button:where(:not(.bomzhikhi-action-icon)):hover {
    background: var(--bomzhikhi-hover);
    color: var(--bomzhikhi-text);
}
${scope} .bomzhikhi-muted { color: var(--bomzhikhi-muted); font-size: 12px; }
${scope} p.bomzhikhi-muted:not(.bomzhikhi-channel-category, .bomzhikhi-channel-occupancy, :empty) { margin: 5px 0; }
${scope} .bomzhikhi-error { color: var(--bomzhikhi-error); }
${scope} .bomzhikhi-empty {
    padding: 12px;
    border: 1px solid var(--bomzhikhi-divider);
    border-radius: 8px;
    background: var(--bomzhikhi-surface);
    color: var(--bomzhikhi-muted);
    overflow-wrap: anywhere;
}
${scope} .bomzhikhi-filters {
    flex: none;
    margin: 0 14px;
    border-top: 1px solid var(--bomzhikhi-divider);
    padding-block: 4px 6px;
}
${scope} .bomzhikhi-filters > summary { min-height: 34px; font-weight: 650; }
${scope} .bomzhikhi-filters-body {
    max-height: min(240px, 40vh);
    max-height: min(240px, 40dvh);
    padding: 4px 0;
    overflow: auto;
    overscroll-behavior: contain;
}
${scope} .bomzhikhi-category-exclusions > summary { font-size: 13px; font-weight: 600; }
${scope} .bomzhikhi-participant-exclusions { padding: 7px 5px 0; }
${scope} .bomzhikhi-category-exclusions .bomzhikhi-members { max-height: 164px; overflow: auto; }
${scope} .bomzhikhi-category-option {
    display: flex;
    gap: 7px;
    padding: 5px;
    cursor: pointer;
}
${scope} .bomzhikhi-category-option input {
    flex: none;
    width: 15px;
    height: 15px;
    margin: 2px 0;
    accent-color: var(--bomzhikhi-primary);
}
@media (max-width: 380px) {
    ${scope} .bomzhikhi-panel { inset-inline-end: 8px; width: calc(100vw - 16px); }
    ${scope} .bomzhikhi-content { padding-inline: 10px; }
    ${scope} .bomzhikhi-filters { margin-inline: 10px; }
}
@media (max-height: 430px) {
    ${scope} .bomzhikhi-panel {
        inset-block-end: 8px;
        max-height: calc(100vh - 16px);
        max-height: calc(100dvh - 16px);
    }
}
`;

function createPanel(api, adapter, React = api.React) {
    let unsavedPosition = null; // Only this plugin session, across dialog mounts.
    const { createElement: h, useEffect, useLayoutEffect, useMemo, useRef, useState } = React;
    const icons = {
        role: "M10 17v-2a4 4 0 0 0-8 0v2m7-9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm4-3a3 3 0 0 1 0 6m1 2a4 4 0 0 1 4 4",
        camera: "M11 8l6-3v10l-6-3M3 5h7a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
        stream: "M2 4h16v10H2zM10 14v3m-4 0h8",
        mute: "M8 5a2 2 0 0 1 4 0v5m-4-1v1a2 2 0 0 0 2 2m-5-2a5 5 0 0 0 7 4.6m3-4.6a5 5 0 0 1-.4 2M10 15v3m-3 0h6M2 2l16 16",
        deaf: "M3 12v-2a7 7 0 0 1 2-5m3-1.7A7 7 0 0 1 17 10v2M3 12h3v5H5a2 2 0 0 1-2-2v-3Zm11 0h3v3a2 2 0 0 1-2 2h-1v-5ZM2 2l16 16",
        voice: "M2 8h3l4-4v12l-4-4H2zm10-1a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10",
        enter: "M11 3h6v14h-6M2 10h10m-4-4 4 4-4 4",
        check: "m4 10 4 4 8-8",
        refresh: "M16.5 8A6.5 6.5 0 1 0 16 13m.5-9v4h-4",
        lock: "M5 9h10v8H5zm2 0V6a3 3 0 0 1 6 0v3",
        track: "M2 10c2-3.3 4.7-5 8-5s6 1.7 8 5c-2 3.3-4.7 5-8 5s-6-1.7-8-5Zm10.5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
        exclude: "M5 10h10m3 0a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
        star: "m10 1.8 2.5 5.1 5.6.8-4.05 3.95.95 5.55-5-2.65-5 2.65.95-5.55L1.9 7.7l5.6-.8Z",
        openChannel: "M9 4H4v12h12v-5m-7 0 7-7m-5 0h5v5",
        add: "M10 4v12M4 10h12"
    };
    const iconNodes = typeof h === "function" ? Object.fromEntries(Object.entries(icons).map(([name, d]) => [name, h("svg", {viewBox: "0 0 20 20", "aria-hidden": true, fill: "none",
        stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round"},
    h("path", {d}))])) : {};
    const icon = name => iconNodes[name];
    // Ordinary panel controls share native elements, not wrapper components, state or effects.
    const cname = name => "bomzhikhi-" + name;
    const button = (kind, onClick, props, ...children) => h("button", {
        type:"button", className:kind ? "bomzhikhi-button " + cname(kind) : "bomzhikhi-button", onClick, ...props
    }, ...children);
    const named = label => ({"aria-label":label, title:label});
    const disclosure = (id, open) => ({"aria-expanded":open, "aria-controls":open ? cname(id) : undefined});
    const glyph = text => h("span", {"aria-hidden":true}, text);
    const hint = (text, props) => h("small", {className:"bomzhikhi-role-id bomzhikhi-muted", ...props}, text);
    const groupTitle = (key, text, props) => h("h4", {className:"bomzhikhi-section-title", id:cname(key), ...props}, text);
    const message = (text, kind, live = true) => h("p", {
        className:kind ? "bomzhikhi-muted " + cname(kind) : "bomzhikhi-muted", role:live ? "status" : undefined
    }, text);
    const filterSwitch = (label, checked, change, symbol) => h("label", symbol
        ? {className:"bomzhikhi-button bomzhikhi-filter-switch", "data-active":checked}
        : {className:"bomzhikhi-availability-filter"},
        h("input", {type:"checkbox", checked, className:symbol ? "bomzhikhi-sr-only" : undefined,
            onChange:event => change(event.target.checked)}), symbol && icon(symbol), label);
    function searchField(ref, text, placeholder, label, edit) {
        return h("input", {className:"bomzhikhi-search", type:"search", ref, placeholder, "aria-label":label,
            value:text, onChange:event => edit(event.target.value)});
    }
    function selectField(label, value, choose, props, ...options) {
        return h("select", {"aria-label":label, value, onChange:event => choose(event.target.value), ...props}, ...options);
    }
    const option = ([value, label]) => h("option", {key:value, value:String(value)}, label);
    const collator = new Intl.Collator("ru", { numeric: true, sensitivity: "base" });
    const simpleNameOrder = (a, b) => a[1].localeCompare(b[1], "ru");
    let bulkNameOrder;
    const exclusionNameOrder = size => {
        if (!bulkNameOrder && size >= 128) {
            const compare = new Intl.Collator("ru").compare;
            bulkNameOrder = (a, b) => compare(a[1], b[1]);
        }
        return bulkNameOrder ?? simpleNameOrder;
    };
    const traitList = new Intl.ListFormat("ru");
    const unknownSnapshot = Symbol("unavailable local snapshot");
    const readSnapshot = (names, matches) => {
        try { return adapter.getTrackingSnapshot(names, matches); }
        catch { return unknownSnapshot; }
    };
    const compareByName = (a, b) => collator.compare(a.name, b.name) ||
        collator.compare(a.category ?? "", b.category ?? "") ||
        (a.id > b.id ? 1 : a.id < b.id ? -1 : 0);

    const byAvailability = (a, b) => Number(b.joinable) - Number(a.joinable);
    const byRoleCount = (a, b) => b.roleMatchCount - a.roleMatchCount;
    const freeSlots = room => Math.max(0, room.userLimit - room.occupantCount);
    const channelOrders = {
        __proto__: null,
        name: compareByName,
        availability: (a, b) => byAvailability(a, b) || compareByName(a, b),
        roleCount: (a, b) => byAvailability(a, b) || byRoleCount(a, b) || compareByName(a, b),
        perspective: (a, b) => byAvailability(a, b) ||
            b.roleMatchCount * a.occupantCount - a.roleMatchCount * b.occupantCount || byRoleCount(a, b) || compareByName(a, b),
        cameras: (a, b) => byAvailability(a, b) || b.cameraCount - a.cameraCount || compareByName(a, b),
        freeSlots: (a, b) => byAvailability(a, b) || Number(!b.userLimit) - Number(!a.userLimit) ||
            freeSlots(b) - freeSlots(a) || compareByName(a, b)
    };

    const trimRolePadding = name => name.replace(
        /^[\p{White_Space}\u115f\u1160\u200b\u2060\u2800\u3164\ufeff\uffa0]+|[\p{White_Space}\u115f\u1160\u200b\u2060\u2800\u3164\ufeff\uffa0]+$/gu,
        ""
    );

    // One role ID selects one filter. Never pick a conflicting display name or decoration by arrival order.
    function roleChoices(rows) {
        const byId = new Map();
        const commonText = (a, b) => {
            if (a === b) return a;
            const left = trimRolePadding(a ?? "").normalize("NFC");
            return left === trimRolePadding(b ?? "").normalize("NFC") ? left : "";
        };
        for (const row of rows) {
            const old = byId.get(row.id);
            if (!old) byId.set(row.id, row);
            else if (old.name !== row.name || old.unicodeEmoji !== row.unicodeEmoji || old.icon !== row.icon) {
                byId.set(row.id, {id: row.id, name: commonText(old.name, row.name),
                    unicodeEmoji: commonText(old.unicodeEmoji, row.unicodeEmoji), icon: old.icon === row.icon ? old.icon : null});
            }
        }
        return byId.values();
    }

    const roomKeys = "id name category categoryId connected occupantCount userLimit joinable roleMatchCount matchCount excludedMatchCount cameraCount streamCount members".split(" ");
    const memberKeys = "id name hasRole self camera stream mute deaf".split(" ");
    // Only known primitive records can use the fast lane; a reference to an old host value is not a snapshot.
    function roomValues(rows, stored) {
        if (!Array.isArray(rows) || rows.toJSON) return false;
        let values = stored || [], prefix = 0;
        const accept = value => {
            if (values === stored) {
                if (stored[prefix] === value) { prefix++; return; }
                values = stored.slice(0, prefix);
            }
            values.push(value);
        };
        const record = (item, keys, count) => {
            if (!item || typeof item !== "object" || item.toJSON) return false;
            const own = Object.keys(item);
            if (own.length !== keys.length) return false;
            for (let i = 0; i < count; i++) {
                const key = keys[i], value = item[key];
                if (own[i] !== key || (value !== null && typeof value !== "string" &&
                    typeof value !== "boolean" && !Number.isFinite(value))) return false;
                accept(value);
            }
            return count === keys.length || own[count] === "members";
        };
        accept(rows.length);
        for (const row of rows) {
            if (!record(row, roomKeys, roomKeys.length - 1) || !Array.isArray(row.members) || row.members.toJSON) return false;
            accept(row.members.length);
            for (const member of row.members) if (!record(member, memberKeys, memberKeys.length)) return false;
        }
        return values; // Each nesting length is part of the stamp, so a proper prefix cannot encode a complete snapshot.
    }
    function legacyRoomText(values) {
        let at = 0;
        const unpack = (keys, n) => {
            const item = {};
            for (let i = 0; i < n; i++) item[keys[i]] = values[at++];
            return item;
        };
        return JSON.stringify(Array.from({length:values[at++]}, () => {
            const row = unpack(roomKeys, roomKeys.length - 1);
            row.members = Array.from({length:values[at++]}, () => unpack(memberKeys, memberKeys.length));
            return row;
        }));
    }
    function roomChanged(initial) {
        let saved = roomValues(initial), json = saved ? null : JSON.stringify(initial);
        return rows => {
            const values = roomValues(rows, saved);
            if (values && values === saved) return false;
            // Nonstandard fields keep their original serialized value as soon as the snapshot is accepted.
            const next = values && saved ? null : JSON.stringify(rows);
            const changed = values && saved ? true : next !== (saved ? legacyRoomText(saved) : json);
            saved = values; json = values ? null : next;
            return changed;
        };
    }
    const focusConnected = (...targets) => targets.find(node => node?.isConnected && !node.disabled)?.focus({preventScroll: true});
    const pickerKeys = (event, search, container, selector, first, select) => {
        if (isImeKey(event) || event.defaultPrevented) return;
        const inSearch = event.target === search.current;
        // A held confirmation must not choose a replacement result or repeat a refused write.
        if (event.key === "Enter" && event.repeat &&
            (inSearch || event.target.matches?.(selector) || event.target.dataset?.guildFavoriteId !== undefined)) {
            event.preventDefault();
            return;
        }
        if (inSearch && event.key === "Enter" && first) {
            event.preventDefault();
            select(first.id);
            return;
        }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) ||
            (inSearch && (event.key === "Home" || event.key === "End"))) return;

        const options = [...container.current.querySelectorAll(selector)];
        if (!options.length) return;
        const index = options.indexOf(event.target);
        if (!inSearch && index < 0) return;

        event.preventDefault();
        if (event.key === "Home") options[0].focus();
        else if (event.key === "End") options.at(-1).focus();
        else if (event.key === "ArrowDown") options[Math.min(index + 1, options.length - 1)].focus();
        else if (inSearch) options.at(-1).focus();
        else (options[index - 1] ?? search.current).focus();
    };

    const memberMedia = (type, label, source) => h("span", {
        "data-kind": type, "data-source": source, role: "img", "aria-label": label, title: label
    }, icon(type));
    // A native dialog may never settle. Pending callbacks retain only the slot and token, not its old panel.
    function beginFeedback(slot, inScope) {
        const token = Symbol();
        slot.current = {token, inScope};
        return () => slot.current?.token === token && slot.current.inScope();
    }
    const profileNode = (node, scoped) => node && (scoped && typeof WeakRef === "function" ? new WeakRef(node) : {deref: () => node});
    async function showMemberProfile(id, guildId, channelId, button, panel, canAct, current) {
        const opened = await adapter.openMemberProfile(id, {
            guildId, channelId, canAct, onModalClose: () => window.requestAnimationFrame(() => {
                const target = button.deref();
                if (target?.isConnected && (!current || current())) target.focus({preventScroll: true});
            })
        });
        if (!opened && panel?.deref()?.isConnected && (!current || current())) api.UI?.showToast?.("Не удалось открыть профиль в Discord.", {type: "error"});
    }
    const renderMemberIdentity = ({id, name, self, camera, stream, mute, deaf}, contextGuildId, contextChannelId, canAct, profileFeedback) =>
        h("span", {className: "bomzhikhi-member-identity"},
        isDiscordUserId(id) ? h("button", {
            type: "button", className: "bomzhikhi-member-name bomzhikhi-member-open",
            "aria-label": `Открыть профиль Discord: ${name}`, "aria-haspopup": "dialog",
            title: "Открыть профиль в Discord",
            onClick: event => {
                event.stopPropagation();
                if (canAct && !canAct()) return;
                const current = profileFeedback ? beginFeedback(profileFeedback, canAct) : canAct;
                const button = event.currentTarget;
                return showMemberProfile(id, contextGuildId, contextChannelId, profileNode(button, profileFeedback),
                    profileNode(button.closest(".bomzhikhi-panel"), profileFeedback), canAct, current);
            }
        }, name) : h("span", {className: "bomzhikhi-member-name"}, name),
        (camera || stream || mute || deaf) && h("span", {className: "bomzhikhi-member-media"},
            camera && memberMedia("camera", "Камера включена"),
            stream && memberMedia("stream", "Стримит"),
            mute && memberMedia("mute", mute === "server" ? "Микрофон отключён сервером" : "Микрофон отключён участником", mute),
            deaf && memberMedia("deaf", deaf === "server" ? "Наушники отключены сервером" : "Наушники отключены участником", deaf)),
        !self && isDiscordUserId(id) && h("span", {className: "bomzhikhi-member-profiles"},
            MEMBER_PROFILES.map(({label, url, icon}) => h("a", {
                key: label, className: "bomzhikhi-button",
                href: url + id, target: "_blank", rel: "noopener noreferrer",
                "aria-label": `Открыть профиль ${name} в ${label}`,
                title: label, onClick: event => { event.stopPropagation(); if (canAct && !canAct()) event.preventDefault(); },
                onAuxClick: canAct ? event => { if (!canAct()) event.preventDefault(); } : undefined
            }, h("img", {src: icon, alt: "", draggable: false})))));

    const roleLabel = role => h(RoleLabel, {key: role?.iconUrl, role});
    function RoleLabel({role}) {
        const [failed, setFailed] = useState(false);
        const icon = !failed && role?.iconUrl;
        const label = role ? role.label || (!icon && "Роль без видимого названия") : "Выбрать роль";

        return h("span", { className: "bomzhikhi-role-label" },
            icon && h("img", {
                className: "bomzhikhi-role-icon", src: icon,
                alt: label ? "" : "Роль со значком",
                onError: () => setFailed(true)
            }),
            label && h("span", { className: "bomzhikhi-role-name" }, label));
    }

    function useKeySet(record, guildId) {
        const keys = Object.keys(record);
        const scope = useMemo(() => ({ids: new Set(keys.sort())}), [guildId]);
        const old = scope.ids;
        const ids = old.size === keys.length && keys.every(id => old.has(id)) ? old : new Set(keys.sort());
        // Never mutate a Set held by a prior render. Only publish the replacement after React commits.
        useLayoutEffect(() => { scope.ids = ids; }, [scope, ids]);
        return ids;
    }

    function guildAvatar(guild, lazy = false) {
        const iconUrl = /^\d+$/.test(guild?.id) && typeof guild.icon === "string" && /^[\da-z_-]+$/i.test(guild.icon)
            ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.webp?size=64`
            : null;
        return h(GuildAvatar, {key: iconUrl, guild, lazy, iconUrl});
    }
    function GuildAvatar({guild, lazy, iconUrl}) {
        const [failed, setFailed] = useState(false);
        return h("span", {className: "bomzhikhi-guild-avatar", "aria-hidden": true},
            iconUrl && !failed
                ? h("img", {src: iconUrl, alt: "", draggable: false, loading: lazy ? "lazy" : "eager",
                    onError: () => setFailed(true)})
                : Array.from(guild?.acronym || guild?.name.trim().split(/\s+/).map(word => Array.from(word)[0]).join("") || "?")
                    .slice(0, 3).join("").toLocaleUpperCase("ru"));
    }

    // Mark only indistinguishable button names; decorative avatars do not supply an accessible name.
    function guildChoiceHints(items) {
        if (items.length < 2) return;
        const names = new Map(), collisions = [];
        for (const {id, name} of items) {
            const key = trimRolePadding(name).normalize("NFC").replace(/\p{White_Space}+/gu, " ");
            const previous = names.get(key);
            if (previous === undefined) names.set(key, id);
            else if (Array.isArray(previous)) previous.push(id);
            else {
                const ids = [previous, id];
                names.set(key, ids); collisions.push([key, ids]);
            }
        }
        if (!collisions.length) return;
        const hints = new Map();
        for (const [name, ids] of collisions) {
            const suffixes = distinctIdHints(ids);
            for (const [index, id] of ids.entries()) {
                let hint = suffixes[index];
                // A server can have a genuine name that already looks like our generated label.
                while (names.has(name + " · " + hint)) hint = "(" + hint + ")";
                hints.set(id, hint);
            }
        }
        return hints;
    }

    function splitFavorites(items, favoriteIds) {
        if (!items.length || !favoriteIds?.length) return [[], items];
        const ids = new Set(favoriteIds), favorites = [], others = [];
        for (const item of items) (ids.has(item.id) ? favorites : others).push(item);
        return [favorites, others];
    }

    function reducePicker(active, action) {
        if (action.open) return {kind:action.open, text:"", opener:action.opener};
        if (active?.kind !== action.kind || active.text === action.text) return active;
        return action.text === null ? null : {...active, text:action.text};
    }

    function RefreshOptions({channelRefreshSeconds, onChannelRefreshSeconds, autoRefreshChannels, onAutoRefreshChannels,
        intervalDraft, panelScope}) {
        const [refreshIntervalDraft, setRefreshIntervalDraft] = useState(intervalDraft?.text ?? null);
        const refreshIntervalSelect = useRef(null), ignoreIntervalBlur = useRef(intervalDraft?.skipBlur === true);
        // Only an explicit edit of this mounted panel may cross a temporary catalog outage.
        useLayoutEffect(() => {
            if (refreshIntervalDraft === null || !panelScope) return;
            panelScope.readIntervalDraft = () => ({text:refreshIntervalDraft, skipBlur:ignoreIntervalBlur.current});
            return () => { delete panelScope.readIntervalDraft; };
        }, [panelScope, refreshIntervalDraft]);
        const customRefreshInterval = refreshIntervalDraft !== null ||
            (channelRefreshSeconds !== null && !CHANNEL_REFRESH_PRESETS.has(channelRefreshSeconds));
        const finishIntervalDraft = (field, returnToSelect) => {
            ignoreIntervalBlur.current = true;
            setRefreshIntervalDraft(null);
            if (returnToSelect && field.isConnected && document.activeElement === field) refreshIntervalSelect.current?.focus();
        };
        const saveCustomRefreshInterval = (field, explicit = false) => {
            if (!explicit && ignoreIntervalBlur.current) return;
            const seconds = customRefreshSeconds(field.value);
            if (seconds !== undefined) {
                // Saving can synchronously move focus (e.g. an error notification).
                ignoreIntervalBlur.current = true;
                if (onChannelRefreshSeconds(seconds) === false) return;
            } else if (field.value || field.validity?.badInput) api.UI?.showToast?.(
                `Интервал не изменён. Введите целое число секунд от 1 до ${MAX_CHANNEL_REFRESH_SECONDS} или выберите «Сразу».`,
                {type: "error"}
            );
            finishIntervalDraft(field, explicit && CHANNEL_REFRESH_PRESETS.has(seconds));
        };

        return h("div", {className: "bomzhikhi-refresh-options"},
            h("label", {className: "bomzhikhi-list-auto-refresh"},
                h("input", {
                    type: "checkbox", checked: autoRefreshChannels, disabled: channelRefreshSeconds === null,
                    onChange: event => onAutoRefreshChannels(event.target.checked)
                }),
                "Автообновление списка"),
            selectField("Интервал автообновления списка", customRefreshInterval ? "custom" : String(channelRefreshSeconds ?? ""), choice => {
                ignoreIntervalBlur.current = false;
                setRefreshIntervalDraft(choice === "custom" ? "" : null);
                if (choice !== "custom") onChannelRefreshSeconds(Number(choice));
            }, {ref:refreshIntervalSelect},
            channelRefreshSeconds === null && h("option", {value:"", disabled:true}, "Выберите интервал"),
            Array.from(CHANNEL_REFRESH_PRESETS, option),
            h("option", {value: "custom"}, "Свой…")),
            customRefreshInterval && h("input", {
                type: "number", min: 1, max: MAX_CHANNEL_REFRESH_SECONDS, step: 1,
                "aria-label": "Интервал в секундах", placeholder: "Секунды",
                title: "Введите целые секунды и нажмите Enter или перейдите к другому полю",
                autoFocus: refreshIntervalDraft !== null && Boolean(refreshIntervalSelect.current),
                value: refreshIntervalDraft ?? String(channelRefreshSeconds),
                onChange: event => {
                    ignoreIntervalBlur.current = false;
                    setRefreshIntervalDraft(event.target.value);
                },
                onBlur: event => saveCustomRefreshInterval(event.target),
                onKeyDown: event => {
                    if (isImeKey(event)) return;
                    if (event.key === "Escape" && refreshIntervalDraft !== null) {
                        event.preventDefault(); event.stopPropagation();
                        if (!event.repeat) finishIntervalDraft(event.currentTarget, true);
                    } else if (event.key === "Enter") {
                        event.preventDefault();
                        if (!event.repeat && event.currentTarget.reportValidity()) saveCustomRefreshInterval(event.currentTarget, true);
                    }
                }
            }));
    }

    function RolePicker({initialQuery, roles, orderedRoles, favoriteIds, roleId, rolesUnavailable,
        searchRef, rolePickerRef, revealSelectedRole, focusScope, selectRole, onQuery}) {
        const [roleQuery, setRoleQuery] = useState(initialQuery);
        const roleScrollRef = useRef(null);
        const [matchingRoles, groupedFavorites] = useMemo(() => {
            const input = trimRolePadding(roleQuery);
            const exactId = input.match(/^(?:<@&(\d+)>|(\d+))$/);
            if (exactId) {
                const role = roles.find(role => role.id === (exactId[1] ?? exactId[2]));
                if (role) return [[role], false];
                if (exactId[1]) return [[], false];
            }
            const query = normalizeRoleName(input);
            return query ? [orderedRoles.filter(role => role.searchName.includes(query) || role.searchEmoji.includes(query)), false]
                : [orderedRoles, true];
        }, [roles, orderedRoles, roleQuery]);
        const favoriteKey = groupedFavorites ? JSON.stringify(favoriteIds) : null;
        const revealOrder = roleQuery === "" && Boolean(roleId);
        const [favoriteRoles, otherRoles, roleOrder] = useMemo(() => {
            const [favorites, others] = splitFavorites(matchingRoles, groupedFavorites && favoriteIds);
            const order = revealOrder ? `${favorites.map(role => role.id).join(",")}|${others.map(role => role.id).join(",")}` : null;
            return [favorites, others, order];
        }, [matchingRoles, favoriteKey, groupedFavorites, revealOrder]);
        useLayoutEffect(() => {
            const reveal = revealSelectedRole.current;
            if (!roleOrder || !reveal || reveal.order === roleOrder) return;
            const scroll = roleScrollRef.current;
            const selected = scroll?.querySelector(".bomzhikhi-role-option[aria-pressed='true']");
            if (!selected) return;
            const viewport = scroll.getBoundingClientRect();
            const option = selected.getBoundingClientRect();
            if (option.top < viewport.top) scroll.scrollTop += option.top - viewport.top;
            else if (option.bottom > viewport.bottom) scroll.scrollTop += option.bottom - viewport.bottom;
            reveal.order = roleOrder;
            reveal.top = scroll.scrollTop;
        }, [roleOrder]);

        const handlePickerKeys = event => pickerKeys(event, searchRef, rolePickerRef,
            ".bomzhikhi-role-option", favoriteRoles[0] ?? matchingRoles[0], selectRole);

        const renderRoleList = list => h("ul", { className: "bomzhikhi-role-list" }, list.map(role =>
            h("li", { key: role.id },
                h("button", {
                    type: "button", className: "bomzhikhi-button bomzhikhi-role-option",
                    "aria-pressed": role.id === roleId, title: `ID: ${role.id}`,
                    onClick: () => selectRole(role.id)
                },
                roleLabel(role),
                role.showId && h("small", { className: "bomzhikhi-role-id bomzhikhi-muted" }, role.id)))));

        return h("div", {id:cname("role-picker"), className:cname("role-picker"),
            ...focusScope, ref:rolePickerRef, onKeyDown:handlePickerKeys},
            searchField(searchRef, roleQuery, "Название, эмодзи или ID роли", "Поиск по названию, эмодзи или ID роли", text => {
                revealSelectedRole.current = null;
                setRoleQuery(text);
                onQuery(text);
            }),
            matchingRoles.length
                ? h("div", {
                    className: "bomzhikhi-role-scroll", ref: roleScrollRef,
                    onScroll: event => {
                        const reveal = revealSelectedRole.current;
                        if (reveal && event.currentTarget.scrollTop !== reveal.top) revealSelectedRole.current = null;
                    }
                },
                    favoriteRoles.length > 0 && h("section", { "aria-labelledby": "bomzhikhi-favorites-heading" },
                        h("h4", { className: "bomzhikhi-role-group-title", id: "bomzhikhi-favorites-heading" }, "Избранные роли"),
                        renderRoleList(favoriteRoles)),
                    otherRoles.length > 0 && h("div", null,
                        favoriteRoles.length > 0 && h("h4", { className: "bomzhikhi-role-group-title" }, "Другие роли"),
                        renderRoleList(otherRoles)))
                : !rolesUnavailable && message("Роли не найдены."));
    }

    return function Panel({
        guildId, guildChoices = [], favoriteGuildIds = [], focusGuildButton, onBrowseGuild, onToggleFavoriteGuild,
        onRevealSidebar, isRoomPanelCurrent, panelOwner,
        preferences, focusOnOpen, searchDraft, intervalDraft, panelScope, expandRoleMembersByDefault = false, compactRows = false, autoRefreshChannels = true,
        onAutoRefreshChannels, channelRefreshSeconds = 0, onChannelRefreshSeconds, onOpenSettings,
        activeView = "channels", trackedUsers = {}, onViewChange, onTrack, onTrackByQuery, onUntrack,
        onRole, onExclude, onRestore, onClose, onToggleFavorite, onSetCategoryExcluded, onChannelSort,
        onCameraOnly, onStreamOnly, onJoinableOnly, onRoleFilter
    }) {
        const [channelRevision, setChannelRevision] = useState(0);
        const [channelUpdate, setChannelUpdate] = useState(null);
        const [accessRevision, setAccessRevision] = useState(0);
        const [roleRevision, setRoleRevision] = useState(0);
        const [roleCountRevision, setRoleCountRevision] = useState(0);
        const [channelViewOpened, setChannelViewOpened] = useState(() => activeView !== "tracked");
        const [{revision:manualRefresh, failed:refreshFailed}, setManualRefresh] = useState({revision:0, failed:false});
        const pendingRefresh = useRef({changedAt: null, access: false, roles: false});
        const [exclusionsOpen, setExclusionsOpen] = useState(false);
        const [categoryExpanded, setCategoryExpanded] = useState(false);
        const categoriesOpen = exclusionsOpen && categoryExpanded;
        const [picker, setPicker] = useState(searchDraft);
        const kind = picker?.kind;
        const dispatchPicker = action => setPicker(active => reducePicker(active, action));
        const restoringSearch = useRef(searchDraft?.kind);
        const [joinStatus, setJoinStatus] = useState(null);
        const panelRef = useRef(null);
        useLayoutEffect(() => {
            if (!panelScope) return;
            delete panelScope.recovery;
            panelScope.panel = panelRef.current;
            return () => { delete panelScope.panel; };
        }, [panelScope]);
        const contentRef = useRef(null);
        const watchedTabRef = useRef(null);
        const [watchRevision, setWatchRevision] = useState(0);
        const [watchUpdate, setWatchUpdate] = useState(null);
        const [watchStatus, setWatchStatus] = useState("");
        const [watchAddQuery, setWatchAddQuery] = useState(null);
        const [watchAddError, setWatchAddError] = useState("");
        const watchAddButtonRef = useRef(null);
        const watchAddInputRef = useRef(null);
        const [watchCheck, setWatchCheck] = useState(null);
        const watchScanFrame = useRef(null), unreadableOwner = useRef(null);
        const scrollAnchor = useRef(null);
        const [memberDisclosures, setMemberDisclosures] = useState(() => new Map());
        const titleRef = useRef(null);
        const searchRef = useRef(null);
        const rolePickerRef = useRef(null);
        const revealSelectedRole = useRef(null);
        const guildButtonRef = useRef(null);
        const guildSearchRef = useRef(null);
        const guildPickerRef = useRef(null);
        const focusedGuildFavorite = useRef(null);
        const roleButtonRef = useRef(null);
        const focusedControl = useRef(null);
        const resultsRef = useRef(null);
        const exclusionsRef = useRef(null);
        const categorySummaryRef = useRef(null);
        const pendingJoin = useRef(null);
        const voiceFeedback = useRef(null), profileFeedback = useRef(null);
        const roleId = preferences.roleId;
        const displayedGuild = guildChoices.find(guild => guild.id === guildId);
        const guildPickerOpen = kind === "guild";
        const guildSearch = guildPickerOpen ? normalizeRoleName(picker.text) : "";
        const guildSearchActive = Boolean(guildSearch);
        const guildNames = useMemo(() => guildSearchActive
            ? new Map(guildChoices.map(({name}) => [name, normalizeRoleName(name)])) : null,
        [guildChoices, guildSearchActive]);
        const matchingGuilds = !guildPickerOpen ? [] : !guildSearch ? guildChoices
            : guildChoices.filter(({name}) => (guildNames.get(name) ?? normalizeRoleName(name)).includes(guildSearch));
        const [favoriteGuilds, otherGuilds] = splitFavorites(matchingGuilds, favoriteGuildIds);
        const guildHints = matchingGuilds.length ? guildChoiceHints(guildChoices) : undefined;
        const channelSort = normalizeChannelSort(preferences.channelSort);
        const cameraOnly = preferences.cameraOnly === true;
        const streamOnly = preferences.streamOnly === true;
        const joinableOnly = preferences.joinableOnly === true;
        const watching = activeView === "tracked";
        const watchAddOpen = watchAddQuery !== null;
        const timedRefresh = autoRefreshChannels && channelRefreshSeconds > 0;
        const liveRefresh = autoRefreshChannels && !timedRefresh;
        const hasTrackedUsers = Object.keys(trackedUsers).length > 0;
        const watchAccountId = adapter.getCurrentUserId?.();
        const roomOwner = adapter.getRoomSession?.(watchAccountId);
        const sameRoomScope = () => adapter.getRoomSession?.() === roomOwner && (!isRoomPanelCurrent || isRoomPanelCurrent());
        const ownsRoom = () => Boolean(roomOwner && sameRoomScope());
        // A completed callback belongs to the render that scheduled it, not just the same account ID.
        const watchWork = useMemo(() => ({active:watching}), [watching, trackedUsers, roomOwner]);
        useLayoutEffect(() => { watchWork.active = watching; return () => { watchWork.active = false; }; }, [watchWork]);
        const acceptsWork = () => watchWork.active && adapter.isCurrentRoomSession?.(roomOwner)
            && (!isRoomPanelCurrent || isRoomPanelCurrent());
        const activeWatchCheck = watchCheck?.trackedUsers === trackedUsers && watchCheck?.owner === roomOwner
            ? watchCheck : null;
        const watchMatches = activeWatchCheck?.result?.matches;
        const watchSeed = useMemo(() => {
            if (!hasTrackedUsers || !acceptsWork()) return null;
            if (unreadableOwner.current === roomOwner) return unknownSnapshot;
            const snapshot = readSnapshot(trackedUsers, watchMatches);
            return acceptsWork() ? snapshot : null;
        }, [watching, hasTrackedUsers, trackedUsers, watchRevision, watchMatches, roomOwner]);
        const watchSnapshot = watchUpdate?.seed === watchSeed ? watchUpdate.snapshot : watchSeed;
        const watchUnavailable = watchSnapshot === unknownSnapshot;
        const watchEntries = useMemo(() => (watchUnavailable
            ? Object.entries(trackedUsers).map(([id, name]) => ({id, name}))
            : [...(watchSnapshot?.entries ?? [])]).sort(compareByName), [watchSnapshot, trackedUsers]);
        // Edits to local names do not implicitly retry a failed host read.
        useLayoutEffect(() => {
            if (watchUnavailable) unreadableOwner.current = roomOwner;
            else if (!watching || unreadableOwner.current !== roomOwner) unreadableOwner.current = null;
        }, [watchUnavailable, watching, roomOwner, watchRevision]);
        // A recovered view must not reactivate a callback from before the failure.
        const snapshotPhase = useMemo(() => ({active: true}), [watchWork, watchUnavailable]);
        useLayoutEffect(() => {
            snapshotPhase.active = true;
            return () => { snapshotPhase.active = false; };
        }, [snapshotPhase]);
        const acceptsSnapshotAction = () => snapshotPhase.active && acceptsWork();

        useEffect(() => {
            if (!watchSeed || watchUnavailable) return;
            let frame = null;
            const trackingKey = ({entries, guildCount}) => JSON.stringify([entries, guildCount]);
            let previous = trackingKey(watchSeed);
            const schedule = () => {
                if (frame !== null || !acceptsSnapshotAction()) return;
                frame = window.requestAnimationFrame(() => {
                    frame = null;
                    if (!acceptsSnapshotAction()) return;
                    const snapshot = readSnapshot(trackedUsers, watchMatches);
                    if (!acceptsSnapshotAction()) return;
                    if (snapshot === unknownSnapshot) {
                        unreadableOwner.current = roomOwner;
                        snapshotPhase.active = false; // Inert even before the fallback commits.
                        setWatchUpdate({seed: watchSeed, snapshot});
                        return;
                    }
                    const next = trackingKey(snapshot);
                    if (next === previous) return;
                    previous = next;
                    setWatchUpdate({seed: watchSeed, snapshot});
                });
            };
            const unsubscribe = adapter.subscribeTracked(schedule, trackedUsers);
            return () => {
                unsubscribe();
                if (frame !== null) window.cancelAnimationFrame(frame);
            };
        }, [watchSeed, watchUnavailable, trackedUsers, watchMatches]);

        useEffect(() => () => {
            if (watchScanFrame.current !== null) {
                window.cancelAnimationFrame(watchScanFrame.current);
                watchScanFrame.current = null;
                setWatchCheck(previous => previous?.pending ? {...previous, pending: false} : previous);
            }
        }, [watching, trackedUsers, roomOwner]);

        const refreshWatch = (automatic = false) => {
            if (watchScanFrame.current !== null || !acceptsSnapshotAction()) return;
            const context = {trackedUsers, owner:roomOwner};
            const fail = () => {
                if (acceptsSnapshotAction()) setWatchCheck({...context, failed: true, result: activeWatchCheck?.result, checkedAt: new Date()});
            };
            if (!automatic) setWatchStatus("");
            let scan;
            try {
                if (!automatic) {
                    adapter.refresh();
                    if (!acceptsSnapshotAction()) return;
                }
                scan = adapter.scanTrackingRosters?.(trackedUsers);
            } catch { fail(); return; }
            if ((automatic && !scan) || !acceptsSnapshotAction()) return;
            setWatchCheck({...context, pending: true, result: activeWatchCheck?.result});
            const scanFrame = () => {
                watchScanFrame.current = null;
                if (!acceptsSnapshotAction() || adapter.getRoomSession?.() !== roomOwner) return;
                let step = {done: true};
                try {
                    if (scan) {
                        const start = window.performance?.now?.();
                        for (let i = 0; i < 48; i++) {
                            step = scan.next();
                            if (!acceptsSnapshotAction()) return;
                            if (step.done || window.performance?.now?.() - start >= 4) break;
                        }
                    }
                }
                catch { fail(); return; }
                if (!step.done) {
                    watchScanFrame.current = window.requestAnimationFrame(scanFrame);
                    return;
                }
                setWatchCheck({...context, result: step.value, checkedAt: new Date()});
                setWatchRevision(current => current + 1);
            };
            watchScanFrame.current = window.requestAnimationFrame(scanFrame);
        };

        useEffect(() => {
            if (watchSeed && !watchUnavailable && !activeWatchCheck?.checkedAt) refreshWatch(true);
        }, [watching, trackedUsers, roomOwner]);

        const checkedGuildNames = activeWatchCheck?.result?.checkedGuilds?.map(guild => guild.name);
        const watchCheckedCount = checkedGuildNames?.length ?? "—";
        const watchGuildCount = activeWatchCheck?.result?.guildCount ?? watchSnapshot?.guildCount;
        const watchCheckStatus = activeWatchCheck?.pending ? "Проверяем доступные голосовые каналы…"
            : activeWatchCheck?.failed ? "Не удалось завершить проверку. Попробуйте обновить данные ещё раз."
            : activeWatchCheck?.checkedAt && (
                !activeWatchCheck.result && adapter.scanTrackingRosters ? "Проверены доступные голосовые состояния. Списки каналов пока недоступны."
                : `Данные клиента проверены в ${activeWatchCheck.checkedAt.toLocaleTimeString("ru-RU")}.`);
        const finishTrackedAction = (succeeded, failureMessage) => {
            if (!acceptsSnapshotAction()) return;
            setWatchStatus(succeeded ? "" : failureMessage);
            if (!succeeded) setWatchRevision(current => current + 1);
        };
        useEffect(() => {
            if (watching && watchAddOpen) watchAddInputRef.current?.focus();
        }, [watching, watchAddOpen]);

        const closeWatchAdd = () => {
            setWatchAddQuery(null);
            setWatchAddError("");
            watchAddButtonRef.current?.focus();
        };
        const submitWatchAdd = event => {
            event.preventDefault();
            if (!snapshotPhase.active || !watchAddOpen) return;
            const result = onTrackByQuery(watchAddQuery);
            if (result.status === "added") {
                closeWatchAdd();
                setWatchStatus(result.name ? `Добавлено: ${result.name}` : "Пользователь добавлен.");
                return;
            }
            const messages = {
                invalid: "Введите ID пользователя или точное имя Discord (@username).",
                "not-found": "Имя не найдено в данных Discord. Введите ID пользователя.",
                ambiguous: "Найдено несколько пользователей. Введите ID нужного пользователя.",
                duplicate: "Вы уже отслеживаете этого пользователя.",
                self: "Свой аккаунт добавить нельзя.",
                unavailable: "Не удалось добавить пользователя. Попробуйте ещё раз."
            };
            setWatchAddError(messages[result.status] ?? messages.unavailable);
            watchAddInputRef.current?.focus();
        };
        const browseOccupied = Boolean(roleId && preferences.roleFilterEnabled === false);
        const filters = useMemo(() => ({cameraOnly, streamOnly, joinableOnly, browseOccupied}),
            [cameraOnly, streamOnly, joinableOnly, browseOccupied]);
        const excluded = preferences.excluded;
        const excludedCategories = preferences.excludedCategories;
        const excludedIds = useKeySet(excluded, guildId);
        const excludedCategoryIds = useKeySet(excludedCategories, guildId);
        const pickerOpen = kind === "role";
        const [roles, renderedRoles] = useMemo(() => {
            const rawRoles = readPanelRoles(adapter.getRoles, guildId);
            if (rawRoles == null) return [[], "null"];
            const names = new Map();
            const items = Array.from(roleChoices(rawRoles), role => {
                const searchName = role.name && normalizeRoleName(role.name);
                const searchEmoji = role.unicodeEmoji && normalizeRoleName(role.unicodeEmoji);
                const name = searchName ? trimRolePadding(role.name) : "";
                const emoji = searchEmoji && searchEmoji !== searchName ? trimRolePadding(role.unicodeEmoji) : "";
                const label = emoji && name ? emoji + " " + name : emoji || name;
                const nameKey = searchName || searchEmoji;
                const iconUrl = /^\d+$/.test(role.id) && typeof role.icon === "string" && /^[\da-z_-]+$/i.test(role.icon)
                    ? `https://cdn.discordapp.com/role-icons/${role.id}/${role.icon}.webp?size=32`
                    : null;
                const first = names.get(nameKey);
                const item = {id:role.id, searchName, searchEmoji, label, iconUrl, showId:!nameKey || !!first};
                if (first) first.showId = true;
                else names.set(nameKey, item);
                return item;
            });
            return [items, JSON.stringify(rawRoles)];
        }, [guildId, roleRevision, manualRefresh]);
        const rolesUnavailable = renderedRoles === "null";
        const selectedRole = roles.find(role => role.id === roleId);
        const searchRoleId = browseOccupied ? null : selectedRole?.id ?? null;
        const favorite = preferences.favoriteRoleIds?.includes(roleId) ?? false;
        const hasFilters = Boolean(searchRoleId || browseOccupied || cameraOnly || streamOnly || joinableOnly);
        const searchActive = hasFilters || adapter.showUnfilteredChannels === true;
        const orderedRoles = useMemo(() => pickerOpen && !watching
            ? adapter.sortRolesByMembership(guildId, roles) : [], [guildId, roles, pickerOpen, watching, roleCountRevision]);
        const readChannelResults = searchActive && (!watching || (channelViewOpened && !liveRefresh));
        const readChannels = useMemo(() => () => {
            if (!readChannelResults || !ownsRoom()) return [];
            const rows = adapter.getChannels(guildId, searchRoleId, excludedIds, excludedCategoryIds, filters);
            return ownsRoom() ? rows : [];
        }, [guildId, roomOwner, readChannelResults, searchRoleId, excludedIds, excludedCategoryIds, filters, channelRevision, manualRefresh]);
        const channelResults = useMemo(() => channelUpdate?.read === readChannels ? channelUpdate.results : readChannels(),
            [readChannels, channelUpdate]);
        const matchingChannels = useMemo(() => {
            if (watching) return [];
            // A timed batch inherited by immediate mode still holds the old roster until its first frame.
            return liveRefresh && pendingRefresh.current.changedAt === null ? channelResults
                : adapter.keepVisibleChannels(guildId, channelResults, excludedCategoryIds, joinableOnly);
        }, [guildId, liveRefresh, watching, channelResults, accessRevision, excludedCategoryIds, joinableOnly]);
        const currentChannel = matchingChannels.find(channel => channel.connected);
        const otherChannels = useMemo(() => matchingChannels.filter(channel => !channel.connected).sort(
            channelOrders[channelSort] ?? channelOrders.availability),
            [matchingChannels, channelSort]);
        const categories = useMemo(() => {
            if (!categoriesOpen || watching) return [];
            const available = adapter.getCategories(guildId);
            const known = new Set(available.map(category => category.id));
            return available.concat(Object.entries(excludedCategories)
                .filter(([id]) => !known.has(id))
                .map(([id, name]) => ({ id, name, unavailable: true })));
        }, [guildId, excludedCategories, accessRevision, manualRefresh, categoriesOpen, watching]);
        const categoryLabels = useMemo(() => {
            const counts = new Map();
            const labels = categories.map(({name}) => {
                const key = normalizeRoleName(name);
                counts.set(key, (counts.get(key) ?? 0) + 1);
                return {key, text: key ? trimRolePadding(name) : "Категория без видимого названия"};
            });
            return labels.map(({key, text}) => ({text, showId: !key || counts.get(key) > 1}));
        }, [categories]);

        // Keep the mounted checkbox list across unrelated input; new access, selection or actions replace it.
        const categoryOptions = useMemo(() => !categories.length ? null :
            h("ul", { className: "bomzhikhi-members" }, categories.map((category, index) => {
                const label = categoryLabels[index];
                return h("li", { key: category.id },
                    h("label", { className: "bomzhikhi-category-option", title: `ID: ${category.id}` },
                        h("input", {
                            type: "checkbox", checked: excludedCategoryIds.has(category.id),
                            onChange: event => onSetCategoryExcluded({id: category.id, name: category.name}, event.target.checked)
                        }),
                        h("span", { className: "bomzhikhi-category-label" },
                            h("span", null, label.text),
                            label.showId &&
                                h("small", { className: "bomzhikhi-role-id" }, category.id),
                            category.unavailable && h("small", { className: "bomzhikhi-tag" }, "Недоступна"))));
            })), [categories, categoryLabels, excludedCategoryIds, onSetCategoryExcluded]);

        const captureScroll = () => {
            const content = contentRef.current;
            if (!content?.scrollTop || scrollAnchor.current) return;
            const {top, bottom} = content.getBoundingClientRect();
            const rows = [];
            let first;
            for (const row of content.querySelectorAll("[data-channel-id]")) {
                const bounds = row.getBoundingClientRect();
                if (bounds.bottom > top && bounds.top < bottom) {
                    first ??= row;
                    rows.push({id: row.dataset.channelId, offset: bounds.top - top});
                }
            }
            scrollAnchor.current = {top: content.scrollTop, rows, first};
        };

        useLayoutEffect(() => {
            const content = contentRef.current;
            const anchor = scrollAnchor.current;
            if (!content || !anchor) return;
            scrollAnchor.current = null;
            let match = anchor.rows[0], row = anchor.first;
            if (match && (!content.contains(row) || row.dataset.channelId !== match.id)) {
                // The first row moved between sections, was replaced, or disappeared. Keep fallback priority by ID.
                const rows = new Map(Array.from(content.querySelectorAll("[data-channel-id]"), row =>
                    [row.dataset.channelId, row]));
                match = anchor.rows.find(({id}) => rows.has(id));
                row = match && rows.get(match.id);
            }
            content.scrollTop = match
                ? content.scrollTop + row.getBoundingClientRect().top - content.getBoundingClientRect().top - match.offset
                : anchor.top;
        });

        useEffect(() => withSubscriptions(own => {
            const pending = pendingRefresh.current;
            const now = () => window.performance?.now?.() ?? Date.now();
            const markPending = () => { pending.changedAt ??= now(); };
            if (watching) {
                own(adapter.subscribeRoles(() => { pending.roles = true; }, undefined, guildId));
                if (!timedRefresh || !searchActive) return;
                own(adapter.subscribeChannelRosters(markPending));
                own(adapter.subscribeChannelAccess(markPending));
                return;
            }
            if (!channelViewOpened) setChannelViewOpened(true);
            let active = true;
            const current = () => active && sameRoomScope();
            let frame = null;
            let timer = null;
            own(() => {
                active = false;
                if (frame !== null) window.cancelAnimationFrame(frame);
                if (timer !== null) window.clearTimeout(timer);
            });
            let refreshChannels = false;
            let projected = liveRefresh && matchingChannels !== channelResults;
            let latestChannelResults = channelResults;
            const changedRooms = autoRefreshChannels ? roomChanged(channelResults) : null;
            const projectAccess = (visible, categories) => JSON.stringify([
                !liveRefresh && visible.map(({id, categoryId, category, userLimit, joinable}) =>
                    [id, categoryId, category, userLimit, joinable]),
                categoriesOpen && categories
            ]);
            let latestCategories = categories.filter(category => !category.unavailable);
            let accessProjection = projectAccess(matchingChannels, latestCategories);
            const queueFrame = () => {
                if (!active || frame !== null) return;
                frame = window.requestAnimationFrame(() => {
                    frame = null;
                    if (!current()) return;
                    if (refreshChannels) {
                        refreshChannels = false;
                        pending.changedAt = null;
                        const results = readChannels();
                        if (!current()) return;
                        if (changedRooms(results) || projected) {
                            projected = false;
                            captureScroll();
                            latestChannelResults = results;
                            setChannelUpdate({read: readChannels, results});
                            if (timedRefresh && !pending.access) {
                                accessProjection = projectAccess(results, latestCategories);
                            }
                        }
                    }
                    if (pending.access) {
                        pending.access = false;
                        const visible = liveRefresh ? [] :
                            adapter.keepVisibleChannels(guildId, latestChannelResults, excludedCategoryIds, joinableOnly);
                        if (!current()) return;
                        latestCategories = categoriesOpen ? adapter.getCategories(guildId) : [];
                        if (!current()) return;
                        const next = projectAccess(visible, latestCategories);
                        if (next !== accessProjection) {
                            captureScroll();
                            accessProjection = next;
                            setAccessRevision(current => current + 1);
                        }
                    }
                    if (pending.roles) {
                        pending.roles = false;
                        setRoleRevision(current => current + 1);
                    }
                });
            };
            const scheduleChannels = () => {
                if (!active) return;
                markPending();
                if (liveRefresh) {
                    refreshChannels = true;
                    queueFrame();
                    return;
                }
                if (timer !== null || refreshChannels) return;
                timer = window.setTimeout(() => {
                    timer = null;
                    if (pending.changedAt === null) return;
                    refreshChannels = true;
                    queueFrame();
                }, Math.max(0, channelRefreshSeconds * 1000 - (now() - pending.changedAt)));
            };
            const refreshRosters = autoRefreshChannels && searchActive;
            if (refreshRosters) own(adapter.subscribeChannelRosters(scheduleChannels));
            if (searchActive || categoriesOpen) own(adapter.subscribeChannelAccess(() => {
                if (!active) return;
                if (refreshRosters) scheduleChannels();
                if (!liveRefresh || categoriesOpen) {
                    pending.access = true;
                    queueFrame();
                }
            }));
            if (categoriesOpen) {
                // The visible catalog may have changed between rendering the controls and subscribing.
                const current = adapter.getCategories(guildId);
                if (current.length !== latestCategories.length || current.some(({id, name}, i) =>
                    id !== latestCategories[i].id || name !== latestCategories[i].name)) {
                    latestCategories = current;
                    accessProjection = projectAccess(matchingChannels, current);
                    setAccessRevision(value => value + 1);
                }
            }
            own(adapter.subscribeRoles(() => {
                if (!active) return;
                pending.roles = true;
                queueFrame();
            }, renderedRoles, guildId));
            if (pending.roles || pending.access) queueFrame();
            if (refreshRosters && pending.changedAt !== null) scheduleChannels();
        }), [guildId, manualRefresh, autoRefreshChannels, channelRefreshSeconds, timedRefresh, liveRefresh,
            watching, searchActive, categoriesOpen, readChannels]);

        useEffect(() => {
            if (!pickerOpen || watching) return;
            let frame = null;
            const unsubscribe = adapter.subscribeRoleCounts(() => {
                if (frame !== null) return;
                frame = window.requestAnimationFrame(() => {
                    frame = null;
                    setRoleCountRevision(current => current + 1);
                });
            });
            adapter.requestRoleMemberCounts(guildId);
            return () => {
                unsubscribe();
                if (frame !== null) window.cancelAnimationFrame(frame);
            };
        }, [guildId, pickerOpen, watching]);

        useLayoutEffect(() => {
            const panel = panelRef.current;
            const title = titleRef.current;
            if (!panel || !title) return;
            let position = null;
            try {
                const {x, y} = unsavedPosition ?? api.Data.load("panelPosition") ?? {};
                if (Number.isFinite(x) && Number.isFinite(y)) position = {x, y};
            } catch { /* Saved coordinates are optional; do not overwrite them on open. */ }
            let drag = null;
            let maxX;
            let maxY;

            const clamp = ({x, y}) => ({x: Math.min(Math.max(x, 0), maxX), y: Math.min(Math.max(y, 0), maxY)});
            const applyPosition = ({x, y}) => {
                panel.style.setProperty("--bomzhikhi-left", `${x}px`);
                panel.style.setProperty("--bomzhikhi-top", `${y}px`);
                panel.classList.add("bomzhikhi-positioned");
                return { x, y };
            };

            const startDrag = event => {
                if (drag || !event.isPrimary || event.button !== 0) return;
                fitPanel();
                const bounds = panel.getBoundingClientRect();
                title.setPointerCapture(event.pointerId);
                drag = {
                    pointerId: event.pointerId,
                    offsetX: event.clientX - bounds.left, startX: bounds.left,
                    offsetY: event.clientY - bounds.top, startY: bounds.top,
                    moved: false
                };
            };

            const moveDrag = event => {
                if (!drag || event.pointerId !== drag.pointerId) return;
                const next = clamp({
                    x: event.clientX - drag.offsetX,
                    y: event.clientY - drag.offsetY
                });
                const moved = next.x !== drag.startX || next.y !== drag.startY;
                if (moved || drag.moved) position = applyPosition(next);
                drag.moved = moved;
            };

            const finishDrag = event => {
                if (!drag || event.pointerId !== drag.pointerId) return;
                const {moved} = drag;
                drag = null;
                if (!moved && !(unsavedPosition && event.type === "pointerup")) return;
                position = applyPosition(clamp(position));
                unsavedPosition = saveUiPreference(api, "panelPosition", position,
                    "Не удалось сохранить положение панели. Нажмите на заголовок ещё раз.") ? null : position;
            };

            const events = new AbortController(), {signal} = events;
            const fitPanel = () => {
                if (signal.aborted) return;
                const viewport = document.documentElement;
                maxX = Math.max(0, viewport.clientWidth - panel.offsetWidth);
                maxY = Math.max(0, viewport.clientHeight - panel.offsetHeight);
                if (position) applyPosition(clamp(position));
            };

            return withSubscriptions(own => {
                own(() => events.abort());
                const observer = new ResizeObserver(fitPanel);
                own(() => observer.disconnect());
                own(() => { if (drag && title.hasPointerCapture(drag.pointerId)) title.releasePointerCapture(drag.pointerId); });
                observer.observe(panel);
                fitPanel();
                if (!focusOnOpen || focusOnOpen()) panel.focus();
                window.addEventListener("resize", fitPanel, {signal});
                title.addEventListener("pointerdown", startDrag, {signal});
                title.addEventListener("pointermove", moveDrag, {signal});
                for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) title.addEventListener(type, finishDrag, {signal});
            });
        }, []);


        useEffect(() => {
            if (!kind) return;
            if (restoringSearch.current === kind) {
                restoringSearch.current = null;
                if (!focusOnOpen?.()) return;
            }
            (kind === "role" ? searchRef : guildSearchRef).current?.focus({preventScroll:true});
        }, [kind]);

        useEffect(() => {
            if (focusGuildButton) guildButtonRef.current?.focus({preventScroll: true});
        }, [focusGuildButton]);

        useLayoutEffect(() => {
            const id = focusedGuildFavorite.current;
            if (!id) return;
            focusedGuildFavorite.current = null;
            const target = focusedControl.current?.target, doc = target?.ownerDocument;
            if (target?.dataset?.guildFavoriteId !== id || !doc.hasFocus() ||
                (doc.activeElement !== target && doc.activeElement !== doc.body)) return;
            const buttons = guildPickerRef.current?.querySelectorAll("[data-guild-favorite-id]");
            if (!buttons) return;
            Array.from(buttons).find(button => button.dataset.guildFavoriteId === id)?.focus();
        }, [favoriteGuildIds]);

        useEffect(() => () => {
            pendingJoin.current = null;
        }, [guildId]);
        useLayoutEffect(() => () => {
            voiceFeedback.current = profileFeedback.current = null;
        }, [guildId, roomOwner]);

        const focusScopes = useMemo(() => {
            const scope = anchor => ({
                onFocus: ({target}) => {
                    focusedControl.current = anchor === resultsRef && !target.classList.contains("bomzhikhi-channel-toggle")
                        ? null : {target, anchor, owner: roomOwner};
                },
                onBlur: event => {
                    if (event.relatedTarget) {
                        if (!event.currentTarget.contains(event.relatedTarget)) focusedControl.current = null;
                        return;
                    }
                    const previous = focusedControl.current;
                    if (previous?.target === event.target) queueMicrotask(() => {
                        // A click on empty space can blur to null while the old control is still mounted.
                        if (focusedControl.current === previous && previous.target.isConnected &&
                            previous.target.ownerDocument.activeElement !== previous.target) focusedControl.current = null;
                    });
                }
            });
            return {guild: scope(guildSearchRef), role: scope(searchRef),
                category: scope(categorySummaryRef), participant: scope(exclusionsRef), rooms: scope(resultsRef)};
        }, [roomOwner]);
        useLayoutEffect(() => {
            const previous = focusedControl.current;
            if (!previous || previous.target.isConnected) return;
            focusedControl.current = null;
            // Only restore a removed control in its own still-visible section; never undo Tab or a modal's focus.
            const {target, anchor} = previous, doc = target.ownerDocument;
            if (anchor === resultsRef) {
                if (watching || previous.owner !== roomOwner || !ownsRoom() || !doc.hasFocus() || doc.activeElement !== doc.body) return;
                const oldRow = target.closest("[data-channel-id]");
                const row = doc.getElementById(target.getAttribute("aria-controls"))?.closest("[data-channel-id]");
                if (oldRow && row?.dataset.channelId === oldRow.dataset.channelId && row.dataset.state !== oldRow.dataset.state &&
                    contentRef.current?.contains(row)) row.querySelector(".bomzhikhi-channel-toggle")?.focus({preventScroll:true});
                return;
            }
            const visible = anchor === guildSearchRef ? guildPickerOpen : !watching && (
                anchor === searchRef ? pickerOpen : anchor === categorySummaryRef ? categoriesOpen : exclusionsOpen
            );
            if (visible && doc.activeElement === doc.body && doc.hasFocus()) anchor.current?.focus({preventScroll: true});
        });

        const openPicker = (kind, opener) => {
            revealSelectedRole.current = kind === "role" && roleId ? {order:null, top:null} : null;
            dispatchPicker({open:kind, opener});
        };

        const closePicker = (which = "role") => {
            const role = which === "role";
            if (role) revealSelectedRole.current = null;
            dispatchPicker({kind:which, text:null});
            focusConnected(role && pickerOpen && picker.opener, (role ? roleButtonRef : guildButtonRef).current, panelRef.current);
        };

        const selectRole = (id) => {
            if (onRole(id) !== false) closePicker();
        };

        const toggleRole = event => {
            if (!selectedRole) {
                if (pickerOpen) closePicker();
                else openPicker("role", event?.currentTarget);
                return;
            }
            dispatchPicker({kind:"role", text:null});
            onRoleFilter(!searchRoleId);
        };

        const refreshResults = () => {
            // An unrelated React update must not adopt an unannounced change of user.
            const current = () => (panelOwner === undefined || roomOwner === panelOwner) && sameRoomScope();
            if (!current()) return;
            try { adapter.refresh(); }
            catch {
                if (current()) setManualRefresh(previous =>
                    previous.failed ? previous : {...previous, failed:true});
                return;
            }
            if (!current()) return;
            captureScroll();
            pendingRefresh.current.changedAt = null;
            setManualRefresh(({revision}) => ({revision:revision + 1, failed:false}));
        };

        const selectGuild = id => {
            if (onBrowseGuild?.(id)) closePicker("guild");
        };

        const handleGuildPickerKeys = event => pickerKeys(event, guildSearchRef, guildPickerRef,
            ".bomzhikhi-guild-option", favoriteGuilds[0] ?? otherGuilds[0], selectGuild);

        const renderGuildGroup = (group, saved) => group.map(guild => {
            const hint = guildHints?.get(guild.id);
            const label = hint ? guild.name + " · " + hint : guild.name;
            return h("li", {key: guild.id, className: "bomzhikhi-guild-row"},
                h("button", {
                    type: "button", className: "bomzhikhi-button bomzhikhi-guild-option",
                    "aria-pressed": guild.id === guildId, onClick: () => selectGuild(guild.id)
                }, guildAvatar(guild, true), label),
                h("button", {
                    type: "button", className: "bomzhikhi-button bomzhikhi-favorite-button",
                    "aria-label": `Избранный сервер: ${label}`, "aria-pressed": saved,
                    title: saved ? "Убрать сервер из избранного" : "Добавить сервер в избранное",
                    disabled: !onToggleFavoriteGuild, "data-guild-favorite-id": guild.id,
                    onClick: () => {
                        focusedGuildFavorite.current = guild.id;
                        if (onToggleFavoriteGuild(guild.id) === false) focusedGuildFavorite.current = null;
                    }
                }, icon("star")));
        });

        const handleEscape = (event) => {
            if (!consumeEscape(event)) return;
            if (watching && watchAddOpen) closeWatchAdd();
            else if (guildPickerOpen) closePicker("guild");
            else if (pickerOpen) closePicker();
            else onClose();
        };

        const joinChannel = async (request, connect, onResult) => {
            if (pendingJoin.current) return;
            pendingJoin.current = request;
            if (onResult) setWatchStatus("");
            setJoinStatus({ ...request, text: "Подключение…", pending: true });
            let joined = false;
            try {
                joined = await connect();
            } catch (error) {
                console.error("[Bomzhikhi] Voice connection failed", error);
            }
            if (pendingJoin.current !== request) return;
            pendingJoin.current = null;
            setJoinStatus(joined || onResult ? null : { ...request, text: "Не удалось подключиться к каналу.", pending: false });
            onResult?.(joined);
        };

        const problem = adapter.getProblem();
        const visibleJoinStatus = joinStatus?.guildId === guildId ? joinStatus : null;
        const actionIcon = (symbol, label, onClick, props) => h("button", {
            type: "button",
            className: "bomzhikhi-button bomzhikhi-action-icon" +
                (symbol === "enter" ? " bomzhikhi-channel-button" : ""),
            "aria-label": label, title: label, onClick, ...props
        }, icon(symbol));
        const openChannelAction = (targetGuildId, channelId, label, open, onResult, canAct) =>
            actionIcon("openChannel", label, event => {
                event?.stopPropagation();
                if (canAct && !canAct()) return;
                const previousPath = window.location?.pathname;
                const opened = open();
                if (canAct && !canAct()) return;
                if (opened) onRevealSidebar?.(channelId, previousPath, targetGuildId);
                onResult(opened);
            });
        const joinChannelAction = (label, connect, disabled) =>
            actionIcon("enter", label, connect, {disabled, "aria-disabled": joinStatus?.pending || undefined});
        const memberTraits = [searchRoleId && "ролью", cameraOnly && "камерой", streamOnly && "стримом"].filter(Boolean);
        const memberLabel = memberTraits.length ? `Участники с ${traitList.format(memberTraits)}` : "Участники";
        const counter = (type, count, label, value = String(count)) => h("span", {className: "bomzhikhi-channel-counter",
            "data-kind": type, "data-empty": count === 0, title: label, "aria-hidden": true}, icon(type), value);
        const exclusionEntries = useMemo(() => Object.entries(excluded)
            .sort(exclusionNameOrder(excludedIds.size))
            .map(([id, name]) => ({id, name, identity: renderMemberIdentity({id, name}, guildId, undefined, sameRoomScope, profileFeedback)})),
        [guildId, roomOwner, JSON.stringify(excluded)]);
        const showExclusions = exclusionsOpen && !watching;
        const labeledExclusions = useMemo(() => {
            if (!showExclusions) return exclusionEntries;
            // Keep one ID per ordinary name; only duplicate names need suffix counts.
            const groups = new Map();
            let needsHints = false;
            for (const {id, name} of exclusionEntries) {
                const key = normalizeRoleName(name), group = key || "без имени", first = groups.get(group);
                if (first === undefined) groups.set(group, id);
                else {
                    const suffixes = typeof first === "string" ? new Map([[first.slice(-4), 1]]) : first;
                    const suffix = id.slice(-4);
                    suffixes.set(suffix, (suffixes.get(suffix) ?? 0) + 1);
                    if (suffixes !== first) groups.set(group, suffixes);
                }
                if (!key || first !== undefined) needsHints = true;
            }
            if (!needsHints) return exclusionEntries;
            return exclusionEntries.map(entry => {
                const key = normalizeRoleName(entry.name), suffixes = groups.get(key || "без имени");
                if (key && typeof suffixes === "string") return entry;
                const id = entry.id, suffix = id.slice(-4);
                const collision = typeof suffixes !== "string" && suffixes.get(suffix) > 1;
                const hint = `ID ${collision || id === suffix ? id : "…" + suffix}`;
                if (key) return {...entry, hint};
                const name = "Без имени";
                return {id, name, hint, identity: renderMemberIdentity({id, name}, guildId, undefined, sameRoomScope, profileFeedback)};
            });
        }, [exclusionEntries, showExclusions]);

        const renderChannel = (channel, headingLevel) => {
            const expanded = memberDisclosures.get(channel.id) ?? expandRoleMembersByDefault;
            const rosterId = `bomzhikhi-roster-${channel.id}`;
            const toggleRoster = () => ownsRoom() && setMemberDisclosures(previous => {
                const next = new Map(previous);
                next.set(channel.id, !(previous.get(channel.id) ?? expandRoleMembersByDefault));
                return next;
            });
            const limited = channel.userLimit > 0;
            const full = limited && channel.occupantCount >= channel.userLimit;
            const occupancy = limited ? `${channel.occupantCount}/${channel.userLimit}` : `${channel.occupantCount}/∞`;
            const occupancyLabel = limited ? `${channel.occupantCount} из ${channel.userLimit}` : `${channel.occupantCount}, без лимита`;
            const status = channel.connected ? "Вы здесь" : full ? "Нет мест" : "Вход недоступен";
            const memberSummary = `${memberLabel} (${channel.matchCount})` +
                (channel.excludedMatchCount ? ` · Исключено: ${channel.excludedMatchCount}` : "");
            const shareMode = channelSort === "perspective";
            const percentage = channel.occupantCount ? Math.round(channel.roleMatchCount * 100 / channel.occupantCount) : null;
            const roleShare = `${channel.roleMatchCount}/${channel.occupantCount}` +
                (percentage === null ? "" : ` · ${percentage}%`);
            const roleCounterLabel = searchRoleId && (shareMode
                ? `${channel.roleMatchCount} из ${channel.occupantCount} в канале с выбранной ролью` +
                    (percentage === null ? "" : ` (${percentage}%)`)
                : `Участники с выбранной ролью: ${channel.roleMatchCount}`);
            const cameraCounterLabel = `Включённые камеры: ${channel.cameraCount}`;
            const streamCounterLabel = `Активные стримы: ${channel.streamCount}`;
            const joinLabel = `Подключиться к каналу «${channel.name}»`;
            const openLabel = `Открыть на сервере: «${channel.name}»`;

            return h(channel.connected ? "div" : "li", {
                key: channel.id, className: "bomzhikhi-channel", "data-channel-id": channel.id,
                "data-state": channel.connected ? "connected" : undefined,
                onClick: event => {
                    if (!event.target.closest("button, a, .bomzhikhi-channel-members")) toggleRoster();
                }
            },
                h("div", { className: "bomzhikhi-channel-header" },
                    h("div", { className: "bomzhikhi-channel-heading" },
                        h("div", {className: "bomzhikhi-channel-title", role: "heading", "aria-level": headingLevel}, h("button", {
                            type: "button", className: "bomzhikhi-channel-toggle",
                            "aria-label": `Состав канала «${channel.name}»`,
                            "aria-description": [memberSummary, roleCounterLabel, cameraCounterLabel, streamCounterLabel]
                                .filter(Boolean).join(". "),
                            "aria-expanded": expanded, "aria-controls": rosterId, onClick: toggleRoster
                        },
                            icon("voice"),
                            h("span", { className: "bomzhikhi-channel-name bomzhikhi-channel-label" }, channel.name))),
                        channel.category && h("p", { className: "bomzhikhi-muted bomzhikhi-channel-category" }, channel.category)),
                    h("div", { className: "bomzhikhi-channel-access" },
                        h("p", {
                            className: "bomzhikhi-muted bomzhikhi-channel-occupancy",
                            title: `Заполненность канала: ${occupancyLabel}`
                        }, occupancy),
                        openChannelAction(guildId, channel.id, openLabel,
                            () => ownsRoom() && adapter.openChannelOnServer(guildId, channel.id),
                            opened => {
                                if (!opened && !pendingJoin.current) setJoinStatus({guildId, channelId: channel.id,
                                    text: "Не удалось открыть канал на сервере.", pending: false});
                            }),
                        channel.connected || !channel.joinable
                        ? h("span", {
                            className: "bomzhikhi-tag bomzhikhi-muted",
                            "data-state": channel.connected ? "connected" : "unavailable",
                            title: status
                        }, icon(channel.connected ? "check" : full ? "exclude" : "lock"),
                        h("span", {className: "bomzhikhi-sr-only"}, status))
                        : joinChannelAction(joinLabel, () => joinChannel({guildId, channelId: channel.id},
                            () => ownsRoom() && adapter.join(guildId, channel.id, searchRoleId, excludedIds, excludedCategoryIds, filters,
                                beginFeedback(voiceFeedback, ownsRoom)))))),
                h("div", {className: "bomzhikhi-channel-counters"},
                    searchRoleId && counter("role", channel.roleMatchCount, roleCounterLabel, shareMode ? roleShare : undefined),
                    counter("camera", channel.cameraCount, cameraCounterLabel),
                    counter("stream", channel.streamCount, streamCounterLabel),
                    channel.excludedMatchCount > 0 && h("span", {className: "bomzhikhi-hidden-count"},
                        `Скрыто ${channel.excludedMatchCount}`)),
                h("div", {id: rosterId, className: "bomzhikhi-channel-members", hidden: !expanded},
                    expanded && (channel.members.length
                    ? h("ul", { className: "bomzhikhi-members", "aria-label": `Участники канала «${channel.name}»` },
                        channel.members.map(member => h("li", {
                            key: member.id, className: "bomzhikhi-member", "data-has-role": member.hasRole
                        },
                            h("span", {className: "bomzhikhi-member-identity"},
                                member.hasRole && h("span", {className: "bomzhikhi-member-role",
                                    title: "Есть выбранная роль", role: "img", "aria-label": "Есть выбранная роль"}, icon("role")),
                                renderMemberIdentity(member, guildId, channel.id, ownsRoom, profileFeedback)),
                            !member.self && h("div", {className: "bomzhikhi-member-actions"},
                                !Object.hasOwn(trackedUsers, member.id) && h("button", {
                                    type: "button", className: "bomzhikhi-button",
                                    "aria-label": `Отслеживать: ${member.name}`,
                                    title: "Отслеживать",
                                    onClick: event => {
                                        event.stopPropagation();
                                        if (!ownsRoom()) return;
                                        const next = event.currentTarget.nextElementSibling;
                                        if (onTrack?.(member) !== false) next?.focus({preventScroll: true});
                                    }
                                }, icon("track")),
                                h("button", {
                                    type: "button", className: "bomzhikhi-button",
                                    "aria-label": `Исключить из результатов: ${member.name}`,
                                    title: "Исключить",
                                    onClick: () => {
                                        if (!ownsRoom()) return;
                                        resultsRef.current?.focus({preventScroll: true});
                                        onExclude(member);
                                    }
                                }, icon("exclude"))))))
                    : channel.occupantCount
                        ? h("p", { className: "bomzhikhi-muted" }, "Вернуть участников можно в разделе «Исключения».")
                        : h("p", { className: "bomzhikhi-muted" }, "В канале пока никого нет."))));
        };

        const dynamicRoomText = useMemo(() => matchingChannels.some(row =>
            typeof row.userLimit !== "number" || (memberDisclosures.get(row.id) ?? expandRoleMembersByDefault)),
            [matchingChannels, memberDisclosures, expandRoleMembersByDefault]);

        return h("section", {
            className: "bomzhikhi-panel", role: "dialog", "aria-labelledby": "bomzhikhi-title", "data-compact": compactRows,
            tabIndex: -1, ref: panelRef, onKeyDown: handleEscape
        },
        h("header", { className: "bomzhikhi-header" },
            button("guild-button", () => guildPickerOpen ? closePicker("guild") : openPicker("guild"), {
                ref:guildButtonRef, disabled:!guildChoices.length, ...disclosure("guild-picker", guildPickerOpen),
                "aria-label":displayedGuild ? `Выбрать сервер. Сейчас: ${displayedGuild.name}` : "Выбрать сервер",
                title:displayedGuild?.name ?? "Выбрать сервер"
            }, guildAvatar(displayedGuild)),
            h("div", { className: "bomzhikhi-header-main", ref: titleRef },
                h("div", null,
                    h("h2", { id: "bomzhikhi-title", className: "bomzhikhi-title" }, "Бомжихи"),
                    h("p", { className: "bomzhikhi-subtitle", title: displayedGuild?.name }, displayedGuild?.name ?? "Голосовые каналы"))),
            button("settings", onOpenSettings, {...named("Настройки"), "aria-haspopup":"dialog"}, glyph("⚙︎")),
            button("close", onClose, {"aria-label":"Закрыть"}, glyph("×"))),
        guildPickerOpen && h("section", {
            id: "bomzhikhi-guild-picker", className: "bomzhikhi-guild-picker", "aria-label": "Серверы",
            ...focusScopes.guild, ref: guildPickerRef, onKeyDown: handleGuildPickerKeys
        },
            searchField(guildSearchRef, picker.text, "Название сервера", "Поиск сервера",
                text => dispatchPicker({kind:"guild", text})),
            matchingGuilds.length > 0
                ? h("ul", {className: "bomzhikhi-guild-options"},
                    favoriteGuilds.length > 0 && h("li", {className: "bomzhikhi-guild-group-title"}, "Избранные серверы"),
                    renderGuildGroup(favoriteGuilds, true),
                    favoriteGuilds.length > 0 && otherGuilds.length > 0 &&
                        h("li", {className: "bomzhikhi-guild-group-title"}, "Другие серверы"),
                    renderGuildGroup(otherGuilds, false))
                : message("Серверы не найдены.")),
        h("nav", {className:cname("view-switches"), "aria-label":"Разделы"},
            button(null, () => onViewChange?.("channels"), {"aria-pressed":!watching, "aria-controls":cname("channel-view")}, "Каналы"),
            button(null, () => onViewChange?.("tracked"), {"aria-pressed":watching, "aria-controls":cname("tracked-view"), ref:watchedTabRef}, "Отслеживаемые")),
        h("div", {className: "bomzhikhi-content bomzhikhi-watchlist", id: "bomzhikhi-tracked-view", hidden: !watching},
            (watchSnapshot || onTrackByQuery) &&
                h("div", {className: "bomzhikhi-watch-coverage"},
                    watchSnapshot && !watchUnavailable && h("details", null,
                        h("summary", {className: "bomzhikhi-muted"},
                            "Данные серверов ", `${watchCheckedCount}${watchGuildCount == null ? "" : `/${watchGuildCount}`}`),
                        checkedGuildNames?.length > 0 && h("p", null, checkedGuildNames.join(", ")),
                        h("p", {className: "bomzhikhi-muted"},
                            "В счётчик входят серверы, где проверен хотя бы один видимый голосовой канал или сцена, в том числе пустые. Учитываются данные, уже доступные клиенту Discord.")),
                    h("div", {className: "bomzhikhi-watch-tools"},
                        watchSnapshot && h("button", {
                            type: "button", className: "bomzhikhi-button bomzhikhi-watch-refresh", onClick: () => {
                                if (!watchUnavailable) return refreshWatch();
                                if (!acceptsSnapshotAction()) return;
                                unreadableOwner.current = null;
                                setWatchStatus("");
                                setWatchCheck(null);
                                setWatchRevision(current => current + 1);
                            },
                            "aria-label": "Обновить данные серверов", title: "Обновить данные серверов",
                            "aria-disabled": !watchUnavailable && activeWatchCheck?.pending || undefined
                        }, icon("refresh")),
                        onTrackByQuery && h("button", {
                            type: "button", className: "bomzhikhi-button bomzhikhi-watch-add", ref: watchAddButtonRef,
                            "aria-label": "Добавить пользователя",
                            "aria-expanded": watchAddOpen, "aria-controls": "bomzhikhi-watch-add-form",
                            onClick: () => watchAddOpen ? closeWatchAdd() : setWatchAddQuery("")
                        }, icon("add"), "Добавить"))),
            onTrackByQuery && h("form", {
                id: "bomzhikhi-watch-add-form", className: "bomzhikhi-watch-add-form", hidden: !watchAddOpen,
                onSubmit: submitWatchAdd
            },
                h("label", {htmlFor: "bomzhikhi-watch-add-input", className: "bomzhikhi-sr-only"},
                    "ID пользователя или точное имя Discord (@username)"),
                h("div", {className: "bomzhikhi-watch-add-fields"},
                    h("input", {
                        id: "bomzhikhi-watch-add-input", className: "bomzhikhi-search", ref: watchAddInputRef,
                        type: "text", placeholder: "ID или @username", value: watchAddQuery ?? "",
                        autoComplete: "off", autoCapitalize: "none", spellCheck: false,
                        "aria-invalid": watchAddError ? true : undefined,
                        "aria-describedby": watchAddError ? "bomzhikhi-watch-add-error" : undefined,
                        onChange: event => {
                            setWatchAddQuery(event.target.value);
                            setWatchAddError("");
                        }
                    }),
                    h("button", {type: "submit", className: "bomzhikhi-button"}, "Сохранить"),
                    h("button", {type: "button", className: "bomzhikhi-button", onClick: closeWatchAdd}, "Отмена")),
                h("p", {id: "bomzhikhi-watch-add-error", className: "bomzhikhi-error bomzhikhi-refresh-feedback",
                    role: "alert"}, watchAddError)),
            h("p", {role: "status", className: "bomzhikhi-muted bomzhikhi-refresh-feedback"},
                watchUnavailable ? "Данные временно недоступны. Нажмите «Обновить данные серверов», чтобы повторить."
                    : watchStatus || (joinStatus?.pending ? joinStatus.text : watchCheckStatus)),
            watchSnapshot
            ? h("ul", {className: "bomzhikhi-members", "aria-label": "Отслеживаемые участники"}, watchEntries.map(entry =>
                h("li", {className: "bomzhikhi-member", key: entry.id},
                    h("div", {className: "bomzhikhi-watch-identity"},
                        watchUnavailable ? h("span", null, entry.name)
                            : renderMemberIdentity(entry, entry.guildId, entry.channelId, acceptsSnapshotAction, profileFeedback),
                        !watchUnavailable && h("span", {className: "bomzhikhi-watch-location bomzhikhi-muted"},
                            entry.channelId ? `${entry.guildName} / ${entry.channelName}` : "Не найден в доступных голосовых данных")),
                    h("div", {className: "bomzhikhi-watch-actions"},
                        entry.channelId && adapter.openTrackedChannel && openChannelAction(entry.guildId, entry.channelId,
                            `Открыть канал «${entry.channelName}» на сервере «${entry.guildName}»`,
                            () => adapter.openTrackedChannel(entry.id, entry.guildId, entry.channelId, acceptsSnapshotAction),
                            opened => finishTrackedAction(opened, "Не удалось открыть канал. Местоположение или доступ могли измениться."), acceptsSnapshotAction),
                        entry.channelId && adapter.joinTrackedChannel && joinChannelAction(
                            entry.connected ? `Вы в канале «${entry.channelName}» на сервере «${entry.guildName}»`
                                : `Войти в канал «${entry.channelName}» на сервере «${entry.guildName}»`,
                            () => acceptsSnapshotAction() && joinChannel({guildId: entry.guildId, channelId: entry.channelId},
                                () => adapter.joinTrackedChannel(entry.id, entry.guildId, entry.channelId, acceptsSnapshotAction),
                                joined => finishTrackedAction(joined,
                                    "Не удалось войти в канал. Местоположение, доступ или заполненность могли измениться.")),
                            !entry.joinable),
                        actionIcon("exclude", `Перестать отслеживать: ${entry.name}`, () => {
                            if (!acceptsWork()) return;
                            if (onUntrack?.(entry.id) !== false) watchedTabRef.current?.focus();
                        })))))
            : !watchAddOpen && h("p", {className: "bomzhikhi-muted bomzhikhi-empty"}, onTrackByQuery
                ? "Список пуст. Добавьте пользователя по ID или имени Discord."
                : "Чтобы добавить человека, нажмите «Отслеживать» рядом с его именем.")),
        h("div", { className: "bomzhikhi-content", id: "bomzhikhi-channel-view", ref: contentRef, hidden: watching },
            h("section", { className: "bomzhikhi-section bomzhikhi-toolbar", "aria-label": "Фильтры каналов" },
                h("div", {className: "bomzhikhi-filter-switches"},
                    button("filter-switch", toggleRole, {
                        id:cname("role-heading"), disabled:!roles.length, "data-active":Boolean(searchRoleId) || pickerOpen,
                        ...(selectedRole ? {"aria-pressed":Boolean(searchRoleId)} : disclosure("role-picker", pickerOpen))
                    }, icon("role"), "Роль"),
                    filterSwitch("Камеры", cameraOnly, onCameraOnly, "camera"),
                    filterSwitch("Стримы", streamOnly, onStreamOnly, "stream")),
                h("div", {className:cname("role-controls")},
                    button("role-button", () => pickerOpen ? closePicker() : openPicker("role", roleButtonRef.current), {
                        ref:roleButtonRef, disabled:!roles.length, ...disclosure("role-picker", pickerOpen),
                        "aria-labelledby":"bomzhikhi-role-heading bomzhikhi-role-selection"
                    }, h("span", {id:cname("role-selection"), className:cname("role-selection"), title:selectedRole ? `ID: ${selectedRole.id}` : undefined},
                        roleLabel(selectedRole), selectedRole?.showId && hint(selectedRole.id)), glyph(pickerOpen ? "▴" : "▾")),
                    selectedRole && button("favorite-button", () => onToggleFavorite(roleId), {
                        "aria-label":"Избранная роль", "aria-pressed":favorite,
                        title:favorite ? "Убрать роль из избранного" : "Добавить роль в избранное"
                    }, icon("star")),
                    roleId && button("reset-role", () => selectRole(null), named("Сбросить роль"), glyph("×"))),
                rolesUnavailable && message("Роли временно недоступны. Нажмите «Обновить список каналов»."),
                pickerOpen && h(RolePicker, {initialQuery:picker.text, roles, orderedRoles, favoriteIds:preferences.favoriteRoleIds,
                    roleId, rolesUnavailable, searchRef, rolePickerRef, revealSelectedRole, focusScope:focusScopes.role, selectRole,
                    onQuery:text => { if (dynamicRoomText || !sameRoomScope()) setPicker(active => active === picker ? {...active,text} : active); }}),
                filterSwitch("Только доступные каналы", joinableOnly, onJoinableOnly)),
            h("section", { ...focusScopes.rooms, className: "bomzhikhi-section bomzhikhi-results", "aria-labelledby": "bomzhikhi-results-heading" },
                h("div", { className: "bomzhikhi-results-header" },
                    h("div", { className: "bomzhikhi-results-title" },
                        h("h3", {
                            className: "bomzhikhi-section-title", id: "bomzhikhi-results-heading", tabIndex: -1, ref: resultsRef
                        }, "Каналы"),
                        hasFilters && h("span", { className: "bomzhikhi-results-count" }, String(matchingChannels.length))),
                    h("div", { className: "bomzhikhi-results-actions" },
                        selectField("Порядок каналов", channelSort, value => {
                            if (channelSort === value) return;
                            captureScroll();
                            onChannelSort(value);
                        }, {className:cname("channel-sort")}, Object.entries(CHANNEL_SORTS).map(option)),
                        button("refresh", refreshResults, named("Обновить список каналов"), glyph("↻")))),
                h(RefreshOptions, {channelRefreshSeconds, onChannelRefreshSeconds, autoRefreshChannels, intervalDraft, panelScope,
                    onAutoRefreshChannels: enabled => {
                        if (onAutoRefreshChannels(enabled) === false) return;
                        pendingRefresh.current.changedAt = null;
                        if (enabled) {
                            captureScroll();
                            setChannelRevision(current => current + 1);
                        }
                    }
                }),
                channelSort === "perspective" && !searchRoleId && message(
                    "Фильтр роли выключен. Каналы отсортированы по доступности и названию.", null, false),
                message(refreshFailed ? "Не удалось обновить список каналов. Попробуйте ещё раз."
                    : manualRefresh > 0 && h("span", {key:manualRefresh}, problem ? "Данные обновлены частично." : "Список обновлён."), "refresh-feedback"),
                problem && message(problem, "error"),
                visibleJoinStatus && message(visibleJoinStatus.text, visibleJoinStatus.pending ? null : "error"),
                !problem && (hasFilters || !rolesUnavailable) && !currentChannel && !otherChannels.length && message(
                    hasFilters ? "Нет каналов по выбранным фильтрам." : roleId
                        ? "Сохранённая роль недоступна. Выберите другую или включите другой фильтр."
                        : "Выберите роль или включите фильтр по камере, стримам или доступности.", "empty"),
                currentChannel && h("section", {
                    className: "bomzhikhi-channel-group", "aria-labelledby": "bomzhikhi-current-channel-heading"
                },
                    groupTitle("current-channel-heading", "Текущий голосовой канал"),
                    renderChannel(currentChannel, 5)),
                otherChannels.length > 0 && h("div", { className: "bomzhikhi-channel-group" },
                    currentChannel && groupTitle("other-channels-heading", "Другие каналы"),
                    h("ul", {
                        className: "bomzhikhi-channels",
                        "aria-labelledby": currentChannel ? "bomzhikhi-other-channels-heading" : undefined
                    }, otherChannels.map(channel => renderChannel(channel, currentChannel ? 5 : 4)))))),
        h("details", { className: "bomzhikhi-filters", hidden: watching,
            onToggle: event => {
                if (event.target === event.currentTarget) setExclusionsOpen(event.currentTarget.open);
            }
        },
            h("summary", { className: "bomzhikhi-filters-summary", ref: exclusionsRef },
                "Исключения", h("span", { className: "bomzhikhi-filters-count" }, String(exclusionEntries.length + excludedCategoryIds.size))),
            h("div", { className: "bomzhikhi-filters-body" },
                h("details", {
                    className: "bomzhikhi-exclusions bomzhikhi-category-exclusions",
                    ...focusScopes.category, onToggle: event => setCategoryExpanded(event.currentTarget.open)
                },
                    h("summary", { ref: categorySummaryRef }, `Исключённые категории (${excludedCategoryIds.size})`),
                    categoriesOpen && (categories.length > 0
                        ? h(React.Fragment, null,
                            h("p", { className: "bomzhikhi-muted" }, "Отметьте категории, чтобы скрыть их голосовые каналы из результатов."),
                            categoryOptions)
                        : h("p", { className: "bomzhikhi-muted" }, "На сервере нет доступных категорий."))),
                h("section", {
                    className: "bomzhikhi-exclusions bomzhikhi-participant-exclusions",
                    ...focusScopes.participant, "aria-labelledby": "bomzhikhi-participant-exclusions-heading"
                },
                    groupTitle("participant-exclusions-heading", `Исключённые участники (${exclusionEntries.length})`),
                    exclusionEntries.length
                        ? h("ul", { className: "bomzhikhi-members" }, labeledExclusions.map(({id, name, hint, identity}) =>
                            h("li", { key: id, className: "bomzhikhi-member" },
                                identity,
                                hint && h("small", {className: "bomzhikhi-role-id", title: `ID: ${id}`}, hint),
                                h("button", {
                                    type: "button", className: "bomzhikhi-button",
                                    "aria-label": `Вернуть в результаты: ${name}${hint ? ", " + hint : ""}`,
                                    onClick: () => onRestore(id)
                                }, "Вернуть"))))
                        : h("p", { className: "bomzhikhi-muted" }, "Список пуст.")))));
    };
}

const launcherCss = `
#bomzhikhi-launcher {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 7px;
    flex: 0 0 auto;
    width: calc(100% - 16px);
    margin: 6px 8px;
    padding: 6px 10px;
    border: 1px solid var(--border-subtle, #555867);
    border-radius: 6px;
    background: var(--background-mod-subtle, #33353f);
    color: var(--text-normal, #f2f3f5);
    font: 600 13px/1.4 var(--font-primary, sans-serif);
    text-align: start;
    cursor: pointer;
}
#bomzhikhi-launcher::before {
    content: "";
    flex: none;
    width: 12px;
    height: 15px;
    color: #c2b4ff;
    background:
        linear-gradient(currentColor, currentColor) left center / 2px 8px no-repeat,
        linear-gradient(currentColor, currentColor) center / 2px 14px no-repeat,
        linear-gradient(currentColor, currentColor) right center / 2px 8px no-repeat;
}
.theme-light #bomzhikhi-launcher::before { color: #5c40ad; }
#bomzhikhi-launcher:hover, #bomzhikhi-launcher[aria-expanded="true"] {
    background: var(--background-mod-strong, #454753);
}
#bomzhikhi-launcher:focus-visible {
    outline: 2px solid var(--focus-primary, #5b8cff);
    outline-offset: 2px;
}
#bomzhikhi-launcher.bomzhikhi-launcher-floating {
    position: fixed;
    z-index: 10;
    inset: 72px auto auto 50%;
    width: max-content;
    max-width: calc(100vw - 32px);
    transform: translateX(-50%);
    margin: 0;
    background: var(--background-floating, #282930);
}
body:has([role="dialog"][aria-modal="true"]:not(#bomzhikhi-root *)) #bomzhikhi-launcher.bomzhikhi-launcher-floating,
[aria-hidden="true"] #bomzhikhi-launcher.bomzhikhi-launcher-floating {
    display: none;
}
`;

// @addon-only
function getChannelSidebarScroller(sidebar, row) {
    const navigation = sidebar.closest("nav, [role='navigation']") ?? sidebar;
    const scrollable = element => element.clientHeight > 0 &&
        /^(auto|scroll|overlay)$/.test(window.getComputedStyle(element).overflowY);
    for (let element = row?.parentElement; element && navigation.contains(element); element = element.parentElement) {
        if (scrollable(element)) return element;
    }
    if (row) return null;
    if (scrollable(sidebar)) return sidebar;
    return [...sidebar.querySelectorAll('[class^="scroller_"], [class*=" scroller_"]')].find(scrollable) ?? null;
}

function revealChannelInSidebar(api, adapter, guildId, channelId, previousPath) {
    const path = `/channels/${encodeURIComponent(guildId)}/${encodeURIComponent(channelId)}`;
    const byItemId = `[data-list-item-id=${JSON.stringify(`channels___${channelId}`)}]`;
    const byPath = `a[href=${JSON.stringify(path)}]`;
    const guildPath = `/channels/${encodeURIComponent(guildId)}/`;
    let release, frame = null;
    let reachedTarget = false;
    let categoryChecked = false;
    let nativeScrollerTried = null;
    let searchScroller = null;
    let startScrollTop;
    let pages = 0;
    let corrections = 0;
    let closed = false;

    const finish = () => { closed = true; release?.(); };

    const queueFrame = () => {
        if (closed || frame !== null) return;
        frame = window.requestAnimationFrame(() => {
            frame = null;
            if (closed) return;
            try {
                update();
            } catch {
                finish();
            }
        });
    };

    function update() {
        const currentPath = window.location.pathname;
        if (currentPath !== path) {
            if (reachedTarget || currentPath !== previousPath) finish();
            return;
        }
        reachedTarget = true;
        const nativeGuildId = adapter.getNativeGuildId();
        if (nativeGuildId && nativeGuildId !== guildId) return;
        if (!adapter.isVisibleSidebarChannel(guildId, channelId)) return finish();

        const sidebar = document.getElementById("channels");
        if (!sidebar?.getClientRects().length) return;
        const item = sidebar.querySelector(byItemId);
        const row = sidebar.querySelector(byPath) ?? item?.querySelector("a, button") ?? item;
        if (row?.getClientRects().length) {
            const scroller = getChannelSidebarScroller(sidebar, row);
            if (!scroller) return finish();
            const rowBounds = row.getBoundingClientRect();
            if (!rowBounds.height) return;
            const viewportTop = scroller.getBoundingClientRect().top + scroller.clientTop;
            const centeredTop = scroller.scrollTop + rowBounds.top + rowBounds.height / 2 -
                viewportTop - scroller.clientHeight / 2;
            const boundedTop = Math.max(0, Math.min(centeredTop, scroller.scrollHeight - scroller.clientHeight));
            if (Math.abs(scroller.scrollTop - boundedTop) < 1 || corrections++ >= 4) return finish();
            scroller.scrollTop = boundedTop;
            queueFrame();
            return;
        }

        const sample = sidebar.querySelector(`a[href^=${JSON.stringify(guildPath)}]`) ??
            [...sidebar.querySelectorAll('[data-list-item-id^="channels___"]')].find(element =>
                adapter.isSidebarItemInGuild(guildId, element.getAttribute("data-list-item-id").slice("channels___".length)));
        if (!sample) return;
        if (!categoryChecked) {
            categoryChecked = true;
            if (adapter.revealSidebarCategory(guildId, channelId)) {
                queueFrame();
                return;
            }
        }
        const scroller = getChannelSidebarScroller(sidebar, sample);
        if (!scroller || scroller.scrollHeight <= scroller.clientHeight) return;
        if (nativeScrollerTried !== scroller) {
            nativeScrollerTried = scroller;
            const position = adapter.getSidebarChannelPosition(guildId, channelId);
            if (position) {
                let fiber = api.ReactUtils?.getInternalInstance?.(scroller);
                for (let depth = 0; fiber && depth < 24; depth++, fiber = fiber.return) {
                    const handle = fiber.ref?.current;
                    if (handle?.getScrollerNode?.() !== scroller || typeof handle.getScrollPosition !== "function") continue;
                    const offset = handle.getScrollPosition(position.section, position.row)?.[0];
                    if (!Number.isFinite(offset)) continue;
                    scroller.scrollTop = offset;
                    queueFrame();
                    return;
                }
            }
        }

        // Older clients can leave offscreen rows unmounted without exposing the list handle.
        if (searchScroller !== scroller) {
            searchScroller = scroller;
            startScrollTop = scroller.scrollTop;
            scroller.scrollTop = 0;
        } else {
            const next = Math.min(scroller.scrollTop + scroller.clientHeight * 0.8, scroller.scrollHeight - scroller.clientHeight);
            if (pages++ >= 64 || next - scroller.scrollTop < 1) {
                scroller.scrollTop = startScrollTop;
                finish();
                return;
            }
            scroller.scrollTop = next;
        }
        queueFrame();
    }

    release = withSubscriptions(own => {
        const events = new AbortController(), {signal} = events;
        own(() => {
            closed = true;
            nativeScrollerTried = searchScroller = null;
            if (frame !== null) window.cancelAnimationFrame(frame);
        });
        own(() => events.abort());
        const observer = new MutationObserver(queueFrame);
        own(() => observer.disconnect());
        own(adapter.subscribeSidebarChanges(queueFrame));
        const deadline = window.setTimeout(finish, 3000);
        own(() => window.clearTimeout(deadline));
        observer.observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:["href", "data-list-item-id"]});
        const cancelOnInput = event => { if (event.target.closest?.("#channels")) finish(); };
        for (const type of ["wheel", "pointerdown", "touchstart", "keydown"]) {
            document.addEventListener(type, cancelOnInput, {capture:true, signal});
        }
        window.addEventListener("popstate", queueFrame, {signal});
        queueFrame();
    });
    if (closed) release(); // An input can be dispatched synchronously during attachment.
    return finish;
}

function getLauncherAnchor(channels, launcher) {
    // Discord anchors its top unread bar to a wrapper immediately before the scroller.
    let previous = channels?.previousElementSibling;
    if (previous === launcher) previous = launcher.previousElementSibling;
    const unreadWrapper = '[class^="positionedContainer_"], [class*=" positionedContainer_"]';
    return previous?.matches(unreadWrapper) ? previous : channels;
}

// @end-addon-only
// Rendering and the store subscription must agree: null is a failed read, [] a known empty catalog.
function readPanelRoles(read, guildId) {
    try { return read(guildId, null); }
    catch { return null; }
}

// IDs are opaque: validate presence without rewriting their original key.
function isNonblankId(id) {
    return typeof id === "string" && id.trim().length > 0;
}

function roomSessionFor(owner, id) {
    if (!isNonblankId(id)) return null;
    return owner?.id === id ? owner : {id};
}

function isDiscordUserId(id) {
    return typeof id === "string" && /^[1-9]\d{16,19}$/.test(id) &&
        (id.length < 20 || id <= "18446744073709551615");
}

function isPreferenceRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizeSavedNames(value) {
    if (!isPreferenceRecord(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([id, name]) =>
        isNonblankId(id) && typeof name === "string"));
}

// Read-modify-write must distinguish a missing key from a failed storage read.
function loadUiPreference(data, key) {
    return typeof data.loadForUpdate === "function" ? data.loadForUpdate(key) : data.load(key);
}

// Unknown automatic-refresh policy stays paused; ordinary appearance flags keep a quiet fallback.
function readUiFlag(api, key, defaultOn = false) {
    try {
        const value = loadUiPreference(api.Data, key);
        return value === undefined ? defaultOn : value === true;
    } catch { return false; }
}

// Data.save may return nothing on success. Only an explicit refusal or a thrown error signals failure.
function saveUiPreference(api, key, value, failure = "Не удалось сохранить настройку. Попробуйте ещё раз.") {
    try {
        if (api.Data.save(key, value) !== false) return true;
    } catch { /* Handled like a refused write below. */ }
    if (failure) api.UI?.showToast?.(failure, {type: "error"});
    return false;
}

class BomzhikhiPanel {
    start(api, React) {
        this.api = api;
        try {
            this.adapter = this.createAdapter(api);
            const host = this.adapter;
            if (host.showUnfilteredChannels === true && host.getRoomSession === undefined) {
                // The v1 embedded adapter exposes only the current account ID.
                let owner;
                const getRoomSession = (id = host.getCurrentUserId()) => {
                    owner = roomSessionFor(owner, id);
                    return owner;
                };
                this.adapter = Object.assign(Object.create(host), {
                    getRoomSession, isCurrentRoomSession: token => Boolean(token && token === getRoomSession())
                });
            }
            this.Panel = createPanel(this.api, this.adapter, React);
            this.preferences = this.loadPreferences();
            this.trackedUsers = normalizeSavedNames(this.readSavedNames());
            this.activeView = "channels";
            this.api.DOM.addStyle(launcherCss + panelCss);

            this.launcher = document.createElement("button");
            this.launcher.id = "bomzhikhi-launcher";
            this.launcher.type = "button";
            this.launcher.textContent = "Бомжихи";
            this.launcher.title = "Поиск голосовых каналов";
            this.launcher.setAttribute("aria-controls", "bomzhikhi-root");
            this.launcher.setAttribute("aria-haspopup", "dialog");
            this.launcher.setAttribute("aria-expanded", "false");
            this.launcher.onclick = () => {
                if (this.panelMount) this.closePanel(true);
                else {
                    this.updateGuild();
                    if (this.catalogUnavailable) this.showCatalogUnavailable(true);
                    else if (this.guildId) this.renderPanel();
                }
            };

            this.panelHost = document.createElement("div");
            this.panelHost.id = "bomzhikhi-root";
            this.observeLayout?.();
            this.unsubscribeGuild = this.adapter.subscribeGuild(() => this.updateGuild(), () => this.catalogUnavailable,
                frame => this.updateGuild(frame));
            this.updateGuild();
        } catch (error) {
            this.stop();
            throw error;
        }
    }

    savePanelPreference(key, value, api = this.api) {
        if (!saveUiPreference(api, key, value)) return false;
        if (this.panelMount) this.renderPanel();
        return true;
    }

    getSettingsPanel() {
        const api = this.api ?? this.getHostApi();
        const appearance = [
            ["expandRoleMembersByDefault", "Раскрывать участников по умолчанию"],
            ["compactRows", "Компактные карточки каналов"]
        ];
        return api.UI.buildSettingsPanel({
            settings: [
                ...appearance.map(([id, name]) => ({type: "switch", id, name, value: readUiFlag(api, id)})),
                ...(this.getUpdateSettings?.(api) ?? [])
            ],
            onChange: (_category, id, enabled) => {
                if (typeof enabled !== "boolean") return;
                if (appearance.some(([key]) => key === id)) {
                    return this.savePanelPreference(id, enabled, api);
                }
                if (id !== "automaticUpdates") return;
                this.setAutomaticUpdates?.(api, enabled);
            }
        });
    }

    openSettings(trigger) {
        trigger.focus();
        this.api.UI.showConfirmationModal("Настройки «Бомжихи»", this.getSettingsPanel(), {
            confirmText: "Готово", cancelText: null
        });
    }

    stop() {
        if (!this.api) return;
        this.unsubscribeGuild?.();
        this.unsubscribeGuild = null;
        this.stopLayout?.();
        this.closePanel(false);
        if (this.launcher) this.launcher.onclick = null;
        this.launcher?.remove();
        this.panelHost?.remove();
        this.api.DOM.removeStyle();
        this.guildId = null;
        this.catalogUnavailable = false;
        this.launcher = null;
        this.panelHost = null;
        this.Panel = null;
        this.preferences = null;
        this.trackedUsers = null;
        this.adapter = null;
        this.api = null;
    }

    closeExpiredRoomPanel() {
        if (!this.panelMount || !this.roomPanelOwner || this.adapter?.getRoomSession?.() === this.roomPanelOwner) return false;
        this.closePanel(false);
        return true;
    }

    // A render can finish after the user tabs away or switches windows.
    catalogFocusGuard() {
        const host = this.panelHost, doc = host?.ownerDocument;
        const owned = () => doc.activeElement === this.launcher || host.contains(doc.activeElement);
        const restore = doc?.hasFocus() && owned();
        return () => restore && doc.hasFocus() && (doc.activeElement === doc.body || owned());
    }

    readGuildUi(read, opening = false) {
        try { return read(); }
        catch { this.showCatalogUnavailable(opening); return undefined; }
    }

    showCatalogUnavailable(opening = false) {
        if (this.catalogUnavailable && this.panelMount) return;
        const mayFocus = this.catalogFocusGuard();
        if (!this.catalogUnavailable) {
            // Keep only what the user typed on this open screen; never cache results or write this to storage.
            if (this.activeView === "channels" && this.roomPanelOwner && this.roomPanelOwner === this.adapter?.getRoomSession?.()) {
                const scope = this.panelGuildScope;
                const input = scope?.panel?.querySelector("#bomzhikhi-role-picker input, #bomzhikhi-guild-picker input");
                const search = input?.value ? {kind:input.parentElement.id === "bomzhikhi-role-picker" ? "role" : "guild", text:input.value} : null;
                const interval = scope?.readIntervalDraft?.();
                this.catalogDraft = scope?.recovery?.draft ?? (search || interval
                    ? {owner:this.roomPanelOwner, guild:this.guildId, search, interval} : null);
            }
            this.catalogUnavailable = this.catalogEpoch = {};
            this.panelGuildScope = {};
            this.guildId = null;
            this.cancelSidebarReveal?.();
            this.cancelSidebarReveal = null;
            this.placeElements();
        }
        if (!opening && !this.panelMount) return;
        // React replaces the child during its normal commit; never synchronously unmount a root from a lifecycle callback.
        const mount = this.panelMount ??= this.api.ReactDOM.createRoot(this.panelHost);
        const epoch = this.catalogEpoch;
        this.roomPanelOwner = this.adapter?.getRoomSession?.();
        this.launcher.setAttribute("aria-expanded", "true");
        const active = () => this.panelMount === mount && this.catalogUnavailable === epoch && !this.closeExpiredRoomPanel();
        const h = this.api.React.createElement;
        const close = () => { if (active()) this.closePanel(true); };
        mount.render(h("section", {className:"bomzhikhi-panel", role:"dialog", "aria-label":"Бомжихи",
            onKeyDown: event => { if (consumeEscape(event)) close(); }},
            h("p", {role:"status"}, "Список серверов временно недоступен."),
            h("button", {className:"bomzhikhi-button", type:"button", ref: node => { if (node && mayFocus()) node.focus(); },
                onClick: () => { if (active()) this.updateGuild(); }}, "Повторить"),
            h("button", {className:"bomzhikhi-button", type:"button", onClick:close}, "Закрыть")));
    }

    updateGuild(frame) {
        if (!this.api) return;
        this.closeExpiredRoomPanel();
        if (frame === null) { this.showCatalogUnavailable(); return; }
        const recovering = this.catalogUnavailable;
        let guildId, choices;
        const changedOpenGuild = frame?.guildId && this.panelMount && this.guildId !== frame.guildId;
        if (recovering || changedOpenGuild) {
            // Initial discovery, recovery, and an actual server change may attach a late host store.
            const snapshot = this.readGuildUi(() => { this.adapter.refresh(); return this.adapter.getGuildSnapshot(); });
            if (!snapshot) { this.showCatalogUnavailable(); return; }
            ({guildId, choices} = snapshot);
        } else if (frame) {
            ({guildId, choices} = frame);
        } else {
            guildId = this.readGuildUi(() => this.adapter.getGuildId() || null);
            if (guildId === undefined) return;
        }
        const restoring = recovering && guildId && this.panelMount;
        const focusOnOpen = restoring ? this.catalogFocusGuard() : undefined;
        const draft = this.catalogDraft;
        this.catalogDraft = null;
        this.catalogUnavailable = false;
        if (!recovering && this.guildId === guildId) {
            if (this.panelMount) this.renderPanel(undefined, choices);
            return;
        }

        this.panelGuildScope = {}; // A -> B -> A remounts the keyed panel within the same React root.
        this.guildId = guildId;
        if (!guildId) {
            if (recovering) this.closePanel(false, false); // Empty is not a user request to forget a browsed server.
            this.launcher.remove();
            this.resetLayout?.();
            if (this.panelMount) this.placeElements();
            else this.panelHost.remove();
            return;
        }

        this.placeElements();
        if (this.panelMount) {
            if (!restoring && !changedOpenGuild) this.adapter.refresh();
            this.renderPanel(focusOnOpen, choices, draft);
        }
    }

    // null means unreadable or an unknown schema, not an empty destination.
    readGuildPreferences(migrate = false) {
        const key = "guildPreferences";
        try {
            const saved = loadUiPreference(this.api.Data, key);
            if (saved !== undefined) return isPreferenceRecord(saved) ? saved : null;
            const legacy = this.loadLegacyPreferences?.(key);
            if (legacy == null) return {};
            if (!isPreferenceRecord(legacy)) return null;
            if (migrate) {
                try { this.api.Data.save(key, legacy); } catch { /* Keep the separate readable legacy copy. */ }
            }
            return legacy;
        } catch { return null; }
    }

    loadPreferences() {
        return this.readGuildPreferences(true) ?? {};
    }

    getPreferences(guildId) {
        const raw = Object.hasOwn(this.preferences, guildId) ? this.preferences[guildId] : null;
        const saved = isPreferenceRecord(raw) ? raw : {};
        const favoriteRoleIds = Array.isArray(saved.favoriteRoleIds)
            ? [...new Set(saved.favoriteRoleIds.filter(isNonblankId))]
            : [];
        return {
            ...saved,
            roleId: isNonblankId(saved.roleId) ? saved.roleId : null,
            roleFilterEnabled: saved.roleFilterEnabled !== false,
            channelSort: normalizeChannelSort(saved.channelSort),
            cameraOnly: saved.cameraOnly === true,
            streamOnly: saved.streamOnly === true,
            joinableOnly: saved.joinableOnly === true,
            excluded: normalizeSavedNames(saved.excluded),
            favoriteRoleIds,
            excludedCategories: normalizeSavedNames(saved.excludedCategories)
        };
    }

    readSavedNames() {
        try {
            const value = loadUiPreference(this.api.Data, "trackedUsers");
            return value === undefined ? {} : isPreferenceRecord(value) ? value : null;
        } catch { return null; }
    }

    updateTrackedUsers(id, name, isCurrent) {
        return this.editSavedName(id, name, "Не удалось сохранить список. Попробуйте ещё раз.", isCurrent) === "saved";
    }

    editSavedName(id, name, failure, isCurrent = () => Boolean(this.panelMount)) {
        if (!isNonblankId(id) || !isCurrent()) return "unavailable";
        const stored = this.readSavedNames();
        if (!isCurrent()) return "unavailable";
        const exists = stored !== null && Object.hasOwn(stored, id);
        if (stored === null || (exists && typeof stored[id] !== "string")) {
            if (failure) this.api.UI?.showToast?.(failure, {type: "error"});
            return "unavailable";
        }
        const adding = typeof name === "string";
        if (adding === exists) {
            if (Object.hasOwn(this.trackedUsers, id) !== exists || (exists && this.trackedUsers[id] !== stored[id])) {
                this.trackedUsers = normalizeSavedNames(stored);
                this.renderPanel();
            }
            return exists ? "duplicate" : "unavailable";
        }
        const updated = adding ? {...stored, [id]: name} : {...stored};
        if (!adding) delete updated[id];
        if (!saveUiPreference(this.api, "trackedUsers", updated, failure) || !isCurrent()) return "unavailable";
        this.trackedUsers = normalizeSavedNames(updated);
        this.renderPanel();
        return "saved";
    }

    trackUserByQuery(query, accountId, panelCurrent = () => Boolean(this.panelMount)) {
        const isCurrent = () => panelCurrent() && accountId && this.adapter?.getCurrentUserId?.() === accountId;
        if (!isCurrent()) return {status: "unavailable"};
        try {
            const result = this.adapter.resolveTrackingUser(query);
            if (result?.status !== "found") return result ?? {status: "unavailable"};
            const {id, name} = result;
            if (!isDiscordUserId(id)) return {status: "invalid"};
            if (!isCurrent()) return {status: "unavailable"};
            if (id === accountId) return {status: "self"};
            const label = typeof name === "string" && name.trim() ? name : id;
            const status = this.editSavedName(id, label, null, isCurrent);
            return status === "saved" ? {status: "added", name: label} : {status};
        }
        catch {
            return {status: "unavailable"};
        }
    }

    getChannelRefreshSeconds() {
        try {
            const seconds = loadUiPreference(this.api.Data, "channelRefreshSeconds");
            return seconds === undefined ? 0 : isChannelRefreshInterval(seconds) ? seconds : null;
        } catch { return null; }
    }

    getFavoriteGuildIds(userId, forUpdate = false) {
        if (!userId) return [];
        try {
            const saved = loadUiPreference(this.api.Data, `favoriteGuildIds-${userId}`);
            if (saved === undefined) return []; // Only a known absent key starts empty.
            if (!Array.isArray(saved)) return null;
            const ids = saved.filter(isNonblankId);
            return forUpdate && ids.length !== saved.length ? null : [...new Set(ids)];
        } catch { return null; }
    }

    renderPanel(focusOnOpen, confirmedChoices, draft) {
        if (this.closeExpiredRoomPanel() || this.catalogUnavailable) return;
        const guildId = this.guildId;
        if (!guildId) return;
        if (!this.panelMount) this.adapter.refresh(); // Optional host stores can become available after startup.
        const guildChoices = confirmedChoices ?? this.readGuildUi(() => this.adapter?.getGuildChoices() ?? [], true);
        if (guildChoices === undefined) return;
        if (!this.panelMount) {
            this.cancelSidebarReveal?.();
            this.cancelSidebarReveal = null;
            this.placeElements();
            this.panelMount = this.api.ReactDOM.createRoot(this.panelHost);
            this.launcher.setAttribute("aria-expanded", "true");
        }
        const userId = this.adapter?.getCurrentUserId?.();
        this.roomPanelOwner = this.activeView === "tracked" ? null : this.adapter?.getRoomSession?.(userId);
        const favoriteGuildIds = this.getFavoriteGuildIds(userId);
        const refreshSeconds = this.getChannelRefreshSeconds();
        const mount = this.panelMount;
        const guildScope = this.panelGuildScope, catalogEpoch = this.catalogEpoch;
        const samePanel = () => this.panelMount === mount && this.panelGuildScope === guildScope && this.guildId === guildId;
        const isCurrent = () => samePanel() &&
            (!this.adapter?.getGuildId || this.readGuildUi(() => this.adapter.getGuildId()) === guildId) &&
            this.adapter?.getCurrentUserId?.() === userId;
        const displayed = this.getPreferences(guildId);
        const update = change => {
            if (!isCurrent() || !isNonblankId(guildId)) return false;
            const latest = this.readGuildPreferences();
            if (!isCurrent()) return false;
            const raw = latest && (Object.hasOwn(latest, guildId) ? latest[guildId] : {});
            const delta = isPreferenceRecord(raw) ? change(raw) : null;
            if (delta === null) {
                this.api.UI?.showToast?.("Не удалось прочитать настройки сервера. Попробуйте ещё раз.", {type: "error"});
                return false;
            }
            if (!delta) {
                // Storage already has the requested value; reconcile a stale control without writing.
                const cached = Object.hasOwn(this.preferences, guildId) ? this.preferences[guildId] : null;
                if (change(isPreferenceRecord(cached) ? cached : {}) !== undefined) {
                    this.preferences = latest;
                    this.renderPanel();
                }
                return;
            }
            const preferences = {...latest, [guildId]: {...raw, ...delta}};
            if (!saveUiPreference(this.api, "guildPreferences", preferences)) return false;
            this.preferences = preferences;
            this.renderPanel();
            return true;
        };
        const setFlag = key => value => update(raw =>
            typeof value === "boolean" && (key === "roleFilterEnabled" ? raw[key] !== false : raw[key] === true) !== value
                ? {[key]: value} : undefined);
        const setNamedExclusion = (field, id, name, excluded) => update(raw => {
            if (!isNonblankId(id) || typeof excluded !== "boolean") return;
            const names = raw[field] === undefined ? {} : raw[field];
            if (!isPreferenceRecord(names)) return null;
            if (excluded) {
                if (typeof name === "string" && (!Object.hasOwn(names, id) || names[id] !== name))
                    return {[field]: {...names, [id]: name}};
            } else if (Object.hasOwn(names, id)) {
                const {[id]: removed, ...remaining} = names;
                return {[field]: remaining};
            }
        });
        // Same-guild updates may replace a scheduled React render before it commits.
        if (focusOnOpen) guildScope.recovery = {focusOnOpen, draft:
            draft && draft.guild === guildId && draft.owner === this.roomPanelOwner ? draft : null};
        const recovery = guildScope?.recovery;
        this.panelMount.render(this.api.React.createElement(this.Panel, {
            key: guildId,
            isRoomPanelCurrent: samePanel, panelOwner:this.roomPanelOwner,
            guildId,
            guildChoices, focusOnOpen: recovery?.focusOnOpen, searchDraft: recovery?.draft?.search ?? null,
            intervalDraft: recovery?.draft?.interval, panelScope: guildScope,
            favoriteGuildIds: favoriteGuildIds ?? [],
            onToggleFavoriteGuild: userId ? id => {
                if (!isCurrent()) return false;
                if (!this.readGuildUi(() => this.adapter.getGuildChoices().some(guild => guild.id === id))) return false;
                const current = this.getFavoriteGuildIds(userId, true);
                if (!isCurrent()) return false;
                if (current === null) {
                    this.api.UI?.showToast?.("Не удалось прочитать избранное. Попробуйте ещё раз.", {type: "error"});
                    return false;
                }
                const selected = current.includes(id);
                if (favoriteGuildIds?.includes(id) !== selected) {
                    this.renderPanel(); // Restore the true star before accepting another click.
                    return false;
                }
                const saved = selected ? current.filter(guildId => guildId !== id) : [...current, id];
                return this.savePanelPreference(`favoriteGuildIds-${userId}`, saved);
            } : undefined,
            focusGuildButton: this.focusGuildButton,
            onBrowseGuild: id => {
                if (!samePanel() || !this.readGuildUi(() => this.adapter.browseGuild(id))) return false;
                this.focusGuildButton = id !== guildId;
                this.updateGuild();
                this.focusGuildButton = false;
                return true;
            },
            preferences: displayed,
            trackedUsers: this.trackedUsers,
            activeView: this.activeView,
            onViewChange: activeView => {
                if (!samePanel() || this.activeView === activeView) return;
                this.activeView = activeView;
                this.renderPanel();
            },
            onTrack: ({id, name}) => this.updateTrackedUsers(id, name, isCurrent),
            onTrackByQuery: typeof this.adapter?.resolveTrackingUser === "function" ? query => this.trackUserByQuery(query, userId, samePanel) : undefined,
            onUntrack: id => this.updateTrackedUsers(id, undefined, isCurrent),
            expandRoleMembersByDefault: readUiFlag(this.api, "expandRoleMembersByDefault"),
            compactRows: readUiFlag(this.api, "compactRows"),
            autoRefreshChannels: refreshSeconds !== null && readUiFlag(this.api, "autoRefreshChannels", true),
            channelRefreshSeconds: refreshSeconds,
            onChannelRefreshSeconds: seconds => {
                if (!isCurrent()) return false;
                if (!isChannelRefreshInterval(seconds) || this.getChannelRefreshSeconds() === seconds) return;
                return this.savePanelPreference("channelRefreshSeconds", seconds);
            },
            onAutoRefreshChannels: enabled => isCurrent() && this.savePanelPreference("autoRefreshChannels", enabled),
            onOpenSettings: event => samePanel() && this.openSettings(event.currentTarget),
            onRole: roleId => {
                // The visible option may outlive its role until the next store-driven frame.
                if (!isCurrent()) return false;
                if (roleId !== null) {
                    try { if (this.adapter?.hasRole(guildId, roleId) !== true) return false; }
                    catch { return false; } // An unavailable role source cannot confirm the old choice.
                }
                return update(raw => raw.roleFilterEnabled === false || (isNonblankId(raw.roleId) ? raw.roleId : null) !== roleId
                    ? {roleId, roleFilterEnabled: true} : undefined);
            },
            onRoleFilter: setFlag("roleFilterEnabled"),
            onCameraOnly: setFlag("cameraOnly"),
            onStreamOnly: setFlag("streamOnly"),
            onJoinableOnly: setFlag("joinableOnly"),
            onChannelSort: channelSort => update(raw =>
                Object.hasOwn(CHANNEL_SORTS, channelSort) && normalizeChannelSort(raw.channelSort) !== channelSort
                    ? {channelSort} : undefined),
            onExclude: ({id, name}) => setNamedExclusion("excluded", id, name, true),
            onRestore: id => setNamedExclusion("excluded", id, null, false),
            onToggleFavorite: roleId => update(raw => {
                if (!isNonblankId(roleId)) return;
                const ids = raw.favoriteRoleIds === undefined ? [] : raw.favoriteRoleIds;
                if (!Array.isArray(ids)) return null;
                const remove = displayed.favoriteRoleIds.includes(roleId);
                if (ids.includes(roleId) === remove)
                    return {favoriteRoleIds: remove ? ids.filter(id => id !== roleId) : [...ids, roleId]};
            }),
            onSetCategoryExcluded: ({id, name}, excluded) => setNamedExclusion("excludedCategories", id, name, excluded),
            onRevealSidebar: this.revealSidebar && ((channelId, previousPath, targetGuildId) => {
                // Navigation may already have switched guilds; only the originating open window may finish.
                if (this.panelMount !== mount || this.catalogEpoch !== catalogEpoch) return;
                this.cancelSidebarReveal?.();
                this.cancelSidebarReveal = this.revealSidebar(targetGuildId, channelId, previousPath);
            }),
            onClose: () => {
                if (samePanel()) this.closePanel(true);
            }
        }));
    }

    closePanel(restoreFocus, resetBrowse = true) {
        this.catalogDraft = null;
        if (this.panelGuildScope) delete this.panelGuildScope.recovery;
        this.roomPanelOwner = null;
        this.cancelSidebarReveal?.();
        this.cancelSidebarReveal = null;
        if (!this.panelMount) return;
        this.panelMount.unmount();
        this.panelMount = null;
        if (resetBrowse) this.adapter?.resetBrowsedGuild();
        this.launcher.setAttribute("aria-expanded", "false");
        if (restoreFocus) {
            this.placeElements();
            this.launcher.focus();
        }
    }
}

// @addon-only
module.exports = class Bomzhikhi extends BomzhikhiPanel {
    constructor(meta) {
        super();
        this.meta = meta;
    }

    getHostApi() {
        return new BdApi("Bomzhikhi");
    }

    createAdapter(api) {
        return createDiscordAdapter(api);
    }

    start() {
        if (this.api) return;
        super.start(this.getHostApi(), BdApi.React);
        try {
            this.releaseUpdater = createReleaseUpdater(this.api, this.meta,
                () => this.api.Data.load("automaticUpdates") !== false);
            if (this.api.Data.load("automaticUpdates") !== false) this.releaseUpdater?.start();
        } catch (error) {
            this.api.Logger?.warn("Не удалось запустить проверку обновлений", error);
        }
    }

    getUpdateSettings(api) {
        let automatic;
        try { automatic = api.Data.load("automaticUpdates") !== false; }
        catch { /* The manual check and ordinary settings remain independent. */ }
        return [
            ...(automatic === undefined ? [] : [{
                type: "switch",
                id: "automaticUpdates",
                name: "Автоматические обновления",
                note: "Проверять GitHub Releases и устанавливать новые стабильные версии плагина.",
                value: automatic
            }]),
            {
                type: "button",
                id: "checkUpdates",
                name: "Проверка обновлений",
                note: "Проверить GitHub Releases и установить новый стабильный выпуск, если он доступен." +
                    (automatic === undefined ? " Не удалось прочитать настройку автообновлений. Откройте настройки ещё раз." : ""),
                children: "Проверить обновления",
                disabled: !this.releaseUpdater,
                onClick: () => this.releaseUpdater?.checkNow()
            }
        ];
    }

    setAutomaticUpdates(api, enabled) {
        api.Data.save("automaticUpdates", enabled);
        if (enabled) {
            api.Data.save("lastReleaseCheck", 0);
            this.releaseUpdater?.start();
        } else {
            this.releaseUpdater?.stopAutomatic();
        }
    }

    loadLegacyPreferences(key) {
        return BdApi.Data.load("VoiceRoleNavigator", key);
    }

    observeLayout() {
        this.scheduleLayout = () => {
            if (this.layoutFrame || (!this.guildId && !this.panelMount)) return;
            this.layoutFrame = requestAnimationFrame(() => {
                this.layoutFrame = 0;
                this.placeElements();
            });
        };
        this.sidebarSizeObserver = typeof ResizeObserver === "function"
            ? new ResizeObserver(this.scheduleLayout)
            : null;
        this.sidebarStyleObserver = new MutationObserver(this.scheduleLayout);
        this.observer = new MutationObserver(records => {
            if (!this.guildId && !this.panelMount) return;
            if (!this.guildId) {
                if (!this.panelHost.isConnected) this.scheduleLayout();
                return;
            }
            if (!this.panelHost.isConnected || !this.launcher.isConnected ||
                (this.sidebar && !this.sidebar.isConnected) ||
                (!this.launcher.classList.contains("bomzhikhi-launcher-floating") &&
                    this.launcher.nextElementSibling !== getLauncherAnchor(this.sidebar, this.launcher))) {
                this.scheduleLayout();
                return;
            }
            if (this.sidebar && this.panelHost.parentNode !== document.body) return;
            const selector = "#app-mount, #channels";
            for (const record of records) {
                for (const node of record.addedNodes) {
                    if (node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector))) {
                        this.scheduleLayout();
                        return;
                    }
                }
            }
        });
        this.observer.observe(document.body, {childList: true, subtree: true});
        window.addEventListener("resize", this.scheduleLayout);
    }

    revealSidebar(guildId, channelId, previousPath) {
        return revealChannelInSidebar(this.api, this.adapter, guildId, channelId, previousPath);
    }

    placeElements() {
        if (!this.guildId && !this.catalogUnavailable && !this.panelMount) return;
        const app = document.getElementById("app-mount") || document.body;
        if (this.panelHost.parentNode !== app) app.append(this.panelHost);
        this.panelHost.hidden = !this.guildId && !this.catalogUnavailable;
        if (this.panelHost.hidden) return;

        const channels = this.sidebar && app.contains(this.sidebar)
            ? this.sidebar
            : app.querySelector("#channels");
        if (this.sidebar !== channels) {
            this.sidebarSizeObserver?.disconnect();
            this.sidebarStyleObserver?.disconnect();
            this.sidebar = channels;
            if (channels) this.sidebarSizeObserver?.observe(channels);
            for (let element = channels; element; element = element.parentElement) {
                this.sidebarStyleObserver?.observe(element, {
                    attributes: true,
                    attributeFilter: ["class", "style", "hidden", "aria-hidden"]
                });
                if (element === app) break;
            }
        }
        const floatingClass = "bomzhikhi-launcher-floating";
        const modalOpen = document.querySelector?.(`${hostModalSelector}, dialog:modal`);
        const floatingBehindModal = modalOpen && this.launcher.classList.contains(floatingClass);
        const anchor = getLauncherAnchor(channels, this.launcher);
        if (modalOpen && this.launcher.isConnected &&
            (floatingBehindModal || (anchor && this.launcher.nextElementSibling === anchor))) return;
        let useSidebar = channels?.getClientRects().length > 0 &&
            (channels.checkVisibility?.({visibilityProperty: true}) ?? true) &&
            !floatingBehindModal;
        const hadFocus = document.activeElement === this.launcher;
        this.launcher.classList.toggle(floatingClass, !useSidebar);
        if (useSidebar) {
            if (this.launcher.nextElementSibling !== anchor) anchor.before(this.launcher);
            if (!modalOpen && document.elementFromPoint) {
                const {left, top, width, height} = this.launcher.getBoundingClientRect();
                if (width > 0 && height > 0) {
                    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
                    useSidebar = this.launcher.contains(hit) || this.panelHost.contains(hit);
                }
            }
        }
        if (!useSidebar) {
            this.launcher.classList.toggle(floatingClass, true);
            const baseSelector = '[class^="baseLayer_"], [class*=" baseLayer_"]';
            const fallback = channels?.closest(baseSelector) || app.querySelector(baseSelector) || app;
            if (this.launcher.parentNode !== fallback) fallback.append(this.launcher);
        }
        if (hadFocus && document.activeElement !== this.launcher) this.launcher.focus();
    }

    resetLayout() {
        this.sidebarSizeObserver?.disconnect();
        this.sidebarStyleObserver?.disconnect();
        this.sidebar = null;
    }

    stopLayout() {
        this.observer?.disconnect();
        this.observer = null;
        this.sidebarSizeObserver?.disconnect();
        this.sidebarSizeObserver = null;
        this.sidebarStyleObserver?.disconnect();
        this.sidebarStyleObserver = null;
        this.sidebar = null;
        if (this.scheduleLayout) window.removeEventListener("resize", this.scheduleLayout);
        if (this.layoutFrame) cancelAnimationFrame(this.layoutFrame);
        this.layoutFrame = 0;
    }

    stop() {
        this.releaseUpdater?.stop();
        this.releaseUpdater = null;
        super.stop();
    }
};
// @end-addon-only
