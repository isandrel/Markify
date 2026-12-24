/** Says in one line what exports left out, for a notification or a terminal. */
import type { ExportReport } from './types';

/** "nested replies ×2 (login required), attachments ×1 (…)" over all given exports; '' when nothing is missing. */
export function describeGaps(reports: readonly (ExportReport | undefined)[]): string {
    const totals = new Map<string, { part: string; reason: string; count?: number }>();
    for (const { part, reason, count } of reports.flatMap(report => report?.missing ?? [])) {
        const key = JSON.stringify([part, reason]);
        const total = totals.get(key) ?? { part, reason };
        if (count !== undefined) total.count = (total.count ?? 0) + count;
        totals.set(key, total);
    }
    return [...totals.values()].map(({ part, reason, count }) => `${part}${count === undefined ? '' : ` ×${count}`} (${reason})`).join(', ');
}
