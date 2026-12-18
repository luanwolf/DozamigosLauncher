<script lang="ts">
  import { onMount } from 'svelte';

  let canvas: HTMLCanvasElement;

  /** Draws one flake once; every frame just stamps these bitmaps. */
  function sprite(size: number, draw: (ctx: CanvasRenderingContext2D, r: number) => void) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.translate(size / 2, size / 2);
    draw(ctx, size / 2);
    return c;
  }

  const softDot = (ctx: CanvasRenderingContext2D, r: number) => {
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.35, 'rgba(225,240,255,0.85)');
    glow.addColorStop(1, 'rgba(200,225,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-r, -r, r * 2, r * 2);
  };

  const crystal = (ctx: CanvasRenderingContext2D, r: number) => {
    ctx.strokeStyle = 'rgba(235,245,255,0.95)';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, r / 7);
    ctx.shadowColor = 'rgba(170,210,255,0.9)';
    ctx.shadowBlur = r / 2;
    const arm = r * 0.78;
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -arm);
      ctx.moveTo(0, -arm * 0.55);
      ctx.lineTo(-arm * 0.25, -arm * 0.75);
      ctx.moveTo(0, -arm * 0.55);
      ctx.lineTo(arm * 0.25, -arm * 0.75);
      ctx.stroke();
    }
  };

  onMount(() => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sprites = [sprite(16, softDot), sprite(28, crystal)];
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;

    const resize = () => {
      width = canvas.width = innerWidth;
      height = canvas.height = innerHeight;
    };
    resize();

    const count = Math.min(90, Math.round((width * height) / 16_000));
    const flakes = Array.from({ length: count }, () => {
      const crystalFlake = Math.random() < 0.3;
      const depth = Math.random(); // near flakes are bigger, faster and brighter
      return {
        img: sprites[crystalFlake ? 1 : 0],
        x: Math.random() * width,
        y: Math.random() * height,
        size: (crystalFlake ? 10 : 4) + depth * (crystalFlake ? 12 : 8),
        speed: 20 + depth * 45,
        sway: 8 + Math.random() * 18,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.2,
        angle: Math.random() * Math.PI,
        alpha: 0.55 + depth * 0.45
      };
    });

    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      // ~30 fps is plenty for falling snow and halves the work.
      if (time - last < 33) return;
      const dt = Math.min(0.1, (time - last) / 1000);
      last = time;

      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.y += f.speed * dt;
        f.phase += dt * 0.9;
        f.angle += f.spin * dt;
        const x = f.x + Math.sin(f.phase) * f.sway;
        if (f.y > height + f.size) {
          f.y = -f.size;
          f.x = Math.random() * width;
        }
        ctx.globalAlpha = f.alpha;
        ctx.setTransform(1, 0, 0, 1, x, f.y);
        ctx.rotate(f.angle);
        ctx.drawImage(f.img, -f.size / 2, -f.size / 2, f.size, f.size);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };

    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    };

    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();

    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  });
</script>

<canvas bind:this={canvas} class="pointer-events-none fixed inset-0 z-40 opacity-40" aria-hidden="true"></canvas>
