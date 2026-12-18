<script lang="ts">
  import { toast } from 'svelte-sonner';
  import CheckIcon from '@lucide/svelte/icons/check';
  import DownloadIcon from '@lucide/svelte/icons/download';
  import SearchIcon from '@lucide/svelte/icons/search';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';
  import { HUD_PAGE_WIDTH } from '$lib/constants/page-layout';
  import { language, t } from '$lib/i18n';
  import { spriteCatalogCache } from '$lib/modules/account-data';
  import { beginExportToast } from '$lib/modules/export-toast';
  import {
    readSpriteCollection,
    SPRITE_ENTRIES,
    SPRITE_EXPORT_ORDER,
    SPRITE_EXPORT_VARIANTS,
    spriteCardTheme,
    spriteShortName,
    SPRITE_VARIANT_KEYS,
    updateSpriteCollection,
    writeSpriteCollection,
    type SpriteCollection,
    type SpriteEntry,
    type SpriteRarity,
    type SpriteVariant
  } from '$lib/modules/sprites';
  import { resolveSpriteLabel } from '$lib/modules/sprites-catalog';
  import { exportSpriteAlbumWebp } from '$lib/modules/sprites-export';
  import { accountStore } from '$lib/storage';
  import { handleError } from '$lib/utils';
  import PageActionButton from '$components/layout/PageActionButton.svelte';
  import PageContent from '$components/layout/PageContent.svelte';
  import SpritePreviewModal from '$components/modules/sprites/SpritePreviewModal.svelte';
  import { Input } from '$components/ui/input';
  import * as Select from '$components/ui/select';

  type RarityFilter = 'all' | SpriteRarity;
  type VariantFilter = 'all' | SpriteVariant;
  type StatusFilter = 'all' | 'extracted' | 'mastered' | 'missing';

  const activeAccount = accountStore.getActiveStore(false);
  const catalogState = $derived(spriteCatalogCache.get($language));

  let search = $state('');
  let rarity = $state<RarityFilter>('all');
  let variant = $state<VariantFilter>('all');
  let status = $state<StatusFilter>('all');
  let isExporting = $state(false);
  let previewEntry = $state<SpriteEntry | null>(null);
  let collection = $state<SpriteCollection>({ extracted: [], mastered: [] });
  let collectionAvailable = $state(false);
  // Tracker only: everything comes from the user's own marks, nothing is read from the account.
  const progress = $derived({
    mastered: new Set(collection.mastered),
    extracted: new Set(collection.extracted)
  });
  const catalog = $derived(catalogState.data);

  // Cards show just the sprite's own name ("Água", "Cavaleiro"), without the "Elemental" prefix.
  const labelFor = (entry: (typeof SPRITE_ENTRIES)[number]) => {
    const label = resolveSpriteLabel(entry.slug, { name: entry.name, ability: entry.ability }, catalog);
    return { ...label, name: spriteShortName(label.name) };
  };

  const variantLabels = $derived(
    Object.fromEntries(
      Object.entries(SPRITE_VARIANT_KEYS).map(([variant, key]) => [variant, $t(`sprites.variants.${key}` as 'sprites.variants.base')])
    ) as Record<SpriteVariant, string>
  );

  const rarityLabels: Record<SpriteRarity, string> = {
    rare: 'Raro',
    epic: 'Épico',
    legendary: 'Lendário',
    mythic: 'Mítico'
  };

  const statusOptions = $derived<[StatusFilter, string][]>([
    ['all', $t('sprites.filters.allStatuses')],
    ['extracted', $t('sprites.filters.onlyExtracted')],
    ['mastered', $t('sprites.filters.onlyMastered')],
    ['missing', $t('sprites.filters.onlyMissing')]
  ]);

  const isExtracted = (entry: SpriteEntry) => progress.extracted.has(entry.key) || progress.mastered.has(entry.key);

  const isMastered = (entry: SpriteEntry) => progress.mastered.has(entry.key);

  const familyOrder = Object.fromEntries(SPRITE_EXPORT_ORDER.map((slug, index) => [slug, index]));
  const variantOrder = Object.fromEntries(SPRITE_EXPORT_VARIANTS.map((value, index) => [value, index]));

  const filtered = $derived.by(() => {
    const query = search.trim().toLowerCase();
    return SPRITE_ENTRIES.filter(
      (entry) =>
        Object.hasOwn(familyOrder, entry.slug) &&
        (rarity === 'all' || entry.rarity === rarity) &&
        (variant === 'all' || entry.variant === variant) &&
        (status === 'all' ||
          (status === 'extracted' && isExtracted(entry)) ||
          (status === 'mastered' && isMastered(entry)) ||
          (status === 'missing' && !isExtracted(entry))) &&
        (!query ||
          labelFor(entry).name.toLowerCase().includes(query) ||
          entry.name.toLowerCase().includes(query) ||
          variantLabels[entry.variant].toLowerCase().includes(query))
    ).sort((a, b) => {
      const byFamily = (familyOrder[a.slug] ?? 99) - (familyOrder[b.slug] ?? 99);
      if (byFamily !== 0) return byFamily;
      return (variantOrder[a.variant] ?? 99) - (variantOrder[b.variant] ?? 99);
    });
  });

  // Same card art as Fortnite.GG (shared with the export image).
  const artBackground = (entry: SpriteEntry) =>
    `background: linear-gradient(${spriteCardTheme(entry)
      .stops.map(([offset, color]) => `${color} ${offset * 100}%`)
      .join(', ')})`;

  function setCollection(entry: SpriteEntry, field: 'extracted' | 'mastered', input: HTMLInputElement) {
    const updated = updateSpriteCollection(collection, entry.key, field, input.checked);
    try {
      writeSpriteCollection($activeAccount?.accountId, updated.extracted, updated.mastered);
      collection = updated;
    } catch (error) {
      input.checked = field === 'extracted' ? isExtracted(entry) : isMastered(entry);
      handleError({ error, message: $t('sprites.collection.saveFailed'), account: $activeAccount ?? undefined });
    }
  }

  async function exportCollection() {
    if (isExporting) return;

    const ownedKeys = new Set<string>([...progress.extracted, ...progress.mastered]);
    const masteredKeys = new Set<string>(progress.mastered);

    isExporting = true;
    const exportToast = beginExportToast();
    exportToast.progress($t('sprites.export.progress', { percent: 0 }));
    try {
      const result = await exportSpriteAlbumWebp({
        accountLabel: $activeAccount?.displayName ?? $t('sprites.collection.localName'),
        ownedKeys,
        masteredKeys,
        missingOnly: status === 'missing',
        locale: $language,
        catalog,
        onProgress: ({ done, total }) => {
          exportToast.progress(
            $t('sprites.export.progress', { percent: total > 0 ? Math.round((done / total) * 100) : 0 })
          );
        }
      });
      if (result.path) {
        exportToast.done(
          $t('sprites.export.done', { count: status === 'missing' ? result.count : result.owned, total: result.count }),
          result.path,
          $t('sprites.export.open')
        );
      } else {
        exportToast.fail();
        toast.success($t('sprites.export.done', { count: status === 'missing' ? result.count : result.owned, total: result.count }));
      }
    } catch (error) {
      exportToast.fail();
      handleError({ error, message: $t('sprites.export.failed'), account: $activeAccount ?? undefined });
    } finally {
      isExporting = false;
    }
  }

  $effect(() => {
    void spriteCatalogCache.ensure($language);
  });

  $effect(() => {
    const account = $activeAccount;
    try {
      collection = readSpriteCollection(account?.accountId);
      collectionAvailable = true;
    } catch (error) {
      collection = { extracted: [], mastered: [] };
      collectionAvailable = false;
      handleError({ error, message: $t('sprites.collection.loadFailed'), account: account ?? undefined });
    }
  });
