// 核对 package.zip 的内容：theme.json 必填字段、必需文件、扁平布局、图片格式与体积上限。
// 本地交付与 CD 共用同一份校验；内置 zip 中央目录解析，零外部依赖。
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import zlib from "node:zlib";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ZIP = path.join(ROOT, "package.zip");
const MANIFEST_PATH = path.join(ROOT, "theme.json");
const CSS_PATH = path.join(ROOT, "theme.css");

const ICON_MAX_BYTES = 64 * 1024;
const PREVIEW_MAX_BYTES = 512 * 1024;

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

const IMAGE_MIME_BY_EXTENSION = new Map([
    [".png", "image/png"],
    [".jpg", "image/jpeg"],
    [".jpeg", "image/jpeg"],
    [".webp", "image/webp"],
    [".avif", "image/avif"],
]);
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const VALID_MODES = new Set(["light", "dark"]);
const VALID_FRONTENDS = new Set(["all", "desktop", "desktop-window", "mobile", "browser-desktop", "browser-mobile"]);

const readEntries = (buffer) => {
    let eocd = -1;
    const minOffset = Math.max(0, buffer.length - 22 - 65535);
    for (let offset = buffer.length - 22; offset >= minOffset; offset--) {
        if (buffer.readUInt32LE(offset) === EOCD_SIGNATURE) {
            eocd = offset;
            break;
        }
    }
    if (eocd < 0) {
        throw new Error("package.zip has no end of central directory record");
    }
    const entries = [];
    let offset = buffer.readUInt32LE(eocd + 16);
    const total = buffer.readUInt16LE(eocd + 10);
    for (let index = 0; index < total; index++) {
        if (buffer.readUInt32LE(offset) !== CENTRAL_SIGNATURE) {
            throw new Error("package.zip central directory is corrupt");
        }
        const nameLength = buffer.readUInt16LE(offset + 28);
        const extraLength = buffer.readUInt16LE(offset + 30);
        const commentLength = buffer.readUInt16LE(offset + 32);
        entries.push({
            name: buffer.toString("utf8", offset + 46, offset + 46 + nameLength),
            size: buffer.readUInt32LE(offset + 24),
            compressedSize: buffer.readUInt32LE(offset + 20),
            method: buffer.readUInt16LE(offset + 10),
            localOffset: buffer.readUInt32LE(offset + 42),
        });
        offset += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
};

/** 取出某个条目的原始字节（仅支持 stored 与 deflate），用于校验图片实际格式。 */
const readEntryBytes = (buffer, entry) => {
    if (buffer.readUInt32LE(entry.localOffset) !== LOCAL_SIGNATURE) {
        throw new Error(`package.zip local header for ${entry.name} is corrupt`);
    }
    const nameLength = buffer.readUInt16LE(entry.localOffset + 26);
    const extraLength = buffer.readUInt16LE(entry.localOffset + 28);
    const start = entry.localOffset + 30 + nameLength + extraLength;
    const data = buffer.subarray(start, start + entry.compressedSize);
    if (entry.method === 0) {
        return data;
    }
    if (entry.method === 8) {
        return zlib.inflateRawSync(data);
    }
    throw new Error(`${entry.name} uses unsupported compression method ${entry.method}`);
};

const isAvifBrand = (brand) => brand.toString("ascii") === "avif" || brand.toString("ascii") === "avis";

/** 按 magic bytes 判定图片实际格式，与集市 rules/images.go 的判定一致；未知返回空串。 */
const detectImageMime = (data) => {
    if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
        return "image/png";
    }
    if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
        return "image/jpeg";
    }
    if (data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") {
        return "image/webp";
    }
    if (data.length >= 16 && data.toString("ascii", 4, 8) === "ftyp") {
        let boxSize = data.readUInt32BE(0);
        if (boxSize === 0) {
            boxSize = data.length;
        }
        if (boxSize >= 16 && data.length >= boxSize) {
            if (isAvifBrand(data.subarray(8, 12))) {
                return "image/avif";
            }
            for (let offset = 16; offset + 4 <= boxSize; offset += 4) {
                if (isAvifBrand(data.subarray(offset, offset + 4))) {
                    return "image/avif";
                }
            }
        }
    }
    return "";
};

const checkCssBalance = (css) => {
    const stripped = css
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/"(?:\\.|[^"\\])*"/g, "\"\"")
        .replace(/'(?:\\.|[^'\\])*'/g, "''");
    let depth = 0;
    for (const ch of stripped) {
        if (ch === "{") {
            depth++;
        } else if (ch === "}") {
            depth--;
        }
        if (depth < 0) {
            return false;
        }
    }
    return depth === 0;
};

