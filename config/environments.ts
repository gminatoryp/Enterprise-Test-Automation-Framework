export interface EnvironmentSettings {
  baseUrl: string;
  /** True when Playwright should start the demo app itself. */
  startsLocalApp: boolean;
  /** Upper limit for a single API response. A sanity check, not a load test. */
  responseTimeBudgetMs: number;
}

/** Everything that differs between environments lives here. Secrets never do. */
export const environments = {
  local: {
    baseUrl: `http://127.0.0.1:${process.env.PORT ?? '4300'}`,
    startsLocalApp: true,
    responseTimeBudgetMs: 1000,
  },
  // Example of pointing the same tests at a deployed environment. No such server exists today.
  staging: {
    baseUrl: process.env.STAGING_BASE_URL ?? '',
    startsLocalApp: false,
    responseTimeBudgetMs: 2000,
  },
} satisfies Record<string, EnvironmentSettings>;
