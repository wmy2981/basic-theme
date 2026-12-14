// 思源纯样式主题打包脚本：清空并写入 dist/，按 theme.json 收集静态文件与图片，
// 生成扁平的 package.zip（零外部依赖，仅使用 Node.js 内置模块）。
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import zlib from "node:zlib";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const ZIP_OUT = path.join(ROOT, "package.zip");
const MANIFEST_PATH = path.join(ROOT, "theme.json");

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));

/** 按 theme.json 声明查找 assets/ 中的图标与预览图，声明但缺失时直接报错。 */
function imageAssets() {
    return [
        ["icon", "icon.png"],
        ["preview", "preview.png"],
    ].flatMap(([field, defaultName]) => {
        const declared = manifest[field];
        const name = declared || (fs.existsSync(path.join(ROOT, "assets", defaultName)) ? defaultName : "");
        if (!name) {
            return [];
        }
        const source = path.join(ROOT, "assets", name);
        if (!fs.existsSync(source)) {
            throw new Error(`theme.json declares ${field} as ${name}, but ${path.relative(ROOT, source)} does not exist`);
        }
        return [{source, name}];
    });
}

/** 收集生产包内的全部静态文件。 */
function packageFiles() {
    const readmes = [...new Set(Object.values(manifest.readme ?? {}))];
    const files = [
        {source: path.join(ROOT, "theme.json"), name: "theme.json"},
        {source: path.join(ROOT, "theme.css"), name: "theme.css"},
        {source: path.join(ROOT, "LICENSE"), name: "LICENSE"},
        ...readmes.map((name) => ({source: path.join(ROOT, name), name})),
        ...imageAssets(),
    ];
    for (const file of files) {
        if (!fs.existsSync(file.source)) {
            throw new Error(`Required package file is missing: ${path.relative(ROOT, file.source)}`);
        }
    }
    return files;
}

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    crcTable[i] = c >>> 0;
}

function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
        c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
}

function toDosDateTime(date) {
    const year = Math.max(1980, date.getFullYear()) - 1980;
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const hours = date.getHours();
    const minutes = date.getMinutes();
    const seconds = Math.floor(date.getSeconds() / 2);
    return {
        dosDate: (year << 9) | (month << 5) | day,
        dosTime: (hours << 11) | (minutes << 5) | seconds,
    };
}

/** 将扁平文件列表打包为标准 ZIP Buffer。 */
function createZip(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
        const nameBuf = Buffer.from(entry.name, "utf8");
        const rawData = entry.data;
        const compressed = zlib.deflateRawSync(rawData, {level: 9});
        const useDeflate = compressed.length < rawData.length;
        const payload = useDeflate ? compressed : rawData;
        const method = useDeflate ? 8 : 0;
        const crc = crc32(rawData);
        const {dosDate, dosTime} = toDosDateTime(entry.mtime);

        const localHeader = Buffer.alloc(30);
        localHeader.writeUInt32LE(0x04034b50, 0);
        localHeader.writeUInt16LE(20, 4);
        localHeader.writeUInt16LE(0x0800, 6);
        localHeader.writeUInt16LE(method, 8);
        localHeader.writeUInt16LE(dosTime, 10);
        localHeader.writeUInt16LE(dosDate, 12);
        localHeader.writeUInt32LE(crc, 14);
        localHeader.writeUInt32LE(payload.length, 18);
        localHeader.writeUInt32LE(rawData.length, 22);
        localHeader.writeUInt16LE(nameBuf.length, 26);
        localHeader.writeUInt16LE(0, 28);

        localParts.push(localHeader, nameBuf, payload);

        const centralHeader = Buffer.alloc(46);
        centralHeader.writeUInt32LE(0x02014b50, 0);
        centralHeader.writeUInt16LE(0x0314, 4);
        centralHeader.writeUInt16LE(20, 6);
        centralHeader.writeUInt16LE(0x0800, 8);
        centralHeader.writeUInt16LE(method, 10);
        centralHeader.writeUInt16LE(dosTime, 12);
        centralHeader.writeUInt16LE(dosDate, 14);
        centralHeader.writeUInt32LE(crc, 16);
        centralHeader.writeUInt32LE(payload.length, 20);
        centralHeader.writeUInt32LE(rawData.length, 24);
        centralHeader.writeUInt16LE(nameBuf.length, 28);
        centralHeader.writeUInt16LE(0, 30);
        centralHeader.writeUInt16LE(0, 32);
        centralHeader.writeUInt16LE(0, 34);
        centralHeader.writeUInt16LE(0, 36);
        centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38);
        centralHeader.writeUInt32LE(offset, 42);

        centralParts.push(centralHeader, nameBuf);
        offset += localHeader.length + nameBuf.length + payload.length;
    }

    const centralDir = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralDir.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...localParts, centralDir, eocd]);
}

fs.rmSync(DIST, {recursive: true, force: true});
fs.mkdirSync(DIST, {recursive: true});

const files = packageFiles();
const entries = [];
for (const file of files) {
    const target = path.join(DIST, file.name);
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.copyFileSync(file.source, target);
    const stat = fs.statSync(file.source);
    entries.push({
        name: file.name.split(path.sep).join("/"),
        data: fs.readFileSync(file.source),
        mtime: stat.mtime,
    });
}

const zipBuffer = createZip(entries);
fs.writeFileSync(ZIP_OUT, zipBuffer);
console.log(`Built package.zip: ${entries.length} files, ${zipBuffer.length} bytes`);
