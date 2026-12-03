import { inflateSync, unzlibSync } from 'fflate';

import { CAPTURE_LIMITS } from '@/capture/limits';
import { CaptureError } from '@/capture/types';

export type PdfImage = {
  bytes: Uint8Array;
  rotation: 0 | 90 | 180 | 270;
};

export type PdfExtraction = {
  pageCount: number;
  text: string;
  images: PdfImage[];
};

type PdfStream = {
  dict: string;
  data: Uint8Array;
  dataStart: number;
  dataEnd: number;
};

export function extractPdf(bytes: Uint8Array): PdfExtraction {
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) {
    throw new CaptureError('This file is not a readable PDF.', 'unreadable');
  }

  const streams = readStreams(bytes);
  if (hasEncryption(bytes, streams)) {
    throw new CaptureError('This PDF is password-protected. Remove the password and try again.', 'password-protected');
  }

  const pageCount = countPages(bytes, streams);
  if (pageCount > CAPTURE_LIMITS.maxPages) {
    throw new CaptureError(`This PDF has more than ${CAPTURE_LIMITS.maxPages} pages.`, 'too-large');
  }

  const textParts: string[] = [];
  const images: PdfImage[] = [];
  for (const stream of streams) {
    if (isObjectStream(stream.dict)) {
      continue;
    }
    if (isImage(stream.dict)) {
      if (hasFilter(stream.dict, 'DCTDecode') && stream.data[0] === 0xff && stream.data[1] === 0xd8) {
        images.push({ bytes: stream.data, rotation: readRotation(stream.dict) });
      }
      continue;
    }
    const decoded = decodedStream(stream);
    if (!decoded) {
      continue;
    }
    const text = extractPdfOperators(decodeLatin1(decoded)).trim();
    if (text) {
      textParts.push(text);
    }
  }

  if (images.length > CAPTURE_LIMITS.maxPages) {
    throw new CaptureError(`This PDF has more than ${CAPTURE_LIMITS.maxPages} images.`, 'too-large');
  }

  const text = textParts.join('\n\n');
  if (text.length > CAPTURE_LIMITS.maxCharacters) {
    throw new CaptureError('This document is too long to store.', 'too-large');
  }
  if (!text && images.length === 0) {
    throw new CaptureError(
      'This PDF has no readable text. If it is a scan in an unsupported image format, take a photo of the page or paste the text.',
      'unreadable',
    );
  }
  return { pageCount, text, images };
}

