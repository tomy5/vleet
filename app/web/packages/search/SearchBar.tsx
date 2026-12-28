import * as React from "react";

type Props = {
  id?: string;
  hidden?: boolean;
  region: string;
  expanded: boolean;
  toggleLabel: string;
  toggleTitle: string;
  onToggle: () => void;
  query: React.ReactNode;
  regex: boolean;
  regexLabel: string;
  onRegex: () => void;
  options?: React.ReactNode;
  matchMode?: React.ReactNode;
  count: string;
  hasMatches: boolean;
  previous: string;
  previousTitle: string;
  next: string;
  nextTitle: string;
  close: string;
  closeTitle: string;
  onStep: (direction: 1 | -1) => void;
  onClose: () => void;
  replacement: React.ReactNode;
  actions: React.ReactNode;
  problem: string | null;
  children?: React.ReactNode;
};

function Icon({path}: {path: string}) {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>;
}

// Each app owns its inputs, replacement transaction and selection.
export function SearchBar(p: Props) {
  return (
    <div id={p.id} hidden={p.hidden} className="find-bar" role="search" aria-label={p.region} data-testid="find-bar">
      <button type="button" className="find-toggle-replace" aria-label={p.toggleLabel} data-hint={p.toggleTitle}
        aria-expanded={p.expanded} onClick={p.onToggle}>
        <Icon path={p.expanded ? "M6 9l6 6 6-6" : "M9 6l6 6-6 6"}/>
      </button>
      <div className="find-rows">
        <div className="find-row">
          <div className={"find-field" + (p.problem ? " invalid" : "")}>
            {p.query}
            {p.options}
            <button type="button" className={"find-option" + (p.regex ? " on" : "")}
              aria-pressed={p.regex} aria-label={p.regexLabel} data-hint={p.regexLabel}
              data-testid="find-regex" onClick={p.onRegex}>.*</button>
          </div>
          {p.matchMode}
          <span className="find-count" id={p.id ? "matches" : undefined} data-testid="find-count" aria-live="polite">{p.count}</span>
          <button type="button" className="find-button" id={p.id ? "previousMatch" : undefined} aria-label={p.previous} data-hint={p.previousTitle}
            disabled={!p.hasMatches} onClick={()=>p.onStep(-1)}><Icon path="M12 19V5M6 11l6-6 6 6"/></button>
          <button type="button" className="find-button" id={p.id ? "nextMatch" : undefined} aria-label={p.next} data-hint={p.nextTitle}
            disabled={!p.hasMatches} onClick={()=>p.onStep(1)}><Icon path="M12 5v14M6 13l6 6 6-6"/></button>
          <button type="button" className="find-button" id={p.id ? "endSearch" : undefined}
            aria-label={p.close} data-hint={p.closeTitle} onClick={p.onClose}><Icon path="M6 6l12 12M18 6L6 18"/></button>
        </div>
        {p.expanded && <div className="find-row">
          <div className="find-field">{p.replacement}</div>
          {p.actions}
        </div>}
        {p.problem && <p className="find-problem" role="alert" data-testid="find-problem">{p.problem}</p>}
        {p.children}
      </div>
    </div>
  );
}
