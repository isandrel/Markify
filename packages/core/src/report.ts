/** Says what exports left out: in one line for a notification or a terminal, and as notes in the file. */
import { renderTemplate } from './markdown';
import type { ExportReport } from './types';

const counted = (part: string, count: number | undefined): string => `${part}${count === undefined ? '' : ` ×${count}`}`;

/** One paragraph per missing part (profile `not_included`), for a file that has no other trace of them. */
export function gapNotes(missing: ExportReport['missing'], template: string | undefined): string {
    return template ? missing.map(({ part, count, reason }) => renderTemplate(template, { part: counted(part, count), reason })).join('\n\n') : '';
}

/** "nested replies ×2 (login required), attachments ×1 (…)" over all given exports; '' when nothing is missing. */
export function describeGaps(reports: readonly (ExportReport | undefined)[]): string {
    const totals = new Map<string, { part: string; reason: string; count?: number }>();
    for (const { part, reason, count } of reports.flatMap(report => report?.missing ?? [])) {
        const key = JSON.stringify([part, reason]);
        const total = totals.get(key) ?? { part, reason };
        if (count !== undefined) total.count = (total.count ?? 0) + count;
        totals.set(key, total);
    }
    return [...totals.values()].map(({ part, reason, count }) => `${counted(part, count)} (${reason})`).join(', ');
}
