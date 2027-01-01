import type {
  AppendDocInput,
  AppendDocResult,
  CreateDocInput,
  CreateDocResult,
  DocCommentInput,
  DocCommentResult,
  DocReplaceInput,
  DocReplacePairResult,
  DocReplaceResult,
  GoogleDocComment,
  GoogleDocContent,
  GoogleDocSuggestion,
} from '../types.js';
import { getValidAccessToken } from '../auth/oauth.js';
import { googleJsonFetch } from './http.js';

const DOCS_API = 'https://docs.googleapis.com/v1/documents';
const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive'];
const DOCUMENTS_SCOPES = ['https://www.googleapis.com/auth/documents'];

interface ParagraphElement {
  textRun?: {
    content?: string;
    suggestedInsertionIds?: string[];
    suggestedDeletionIds?: string[];
    suggestedTextStyleChanges?: Record<string, unknown>;
  };
  suggestedInsertionIds?: string[];
  suggestedDeletionIds?: string[];
}

interface StructuralElement {
  startIndex?: number;
  endIndex?: number;
  paragraph?: {
    paragraphStyle?: { namedStyleType?: string };
    bullet?: unknown;
    elements?: ParagraphElement[];
    suggestedInsertionIds?: string[];
    suggestedDeletionIds?: string[];
  };
  table?: {
    tableRows?: Array<{
      tableCells?: Array<{
        content?: StructuralElement[];
      }>;
    }>;
  };
}

interface RawDocument {
  documentId: string;
  title?: string;
  revisionId?: string;
  body?: { content?: StructuralElement[] };
}

interface RawDriveComment {
  id: string;
  content?: string;
  author?: { displayName?: string; emailAddress?: string };
  createdTime?: string;
  resolved?: boolean;
  quotedFileContent?: { value?: string; mimeType?: string };
  replies?: Array<{
    id?: string;
    content?: string;
    author?: { displayName?: string; emailAddress?: string };
    createdTime?: string;
  }>;
}

