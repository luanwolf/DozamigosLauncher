<script lang="ts">
  import type { ClassValue } from 'svelte/elements';
  import SnowflakeIcon from '@lucide/svelte/icons/snowflake';
  import { cn } from '$lib/utils';

  type Props = {
    label?: string;
    /** Smaller padding for inline sections. */
    compact?: boolean;
    class?: ClassValue;
  };

  const { label = '', compact = false, class: className }: Props = $props();
</script>

<div
  class={cn(
    'flex flex-col items-center justify-center gap-4 text-center',
    compact ? 'py-8' : 'py-16',
    className
  )}
  role="status"
  aria-live="polite"
  aria-busy="true"
>
  <div class={cn('relative flex items-center justify-center', compact ? 'size-14' : 'size-20')} aria-hidden="true">
    <span class="loader-glow absolute inset-0 rounded-full"></span>
    <span class="loader-ring absolute inset-0 rounded-full"></span>
    <span class="loader-ring loader-ring-inner absolute inset-[18%] rounded-full"></span>
    <SnowflakeIcon class={cn('loader-flake relative text-sky-100', compact ? 'size-5' : 'size-7')} strokeWidth={2.25} />
  </div>

  {#if label}
    <p class="font-display text-sm tracking-[0.2em] text-foreground/85 uppercase">{label}</p>
  {/if}
  <span class="loader-bar relative h-1 w-40 overflow-hidden rounded-full bg-white/10" aria-hidden="true"></span>
</div>

<style>
  /* Holo palette of the launcher (pink → primary → sky), drawn as a spinning ring with a soft glow. */
  .loader-ring {
    background: conic-gradient(
      from 0deg,
      transparent 0deg,
      oklch(0.78 0.15 350) 110deg,
      var(--primary) 220deg,
      oklch(0.86 0.1 210) 330deg,
      transparent 360deg
    );
    mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
    animation: loader-spin 1.1s linear infinite;
  }

  .loader-ring-inner {
    opacity: 0.55;
    animation-duration: 1.7s;
    animation-direction: reverse;
  }

  .loader-glow {
    background: radial-gradient(circle, oklch(0.86 0.1 210 / 0.28), transparent 70%);
    animation: loader-pulse 1.6s ease-in-out infinite;
  }

  :global(.loader-flake) {
    filter: drop-shadow(0 0 6px oklch(0.86 0.1 210 / 0.8));
    animation: loader-flake 3.2s ease-in-out infinite;
  }

  .loader-bar::after {
    content: '';
    position: absolute;
    inset: 0;
    width: 40%;
    border-radius: inherit;
    background: linear-gradient(90deg, transparent, var(--primary), oklch(0.86 0.1 210), transparent);
    animation: loader-sweep 1.3s ease-in-out infinite;
  }

  @keyframes loader-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes loader-pulse {
    0%,
    100% {
      transform: scale(0.85);
      opacity: 0.6;
    }
    50% {
      transform: scale(1.15);
      opacity: 1;
    }
  }

  @keyframes loader-flake {
    0%,
    100% {
      transform: rotate(0deg) scale(1);
    }
    50% {
      transform: rotate(180deg) scale(1.12);
    }
  }

  @keyframes loader-sweep {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(250%);
    }
  }
</style>
