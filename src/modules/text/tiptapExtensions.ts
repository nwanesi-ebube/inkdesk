import { Extension } from '@tiptap/core';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import {
  Color,
  FontFamily,
  FontSize,
  LineHeight,
  TextStyle,
} from '@tiptap/extension-text-style';
import StarterKit from '@tiptap/starter-kit';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

export function isSafeLinkUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return ALLOWED_PROTOCOLS.has(parsed.protocol.toLowerCase());
  } catch {
    return false;
  }
}

export function normalizeSafeLinkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isSafeLinkUrl(trimmed)) return trimmed;
  // Support convenience bare emails and domain names while still validating strictly
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    const mail = `mailto:${trimmed}`;
    return isSafeLinkUrl(mail) ? mail : null;
  }
  if (!/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed) && /^[^\s]+\.[^\s]{2,}/.test(trimmed)) {
    const https = `https://${trimmed}`;
    return isSafeLinkUrl(https) ? https : null;
  }
  return null;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    blockIndent: {
      indentBlock: () => ReturnType;
      outdentBlock: () => ReturnType;
    };
  }
}

const BlockIndentExtension = Extension.create({
  name: 'blockIndent',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (el) => {
              const val = Number(el.getAttribute('data-indent') || 0);
              return Number.isFinite(val) ? Math.max(0, Math.min(8, val)) : 0;
            },
            renderHTML: (attrs) => {
              const level = Number(attrs.indent || 0);
              if (!level) return {};
              return {
                'data-indent': String(level),
                style: `margin-inline-start: ${level * 24}px`,
              };
            },
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      indentBlock:
        () =>
        ({ editor, commands }) => {
          if (editor.isActive('listItem')) {
            return commands.sinkListItem('listItem');
          }
          const current =
            (editor.getAttributes('paragraph').indent as number | undefined) ??
            (editor.getAttributes('heading').indent as number | undefined) ??
            0;
          const next = Math.min(8, current + 1);
          const type = editor.isActive('heading') ? 'heading' : 'paragraph';
          return commands.updateAttributes(type, { indent: next });
        },
      outdentBlock:
        () =>
        ({ editor, commands }) => {
          if (editor.isActive('listItem')) {
            return commands.liftListItem('listItem');
          }
          const current =
            (editor.getAttributes('paragraph').indent as number | undefined) ??
            (editor.getAttributes('heading').indent as number | undefined) ??
            0;
          const next = Math.max(0, current - 1);
          const type = editor.isActive('heading') ? 'heading' : 'paragraph';
          return commands.updateAttributes(type, { indent: next });
        },
    };
  },
});

export function createInkdeskTiptapExtensions() {
  return [
    StarterKit.configure({
      undoRedo: false,
      heading: { levels: [1, 2, 3] },
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: 'https',
        protocols: ['http', 'https', 'mailto'],
        validate: isSafeLinkUrl,
        isAllowedUri: (url) => isSafeLinkUrl(url),
        HTMLAttributes: {
          target: '_blank',
          rel: 'noopener noreferrer',
        },
      },
      underline: {},
    }),
    TextStyle,
    Color,
    FontFamily,
    FontSize,
    LineHeight,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Superscript,
    Subscript,
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    BlockIndentExtension,
  ];
}

export function createEmptyTextDocJson(initialText = ''): Record<string, unknown> {
  return {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: initialText ? [{ type: 'text', text: initialText }] : [],
      },
    ],
  };
}

export function createTableDocJson(rows = 3, cols = 3): Record<string, unknown> {
  const safeRows = Math.max(1, Math.min(12, rows));
  const safeCols = Math.max(1, Math.min(10, cols));
  const tableRows = Array.from({ length: safeRows }, (_, rIdx) => ({
    type: 'tableRow',
    content: Array.from({ length: safeCols }, (__, cIdx) => ({
      type: rIdx === 0 ? 'tableHeader' : 'tableCell',
      content: [
        {
          type: 'paragraph',
          content:
            rIdx === 0 ? [{ type: 'text', text: `Col ${cIdx + 1}` }] : [],
        },
      ],
    })),
  }));

  return {
    type: 'doc',
    content: [
      {
        type: 'table',
        content: tableRows,
      },
      {
        type: 'paragraph',
      },
    ],
  };
}

export function extractPlainTextFromJson(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const obj = node as Record<string, unknown>;
  if (typeof obj.text === 'string') return obj.text;
  const content = Array.isArray(obj.content) ? obj.content : [];
  if (content.length === 0) return '';

  const type = typeof obj.type === 'string' ? obj.type : '';
  const joiner =
    type === 'doc' ||
    type === 'bulletList' ||
    type === 'orderedList' ||
    type === 'table' ||
    type === 'tableRow'
      ? type === 'tableRow'
        ? '\t'
        : '\n'
      : '';
  return content.map(extractPlainTextFromJson).join(joiner).trim();
}
