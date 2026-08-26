'use strict';

(function initializeAttachmentPolicy(root, factory) {
  const policy = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = policy;
  }
  if (root) root.AttachmentPolicy = policy;
})(typeof globalThis === 'undefined' ? undefined : globalThis, () => {
  const mebibyte = 1024 * 1024;
  const limits = Object.freeze({
    count: 8,
    fileBytes: 5 * mebibyte,
    totalBytes: 10 * mebibyte,
    archiveFiles: 50
  });
  const textExtensions = Object.freeze([
    '.log', '.txt', '.json', '.jsonl', '.csv', '.tsv', '.xml', '.yaml', '.yml'
  ]);
  const imageExtensions = Object.freeze(['.png', '.jpg', '.jpeg', '.webp']);
  const supportedExtensions = Object.freeze([
    ...textExtensions,
    ...imageExtensions,
    '.zip',
    '.evtx'
  ]);
  const mimeTypes = Object.freeze({
    '.log': Object.freeze(['text/plain']),
    '.txt': Object.freeze(['text/plain']),
    '.json': Object.freeze(['application/json', 'text/json', 'text/plain']),
    '.jsonl': Object.freeze(['application/jsonl', 'application/x-ndjson', 'application/json', 'text/plain']),
    '.csv': Object.freeze(['text/csv', 'application/csv', 'text/plain']),
    '.tsv': Object.freeze(['text/tab-separated-values', 'text/plain']),
    '.xml': Object.freeze(['application/xml', 'text/xml', 'text/plain']),
    '.yaml': Object.freeze(['application/yaml', 'application/x-yaml', 'text/yaml', 'text/x-yaml', 'text/plain']),
    '.yml': Object.freeze(['application/yaml', 'application/x-yaml', 'text/yaml', 'text/x-yaml', 'text/plain']),
    '.png': Object.freeze(['image/png']),
    '.jpg': Object.freeze(['image/jpeg']),
    '.jpeg': Object.freeze(['image/jpeg']),
    '.webp': Object.freeze(['image/webp']),
    '.zip': Object.freeze(['application/zip', 'application/x-zip', 'application/x-zip-compressed']),
    '.evtx': Object.freeze(['application/x-ms-evtx', 'application/vnd.microsoft.windows.eventlog'])
  });
  const genericMimeType = 'application/octet-stream';

  function getExtension(fileName) {
    const value = String(fileName || '');
    const dot = value.lastIndexOf('.');
    const separator = Math.max(value.lastIndexOf('/'), value.lastIndexOf('\\'));
    return dot > separator ? value.slice(dot).toLowerCase() : '';
  }

  function isSupportedExtension(extension) {
    return supportedExtensions.includes(String(extension || '').toLowerCase());
  }

  function isTextExtension(extension) {
    return textExtensions.includes(String(extension || '').toLowerCase());
  }

  function isAllowedMimeType(extension, mimeType) {
    const normalizedExtension = String(extension || '').toLowerCase();
    const normalizedMimeType = String(mimeType || genericMimeType).trim().toLowerCase();
    return Boolean(mimeTypes[normalizedExtension]) && (
      normalizedMimeType === genericMimeType ||
      mimeTypes[normalizedExtension].includes(normalizedMimeType)
    );
  }

  return Object.freeze({
    GENERIC_MIME_TYPE: genericMimeType,
    LIMITS: limits,
    SUPPORTED_EXTENSIONS: supportedExtensions,
    TEXT_EXTENSIONS: textExtensions,
    getExtension,
    isAllowedMimeType,
    isSupportedExtension,
    isTextExtension
  });
});