function structuralElementsToMarkdown(elements: StructuralElement[] = []): string {
  const lines: string[] = [];

  for (const el of elements) {
    if (el.paragraph) {
      const rawText = (el.paragraph.elements ?? [])
        .map((e) => e.textRun?.content ?? '')
        .join('')
        .replace(/\n$/, '');
      if (!rawText.trim()) {
        lines.push('');
        continue;
      }
      const style = el.paragraph.paragraphStyle?.namedStyleType ?? '';
      if (style === 'TITLE' || style === 'HEADING_1') {
        lines.push(`# ${rawText}`);
      } else if (style === 'HEADING_2') {
        lines.push(`## ${rawText}`);
      } else if (style === 'HEADING_3') {
        lines.push(`### ${rawText}`);
      } else if (el.paragraph.bullet) {
        lines.push(`- ${rawText}`);
      } else {
        lines.push(rawText);
      }
    } else if (el.table?.tableRows?.length) {
      const rows = el.table.tableRows.map((row) =>
        (row.tableCells ?? []).map((cell) =>
          structuralElementsToMarkdown(cell.content).replace(/\n+/g, ' ').trim()
        )
      );
      if (rows.length > 0) {
        lines.push(`| ${rows[0].join(' | ')} |`);
        lines.push(`| ${rows[0].map(() => '---').join(' | ')} |`);
        for (const row of rows.slice(1)) {
          lines.push(`| ${row.join(' | ')} |`);
        }
      }
    }
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function collectSuggestions(
  elements: StructuralElement[],
  map: Map<string, { inserted: string; deleted: string; styled: boolean }>
): void {
  const entry = (id: string) => {
    let item = map.get(id);
    if (!item) {
      item = { inserted: '', deleted: '', styled: false };
      map.set(id, item);
    }
    return item;
  };
  const handleIds = (ids: string[] | undefined, kind: 'insert' | 'delete') => {
    for (const id of ids ?? []) {
      const item = entry(id);
      item[kind === 'insert' ? 'inserted' : 'deleted'] += '';
    }
  };

  for (const el of elements) {
    if (el.paragraph) {
      handleIds(el.paragraph.suggestedInsertionIds, 'insert');
      handleIds(el.paragraph.suggestedDeletionIds, 'delete');
      for (const pe of el.paragraph.elements ?? []) {
        const content = pe.textRun?.content ?? '';
        for (const id of pe.suggestedInsertionIds ?? []) {
          const item = entry(id);
          item.inserted += content;
        }
        for (const id of pe.suggestedDeletionIds ?? []) {
          const item = entry(id);
          item.deleted += content;
        }
        for (const id of pe.textRun?.suggestedInsertionIds ?? []) {
          const item = entry(id);
          item.inserted += content;
        }
        for (const id of pe.textRun?.suggestedDeletionIds ?? []) {
          const item = entry(id);
          item.deleted += content;
        }
        for (const id of Object.keys(pe.textRun?.suggestedTextStyleChanges ?? {})) {
          const item = entry(id);
          item.styled = true;
        }
      }
    } else if (el.table?.tableRows?.length) {
      for (const row of el.table.tableRows) {
        for (const cell of row.tableCells ?? []) {
          collectSuggestions(cell.content ?? [], map);
        }
      }
    }
  }
}

interface TextModel {
  text: string;
  indexByChar: number[];
  totalIndex: number;
}

function buildTextModel(raw: RawDocument): TextModel {
  const segments: Array<{ text: string; startIndex?: number }> = [];
  const visit = (elements: StructuralElement[] | undefined) => {
    for (const el of elements ?? []) {
      if (el.paragraph) {
        const text = (el.paragraph.elements ?? []).map((e) => e.textRun?.content ?? '').join('');
        if (text) segments.push({ text, startIndex: el.startIndex });
      } else if (el.table?.tableRows?.length) {
        for (const row of el.table.tableRows) {
          for (const cell of row.tableCells ?? []) visit(cell.content);
        }
      }
    }
  };
  visit(raw.body?.content);

  let text = '';
  const indexByChar: number[] = [];
  let fallbackIndex = 1;
  for (const seg of segments) {
    const base = typeof seg.startIndex === 'number' ? seg.startIndex : fallbackIndex;
    for (let i = 0; i < seg.text.length; i++) {
      indexByChar.push(base + i);
    }
    fallbackIndex = base + seg.text.length;
    text += seg.text;
  }
  const totalIndex = indexByChar.length > 0 ? indexByChar[indexByChar.length - 1] + 1 : 1;
  return { text, indexByChar, totalIndex };
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let from = 0;
  for (;;) {
    const idx = haystack.indexOf(needle, from);
    if (idx === -1) break;
    count++;
    from = idx + needle.length;
  }
  return count;
}

async function getRawDocument(
  vaultDir: string,
  accessToken: string,
  documentId: string
): Promise<RawDocument> {
  return googleJsonFetch<RawDocument>(`${DOCS_API}/${encodeURIComponent(documentId)}`, {
    service: 'docs',
    vaultDir,
    requiredScopes: DOCUMENTS_SCOPES,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

async function listDriveComments(
  vaultDir: string,
  accessToken: string,
  documentId: string
): Promise<GoogleDocComment[]> {
  const url = new URL(`${DRIVE_API}/${encodeURIComponent(documentId)}/comments`);
  url.searchParams.set(
    'fields',
    'comments(id,content,author(displayName,emailAddress),createdTime,resolved,quotedFileContent,replies(id,content,author(displayName,emailAddress),createdTime))'
  );
  url.searchParams.set('pageSize', '100');
  const res = await googleJsonFetch<{ comments?: RawDriveComment[] }>(url.toString(), {
    service: 'drive',
    vaultDir,
    requiredScopes: DRIVE_SCOPES,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return (res.comments ?? []).map((c) => ({
    id: c.id,
    content: c.content ?? '',
    author: c.author?.displayName ?? c.author?.emailAddress,
    createdTime: c.createdTime,
    resolved: c.resolved,
    quotedText: c.quotedFileContent?.value,
    replies: c.replies?.map((r) => ({
      id: r.id,
      content: r.content ?? '',
      author: r.author?.displayName ?? r.author?.emailAddress,
      createdTime: r.createdTime,
    })),
  }));
}

export async function readDocument(vaultDir: string, documentId: string): Promise<GoogleDocContent> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await getRawDocument(vaultDir, accessToken, documentId);
  const markdown = structuralElementsToMarkdown(raw.body?.content);

  const suggestionMap = new Map<string, { inserted: string; deleted: string; styled: boolean }>();
  collectSuggestions(raw.body?.content ?? [], suggestionMap);
  const suggestions: GoogleDocSuggestion[] = Array.from(suggestionMap.entries()).map(([id, s]) => {
    const hasInsert = Boolean(s.inserted.trim());
    const hasDelete = Boolean(s.deleted.trim());
    const type: GoogleDocSuggestion['type'] =
      hasInsert && hasDelete ? 'mixed' : hasInsert ? 'insertion' : hasDelete ? 'deletion' : 'style';
    return {
      id,
      type,
      text: (s.inserted || s.deleted || '').trim(),
    };
  });

  let comments: GoogleDocComment[] = [];
  let commentsError: string | undefined;
  try {
    comments = await listDriveComments(vaultDir, accessToken, documentId);
  } catch (err) {
    commentsError = err instanceof Error ? err.message : String(err);
  }

  return {
    documentId: raw.documentId,
    title: raw.title ?? 'Untitled document',
    markdown,
    wordCount: countWords(markdown),
    revisionId: raw.revisionId,
    webViewLink: `https://docs.google.com/document/d/${raw.documentId}/edit`,
    comments,
    ...(commentsError ? { commentsError } : {}),
    suggestions,
  };
}

export async function createDocument(
  vaultDir: string,
  input: CreateDocInput
): Promise<CreateDocResult> {
  const content = input.content ?? '';
  if (input.dryRun) {
    return {
      documentId: `dryrun-doc-${Date.now()}`,
      title: input.title,
      folderId: input.folderId,
      wordCount: countWords(content),
      dryRun: true,
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const created = await googleJsonFetch<RawDocument>(DOCS_API, {
    service: 'docs',
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: input.title }),
  });

  if (content.trim()) {
    await googleJsonFetch(`${DOCS_API}/${encodeURIComponent(created.documentId)}:batchUpdate`, {
      service: 'docs',
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: 1 },
              text: content,
            },
          },
        ],
      }),
    });
  }

  if (input.folderId) {
    const moveUrl = new URL(`${DRIVE_API}/${encodeURIComponent(created.documentId)}`);
    moveUrl.searchParams.set('addParents', input.folderId);
    moveUrl.searchParams.set('fields', 'id,parents');
    await googleJsonFetch(moveUrl.toString(), {
      service: 'drive',
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  }

  return {
    documentId: created.documentId,
    title: created.title ?? input.title,
    webViewLink: `https://docs.google.com/document/d/${created.documentId}/edit`,
    folderId: input.folderId,
    wordCount: countWords(content),
  };
}

export async function appendToDocument(
  vaultDir: string,
  input: AppendDocInput
): Promise<AppendDocResult> {
  if (!input.content) throw new Error('docs append requires non-empty content.');
  if (input.dryRun) {
    return {
      documentId: input.documentId,
      appendedChars: input.content.length,
      dryRun: true,
    };
  }
  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await getRawDocument(vaultDir, accessToken, input.documentId);
  const model = buildTextModel(raw);
  const contentEls = raw.body?.content ?? [];
  const lastEl = contentEls[contentEls.length - 1];
  const endIndex = typeof lastEl?.endIndex === 'number' ? lastEl.endIndex : model.totalIndex + 1;
  const insertAt = Math.max(1, endIndex - 1);
  const needsNewline = model.text.trim().length > 0 && !input.content.startsWith('\n');
  const textToInsert = needsNewline ? `\n${input.content}` : input.content;

  const res = await googleJsonFetch<{ documentId?: string; revisionId?: string }>(
    `${DOCS_API}/${encodeURIComponent(input.documentId)}:batchUpdate`,
    {
      service: 'docs',
      method: 'POST',
      vaultDir,
      requiredScopes: DOCUMENTS_SCOPES,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: insertAt },
              text: textToInsert,
            },
          },
        ],
      }),
    }
  );
  return {
    documentId: input.documentId,
    appendedChars: input.content.length,
    insertedIndex: insertAt,
    revisionId: res.revisionId ?? raw.revisionId,
  };
}

