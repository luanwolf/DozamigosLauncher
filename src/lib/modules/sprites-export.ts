import {
  APP_ICON_URL,
  APP_NAME,
  DISPLAY_FONT,
  ensureDisplayFont,
  fillOutlinedText,
  fillRarityBackground,
  fitText,
  loadBitmap,
  loadRarityBackground,
  roundRect,
  sanitizeFilename,
  saveExportBlob,
  UI_FONT
} from '$lib/modules/locker-export';
import {
  SPRITE_ENTRIES,
  SPRITE_EXPORT_ORDER,
  SPRITE_EXPORT_VARIANTS,
  SPRITE_FAMILIES,
  spriteShortName,
  type SpriteEntry,
  type SpriteFamily,
  type SpriteRarity,
  type SpriteVariant
} from '$lib/modules/sprites';
import { SPRITE_DUST_ICON, type SpriteResources } from '$lib/modules/sprites-account';
import { fetchSpriteCatalogLabels, resolveSpriteLabel, type SpriteCatalogLabels } from '$lib/modules/sprites-catalog';
import { m } from '$lib/paraglide/messages';
import type { Locale } from '$lib/paraglide/runtime';

const MASTERY_CROWN_URL = '/elementals/mastery-crown.webp';

function variantRowLabel(variant: SpriteVariant, locale: Locale): string {
  if (variant === 'cursed') return String(m['sprites.variants.cursed']({}, { locale })).toUpperCase();
  if (variant === 'fortune') return String(m['sprites.variants.fortune']({}, { locale })).toUpperCase();
  if (variant === 'bounty-hunter') return String(m['sprites.variants.bountyHunter']({}, { locale })).toUpperCase();
  if (variant === 'trick-or-treat') return String(m['sprites.variants.trickOrTreat']({}, { locale })).toUpperCase();
  if (variant === 'loot-hacker') return String(m['sprites.variants.lootHacker']({}, { locale })).toUpperCase();
  if (variant === 'cheat-master') return String(m['sprites.variants.cheatMaster']({}, { locale })).toUpperCase();
  if (variant === 'gold') return String(m['sprites.variants.gold']({}, { locale })).toUpperCase();
  return String(m['sprites.variants.base']({}, { locale })).toUpperCase();
}

const GOLD_BAR = '#f5c542';
const BOUNTY_BAR = '#e879f9';
const TRICK_BAR = '#f97316';
const CURSED_BAR = '#7c3aed';

const RARITY_BAR: Record<SpriteRarity, string> = {
  rare: '#3d9bf7',
  epic: '#9b59d0',
  legendary: '#e67e22',
  mythic: '#f1c40f'
};

/** Logical CSS px; canvas at SCALE keeps 512 art near 1:1 (CELL*SCALE≈504). */
const SCALE = 3;
const CELL = 168;
const GAP = 12;
const PAD = 32;
const HEADER = 168;
const FOOTER = 56;
const LABEL_COL = 44;
const NAME_ROW = 36;
const BAR_H = 8;
const CHIP_ICON = 40;
const EXPORT_WEBP_QUALITY = 0.98;

export type SpriteExportSlot = {
  family: SpriteFamily;
  entry: SpriteEntry | null;
  owned: boolean;
  mastered: boolean;
  level?: number;
  slot: number;
};

export type SpriteExportOptions = {
  accountLabel: string;
  ownedKeys: ReadonlySet<string>;
  masteredKeys?: ReadonlySet<string>;
  levels?: Record<string, number>;
  resources?: SpriteResources;
  locale?: Locale;
  catalog?: SpriteCatalogLabels | null;
  onProgress?: (progress: { done: number; total: number }) => void;
};

export type SpriteExportResult = {
  count: number;
  owned: number;
  path: string;
};

function entryFor(slug: string, variant: SpriteVariant): SpriteEntry | null {
  return SPRITE_ENTRIES.find((item) => item.slug === slug && item.variant === variant) ?? null;
}

function isOwned(entry: SpriteEntry | null, ownedKeys: ReadonlySet<string>) {
  if (!entry) return false;
  if (ownedKeys.has(entry.key)) return true;
  if (entry.variant === 'base' && ownedKeys.has(entry.slug)) return true;
  return false;
}

/** Keep a blank slot when a family has no variant. */
export function buildSpriteExportSlots(
  ownedKeys: ReadonlySet<string>,
  levels: Record<string, number> = {},
  masteredKeys: ReadonlySet<string> = new Set()
): SpriteExportSlot[] {
  const slots: SpriteExportSlot[] = [];
  let slot = 1;
  for (const variant of SPRITE_EXPORT_VARIANTS) {
    for (const slug of SPRITE_EXPORT_ORDER) {
      const entry = entryFor(slug, variant);
      const family = SPRITE_FAMILIES.find((item) => item.slug === slug);
      if (!family) throw new Error('Missing sprite family ' + slug);
      slots.push({
        family,
        entry,
        owned: isOwned(entry, ownedKeys),
        mastered: !!entry && masteredKeys.has(entry.key),
        level: entry ? levels[entry.key] : undefined,
        slot: slot++
      });
    }
  }
  return slots;
}

