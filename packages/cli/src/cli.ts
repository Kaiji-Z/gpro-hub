#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHubClient, initProxySupport, type HubClient } from '@gpro-hub/core';
import { startHttpServer } from '@gpro-hub/server';
import { Command } from 'commander';
import { runMcpStdioServer } from './mcp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function findDefaultWebDist(): string | undefined {
  const candidates = [
    path.resolve(__dirname, '../../../apps/web/dist'),
    path.resolve(process.cwd(), 'apps/web/dist'),
  ];
  return candidates.find((p) => fs.existsSync(path.join(p, 'index.html')));
}

function openBrowser(url: string): void {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
  child.unref();
}

function getGlobalOptions(cmd: Command): { demo: boolean; json: boolean; vault?: string } {
  const opts = cmd.optsWithGlobals<{ demo?: boolean; json?: boolean; vault?: string }>();
  return {
    demo: Boolean(opts.demo),
    json: Boolean(opts.json),
    vault: opts.vault,
  };
}

function makeHub(cmd: Command): HubClient {
  initProxySupport();
  const opts = getGlobalOptions(cmd);
  return createHubClient({
    mode: opts.demo ? 'demo' : 'auto',
    vaultDir: opts.vault,
  });
}

function printOutput(cmd: Command, data: unknown, human?: string): void {
  const { json } = getGlobalOptions(cmd);
  if (json || !human) {
    process.stdout.write(JSON.stringify(data, null, 2) + '\n');
  } else {
    process.stdout.write(human + '\n');
  }
}

