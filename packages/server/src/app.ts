import fs from 'node:fs';
import path from 'node:path';
import { GoogleApiError, NeedsReauthError, type HubClient } from '@gpro-hub/core';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { ZodError, z } from 'zod';

export interface CreateServerAppOptions {
  hub: HubClient;
  staticDir?: string;
}

const ALLOWED_ORIGIN_RE =
  /^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?|tauri:\/\/localhost|https?:\/\/tauri\.localhost)$/i;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function sanitizeError(err: unknown): {
  status: number;
  body: Record<string, unknown>;
} {
  if (err instanceof ZodError) {
    return {
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '),
        },
      },
    };
  }
  if (err instanceof NeedsReauthError) {
    return {
      status: 403,
      body: {
        ...err.toPayload(),
        error: {
          code: 'NEEDS_REAUTH',
          message: err.message,
          hint: err.hint,
        },
      },
    };
  }
  if (err instanceof GoogleApiError) {
    return {
      status: err.status >= 400 && err.status < 600 ? err.status : 502,
      body: {
        error: {
          code: err.code,
          message: err.message,
          hint: err.hint,
        },
      },
    };
  }
  const message = err instanceof Error ? err.message : 'Internal server error';
  const status = /not found/i.test(message) ? 404 : /invalid|missing|empty|required/i.test(message) ? 400 : 500;
  return {
    status,
    body: {
      error: {
        code: status === 404 ? 'NOT_FOUND' : status === 400 ? 'BAD_REQUEST' : 'INTERNAL_ERROR',
        message,
      },
    },
  };
}

