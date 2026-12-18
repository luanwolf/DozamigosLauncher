<script lang="ts">
  import { toast } from 'svelte-sonner';
  import CheckIcon from '@lucide/svelte/icons/check';
  import GiftIcon from '@lucide/svelte/icons/gift';
  import KeyRoundIcon from '@lucide/svelte/icons/key-round';
  import SnowflakeIcon from '@lucide/svelte/icons/snowflake';
  import { HUD_PAGE_WIDTH } from '$lib/constants/page-layout';
  import winterfest from '$lib/data/winterfest.json';
  import { language, t } from '$lib/i18n';
  import { rarityBackgroundStyle } from '$lib/modules/locker-export-rarity';
  import {
    describeWinterfestItem,
    fetchWinterfestStatus,
    isWinterfestLive,
    markWinterfestReward,
    openWinterfestPresents,
    WINTERFEST_AUTO_KEY,
    WINTERFEST_END,
    WINTERFEST_REWARDS,
    type WinterfestRewardState,
    type WinterfestStatus
  } from '$lib/modules/winterfest';
  import { accountStore } from '$lib/storage';
  import { handleError } from '$lib/utils';
  import PageContent from '$components/layout/PageContent.svelte';
  import PageLoading from '$components/layout/PageLoading.svelte';
  import { Button } from '$components/ui/button';
  import HudPanel from '$components/ui/hud/HudPanel.svelte';
  import { Switch } from '$components/ui/switch';

  const activeAccount = accountStore.getActiveStore();

  let status = $state<WinterfestStatus | null>(null);
  let loading = $state(false);
  let opening = $state<string | null>(null);
  let autoClaim = $state(localStorage.getItem(WINTERFEST_AUTO_KEY) === 'true');

  const live = isWinterfestLive();
  const rewards = $derived<WinterfestRewardState[]>(
    status?.rewards ?? WINTERFEST_REWARDS.map((reward) => ({ ...reward, owned: false, nodeId: null }))
  );
  // Epic counts opened presents in the graph; some rewards (Sprite, Jam Track) never show in the locker.
  const ownedCount = $derived(
    Math.max(rewards.filter((reward) => reward.owned).length, status?.claimedNodes.length ?? 0)
  );
  const endsAt = $derived(
    WINTERFEST_END.toLocaleString($language, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  );

  async function load() {
    const account = $activeAccount;
    if (!account) return;
    loading = true;
    try {
      status = await fetchWinterfestStatus(account);
    } catch (error) {
      handleError({ error, message: $t('winterfest.loadFailed'), account });
    } finally {
      loading = false;
    }
  }

  async function open(nodeId?: string) {
    const account = $activeAccount;
    if (!account || opening) return;
    opening = nodeId ?? 'all';
    try {
      const result = await openWinterfestPresents(account, nodeId);
      status = result.status;
      const names = result.rewards.map((id) => describeWinterfestItem(id).name).join(', ');
      if (names) toast.success($t('activityLog.winterfestGot', { items: names }));
      else if (result.opened) toast.success($t('winterfest.opened', { count: result.opened }));
      else toast.info($t('winterfest.noKeys'));
    } catch (error) {
      handleError({ error, message: $t('winterfest.openFailed'), account });
    } finally {
      opening = null;
    }
  }

  async function copyDiagnostics() {
    await navigator.clipboard.writeText(JSON.stringify(status?.graph ?? null, null, 2));
    toast.success($t('winterfest.diagnosticsCopied'));
  }

  function markOwned(templateId: string) {
    const node = status?.unknownClaimed[0];
    if (!node) return;
    markWinterfestReward(node, templateId);
    void load();
  }

  function toggleAutoClaim() {
    autoClaim = !autoClaim;
    localStorage.setItem(WINTERFEST_AUTO_KEY, JSON.stringify(autoClaim));
  }

  $effect(() => {
    if ($activeAccount) void load();
  });
</script>

<PageContent
  center
  centerClass={HUD_PAGE_WIDTH}
  description={$t('winterfest.page.description')}
  title={$t('winterfest.page.title')}
>
  <section class="hud-panel relative h-80 overflow-hidden bg-[#2b3050]">
    <!-- Zoomed on the neon "Festival Invernal" sign in the left half of the 1920×1080 art. -->
    <img
      class="absolute top-[-31%] left-0 h-[154%] w-auto max-w-none [mask-image:linear-gradient(to_right,black_60%,transparent)]"
      alt=""
      src={winterfest.keyArt}
    />
    <div class="absolute inset-0 bg-gradient-to-r from-transparent from-35% via-black/55 via-55% to-black/80"></div>
    {#if status?.lastOpened}
      <div
        class="winterfest-pop absolute top-3 left-3 z-10 flex max-w-xs items-center gap-3 rounded-lg border border-sky-200/30 bg-black/70 p-2 pr-4 text-white shadow-lg backdrop-blur-sm"
      >
        <img class="size-12 shrink-0 rounded-md bg-white/10 object-contain" alt="" src={status.lastOpened.image} />
        <div class="min-w-0">
          <p class="label-kicker text-[10px] text-sky-200">{$t('winterfest.lastOpened')}</p>
          <p class="truncate font-display text-lg leading-tight">{status.lastOpened.name}</p>
        </div>
      </div>
    {:else if status?.unknownClaimed.length}
      <p
        class="winterfest-pop absolute top-3 left-3 z-10 max-w-xs rounded-lg border border-sky-200/30 bg-black/70 px-3 py-2 text-xs text-sky-50 shadow-lg backdrop-blur-sm"
      >
        {$t('winterfest.markOwnedHint')}
      </p>
    {/if}
    <label
      class="absolute top-3 right-3 z-10 flex cursor-pointer items-center gap-2 rounded-md bg-black/60 px-3 py-2 text-xs text-white backdrop-blur-sm"
      for="winterfestAuto"
      title={$t('winterfest.autoDescription')}
    >
      <span class="font-semibold">{$t('winterfest.auto')}</span>
      <Switch id="winterfestAuto" checked={autoClaim} onCheckedChange={toggleAutoClaim} />
    </label>
    <div class="relative flex h-full flex-col items-end justify-end gap-3 p-5 text-right">
      <div class="space-y-1">
        <h2 class="sr-only">{winterfest.name}</h2>
        <p class="label-kicker flex items-center justify-end gap-1.5 text-sky-200">
          <SnowflakeIcon class="size-3.5" />
          {live ? $t('winterfest.endsAt', { date: endsAt }) : $t('winterfest.ended')}
        </p>
        <p class="font-display text-2xl leading-none text-white drop-shadow">
          {$t('winterfest.progress', { owned: ownedCount, total: rewards.length })}
        </p>
        <div class="flex justify-end gap-1 pt-1" aria-hidden="true">
          {#each rewards as _, index (index)}
            <GiftIcon
              class="size-4 {index < ownedCount
                ? 'text-amber-300 drop-shadow-[0_0_4px_rgba(252,211,77,0.8)]'
                : 'text-white/25'}"
            />
          {/each}
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <span class="flex items-center gap-1.5 rounded-md bg-black/55 px-3 py-2 text-sm text-white">
          <KeyRoundIcon class="size-4 text-amber-300" />
          <span class="font-semibold tabular-nums">{status?.keys ?? '–'}</span>
          {$t('winterfest.keys')}
        </span>
        <Button
          disabled={!live || !$activeAccount || !!opening || loading || !status?.keys}
          loading={opening === 'all'}
          loadingText={$t('winterfest.opening')}
          onclick={() => open()}
          type="button"
        >
          <GiftIcon class="size-4" />
          {$t('winterfest.openAll')}
        </Button>
      </div>
    </div>
  </section>

  {#if !$activeAccount}
    <HudPanel class="p-4 text-sm text-muted-foreground">{$t('winterfest.loginHint')}</HudPanel>
  {:else if status && !status.graphId && live}
    <HudPanel class="p-4 text-sm text-muted-foreground">{$t('winterfest.notStarted')}</HudPanel>
  {/if}

  {#if loading && !status}
    <PageLoading label={$t('loading')} />
  {/if}

  <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5" class:hidden={loading && !status}>
    {#each rewards as reward (reward.templateId)}
      <article
        class="group flex flex-col overflow-hidden rounded-md border {reward.owned
          ? 'border-emerald-400 ring-2 ring-emerald-400/70'
          : 'border-border/40'}"
        style={rarityBackgroundStyle({ rarity: reward.rarity })}
      >
        <div class="relative">
          <img
            class="aspect-square w-full object-contain p-1 {reward.owned ? '' : 'saturate-75'}"
            alt={reward.name}
            loading="lazy"
            src={reward.image}
          />
          {#if reward.owned}
            <span
              class="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-bold text-slate-900 uppercase shadow"
            >
              <CheckIcon class="size-3.5" />
              {$t('winterfest.owned')}
            </span>
          {:else if reward.type === 'outfit'}
            <span class="absolute top-2 left-2 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-black uppercase">
              {$t('winterfest.priority')}
            </span>
          {/if}
        </div>
        <div class="mt-auto space-y-1 bg-black/75 px-2 py-2 text-white">
          <p class="truncate text-xs font-semibold">{reward.name}</p>
          <p class="text-[10px] text-white/70">{$t(`winterfest.types.${reward.type}` as 'winterfest.types.outfit')}</p>
          {#if !reward.owned && reward.nodeId && live}
            <Button
              class="h-7 w-full text-xs"
              disabled={!!opening || !status?.keys}
              loading={opening === reward.nodeId}
              onclick={() => open(reward.nodeId!)}
              size="sm"
              type="button"
              variant="secondary"
            >
              {$t('winterfest.openThis')}
            </Button>
          {:else if !reward.owned && status?.unknownClaimed.length}
            <Button
              class="h-7 w-full text-xs opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
              onclick={() => markOwned(reward.templateId)}
              size="sm"
              type="button"
              variant="ghost"
            >
              <CheckIcon class="size-3.5" />
              {$t('winterfest.markOwned')}
            </Button>
          {/if}
        </div>
      </article>
    {/each}
  </div>

  <p class="text-xs text-muted-foreground">{$t('winterfest.howItWorks')}</p>

  <!-- Raw reward-graph dump for debugging; hidden in release builds. -->
  {#if import.meta.env.DEV && status?.graph}
    <details class="hud-panel px-4 py-2 text-xs text-muted-foreground">
      <summary>{$t('winterfest.diagnostics')}</summary>
      <div class="mt-2 flex justify-end">
        <Button onclick={copyDiagnostics} size="sm" type="button" variant="ghost">
          {$t('winterfest.copyDiagnostics')}
        </Button>
      </div>
      {#if status.related.length}
        <p class="mt-2 break-all">{status.related.join(', ')}</p>
      {/if}
      <pre class="max-h-72 overflow-auto whitespace-pre-wrap break-all">{JSON.stringify(status.graph, null, 2)}</pre>
    </details>
  {/if}
</PageContent>

<style>
  .winterfest-pop {
    animation: winterfest-pop 0.45s cubic-bezier(0.3, 1.4, 0.5, 1) both;
  }

  @keyframes winterfest-pop {
    from {
      opacity: 0;
      transform: translateY(-8px) scale(0.92);
    }
  }
</style>
