import fs from 'node:fs';
import path from 'node:path';
import type { FlowCheckinEntry, FlowPromptPack, FlowStatus } from '../types.js';
import { ensureFlowHotfolder, readFlowState, writeFlowState } from '../vault/index.js';

export const FLOW_CHROME_URL = 'https://labs.google/fx/tools/flow';

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function countFilesInDir(dir: string): number {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.')).length;
  } catch {
    return 0;
  }
}

export function calculateStreak(checkins: FlowCheckinEntry[], todayKey: string): number {
  const dates = new Set(checkins.map((c) => c.date));
  const cursor = new Date(`${todayKey}T12:00:00`);
  if (!dates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!dates.has(getLocalDateKey(cursor))) return 0;
  }
  let streak = 0;
  while (dates.has(getLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'flow-pack'
  );
}

export function getFlowStatus(vaultDir: string): FlowStatus {
  const hotfolderPath = ensureFlowHotfolder(vaultDir);
  const state = readFlowState(vaultDir);
  const today = getLocalDateKey();
  const checkedInToday = state.checkins.some((c) => c.date === today);

  return {
    today,
    dailyCreditsQuota: state.dailyCreditsQuota,
    checkedInToday,
    creditsAvailableToday: checkedInToday ? 0 : state.dailyCreditsQuota,
    streakDays: calculateStreak(state.checkins, today),
    totalCheckins: state.checkins.length,
    hotfolderPath,
    counts: {
      prompts: countFilesInDir(path.join(hotfolderPath, 'prompts')),
      references: countFilesInDir(path.join(hotfolderPath, 'references')),
      outputs: countFilesInDir(path.join(hotfolderPath, 'outputs')),
    },
    recentPacks: state.recentPacks.slice(0, 10),
    recentCheckins: [...state.checkins].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14),
    chromeUrl: FLOW_CHROME_URL,
  };
}

export function recordFlowCheckin(
  vaultDir: string,
  options: { note?: string; credits?: number; dryRun?: boolean } = {}
): FlowStatus {
  const today = getLocalDateKey();
  if (options.dryRun) {
    return getFlowStatus(vaultDir);
  }

  const state = readFlowState(vaultDir);
  const credits = options.credits ?? state.dailyCreditsQuota;
  const existingIdx = state.checkins.findIndex((c) => c.date === today);
  const entry: FlowCheckinEntry = {
    date: today,
    credits,
    note: options.note,
    checkedInAt: new Date().toISOString(),
  };
  if (existingIdx >= 0) {
    state.checkins[existingIdx] = entry;
  } else {
    state.checkins.push(entry);
  }
  writeFlowState(vaultDir, state);
  return getFlowStatus(vaultDir);
}

export function createFlowPromptPack(
  vaultDir: string,
  options: {
    title: string;
    scenePrompt: string;
    style?: string;
    aspectRatio?: string;
    model?: string;
    shots?: string[];
    dryRun?: boolean;
  }
): FlowPromptPack {
  const hotfolderPath = ensureFlowHotfolder(vaultDir);
  const today = getLocalDateKey();
  const slug = slugify(options.title);
  const style = options.style?.trim() || 'Cinematic natural light, 35mm anamorphic, clean film grain';
  const aspectRatio = options.aspectRatio?.trim() || '16:9';
  const model = options.model?.trim() || 'Veo 3 (Flow)';
  const shots =
    options.shots && options.shots.length > 0
      ? options.shots
      : [
          `Establishing wide shot: ${options.scenePrompt}`,
          `Slow dolly push-in capturing key textures and atmospheric depth`,
          `Close-up hero beat with subtle motion and crisp focus pull`,
        ];

  const fileName = `${slug}-${today}.md`;
  const filePath = path.join(hotfolderPath, 'prompts', fileName);

  const content = [
    `# Flow Prompt Pack: ${options.title}`,
    '',
    `- **Date**: ${today}`,
    `- **Model**: ${model}`,
    `- **Aspect Ratio**: ${aspectRatio}`,
    `- **Style**: ${style}`,
    `- **Launch URL**: ${FLOW_CHROME_URL}`,
    '',
    '## Core Scene Prompt',
    '',
    options.scenePrompt,
    '',
    '## Shot List',
    '',
    ...shots.map((shot, i) => `${i + 1}. ${shot}`),
    '',
    '## Hotfolder Workflow',
    '',
    `- References folder: \`${path.join(hotfolderPath, 'references')}\``,
    `- Save rendered MP4 outputs into: \`${path.join(hotfolderPath, 'outputs')}\``,
    '',
  ].join('\n');

  const pack: FlowPromptPack = {
    id: `pack-${Date.now()}`,
    title: options.title,
    slug,
    filePath,
    scenePrompt: options.scenePrompt,
    style,
    aspectRatio,
    model,
    shots,
    content,
    createdAt: new Date().toISOString(),
    dryRun: options.dryRun,
  };

  if (!options.dryRun) {
    fs.writeFileSync(filePath, content, { encoding: 'utf8', mode: 0o600 });
    const state = readFlowState(vaultDir);
    state.recentPacks = [pack, ...state.recentPacks].slice(0, 30);
    writeFlowState(vaultDir, state);
  }

  return pack;
}
