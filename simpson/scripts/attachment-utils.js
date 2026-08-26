const AdmZip = require('adm-zip');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { XMLValidator } = require('fast-xml-parser');
const YAML = require('yaml');
const {
  GENERIC_MIME_TYPE,
  LIMITS,
  SUPPORTED_EXTENSIONS,
  getExtension,
  isAllowedMimeType,
  isSupportedExtension,
  isTextExtension
} = require('./attachment-policy');

const MAX_ATTACHMENT_COUNT = LIMITS.count;
const MAX_ATTACHMENT_BYTES = LIMITS.fileBytes;
const MAX_TOTAL_ATTACHMENT_BYTES = LIMITS.totalBytes;
const MAX_ARCHIVE_FILES = LIMITS.archiveFiles;
const MAX_ARCHIVE_RATIO = 100;
const MAX_PROCESSING_MS = 15_000;
const MAX_EVTX_EVENTS = 2000;
const MAX_EVTX_OUTPUT_BYTES = 2 * 1024 * 1024;

function getBase64ByteLength(value) {
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  return Math.floor(value.length * 3 / 4) - padding;
}

function cleanDisplayName(value, fallback) {
  return String(value || fallback)
    .replaceAll(/[\u0000-\u001f\u007f]/g, '')
    .slice(0, 180) || fallback;
}

function assertSupportedExtension(displayName) {
  const extension = getExtension(displayName);
  if (!isSupportedExtension(extension)) {
    throw new Error(`${displayName} has an unsupported file type.`);
  }
  return extension;
}

function assertMimeType(displayName, extension, mimeType) {
  if (!isAllowedMimeType(extension, mimeType)) {
    throw new Error(`${displayName} has a MIME type that does not match its file extension.`);
  }
}

function decodeUtf8(buffer, displayName) {
  if (buffer.includes(0)) {
    throw new Error(`${displayName} contains binary data and is not a supported UTF-8 text file.`);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new Error(`${displayName} is not valid UTF-8 text. Convert it to UTF-8 and try again.`);
  }
}

function validateStructuredText(text, extension, displayName) {
  if (extension === '.json') {
    try {
      JSON.parse(text);
    } catch (error) {
      throw new Error(`${displayName} contains malformed JSON: ${error.message}`);
    }
  }

  if (extension === '.jsonl') {
    const lines = text.split(/\r?\n/).filter((line) => line.trim());
    if (lines.length === 0) throw new Error(`${displayName} does not contain any JSONL records.`);
    lines.forEach((line, index) => {
      try {
        JSON.parse(line);
      } catch (error) {
        throw new Error(`${displayName} contains malformed JSONL on line ${index + 1}: ${error.message}`);
      }
    });
  }

  if (extension === '.xml') {
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) {
      throw new Error(`${displayName} contains a prohibited XML document type or entity declaration.`);
    }
    const result = XMLValidator.validate(text, { allowBooleanAttributes: false });
    if (result !== true) {
      throw new Error(`${displayName} contains malformed XML: ${result.err?.msg || 'validation failed'}`);
    }
  }

  if (extension === '.yaml' || extension === '.yml') {
    const document = YAML.parseDocument(text, {
      schema: 'core',
      uniqueKeys: true,
      prettyErrors: false
    });
    if (document.errors.length > 0) {
      throw new Error(`${displayName} contains malformed YAML: ${document.errors[0].message}`);
    }
    if (document.warnings.length > 0) {
      throw new Error(`${displayName} contains unsupported YAML tags or features: ${document.warnings[0].message}`);
    }
    try {
      document.toJS({ maxAliasCount: 0 });
    } catch (error) {
      throw new Error(`${displayName} contains unsafe YAML aliases: ${error.message}`);
    }
  }
}

