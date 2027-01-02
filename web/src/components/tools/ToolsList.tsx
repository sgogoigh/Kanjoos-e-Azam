"use client";

import type { ReactNode } from "react";
import { ChevronRight, CreditCard, FileSpreadsheet, Hourglass, Phone, TramFront, UtensilsCrossed, Users } from "lucide-react";
import type { ToolId } from "@/lib/routes";

export interface ToolRow {
  id: ToolId;
  name: string;
  line: string;
}

const ICONS: Record<ToolId, typeof Hourglass> = {
  cooloff: Hourglass,
  splits: Users,
  statements: FileSpreadsheet,
  subscriptions: CreditCard,
  dining: UtensilsCrossed,
  commute: TramFront,
  coach: Phone,
};

interface Props {
  rows: ToolRow[];
  open?: ToolId;
  onToggle: (id: ToolId | undefined) => void;
  renderTool: (id: ToolId) => ReactNode;
}

/** A single-column list of ruled rows; each tool opens in place (plan section 5, Tools). */
export default function ToolsList({ rows, open, onToggle, renderTool }: Props) {
  return (
    <div className="sheet">
      {rows.map((row) => {
        const Icon = ICONS[row.id];
        const expanded = open === row.id;
        return (
          <section key={row.id} className="tool-row" aria-labelledby={`tool-${row.id}`}>
            <button
              type="button"
              className="tool-toggle"
              aria-expanded={expanded}
              aria-controls={`tool-panel-${row.id}`}
              onClick={() => onToggle(expanded ? undefined : row.id)}
            >
              <Icon aria-hidden="true" size={20} strokeWidth={1.75} />
              <span className="min-w-0">
                <span id={`tool-${row.id}`} className="block text-body">
                  {row.name}
                </span>
                <span className="block text-caption text-ink-3">{row.line}</span>
              </span>
              <ChevronRight className="chev" aria-hidden="true" size={18} strokeWidth={1.75} />
            </button>
            {expanded && (
              <div id={`tool-panel-${row.id}`} className="tool-panel">
                {renderTool(row.id)}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