function exportColumnLabel(slug: string, catalog: SpriteCatalogLabels | null): string {
  const family = SPRITE_FAMILIES.find((item) => item.slug === slug);
  const { name } = resolveSpriteLabel(slug, { name: family?.name ?? slug, ability: family?.ability ?? '' }, catalog);
  return spriteShortName(name).toUpperCase();
}

function drawRainbowBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  const stops = ['#ff0040', '#ff8c00', '#ffef00', '#00e676', '#00b0ff', '#7c4dff'];
  stops.forEach((color, i) => grad.addColorStop(i / (stops.length - 1), color));
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);
}

function drawVerticalLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, height: number) {
  ctx.save();
  ctx.translate(x, y + height / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '800 18px ' + DISPLAY_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0, height - 8);
  ctx.restore();
}

/** Fortniters chips: quantity then icon. */
function paintChip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  icon: ImageBitmap | null,
  value: number,
  fallback: string
) {
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px ' + UI_FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const label = String(value);
  ctx.fillText(label, x, y + CHIP_ICON / 2);
  const textW = ctx.measureText(label).width;
  const iconX = x + textW + 6;
  if (icon) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(icon, iconX, y, CHIP_ICON, CHIP_ICON);
  } else {
    ctx.fillStyle = fallback;
    roundRect(ctx, iconX, y, CHIP_ICON, CHIP_ICON, 8);
    ctx.fill();
  }
  return textW + 6 + CHIP_ICON;
}

/**
 * Fortniters-style album: username, X/36, dust + gizmos, one row per SPRITE_EXPORT_VARIANTS entry.
 * Rendered at 3× so 512px sprite art stays sharp on the card.
 */
