/** high: blocks a release. medium: needs an owner. low: fix when convenient. */
export type Severity = 'high' | 'medium' | 'low';

/** One problem seen on one page. */
export interface Problem {
  severity: Severity;
  /** What is wrong, in words a non-developer understands. */
  title: string;
  /** The exact link, element or error message. */
  detail: string;
  page: string;
  /** JPEG, base64. */
  screenshot?: string;
}

/** The same problem, grouped across every page it appears on. */
export interface Finding {
  severity: Severity;
  title: string;
  details: string[];
  pages: string[];
  screenshot?: string;
}

export interface PageVisit {
  url: string;
  title: string;
  desktop?: string;
  phone?: string;
}

export interface SiteResult {
  startUrl: string;
  startedAt: Date;
  seconds: number;
  pages: PageVisit[];
  linksChecked: number;
  findings: Finding[];
  /** Things the tool could not decide, so a person has to. */
  unchecked: string[];
}

export type Decision = 'GO' | 'CONDITIONAL GO' | 'NO-GO';

export const severities: Severity[] = ['high', 'medium', 'low'];

export function groupProblems(problems: Problem[]): Finding[] {
  const groups = new Map<string, Finding>();
  for (const { severity, title, detail, page, screenshot } of problems) {
    const key = `${severity} ${title}`;
    const group = groups.get(key) ?? { severity, title, details: [], pages: [] };
    groups.set(key, group);
    if (!group.details.includes(detail)) group.details.push(detail);
    if (!group.pages.includes(page)) group.pages.push(page);
    group.screenshot ??= screenshot;
  }
  return [...groups.values()].sort(
    (a, b) => severities.indexOf(a.severity) - severities.indexOf(b.severity),
  );
}

export function decide({ findings, unchecked }: Pick<SiteResult, 'findings' | 'unchecked'>) {
  const has = (severity: Severity) => findings.some((f) => f.severity === severity);
  const decision: Decision = has('high')
    ? 'NO-GO'
    : has('medium') || unchecked.length > 0
      ? 'CONDITIONAL GO'
      : 'GO';
  return decision;
}
