#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NeedsReauthError,
  createHubClient,
  initProxySupport,
  parseTabularValues,
  type HubClient,
} from '@gpro-hub/core';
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
  .version('0.1.5')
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
      `Unread Gmail: ${report.priorityEmails.filter((m) => m.unread).length} | Events: ${report.todayEvents.length} | Open Tasks: ${report.openTasks.length} | Notebooks: ${report.notebooks.length}`,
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
  .description('Inspect vault permissions, OAuth status, system proxy, and agy CLI')
  .action(async (_opts, cmd) => {
    const hub = makeHub(cmd);
    const status = await hub.getSetupStatus();
    const lines = [
      `Vault: ${status.vault.vaultDir} (mode: ${status.vault.dirMode ?? 'not created yet'}, secure: ${status.vault.dirSecure})`,
      `Mode: ${status.mode} (canUseLive: ${status.canUseLive})`,
      `Proxy: ${status.proxy.active ? `${status.proxy.url} (${status.proxy.source})` : 'none (direct)'}`,
      `client_secret.json: ${status.clientSecret.configured ? `configured (${status.clientSecret.projectId || 'project?'})` : 'missing'}`,
      `Google OAuth: ${status.oauth.connected ? `connected (${status.oauth.email ?? 'signed in'})` : 'not connected'}`,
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
  .option('--meet', 'Attach a Google Meet video conference link')
  .option('--dry-run', 'Preview without creating event')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const evt = await hub.createCalendarEvent({
      summary: opts.summary,
      start: opts.start,
      end: opts.end,
      description: opts.description,
      location: opts.location,
      withMeet: Boolean(opts.meet),
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(
      cmd,
      evt,
      `${evt.status ?? 'created'}: ${evt.summary} (${evt.start})${evt.meetLink ? ` | Meet: ${evt.meetLink}` : ''}`
    );
  });

// ---- Meet ----
const meetCmd = program.command('meet').description('Google Meet commands');
meetCmd
  .command('create')
  .description('Create a standalone Google Meet space link')
  .option('--title <title>', 'Optional meeting label')
  .option('--dry-run', 'Preview without creating space')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const space = await hub.createMeetSpace({
      title: opts.title,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, space, `${space.dryRun ? 'dry_run' : 'created'}: ${space.meetingUri}`);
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

// ---- Sheets ----
const sheetsCmd = program.command('sheets').description('Google Sheets commands');
sheetsCmd
  .command('read <spreadsheetId>')
  .description('Read values from a Google Sheet range')
  .requiredOption('--range <range>', 'A1 notation range, e.g. Sheet1!A1:C10')
  .action(async (spreadsheetId, opts, cmd) => {
    const hub = makeHub(cmd);
    const res = await hub.readSheet({ spreadsheetId, range: opts.range });
    printOutput(cmd, res, res.values.map((r) => r.join('\t')).join('\n') || 'No rows.');
  });

sheetsCmd
  .command('write <spreadsheetId>')
  .description('Write JSON 2D array or CSV values into a Google Sheet range')
  .requiredOption('--range <range>', 'A1 notation range, e.g. Sheet1!A1:B2')
  .requiredOption('--values-file <pathOrCsv>', 'Path to JSON/CSV file, or inline CSV string')
  .option('--raw', 'Use RAW valueInputOption instead of USER_ENTERED')
  .option('--dry-run', 'Preview without writing values')
  .action(async (spreadsheetId, opts, cmd) => {
    const hub = makeHub(cmd);
    const rawArg = String(opts.valuesFile);
    const rawContent = fs.existsSync(rawArg) ? fs.readFileSync(rawArg, 'utf8') : rawArg;
    const values = parseTabularValues(rawContent);
    const res = await hub.writeSheet({
      spreadsheetId,
      range: opts.range,
      values,
      valueInputOption: opts.raw ? 'RAW' : 'USER_ENTERED',
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(
      cmd,
      res,
      `${res.dryRun ? 'dry_run' : 'updated'}: ${res.updatedRange} (${res.updatedRows} rows, ${res.updatedCells} cells)`
    );
  });

sheetsCmd
  .command('create')
  .description('Create a new Google Spreadsheet')
  .requiredOption('--title <title>', 'Spreadsheet title')
  .option('--sheets <names>', 'Comma-separated sheet tab titles')
  .option('--dry-run', 'Preview without creating spreadsheet')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const sheetTitles = opts.sheets
      ? String(opts.sheets).split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;
    const res = await hub.createSpreadsheet({
      title: opts.title,
      sheetTitles,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, res, `${res.dryRun ? 'dry_run' : 'created'}: ${res.spreadsheetId} — ${res.spreadsheetUrl}`);
  });

// ---- Slides ----
const slidesCmd = program.command('slides').description('Google Slides commands');
slidesCmd
  .command('create')
  .description('Create a presentation from a Markdown outline')
  .requiredOption('--title <title>', 'Presentation title')
  .option('--outline-file <path>', 'Path to Markdown outline file')
  .option('--outline <markdown>', 'Inline Markdown outline')
  .option('--dry-run', 'Preview without creating presentation')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const outlineMarkdown = opts.outlineFile
      ? fs.readFileSync(String(opts.outlineFile), 'utf8')
      : opts.outline;
    const res = await hub.createPresentation({
      title: opts.title,
      outlineMarkdown,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(
      cmd,
      res,
      `${res.dryRun ? 'dry_run' : 'created'}: ${res.presentationId} (${res.slideCount} slides) — ${res.presentationUrl}`
    );
  });

slidesCmd
  .command('read <presentationId>')
  .description('Read text from a Google Slides presentation')
  .action(async (presentationId, _opts, cmd) => {
    const hub = makeHub(cmd);
    const deck = await hub.readPresentation(presentationId);
    const text = deck.slides
      .map((s) => `## Slide ${s.index}: ${s.title}\n${s.bodyText}`)
      .join('\n\n');
    printOutput(cmd, deck, text);
  });

// ---- People (Contacts, read-only) ----
const peopleCmd = program.command('people').description('Google Contacts read-only commands');
peopleCmd
  .command('search <query>')
  .description('Search contacts by name, email, or organization')
  .action(async (query, _opts, cmd) => {
    const hub = makeHub(cmd);
    const contacts = await hub.searchContacts(query);
    printOutput(
      cmd,
      contacts,
      contacts.map((c) => `${c.name}${c.email ? ` <${c.email}>` : ''}`).join('\n') || 'No contacts.'
    );
  });

peopleCmd
  .command('birthdays')
  .description('List upcoming contact birthdays')
  .option('--days <number>', 'Lookahead window in days', '30')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const days = Number(opts.days) || 30;
    const birthdays = await hub.listUpcomingBirthdays({ days });
    printOutput(
      cmd,
      birthdays,
      birthdays.map((b) => `${b.nextOccurrence} (in ${b.daysUntil}d) | ${b.name}`).join('\n') ||
        'No upcoming birthdays.'
    );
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
const nbCmd = program.command('notebook').description('Gemini Notebook v1 commands');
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

// ---- Antigravity Remote Agents ----
const agyCmd = program.command('antigravity').description('Antigravity CLI models & Remote Agents commands');
agyCmd
  .command('models')
  .description('List available Antigravity models via agy models')
  .action(async (_opts, cmd) => {
    const hub = makeHub(cmd);
    const models = await hub.listAntigravityModels();
    printOutput(
      cmd,
      models,
      models.map((m) => `${m.id}\t${m.displayName}\t[${m.pool}]`).join('\n') || 'No models.'
    );
  });

agyCmd
  .command('remote-status')
  .description('Show agy remote-control daemon status')
  .action(async (_opts, cmd) => {
    const hub = makeHub(cmd);
    const status = await hub.getAntigravityRemoteStatus();
    printOutput(cmd, status, status.raw || `Daemon status: ${status.daemonStatus}`);
  });

agyCmd
  .command('remote-run')
  .description('Dispatch an Antigravity Remote Agent prompt via agy --remote-agent')
  .requiredOption('--prompt-file <path>', 'Path to prompt text file')
  .option('--model <id>', 'Model ID from antigravity models')
  .option('--timeout-s <seconds>', 'Overall execution timeout in seconds', '300')
  .option('--dry-run', 'Preview quota pool without invoking agy')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const promptPath = String(opts.promptFile);
    if (!fs.existsSync(promptPath)) {
      throw new Error(`Prompt file not found: ${promptPath}`);
    }
    const prompt = fs.readFileSync(promptPath, 'utf8');
    const result = await hub.runAntigravityRemoteAgent({
      prompt,
      model: opts.model,
      timeoutS: Number(opts.timeoutS) || 300,
      confirm: true,
      dryRun: Boolean(opts.dryRun),
    });
    const humanOutput =
      result.status === 'unsupported'
        ? [
            `status: ${result.status}`,
            `reason: ${result.reason}`,
            `promptFile: ${result.promptFile}`,
            `manualCommand: ${result.manualCommand}`,
            `remoteAgentsUrl: ${result.remoteAgentsUrl}`,
          ].join('\n')
        : result.response ?? result.message ?? JSON.stringify(result, null, 2);
    printOutput(cmd, result, humanOutput);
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

scenarioCmd
  .command('deep-research')
  .description('Ingest an exported Google Doc into Gemini Notebook ready for Audio Overview')
  .requiredOption('--doc <documentId>', 'Google Doc ID')
  .option('--notebook <notebookId>', 'Target Gemini Notebook ID')
  .option('--new-title <title>', 'Title when creating a new notebook')
  .option('--dry-run', 'Preview without modifying Notebook')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const res = await hub.ingestDeepResearchToNotebook({
      documentId: opts.doc,
      notebookId: opts.notebook,
      newNotebookTitle: opts.newTitle,
      dryRun: Boolean(opts.dryRun),
    });
    printOutput(cmd, res, `${res.notebookTitle} -> ${res.chromeNotebookUrl}`);
  });

scenarioCmd
  .command('quota-plan')
  .description('Check Antigravity dual-pool quotas and recommend a model tier + Remote Agents link')
  .option('--lang <lang>', 'Language (en or zh)', 'zh')
  .action(async (opts, cmd) => {
    const hub = makeHub(cmd);
    const lang = opts.lang === 'en' ? 'en' : 'zh';
    const plan = await hub.buildAntigravityQuotaPlan({ language: lang });
    printOutput(cmd, plan, `${plan.summary}\nRemote Agents: ${plan.remoteAgentsUrl}`);
  });

program.parseAsync(process.argv).catch((err) => {
  if (err instanceof NeedsReauthError) {
    if (process.argv.includes('--json')) {
      process.stdout.write(JSON.stringify(err.toPayload(), null, 2) + '\n');
    } else {
      process.stderr.write(
        `gpro-hub needs_reauth (${err.service}): missing scopes ${err.missingScopes.join(', ')}\n` +
          (err.authUrl ? `Re-authorize URL: ${err.authUrl}\n` : 'Open Setup Wizard in gpro-hub to re-authorize.\n')
      );
    }
    process.exit(1);
  }
  process.stderr.write(`gpro-hub error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
