import {
  APP_ICON_URL,
  APP_NAME,
  DISPLAY_FONT,
  ensureDisplayFont,
  fillOutlinedText,
  fitText,
  loadBitmap,
  roundRect,
  sanitizeFilename,
  saveExportBlob,
  UI_FONT
} from '$lib/modules/locker-export';
import {
  SPRITE_ENTRIES,
  SPRITE_EXPORT_ORDER,
  SPRITE_VARIANT_KEYS,
  SPRITE_FAMILIES,
  spriteCardTheme,
  spriteShortName,
  type SpriteEntry,
  type SpriteVariant
} from '$lib/modules/sprites';
import { fetchSpriteCatalogLabels, resolveSpriteLabel, type SpriteCatalogLabels } from '$lib/modules/sprites-catalog';
import { m } from '$lib/paraglide/messages';
import type { Locale } from '$lib/paraglide/runtime';

const MASTERY_CROWN_URL = '/elementals/mastery-crown.png';

/** Logical px; the canvas is SCALE× so 512px art stays sharp. */
const SCALE = 2;
const COLS = 10;
const CARD = 150;
const LABEL_H = 46;
const GAP = 12;
const PAD = 32;
const HEADER = 150;
const FOOTER = 56;
const EXPORT_WEBP_QUALITY = 0.95;
const OWNED_RING = '#5fdc4c';
const MASTERED_RING = '#fce51e';
const MISSING_RING = '#ff4d4d';

export type SpriteExportOptions = {
  accountLabel: string;
  ownedKeys: ReadonlySet<string>;
  masteredKeys?: ReadonlySet<string>;
  /** Only the sprites still missing, in full colour with a red ring ("Só os que faltam" filter). */
  missingOnly?: boolean;
  locale?: Locale;
  catalog?: SpriteCatalogLabels | null;
  onProgress?: (progress: { done: number; total: number }) => void;
};

export type SpriteExportResult = {
  count: number;
  owned: number;
  path: string;
};

/** Every variant that exists, grouped by sprite in album order (no empty slots). */
export function spriteExportEntries(): SpriteEntry[] {
  return SPRITE_EXPORT_ORDER.flatMap((slug) => SPRITE_ENTRIES.filter((entry) => entry.slug === slug));
}

function isOwned(entry: SpriteEntry, ownedKeys: ReadonlySet<string>) {
  return ownedKeys.has(entry.key) || (entry.variant === 'base' && ownedKeys.has(entry.slug));
}

function spriteName(entry: SpriteEntry, catalog: SpriteCatalogLabels | null): string {
  const family = SPRITE_FAMILIES.find((item) => item.slug === entry.slug);
  return spriteShortName(
    resolveSpriteLabel(entry.slug, { name: family?.name ?? entry.slug, ability: family?.ability ?? '' }, catalog).name
  );
}

/** Card art behind the sprite: rarity/variant gradient plus the variant texture fading out downwards. */
function paintCardArt(
  ctx: CanvasRenderingContext2D,
  entry: SpriteEntry,
  texture: ImageBitmap | null,
  x: number,
  y: number,
  size: number
) {
  const { stops } = spriteCardTheme(entry);
  const grad = ctx.createLinearGradient(0, y, 0, y + size);
  for (const [offset, color] of stops) grad.addColorStop(offset, color === 'transparent' ? 'rgba(0,0,0,0)' : color);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, size, size);
  if (!texture) return;

  const px = Math.round(size * SCALE);
  const layer = new OffscreenCanvas(px, px);
  const lctx = layer.getContext('2d');
  if (!lctx) return;
  const cover = Math.max(px / texture.width, px / texture.height);
  lctx.drawImage(texture, (px - texture.width * cover) / 2, (px - texture.height * cover) / 2, texture.width * cover, texture.height * cover);
  lctx.globalCompositeOperation = 'destination-in';
  const fade = lctx.createLinearGradient(0, 0, 0, px);
  fade.addColorStop(0.05, '#000');
  fade.addColorStop(0.98, 'rgba(0,0,0,0)');
  lctx.fillStyle = fade;
  lctx.fillRect(0, 0, px, px);
  ctx.drawImage(layer, x, y, size, size);
}

function variantLabel(variant: SpriteVariant, locale: Locale): string {
  const key = `sprites.variants.${SPRITE_VARIANT_KEYS[variant]}` as 'sprites.variants.base';
  return String(m[key]({}, { locale }));
}

/**
 * Album image in the same card style as the Elementais tab: one card per existing variant,
 * grouped by sprite, owned in full colour (green ring), mastered with the crown (yellow ring).
 */
