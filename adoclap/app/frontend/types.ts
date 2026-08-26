export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type Confidence = "high" | "medium" | "low";
export type IntentName =
  | "analyze"
  | "scan"
  | "kusto"
  | "summarize"
  | "cancel"
  | "help"
  | "unknown";
export type ReportName = "rca_summary" | "lqr" | "customer_update" | "internal_notes";

export interface HealthResponse {
  status: string;
  name: string;
  local_first: boolean;
  mcp_enabled: boolean;
  speech_configured: boolean;
}

export interface PublicConfig {
  wake_phrase: string;
  speech_language: string;
  initial_silence_timeout_ms: number;
  end_silence_timeout_ms: number;
  noise_suppression: boolean;
  mcp_enabled: boolean;
  trip_warning: string;
  supported_extensions: string[];
}

export interface IntentPreview {
  accepted: boolean;
  wake_phrase_detected: boolean;
  normalized_command: string;
  intent: IntentName;
  preview: string;
  reason: string | null;
}

export interface Evidence {
  file: string;
  line: number;
  sanitized_text: string;
}

export interface Finding {
  category: string;
  title: string;
  severity: Severity;
  confidence: Confidence;
  evidence: Evidence;
  reasoning: string;
  potential_root_cause: string;
  recommended_actions: string[];
}

export interface ScannedFile {
  path: string;
  size_bytes: number;
  line_count: number;
}

export interface ScanResult {
  root: string;
  files: ScannedFile[];
  skipped: string[];
  truncated: boolean;
  total_bytes: number;
}

export interface KustoQuery {
  name: string;
  category: "validation" | "investigation" | "follow-up";
  explanation: string;
  parameters: Record<string, string>;
  template: string;
}

export interface ReportBundle {
  rca_summary: string;
  lqr: string;
  customer_update: string;
  internal_notes: string;
  voice_safe_summary: string;
}

export interface AnalysisResponse {
  scan: ScanResult;
  findings: Finding[];
  root_cause: string;
  recommended_actions: string[];
  kusto_queries: KustoQuery[];
  reports: ReportBundle;
}

export interface AgencyStatus {
  available: boolean;
  executable: string | null;
  version: string | null;
  commands: string[];
  diagnostic: string | null;
}

export interface McpProvider {
  name: string;
  enabled: boolean;
  approved: boolean;
  available: boolean;
  warning: string | null;
}

export interface VoiceTranscription {
  session_id: string;
  text: string;
  reason: string;
  intent_preview: IntentPreview | null;
}

export interface ApiErrorPayload {
  detail?: string;
}