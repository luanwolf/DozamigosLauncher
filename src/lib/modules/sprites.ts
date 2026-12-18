import season from '$lib/data/season.json';
import type { AccountData } from '$types/account';

export type SpriteRarity = 'rare' | 'epic' | 'legendary' | 'mythic';
export type SpriteVariant =
  | 'base'
  | 'gold'
  | 'cheat-master'
  | 'loot-hacker'
  | 'bounty-hunter'
  | 'trick-or-treat'
  | 'fortune'
  | 'cursed'
  | 'frozen'
  | 'infinite'
  | 'out-of-time'
  | 'gummy'
  | 'galaxy'
  | 'quack'
  | 'gem'
  | 'holofoil'
  | 'cube';

export type SpriteFamily = {
  slug: string;
  imageSlug?: string;
  imageUrl?: string;
  fortuneImageUrl?: string;
  /** Only when the art does not follow the `<base>_Cursed_L` / `<base>_LiquidGold_L` naming. */
  cursedImageUrl?: string;
  goldImageUrl?: string;
  name: string;
  rarity: SpriteRarity;
  ability: string;
  variants: Exclude<SpriteVariant, 'base'>[];
};

export type SpriteEntry = SpriteFamily & {
  key: string;
  variant: SpriteVariant;
  image: string;
};

/** Message key under `sprites.variants.*` for each variant. */
export const SPRITE_VARIANT_KEYS: Record<SpriteVariant, string> = {
  base: 'base',
  gold: 'gold',
  'cheat-master': 'cheatMaster',
  'loot-hacker': 'lootHacker',
  'bounty-hunter': 'bountyHunter',
  'trick-or-treat': 'trickOrTreat',
  fortune: 'fortune',
  cursed: 'cursed',
  frozen: 'frozen',
  infinite: 'infinite',
  'out-of-time': 'outOfTime',
  gummy: 'gummy',
  galaxy: 'galaxy',
  quack: 'quack',
  gem: 'gem',
  holofoil: 'holofoil',
  cube: 'cube'
};

const IMAGE_ROOT = '/elementals';

const RARITY_TOP: Record<SpriteRarity, string> = {
  rare: '#104273',
  epic: '#4d1566',
  legendary: '#743e0a',
  mythic: '#a89442'
};

const VARIANT_TEXTURE: Partial<Record<SpriteVariant, string>> = {
  gold: 'gold',
  gummy: 'candy',
  galaxy: 'galaxy',
  gem: 'gem',
  holofoil: 'holofoil',
  cube: 'cube',
  quack: 'quack',
  infinite: 'i'
};

export type SpriteCardTheme = {
  /** Top-to-bottom gradient behind the art, as [offset 0–1, color]. */
  stops: [number, string][];
  /** Variant texture that fades out downwards, drawn over the gradient. */
  texture: string | null;
};

/** Card art behind a sprite, same as Fortnite.GG: rarity gradient, or the variant's own gradient/texture. */
export function spriteCardTheme(entry: Pick<SpriteEntry, 'rarity' | 'variant'>): SpriteCardTheme {
  const texture = VARIANT_TEXTURE[entry.variant];
  const stops: [number, string][] =
    entry.variant === 'frozen'
      ? [[0, '#3d8fc4'], [0.45, '#1f5a86'], [1, 'transparent']]
      : entry.variant === 'out-of-time'
        ? [[0, '#3a2a9e'], [0.45, '#5b2f8f'], [1, 'transparent']]
        : [[0, RARITY_TOP[entry.rarity]], [1, 'transparent']];
  return { stops, texture: texture ? `${IMAGE_ROOT}/backgrounds/${texture}.webp` : null };
}
/** Album rows (and the variant filter) for the current season, from season.json. */
export const SPRITE_EXPORT_VARIANTS = season.sprites.exportVariants as SpriteVariant[];

/** Left → right: rare → epic → legendary → mythic. */
// Season data lives in $lib/data/season.json; empty lists show the "coming after the update" notice.
export const SPRITE_EXPORT_ORDER: readonly string[] = season.sprites.exportOrder;