export async function exportSpriteAlbumWebp(options: SpriteExportOptions): Promise<SpriteExportResult> {
  const {
    accountLabel,
    ownedKeys,
    masteredKeys = new Set(),
    levels = {},
    resources,
    locale = 'pt-br',
    catalog,
    onProgress
  } = options;
  await ensureDisplayFont();

  const labelCatalog = catalog ?? (await fetchSpriteCatalogLabels(locale));

  const slots = buildSpriteExportSlots(ownedKeys, levels, masteredKeys);
  const ownedCount = slots.filter((slot) => slot.owned).length;

  const cols = SPRITE_EXPORT_ORDER.length;
  const rows = SPRITE_EXPORT_VARIANTS.length;
  const slotCount = slots.filter((slot) => slot.entry).length;
  const gridW = cols * CELL + (cols - 1) * GAP;
  const gridH = rows * CELL + (rows - 1) * GAP;
  const width = PAD * 2 + LABEL_COL + gridW;
  const height = HEADER + PAD + NAME_ROW + gridH + PAD + FOOTER;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * SCALE);
  canvas.height = Math.round(height * SCALE);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.fillStyle = '#0a1628';
  ctx.fillRect(0, 0, width, height);

  const title = accountLabel.trim() || 'Sprites';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 64px ' + DISPLAY_FONT;
  fillOutlinedText(ctx, title.toUpperCase(), width / 2, 48, width - PAD * 2 - 220);

  ctx.font = '900 36px ' + DISPLAY_FONT;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  fillOutlinedText(ctx, ownedCount + '/' + slotCount + ' SPRITES', width / 2, 96, width - PAD * 2 - 220);

  if (resources) {
    const dustBmp = await loadBitmap(SPRITE_DUST_ICON);
    // Dust alone on the top-right (Fortniters layout).
    ctx.font = '700 22px ' + UI_FONT;
    const dustLabel = String(resources.dust);
    const dustBlock = ctx.measureText(dustLabel).width + 6 + CHIP_ICON;
    paintChip(ctx, width - PAD - dustBlock, 16, dustBmp, resources.dust, '#8b5cf6');
    dustBmp?.close();

    // Full S4 gizmo row under dust — always all five, even at 0.
    const gizmoBmps = await Promise.all(
      resources.gizmos.map(async (gizmo) => ({
        value: gizmo.quantity,
        bmp: gizmo.iconUrl ? await loadBitmap(gizmo.iconUrl) : null,
        color: '#5a6a8a'
      }))
    );

    let chipX = width - PAD;
    const gizmoY = 68;
    for (let i = gizmoBmps.length - 1; i >= 0; i--) {
      const chip = gizmoBmps[i];
      ctx.font = '700 22px ' + UI_FONT;
      const blockW = ctx.measureText(String(chip.value)).width + 6 + CHIP_ICON;
      chipX -= blockW;
      paintChip(ctx, chipX, gizmoY, chip.bmp, chip.value, chip.color);
      chip.bmp?.close();
      chipX -= 16;
    }
  }

  const total = slots.length;
  onProgress?.({ done: 0, total });
  let done = 0;
  const [bitmaps, backgrounds, crownBmp] = await Promise.all([
    Promise.all(
      slots.map(async (slot) => {
        const bmp = slot.entry ? await loadBitmap(slot.entry.image) : null;
        done += 1;
        onProgress?.({ done, total });
        return bmp;
      })
    ),
    Promise.all(slots.map((slot) => loadRarityBackground({ rarity: slot.family.rarity }))),
    loadBitmap(MASTERY_CROWN_URL)
  ]);

  const gridLeft = PAD + LABEL_COL;
  const gridTop = HEADER + PAD + NAME_ROW;

  ctx.font = '800 16px ' + DISPLAY_FONT;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  SPRITE_EXPORT_ORDER.forEach((slug, col) => {
    const label = exportColumnLabel(slug, labelCatalog);
    const x = gridLeft + col * (CELL + GAP) + CELL / 2;
    ctx.fillText(fitText(ctx, label, CELL - 6), x, HEADER + PAD + NAME_ROW / 2);
  });

  SPRITE_EXPORT_VARIANTS.forEach((variant, row) => {
    drawVerticalLabel(ctx, variantRowLabel(variant, locale), PAD + LABEL_COL / 2, gridTop + row * (CELL + GAP), CELL);
  });

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = gridLeft + col * (CELL + GAP);
    const y = gridTop + row * (CELL + GAP);

    ctx.save();
    roundRect(ctx, x, y, CELL, CELL, 14);
    ctx.clip();

    fillRarityBackground(ctx, x, y, CELL, CELL, { rarity: slot.family.rarity }, backgrounds[i]);

    const bmp = bitmaps[i];
    if (bmp) {
      // Near 1:1 draw (CELL*SCALE ≈ source). High-quality downsample only when needed.
      const inset = 8;
      const box = CELL - inset * 2;
      const scale = Math.min(box / bmp.width, box / bmp.height);
      const w = bmp.width * scale;
      const h = bmp.height * scale;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (!slot.owned) {
        ctx.filter = 'brightness(0)';
        ctx.globalAlpha = 0.4;
      }
      ctx.drawImage(bmp, x + (CELL - w) / 2, y + (CELL - h) / 2, w, h);
      ctx.filter = 'none';
      ctx.globalAlpha = 1;
      bmp.close();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '700 15px ' + UI_FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(String(slot.slot).padStart(2, '0'), x + 8, y + 7);

    if (slot.owned && slot.level != null) {
      ctx.textBaseline = 'bottom';
      ctx.fillText('Lvl ' + slot.level, x + 8, y + CELL - BAR_H - 8);
    }

    if (slot.mastered && crownBmp) {
      const crown = Math.round(CELL * 0.22);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(crownBmp, x + (CELL - crown) / 2, y + Math.round(CELL * 0.01), crown, crown);
    }

    if (slot.entry?.variant === 'cursed') {
      ctx.fillStyle = CURSED_BAR;
      ctx.fillRect(x, y + CELL - BAR_H, CELL, BAR_H);
    } else if (slot.entry?.variant === 'trick-or-treat') {
      ctx.fillStyle = TRICK_BAR;
      ctx.fillRect(x, y + CELL - BAR_H, CELL, BAR_H);
    } else if (slot.entry?.variant === 'bounty-hunter') {
      ctx.fillStyle = BOUNTY_BAR;
      ctx.fillRect(x, y + CELL - BAR_H, CELL, BAR_H);
    } else if (slot.entry?.variant === 'loot-hacker') {
      drawRainbowBar(ctx, x, y + CELL - BAR_H, CELL, BAR_H);
    } else if (slot.entry?.variant === 'cheat-master') {
      drawRainbowBar(ctx, x, y + CELL - BAR_H, CELL, BAR_H);
    } else if (slot.entry?.variant === 'gold' || slot.entry?.variant === 'fortune') {
      ctx.fillStyle = GOLD_BAR;
      ctx.fillRect(x, y + CELL - BAR_H, CELL, BAR_H);
    } else {
      ctx.fillStyle = RARITY_BAR[slot.family.rarity];
      ctx.fillRect(x, y + CELL - BAR_H, CELL, BAR_H);
    }

    ctx.restore();
  }

  crownBmp?.close();

  const appIcon = await loadBitmap(APP_ICON_URL);
  const footerY = height - FOOTER / 2;
  const iconSize = 28;
  ctx.font = '600 22px ' + UI_FONT;
  const brandWidth = ctx.measureText(APP_NAME).width;
  const brandGap = 8;
  const blockWidth = (appIcon ? iconSize + brandGap : 0) + brandWidth;
  let brandX = (width - blockWidth) / 2;
  if (appIcon) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(appIcon, brandX, footerY - iconSize / 2, iconSize, iconSize);
    brandX += iconSize + brandGap;
    appIcon.close();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(APP_NAME, brandX, footerY);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('WebP encode failed'))), 'image/webp', EXPORT_WEBP_QUALITY);
  });

  const filePath = await saveExportBlob(blob, 'sprites-' + sanitizeFilename(accountLabel || 'account') + '.webp');
  return { count: slotCount, owned: ownedCount, path: filePath };
}
