import { z } from 'zod';
import { ConfigError, deepFreeze, filenameSchema, hideOverrideSchema, normalizeProfile, optionBlockSchema, repliesOverrideSchema, runtimeOverrideSchema, templateBlockSchema, watchOverrideSchema, type AdapterConfig } from './schema';

/** Deliberately limited: endpoint/route/layout updates belong to reviewed profiles. */
export const profileOverrideSchema = z.strictObject({
    enabled: z.boolean().optional(),
    document: templateBlockSchema.optional(), frontmatter: templateBlockSchema.optional(),
    comment: templateBlockSchema.optional(), comments_header: templateBlockSchema.optional(),
    reply: templateBlockSchema.optional(), replies_gap: templateBlockSchema.optional(),
    reply_to: templateBlockSchema.optional(), option: optionBlockSchema.optional(), rating: templateBlockSchema.optional(),
    supplement: templateBlockSchema.optional(),
    filename: filenameSchema.partial().optional(),
    runtime: runtimeOverrideSchema.optional(),
    watch: watchOverrideSchema.optional(),
    replies: repliesOverrideSchema.optional(),
    hide: hideOverrideSchema.optional(),
});
export const userOverridesSchema = z.strictObject({
    schema_version: z.literal(1),
    global: profileOverrideSchema.default({}),
    sites: z.record(z.string(), profileOverrideSchema).default({}),
}).superRefine((overrides, ctx) => {
    // A site's own rules are checked with its profile; for all sites, a new rule has to say here what it looks for.
    for (const [id, rule] of Object.entries(overrides.global.hide?.rules ?? {})) {
        if (rule.name !== undefined && rule.any === undefined) ctx.addIssue({ code: 'custom', path: ['global', 'hide', 'rules', id, 'any'], message: 'A rule needs the words it looks for' });
    }
});
export type ProfileOverrides = z.infer<typeof profileOverrideSchema>;
export type UserOverrides = z.infer<typeof userOverridesSchema>;
export type HideRuleChanges = NonNullable<NonNullable<ProfileOverrides['hide']>['rules']>;
/**
 * The rules of a profile with the user's changes on top. A change to a rule that is not
 * there (made for all sites, of a rule only one of them has) says nothing here.
 */
export function mergeHideRules(rules: AdapterConfig['hide']['rules'], changes: HideRuleChanges = {}): Record<string, HideRuleChanges[string]> {
    const merged = Object.entries(changes).map(([id, change]) => [id, { ...rules[id], ...change }] as const);
    return { ...rules, ...Object.fromEntries(merged.filter(([, rule]) => rule.name !== undefined)) };
}
export const OVERRIDES_STORAGE_KEY = 'markify_overrides_v1';
export const LEGACY_BACKUP_STORAGE_KEY = 'markify_templates_backup_v1';
export function parseUserOverrides(input: unknown): UserOverrides {
    const parsed = userOverridesSchema.safeParse(input);
    if (!parsed.success) throw new ConfigError('user overrides', parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; '));
    return deepFreeze(parsed.data);
}
export function resolveProfile(profile: AdapterConfig, layers: ProfileOverrides[] = []): AdapterConfig {
    let result = structuredClone(profile);
    for (const input of layers) {
        const layer = profileOverrideSchema.parse(input);
        result = {
            ...result, ...layer,
            filename: { ...result.filename, ...layer.filename },
            runtime: { ...result.runtime, ...layer.runtime },
            // Only a profile can say how to read a site's list, so a site without one stays without. The same goes for the reader's replies.
            watch: result.watch && { ...result.watch, ...layer.watch },
            replies: result.replies && { ...result.replies, ...layer.replies },
            hide: { ...result.hide, ...layer.hide, rules: mergeHideRules(result.hide.rules, layer.hide?.rules) as AdapterConfig['hide']['rules'] },
        };
    }
    return normalizeProfile(result, profile.site.id);
}
export function applyUserOverrides(profiles: Record<string, AdapterConfig>, input: unknown, invocation: ProfileOverrides = {}): Record<string, AdapterConfig> {
    const overrides = parseUserOverrides(input);
    for (const id of Object.keys(overrides.sites)) if (!Object.hasOwn(profiles, id)) throw new ConfigError(`user overrides.sites.${id}`, 'Unknown stable site ID');
    return deepFreeze(Object.fromEntries(Object.entries(profiles).map(([id, p]) => [id, resolveProfile(p, [overrides.global, overrides.sites[id] ?? {}, invocation])])));
}
export function resetSiteOverrides(input: unknown, siteId: string): UserOverrides {
    const parsed = parseUserOverrides(input);
    const sites = { ...parsed.sites }; delete sites[siteId];
    return parseUserOverrides({ ...parsed, sites });
}
/** Idempotent pure migration. Caller persists backup before validated overrides. */
export function migrateLegacyOverrides(legacy: unknown, existing?: unknown): { overrides: UserOverrides; backup?: unknown; warnings: string[] } {
    if (existing !== undefined && existing !== null) return { overrides: parseUserOverrides(existing), warnings: [] };
    const candidate = legacy && typeof legacy === 'object' ? (legacy as Record<string, unknown>).filename : undefined;
    let filename: ProfileOverrides['filename'];
    const warnings: string[] = [];
    if (candidate !== undefined) {
        const result = filenameSchema.partial().safeParse(candidate);
        if (result.success) {
            // Before migration, global.single controlled batch entries as well.
            filename = { ...result.data, ...(result.data.single ? { batch_item: result.data.single } : {}) };
            warnings.push('Legacy filename values preserved; their origin as defaults or user customizations is unknown.');
        } else warnings.push('Legacy filenames failed validation; retained in backup for manual recovery.');
    }
    return { overrides: parseUserOverrides({ schema_version: 1, global: filename ? { filename } : {}, sites: {} }), backup: structuredClone(legacy), warnings };
}