export const SPRITE_FAMILIES: SpriteFamily[] = season.sprites.families as SpriteFamily[];

/** Short label for export tiles (drops the leading "Elemental …"). */
export function spriteShortName(name: string) {
  return name.replace(/^Elemental(?: de| da| do| dos)?\s+/i, '').trim() || name;
}

const FAMILY_BY_COMPACT: Record<string, string> = Object.fromEntries(
  SPRITE_FAMILIES.map((family) => [family.slug.replace(/-/g, ''), family.slug])
);

function lookupSpriteStem(stem: string): string | null {
  return SPRITE_RELIC_FAMILIES[stem] ?? FAMILY_BY_COMPACT[stem] ?? null;
}

/** Map Epic / api-fortnite ids (`KlomboSprite`, `Mega_Man`, `ESD_WinnerDSprite`, tokens) onto launcher slugs. */
export function mapApiSpriteFamilyId(id: string): string | null {
  const stem = id
    .replace(/Sprite$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!stem) return null;
  const direct = lookupSpriteStem(stem);
  if (direct) return direct;
  // ponytail: wiki item ids are ESD_<Name>Sprite. Ceiling: a family whose compact name starts with "esd" needs an explicit alias.
  if (stem.startsWith('esd')) return lookupSpriteStem(stem.slice(3));
  return null;
}

function spriteVariantImage(family: SpriteFamily, variant: SpriteVariant) {
  if (variant === 'base') return family.imageUrl ?? `${IMAGE_ROOT}/${family.slug}-sprite.webp`;
  if (variant === 'fortune' && family.fortuneImageUrl) return family.fortuneImageUrl;
  if (variant === 'cursed' && family.cursedImageUrl) return family.cursedImageUrl;
  if (variant === 'gold' && family.goldImageUrl) return family.goldImageUrl;
  // shortcut: current-season art is the base file with _Cursed_ / _LiquidGold_ before _L. Odd stems set their own URL above.
  if ((variant === 'cursed' || variant === 'gold') && family.imageUrl?.endsWith('_L.webp')) {
    return family.imageUrl.replace(/_L\.webp$/, variant === 'gold' ? '_LiquidGold_L.webp' : '_Cursed_L.webp');
  }
  return `${IMAGE_ROOT}/variants/${family.imageSlug ?? family.slug}__${variant}.webp`;
}

export const SPRITE_ENTRIES: SpriteEntry[] = SPRITE_FAMILIES.flatMap((family) => [
  {
    ...family,
    key: `${family.slug}:base`,
    variant: 'base' as const,
    image: spriteVariantImage(family, 'base')
  },
  ...family.variants.map((variant) => ({
    ...family,
    key: `${family.slug}:${variant}`,
    variant,
    image: spriteVariantImage(family, variant)
  }))
]);

export type SpriteCollection = {
  extracted: string[];
  mastered: string[];
};

export function updateSpriteCollection(
  collection: SpriteCollection,
  key: string,
  field: 'extracted' | 'mastered',
  checked: boolean
): SpriteCollection {
  const extracted = new Set(collection.extracted);
  const mastered = new Set(collection.mastered);
  if (field === 'extracted') {
    if (checked) extracted.add(key);
    else {
      extracted.delete(key);
      mastered.delete(key);
    }
  } else if (checked) {
    extracted.add(key);
    mastered.add(key);
  } else {
    mastered.delete(key);
  }
  return { extracted: [...extracted], mastered: [...mastered] };
}

/** Collection marks live per Epic account (Epic does not expose per-Sprite ownership). */
export function spriteCollectionKey(accountId?: string) {
  return `dozamigos:sprites:${accountId ?? 'local'}`;
}

