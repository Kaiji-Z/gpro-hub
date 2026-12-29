import { createHubClient, type HubClient } from '@gpro-hub/core';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

function okResult(data: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function errResult(err: unknown) {
  const e = err as Error & { hint?: string };
  return {
    isError: true,
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(
          {
            error: e.message || String(err),
            ...(e.hint ? { hint: e.hint } : {}),
          },
          null,
          2
        ),
      },
    ],
  };
}

async function run<T>(fn: () => Promise<T>) {
  try {
    return okResult(await fn());
  } catch (err) {
    return errResult(err);
  }
}

export function createMcpServer(hub: HubClient): McpServer {
  const server = new McpServer({
    name: 'gpro-hub',
    version: '0.1.0',
  });

  server.tool(
    'gpro_radar',
    'Get aggregated Google AI Pro health, quotas (Antigravity, Drive 5TB, Flow), priority Gmail, Calendar, Tasks, Notebooks, and Jules sessions.',
    {},
    async () => run(() => hub.getProRadar())
  );

  server.tool(
    'gpro_antigravity_usage',
    'Check read-only Antigravity CLI (/usage) 5-hour and weekly quota buckets.',
    {},
    async () => run(() => hub.getAntigravityUsage())
  );

  server.tool(
    'gpro_gmail_search',
    'Search Gmail messages (read-only).',
    {
      query: z.string().optional().describe('Gmail search query, e.g. "in:inbox" or "is:unread"'),
      maxResults: z.number().int().min(1).max(50).optional(),
    },
    async ({ query, maxResults }) => run(() => hub.searchGmail({ query, maxResults }))
  );

  server.tool(
    'gpro_gmail_read',
    'Read a Gmail message body by message ID.',
    { id: z.string().min(1) },
    async ({ id }) => run(() => hub.getGmailMessage(id))
  );

  server.tool(
    'gpro_gmail_create_draft',
    'Create a Gmail draft reply (draft-only guardrail — NEVER sends emails).',
    {
      to: z.string().min(1),
      subject: z.string().min(1),
      body: z.string().min(1),
      threadId: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.createGmailDraft(input))
  );

  server.tool(
    'gpro_calendar_list',
    'List upcoming Google Calendar events.',
    {
      timeMin: z.string().optional(),
      timeMax: z.string().optional(),
      maxResults: z.number().int().min(1).max(50).optional(),
    },
    async (input) => run(() => hub.listCalendarEvents(input))
  );

  server.tool(
    'gpro_calendar_create',
    'Create a Google Calendar event (supports dryRun).',
    {
      summary: z.string().min(1),
      start: z.string().min(1).describe('ISO 8601 start timestamp'),
      end: z.string().min(1).describe('ISO 8601 end timestamp'),
      description: z.string().optional(),
      location: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.createCalendarEvent(input))
  );

  server.tool(
    'gpro_drive_quota',
    'Check Google Drive 5TB+ storage quota breakdown.',
    {},
    async () => run(() => hub.getDriveQuota())
  );

  server.tool(
    'gpro_drive_search',
    'Search files in Google Drive by name.',
    { query: z.string().describe('Search keyword') },
    async ({ query }) => run(() => hub.searchDriveFiles(query))
  );

  server.tool(
    'gpro_drive_init_folders',
    'Ensure standard gpro-hub folders (00_Inbox, 01_DeepResearch, 02_Flow_Media, 03_Archives) exist in Drive.',
    { dryRun: z.boolean().optional() },
    async ({ dryRun }) => run(() => hub.ensureDriveFolders({ dryRun }))
  );

  server.tool(
    'gpro_docs_read',
    'Read a Google Doc as clean Markdown (ideal for Gemini Deep Research exports).',
    { documentId: z.string().min(1) },
    async ({ documentId }) => run(() => hub.readDoc(documentId))
  );

  server.tool(
    'gpro_docs_create',
    'Create a new Google Doc with optional initial text.',
    {
      title: z.string().min(1),
      content: z.string().optional(),
      folderId: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.createDoc(input))
  );

  server.tool(
    'gpro_tasks_list',
    'List Google Tasks items.',
    { taskListId: z.string().optional() },
    async ({ taskListId }) => run(() => hub.listTasks({ taskListId }))
  );

  server.tool(
    'gpro_tasks_create',
    'Create a Google Tasks item.',
    {
      title: z.string().min(1),
      notes: z.string().optional(),
      due: z.string().optional(),
      taskListId: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.createTask(input))
  );

  server.tool(
    'gpro_tasks_toggle',
    'Mark a Google Tasks item completed or open.',
    {
      taskId: z.string().min(1),
      completed: z.boolean(),
      taskListId: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.toggleTask(input))
  );

  server.tool(
    'gpro_notebook_list',
    'List Gemini Notebooks (official notebook.googleapis.com/v1alpha API).',
    {},
    async () => run(() => hub.listNotebooks())
  );

  server.tool(
    'gpro_notebook_create',
    'Create a new Gemini Notebook.',
    {
      title: z.string().min(1),
      description: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.createNotebook(input))
  );

  server.tool(
    'gpro_notebook_add_url',
    'Add a web or YouTube URL source into a Gemini Notebook.',
    {
      notebookId: z.string().min(1),
      url: z.string().url(),
      title: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.addNotebookUrlSource(input))
  );

  server.tool(
    'gpro_notebook_add_text',
    'Add text or Markdown research notes into a Gemini Notebook.',
    {
      notebookId: z.string().min(1),
      title: z.string().min(1),
      content: z.string().min(1),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.addNotebookTextSource(input))
  );

  server.tool(
    'gpro_jules_sources',
    'List GitHub repositories connected to Google Jules.',
    {},
    async () => run(() => hub.listJulesSources())
  );

  server.tool(
    'gpro_jules_sessions',
    'List Google Jules cloud coding sessions and PR status.',
    {},
    async () => run(() => hub.listJulesSessions())
  );

  server.tool(
    'gpro_jules_create_session',
    'Delegate an asynchronous coding task to Google Jules.',
    {
      source: z.string().min(1).describe('Jules source name, e.g. sources/github/owner/repo'),
      prompt: z.string().min(1),
      title: z.string().optional(),
      branch: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.createJulesSession(input))
  );

  server.tool(
    'gpro_flow_status',
    'Check Google Flow daily 50-credit claim status, streak, and local hotfolder counts.',
    {},
    async () => run(() => hub.getFlowStatus())
  );

  server.tool(
    'gpro_flow_checkin',
    'Record daily Google Flow 50-credit check-in locally.',
    {
      note: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.checkinFlow(input))
  );

  server.tool(
    'gpro_flow_create_pack',
    'Generate a Markdown Veo 3 prompt pack inside ~/.gpro-hub/flow-hotfolder/prompts.',
    {
      title: z.string().min(1),
      scenePrompt: z.string().min(1),
      style: z.string().optional(),
      aspectRatio: z.string().optional(),
      model: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.createFlowPromptPack(input))
  );

  server.tool(
    'gpro_scenario_morning_brief',
    'Generate an executive Morning Briefing combining quota, Gmail, Calendar, Tasks, Flow, and Jules.',
    {
      language: z.enum(['en', 'zh']).optional(),
    },
    async ({ language }) => run(() => hub.buildMorningBrief({ language: language ?? 'en' }))
  );

  server.tool(
    'gpro_scenario_deep_research_to_notebook',
    'Read an exported Google Doc and ingest it directly into a Gemini Notebook ready for NotebookLM Audio Overview.',
    {
      documentId: z.string().min(1),
      notebookId: z.string().optional(),
      newNotebookTitle: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.ingestDeepResearchToNotebook(input))
  );

  return server;
}

export async function runMcpStdioServer(options: { demo?: boolean; vaultDir?: string } = {}): Promise<void> {
  const hub = createHubClient({
    mode: options.demo ? 'demo' : 'auto',
    vaultDir: options.vaultDir,
  });
  const server = createMcpServer(hub);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