export function extractPdfOperators(content: string): string {
  let index = 0;
  const length = content.length;
  const numbers: number[] = [];
  let text = '';

  const skipWhitespace = () => {
    while (index < length) {
      const current = content.charAt(index);
      if (current === '%') {
        while (index < length && content.charAt(index) !== '\n') {
          index += 1;
        }
        continue;
      }
      if (current === ' ' || current === '\n' || current === '\r' || current === '\t' || current === '\f') {
        index += 1;
        continue;
      }
      break;
    }
  };

  const readLiteral = (): string => {
    index += 1;
    let raw = '';
    let depth = 1;
    while (index < length && depth > 0) {
      const current = content.charAt(index);
      if (current === '\\') {
        const next = content.charAt(index + 1);
        if (!next) {
          break;
        }
        if (next === 'n') raw += '\n';
        else if (next === 'r') raw += '\r';
        else if (next === 't') raw += '\t';
        else if (next === 'b') raw += '\b';
        else if (next === 'f') raw += '\f';
        else if (next === '(' || next === ')' || next === '\\') raw += next;
        else if (next >= '0' && next <= '7') {
          let octal = '';
          let offset = 1;
          while (offset <= 3) {
            const digit = content.charAt(index + offset);
            if (digit < '0' || digit > '7') {
              break;
            }
            octal += digit;
            offset += 1;
          }
          raw += String.fromCharCode(Number.parseInt(octal, 8));
          index += offset;
          continue;
        } else if (next === '\n' || next === '\r') {
          index += 2;
          if (next === '\r' && content.charAt(index) === '\n') {
            index += 1;
          }
          continue;
        } else raw += next;
        index += 2;
        continue;
      }
      if (current === '(') {
        depth += 1;
        raw += current;
        index += 1;
        continue;
      }
      if (current === ')') {
        depth -= 1;
        if (depth === 0) {
          index += 1;
          break;
        }
        raw += current;
        index += 1;
        continue;
      }
      raw += current;
      index += 1;
    }
    return decodePdfText(raw);
  };

  const readHex = (): string => {
    index += 1;
    let hex = '';
    while (index < length && content.charAt(index) !== '>') {
      const current = content.charAt(index);
      if (current !== ' ' && current !== '\n' && current !== '\r' && current !== '\t') {
        hex += current;
      }
      index += 1;
    }
    if (content.charAt(index) === '>') {
      index += 1;
    }
    if (hex.length % 2 === 1) {
      hex += '0';
    }
    const data = new Uint8Array(hex.length / 2);
    for (let pair = 0; pair < data.length; pair += 1) {
      data[pair] = Number.parseInt(hex.slice(pair * 2, pair * 2 + 2), 16);
    }
    return decodePdfBytes(data);
  };

  const readArrayText = (): string => {
    index += 1;
    let combined = '';
    while (index < length) {
      const before = index;
      skipWhitespace();
      if (content.charAt(index) === ']') {
        index += 1;
        break;
      }
      const current = content.charAt(index);
      if (current === '(') {
        combined += readLiteral();
        continue;
      }
      if (current === '<') {
        combined += readHex();
        continue;
      }
      readToken();
      if (index === before) {
        index += 1;
      }
    }
    return combined;
  };

  const readToken = (): string => {
    skipWhitespace();
    const current = content.charAt(index);
    if (current === "'" || current === '"') {
      index += 1;
      return current;
    }
    if (current === '-' || current === '+' || current === '.' || (current >= '0' && current <= '9')) {
      const start = index;
      index += 1;
      while (index < length && /[0-9.]/.test(content.charAt(index))) {
        index += 1;
      }
      return content.slice(start, index);
    }
    const start = index;
    while (index < length && /[A-Za-z*]/.test(content.charAt(index))) {
      index += 1;
    }
    if (index === start && index < length) {
      index += 1;
    }
    return content.slice(start, index);
  };

  const appendShown = (value: string, operator: string) => {
    if (operator === "'" || operator === '"') {
      text += '\n';
    }
    text += value;
  };

  while (index < length) {
    const before = index;
    skipWhitespace();
    if (index >= length) {
      break;
    }
    const current = content.charAt(index);
    if (current === '(') {
      const value = readLiteral();
      skipWhitespace();
      const operator = readToken();
      if (operator === 'Tj' || operator === "'" || operator === '"') {
        appendShown(value, operator);
      }
      numbers.length = 0;
      continue;
    }
    if (current === '<' && content.charAt(index + 1) === '<') {
      index += 2;
      let depth = 1;
      while (index < length && depth > 0) {
        if (content.charAt(index) === '<' && content.charAt(index + 1) === '<') {
          depth += 1;
          index += 2;
          continue;
        }
        if (content.charAt(index) === '>' && content.charAt(index + 1) === '>') {
          depth -= 1;
          index += 2;
          continue;
        }
        index += 1;
      }
      continue;
    }
    if (current === '<') {
      const value = readHex();
      skipWhitespace();
      const operator = readToken();
      if (operator === 'Tj' || operator === "'" || operator === '"') {
        appendShown(value, operator);
      }
      numbers.length = 0;
      continue;
    }
    if (current === '[') {
      const value = readArrayText();
      skipWhitespace();
      const operator = readToken();
      if (operator === 'TJ') {
        text += value;
      }
      numbers.length = 0;
      continue;
    }
    if (current === '/') {
      index += 1;
      while (index < length && /[A-Za-z0-9]/.test(content.charAt(index))) {
        index += 1;
      }
      continue;
    }
    const token = readToken();
    if (token === 'T*') {
      text += '\n';
      numbers.length = 0;
    } else if (token === 'Td' || token === 'TD' || token === 'Tm') {
      const ty = numbers.length > 0 ? numbers[numbers.length - 1] : 0;
      if (ty !== 0) {
        text += '\n';
      }
      numbers.length = 0;
    } else if (token && /^-?[0-9]/.test(token)) {
      const value = Number(token);
      if (Number.isFinite(value)) {
        numbers.push(value);
      }
    }
    if (index === before) {
      index += 1;
    }
  }

  return text;
}