export function createServerApp(options: CreateServerAppOptions): Hono {
  const { hub, staticDir } = options;
  const app = new Hono();

  app.use(
    '*',
    cors({
      origin: (origin) => {
        if (!origin) return '*';
        return ALLOWED_ORIGIN_RE.test(origin) ? origin : '';
      },
      allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
  });

  app.onError((err, c) => {
    const formatted = sanitizeError(err);
    return c.json(formatted.body, formatted.status as 400 | 401 | 403 | 404 | 500 | 502);
  });

  // ---- Health & Mode ----
  app.get('/api/health', (c) =>
    c.json({
      ok: true,
      name: 'gpro-hub',
      version: '0.1.0',
      mode: hub.getMode(),
      canUseLive: hub.canUseLive(),
      timestamp: new Date().toISOString(),
    })
  );

  app.get('/api/mode', (c) =>
    c.json({
      mode: hub.getMode(),
      canUseLive: hub.canUseLive(),
    })
  );

  app.post('/api/mode', async (c) => {
    const schema = z.object({
      mode: z.enum(['auto', 'demo', 'live']),
      persist: z.boolean().optional(),
    });
    const body = schema.parse(await c.req.json());
    const mode = hub.setMode(body.mode, body.persist ?? false);
    return c.json({ mode, canUseLive: hub.canUseLive() });
  });

  // ---- Radar & Agent Surface ----
  app.get('/api/radar', async (c) => c.json(await hub.getProRadar()));
  app.get('/api/surface', async (c) => c.json(await hub.getAgentSurface()));

  // ---- Setup Wizard ----
  app.get('/api/setup/status', async (c) => c.json(await hub.getSetupStatus()));

  app.post('/api/setup/client-secret', async (c) => {
    const schema = z.object({ json: z.union([z.string(), z.record(z.unknown())]) });
    const raw = await c.req.json();
    const payload =
      raw && typeof raw === 'object' && 'json' in raw ? schema.parse(raw).json : raw;
    return c.json(hub.importClientSecret(payload));
  });

  app.post('/api/setup/import-downloads', async (c) => {
    const schema = z.object({
      keepSource: z.boolean().optional(),
      downloadsDir: z.string().min(1).optional(),
    });
    const raw = await c.req.json().catch(() => ({}));
    const body = schema.parse(raw);
    return c.json(
      hub.importClientSecretFromDownloads({
        keepSource: body.keepSource,
        downloadsDir: body.downloadsDir,
      })
    );
  });

  app.post('/api/setup/oauth/start', async (c) => {
    const schema = z.object({
      preset: z.enum(['core', 'workspace', 'notebook', 'all']).optional(),
    });
    const raw = await c.req.json().catch(() => ({}));
    const body = schema.parse(raw);
    return c.json(await hub.startOAuth(body.preset ?? 'all'));
  });

  app.post('/api/setup/oauth/disconnect', (c) => c.json(hub.disconnectOAuth()));

  app.post('/api/setup/flow-hotfolder', async (c) => {
    const schema = z.object({ path: z.string().min(1).optional() });
    const raw = await c.req.json().catch(() => ({}));
    const body = schema.parse(raw);
    return c.json(hub.setFlowHotfolder(body.path));
  });

  // ---- Gmail (Draft-First) ----
  app.get('/api/gmail/messages', async (c) => {
    const query = c.req.query('q') ?? 'in:inbox';
    const maxResults = Number(c.req.query('max') ?? '15');
    const messages = await hub.searchGmail({ query, maxResults: Number.isFinite(maxResults) ? maxResults : 15 });
    return c.json({ messages });
  });

  app.get('/api/gmail/messages/:id', async (c) => {
    const message = await hub.getGmailMessage(c.req.param('id'));
    return c.json(message);
  });

  app.post('/api/gmail/drafts', async (c) => {
    const schema = z.object({
      to: z.string().min(1),
      subject: z.string().min(1),
      body: z.string().min(1),
      threadId: z.string().optional(),
      inReplyTo: z.string().optional(),
      dryRun: z.boolean().optional(),
    });
    const input = schema.parse(await c.req.json());
    return c.json(await hub.createGmailDraft(input));
  });

  // ---- Calendar ----
  app.get('/api/calendar/events', async (c) => {
    const timeMin = c.req.query('timeMin');
    const timeMax = c.req.query('timeMax');
    const events = await hub.listCalendarEvents({ timeMin, timeMax });
    return c.json({ events });
  });

  app.post('/api/calendar/events', async (c) => {
    const schema = z.object({
      summary: z.string().min(1),
      start: z.string().min(1),
      end: z.string().min(1),
      description: z.string().optional(),
      location: z.string().optional(),
      attendees: z.array(z.string()).optional(),
      withMeet: z.boolean().optional(),
      dryRun: z.boolean().optional(),
    });
    const input = schema.parse(await c.req.json());
    return c.json(await hub.createCalendarEvent(input));
  });

  // ---- Meet ----
  app.post('/api/meet/spaces', async (c) => {
    const schema = z.object({
      title: z.string().optional(),
      dryRun: z.boolean().optional(),
    });
    const raw = await c.req.json().catch(() => ({}));
    const input = schema.parse(raw);
    return c.json(await hub.createMeetSpace(input));
  });

  // ---- Drive ----
  app.get('/api/drive/quota', async (c) => c.json(await hub.getDriveQuota()));

  app.get('/api/drive/files', async (c) => {
    const query = c.req.query('q');
    const folderId = c.req.query('folderId');
    const files = query
      ? await hub.searchDriveFiles(query)
      : await hub.listDriveFiles({ folderId });
    return c.json({ files, folders: hub.getDriveStandardFolders() });
  });

  app.post('/api/drive/init-folders', async (c) => {
    const raw = await c.req.json().catch(() => ({}));
    const schema = z.object({ dryRun: z.boolean().optional() });
    const body = schema.parse(raw);
    return c.json(await hub.ensureDriveFolders(body));
  });

  // ---- Docs ----
  app.get('/api/docs/:id', async (c) => c.json(await hub.readDoc(c.req.param('id'))));

  app.post('/api/docs', async (c) => {
    const schema = z.object({
      title: z.string().min(1),
      content: z.string().optional(),
      folderId: z.string().optional(),
      dryRun: z.boolean().optional(),
    });
    const input = schema.parse(await c.req.json());
    return c.json(await hub.createDoc(input));
  });

  // ---- Sheets ----
  app.get('/api/sheets/:id', async (c) => {
    const range = c.req.query('range');
    if (!range) {
      return c.json(
        { error: { code: 'VALIDATION_ERROR', message: 'range query parameter is required' } },
        400
      );
    }
    return c.json(await hub.readSheet({ spreadsheetId: c.req.param('id'), range }));
  });

  app.put('/api/sheets/:id/values', async (c) => {
    const schema = z.object({
      range: z.string().min(1),
      values: z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))),
      valueInputOption: z.enum(['RAW', 'USER_ENTERED']).optional(),
      dryRun: z.boolean().optional(),
    });
    const body = schema.parse(await c.req.json());
    return c.json(
      await hub.writeSheet({
        spreadsheetId: c.req.param('id'),
        range: body.range,
        values: body.values.map((row) => row.map((v) => (v === null ? '' : String(v)))),
        valueInputOption: body.valueInputOption,
        dryRun: body.dryRun,
      })
    );
  });

  app.post('/api/sheets', async (c) => {
    const schema = z.object({
      title: z.string().min(1),
      sheetTitles: z.array(z.string().min(1)).optional(),
      dryRun: z.boolean().optional(),
    });
    const input = schema.parse(await c.req.json());
    return c.json(await hub.createSpreadsheet(input));
  });

  // ---- Slides ----
  app.get('/api/slides/:id', async (c) => c.json(await hub.readPresentation(c.req.param('id'))));

  app.post('/api/slides', async (c) => {
    const schema = z.object({
      title: z.string().min(1),
      outlineMarkdown: z.string().optional(),
      dryRun: z.boolean().optional(),
    });
    const input = schema.parse(await c.req.json());
    return c.json(await hub.createPresentation(input));
  });

  // ---- Tasks ----
  app.get('/api/tasks/lists', async (c) => c.json({ lists: await hub.listTaskLists() }));

  app.get('/api/tasks', async (c) => {
    const taskListId = c.req.query('listId');
    const tasks = await hub.listTasks({ taskListId });
    return c.json({ tasks });
  });

  app.post('/api/tasks', async (c) => {
    const schema = z.object({
      taskListId: z.string().optional(),
      title: z.string().min(1),
      notes: z.string().optional(),
      due: z.string().optional(),
      dryRun: z.boolean().optional(),
    });
    const input = schema.parse(await c.req.json());
    return c.json(await hub.createTask(input));
  });

  app.patch('/api/tasks/:id', async (c) => {
    const schema = z.object({
      completed: z.boolean(),
      taskListId: z.string().optional(),
      dryRun: z.boolean().optional(),
    });
    const input = schema.parse(await c.req.json());
    return c.json(
      await hub.toggleTask({
        taskId: c.req.param('id'),
        taskListId: input.taskListId,
        completed: input.completed,
        dryRun: input.dryRun,
      })
    );
  });

  // ---- Contacts / People ----
  app.get('/api/contacts', async (c) => {
    const query = c.req.query('q') ?? '';
    return c.json({ contacts: await hub.searchContacts(query) });
  });

  app.get('/api/people/search', async (c) => {
    const query = c.req.query('q') ?? '';
    return c.json({ contacts: await hub.searchContacts(query) });
  });

  app.get('/api/people/birthdays', async (c) => {
    const days = Number(c.req.query('days') ?? '30');
    return c.json({
      birthdays: await hub.listUpcomingBirthdays({ days: Number.isFinite(days) ? days : 30 }),
    });
  });

  // ---- Gemini Notebook ----
  app.get('/api/notebooks', async (c) => c.json({ notebooks: await hub.listNotebooks() }));

  app.post('/api/notebooks', async (c) => {
    const schema = z.object({
      title: z.string().min(1),
      description: z.string().optional(),
      dryRun: z.boolean().optional(),
    });
    const input = schema.parse(await c.req.json());
    return c.json(await hub.createNotebook(input));
  });

  app.get('/api/notebooks/:id/sources', async (c) => {
    const sources = await hub.listNotebookSources(c.req.param('id'));
    return c.json({ sources });
  });

  app.post('/api/notebooks/:id/sources/url', async (c) => {
    const schema = z.object({
      url: z.string().url(),
      title: z.string().optional(),
      dryRun: z.boolean().optional(),
    });
    const input = schema.parse(await c.req.json());
    return c.json(
      await hub.addNotebookUrlSource({
        notebookId: c.req.param('id'),
        url: input.url,
        title: input.title,
        dryRun: input.dryRun,
      })
    );
  });

  app.post('/api/notebooks/:id/sources/text', async (c) => {
    const schema = z.object({
      title: z.string().min(1),
      content: z.string().min(1),
      dryRun: z.boolean().optional(),
    });
    const input = schema.parse(await c.req.json());
    return c.json(
      await hub.addNotebookTextSource({
        notebookId: c.req.param('id'),
        title: input.title,
        content: input.content,
        dryRun: input.dryRun,
      })
    );
  });

  // ---- Antigravity CLI ----
  app.get('/api/antigravity/usage', async (c) => c.json(await hub.getAntigravityUsage()));
  app.get('/api/antigravity/models', async (c) => c.json({ models: await hub.listAntigravityModels() }));
  app.get('/api/antigravity/remote-status', async (c) => c.json(await hub.getAntigravityRemoteStatus()));

  // ---- Google Flow ----
  app.get('/api/flow/status', async (c) => c.json(await hub.getFlowStatus()));

  app.post('/api/flow/checkin', async (c) => {
    const schema = z.object({
      note: z.string().optional(),
      credits: z.number().int().positive().optional(),
      dryRun: z.boolean().optional(),
    });
    const raw = await c.req.json().catch(() => ({}));
    const body = schema.parse(raw);
    return c.json(await hub.checkinFlow(body));
  });

  app.post('/api/flow/prompt-pack', async (c) => {
    const schema = z.object({
      title: z.string().min(1),
      scenePrompt: z.string().min(1),
      style: z.string().optional(),
      aspectRatio: z.string().optional(),
      model: z.string().optional(),
      shots: z.array(z.string()).optional(),
      dryRun: z.boolean().optional(),
    });
    const body = schema.parse(await c.req.json());
    return c.json(await hub.createFlowPromptPack(body));
  });

  // ---- Composite Scenarios ----
  app.get('/api/scenarios/morning-brief', async (c) => {
    const lang = c.req.query('lang') === 'zh' ? 'zh' : 'en';
    return c.json(await hub.buildMorningBrief({ language: lang }));
  });

  app.post('/api/scenarios/morning-brief', async (c) => {
    const schema = z.object({ language: z.enum(['en', 'zh']).optional() });
    const raw = await c.req.json().catch(() => ({}));
    const body = schema.parse(raw);
    return c.json(await hub.buildMorningBrief({ language: body.language ?? 'en' }));
  });

  app.post('/api/scenarios/deep-research-to-notebook', async (c) => {
    const schema = z.object({
      documentId: z.string().min(1),
      notebookId: z.string().optional(),
      newNotebookTitle: z.string().optional(),
      dryRun: z.boolean().optional(),
    });
    const body = schema.parse(await c.req.json());
    return c.json(await hub.ingestDeepResearchToNotebook(body));
  });

  app.post('/api/scenarios/flow-daily-bridge', async (c) => {
    const schema = z.object({
      title: z.string().min(1),
      scenePrompt: z.string().min(1),
      style: z.string().optional(),
      aspectRatio: z.string().optional(),
      model: z.string().optional(),
      checkin: z.boolean().optional(),
      dryRun: z.boolean().optional(),
    });
    const body = schema.parse(await c.req.json());
    return c.json(await hub.runFlowDailyBridge(body));
  });

  app.post('/api/scenarios/antigravity-plan', async (c) => {
    const schema = z.object({ language: z.enum(['en', 'zh']).optional() });
    const raw = await c.req.json().catch(() => ({}));
    const body = schema.parse(raw);
    return c.json(await hub.buildAntigravityQuotaPlan({ language: body.language ?? 'zh' }));
  });

  // ---- Static Web UI Serving (standalone mode) ----
  if (staticDir && fs.existsSync(staticDir)) {
    const resolvedRoot = path.resolve(staticDir);
    app.get('*', (c) => {
      if (c.req.path.startsWith('/api/')) {
        return c.json({ error: { code: 'NOT_FOUND', message: `Unknown endpoint: ${c.req.path}` } }, 404);
      }

      const relPath = decodeURIComponent(c.req.path).replace(/^\/+/, '');
      const candidate = path.resolve(resolvedRoot, relPath || 'index.html');
      const isInsideRoot = candidate === resolvedRoot || candidate.startsWith(resolvedRoot + path.sep);
      if (!isInsideRoot) {
        return c.text('Forbidden', 403);
      }

      let target = candidate;
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        target = path.join(resolvedRoot, 'index.html');
      }
      if (!fs.existsSync(target)) {
        return c.text('Web UI bundle not found. Run pnpm build first.', 404);
      }

      const ext = path.extname(target).toLowerCase();
      const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
      const data = fs.readFileSync(target);
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
        },
      });
    });
  } else {
    app.notFound((c) =>
      c.json({ error: { code: 'NOT_FOUND', message: `Unknown route: ${c.req.path}` } }, 404)
    );
  }

  return app;
}
