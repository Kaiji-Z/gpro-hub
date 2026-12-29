import type { CreateDocInput, CreateDocResult, GoogleDocContent } from '../types.js';
import { getValidAccessToken } from '../auth/oauth.js';
import { googleJsonFetch } from './http.js';

const DOCS_API = 'https://docs.googleapis.com/v1/documents';
const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';

interface StructuralElement {
  paragraph?: {
    paragraphStyle?: { namedStyleType?: string };
    bullet?: unknown;
    elements?: Array<{ textRun?: { content?: string } }>;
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

export async function readDocument(vaultDir: string, documentId: string): Promise<GoogleDocContent> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<RawDocument>(
    `${DOCS_API}/${encodeURIComponent(documentId)}`,
    {
      service: 'docs',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const markdown = structuralElementsToMarkdown(raw.body?.content);
  return {
    documentId: raw.documentId,
    title: raw.title ?? 'Untitled document',
    markdown,
    wordCount: countWords(markdown),
    revisionId: raw.revisionId,
    webViewLink: `https://docs.google.com/document/d/${raw.documentId}/edit`,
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
