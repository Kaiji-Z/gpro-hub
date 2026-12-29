import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  AGENT_SURFACE_REGISTRY,
  US_WEB_BENEFITS,
  buildAgentSurfaceReport,
  renderSurfaceMarkdownTable,
} from '../src/surfaceRegistry.js';
import type { ProRadarReport, SetupStatus } from '../src/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

describe('Agent Surface Registry & US/Web Benefits', () => {
  it('defines all 10 US-region and web-only benefits with valid HTTPS URLs and bilingual copy', () => {
    expect(US_WEB_BENEFITS).toHaveLength(10);
    const ids = new Set(US_WEB_BENEFITS.map((b) => b.id));
    expect(ids.size).toBe(10);
    for (const id of [
      'playground',
      'dreambeans',
      'gemini-earth',
      'chrome-auto-browse',
      'ai-studio',
      'colab',
      'google-vids',
      'flow-music',
      'google-ai-credits',
      'gdp',
    ]) {
      expect(ids.has(id)).toBe(true);
    }
    for (const b of US_WEB_BENEFITS) {
      expect(b.url.startsWith('https://')).toBe(true);
      expect(b.humanRequired).toBe(true);
      expect(b.nameEn.length).toBeGreaterThan(0);
      expect(b.nameZh.length).toBeGreaterThan(0);
      expect(b.summaryEn.length).toBeGreaterThan(0);
      expect(b.summaryZh.length).toBeGreaterThan(0);
    }
  });

  it('defines 36 unique capabilities aligned with SKILL.md and markdown renderer', () => {
    expect(AGENT_SURFACE_REGISTRY).toHaveLength(36);
    const mcpNames = new Set(AGENT_SURFACE_REGISTRY.map((e) => e.mcpTool));
    expect(mcpNames.size).toBe(36);

    const skillContent = fs.readFileSync(path.join(repoRoot, 'skills/gpro-hub/SKILL.md'), 'utf8');
    const tableEn = renderSurfaceMarkdownTable('en');
    expect(tableEn.split('\n')).toHaveLength(38); // header + divider + 36 rows
    for (const entry of AGENT_SURFACE_REGISTRY) {
      expect(skillContent).toContain(entry.mcpTool);
    }
  });

  it('marks antigravity-remote-run as limited while keeping models and remote-status connected', () => {
    const radar = {
      mode: 'live',
      generatedAt: new Date().toISOString(),
      services: [
        { id: 'antigravity', name: 'Antigravity CLI', status: 'connected', detail: 'ok' },
      ],
      antigravity: { available: true, source: 'cli', probedAt: new Date().toISOString(), buckets: [] },
      driveQuota: null,
      flow: {} as ProRadarReport['flow'],
      priorityEmails: [],
      todayEvents: [],
      openTasks: [],
      notebooks: [],
      recentDocs: [],
    } as ProRadarReport;

    const setup = {
      oauth: {
        connected: true,
        scopePreset: 'workspace',
        scopes: [],
        hasRefreshToken: true,
        needsReauth: false,
        missingScopes: [],
      },
    } as unknown as SetupStatus;

    const report = buildAgentSurfaceReport(radar, setup);
    const byId = new Map(report.items.map((item) => [item.id, item]));
    expect(byId.get('antigravity-remote-run')?.status).toBe('limited');
    expect(byId.get('antigravity-models')?.status).toBe('connected');
    expect(byId.get('antigravity-remote-status')?.status).toBe('connected');
  });
});