function readStreams(bytes: Uint8Array): PdfStream[] {
  const streams: PdfStream[] = [];
  let cursor = 0;
  while (cursor < bytes.length) {
    const at = findStreamKeyword(bytes, cursor);
    if (at < 0) {
      break;
    }
    const dict = dictionaryBefore(bytes, at);
    const dataStart = skipEol(bytes, at + 'stream'.length);
    const length = directLength(dict);
    let dataEnd = -1;
    if (length != null && dataStart + length <= bytes.length) {
      dataEnd = dataStart + length;
    } else if (hasFilter(dict, 'DCTDecode')) {
      const eoi = findJpegEnd(bytes, dataStart);
      if (eoi > dataStart) {
        dataEnd = eoi;
      }
    }
    if (dataEnd < dataStart) {
      const marker = findAscii(bytes, 'endstream', dataStart);
      dataEnd = marker > dataStart ? marker : -1;
    }
    if (dataEnd < dataStart) {
      break;
    }
    streams.push({
      dict,
      data: bytes.subarray(dataStart, dataEnd),
      dataStart,
      dataEnd,
    });
    const endAt = findAscii(bytes, 'endstream', dataEnd);
    cursor = endAt >= dataEnd ? endAt + 'endstream'.length : dataEnd + 1;
  }
  return streams;
}

function hasEncryption(bytes: Uint8Array, streams: PdfStream[]): boolean {
  if (hasName(blankStreams(bytes, streams), '/Encrypt')) {
    return true;
  }
  for (const stream of streams) {
    if (!isObjectStream(stream.dict) || !hasFilter(stream.dict, 'FlateDecode')) {
      continue;
    }
    try {
      if (hasName(inflatePdf(stream.data), '/Encrypt')) {
        return true;
      }
    } catch {
      continue;
    }
  }
  return false;
}

function countPages(bytes: Uint8Array, streams: PdfStream[]): number {
  let count = countPageTokens(blankStreams(bytes, streams));
  for (const stream of streams) {
    if (!isObjectStream(stream.dict) || !hasFilter(stream.dict, 'FlateDecode')) {
      continue;
    }
    try {
      count += countPageTokens(inflatePdf(stream.data));
    } catch {
      continue;
    }
  }
  return count;
}

function decodedStream(stream: PdfStream): Uint8Array | null {
  if (!hasFilter(stream.dict, 'FlateDecode')) {
    return stream.data;
  }
  try {
    return inflatePdf(stream.data);
  } catch {
    return null;
  }
}

function inflatePdf(data: Uint8Array): Uint8Array {
  try {
    return unzlibSync(data);
  } catch {
    return inflateSync(data);
  }
}

function blankStreams(bytes: Uint8Array, streams: PdfStream[]): Uint8Array {
  const copy = bytes.slice();
  for (const stream of streams) {
    copy.fill(0x20, stream.dataStart, stream.dataEnd);
  }
  return copy;
}

function hasName(bytes: Uint8Array, name: string): boolean {
  const needle = encodeAscii(name);
  for (let index = 0; index <= bytes.length - needle.length; index += 1) {
    if (!matches(bytes, index, needle)) {
      continue;
    }
    const previous = index === 0 ? 0 : (bytes[index - 1] ?? 0);
    if (isNameChar(previous)) {
      continue;
    }
    const next = bytes[index + needle.length];
    if (next != null && isNameChar(next)) {
      continue;
    }
    return true;
  }
  return false;
}

function countPageTokens(bytes: Uint8Array): number {
  const typeName = encodeAscii('/Type');
  const pageName = encodeAscii('/Page');
  let count = 0;
  for (let index = 0; index <= bytes.length - typeName.length; index += 1) {
    if (!matches(bytes, index, typeName)) {
      continue;
    }
    let cursor = index + typeName.length;
    while (cursor < bytes.length && isWhitespace(bytes[cursor] ?? 0)) {
      cursor += 1;
    }
    if (!matches(bytes, cursor, pageName)) {
      continue;
    }
    const next = bytes[cursor + pageName.length];
    if (next != null && isNameChar(next)) {
      continue;
    }
    count += 1;
  }
  return count;
}

