import type { ReactNode } from "react";
import {
  BookOpenText,
  Check,
  Database,
  GitBranch,
  PanelTop,
  ShieldCheck,
} from "lucide-react";

export type StageId = "phase2" | "phase3" | "phase4" | "phase5" | "phase6";
export type StageStatus = "idle" | "queued" | "running" | "complete" | "error";

interface Desk {
  phase: StageId;
  name: string;
  role: string;
  icon: ReactNode;
  /** Grid position within the office floor, 1-based. */
  column: number;
  row: number;
}

const desks: Desk[] = [
  { phase: "phase2", name: "Orchestrator", role: "Plans & delegates", icon: <GitBranch size={16} />, column: 2, row: 1 },
  { phase: "phase3", name: "Research", role: "Docs & wiki", icon: <BookOpenText size={16} />, column: 1, row: 2 },
  { phase: "phase4", name: "Kusto", role: "Telemetry", icon: <Database size={16} />, column: 3, row: 2 },
  { phase: "phase5", name: "Validation", role: "Correlates evidence", icon: <ShieldCheck size={16} />, column: 2, row: 3 },
  { phase: "phase6", name: "Pop Agent", role: "Human review", icon: <PanelTop size={16} />, column: 2, row: 4 },
];

/**
 * A floor-plan style visualization of the investigation agents, shown as
 * desks in an office. Each desk reflects the same stage status driving the
 * pipeline view, so the two views always stay in sync.
 */
export function OfficeView({ stages }: { stages: Record<StageId, StageStatus> }) {
  return (
    <section className="office-floor" aria-label="Investigation agents office view">
      <div className="office-grid">
        {desks.map((desk) => (
          <DeskCard
            key={desk.phase}
            desk={desk}
            status={stages[desk.phase]}
          />
        ))}
      </div>
    </section>
  );
}

function DeskCard({ desk, status }: { desk: Desk; status: StageStatus }) {
  return (
    <article
      className={`office-desk ${status}`}
      style={{ gridColumn: desk.column, gridRow: desk.row }}
    >
      <div className="office-avatar" aria-hidden="true">
        {status === "complete" ? <Check size={16} /> : desk.icon}
        {status === "running" && <span className="office-pulse-ring" aria-hidden="true" />}
      </div>
      <div className="office-desk-copy">
        <strong>{desk.name}</strong>
        <p>{desk.role}</p>
      </div>
      <span className={`office-status-chip ${status}`}>{officeStatusLabel(status)}</span>
    </article>
  );
}

function officeStatusLabel(status: StageStatus): string {
  if (status === "running") return "At desk \u2022 working";
  if (status === "complete") return "Task done";
  if (status === "queued") return "Waiting";
  if (status === "error") return "Blocked";
  return "Away";
}
