import type { ReactNode } from "react";
import {
  Activity,
  Check,
  CircleAlert,
  FileCheck2,
  Gauge,
  X,
} from "lucide-react";
import type { Finding, Verdict } from "../index.js";

export interface TimelineItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  tone: "neutral" | "active" | "success" | "warning";
}

export type DetailPanelId = "activity" | "evidence" | "verdict";

interface DetailDrawerProps {
  panel: DetailPanelId | null;
  onClose: () => void;
  timeline: TimelineItem[];
  evidence: Finding[];
  verdict: Verdict | undefined;
  error: string | undefined;
}

export function DetailDrawer({
  panel,
  onClose,
  timeline,
  evidence,
  verdict,
  error,
}: DetailDrawerProps) {
  if (!panel) {
    return null;
  }

  return (
    <section
      id={`investigation-detail-${panel}`}
      className="detail-response"
      aria-labelledby="detail-response-title"
    >
      <div className="detail-response-avatar" aria-hidden="true">
        {detailIcon(panel)}
      </div>
      <div className="detail-response-content">
        <header className="drawer-header">
          <div>
            <span className="message-role">Pop Agent</span>
            <h3 id="detail-response-title">{drawerTitle(panel)}</h3>
          </div>
          <button
            type="button"
            className="drawer-close"
            onClick={onClose}
            aria-label="Close panel"
          >
            <X size={18} />
          </button>
        </header>
        <div className="drawer-body">
          {panel === "activity" && <ActivityDetail timeline={timeline} />}
          {panel === "evidence" && <EvidenceDetail evidence={evidence} />}
          {panel === "verdict" && (
            <VerdictPanel verdict={verdict} error={error} />
          )}
        </div>
      </div>
    </section>
  );
}

function detailIcon(panel: DetailPanelId): ReactNode {
  if (panel === "activity") return <Activity size={18} />;
  if (panel === "evidence") return <FileCheck2 size={18} />;
  return <Gauge size={18} />;
}

function drawerTitle(panel: DetailPanelId): string {
  if (panel === "activity") return "Execution trace";
  if (panel === "evidence") return "Evidence ledger";
  return "Final verdict";
}

function ActivityDetail({ timeline }: { timeline: TimelineItem[] }) {
  if (timeline.length === 0) {
    return (
      <EmptyCard
        icon={<Activity size={20} />}
        title="No activity yet"
        text="Agent events will appear here as the investigation runs."
      />
    );
  }

  return (
    <ol className="timeline">
      {timeline.map((item) => (
        <li key={item.id} className={item.tone}>
          <span className="timeline-marker" aria-hidden="true" />
          <div>
            <div className="timeline-title">
              <strong>{item.title}</strong>
              <time>{item.time}</time>
            </div>
            <p>{item.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function EvidenceDetail({ evidence }: { evidence: Finding[] }) {
  if (evidence.length === 0) {
    return (
      <EmptyCard
        icon={<FileCheck2 size={20} />}
        title="Evidence will collect here"
        text="Each finding retains its source, confidence, and limitations."
      />
    );
  }

  return (
    <div className="finding-list">
      {evidence.map((finding) => (
        <FindingRow key={finding.findingId} finding={finding} />
      ))}
    </div>
  );
}

function FindingRow({ finding }: { finding: Finding }) {
  return (
    <article className="finding-row">
      <div className={`finding-status ${finding.status}`} aria-hidden="true">
        {finding.status === "access_blocked" ? (
          <CircleAlert size={15} />
        ) : (
          <Check size={15} />
        )}
      </div>
      <div className="finding-copy">
        <strong>{finding.claim}</strong>
        <p>{finding.evidence}</p>
        <div className="finding-meta">
          <span>{finding.agent}</span>
          <span>{Math.round(finding.confidence * 100)}% confidence</span>
          <code>{finding.sourceReference}</code>
        </div>
      </div>
    </article>
  );
}

function VerdictPanel({
  verdict,
  error,
}: {
  verdict: Verdict | undefined;
  error: string | undefined;
}) {
  if (error) {
    return (
      <section className="verdict-panel error" role="alert">
        <CircleAlert size={20} />
        <div>
          <p className="eyebrow">Investigation failed</p>
          <h3>Evidence processing stopped safely</h3>
          <p>{error}</p>
        </div>
      </section>
    );
  }

  if (!verdict) {
    return (
      <section className="verdict-panel empty">
        <Gauge size={22} />
        <div>
          <p className="eyebrow">Final verdict</p>
          <h3>Waiting for an investigation</h3>
          <p>The correlated conclusion and confidence rationale will appear here.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="verdict-panel complete" aria-labelledby="verdict-title">
      <div className="verdict-score">
        <span>{Math.round(verdict.confidence * 100)}</span>
        <small>confidence</small>
      </div>
      <div className="verdict-copy">
        <p className="eyebrow">Final verdict</p>
        <h3 id="verdict-title">{verdict.customerSafeDraft}</h3>
        <p>{verdict.rationale}</p>
      </div>
      <div className="verdict-metrics" aria-label="Verdict finding counts">
        <span>
          <strong>{verdict.confirmed.length}</strong>
          confirmed
        </span>
        <span>
          <strong>{verdict.likely.length}</strong>
          likely
        </span>
        <span>
          <strong>{verdict.accessBlocked.length}</strong>
          blocked
        </span>
      </div>
    </section>
  );
}

function EmptyCard({
  icon,
  title,
  text,
}: {
  icon: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="empty-card">
      <span aria-hidden="true">{icon}</span>
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}