</script>

<PageContent
  center
  centerClass={HUD_PAGE_WIDTH}
  description={$t('sprites.page.description')}
  title={$t('sprites.page.title')}
>
  {#snippet actions()}
    {#if SPRITE_ENTRIES.length}
      <PageActionButton
        disabled={isExporting || !collectionAvailable}
        label={$t('sprites.export.button')}
        loading={isExporting}
        onclick={() => exportCollection()}
      >
        <DownloadIcon class="size-4" />
      </PageActionButton>
    {/if}
  {/snippet}

  {#if !SPRITE_ENTRIES.length}
    <div class="hud-panel flex flex-col items-center gap-3 px-6 py-14 text-center">
      <SparklesIcon class="size-10 text-primary" />
      <h2 class="text-holo font-display text-2xl leading-none">{$t('sprites.empty.title')}</h2>
      <p class="max-w-md text-sm text-muted-foreground">{$t('sprites.empty.description')}</p>
    </div>
  {:else}
    <div class="grid gap-2 md:grid-cols-[minmax(0,1fr)_180px_180px_180px]">
      <div class="relative">
        <SearchIcon class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input class="pl-9" placeholder={$t('sprites.search')} bind:value={search} />
      </div>
      <Select.Root type="single" value={status} onValueChange={(value) => (status = value as StatusFilter)}>
        <Select.Trigger class="w-full">{statusOptions.find(([value]) => value === status)?.[1]}</Select.Trigger>
        <Select.Content>
          {#each statusOptions as [value, label] (value)}
            <Select.Item {value}>{label}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
      <Select.Root type="single" value={rarity} onValueChange={(value) => (rarity = value as RarityFilter)}>
        <Select.Trigger class="w-full">
          {rarity === 'all' ? $t('sprites.filters.allRarities') : rarityLabels[rarity]}
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="all">{$t('sprites.filters.allRarities')}</Select.Item>
          {#each Object.entries(rarityLabels) as [value, label] (value)}
            <Select.Item {value}>{label}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
      <Select.Root type="single" value={variant} onValueChange={(value) => (variant = value as VariantFilter)}>
        <Select.Trigger class="w-full">
          {variant === 'all' ? $t('sprites.filters.allVariants') : variantLabels[variant]}
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="all">{$t('sprites.filters.allVariants')}</Select.Item>
          {#each SPRITE_EXPORT_VARIANTS as value (value)}
            <Select.Item {value}>{variantLabels[value]}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
    </div>

    <p class="text-xs text-muted-foreground">
      {$t('sprites.results', { count: filtered.length })}
    </p>

    <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {#each filtered as entry (entry.key)}
        {@const labels = labelFor(entry)}
        {@const owned = isExtracted(entry)}
        {@const hasMastery = isMastered(entry)}
        <article
          class="group flex flex-col overflow-hidden rounded-xl bg-[rgba(20,21,24,0.55)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)] {hasMastery
            ? 'ring-2 ring-[#fce51e] ring-inset'
            : owned
              ? 'ring-2 ring-[#5fdc4c] ring-inset'
              : ''}"
        >
          <button
            type="button"
            class="relative flex w-full flex-1 flex-col text-left transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            onclick={() => {
              previewEntry = entry;
            }}
          >
            <div class="relative isolate" style={artBackground(entry)}>
              {#if spriteCardTheme(entry).texture}
                <img
                  class="absolute inset-0 -z-10 size-full object-cover [mask-image:linear-gradient(to_top,transparent_2%,black_95%)]"
                  alt=""
                  loading="lazy"
                  src={spriteCardTheme(entry).texture}
                />
              {/if}
              <img
                class="aspect-square w-full shrink-0 object-contain p-1 drop-shadow-[10px_12px_12px_rgba(0,0,0,0.4)]"
                alt={labels.name}
                loading="lazy"
                src={entry.image}
              />
              {#if hasMastery}
                <span
                  class="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#fce51e]/20 to-transparent to-55%"
                ></span>
                <img
                  class="pointer-events-none absolute top-[6%] left-[54%] z-10 h-[21px] w-[31px] [filter:drop-shadow(0_1px_1px_rgba(0,0,0,0.7))_drop-shadow(0_2px_4px_rgba(0,0,0,0.5))]"
                  title={$t('sprites.mastery.mastered')}
                  alt=""
                  src="/elementals/mastery-crown.png"
                />
              {:else if owned}
                <span
                  class="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow"
                  title={$t('sprites.extracted')}
                >
                  <CheckIcon class="size-4" />
                </span>
              {/if}
            </div>
            <div class="mt-auto flex-1 space-y-0.5 px-2 pt-2 pb-2 text-white">
              <p class="truncate text-xs font-semibold">{labels.name}</p>
              <p class="text-[10px] text-white/70">
                {variantLabels[entry.variant]} · {rarityLabels[entry.rarity]}
              </p>
            </div>
          </button>
          <div class="flex flex-wrap gap-x-3 gap-y-1 border-t border-white/5 px-2 py-2 text-xs text-white">
            <label class="flex cursor-pointer items-center gap-1">
              <input
                type="checkbox"
                checked={owned}
                disabled={!collectionAvailable}
                aria-label={$t('sprites.collection.ownedLabel', {
                  name: labels.name,
                  variant: variantLabels[entry.variant]
                })}
                onchange={(event) => setCollection(entry, 'extracted', event.currentTarget)}
              />
              {$t('sprites.collection.owned')}
            </label>
            <label class="flex cursor-pointer items-center gap-1">
              <input
                type="checkbox"
                checked={hasMastery}
                disabled={!collectionAvailable}
                aria-label={$t('sprites.collection.masteredLabel', {
                  name: labels.name,
                  variant: variantLabels[entry.variant]
                })}
                onchange={(event) => setCollection(entry, 'mastered', event.currentTarget)}
              />
              {$t('sprites.mastery.mastered')}
            </label>
          </div>
        </article>
      {/each}
    </div>
  {/if}
</PageContent>

<SpritePreviewModal {variantLabels} {rarityLabels} {catalog} bind:entry={previewEntry} />
