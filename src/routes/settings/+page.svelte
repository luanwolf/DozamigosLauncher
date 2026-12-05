<script lang="ts">
  import type { Component } from 'svelte';
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import CodeXmlIcon from '@lucide/svelte/icons/code-xml';
  import DownloadIcon from '@lucide/svelte/icons/download';
  import GlobeIcon from '@lucide/svelte/icons/globe';
  import PaletteIcon from '@lucide/svelte/icons/palette';
  import SettingsIcon from '@lucide/svelte/icons/settings';
  import UsersIcon from '@lucide/svelte/icons/users';
  import { platform } from '@tauri-apps/plugin-os';
  import { HUD_PAGE_WIDTH } from '$lib/constants/page-layout';
  import { t } from '$lib/i18n';
  import { accountStore } from '$lib/storage';
  import PageContent from '$components/layout/PageContent.svelte';
  import AccountSettings from '$components/modules/settings/categories/AccountSettings.svelte';
  import AdvancedSettings from '$components/modules/settings/categories/AdvancedSettings.svelte';
  import CustomizationSettings from '$components/modules/settings/categories/CustomizationSettings.svelte';
  import DownloaderSettings from '$components/modules/settings/categories/DownloaderSettings.svelte';
  import GeneralSettings from '$components/modules/settings/categories/GeneralSettings.svelte';
  import IntegrationsSettings from '$components/modules/settings/categories/IntegrationsSettings.svelte';
  import HudPanel from '$components/ui/hud/HudPanel.svelte';
  import * as Tabs from '$components/ui/tabs';
  import type { LucideIcon } from '$types/lucide';

  type Category = {
    id: string;
    name: string;
    hint: string;
    icon: LucideIcon;
    disabled?: boolean;
    component: Component;
  };

  const categories = $derived<Category[]>(
    [
      {
        id: 'general',
        name: $t('settings.tabs.general'),
        hint: $t('settings.tabHints.general'),
        icon: SettingsIcon,
        component: GeneralSettings
      },
      {
        id: 'customization',
        name: $t('settings.tabs.customization'),
        hint: $t('settings.tabHints.customization'),
        icon: PaletteIcon,
        disabled: !$accountStore.accounts.length,
        component: CustomizationSettings
      },
      {
        id: 'accounts',
        name: $t('settings.tabs.accounts'),
        hint: $t('settings.tabHints.accounts'),
        icon: UsersIcon,
        disabled: !$accountStore.accounts.length,
        component: AccountSettings
      },
      platform() === 'windows' && {
        id: 'downloader',
        name: $t('settings.tabs.downloader'),
        hint: $t('settings.tabHints.downloader'),
        icon: DownloadIcon,
        component: DownloaderSettings
      },
      {
        id: 'advanced',
        name: $t('settings.tabs.advanced'),
        hint: $t('settings.tabHints.advanced'),
        icon: CodeXmlIcon,
        component: AdvancedSettings
      },
      import.meta.env.DEV && {
        id: 'integrations',
        name: $t('settings.tabs.integrations'),
        hint: $t('settings.tabHints.integrations'),
        icon: GlobeIcon,
        component: IntegrationsSettings
      }
    ].filter((x) => !!x)
  );

  let tab = $state('general');

  onMount(() => {
    const q = page.url.searchParams.get('tab');
    if (q && categories.some((c) => c.id === q)) tab = q;
  });
</script>

<PageContent center centerClass={HUD_PAGE_WIDTH} description={$t('settings.description')} title={$t('settings.title')}>
  <Tabs.Root
    class="grid gap-5 md:grid-cols-[15rem_minmax(0,1fr)] md:items-start"
    orientation="vertical"
    bind:value={tab}
  >
    <Tabs.List
      class="flex h-auto w-full flex-row gap-1 overflow-x-auto bg-transparent p-0 md:sticky md:top-0 md:flex-col md:overflow-visible"
    >
      {#each categories as category (category.id)}
        <Tabs.Trigger
          class="settings-tab group h-auto w-full shrink-0 justify-start gap-3 rounded-lg px-3 py-2.5 pl-5 text-left data-[state=active]:bg-transparent data-[state=active]:shadow-none"
          disabled={category.disabled}
          value={category.id}
        >
          <category.icon class="size-4 shrink-0 text-muted-foreground group-data-[state=active]:text-primary" />
          <span class="flex min-w-0 flex-col">
            <span class="text-sm font-semibold text-foreground">{category.name}</span>
            <span class="hidden truncate text-xs font-normal text-muted-foreground md:block">
              {category.hint}
            </span>
          </span>
        </Tabs.Trigger>
      {/each}
    </Tabs.List>

    {#each categories as category (category.id)}
      <Tabs.Content class="mt-0 min-w-0" value={category.id}>
        <HudPanel>
          <header class="mb-5 border-b border-border/40 pb-4">
            <h2 class="text-holo font-display text-2xl leading-none">{category.name}</h2>
            <p class="mt-1.5 text-sm text-muted-foreground">{category.hint}</p>
          </header>
          <category.component />
        </HudPanel>
      </Tabs.Content>
    {/each}
  </Tabs.Root>
</PageContent>