function formatBytes(bytes: number): string {
  const tb = 1024 ** 4;
  const gb = 1024 ** 3;
  if (bytes >= tb) return `${(bytes / tb).toFixed(2)} TB`;
  if (bytes >= gb) return `${(bytes / gb).toFixed(1)} GB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

const program = new Command();

program
  .name('gpro-hub')
  .description('Local-First Google AI Pro Unified Command Center & Agent Toolkit')
  .version('0.1.0')
  .option('--demo', 'Run in interactive Demo Mode (no Google Cloud project needed)')
  .option('--json', 'Output machine-readable JSON')
  .option('--vault <dir>', 'Override ~/.gpro-hub vault directory');

program
  .command('web')
  .description('Start local web UI server on 127.0.0.1')
  .option('--port <number>', 'Port to listen on', '4776')
  .option('--no-open', 'Do not auto-open the browser')
  .action(async (opts, cmd) => {
    initProxySupport();
    const g = getGlobalOptions(cmd);
    const staticDir = findDefaultWebDist();
    const server = await startHttpServer({
      port: Number(opts.port) || 4776,
      demo: g.demo,
      vaultDir: g.vault,
      staticDir,
    });
    process.stdout.write(
      `gpro-hub web workbench running at ${server.url} (mode: ${server.mode})\n`
    );
    if (!staticDir) {
      process.stdout.write('Note: apps/web/dist not found — serving API only. Run pnpm build first.\n');
    }
    if (opts.open !== false) {
      openBrowser(server.url);
    }
  });

program
  .command('server')
  .description('Start local HTTP API server (used by desktop sidecar)')
  .option('--port <number>', 'Port to bind (0 for ephemeral)', '0')
  .option('--sidecar', 'Print machine-readable ready JSON line on stdout')
  .option('--static-dir <dir>', 'Optional static frontend directory')
  .action(async (opts, cmd) => {
    initProxySupport();
    const g = getGlobalOptions(cmd);
    await startHttpServer({
      port: Number(opts.port),
      demo: g.demo,
      sidecar: Boolean(opts.sidecar),
      staticDir: opts.staticDir,
      vaultDir: g.vault,
    });
  });

program
  .command('mcp')
  .description('Run stdio MCP server for Orca, Claude Code, Cursor, or Antigravity')
  .action(async (_opts, cmd) => {
    initProxySupport();
    const g = getGlobalOptions(cmd);
    await runMcpStdioServer({ demo: g.demo, vaultDir: g.vault });
  });

program
  .command('radar')
  .description('Show aggregated Google AI Pro health and quota radar')
  .action(async (_opts, cmd) => {
    const hub = makeHub(cmd);
    const report = await hub.getProRadar();
    const lines = [
      `gpro-hub Pro Radar (${report.mode.toUpperCase()})`,
      `Account: ${report.accountEmail ?? 'unconfigured'}`,
      `Drive: ${report.driveQuota ? `${formatBytes(report.driveQuota.usageBytes)} / ${formatBytes(report.driveQuota.limitBytes)} (${report.driveQuota.usagePercent.toFixed(1)}%)` : 'unavailable'}`,
      `Flow: ${report.flow.checkedInToday ? 'claimed today' : '50 credits ready'} (${report.flow.streakDays}d streak)`,
      `Unread Gmail: ${report.priorityEmails.filter((m) => m.unread).length} | Events: ${report.todayEvents.length} | Open Tasks: ${report.openTasks.length} | Jules: ${report.julesSessions.length}`,
      '',
      'Services:',
      ...report.services.map((s) => `  - ${s.name.padEnd(20)} [${s.status}] ${s.detail}`),
    ];
    printOutput(cmd, report, lines.join('\n'));
  });

program
  .command('usage')
  .description('Check Antigravity CLI 5-hour and weekly quota usage')
  .action(async (_opts, cmd) => {
    const hub = makeHub(cmd);
    const usage = await hub.getAntigravityUsage();
    const lines = usage.available
      ? [
          `Antigravity Usage (${usage.source})`,
          ...usage.buckets.map(
            (b) => `  - ${b.id.padEnd(15)} ${String(b.remainingPercent).padStart(3)}% remaining${b.resetTime ? `  (reset ${b.resetTime})` : ''}`
          ),
        ]
      : [`Antigravity unavailable: ${usage.errorMessage ?? usage.reason}`];
    printOutput(cmd, usage, lines.join('\n'));
  });

const setupCmd = program.command('setup').description('Setup and local vault diagnostics');
setupCmd
  .command('check')
  .description('Inspect vault permissions, OAuth status, Jules key, and agy CLI')
  .action(async (_opts, cmd) => {
    const hub = makeHub(cmd);
    const status = await hub.getSetupStatus();
    const lines = [
      `Vault: ${status.vault.vaultDir} (mode: ${status.vault.dirMode ?? 'not created yet'}, secure: ${status.vault.dirSecure})`,
      `Mode: ${status.mode} (canUseLive: ${status.canUseLive})`,
      `Proxy: ${status.proxy.active ? `${status.proxy.url} (${status.proxy.source})` : 'none (direct)'}`,
      `client_secret.json: ${status.clientSecret.configured ? `configured (${status.clientSecret.projectId || 'project?'})` : 'missing'}`,
      `Google OAuth: ${status.oauth.connected ? `connected (${status.oauth.email ?? 'signed in'})` : 'not connected'}`,
      `Jules API Key: ${status.jules.configured ? `configured (${status.jules.apiKeyMasked})` : 'not configured'}`,
      `Antigravity CLI: ${status.antigravity.available ? 'available' : 'unavailable'}`,
      `Flow Hotfolder: ${status.flow.hotfolderPath}`,
    ];
    printOutput(cmd, status, lines.join('\n'));
  });

setupCmd
  .command('import-downloads')
  .description('Blindly import newest client_secret*.json from ~/Downloads into vault (0600) and remove source')
  .option('--keep-source', 'Keep original file in Downloads instead of removing it')
  .option('--downloads <dir>', 'Override Downloads directory path')
  .action((opts, cmd) => {
    const hub = makeHub(cmd);
    const result = hub.importClientSecretFromDownloads({
      keepSource: Boolean(opts.keepSource),
      downloadsDir: opts.downloads,
    });
    printOutput(
      cmd,
      result,
      `Imported ${result.sourceFileName} (project: ${result.projectId || 'unknown'}, clientId: ${result.clientIdMasked ?? 'masked'}, removedSource: ${result.removedSource})`
    );
  });

// ---- Gmail ----
const gmailCmd = program.command('gmail').description('Gmail read & draft-only commands');
gmailCmd
  .command('search [query]')
  .description('Search messages in Gmail')
  .option('--max <number>', 'Max results', '15')
  .action(async (query, opts, cmd) => {
    const hub = makeHub(cmd);
    const messages = await hub.searchGmail({ query: query ?? 'in:inbox', maxResults: Number(opts.max) });
    printOutput(
      cmd,
      messages,
      messages.map((m) => `${m.unread ? '[*]' : '[ ]'} ${m.id} | ${m.subject} — ${m.from}`).join('\n') || 'No messages.'
    );
  });

gmailCmd
  .command('read <id>')
  .description('Read a Gmail message')
  .action(async (id, _opts, cmd) => {
    const hub = makeHub(cmd);
    const msg = await hub.getGmailMessage(id);
    printOutput(cmd, msg, `From: ${msg.from}\nSubject: ${msg.subject}\n\n${msg.bodyText}`);
  });

gmailCmd
  .command('draft')
  .description('Create a draft in Gmail (draft-only guardrail, never sends)')
  .requiredOption('--to <email>', 'Recipient email')
  .requiredOption('--subject <subject>', 'Email subject')
  .requiredOption('--body <body>', 'Plain text body')
  .option('--thread-id <id>', 'Optional reply thread ID')
  .option('--dry-run', 'Preview without creating draft')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const res = await hub.createGmailDraft({
      to: opts.to,
      subject: opts.subject,
      body: opts.body,
      threadId: opts.threadId,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, res, `${res.status}: ${res.id} -> ${res.to} (${res.safetyNote})`);
  });

// ---- Calendar ----
const calCmd = program.command('calendar').description('Google Calendar commands');
calCmd
  .command('list')
  .description('List upcoming events')
  .option('--days <number>', 'Lookahead window in days', '7')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const days = Number(opts.days) || 7;
    const now = new Date();
    const events = await hub.listCalendarEvents({
      timeMin: now.toISOString(),
      timeMax: new Date(now.getTime() + days * 86_400_000).toISOString(),
    });
    printOutput(cmd, events, events.map((e) => `${e.start} | ${e.summary}`).join('\n') || 'No events.');
  });

calCmd
  .command('create')
  .description('Create a calendar event')
  .requiredOption('--summary <title>', 'Event title')
  .requiredOption('--start <iso>', 'Start ISO timestamp')
  .requiredOption('--end <iso>', 'End ISO timestamp')
  .option('--description <text>', 'Event description')
  .option('--location <text>', 'Event location')
  .option('--dry-run', 'Preview without creating event')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const evt = await hub.createCalendarEvent({
      summary: opts.summary,
      start: opts.start,
      end: opts.end,
      description: opts.description,
      location: opts.location,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, evt, `${evt.status ?? 'created'}: ${evt.summary} (${evt.start})`);
  });

// ---- Drive ----
const driveCmd = program.command('drive').description('Google Drive 5TB storage & folder commands');
driveCmd
  .command('quota')
  .description('Show storage quota breakdown')
  .action(async (_opts, cmd) => {
    const hub = makeHub(cmd);
    const q = await hub.getDriveQuota();
    printOutput(
      cmd,
      q,
      `${formatBytes(q.usageBytes)} / ${formatBytes(q.limitBytes)} (${q.usagePercent.toFixed(1)}%) — ${q.planLabel}`
    );
  });

driveCmd
  .command('list')
  .description('List files in Drive')
  .option('--folder <id>', 'Folder ID filter')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const files = await hub.listDriveFiles({ folderId: opts.folder });
    printOutput(cmd, files, files.map((f) => `${f.id} | ${f.name}`).join('\n') || 'No files.');
  });

driveCmd
  .command('search <query>')
  .description('Search Drive files by name')
  .action(async (query, _opts, cmd) => {
    const hub = makeHub(cmd);
    const files = await hub.searchDriveFiles(query);
    printOutput(cmd, files, files.map((f) => `${f.id} | ${f.name}`).join('\n') || 'No matches.');
  });

driveCmd
  .command('init-folders')
  .description('Ensure gpro-hub standard folders exist in Drive')
  .option('--dry-run', 'Preview folders to create')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const res = await hub.ensureDriveFolders({ dryRun: Boolean(opts.dryRun) });
    printOutput(cmd, res, `Folders ready — created: ${res.created.length}, existing: ${res.existing.length}`);
  });

// ---- Docs ----
const docsCmd = program.command('docs').description('Google Docs bridge commands');
docsCmd
  .command('read <id>')
  .description('Read a Google Doc as Markdown')
  .action(async (id, _opts, cmd) => {
    const hub = makeHub(cmd);
    const doc = await hub.readDoc(id);
    printOutput(cmd, doc, doc.markdown);
  });

docsCmd
  .command('create')
  .description('Create a Google Doc')
  .requiredOption('--title <title>', 'Document title')
  .option('--content <text>', 'Initial document text')
  .option('--folder <id>', 'Target Drive folder ID')
  .option('--dry-run', 'Preview without creating document')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const doc = await hub.createDoc({
      title: opts.title,
      content: opts.content,
      folderId: opts.folder,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, doc, `${doc.dryRun ? 'dry_run' : 'created'}: ${doc.documentId} — ${doc.title}`);
  });

// ---- Tasks ----
const tasksCmd = program.command('tasks').description('Google Tasks commands');
tasksCmd
  .command('list')
  .description('List tasks')
  .option('--list <id>', 'Task list ID')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const items = await hub.listTasks({ taskListId: opts.list });
    printOutput(cmd, items, items.map((t) => `${t.completed ? '[x]' : '[ ]'} ${t.id} | ${t.title}`).join('\n') || 'No tasks.');
  });

tasksCmd
  .command('add <title>')
  .description('Create a new task')
  .option('--notes <notes>', 'Task notes')
  .option('--due <iso>', 'Due ISO timestamp')
  .option('--dry-run', 'Preview without creating task')
  .action(async (title, opts, cmd) => {
    const hub = makeHub(cmd);
    const task = await hub.createTask({
      title,
      notes: opts.notes,
      due: opts.due,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, task, `Added task: ${task.id} — ${task.title}`);
  });

tasksCmd
  .command('toggle <id>')
  .description('Toggle task completion status')
  .option('--completed', 'Mark task completed')
  .option('--open', 'Mark task open')
  .option('--dry-run', 'Preview without updating task')
  .action(async (id, opts, cmd) => {
    const hub = makeHub(cmd);
    const completed = opts.open ? false : true;
    const task = await hub.toggleTask({
      taskId: id,
      completed,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, task, `Task ${task.id} -> ${task.completed ? 'completed' : 'open'}`);
  });

// ---- Gemini Notebook ----
const nbCmd = program.command('notebook').description('Gemini Notebook v1alpha commands');
nbCmd
  .command('list')
  .description('List Gemini Notebooks')
  .action(async (_opts, cmd) => {
    const hub = makeHub(cmd);
    const items = await hub.listNotebooks();
    printOutput(cmd, items, items.map((n) => `${n.id} | ${n.title} (${n.sourceCount} sources)`).join('\n') || 'No notebooks.');
  });

nbCmd
  .command('create')
  .description('Create a Gemini Notebook')
  .requiredOption('--title <title>', 'Notebook title')
  .option('--description <text>', 'Notebook description')
  .option('--dry-run', 'Preview without creating notebook')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const nb = await hub.createNotebook({
      title: opts.title,
      description: opts.description,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, nb, `Notebook: ${nb.id} — ${nb.title}`);
  });

nbCmd
  .command('add-url <notebookId> <url>')
  .description('Add web or YouTube URL source')
  .option('--title <title>', 'Optional source title')
  .option('--dry-run', 'Preview without ingesting')
  .action(async (notebookId, url, opts, cmd) => {
    const hub = makeHub(cmd);
    const src = await hub.addNotebookUrlSource({
      notebookId,
      url,
      title: opts.title,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, src, `Added source ${src.id} to ${notebookId}`);
  });

nbCmd
  .command('add-text <notebookId>')
  .description('Add text/Markdown source')
  .requiredOption('--title <title>', 'Source title')
  .requiredOption('--content <content>', 'Source text content')
  .option('--dry-run', 'Preview without ingesting')
  .action(async (notebookId, opts, cmd) => {
    const hub = makeHub(cmd);
    const src = await hub.addNotebookTextSource({
      notebookId,
      title: opts.title,
      content: opts.content,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, src, `Added text source ${src.id} to ${notebookId}`);
  });

// ---- Jules ----
const julesCmd = program.command('jules').description('Google Jules cloud coding commands');
julesCmd
  .command('sources')
  .description('List connected GitHub repos')
  .action(async (_opts, cmd) => {
    const hub = makeHub(cmd);
    const sources = await hub.listJulesSources();
    printOutput(cmd, sources, sources.map((s) => `${s.name} (${s.defaultBranch})`).join('\n') || 'No sources.');
  });

julesCmd
  .command('sessions')
  .description('List Jules coding sessions')
  .action(async (_opts, cmd) => {
    const hub = makeHub(cmd);
    const sessions = await hub.listJulesSessions();
    printOutput(cmd, sessions, sessions.map((s) => `[${s.state}] ${s.id} | ${s.title}`).join('\n') || 'No sessions.');
  });

julesCmd
  .command('create')
  .description('Create an async Jules coding session')
  .requiredOption('--source <source>', 'Source name (e.g. sources/github/owner/repo)')
  .requiredOption('--prompt <prompt>', 'Task instructions')
  .option('--title <title>', 'Session title')
  .option('--branch <branch>', 'Starting branch', 'main')
  .option('--dry-run', 'Preview without creating session')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const session = await hub.createJulesSession({
      source: opts.source,
      prompt: opts.prompt,
      title: opts.title,
      branch: opts.branch,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, session, `${session.state}: ${session.id} — ${session.title}`);
  });

// ---- Flow ----
const flowCmd = program.command('flow').description('Google Flow daily credits & hotfolder bridge');
flowCmd
  .command('status')
  .description('Show daily 50-credit status and hotfolder counts')
  .action(async (_opts, cmd) => {
    const hub = makeHub(cmd);
    const status = await hub.getFlowStatus();
    printOutput(
      cmd,
      status,
      `Flow ${status.today}: ${status.checkedInToday ? 'claimed' : '50 credits ready'} | streak: ${status.streakDays}d | packs: ${status.counts.prompts} | path: ${status.hotfolderPath}`
    );
  });

flowCmd
  .command('checkin')
  .description('Record daily 50-credit check-in')
  .option('--note <note>', 'Optional note')
  .option('--dry-run', 'Preview without saving')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const status = await hub.checkinFlow({ note: opts.note, dryRun: Boolean(opts.dryRun) });
    printOutput(cmd, status, `Checked in: ${status.checkedInToday} (streak: ${status.streakDays}d)`);
  });

flowCmd
  .command('pack')
  .description('Generate a Flow Veo 3 Markdown prompt pack')
  .requiredOption('--title <title>', 'Pack title')
  .requiredOption('--prompt <prompt>', 'Scene prompt')
  .option('--style <style>', 'Visual style notes')
  .option('--ratio <ratio>', 'Aspect ratio', '16:9')
  .option('--dry-run', 'Preview without writing file')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const pack = await hub.createFlowPromptPack({
      title: opts.title,
      scenePrompt: opts.prompt,
      style: opts.style,
      aspectRatio: opts.ratio,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, pack, `${pack.dryRun ? 'dry_run' : 'saved'}: ${pack.filePath}`);
  });

// ---- Scenarios ----
const scenarioCmd = program.command('scenario').description('Multi-product workflow recipes');
scenarioCmd
  .command('morning-brief')
  .description('Generate executive Morning Brief')
  .option('--lang <lang>', 'Language (en or zh)', 'en')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const lang = opts.lang === 'zh' ? 'zh' : 'en';
    const brief = await hub.buildMorningBrief({ language: lang });
    printOutput(cmd, brief, brief.markdown);
  });

program.parseAsync(process.argv).catch((err) => {
  process.stderr.write(`gpro-hub error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
