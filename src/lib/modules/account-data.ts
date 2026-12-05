import { get } from 'svelte/store';
import { isFortniteApiConfigured } from '$lib/env';
import { language } from '$lib/i18n';
import { logger } from '$lib/logger';
import { fetchBrStatsByAccountId } from '$lib/modules/br-stats';
import type { BrStatsSummary } from '$lib/modules/br-stats-summary';
import { createCache } from '$lib/modules/data-cache.svelte';
import { fetchEpicBrStats } from '$lib/modules/epic-stats';
import { fetchMap, type FortniteMapData } from '$lib/modules/fortnite-api';
import { fetchFortniteLeaks, type LeaksData } from '$lib/modules/fortnite-leaks';
import { fetchFreeGames, type FreeGame } from '$lib/modules/free-games';
import { ensureLibrary } from '$lib/modules/legendary';
import { fetchLocker, type LockerData } from '$lib/modules/locker';
import { fetchAccountProfile } from '$lib/modules/lookup';
import { clientQuestLogin, queryProfile } from '$lib/modules/mcp';
import { runProbes } from '$lib/modules/process-validator';
import { fetchSpriteAccountState, type SpriteAccountState } from '$lib/modules/sprites-account';
import { fetchSpriteCatalogLabels, type SpriteCatalogLabels } from '$lib/modules/sprites-catalog';
import { accountStore } from '$lib/storage';
import type { AccountData } from '$types/account';
import type { EpicAccountById } from '$types/game/lookup';
import type { StwStoreData } from '$types/game/stw-store';

const byAccount = (account: AccountData) => account.accountId;
const byLocale = (locale: string) => locale;

/** ponytail: BR live pages used to stay frozen for the whole session; 15m + background ensure covers season flips without hammering Epic. Bump down if drops feel late. */
const BR_LIVE_MAX_AGE_MS = 15 * 60 * 1000;
/** General launcher pages (sprites, locker, free games…). Shop / llama crons stay on their own timers. */
const HOURLY_MAX_AGE_MS = 60 * 60 * 1000;

// ponytail: account caches are keyed by account only, not by locale. Switching
// language keeps localized names from the previous locale until a manual
// refresh — acceptable while the UI ships pt-br only. Add the locale to the key
// if a second language is ever exposed.
export const lockerCache = createCache<AccountData, LockerData>(
  byAccount,
  (account) => fetchLocker(account, get(language)),
  { maxAgeMs: BR_LIVE_MAX_AGE_MS }
);

export const accountProfileCache = createCache<AccountData, EpicAccountById>(byAccount, (account) =>
  fetchAccountProfile(account, account.accountId)
);

export const stwStoreCache = createCache<AccountData, StwStoreData>(byAccount, async (account) => {
  const [profile, commonCore] = await Promise.all([
    clientQuestLogin(account, 'campaign'),
    queryProfile(account, 'common_core')
  ]);

  // Lazy: stw-catalog pulls ~400 KB of item locales that the first screen never needs.
  const { fetchStwStore } = await import('$lib/modules/stw-catalog');
  return fetchStwStore(account, profile.profileChanges[0].profile, commonCore.profileChanges[0].profile, get(language));
});

export const brStatsCache = createCache<AccountData, BrStatsSummary>(
  byAccount,
  async (account) => {
    const stats = isFortniteApiConfigured()
      ? await fetchBrStatsByAccountId(account.accountId).catch(() => fetchEpicBrStats(account))
      : await fetchEpicBrStats(account);

    void runProbes('brStats', [
      {
        id: 'fn-stats',
        label: 'fortnite-api stats',
        hostPath: 'fortnite-api.com/v2/stats/br/v2/{id}',
        run: async () => {
          if (!isFortniteApiConfigured()) return { status: 0, empty: true };
          const probe = await fetchBrStatsByAccountId(account.accountId);
          return { status: 200, empty: probe.matches === 0 && probe.wins === 0 };
        }
      }
    ]);

    return stats;
  },
  { maxAgeMs: BR_LIVE_MAX_AGE_MS }
);