async function createAnchoredComment(
  vaultDir: string,
  accessToken: string,
  documentId: string,
  model: TextModel,
  quote: string,
  body: string
): Promise<string> {
  const pos = model.text.indexOf(quote);
  if (pos === -1) {
    throw new Error(`Exact quote not found in document "${documentId}": ${JSON.stringify(quote)}`);
  }
  const startIndex = model.indexByChar[pos];
  const endIndex = model.indexByChar[pos + quote.length - 1] + 1;
  const anchor = {
    r: 'head',
    a: [{ txt: { o: startIndex, l: endIndex - startIndex, ml: model.totalIndex } }],
  };
  const url = new URL(`${DRIVE_API}/${encodeURIComponent(documentId)}/comments`);
  url.searchParams.set('fields', 'id,content');
  const res = await googleJsonFetch<{ id: string }>(url.toString(), {
    service: 'drive',
    method: 'POST',
    vaultDir,
    requiredScopes: DRIVE_SCOPES,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      content: body,
      anchor: JSON.stringify(anchor),
      quotedFileContent: { mimeType: 'text/plain', value: quote },
    }),
  });
  return res.id;
}

export async function replaceInDocument(
  vaultDir: string,
  input: DocReplaceInput
): Promise<DocReplaceResult> {
  if (!Array.isArray(input.pairs) || input.pairs.length === 0) {
    throw new Error('docs replace requires a non-empty pairs array: [{"old":"...","new":"..."}].');
  }
  for (const [idx, pair] of input.pairs.entries()) {
    if (typeof pair?.old !== 'string' || pair.old.length === 0) {
      throw new Error(`Replacement pair #${idx + 1} is missing a non-empty "old" string.`);
    }
    if (typeof pair?.new !== 'string') {
      throw new Error(`Replacement pair #${idx + 1} is missing a string "new" value.`);
    }
  }

  if (input.dryRun) {
    return {
      documentId: input.documentId,
      mode: input.suggest ? 'suggestion' : 'replace',
      pairs: input.pairs.map((p) => ({ ...p, occurrences: 0 })),
      totalOccurrences: 0,
      note: 'Dry run: no changes made. Exact-match verification and replacement/comment creation run on live apply.',
      dryRun: true,
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await getRawDocument(vaultDir, accessToken, input.documentId);
  const model = buildTextModel(raw);
  const counts = input.pairs.map((p) => countOccurrences(model.text, p.old));
  const unmatched = input.pairs.filter((_, idx) => counts[idx] === 0);
  if (unmatched.length > 0) {
    const sample = unmatched
      .slice(0, 5)
      .map((p) => JSON.stringify(p.old.slice(0, 80)))
      .join(', ');
    throw new Error(
      `Exact match not found for ${unmatched.length} of ${input.pairs.length} replacement pair(s): ${sample}. No changes were made.`
    );
  }

  const totalOccurrences = counts.reduce((a, b) => a + b, 0);
  const pairResults: DocReplacePairResult[] = input.pairs.map((p, idx) => ({
    ...p,
    occurrences: counts[idx],
  }));

  if (input.suggest) {
    let commentsCreated = 0;
    for (const pair of input.pairs) {
      await createAnchoredComment(
        vaultDir,
        accessToken,
        input.documentId,
        model,
        pair.old,
        `Suggested edit:\n- ${pair.old}\n+ ${pair.new}`
      );
      commentsCreated++;
    }
    return {
      documentId: input.documentId,
      mode: 'suggestion',
      pairs: pairResults,
      totalOccurrences,
      commentsCreated,
      note: 'Google Docs API cannot create native suggestion edits. Suggestion mode leaves document text unchanged and posts anchored comments describing each proposed replacement.',
    };
  }

  const res = await googleJsonFetch<{
    replies?: Array<{ replaceAllText?: { occurrencesChanged?: number } }>;
    revisionId?: string;
  }>(`${DOCS_API}/${encodeURIComponent(input.documentId)}:batchUpdate`, {
    service: 'docs',
    method: 'POST',
    vaultDir,
    requiredScopes: DOCUMENTS_SCOPES,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: input.pairs.map((p) => ({
        replaceAllText: {
          containsText: { text: p.old, matchCase: true },
          replaceText: p.new,
        },
      })),
    }),
  });
  const replies = res.replies ?? [];
  const pairs = pairResults.map((p, idx) => ({
    ...p,
    occurrences: replies[idx]?.replaceAllText?.occurrencesChanged ?? p.occurrences,
  }));
  return {
    documentId: input.documentId,
    mode: 'replace',
    pairs,
    totalOccurrences,
    revisionId: res.revisionId ?? raw.revisionId,
  };
}

export async function commentOnDocument(
  vaultDir: string,
  input: DocCommentInput
): Promise<DocCommentResult> {
  if (!input.quote?.trim()) throw new Error('docs comment requires --on <exact quote>.');
  if (!input.body?.trim()) throw new Error('docs comment requires --body <text>.');
  if (input.dryRun) {
    return {
      documentId: input.documentId,
      quote: input.quote,
      body: input.body,
      anchored: false,
      status: 'dry_run',
      dryRun: true,
    };
  }
  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await getRawDocument(vaultDir, accessToken, input.documentId);
  const model = buildTextModel(raw);
  const commentId = await createAnchoredComment(
    vaultDir,
    accessToken,
    input.documentId,
    model,
    input.quote,
    input.body
  );
  return {
    documentId: input.documentId,
    commentId,
    quote: input.quote,
    body: input.body,
    anchored: true,
    status: 'commented',
  };
}