export function readSpriteCollection(accountId?: string): SpriteCollection {
  const saved: unknown = JSON.parse(localStorage.getItem(spriteCollectionKey(accountId)) ?? '[]');
  const valid = new Set(SPRITE_ENTRIES.map((entry) => entry.key));
  const filter = (keys: unknown) =>
    Array.isArray(keys) ? keys.filter((key): key is string => typeof key === 'string' && valid.has(key)) : [];

  // Migrate the original extracted-only checklist.
  if (Array.isArray(saved)) return { extracted: filter(saved), mastered: [] };
  if (!saved || typeof saved !== 'object') throw new Error('Invalid sprite collection');

  const collection = saved as Partial<SpriteCollection>;
  if (!Array.isArray(collection.extracted) || !Array.isArray(collection.mastered)) {
    throw new Error('Invalid sprite collection');
  }
  return {
    extracted: filter(collection.extracted),
    mastered: filter(collection.mastered)
  };
}

export function writeSpriteCollection(
  accountId: string | undefined,
  extracted: Iterable<string>,
  mastered: Iterable<string>
) {
  localStorage.setItem(
    spriteCollectionKey(accountId),
    JSON.stringify({ extracted: [...extracted], mastered: [...mastered] })
  );
}

/** Ability-code aliases. Slug match is automatic from SPRITE_FAMILIES. */
export const SPRITE_RELIC_FAMILIES: Record<string, string> = season.sprites.relicAliases;

/** Magpie / trophy suffix → album variant. Unknown tokens stay base. */
export function spriteVariantFromToken(raw: string): SpriteVariant {
  const token = raw.toLowerCase().replace(/[\s_-]/g, '');
  if (token === 'cheatmaster') return 'cheat-master';
  if (token === 'gold') return 'gold';
  if (token === 'loothacker') return 'loot-hacker';
  if (token === 'galaxy') return 'galaxy';
  if (token === 'gummy' || token === 'candy') return 'gummy';
  if (token === 'frozen') return 'frozen';
  if (token === 'infinite') return 'infinite';
  if (token === 'outoftime' || token === 'specialevent') return 'out-of-time';
  if (token === 'quack' || token === 'gem' || token === 'holofoil' || token === 'cube') return token;
  if (token === 'bountyhunter' || token === 'bounty' || token === 'reaper') return 'bounty-hunter';
  if (token === 'tricktreat' || token === 'trickortreat') return 'trick-or-treat';
  if (token === 'fortune' || token === 'jeweled') return 'fortune';
  if (token === 'cursed' || token === 'assombrado' || token === 'assombrados') return 'cursed';
  return 'base';
}

export type SpriteProgress = {
  /** Entry keys (`family:variant`) whose Mastery reward was already claimed. */
  mastered: Set<string>;
  /** Family slugs with a mastery token on the profile (quest presence is not ownership). */
  extracted: Set<string>;
};

type QuestItem = {
  templateId?: string;
  attributes?: {
    quest_state?: string;
    rewards?: { templateId?: string }[];
    premium_rewards?: { rewards?: { templateId?: string }[] };
  };
};

// ponytail: s41–s42 tokens use a duplicate index (_01), not a variant. s43+ is stem, _01 fortune, _02 cursed, _03 gold.
// Ceiling: if a later season drops the _0N suffix, stop treating it as a variant.
const MASTERY_QUEST = /^Quest:quest_s4\d_spritemastery_(redeem_)?p\d+_(q\d+)([a-z]?)$/;
const MASTERY_TOKEN = /^Token:athena_(s4\d)_spritemastery_token_([a-z0-9_]+)$/i;
const BACKBLING_QUEST = /^Quest:quest_(s4\d)_spritebackbling_([a-z0-9]+?)(?:_0([123]))?$/i;
const TROPHY_REWARD =
  /^CosmeticVariantToken:vtid_backpack_coldtrophy_([a-z0-9_]+?)(?:_(gummy|galaxy|gold|gem|holofoil|cube|quack|frozen|infinite|outoftime|cheatmaster|loothacker|bountyhunter|bounty|reaper|tricktreat|trickortreat|fortune|jeweled|cursed))?$/i;

/**
 * Epic exposes Mastery through athena quests. Dust, gizmos and per-Sprite levels live in Magpie
 * (SaveFramework / MagpieService) — not in MCP athena/collections items. Public EOS Inventory `/br`
 * only has accolades; Magpie HTTP path is undocumented (bots that show dust use a private route).
 */