export const mapCache = createCache<string, FortniteMapData>(byLocale, (locale) => fetchMap(locale), {
  maxAgeMs: BR_LIVE_MAX_AGE_MS
});

export const leaksCache = createCache<string, LeaksData>(byLocale, (locale) => fetchFortniteLeaks(locale), {
  maxAgeMs: BR_LIVE_MAX_AGE_MS
});

export const freeGamesCache = createCache<string, FreeGame[]>(byLocale, () => fetchFreeGames(), {
  maxAgeMs: HOURLY_MAX_AGE_MS
});

export const spriteAccountCache = createCache<AccountData, SpriteAccountState>(
  byAccount,
  (account) => fetchSpriteAccountState(account),
  { maxAgeMs: HOURLY_MAX_AGE_MS }
);

export const spriteCatalogCache = createCache<string, SpriteCatalogLabels>(
  byLocale,
  (locale) => fetchSpriteCatalogLabels(locale),
  { maxAgeMs: HOURLY_MAX_AGE_MS }
);

/**
 * Loads everything the account-scoped pages need up front — at startup and on
 * every account switch — so opening a tab renders from cache instead of showing
 * a loading screen. Failures are swallowed: each page retries on its own.
 */
export async function warmAccountData(account: AccountData | null | undefined): Promise<void> {
  const locale = get(language);

  const work: Promise<unknown>[] = [
    mapCache.ensure(locale),
    leaksCache.ensure(locale),
    freeGamesCache.ensure(locale),
    spriteCatalogCache.ensure(locale)
  ];

  if (account) {
    work.push(
      lockerCache.ensure(account),
      accountProfileCache.ensure(account),
      // STW store is not warmed: it drags in ~400 KB of item locales; the store page loads it on open.
      brStatsCache.ensure(account),
      ensureLibrary(account).catch((error) => {
        logger.warn('Failed to warm game library', { error });
      })
    );
  }

  await Promise.allSettled(work);
}

/**
 * Re-fetches map / leaks / locker / Status BR when their TTL has expired.
 * Called from the background poller so open sessions pick up season/content
 * drops without a manual refresh or app restart.
 */
export async function refreshLiveBrData(account: AccountData | null | undefined): Promise<void> {
  const locale = get(language);
  const work: Promise<unknown>[] = [mapCache.ensure(locale), leaksCache.ensure(locale)];
  if (account) {
    work.push(lockerCache.ensure(account), brStatsCache.ensure(account));
  }
  await Promise.allSettled(work);
}

/**
 * Force-refresh account/catalog pages once an hour. Does not touch the shop or
 * llama cron paths — those keep their existing schedules.
 */
export async function refreshHourlyLauncherData(account: AccountData | null | undefined): Promise<void> {
  const locale = get(language);
  const work: Promise<unknown>[] = [
    mapCache.ensure(locale, { force: true }),
    leaksCache.ensure(locale, { force: true }),
    freeGamesCache.ensure(locale, { force: true }),
    spriteCatalogCache.ensure(locale, { force: true })
  ];
  if (account) {
    work.push(
      lockerCache.ensure(account, { force: true }),
      accountProfileCache.ensure(account, { force: true }),
      ...(stwStoreCache.get(account).data ? [stwStoreCache.ensure(account, { force: true })] : []),
      brStatsCache.ensure(account, { force: true }),
      ensureLibrary(account).catch((error) => {
        logger.warn('Failed to refresh game library', { error });
      })
    );
  }
  await Promise.allSettled(work);
}

let hourlyRefreshTimer: ReturnType<typeof setInterval> | null = null;

export function startHourlyDataRefresh() {
  if (hourlyRefreshTimer) return;
  hourlyRefreshTimer = setInterval(() => {
    void refreshHourlyLauncherData(accountStore.getActive());
  }, HOURLY_MAX_AGE_MS);
}
