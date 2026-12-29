import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  calculateStreak,
  createFlowPromptPack,
  getFlowStatus,
  getLocalDateKey,
  recordFlowCheckin,
} from '../src/services/flow.js';

const tmpDirs: string[] = [];
function makeTmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gpro-hub-flow-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

describe('Flow daily credits & hotfolder bridge', () => {
  it('initializes hotfolder subfolders, tracks daily check-in, and honors dryRun', () => {
    const vault = makeTmp();
    const initial = getFlowStatus(vault);
    expect(initial.checkedInToday).toBe(false);
    expect(initial.creditsAvailableToday).toBe(50);
    expect(fs.existsSync(path.join(initial.hotfolderPath, 'prompts'))).toBe(true);
    expect(fs.existsSync(path.join(initial.hotfolderPath, 'references'))).toBe(true);
    expect(fs.existsSync(path.join(initial.hotfolderPath, 'outputs'))).toBe(true);

    // Dry-run check-in must not mutate state
    const dryCheck = recordFlowCheckin(vault, { dryRun: true });
    expect(dryCheck.checkedInToday).toBe(false);

    // Real check-in persists
    const checked = recordFlowCheckin(vault, { note: 'Morning hero clip' });
    expect(checked.checkedInToday).toBe(true);
    expect(checked.creditsAvailableToday).toBe(0);
    expect(checked.streakDays).toBe(1);

    // Dry-run prompt pack must not write file
    const dryPack = createFlowPromptPack(vault, {
      title: 'Dry Run Scene',
      scenePrompt: 'Test scene',
      dryRun: true,
    });
    expect(fs.existsSync(dryPack.filePath)).toBe(false);

    // Real prompt pack writes Markdown file inside prompts/
    const realPack = createFlowPromptPack(vault, {
      title: 'Launch Teaser Shot',
      scenePrompt: 'Obsidian desk at twilight with warm tungsten rim light',
      aspectRatio: '16:9',
    });
    expect(fs.existsSync(realPack.filePath)).toBe(true);
    expect(fs.readFileSync(realPack.filePath, 'utf8')).toContain('Launch Teaser Shot');

    const after = getFlowStatus(vault);
    expect(after.counts.prompts).toBe(1);
    expect(after.recentPacks[0]?.title).toBe('Launch Teaser Shot');
  });

  it('calculates multi-day streaks cleanly', () => {
    const today = getLocalDateKey(new Date('2026-12-29T12:00:00'));
    const streak = calculateStreak(
      [
        { date: '2026-12-28', credits: 50, checkedInAt: '' },
        { date: '2026-12-27', credits: 50, checkedInAt: '' },
        { date: '2026-12-26', credits: 50, checkedInAt: '' },
      ],
      today
    );
    expect(streak).toBe(3);
  });
});