export function parseSpriteProgress(profile: unknown): SpriteProgress {
  const changes = (profile as { profileChanges?: { profile?: { items?: Record<string, unknown> } }[] })?.profileChanges;
  const quests = Object.values(changes?.[0]?.profile?.items ?? {})
    .map((item) => item as QuestItem)
    .map((quest) => ({ quest, match: quest.templateId?.match(MASTERY_QUEST) }))
    .filter((entry) => entry.match);

  const familyByQuest: Record<string, string> = {};
  const mastered = new Set<string>();
  const advanced = new Set<string>();

  for (const { quest, match } of quests) {
    const [, isRedeem, questId] = match!;
    const claimed = quest.attributes?.quest_state === 'Claimed';

    if (!isRedeem) {
      if (claimed) advanced.add(questId);
      continue;
    }

    const rewards = [...(quest.attributes?.rewards ?? []), ...(quest.attributes?.premium_rewards?.rewards ?? [])];
    for (const reward of rewards) {
      const trophy = reward.templateId?.match(TROPHY_REWARD);
      if (!trophy) continue;
      const family = mapApiSpriteFamilyId(trophy[1]);
      if (!family) continue;

      const variant = spriteVariantFromToken(trophy[2] ?? '');

      familyByQuest[questId] = family;
      if (claimed) mastered.add(`${family}:${variant}`);
    }
  }

  const extracted = new Set(
    Object.entries(familyByQuest)
      .filter(([questId]) => advanced.has(questId))
      .map(([, family]) => family)
  );

  // s42 lists every mastery quest as Active even if you never extracted that Sprite.
  // Through s42 the token is extraction. From s43 the token and the claimed backbling are mastery,
  // and _01/_02/_03 are fortune/cursed/gold rather than another copy of the base.
  for (const item of Object.values(changes?.[0]?.profile?.items ?? {})) {
    const quest = item as QuestItem;
    const templateId = quest.templateId ?? '';
    const tokenMatch = templateId.match(MASTERY_TOKEN);
    if (tokenMatch) {
      const tokenSeason = tokenMatch[1].toLowerCase();
      let name = tokenMatch[2];
      if (tokenSeason >= 's43') {
        const indexed = name.match(/^(.*)_0([123])$/);
        const variant = masterySuffixVariant(indexed?.[2], tokenSeason);
        if (indexed) name = indexed[1];
        const family = mapApiSpriteFamilyId(name);
        if (!family) continue;
        mastered.add(`${family}:${variant}`);
        if (variant === 'base') extracted.add(family);
      } else {
        const family = mapApiSpriteFamilyId(name.replace(/_\d+$/, ''));
        if (family) extracted.add(family);
      }
      continue;
    }

    const backbling = templateId.match(BACKBLING_QUEST);
    if (!backbling || quest.attributes?.quest_state !== 'Claimed') continue;
    if (backbling[1].toLowerCase() < 's43') continue;
    const variant = masterySuffixVariant(backbling[3], backbling[1].toLowerCase());
    const family = mapApiSpriteFamilyId(backbling[2]);
    if (!family) continue;
    mastered.add(`${family}:${variant}`);
    if (variant === 'base') extracted.add(family);
  }

  return { mastered, extracted };
}

// shortcut: s44+ suffix meaning comes from season.json (frozen/infinite guessed from fortnite.gg order); fix it there if Epic differs.
const SEASON_SUFFIXES = (season.sprites as { masterySuffixes?: Record<string, SpriteVariant> }).masterySuffixes ?? {};

function masterySuffixVariant(index: string | undefined, tokenSeason = 's43'): SpriteVariant {
  if (!index) return 'base';
  if (tokenSeason > 's43') return SEASON_SUFFIXES[index] ?? 'base';
  if (index === '1') return 'fortune';
  if (index === '2') return 'cursed';
  if (index === '3') return 'gold';
  return 'base';
}

export async function fetchSpriteProgress(account: AccountData): Promise<SpriteProgress> {
  const { queryProfile } = await import('$lib/modules/mcp');
  return parseSpriteProgress(await queryProfile(account, 'athena'));
}
