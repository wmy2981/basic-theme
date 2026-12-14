// 按 Conventional Commits 分类生成 Release 说明。
// 用法：node scripts/release-notes.mjs [起始 tag] [结束 ref]
//   起始 tag 省略时取全部历史；结束 ref 省略时取 HEAD。
//   仓库还没有任何正式发行版（GitHub Release）时改成首次发行的整篇说明：
//   主题信息表 + 双语 README 全文 + 提交说明；此时所有提交都还没发行过，
//   忽略起始 tag，一律取全部历史。判定只看发行版，不看 tag。
// 仓库地址优先取 GITHUB_REPOSITORY，本地执行时回落到 origin。
import {execFileSync} from "node:child_process";

const SECTIONS = new Map([
    ["feat", ["✨", "Features"]],
    ["fix", ["🐛", "Bug Fixes"]],
    ["perf", ["⚡", "Performance"]],
    ["revert", ["⏪️", "Reverts"]],
    ["refactor", ["♻️", "Refactoring"]],
    ["docs", ["📝", "Documentation"]],
    ["build", ["📦", "Build System"]],
    ["ci", ["👷", "Continuous Integration"]],
    ["test", ["✅", "Tests"]],
    ["style", ["💄", "Styles"]],
    ["chore", ["🔧", "Chores"]],
]);
const OTHER_SECTION = ["📌", "Other Changes"];
const BREAKING_SECTION = ["💥", "Breaking Changes"];
const BREAKING_SUBJECT = /^[a-z]+(?:\([^)]*\))?!:/;
const BREAKING_BODY = /^BREAKING[ -]CHANGE:/m;

const IGNORED_SUBJECTS = [
    /^chore(\([^)]*\))?!?:\s*bump\b/i,
    /^chore(\([^)]*\))?!?:\s*v?\d+\.\d+\.\d+/i,
    /^v?\d+\.\d+\.\d+$/,
];

const git = (...args) => execFileSync("git", args, {encoding: "utf8"}).trim();

const repository = () => {
    if (process.env.GITHUB_REPOSITORY) {
        return process.env.GITHUB_REPOSITORY;
    }
    return git("remote", "get-url", "origin").replace(/^.*[:/]([^/]+\/[^/]+?)(\.git)?$/, "$1");
};

const hasRelease = () => {
    const releases = execFileSync("gh", [
        "release", "list", "--repo", repository(), "--exclude-drafts", "--limit", "1", "--json", "tagName",
    ], {encoding: "utf8"}).trim();
    return JSON.parse(releases || "[]").length > 0;
};

const [fromTag, toRef = "HEAD"] = process.argv.slice(2);
const initialRelease = !hasRelease();
const range = fromTag && !initialRelease ? `${fromTag}..${toRef}` : toRef;

const commits = git("log", "--no-merges", "--format=%H%x1f%s%x1f%b%x1e", range)
    .split("\x1e")
    .map((record) => record.replace(/^\n/, ""))
    .filter((record) => record !== "")
    .map((record) => {
        const [sha, subject, body = ""] = record.split("\x1f");
        return {sha, subject, body};
    });

const sections = new Map();
for (const {sha, subject, body} of commits) {
    if (IGNORED_SUBJECTS.some((pattern) => pattern.test(subject))) {
        continue;
    }
    const conventional = /^([a-z]+)(?:\(([^)]*)\))?!?:\s*(.+)$/.exec(subject);
    const type = conventional ? conventional[1] : "";
    const scope = conventional ? conventional[2] : "";
    const description = conventional ? conventional[3] : subject;
    const breaking = BREAKING_SUBJECT.test(subject) || BREAKING_BODY.test(body);
    const [emoji, title] = breaking ? BREAKING_SECTION : (SECTIONS.get(type) || OTHER_SECTION);
    const heading = `${emoji} ${title}`;
    const link = `([${sha.slice(0, 7)}](https://github.com/${repository()}/commit/${sha}))`;
    const entry = `- ${scope ? `**${scope}**: ` : ""}${description} ${link}`;
    sections.set(heading, [...(sections.get(heading) || []), entry]);
}

const orderedHeadings = [BREAKING_SECTION, ...SECTIONS.values(), OTHER_SECTION]
    .map(([emoji, title]) => `${emoji} ${title}`)
    .filter((heading) => sections.has(heading));
const commitNotes = orderedHeadings.length === 0
    ? "_No notable changes_"
    : orderedHeadings.map((heading) => `### ${heading}\n\n${sections.get(heading).join("\n")}`).join("\n\n");

const show = (file) => git("show", `${toRef}:${file}`);
const cell = (value) => String(value).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

const themeTable = () => {
    const theme = JSON.parse(show("theme.json"));
    const pkg = JSON.parse(show("package.json"));
    const value = (field) => {
        if (Array.isArray(field)) {
            return field.join(", ");
        }
        if (field && typeof field === "object") {
            return field.default || Object.values(field)[0] || "";
        }
        return String(field ?? "");
    };
    const bilingual = (field) => {
        if (typeof field === "string") {
            return field;
        }
        return [field?.default, field?.["zh-CN"]].filter(Boolean).join(" ");
    };
    const rows = [
        ["Name / 名称", theme.name],
        ["Display name / 显示名", bilingual(theme.displayName)],
        ["Version / 版本", theme.version],
        ["Min SiYuan version / 最低思源版本", theme.minAppVersion],
        ["Author / 作者", theme.author && `[@${theme.author}](https://github.com/${theme.author})`],
        ["Repository / 仓库", theme.url && `[${repository()}](${theme.url})`],
        ["License / 许可证", pkg.license],
        ["Description / 简介", bilingual(theme.description)],
        ["Modes / 外观模式", theme.modes],
        ["Frontends / 前端", theme.frontends],
        ["Keywords / 关键词", theme.keywords],
        ["Funding / 赞助", theme.funding?.custom],
    ]
        .map(([name, field]) => [name, value(field)])
        .filter(([, text]) => text !== "");
    return `| Item / 项目 | Value / 内容 |\n| --- | --- |\n${rows.map(([name, text]) => `| ${cell(name)} | ${cell(text)} |`).join("\n")}`;
};

const LANGUAGE_SWITCH = /^(?:\*\*[^*]+\*\*|\[[^\]]+\]\([^)]*README[^)]*\))(?:\s*·\s*(?:\*\*[^*]+\*\*|\[[^\]]+\]\([^)]*README[^)]*\)))+\s*\n(\s*\n)?/gm;

const absoluteLinks = (markdown) => {
    const base = `https://github.com/${repository()}/blob/main/`;
    return markdown.replace(/\]\(([^)\s]+)\)/g, (match, target) => {
        if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(target)) {
            return match;
        }
        const [targetPath, anchor] = target.replace(/^\.?\//, "").split("#");
        return `](${base}${targetPath}${anchor ? `#${anchor}` : ""})`;
    });
};

const details = (summary, content) => `<details><summary>${summary}</summary>\n\n${absoluteLinks(content.replace(LANGUAGE_SWITCH, "")).trimEnd()}\n\n</details>`;

if (!initialRelease) {
    console.log(commitNotes);
} else {
    console.log([
        "# Initial Release / 初次发行",
        themeTable(),
        details("Learn about this theme", show("README.md")),
        details("了解这个主题", show("README.zh-CN.md")),
        details("Release notes generated from commits", commitNotes),
    ].join("\n\n"));
}
