import { describe, expect, test } from "vitest";

import {
  FEATURE_LABELS,
  LIMIT_PRESENTATION,
  PLAN_FEATURES,
  PLAN_LIMITS,
  SAFE_DEFAULT_LIMITS,
  normalizePlanFeatures,
  normalizePlanLimits,
} from "../../src/plan-schema.js";

describe("WordPress QA plan schema single source of truth", () => {
  test("defines WordPress QA features without demo converter keys or api_access", () => {
    const keys = PLAN_FEATURES.map((f) => f.key);
    expect(keys).toEqual([
      "auto_fix",
      "helper_plugins",
      "priority_queue",
    ]);
    expect(FEATURE_LABELS["auto_fix"]).toBe(
      "Auto-Fix with Restore Points & Rollback",
    );
    expect(FEATURE_LABELS["rollback"]).toBeUndefined();
    expect(FEATURE_LABELS["api_access"]).toBeUndefined();
    expect(FEATURE_LABELS["scheduled_monitoring"]).toBeUndefined();
    expect(FEATURE_LABELS["pdf_to_ppt"]).toBeUndefined();
  });

  test("defines WordPress QA limits with fail-closed minimum defaults", () => {
    const keys = PLAN_LIMITS.map((l) => l.key);
    expect(keys).toEqual([
      "connected_sites",
      "concurrent_jobs",
      "max_pages_per_crawl",
      "log_retention_days",
    ]);
    expect(LIMIT_PRESENTATION["connected_sites"]).toEqual(["Connected sites", "sites"]);
    expect(LIMIT_PRESENTATION["api_keys"]).toBeUndefined();
    expect(SAFE_DEFAULT_LIMITS).toEqual({
      connected_sites: 1,
      concurrent_jobs: 1,
      max_pages_per_crawl: 100,
      log_retention_days: 30,
    });
  });

  test("normalizePlanLimits applies safe defaults on missing/invalid values and maps legacy max_pages_per_job", () => {
    expect(normalizePlanLimits(undefined)).toEqual(SAFE_DEFAULT_LIMITS);
    expect(normalizePlanLimits({ connected_sites: 0, concurrent_jobs: -1 })).toEqual(
      SAFE_DEFAULT_LIMITS,
    );
    expect(
      normalizePlanLimits({
        max_file_mb: 100,
        max_pages_per_job: 500,
        concurrent_jobs: 3,
      }),
    ).toEqual({
      connected_sites: 1,
      concurrent_jobs: 3,
      max_pages_per_crawl: 500,
      log_retention_days: 30,
    });
  });

  test("normalizePlanFeatures deduplicates and safely handles legacy arrays", () => {
    expect(normalizePlanFeatures(null)).toEqual([]);
    expect(
      normalizePlanFeatures(["auto_fix", "auto_fix", "monthly_credits", "pdf_to_ppt"]),
    ).toEqual(["auto_fix", "pdf_to_ppt"]);
  });
});