export async function exportSpriteAlbumWebp(options: SpriteExportOptions): Promise<SpriteExportResult> {
  const {
    accountLabel,
    ownedKeys,
    masteredKeys = new Set(),
    missingOnly = false,
    locale = 'pt-br',
    catalog,
    onProgress
  } = options;
  await ensureDisplayFont();
  const labelCatalog = catalog ?? (await fetchSpriteCatalogLabels(locale));

  const entries = spriteExportEntries().filter((entry) => !missingOnly || !isOwned(entry, ownedKeys));
  const ownedCount = entries.filter((entry) => isOwned(entry, ownedKeys)).length;
  const rows = Math.max(1, Math.ceil(entries.length / COLS));
  const cellH = CARD + LABEL_H;
  const width = PAD * 2 + COLS * CARD + (COLS - 1) * GAP;
  const height = HEADER + rows * cellH + (rows - 1) * GAP + PAD + FOOTER;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * SCALE);
  canvas.height = Math.round(height * SCALE);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#141a2e');
  bg.addColorStop(1, '#0b0d14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const title = accountLabel.trim() || 'Elementais';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 60px ' + DISPLAY_FONT;
  fillOutlinedText(ctx, title.toUpperCase(), width / 2, 52, width - PAD * 2);
  ctx.font = '900 32px ' + DISPLAY_FONT;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const subtitle = missingOnly ? `FALTAM ${entries.length} ELEMENTAIS` : `${ownedCount}/${entries.length} ELEMENTAIS`;
  fillOutlinedText(ctx, subtitle, width / 2, 104, width - PAD * 2);

  const total = entries.length;
  let done = 0;
  onProgress?.({ done, total });
  const textureUrls = [...new Set(entries.map((entry) => spriteCardTheme(entry).texture).filter((url): url is string => !!url))];
  const [bitmaps, textureBmps, crownBmp] = await Promise.all([
    Promise.all(
      entries.map(async (entry) => {
        const bmp = await loadBitmap(entry.image);
        onProgress?.({ done: ++done, total });
        return bmp;
      })
    ),
    Promise.all(textureUrls.map(async (url) => [url, await loadBitmap(url)] as const)),
    loadBitmap(MASTERY_CROWN_URL)
  ]);
  const textures = new Map(textureBmps);

  entries.forEach((entry, i) => {
    const x = PAD + (i % COLS) * (CARD + GAP);
    const y = HEADER + Math.floor(i / COLS) * (cellH + GAP);
    const owned = isOwned(entry, ownedKeys);
    const mastered = masteredKeys.has(entry.key);

    ctx.save();
    roundRect(ctx, x, y, CARD, cellH, 12);
    ctx.clip();
    ctx.fillStyle = '#16181d';
    ctx.fillRect(x, y, CARD, cellH);
    const texture = spriteCardTheme(entry).texture;
    paintCardArt(ctx, entry, texture ? (textures.get(texture) ?? null) : null, x, y, CARD);

    if (owned) {
      const tint = ctx.createLinearGradient(0, y + cellH, 0, y + cellH * 0.45);
      tint.addColorStop(0, mastered ? 'rgba(252,229,30,0.16)' : 'rgba(95,220,76,0.14)');
      tint.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = tint;
      ctx.fillRect(x, y, CARD, cellH);
    }

    const bmp = bitmaps[i];
    if (bmp) {
      const box = CARD - 12;
      const scale = Math.min(box / bmp.width, box / bmp.height);
      const w = bmp.width * scale;
      const h = bmp.height * scale;
      if (!owned && !missingOnly) {
        ctx.filter = 'brightness(0)';
        ctx.globalAlpha = 0.4;
      } else {
        ctx.shadowColor = 'rgba(0,0,0,0.4)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetX = 6;
        ctx.shadowOffsetY = 8;
      }
      ctx.drawImage(bmp, x + (CARD - w) / 2, y + (CARD - h) / 2 + 2, w, h);
      ctx.filter = 'none';
      ctx.globalAlpha = 1;
      ctx.shadowColor = 'transparent';
      bmp.close();
    }

    if (mastered && crownBmp) {
      // Same as the tab: the crown as drawn (already tilted), 54%/6%, with a two-layer shadow.
      const crownW = CARD * 0.19;
      const crownH = crownW * (crownBmp.height / crownBmp.width);
      const cx = x + CARD * 0.54;
      const cy = y + CARD * 0.06;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 4 * SCALE;
      ctx.shadowOffsetY = 2 * SCALE;
      ctx.drawImage(crownBmp, cx, cy, crownW, crownH);
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = 1 * SCALE;
      ctx.shadowOffsetY = 1 * SCALE;
      ctx.drawImage(crownBmp, cx, cy, crownW, crownH);
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(x, y + CARD, CARD, 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px ' + UI_FONT;
    ctx.fillText(fitText(ctx, spriteName(entry, labelCatalog), CARD - 16), x + 8, y + CARD + 20);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '500 12px ' + UI_FONT;
    ctx.fillText(fitText(ctx, variantLabel(entry.variant, locale), CARD - 16), x + 8, y + CARD + 37);
    ctx.restore();

    if (owned || mastered || missingOnly) {
      ctx.save();
      roundRect(ctx, x + 1, y + 1, CARD - 2, cellH - 2, 11);
      ctx.lineWidth = 2;
      ctx.strokeStyle = missingOnly ? MISSING_RING : mastered ? MASTERED_RING : OWNED_RING;
      ctx.stroke();
      ctx.restore();
    }
  });

  crownBmp?.close();
  for (const [, bmp] of textureBmps) bmp?.close();

  const appIcon = await loadBitmap(APP_ICON_URL);
  const footerY = height - FOOTER / 2;
  const iconSize = 28;
  ctx.font = '600 22px ' + UI_FONT;
  const brandWidth = ctx.measureText(APP_NAME).width;
  const blockWidth = (appIcon ? iconSize + 8 : 0) + brandWidth;
  let brandX = (width - blockWidth) / 2;
  if (appIcon) {
    ctx.drawImage(appIcon, brandX, footerY - iconSize / 2, iconSize, iconSize);
    brandX += iconSize + 8;
    appIcon.close();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(APP_NAME, brandX, footerY);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('WebP encode failed'))), 'image/webp', EXPORT_WEBP_QUALITY);
  });
  const filePath = await saveExportBlob(blob, (missingOnly ? 'sprites-faltando-' : 'sprites-') + sanitizeFilename(accountLabel || 'account') + '.webp');
  return { count: entries.length, owned: ownedCount, path: filePath };
}
