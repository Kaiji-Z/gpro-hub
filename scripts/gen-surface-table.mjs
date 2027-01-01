import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENT_SURFACE_REGISTRY } from '../packages/core/dist/surfaceRegistry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const START_MARKER = '<!-- surface:start -->';
const END_MARKER = '<!-- surface:end -->';

const DOMAIN_ORDER = [
  'core',
  'antigravity',
  'gmail',
  'calendar',
  'meet',
  'drive',
  'docs',
  'sheets',
  'slides',
  'tasks',
  'people',
  'notebook',
  'flow',
  'scenarios',
];

const DOMAIN_META = {
  core: { en: 'Core / Radar', zh: '核心 / 雷达' },
  antigravity: { en: 'Antigravity', zh: 'Antigravity' },
  gmail: { en: 'Gmail (Draft-First)', zh: 'Gmail（默认草稿 + 显式确认发送）' },
  calendar: { en: 'Calendar', zh: '日历' },
  meet: { en: 'Meet', zh: 'Meet 会议' },
  drive: { en: 'Drive (5 TB)', zh: 'Drive（5 TB）' },
  docs: { en: 'Docs', zh: 'Docs 文档' },
  sheets: { en: 'Sheets', zh: 'Sheets 表格' },
  slides: { en: 'Slides', zh: 'Slides 幻灯片' },
  tasks: { en: 'Tasks', zh: 'Tasks 待办' },
  people: { en: 'Contacts', zh: '通讯录' },
  notebook: { en: 'Gemini Notebook', zh: 'Gemini Notebook' },
  flow: { en: 'Flow Studio', zh: 'Flow 创意工坊' },
  scenarios: { en: 'Workflows', zh: '场景流水线' },
};

function escapeCell(value) {
  return String(value).replace(/\|/g, '\\|');
}

function getOrderedDomains(entries) {
  const seen = new Set(entries.map((e) => e.domain));
  const ordered = DOMAIN_ORDER.filter((d) => seen.has(d));
  const extras = Array.from(seen)
    .filter((d) => !DOMAIN_ORDER.includes(d))
    .sort();
  return [...ordered, ...extras];
}

function renderGroupedSurfaceTable(lang) {
  const header =
    lang === 'zh'
      ? '| 领域 | 能力 | CLI 命令 | MCP 工具 | 需人工步骤 |\n| --- | --- | --- | --- | --- |'
      : '| Domain | Capability | CLI Command | MCP Tool | Human Step |\n| --- | --- | --- | --- | --- |';

  const domains = getOrderedDomains(AGENT_SURFACE_REGISTRY);
  const rows = [];

  for (const domain of domains) {
    const entries = AGENT_SURFACE_REGISTRY.filter((e) => e.domain === domain);
    const label = DOMAIN_META[domain]?.[lang] ?? domain;

    entries.forEach((entry, index) => {
      const domainCell = index === 0 ? `**${escapeCell(label)}**` : '';
      const capability = escapeCell(lang === 'zh' ? entry.capabilityZh : entry.capabilityEn);
      const cli = `\`${escapeCell(entry.cliCommand)}\``;
      const mcp = `\`${escapeCell(entry.mcpTool)}\``;
      const rawHuman = lang === 'zh' ? entry.humanStepZh : entry.humanStepEn;
      const human = escapeCell(rawHuman ?? '—');
      rows.push(`| ${domainCell} | ${capability} | ${cli} | ${mcp} | ${human} |`);
    });
  }

  return [header, ...rows].join('\n');
}

function rewriteMarkerBlock(filePath, table) {
  const content = fs.readFileSync(filePath, 'utf8');
  const startIdx = content.indexOf(START_MARKER);
  const endIdx = content.indexOf(END_MARKER);

  if (startIdx === -1 || endIdx === -1) {
    throw new Error(
      `Missing ${START_MARKER} or ${END_MARKER} marker in ${path.relative(repoRoot, filePath)}`
    );
  }
  if (content.indexOf(START_MARKER, startIdx + START_MARKER.length) !== -1) {
    throw new Error(`Duplicate ${START_MARKER} marker in ${path.relative(repoRoot, filePath)}`);
  }
  if (content.indexOf(END_MARKER, endIdx + END_MARKER.length) !== -1) {
    throw new Error(`Duplicate ${END_MARKER} marker in ${path.relative(repoRoot, filePath)}`);
  }
  if (endIdx < startIdx) {
    throw new Error(`Malformed markers (${END_MARKER} before ${START_MARKER}) in ${path.relative(repoRoot, filePath)}`);
  }

  const next =
    content.slice(0, startIdx) +
    `${START_MARKER}\n${table}\n${END_MARKER}` +
    content.slice(endIdx + END_MARKER.length);

  if (next !== content) {
    fs.writeFileSync(filePath, next, 'utf8');
    return true;
  }
  return false;
}

const targets = [
  { file: path.join(repoRoot, 'README.md'), lang: 'en' },
  { file: path.join(repoRoot, 'README.zh-CN.md'), lang: 'zh' },
];

for (const { file, lang } of targets) {
  const table = renderGroupedSurfaceTable(lang);
  const changed = rewriteMarkerBlock(file, table);
  console.log(
    `${changed ? 'Updated' : 'Unchanged'} ${path.relative(repoRoot, file)} (${AGENT_SURFACE_REGISTRY.length} tools)`
  );
}
