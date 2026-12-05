<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Label } from '$components/ui/label';

  type Props = {
    title: string;
    description?: string;
    labelFor?: string;
    orientation: 'horizontal' | 'vertical';
    children: Snippet;
  };

  const { title, description, labelFor, orientation, children }: Props = $props();
</script>

<div
  class={[
    'rounded-lg border border-border/30 bg-background/30 px-4 py-3.5',
    orientation === 'horizontal' ? 'flex flex-row items-center justify-between gap-x-6' : 'flex flex-col gap-y-3'
  ]}
>
  <Label class="flex min-w-0 flex-col items-start gap-1" for={labelFor}>
    <span class="text-[0.95rem] leading-tight font-semibold text-foreground">{title}</span>
    {#if description}
      <span class="text-[0.8rem] leading-snug font-normal text-muted-foreground">{description}</span>
    {/if}
  </Label>

  <div class={orientation === 'horizontal' ? 'shrink-0' : 'w-full'}>
    {@render children()}
  </div>
</div>
