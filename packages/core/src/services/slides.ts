import { getValidAccessToken } from '../auth/oauth.js';
import type {
  CreatePresentationInput,
  CreatePresentationResult,
  PresentationContent,
  SlideOutlineItem,
  SlidePageText,
} from '../types.js';
import { googleJsonFetch } from './http.js';

export const SLIDES_API = 'https://slides.googleapis.com/v1/presentations';
export const SLIDES_SCOPES = ['https://www.googleapis.com/auth/presentations'];

/**
 * Parse a Markdown outline into slide definitions.
 * Headings (# / ## / ###) or `---` rules start new slides; list items or paragraphs become bullets.
 */
export function parseMarkdownOutline(markdown = '', fallbackTitle = 'Untitled Deck'): SlideOutlineItem[] {
  const lines = markdown.split(/\r?\n/);
  const slides: SlideOutlineItem[] = [];
  let current: SlideOutlineItem | null = null;

  const pushCurrent = () => {
    if (current && (current.title.trim() || current.bullets.length > 0)) {
      slides.push({
        title: current.title.trim() || `Slide ${slides.length + 1}`,
        bullets: current.bullets.map((b) => b.trim()).filter(Boolean),
      });
    }
    current = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^-{3,}$/.test(line)) {
      pushCurrent();
      continue;
    }
    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      pushCurrent();
      current = { title: headingMatch[1].trim(), bullets: [] };
      continue;
    }
    const bulletMatch = line.match(/^[-*+]\s+(.+)$/) || line.match(/^\d+\.\s+(.+)$/);
    const content = bulletMatch ? bulletMatch[1].trim() : line;
    if (!current) {
      current = { title: fallbackTitle, bullets: [content] };
    } else {
      current.bullets.push(content);
    }
  }
  pushCurrent();

  if (slides.length === 0) {
    slides.push({ title: fallbackTitle, bullets: [] });
  }
  return slides;
}

interface RawTextElement {
  textRun?: { content?: string };
}

interface RawPageElement {
  shape?: {
    placeholder?: { type?: string };
    text?: { textElements?: RawTextElement[] };
  };
}

interface RawSlide {
  objectId: string;
  pageElements?: RawPageElement[];
  slideProperties?: {
    notesPage?: {
      pageElements?: RawPageElement[];
    };
  };
}

interface RawPresentation {
  presentationId: string;
  title?: string;
  slides?: RawSlide[];
}

function extractTextFromShape(el?: RawPageElement): string {
  return (el?.shape?.text?.textElements ?? [])
    .map((te) => te.textRun?.content ?? '')
    .join('')
    .trim();
}

export async function createPresentation(
  vaultDir: string,
  input: CreatePresentationInput
): Promise<CreatePresentationResult> {
  const slides = parseMarkdownOutline(input.outlineMarkdown, input.title);

  if (input.dryRun) {
    const id = `dryrun-slides-${Date.now()}`;
    return {
      presentationId: id,
      title: input.title,
      presentationUrl: `https://docs.google.com/presentation/d/${id}/edit`,
      slideCount: slides.length,
      slides,
      dryRun: true,
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const created = await googleJsonFetch<RawPresentation>(SLIDES_API, {
    service: 'slides',
    method: 'POST',
    vaultDir,
    requiredScopes: SLIDES_SCOPES,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: input.title }),
  });

  const presentationId = created.presentationId;
  const defaultSlideId = created.slides?.[0]?.objectId;
  const requests: Array<Record<string, unknown>> = [];

  slides.forEach((slide, idx) => {
    const slideId = `gpro_slide_${idx + 1}`;
    const titleId = `gpro_title_${idx + 1}`;
    const bodyId = `gpro_body_${idx + 1}`;
    const hasBody = slide.bullets.length > 0;
    const layout = hasBody ? 'TITLE_AND_BODY' : idx === 0 ? 'TITLE' : 'TITLE_ONLY';

    const placeholderIdMappings: Array<Record<string, unknown>> = [
      {
        layoutPlaceholder: {
          type: idx === 0 && !hasBody ? 'CENTERED_TITLE' : 'TITLE',
          index: 0,
        },
        objectId: titleId,
      },
    ];
    if (hasBody) {
      placeholderIdMappings.push({
        layoutPlaceholder: { type: 'BODY', index: 0 },
        objectId: bodyId,
      });
    }

    requests.push({
      createSlide: {
        objectId: slideId,
        insertionIndex: idx,
        slideLayoutReference: { predefinedLayout: layout },
        placeholderIdMappings,
      },
    });
    requests.push({
      insertText: {
        objectId: titleId,
        text: slide.title,
      },
    });
    if (hasBody) {
      requests.push({
        insertText: {
          objectId: bodyId,
          text: slide.bullets.map((b) => `• ${b}`).join('\n'),
        },
      });
    }
  });

  if (defaultSlideId && slides.length > 0) {
    requests.push({
      deleteObject: { objectId: defaultSlideId },
    });
  }

  if (requests.length > 0) {
    await googleJsonFetch(`${SLIDES_API}/${encodeURIComponent(presentationId)}:batchUpdate`, {
      service: 'slides',
      method: 'POST',
      vaultDir,
      requiredScopes: SLIDES_SCOPES,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests }),
    });
  }

  return {
    presentationId,
    title: created.title ?? input.title,
    presentationUrl: `https://docs.google.com/presentation/d/${presentationId}/edit`,
    slideCount: slides.length,
    slides,
  };
}

export async function readPresentation(
  vaultDir: string,
  presentationId: string
): Promise<PresentationContent> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<RawPresentation>(
    `${SLIDES_API}/${encodeURIComponent(presentationId)}`,
    {
      service: 'slides',
      vaultDir,
      requiredScopes: SLIDES_SCOPES,
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  const slides: SlidePageText[] = (raw.slides ?? []).map((slide, index) => {
    const titleParts: string[] = [];
    const bodyParts: string[] = [];

    for (const el of slide.pageElements ?? []) {
      const txt = extractTextFromShape(el);
      if (!txt) continue;
      const pType = el.shape?.placeholder?.type ?? '';
      if (pType === 'TITLE' || pType === 'CENTERED_TITLE') {
        titleParts.push(txt);
      } else {
        bodyParts.push(txt);
      }
    }

    const notesParts: string[] = [];
    for (const el of slide.slideProperties?.notesPage?.pageElements ?? []) {
      if (el.shape?.placeholder?.type === 'BODY') {
        const nt = extractTextFromShape(el);
        if (nt) notesParts.push(nt);
      }
    }

    return {
      objectId: slide.objectId,
      index: index + 1,
      title: titleParts.join(' ') || `Slide ${index + 1}`,
      bodyText: bodyParts.join('\n').trim(),
      ...(notesParts.length > 0 ? { notesText: notesParts.join('\n').trim() } : {}),
    };
  });

  return {
    presentationId: raw.presentationId,
    title: raw.title ?? 'Untitled presentation',
    slideCount: slides.length,
    slides,
    presentationUrl: `https://docs.google.com/presentation/d/${raw.presentationId}/edit`,
  };
}
