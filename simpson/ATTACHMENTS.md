# Diagnostic attachments

The chat accepts UTF-8 `.log`, `.txt`, `.json`, `.jsonl`, `.csv`, `.tsv`, `.xml`, `.yaml`, and `.yml` files; `.png`, `.jpg`, `.jpeg`, and `.webp` images; `.zip` archives containing supported files; and Windows `.evtx` event logs.

Limits are 8 uploads, 5 MB per uploaded or extracted file, 10 MB total, and 50 extracted archive entries. Nested or encrypted archives are rejected. Attachment contents are treated as untrusted evidence.

## EVTX platform support

Raw EVTX data is never sent to an LLM. On Windows, the server validates the `ElfFile\0` signature and invokes `scripts/convert-evtx.ps1` through `powershell.exe` with a fixed argument list, a 15-second timeout, a 2,000-event limit, and a 2 MB JSON-output limit. The converted JSON preserves timestamp, provider, event ID, level, channel, computer, record ID, and event data.

The default converter is unavailable on non-Windows hosts. Convert EVTX files to JSON or XML before uploading there, or inject a maintained compatible parser through the `evtxParser` option of `materializeAttachments`.
