import { BadRequestException } from '@nestjs/common';
import * as zlib from 'zlib';

export interface PdfExtractionResult {
  text: string;
  pagesEstimate: number;
}

const MAX_PDF_BYTES = 5 * 1024 * 1024;

function decodePdfLiteralString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = raw[i + 1];
    if (!next) break;
    i += 1;
    switch (next) {
      case 'n':
        out += '\n';
        break;
      case 'r':
        out += ' ';
        break;
      case 't':
        out += ' ';
        break;
      case 'b':
      case 'f':
        break;
      case '(':
      case ')':
      case '\\':
        out += next;
        break;
      default: {
        if (/[0-7]/.test(next)) {
          const oct = next + (raw[i + 1] && /[0-7]/.test(raw[i + 1]) ? raw[i + 1] : '') +
            (raw[i + 2] && /[0-7]/.test(raw[i + 2]) ? raw[i + 2] : '');
          i += oct.length - 1;
          const code = parseInt(oct, 8);
          if (code >= 32) {
            out += String.fromCharCode(code);
          }
        } else {
          out += next;
        }
      }
    }
  }
  return out;
}

function decodePdfHexString(hex: string): string {
  const cleaned = hex.replace(/[^0-9A-Fa-f]/g, '');
  if (!cleaned) return '';
  const padded = cleaned.length % 2 === 1 ? `${cleaned}0` : cleaned;
  const bytes = Buffer.from(padded, 'hex');
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    // UTF-16BE
    let result = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      const code = (bytes[i] << 8) | bytes[i + 1];
      if (code >= 32 || code === 10) {
        result += String.fromCharCode(code);
      }
    }
    return result;
  }
  return bytes.toString('utf8').replace(/[\x00-\x08\x0B-\x1F\x7F]/g, ' ');
}

function extractTextOperatorsFromStream(content: string): string[] {
  const chunks: string[] = [];

  // Handle TJ arrays like [(Hello ) -20 (World)] TJ without backtracking nesting
  const tjArrayRegex = /\[([^\[\]]*)\]\s*TJ/g;
  let arrMatch: RegExpExecArray | null;
  while ((arrMatch = tjArrayRegex.exec(content)) !== null) {
    const inner = arrMatch[1];
    let line = '';
    const tokenRegex = /\(((?:\\[\s\S]|[^\\()])*)\)|<([0-9A-Fa-f\s]+)>/g;
    let tok: RegExpExecArray | null;
    while ((tok = tokenRegex.exec(inner)) !== null) {
      if (tok[1] !== undefined) {
        line += decodePdfLiteralString(tok[1]);
      } else if (tok[2] !== undefined) {
        line += decodePdfHexString(tok[2]);
      }
    }
    if (line.trim()) chunks.push(line.trim());
  }

  // Handle simple (text) Tj or ' or "
  const tjSingleRegex = /\(((?:\\.|[^\\()])*)\)\s*(?:Tj|'|")/g;
  let singleMatch: RegExpExecArray | null;
  while ((singleMatch = tjSingleRegex.exec(content)) !== null) {
    const decoded = decodePdfLiteralString(singleMatch[1]).trim();
    if (decoded) chunks.push(decoded);
  }

  // Handle <hex> Tj
  const hexSingleRegex = /<([0-9A-Fa-f\s]{2,})>\s*Tj/g;
  let hexMatch: RegExpExecArray | null;
  while ((hexMatch = hexSingleRegex.exec(content)) !== null) {
    const decoded = decodePdfHexString(hexMatch[1]).trim();
    if (decoded) chunks.push(decoded);
  }

  return chunks;
}

export function extractTextFromPdfBuffer(buffer: Buffer, fileName = 'document.pdf'): PdfExtractionResult {
  if (!buffer || buffer.length === 0) {
    throw new BadRequestException('Uploaded PDF file is empty.');
  }
  if (buffer.length > MAX_PDF_BYTES) {
    throw new BadRequestException('Uploaded PDF exceeds maximum allowed size of 5 MB.');
  }

  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    throw new BadRequestException(`File "${fileName}" is not a valid PDF document.`);
  }

  const latin = buffer.toString('latin1');
  const pageMatches = latin.match(/\/Type\s*\/Page\b/g);
  const pagesEstimate = pageMatches ? pageMatches.length : 1;

  const collected: string[] = [];
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let streamCount = 0;

  while ((match = streamRegex.exec(latin)) !== null && streamCount < 500) {
    streamCount += 1;
    const rawStream = Buffer.from(match[1], 'latin1');
    const candidates: Buffer[] = [rawStream];

    try {
      candidates.unshift(zlib.inflateSync(rawStream, { maxOutputLength: 2 * 1024 * 1024 }));
    } catch {
      try {
        candidates.unshift(zlib.inflateRawSync(rawStream, { maxOutputLength: 2 * 1024 * 1024 }));
      } catch {
        // Stream may be uncompressed text or image stream; ignore decompression error
      }
    }

    for (const candidate of candidates) {
      const asText = candidate.toString('latin1');
      if (asText.includes('Tj') || asText.includes('TJ')) {
        const extracted = extractTextOperatorsFromStream(asText);
        if (extracted.length > 0) {
          collected.push(...extracted);
          break;
        }
      }
    }
  }

  if (collected.length === 0) {
    // Fallback for plain PDFs where text operators appear directly
    collected.push(...extractTextOperatorsFromStream(latin));
  }

  const merged = collected
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (merged.length < 10) {
    throw new BadRequestException(
      'Could not extract readable text from this PDF (it may be scanned images or encrypted). Please provide a searchable text PDF or enter the text summary directly.',
    );
  }

  return {
    text: merged.slice(0, 30000),
    pagesEstimate,
  };
}