function findStreamKeyword(bytes: Uint8Array, from: number): number {
  const needle = encodeAscii('stream');
  for (let index = from; index <= bytes.length - needle.length; index += 1) {
    if (!matches(bytes, index, needle)) {
      continue;
    }
    if (index >= 3 && bytes[index - 3] === 101 && bytes[index - 2] === 110 && bytes[index - 1] === 100) {
      continue;
    }
    const previous = index === 0 ? 0 : (bytes[index - 1] ?? 0);
    if (previous !== 0x0a && previous !== 0x0d && previous !== 0x20 && previous !== 0x3e) {
      continue;
    }
    return index;
  }
  return -1;
}

function dictionaryBefore(bytes: Uint8Array, streamAt: number): string {
  let end = streamAt;
  while (end > 0 && isWhitespace(bytes[end - 1] ?? 0)) {
    end -= 1;
  }
  if (end < 2 || bytes[end - 1] !== 0x3e || bytes[end - 2] !== 0x3e) {
    return '';
  }
  const start = Math.max(0, end - 8000);
  let index = end - 1;
  let depth = 0;
  while (index > start) {
    const current = bytes[index] ?? 0;
    const previous = bytes[index - 1] ?? 0;
    if (current === 0x3e && previous === 0x3e) {
      depth += 1;
      index -= 2;
      continue;
    }
    if (current === 0x3c && previous === 0x3c) {
      depth -= 1;
      if (depth === 0) {
        return decodeLatin1(bytes.subarray(index - 1, end));
      }
      index -= 2;
      continue;
    }
    index -= 1;
  }
  return '';
}

function directLength(dict: string): number | null {
  const match = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dict);
  if (!match?.[1]) {
    return null;
  }
  const length = Number(match[1]);
  return Number.isFinite(length) ? length : null;
}

function readRotation(dict: string): 0 | 90 | 180 | 270 {
  const match = /\/Rotate\s+(90|180|270|0)/.exec(dict);
  const value = Number(match?.[1] ?? 0);
  if (value === 90 || value === 180 || value === 270) {
    return value;
  }
  return 0;
}

function hasFilter(dict: string, filter: string): boolean {
  return dict.includes(`/${filter}`);
}

function isImage(dict: string): boolean {
  return /\/Subtype\s*\/Image\b/.test(dict);
}

function isObjectStream(dict: string): boolean {
  return /\/Type\s*\/ObjStm\b/.test(dict);
}

function findJpegEnd(bytes: Uint8Array, from: number): number {
  for (let index = from; index < bytes.length - 1; index += 1) {
    if (bytes[index] === 0xff && bytes[index + 1] === 0xd9) {
      return index + 2;
    }
  }
  return -1;
}

function findAscii(bytes: Uint8Array, needle: string, from: number): number {
  const encoded = encodeAscii(needle);
  for (let index = from; index <= bytes.length - encoded.length; index += 1) {
    if (matches(bytes, index, encoded)) {
      return index;
    }
  }
  return -1;
}

function skipEol(bytes: Uint8Array, index: number): number {
  if (bytes[index] === 0x0d && bytes[index + 1] === 0x0a) {
    return index + 2;
  }
  if (bytes[index] === 0x0a || bytes[index] === 0x0d) {
    return index + 1;
  }
  return index;
}

function decodePdfText(value: string): string {
  const bytes = new Uint8Array(value.length);
  for (let index = 0; index < value.length; index += 1) {
    bytes[index] = value.charCodeAt(index) & 0xff;
  }
  return decodePdfBytes(bytes);
}

function decodePdfBytes(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let text = '';
    for (let index = 2; index + 1 < bytes.length; index += 2) {
      text += String.fromCharCode(((bytes[index] ?? 0) << 8) | (bytes[index + 1] ?? 0));
    }
    return text;
  }
  return decodeLatin1(bytes);
}

function decodeLatin1(bytes: Uint8Array): string {
  return new TextDecoder('latin1').decode(bytes);
}

function encodeAscii(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function matches(bytes: Uint8Array, index: number, needle: Uint8Array): boolean {
  for (let offset = 0; offset < needle.length; offset += 1) {
    if (bytes[index + offset] !== needle[offset]) {
      return false;
    }
  }
  return true;
}

function isWhitespace(byte: number): boolean {
  return byte === 0x00 || byte === 0x09 || byte === 0x0a || byte === 0x0c || byte === 0x0d || byte === 0x20;
}

function isNameChar(byte: number): boolean {
  return (byte >= 65 && byte <= 90) || (byte >= 97 && byte <= 122) || (byte >= 48 && byte <= 57);
}
