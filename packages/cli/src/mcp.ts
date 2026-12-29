import { NeedsReauthError, createHubClient, parseTabularValues, type HubClient } from '@gpro-hub/core';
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
  if (err instanceof NeedsReauthError) {
    return {
      isError: true,
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(err.toPayload(), null, 2),
        },
      ],
    };
  }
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
    'Get aggregated Google AI Pro health, quotas (Antigravity, Drive 5TB, Flow), priority Gmail, Calendar, Tasks, and Notebooks.',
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
    'gpro_antigravity_models',
    'List available Antigravity models via agy models and indicate each model quota pool.',
    {},
    async () => run(() => hub.listAntigravityModels())
  );

  server.tool(
    'gpro_antigravity_remote_status',
    'Check local agy remote-control daemon status.',
    {},
    async () => run(() => hub.getAntigravityRemoteStatus())
  );

  server.tool(
    'gpro_antigravity_remote_run',
    'Dispatch an Antigravity Remote Agent run via agy --remote-agent. Requires confirm: true and reports which quota pool will be consumed before running. Note: on agy <= 1.6.5, --remote-agent does not support --print yet (official limitation), so this tool currently returns status "unsupported" with a sanitized promptFile, manualCommand ("agy --remote-agent --model <id>"), and https://antigravity.google.com/ link for human handoff.',
    {
      prompt: z.string().min(1).describe('Prompt to send to the remote agent'),
      model: z.string().optional().describe('Optional model ID from gpro_antigravity_models'),
      timeoutS: z.number().int().min(1).max(3600).optional().describe('Overall timeout in seconds (default 300)'),
      confirm: z.boolean().optional().describe('Must be true to actually execute; otherwise returns confirmation_required with quota pool details'),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.runAntigravityRemoteAgent({ ...input, requireConfirm: true }))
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
    'Create a Google Calendar event with optional Google Meet link (supports dryRun).',
    {
      summary: z.string().min(1),
      start: z.string().min(1).describe('ISO 8601 start timestamp'),
      end: z.string().min(1).describe('ISO 8601 end timestamp'),
      description: z.string().optional(),
      location: z.string().optional(),
      withMeet: z.boolean().optional().describe('Attach a Google Meet conference link via Calendar conferenceData'),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.createCalendarEvent(input))
  );

  server.tool(
    'gpro_meet_create',
    'Create a standalone Google Meet space via Meet REST API v2 (supports dryRun). For personal consumer accounts without Meet v2 entitlement, use gpro_calendar_create with withMeet: true.',
    {
      title: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.createMeetSpace(input))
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
    'gpro_sheets_read',
    'Read cell values from a Google Sheets range.',
    {
      spreadsheetId: z.string().min(1),
      range: z.string().min(1).describe('A1 notation range, e.g. Sheet1!A1:C10'),
    },
    async (input) => run(() => hub.readSheet(input))
  );

  server.tool(
    'gpro_sheets_write',
    'Write a 2D array or CSV string into a Google Sheets range (supports dryRun).',
    {
      spreadsheetId: z.string().min(1),
      range: z.string().min(1),
      values: z
        .union([
          z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))),
          z.string().min(1),
        ])
        .describe('2D array of rows or CSV text'),
      valueInputOption: z.enum(['RAW', 'USER_ENTERED']).optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) =>
      run(() => {
        const rows =
          typeof input.values === 'string'
            ? parseTabularValues(input.values)
            : input.values.map((r) => r.map((c) => (c === null ? '' : String(c))));
        return hub.writeSheet({
          spreadsheetId: input.spreadsheetId,
          range: input.range,
          values: rows,
          valueInputOption: input.valueInputOption,
          dryRun: input.dryRun,
        });
      })
  );

  server.tool(
    'gpro_sheets_create',
    'Create a new Google Spreadsheet (supports dryRun).',
    {
      title: z.string().min(1),
      sheetTitles: z.array(z.string().min(1)).optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.createSpreadsheet(input))
  );

  server.tool(
    'gpro_slides_create',
    'Create a Google Slides presentation from a Markdown outline (supports dryRun).',
    {
      title: z.string().min(1),
      outlineMarkdown: z.string().optional().describe('Markdown headings (# / ##) and bullets'),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.createPresentation(input))
  );

  server.tool(
    'gpro_slides_read',
    'Read slide titles, body text, and speaker notes from a Google Slides presentation.',
    { presentationId: z.string().min(1) },
    async ({ presentationId }) => run(() => hub.readPresentation(presentationId))
  );

  server.tool(
    'gpro_people_search',
    'Search Google Contacts by name, email, or organization (read-only).',
    { query: z.string().min(1) },
    async ({ query }) => run(() => hub.searchContacts(query))
  );

  server.tool(
    'gpro_people_birthdays',
    'List upcoming birthdays from Google Contacts within the next N days (read-only).',
    { days: z.number().int().min(1).max(366).optional().describe('Lookahead window in days (default 30)') },
    async ({ days }) => run(() => hub.listUpcomingBirthdays({ days: days ?? 30 }))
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
    'List Gemini Notebooks (official notebook.googleapis.com/v1 API).',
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
    'Generate an executive Morning Briefing combining Antigravity quotas, Gmail, Calendar, Tasks, and Flow.',
    {
      language: z.enum(['en', 'zh']).optional(),
    },
    async ({ language }) => run(() => hub.buildMorningBrief({ language: language ?? 'en' }))
  );

  server.tool(
    'gpro_scenario_deep_research_to_notebook',
    'Read an exported Google Doc and ingest it directly into a Gemini Notebook ready for Gemini Notebook Audio Overview.',
    {
      documentId: z.string().min(1),
      notebookId: z.string().optional(),
      newNotebookTitle: z.string().optional(),
      dryRun: z.boolean().optional(),
    },
    async (input) => run(() => hub.ingestDeepResearchToNotebook(input))
  );

  server.tool(
    'gpro_scenario_quota_plan',
    'Analyze Antigravity dual-pool quotas and recommend a model tier plus Remote Agents launch URL.',
    {
      language: z.enum(['en', 'zh']).optional(),
    },
    async ({ language }) => run(() => hub.buildAntigravityQuotaPlan({ language: language ?? 'zh' }))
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
