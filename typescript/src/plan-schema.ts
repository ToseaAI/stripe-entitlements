export interface PlanFeatureDefinition {
  readonly key: string;
  readonly label: string;
  readonly description: string;
  readonly defaultEnabled: boolean;
}

export interface PlanLimitDefinition {
  readonly key: string;
  readonly label: string;
  readonly unit: string;
  readonly min: number;
  readonly defaultValue: number;
}

/**
 * Single source of truth for WordPress QA / MCP server plan feature toggles.
 */
export const PLAN_FEATURES: readonly PlanFeatureDefinition[] = [
  {
    key: "auto_fix",
    label: "Auto-Fix with Restore Points & Rollback",
    description:
      "Apply safe, owner-approved fixes with automatic restore points and one-click undo",
    defaultEnabled: false,
  },
  {
    key: "helper_plugins",
    label: "Helper & MU-Plugin Toolkit",
    description: "Install temporary diagnostic helpers and MU-plugins",
    defaultEnabled: false,
  },
  {
    key: "priority_queue",
    label: "Priority Queue",
    description: "Priority diagnostic and fix execution queue",
    defaultEnabled: false,
  },
] as const;

/**
 * Single source of truth for WordPress QA / MCP server plan numeric limits.
 * Missing limits always resolve to safe minimum defaults (never unlimited).
 */
export const PLAN_LIMITS: readonly PlanLimitDefinition[] = [
  {
    key: "connected_sites",
    label: "Connected sites",
    unit: "sites",
    min: 1,
    defaultValue: 1,
  },
  {
    key: "concurrent_jobs",
    label: "Concurrent jobs",
    unit: "jobs",
    min: 0,
    defaultValue: 1,
  },
  {
    key: "max_pages_per_crawl",
    label: "Max pages per crawl",
    unit: "pages",
    min: 0,
    defaultValue: 100,
  },
  {
    key: "log_retention_days",
    label: "Log retention",
    unit: "days",
    min: 0,
    defaultValue: 30,
  },
] as const;

export const FEATURE_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  PLAN_FEATURES.map((feature) => [feature.key, feature.label]),
);

export const LIMIT_PRESENTATION: Readonly<
  Record<string, readonly [label: string, unit: string | null]>
> = Object.fromEntries(
  PLAN_LIMITS.map((limit) => [limit.key, [limit.label, limit.unit]]),
);

export const SAFE_DEFAULT_LIMITS: Readonly<Record<string, number>> =
  Object.fromEntries(
    PLAN_LIMITS.map((limit) => [limit.key, limit.defaultValue]),
  );

/**
 * Normalize feature toggles, preserving valid keys and safely ignoring empty entries.
 */
export function normalizePlanFeatures(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.length > 0 && item !== "monthly_credits" && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

/**
 * Normalize plan limits with fail-closed minimum defaults for missing keys and
 * backward-compatible mapping from legacy `max_pages_per_job`.
 */
export function normalizePlanLimits(
  raw: unknown,
  fallback?: Readonly<Record<string, unknown>>,
): Record<string, number> {
  const source =
    raw !== null && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const fallbackSource =
    fallback !== null && fallback !== undefined && typeof fallback === "object" && !Array.isArray(fallback)
      ? fallback
      : {};

  const pickInt = (key: string, min: number, def: number, legacyKey?: string): number => {
    const candidates = [
      source[key],
      legacyKey ? source[legacyKey] : undefined,
      fallbackSource[key],
      legacyKey ? fallbackSource[legacyKey] : undefined,
    ];
    for (const candidate of candidates) {
      if (candidate !== undefined && candidate !== null && candidate !== "") {
        const num = Number(candidate);
        if (Number.isInteger(num) && num >= min) {
          return num;
        }
      }
    }
    return def;
  };

  const normalized: Record<string, number> = {};
  for (const def of PLAN_LIMITS) {
    const legacyKey = def.key === "max_pages_per_crawl" ? "max_pages_per_job" : undefined;
    normalized[def.key] = pickInt(def.key, def.min, def.defaultValue, legacyKey);
  }
  return normalized;
}