if (!fs.existsSync(ZIP)) {
    console.error("package.zip is missing, run `pnpm run build` first");
    process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
const problems = [];

for (const field of ["name", "author", "url", "version"]) {
    if (typeof manifest[field] !== "string" || manifest[field].trim() === "") {
        problems.push(`theme.json is missing the required field ${field}`);
    }
}
if (typeof manifest.version === "string" && !SEMVER.test(manifest.version)) {
    problems.push(`theme.json version ${manifest.version} is not a valid semver without the v prefix`);
}

if (!Array.isArray(manifest.modes) || manifest.modes.length === 0 || manifest.modes.some((m) => !VALID_MODES.has(m))) {
    problems.push("theme.json modes must be a non-empty array of 'light' and/or 'dark'");
}
if (manifest.frontends !== undefined) {
    if (!Array.isArray(manifest.frontends) || manifest.frontends.length === 0 || manifest.frontends.some((f) => !VALID_FRONTENDS.has(f))) {
        problems.push("theme.json frontends contains invalid values");
    } else if (manifest.frontends.includes("all") && manifest.frontends.length > 1) {
        problems.push("theme.json frontends cannot combine 'all' with other values");
    }
}

const readmeField = manifest.readme;
const readmes = [];
if (readmeField === null || typeof readmeField !== "object" || Array.isArray(readmeField)) {
    problems.push("theme.json is missing the required field readme (object with a default key)");
} else {
    if (typeof readmeField.default !== "string" || readmeField.default.trim() === "") {
        problems.push("theme.json readme is missing the required key default");
    }
    for (const [locale, value] of Object.entries(readmeField)) {
        if (locale !== "default" && locale.includes("_")) {
            problems.push(`theme.json readme locale ${locale} should use BCP 47 hyphen instead of underscore`);
        }
        if (typeof value !== "string" || value.trim() === "") {
            problems.push(`theme.json readme.${locale} must be a non-empty filename`);
            continue;
        }
        if (value.startsWith("/") || value.includes("..") || value.includes("\\")) {
            problems.push(`theme.json readme.${locale} must be a package-root relative path without .. or backslashes`);
            continue;
        }
        if (!readmes.includes(value)) {
            readmes.push(value);
        }
    }
}

const iconName = manifest.icon || "icon.png";
const previewName = manifest.preview
    || (fs.existsSync(path.join(ROOT, "assets", "preview.png")) ? "preview.png" : "");

for (const [field, value] of [["icon", manifest.icon], ["preview", manifest.preview]]) {
    if (value === undefined) {
        continue;
    }
    if (typeof value !== "string" || value.trim() === "" || value !== value.trim()) {
        problems.push(`theme.json ${field} must be a non-empty filename without surrounding whitespace`);
        continue;
    }
    if (value.includes("/") || value.includes("\\") || path.basename(value) !== value) {
        problems.push(`theme.json ${field} must be a file at the package root, got ${value}`);
        continue;
    }
    if (!IMAGE_MIME_BY_EXTENSION.has(path.extname(value).toLowerCase())) {
        problems.push(`theme.json ${field} ${value} has an unsupported format; only PNG, JPEG, WebP and AVIF are allowed`);
    }
}

// 纯 CSS 主题禁止包含已废弃的 theme.js
if (fs.existsSync(path.join(ROOT, "theme.js"))) {
    problems.push("deprecated theme.js must not exist in a pure CSS theme");
}

if (!fs.existsSync(CSS_PATH)) {
    problems.push("theme.css is missing");
} else {
    const css = fs.readFileSync(CSS_PATH, "utf8");
    if (!checkCssBalance(css)) {
        problems.push("theme.css has unbalanced curly braces");
    }
    if (!css.includes("html[data-theme-mode=\"light\"]") || !css.includes("html[data-theme-mode=\"dark\"]")) {
        problems.push("theme.css must define both html[data-theme-mode=\"light\"] and html[data-theme-mode=\"dark\"] scopes");
    }
}

const required = [
    "theme.json",
    "theme.css",
    "LICENSE",
    // 集市要求包根必须有 README.md（大小写敏感），与 readme 字段声明无关
    "README.md",
    iconName,
    ...(previewName ? [previewName] : []),
    ...readmes,
];
const requiredSet = new Set(required);

// 集市限制：icon <= 64 KiB，preview <= 512 KiB
const imageLimits = new Map([
    [iconName, ICON_MAX_BYTES],
    ...(previewName ? [[previewName, PREVIEW_MAX_BYTES]] : []),
]);

const zip = fs.readFileSync(ZIP);
const entries = readEntries(zip);
const names = entries.map((entry) => entry.name);

required
    .filter((file) => !names.includes(file))
    .forEach((file) => problems.push(`missing ${file}`));

names
    .filter((name) => name.endsWith("/"))
    .forEach((name) => problems.push(`unexpected directory entry ${name}`));

names
    .filter((name) => !requiredSet.has(name) && !name.endsWith("/"))
    .forEach((name) => problems.push(`unexpected file ${name}`));

for (const [name, limit] of imageLimits) {
    const entry = entries.find((item) => item.name === name);
    if (!entry) {
        continue;
    }
    if (entry.size > limit) {
        problems.push(`${name} is ${entry.size} bytes, over the ${limit} byte limit`);
    }
    const expected = IMAGE_MIME_BY_EXTENSION.get(path.extname(name).toLowerCase());
    if (expected) {
        const actual = detectImageMime(readEntryBytes(zip, entry));
        if (actual !== expected) {
            problems.push(`${name} has extension ${path.extname(name)} (${expected}) but its content is ${actual || "an unknown format"}`);
        }
    }
}

if (problems.length > 0) {
    problems.forEach((problem) => console.error(`::error::${problem}`));
    process.exit(1);
}

const total = entries.reduce((sum, entry) => sum + entry.size, 0);
console.log(`package.zip ok: ${names.length} files, ${total} bytes uncompressed`);
