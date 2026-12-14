import DOMPurify from 'dompurify';
import ExcelJS from 'exceljs';
import mammoth from 'mammoth';
import { getFileExtension, inferMimeType, readBlobWithProgress } from '../storage/assetManager';

export type DocumentKind = 'pdf' | 'docx' | 'doc' | 'xlsx' | 'xls' | 'ppt' | 'other';

export interface ParsedWordPreview {
  sanitizedHtml: string;
  plainText: string;
  warnings: string[];
}

export interface ParsedExcelSheet {
  name: string;
  rows: string[][];
}

export interface ParsedExcelPreview {
  sheets: ParsedExcelSheet[];
}

export function classifyDocumentFile(file: Pick<File, 'name' | 'type'>): DocumentKind {
  const ext = getFileExtension(file.name);
  const mime = inferMimeType(file).toLowerCase();

  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (
    ext === 'docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (ext === 'doc' || mime === 'application/msword') return 'doc';
  if (
    ext === 'xlsx' ||
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    return 'xlsx';
  }
  if (ext === 'xls' || mime === 'application/vnd.ms-excel') return 'xls';
  if (
    ext === 'ppt' ||
    ext === 'pptx' ||
    ext === 'odp' ||
    mime.includes('presentation') ||
    mime.includes('powerpoint')
  ) {
    return 'ppt';
  }
  return 'other';
}

function hasZipSignature(buffer: ArrayBuffer): boolean {
  const view = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
  return view.length >= 4 && view[0] === 0x50 && view[1] === 0x4b;
}

export async function parseWordDocx(
  blob: Blob,
  fileName: string,
  onProgress?: (percent: number) => void,
): Promise<ParsedWordPreview> {
  if (blob.size <= 0) {
    throw new Error(`“${fileName}” is empty and cannot be previewed.`);
  }

  const buffer = await readBlobWithProgress(blob, onProgress);
  if (!hasZipSignature(buffer)) {
    throw new Error(
      `“${fileName}” does not appear to be a valid .docx Word document (damaged or older binary .doc format). Save it as .docx or PDF and try again.`,
    );
  }

  try {
    const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
    const sanitizedHtml = DOMPurify.sanitize(result.value, {
      ALLOWED_TAGS: [
        'p',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'strong',
        'b',
        'em',
        'i',
        'u',
        's',
        'del',
        'sup',
        'sub',
        'ul',
        'ol',
        'li',
        'blockquote',
        'pre',
        'code',
        'table',
        'thead',
        'tbody',
        'tr',
        'th',
        'td',
        'br',
        'hr',
        'a',
        'img',
      ],
      ALLOWED_ATTR: ['href', 'src', 'alt', 'colspan', 'rowspan'],
      ALLOW_DATA_ATTR: false,
    });

    // Extract plain text cleanly for insertion into TipTap / search
    const tmp = document.createElement('div');
    tmp.innerHTML = sanitizedHtml;
    const plainText = (tmp.textContent || tmp.innerText || '').trim();

    return {
      sanitizedHtml,
      plainText,
      warnings: result.messages.map((m) => m.message),
    };
  } catch {
    throw new Error(
      `Could not read “${fileName}”. The Word document may be damaged, encrypted, or use an unsupported format.`,
    );
  }
}

function formatExcelCellValue(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  if (val instanceof Date) {
    return val.toLocaleDateString();
  }
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text ?? '').join('');
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return formatExcelCellValue(val.result as ExcelJS.CellValue);
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text;
    }
    if ('hyperlink' in val && typeof val.hyperlink === 'string') {
      return val.hyperlink;
    }
    if ('error' in val) {
      return String(val.error);
    }
  }
  return String(val);
}

export async function parseExcelWorkbook(
  blob: Blob,
  fileName: string,
  onProgress?: (percent: number) => void,
): Promise<ParsedExcelPreview> {
  if (blob.size <= 0) {
    throw new Error(`“${fileName}” is empty and cannot be opened.`);
  }

  const buffer = await readBlobWithProgress(blob, onProgress);
  if (!hasZipSignature(buffer)) {
    throw new Error(
      `“${fileName}” does not appear to be a valid .xlsx workbook (older .xls binary files must be re-saved as .xlsx first).`,
    );
  }

  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);

    const sheets: ParsedExcelSheet[] = [];
    workbook.eachSheet((worksheet) => {
      const rawRows: string[][] = [];
      let maxCol = 0;

      worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
        // Guard against wildly huge sparse sheets blocking UI
        if (rowNumber > 200) return;
        const vals: string[] = [];
        const limit = Math.min(40, Math.max(row.cellCount, 1));
        for (let c = 1; c <= limit; c++) {
          const text = formatExcelCellValue(row.getCell(c).value);
          vals.push(text);
          if (text.length > 0) maxCol = Math.max(maxCol, c);
        }
        while (rawRows.length < rowNumber - 1) {
          rawRows.push([]);
        }
        rawRows.push(vals);
      });

      const effectiveCols = Math.max(1, maxCol);
      const normalized = rawRows
        .map((r) => {
          const slice = r.slice(0, effectiveCols);
          while (slice.length < effectiveCols) slice.push('');
          return slice;
        });

      // Trim trailing completely empty rows
      while (normalized.length > 0 && normalized[normalized.length - 1].every((c) => c === '')) {
        normalized.pop();
      }

      sheets.push({
        name: worksheet.name || `Sheet ${sheets.length + 1}`,
        rows: normalized.length > 0 ? normalized : [['']],
      });
    });

    if (sheets.length === 0) {
      throw new Error(`“${fileName}” contains no readable worksheets.`);
    }

    return { sheets };
  } catch (err) {
    if (err instanceof Error && err.message.includes('worksheets')) throw err;
    throw new Error(
      `Could not parse “${fileName}”. The spreadsheet may be damaged, encrypted, or saved in an unsupported format.`,
    );
  }
}

export function buildTipTapTableDocFromCells(rows: string[][]): Record<string, unknown> {
  const safeRows = rows.length > 0 ? rows : [['']];
  const colCount = Math.max(1, ...safeRows.map((r) => r.length));

  const tableRows = safeRows.map((row, rIdx) => ({
    type: 'tableRow',
    content: Array.from({ length: colCount }, (_, cIdx) => {
      const text = row[cIdx] ?? '';
      return {
        type: rIdx === 0 ? 'tableHeader' : 'tableCell',
        content: [
          {
            type: 'paragraph',
            content: text.length > 0 ? [{ type: 'text', text }] : [],
          },
        ],
      };
    }),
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