function hasSignature(buffer, extension) {
  if (extension === '.png') {
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (extension === '.jpg' || extension === '.jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (extension === '.webp') {
    return buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  if (extension === '.zip') {
    const signature = buffer.subarray(0, 4).toString('hex');
    return signature === '504b0304' || signature === '504b0506' || signature === '504b0708';
  }
  if (extension === '.evtx') {
    return buffer.length >= 4096 && buffer.subarray(0, 8).equals(Buffer.from('ElfFile\0', 'binary'));
  }
  return true;
}

function validateDiagnosticBuffer(buffer, displayName, mimeType) {
  const extension = assertSupportedExtension(displayName);
  assertMimeType(displayName, extension, mimeType);

  if (!hasSignature(buffer, extension)) {
    throw new Error(`${displayName} does not have a valid ${extension.slice(1).toUpperCase()} file signature.`);
  }

  if (isTextExtension(extension)) {
    const text = decodeUtf8(buffer, displayName);
    validateStructuredText(text, extension, displayName);
  }

  return extension;
}

function normalizeAttachments(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('Attachments must be an array.');
  if (value.length > MAX_ATTACHMENT_COUNT) {
    throw new Error(`A maximum of ${MAX_ATTACHMENT_COUNT} files can be attached.`);
  }

  let totalBytes = 0;
  return value.map((attachment, index) => {
    if (!attachment || attachment.type !== 'blob') {
      throw new Error(`Attachment ${index + 1} has an unsupported format.`);
    }
    const data = String(attachment.data || '');
    const mimeType = String(attachment.mimeType || GENERIC_MIME_TYPE).trim().toLowerCase();
    const displayName = cleanDisplayName(attachment.displayName, `attachment-${index + 1}`);

    assertSupportedExtension(displayName);
    if (!data || !/^[A-Za-z0-9+/]*={0,2}$/.test(data) || data.length % 4 !== 0) {
      throw new Error(`${displayName} is not valid base64 content.`);
    }
    if (!/^[\w.+-]+\/[\w.+-]+$/.test(mimeType) || mimeType.length > 127) {
      throw new Error(`${displayName} has an invalid MIME type.`);
    }

    const bytes = getBase64ByteLength(data);
    if (bytes > MAX_ATTACHMENT_BYTES) throw new Error(`${displayName} exceeds the 5 MB limit.`);
    totalBytes += bytes;
    if (totalBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
      throw new Error('Attachments exceed the 10 MB total limit.');
    }

    return { type: 'blob', data, mimeType, displayName };
  });
}

function safeArchiveEntryName(entryName, archiveName) {
  const normalized = String(entryName).replaceAll('\\', '/');
  const parts = normalized.split('/').filter(Boolean);
  if (
    !normalized ||
    normalized.startsWith('/') ||
    /^[a-z]:/i.test(normalized) ||
    parts.includes('..') ||
    parts.some((part) => part.includes('\u0000'))
  ) {
    throw new Error(`${archiveName} contains an unsafe path: ${entryName}`);
  }
  return parts.join('/');
}

function defaultEvtxParser({ filePath, maxEvents, maxOutputBytes, timeoutMs }) {
  if (process.platform !== 'win32') {
    throw new Error('EVTX parsing is unavailable on this platform. Convert the log to JSON or XML first.');
  }

  const scriptPath = path.join(__dirname, 'scripts', 'convert-evtx.ps1');
  const result = spawnSync('powershell.exe', [
    '-NoLogo',
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy', 'Bypass',
    '-File', scriptPath,
    '-EventLogPath', filePath,
    '-MaxEvents', String(maxEvents)
  ], {
    encoding: 'utf8',
    maxBuffer: maxOutputBytes,
    timeout: timeoutMs,
    windowsHide: true
  });

  if (result.error?.code === 'ETIMEDOUT') {
    throw new Error('EVTX parsing exceeded the processing time limit.');
  }
  if (result.error) throw new Error(`EVTX parsing is unavailable: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`EVTX parsing failed: ${(result.stderr || 'the event log is corrupt').trim()}`);
  }
  return result.stdout;
}

function convertEvtx(buffer, displayName, tempDirectory, evtxParser) {
  const sourcePath = path.join(tempDirectory, `source-${Date.now()}-${Math.random().toString(16).slice(2)}.evtx`);
  fs.writeFileSync(sourcePath, buffer, { flag: 'wx' });

  let parsed;
  try {
    parsed = evtxParser({
      filePath: sourcePath,
      maxEvents: MAX_EVTX_EVENTS,
      maxOutputBytes: MAX_EVTX_OUTPUT_BYTES,
      timeoutMs: MAX_PROCESSING_MS
    });
  } finally {
    fs.rmSync(sourcePath, { force: true });
  }

  const output = Buffer.isBuffer(parsed)
    ? parsed
    : Buffer.from(typeof parsed === 'string' ? parsed : JSON.stringify(parsed), 'utf8');
  if (output.length === 0 || output.length > MAX_EVTX_OUTPUT_BYTES) {
    throw new Error(`${displayName} produced an invalid or oversized EVTX conversion.`);
  }
  const text = decodeUtf8(output, `${displayName} conversion`);
  try {
    JSON.parse(text);
  } catch (error) {
    throw new Error(`${displayName} produced malformed EVTX JSON: ${error.message}`);
  }

  return {
    buffer: output,
    displayName: `${displayName}.json`
  };
}

function materializeAttachments(attachments, requestId, options = {}) {
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), `ado-agent-${requestId}-`));
  const files = [];
  const startedAt = Date.now();
  const evtxParser = options.evtxParser || defaultEvtxParser;
  let extractedBytes = 0;
  let extractedFiles = 0;

  const assertWithinDeadline = () => {
    if (Date.now() - startedAt > MAX_PROCESSING_MS) {
      throw new Error('Attachment processing exceeded the time limit.');
    }
  };

  const addValidatedFile = (buffer, displayName, mimeType) => {
    if (buffer.length > MAX_ATTACHMENT_BYTES) {
      throw new Error(`${displayName} exceeds the 5 MB extracted-file limit.`);
    }
    const extension = validateDiagnosticBuffer(buffer, displayName, mimeType);
    let output = { buffer, displayName };
    if (extension === '.evtx') {
      output = convertEvtx(buffer, displayName, tempDirectory, evtxParser);
    }

    extractedBytes += output.buffer.length;
    if (extractedBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
      throw new Error('Extracted attachments exceed the 10 MB total limit.');
    }

    const outputExtension = path.extname(output.displayName).slice(0, 20);
    const filePath = path.join(tempDirectory, `${files.length + 1}${outputExtension}`);
    fs.writeFileSync(filePath, output.buffer, { flag: 'wx' });
    files.push({ type: 'file', path: filePath, displayName: output.displayName });
  };

  try {
    attachments.forEach((attachment) => {
      assertWithinDeadline();
      const buffer = Buffer.from(attachment.data, 'base64');
      const extension = validateDiagnosticBuffer(buffer, attachment.displayName, attachment.mimeType);
      if (extension !== '.zip') {
        addValidatedFile(buffer, attachment.displayName, attachment.mimeType);
        return;
      }

      let entries;
      try {
        entries = new AdmZip(buffer).getEntries();
      } catch (error) {
        throw new Error(`${attachment.displayName} is not a readable ZIP archive: ${error.message}`);
      }

      const fileEntries = entries.filter((entry) => !entry.isDirectory);
      if (fileEntries.length === 0) {
        throw new Error(`${attachment.displayName} does not contain any files.`);
      }
      if (fileEntries.length > MAX_ARCHIVE_FILES) {
        throw new Error(`${attachment.displayName} contains more than ${MAX_ARCHIVE_FILES} files.`);
      }
      if (extractedFiles + fileEntries.length > MAX_ARCHIVE_FILES) {
        throw new Error(`Attached archives contain more than ${MAX_ARCHIVE_FILES} files in total.`);
      }
      const declaredBytes = fileEntries.reduce((total, entry) => total + Number(entry.header.size), 0);
      if (!Number.isSafeInteger(declaredBytes) || declaredBytes > MAX_TOTAL_ATTACHMENT_BYTES - extractedBytes) {
        throw new Error(`${attachment.displayName} would exceed the 10 MB extracted total limit.`);
      }

      fileEntries.forEach((entry) => {
        assertWithinDeadline();
        const entryName = safeArchiveEntryName(entry.entryName, attachment.displayName);
        const nestedExtension = getExtension(entryName);
        if (nestedExtension === '.zip') {
          throw new Error(`${attachment.displayName}/${entryName} is a nested archive, which is not supported.`);
        }
        if (entry.header.encrypted) {
          throw new Error(`${attachment.displayName}/${entryName} is encrypted and cannot be inspected safely.`);
        }
        if (entry.header.size > MAX_ATTACHMENT_BYTES) {
          throw new Error(`${attachment.displayName}/${entryName} exceeds the 5 MB extracted-file limit.`);
        }
        const compressedSize = Number(entry.header.compressedSize);
        const uncompressedSize = Number(entry.header.size);
        if (uncompressedSize > 0 && (compressedSize <= 0 || uncompressedSize / compressedSize > MAX_ARCHIVE_RATIO)) {
          throw new Error(`${attachment.displayName}/${entryName} has a suspicious compression ratio.`);
        }

        let entryData;
        try {
          entryData = entry.getData();
        } catch (error) {
          throw new Error(`Could not read ${attachment.displayName}/${entryName}: ${error.message}`);
        }
        assertWithinDeadline();
        extractedFiles += 1;
        addValidatedFile(entryData, `${attachment.displayName}/${entryName}`);
      });
    });

    return {
      attachments: files,
      archiveFileCount: extractedFiles,
      cleanup: () => fs.rmSync(tempDirectory, { recursive: true, force: true })
    };
  } catch (error) {
    fs.rmSync(tempDirectory, { recursive: true, force: true });
    throw error;
  }
}

module.exports = {
  MAX_ATTACHMENT_BYTES,
  MAX_ARCHIVE_FILES,
  MAX_TOTAL_ATTACHMENT_BYTES,
  SUPPORTED_EXTENSIONS: new Set(SUPPORTED_EXTENSIONS),
  materializeAttachments,
  normalizeAttachments,
  safeArchiveEntryName,
  validateDiagnosticBuffer
};
