import { strict as assert } from 'node:assert';
import { m } from '$lib/paraglide/messages';
import {
  mapApiSpriteFamilyId,
  parseSpriteProgress,
  readSpriteCollection,
  SPRITE_ENTRIES,
  SPRITE_EXPORT_ORDER,
  SPRITE_EXPORT_VARIANTS,
  SPRITE_FAMILIES,
  SPRITE_RELIC_FAMILIES,
  spriteCardTheme,
  spriteShortName,
  spriteVariantFromToken,
  updateSpriteCollection,
  writeSpriteCollection
} from './sprites';
import {
  collectMagpieModuleIds,
  flattenMagpie,
  mergeMagpieItems,
  parseCreatureSpriteId,
  parseMagpieV2Inventory,
  parseRelicId,
  parseSpriteLevels,
  parseSpriteMastered,
  parseSpriteResources,
  SPRITE_GIZMO_CATALOG,
  spriteXpToLevel
} from './sprites-account';

// Current season (∞ S1): 21 families, every family in the export order, every entry with art.
assert.equal(SPRITE_FAMILIES.length, 21);
assert.equal(SPRITE_EXPORT_ORDER.length, 21);
assert.ok(SPRITE_ENTRIES.every((entry) => entry.image.startsWith('/elementals/')));
assert.equal(mapApiSpriteFamilyId('SnowmanSprite'), 'snowman');
assert.equal(mapApiSpriteFamilyId('Owl'), 'bookwyrm');
assert.equal(mapApiSpriteFamilyId('Dr'), 'triage');
const realFamilyCount = SPRITE_FAMILIES.length;

// Parsers resolve families through SPRITE_RELIC_FAMILIES, so register a fixture season there.
const FIXTURE_SLUGS = [
  'halfpeeld',
  're-pete',
  'barry-o-fish',
  'wayfinder',
  'chester',
  'kelper',
  'exmarks',
  'lil-squibbly',
  'squiplash',
  'lil-flacko',
  'lil-uzi',
  'transponder-snail',
  'sir-oscar',
  'plundarrgh',
  'sweet-dreams',
  'mini-miku',
  'zee'
];
SPRITE_FAMILIES.push(
  ...FIXTURE_SLUGS.map((slug) => ({
    slug,
    name: `Elemental ${slug}`,
    rarity: 'rare' as const,
    ability: '',
    variants: []
  }))
);
Object.assign(SPRITE_RELIC_FAMILIES, Object.fromEntries(FIXTURE_SLUGS.map((slug) => [slug.replace(/-/g, ''), slug])), {
  peelybones: 'halfpeeld',
  parrot: 're-pete',
  barreloffish: 'barry-o-fish',
  compass: 'wayfinder',
  treasurechest: 'chester',
  unbotheredfish: 'kelper',
  treasuremap: 'exmarks',
  squibbly: 'lil-squibbly',
  playmakerbrewery: 'lil-flacko',
  feedjet: 'transponder-snail',
  coinpile: 'plundarrgh',
  starlight: 'sweet-dreams',
  rookgecko: 'lil-uzi',
  piratecalamari: 'squiplash',
  whitetiger: 'sir-oscar',
  lushlyzest: 'mini-miku',
  zeropointpiece: 'zee'
});

function pascalFamily(slug: string) {
  return slug
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

for (const slug of FIXTURE_SLUGS) {
  const family = { slug };
  const compact = family.slug.replace(/-/g, '');
  const pascal = pascalFamily(family.slug);
  assert.equal(mapApiSpriteFamilyId(family.slug), family.slug, family.slug);
  assert.equal(mapApiSpriteFamilyId(family.slug.replace(/-/g, '_')), family.slug, `${family.slug} underscores`);
  assert.equal(mapApiSpriteFamilyId(`${compact}Sprite`), family.slug, `${compact}Sprite`);
  assert.deepEqual(parseRelicId(`${pascal}_Variant_A`), { family: family.slug, variant: 'base' }, pascal);
  assert.deepEqual(
    parseRelicId(`module-uuid:${pascal}Sprite_Variant_A`),
    { family: family.slug, variant: 'base' },
    `uuid:${pascal}`
  );
}
assert.equal(mapApiSpriteFamilyId('TreasureChestSprite'), 'chester');
assert.equal(mapApiSpriteFamilyId('BarrelOfFish'), 'barry-o-fish');
assert.equal(mapApiSpriteFamilyId('CompassSprite'), 'wayfinder');
assert.equal(mapApiSpriteFamilyId('SquibblySprite'), 'lil-squibbly');
assert.equal(mapApiSpriteFamilyId('ESD_CoinPileSprite'), 'plundarrgh');
assert.equal(mapApiSpriteFamilyId('FeedJet'), 'transponder-snail');
assert.equal(mapApiSpriteFamilyId('UnknownSprite'), null);
assert.equal(spriteVariantFromToken('BountyHunter'), 'bounty-hunter');
assert.equal(spriteVariantFromToken('Reaper'), 'bounty-hunter');
assert.equal(spriteVariantFromToken('TrickTreat'), 'trick-or-treat');
assert.equal(spriteVariantFromToken('Cursed'), 'cursed');
assert.equal(mapApiSpriteFamilyId('RookGecko'), 'lil-uzi');
assert.equal(spriteVariantFromToken('galaxy'), 'galaxy');
assert.equal(spriteVariantFromToken('LootHacker'), 'loot-hacker');
assert.equal(spriteVariantFromToken('Candy'), 'gummy');
assert.equal(spriteVariantFromToken('Frozen'), 'frozen');
// Every variant in the album shows up in the page's variant filter.
assert.ok(SPRITE_ENTRIES.every((entry) => SPRITE_EXPORT_VARIANTS.includes(entry.variant)));
assert.equal(SPRITE_ENTRIES.length, 70);
assert.equal(SPRITE_FAMILIES.length, realFamilyCount + FIXTURE_SLUGS.length);
assert.equal(mapApiSpriteFamilyId('PirateCalamari'), 'squiplash');
assert.equal(mapApiSpriteFamilyId('WhiteTigerSprite'), 'sir-oscar');
assert.equal(mapApiSpriteFamilyId('LushlyZest'), 'mini-miku');
assert.equal(mapApiSpriteFamilyId('ZeroPointPiece'), 'zee');
assert.equal(spriteVariantFromToken('Jeweled'), 'fortune');
assert.equal(mapApiSpriteFamilyId('PeelyBonesSprite'), 'halfpeeld');
assert.deepEqual(parseRelicId('Parrot_Variant_Jeweled'), { family: 're-pete', variant: 'fortune' });
assert.equal(spriteShortName('Elemental Chester'), 'Chester');
assert.equal(spriteShortName('Elemental Sir Oscar the Second'), 'Sir Oscar the Second');
assert.equal(spriteShortName("Elemental Lil' Uzi Vert Jr."), "Lil' Uzi Vert Jr.");

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value)
} as Storage;

writeSpriteCollection(
  'account-a',
  ['chester:base', 'plundarrgh:gold', 'nao-existe:base'],
  ['plundarrgh:gold', 'nao-existe:base']
);
assert.deepEqual(readSpriteCollection('account-a'), { extracted: [], mastered: [] });
store.set('dozamigos:sprites:broken', '{');
assert.throws(() => readSpriteCollection('broken'));
store.set('dozamigos:sprites:broken', JSON.stringify({ extracted: [] }));
assert.throws(() => readSpriteCollection('broken'));
assert.deepEqual(readSpriteCollection('account-b'), { extracted: [], mastered: [] });
let manual = updateSpriteCollection({ extracted: [], mastered: [] }, 'halfpeeld:fortune', 'mastered', true);
assert.deepEqual(manual, { extracted: ['halfpeeld:fortune'], mastered: ['halfpeeld:fortune'] });
manual = updateSpriteCollection(manual, 'halfpeeld:fortune', 'mastered', false);
assert.deepEqual(manual, { extracted: ['halfpeeld:fortune'], mastered: [] });
manual = updateSpriteCollection(manual, 'halfpeeld:fortune', 'mastered', true);
manual = updateSpriteCollection(manual, 'halfpeeld:fortune', 'extracted', false);
assert.deepEqual(manual, { extracted: [], mastered: [] });
writeSpriteCollection('account-b', ['halfpeeld:fortune'], ['halfpeeld:fortune']);
assert.deepEqual(readSpriteCollection('account-b'), { extracted: [], mastered: [] });
assert.deepEqual(readSpriteCollection('account-a'), { extracted: [], mastered: [] });
writeSpriteCollection(undefined, ['halfpeeld:base'], []);
assert.deepEqual(readSpriteCollection(), { extracted: [], mastered: [] });
assert.deepEqual(readSpriteCollection('account-b'), { extracted: [], mastered: [] });

const quest = (templateId: string, quest_state: string, reward?: string) => ({
  templateId,
  attributes: { quest_state, premium_rewards: reward ? { rewards: [{ templateId: reward }] } : undefined }
});

const progress = parseSpriteProgress({
  profileChanges: [
    {
      profile: {
        items: {
          a: quest('Quest:quest_s42_spritemastery_p01_q01', 'Claimed'),
          b: quest('Quest:quest_s42_spritemastery_p01_q01a', 'Claimed'),
          c: quest('Quest:quest_s42_spritemastery_p01_q01b', 'Active'),
          d: quest(
            'Quest:quest_s42_spritemastery_redeem_p01_q01',
            'Claimed',
            'CosmeticVariantToken:vtid_backpack_coldtrophy_treasurechest'
          ),
          e: quest(
            'Quest:quest_s42_spritemastery_redeem_p01_q01a',
            'Claimed',
            'CosmeticVariantToken:vtid_backpack_coldtrophy_treasurechest_gold'
          ),
          f: quest(
            'Quest:quest_s42_spritemastery_redeem_p01_q01b',
            'Active',
            'CosmeticVariantToken:vtid_backpack_coldtrophy_treasurechest_cheatmaster'
          ),
          g: quest('Quest:quest_s42_spritemastery_p01_q02', 'Active'),
          h: quest(
            'Quest:quest_s42_spritemastery_redeem_p01_q02',
            'Active',
            'CosmeticVariantToken:vtid_backpack_coldtrophy_coinpile'
          ),
          i: quest('Quest:quest_s42_bpquests_p01_q01', 'Claimed'),
          j: quest('Quest:quest_s42_spritemastery_p01_q03', 'Claimed'),
          k: quest(
            'Quest:quest_s42_spritemastery_redeem_p01_q03',
            'Claimed',
            'CosmeticVariantToken:vtid_backpack_coldtrophy_treasurechest_galaxy'
          )
        }
      }
    }
  ]
});

assert.deepEqual([...progress.mastered].sort(), ['chester:base', 'chester:galaxy', 'chester:gold']);
assert.deepEqual([...progress.extracted], ['chester']);

const bountyProgress = parseSpriteProgress({
  profileChanges: [
    {
      profile: {
        items: {
          a: quest('Quest:quest_s42_spritemastery_p01_q04', 'Claimed'),
          b: quest(
            'Quest:quest_s42_spritemastery_redeem_p01_q04',
            'Claimed',
            'CosmeticVariantToken:vtid_backpack_coldtrophy_starlight_bountyhunter'
          )
        }
      }
    }
  ]
});
assert.deepEqual([...bountyProgress.mastered], ['sweet-dreams:bounty-hunter']);
assert.deepEqual([...bountyProgress.extracted], ['sweet-dreams']);

console.log(`sprites self-check passed (${SPRITE_ENTRIES.length} entries)`);

for (const key of [
  'sprites.variants.base',
  'sprites.variants.gold',
  'sprites.variants.cheatMaster',
  'sprites.variants.lootHacker',
  'sprites.variants.bountyHunter',
  'sprites.variants.trickOrTreat',
  'sprites.variants.fortune',
  'sprites.variants.cursed',
  'sprites.variants.frozen',
  'sprites.variants.infinite',
  'sprites.variants.outOfTime',
  'sprites.variants.gummy',
  'sprites.variants.galaxy'
] as const) {
  assert.equal(typeof m[key], 'function', key);
  assert.ok(m[key]({}, { locale: 'pt-br' }));
}

const resourceProfile = {
  profileChanges: [
    {
      profile: {
        items: {
          a: { templateId: 'Currency:SpriteDust', quantity: 140 },
          b: { templateId: 'Item:AthenaGizmo_PortableExtractor', quantity: 4 },
          c: { templateId: 'Item:WID_RelicFinder', quantity: 2 },
          d: { templateId: 'Item:WID_FlameCeleb_Consumable_S43', quantity: 4 },
          e: { templateId: 'Item:WID_LuckyLocator', quantity: 2 },
          f: { templateId: 'Item:AthenaGizmo_ExtractionAccelerator', quantity: 2 },
          g: { templateId: 'Item:AthenaGizmo_SpicyTaco', quantity: 9 }
        },
        stats: { attributes: {} }
      }
    }
  ]
};

const resources = parseSpriteResources(resourceProfile);
assert.equal(SPRITE_GIZMO_CATALOG.length, 5);
assert.equal(resources.dust, 140);
assert.equal(resources.gizmos.length, 5);
assert.ok(resources.gizmos.every((g) => SPRITE_GIZMO_CATALOG.some((c) => c.id === g.id)));
assert.ok(resources.gizmos.some((g) => g.id === 'portable-extractor' && g.quantity === 4));
assert.ok(resources.gizmos.some((g) => g.id === 'sprite-locator' && g.quantity === 2));
assert.ok(resources.gizmos.some((g) => g.id === 'golden-fireworks' && g.quantity === 4));
assert.ok(resources.gizmos.some((g) => g.id === 'lucky-locator' && g.quantity === 2));
assert.ok(resources.gizmos.some((g) => g.id === 'extraction-accelerator' && g.quantity === 2));
assert.ok(resources.gizmos.every((g) => !/taco|llama|cheat|snack/.test(g.id)));
assert.ok(resources.gizmos.every((g) => typeof g.iconUrl === 'string' && g.iconUrl.length > 0));

// Same stacks on athena + collections must not double-count.
const duped = parseSpriteResources(resourceProfile, resourceProfile);
assert.equal(duped.dust, 140);
assert.ok(duped.gizmos.every((g) => g.quantity === (resources.gizmos.find((x) => x.id === g.id)?.quantity ?? -1)));

// Epic sometimes sends quantity as string; Override plugin ids differ from AthenaGizmo_* names.
const liveNames = {
  profileChanges: [
    {
      profile: {
        items: {
          a: { templateId: 'Currency:SpriteDust', quantity: '11000' },
          b: { templateId: 'Item:WID_RelicExtractor', quantity: '3' },
          c: { templateId: 'Item:AthenaGizmo_SmugglerExtractionKey', quantity: '1' },
          d: { templateId: 'Item:AthenaGizmo_CheatCodeFinder', quantity: '2' },
          e: { templateId: 'Item:AthenaGizmo_TacoTuesday', quantity: '4' }
        },
        stats: { attributes: {} }
      }
    }
  ]
};
const live = parseSpriteResources(liveNames);
assert.equal(live.dust, 11000);
assert.ok(live.gizmos.some((g) => g.id === 'portable-extractor' && g.quantity === 3));
assert.ok(live.gizmos.some((g) => g.id === 'extraction-accelerator' && g.quantity === 1));
assert.ok(
  live.gizmos.every((g) => g.quantity === 0 || g.id === 'portable-extractor' || g.id === 'extraction-accelerator')
);

const levelProfile = {
  profileChanges: [
    {
      profile: {
        items: {
          a: {
            templateId: 'CollectibleSprite:sprite_chester_base',
            quantity: 1,
            attributes: { level: 5 }
          }
        }
      }
    }
  ]
};
const levels = parseSpriteLevels(levelProfile);
assert.equal(levels['chester:base'], 5);

const questLevelTrap = {
  profileChanges: [
    {
      profile: {
        items: {
          a: {
            templateId: 'Quest:quest_s42_spritemastery_p01_q01',
            quantity: 1,
            attributes: { level: 1, quest_state: 'Claimed' }
          }
        }
      }
    }
  ]
};
assert.equal(parseSpriteLevels(questLevelTrap)['chester:base'], undefined);

const tokenLevelTrap = {
  profileChanges: [
    {
      profile: {
        items: {
          a: {
            templateId: 'Token:athena_s42_spritemastery_token_kelper',
            quantity: 1,
            attributes: { level: 1 }
          }
        }
      }
    }
  ]
};
assert.equal(parseSpriteLevels(tokenLevelTrap)['kelper:base'], undefined);

const magpieProfile = {
  profileChanges: [
    {
      profile: {
        items: {
          a: { templateId: 'MagpieReward_MorningBell_CosmicThunder_ExtractionPoints', quantity: 140 },
          b: { templateId: 'MagpieReward_MorningBell_RelicExtractor_S42', quantity: 4 },
          c: { templateId: 'MagpieReward_MorningBell_LlamaSupplyDrop', quantity: 2 },
          d: { templateId: 'MagpieReward_MorningBell_SmugglerExtractionKey', quantity: 2 },
          e: { templateId: 'MagpieReward_MorningBell_CheatCodeFinder', quantity: 2 },
          f: { templateId: 'MagpieReward_MorningBell_SpicyTaco', quantity: 4 },
          g: { templateId: 'UnbotheredFish_Variant_A', quantity: 1, attributes: { level: 3 } }
        },
        stats: { attributes: {} }
      }
    }
  ]
};
const magpieResources = parseSpriteResources(magpieProfile);
assert.equal(magpieResources.dust, 140);
assert.ok(magpieResources.gizmos.some((g) => g.id === 'portable-extractor' && g.quantity === 4));
assert.ok(magpieResources.gizmos.some((g) => g.id === 'extraction-accelerator' && g.quantity === 2));
assert.ok(magpieResources.gizmos.every((g) => !/taco|llama|cheat|snack/.test(g.id)));
assert.equal(parseSpriteLevels(magpieProfile)['kelper:base'], 3);

const chesterLevel = {
  profileChanges: [
    {
      profile: {
        items: {
          a: { templateId: 'CollectibleSprite:sprite_chester_base', quantity: 1, attributes: { level: 3 } }
        }
      }
    }
  ]
};
assert.equal(parseSpriteLevels(chesterLevel)['chester:base'], 3);

const familyProgress = parseSpriteProgress({
  profileChanges: [
    {
      profile: {
        items: {
          a: { templateId: 'Quest:quest_s42_spritemastery_kelper', attributes: { quest_state: 'Active' } },
          b: { templateId: 'Quest:quest_s42_spritemastery_coinpile_02', attributes: { quest_state: 'Active' } },
          c: { templateId: 'Token:athena_s42_spritemastery_token_kelper', quantity: 1 },
          d: { templateId: 'Token:athena_s42_spritemastery_token_treasuremap_01', quantity: 1 }
        }
      }
    }
  ]
});
assert.equal(familyProgress.extracted.has('kelper'), true);
assert.equal(familyProgress.extracted.has('exmarks'), true);
assert.equal(familyProgress.extracted.has('plundarrgh'), false);
assert.equal(familyProgress.mastered.has('exmarks:fortune'), false);

const treasureHunters = parseSpriteProgress({
  profileChanges: [
    {
      profile: {
        items: {
          a: { templateId: 'Token:athena_s43_spritemastery_token_peelybones', quantity: 1 },
          b: { templateId: 'Token:athena_s43_spritemastery_token_peelybones_01', quantity: 1 },
          c: { templateId: 'Token:athena_s43_spritemastery_token_rookgecko_02', quantity: 1 },
          d: { templateId: 'Token:athena_s43_spritemastery_token_coinpile_01', quantity: 1 },
          e: {
            templateId: 'Quest:quest_s43_spritebackbling_parrot',
            attributes: { quest_state: 'Claimed' }
          },
          f: {
            templateId: 'Quest:quest_s43_spritebackbling_parrot_02',
            attributes: { quest_state: 'Active' }
          }
        }
      }
    }
  ]
});
assert.equal(treasureHunters.extracted.has('halfpeeld'), true);
assert.equal(treasureHunters.extracted.has('lil-uzi'), false);
assert.equal(treasureHunters.extracted.has('plundarrgh'), false);
assert.equal(treasureHunters.mastered.has('halfpeeld:base'), true);
assert.equal(treasureHunters.mastered.has('halfpeeld:fortune'), true);
assert.equal(treasureHunters.mastered.has('halfpeeld:cursed'), false);
assert.equal(treasureHunters.mastered.has('lil-uzi:cursed'), true);
assert.equal(treasureHunters.mastered.has('lil-uzi:base'), false);
assert.equal(treasureHunters.mastered.has('plundarrgh:fortune'), true);
assert.equal(treasureHunters.mastered.has('plundarrgh:base'), false);
assert.equal(treasureHunters.mastered.has('re-pete:base'), true);
assert.equal(treasureHunters.mastered.has('re-pete:cursed'), false);

const liveTokenProgress = parseSpriteProgress({
  profileChanges: [
    {
      profile: {
        items: {
          a: { templateId: 'Token:athena_s42_spritemastery_token_compass', quantity: 1 },
          b: { templateId: 'Token:athena_s42_spritemastery_token_parrot_02', quantity: 1 },
          c: { templateId: 'Token:athena_s42_spritemastery_token_zeropointpiece', quantity: 1 },
          d: { templateId: 'Token:athena_s42_spritemastery_token_peelybones_01', quantity: 1 }
        }
      }
    }
  ]
});
assert.equal(liveTokenProgress.extracted.has('wayfinder'), true);
assert.equal(liveTokenProgress.extracted.has('re-pete'), true);
assert.equal(liveTokenProgress.extracted.has('zee'), true);
assert.equal(liveTokenProgress.extracted.has('halfpeeld'), true);

const newSpriteProgress = parseSpriteProgress({
  profileChanges: [
    {
      profile: {
        items: {
          a: { templateId: 'Token:athena_s42_spritemastery_token_piratecalamari', quantity: 1 },
          b: { templateId: 'Token:athena_s42_spritemastery_token_whitetiger_01', quantity: 1 },
          c: { templateId: 'Token:athena_s42_spritemastery_token_lushlyzest', quantity: 1 },
          d: { templateId: 'Token:athena_s42_spritemastery_token_playmakerbrewery', quantity: 1 },
          e: quest('Quest:quest_s42_spritemastery_p02_q01', 'Claimed'),
          f: quest(
            'Quest:quest_s42_spritemastery_redeem_p02_q01',
            'Claimed',
            'CosmeticVariantToken:vtid_backpack_coldtrophy_starlight_tricktreat'
          ),
          g: quest('Quest:quest_s42_spritemastery_p03_q01', 'Claimed'),
          h: quest(
            'Quest:quest_s42_spritemastery_redeem_p03_q01',
            'Claimed',
            'CosmeticVariantToken:vtid_backpack_coldtrophy_playmakerbrewery_reaper'
          )
        }
      }
    }
  ]
});
assert.equal(newSpriteProgress.extracted.has('squiplash'), true);
assert.equal(newSpriteProgress.extracted.has('sir-oscar'), true);
assert.equal(newSpriteProgress.extracted.has('mini-miku'), true);
assert.equal(newSpriteProgress.extracted.has('lil-flacko'), true);
assert.equal(newSpriteProgress.mastered.has('sweet-dreams:trick-or-treat'), true);
assert.equal(newSpriteProgress.mastered.has('lil-flacko:bounty-hunter'), true);

const catalogTokenItems = Object.fromEntries(
  SPRITE_FAMILIES.flatMap((family, i) => [
    [`t${i}`, { templateId: `Token:athena_s42_spritemastery_token_${family.slug.replace(/-/g, '_')}`, quantity: 1 }],
    [
      `s${i}`,
      { templateId: `Token:athena_s42_spritemastery_token_${family.slug.replace(/-/g, '')}sprite`, quantity: 1 }
    ]
  ])
);
const catalogTokenProgress = parseSpriteProgress({
  profileChanges: [{ profile: { items: catalogTokenItems } }]
});
for (const family of SPRITE_FAMILIES) {
  assert.equal(catalogTokenProgress.extracted.has(family.slug), true, `token ${family.slug}`);
}

const catalogLevelItems = Object.fromEntries(
  SPRITE_FAMILIES.map((family, i) => [
    `l${i}`,
    {
      templateId: `${pascalFamily(family.slug)}_Variant_A`,
      quantity: 1,
      attributes: { level: 2, ml: true }
    }
  ])
);
const catalogLevels = parseSpriteLevels({
  profileChanges: [{ profile: { items: catalogLevelItems } }]
});
const catalogMastered = parseSpriteMastered({
  profileChanges: [{ profile: { items: catalogLevelItems } }]
});
for (const family of SPRITE_FAMILIES) {
  assert.equal(catalogLevels[`${family.slug}:base`], 2, `level ${family.slug}`);
  assert.equal(catalogMastered.has(`${family.slug}:base`), true, `mastered ${family.slug}`);
}

assert.deepEqual(parseRelicId('UnbotheredFish_Variant_A'), { family: 'kelper', variant: 'base' });
assert.deepEqual(parseRelicId('RookGeckoSprite_Variant_CheatMaster'), {
  family: 'lil-uzi',
  variant: 'cheat-master'
});
assert.deepEqual(parseRelicId('StarLightSprite_Variant_BountyHunter'), {
  family: 'sweet-dreams',
  variant: 'bounty-hunter'
});
assert.deepEqual(parseRelicId('ESD_StarLightSprite_Variant_TrickTreat'), {
  family: 'sweet-dreams',
  variant: 'trick-or-treat'
});
assert.deepEqual(parseRelicId('ESD_PlaymakerBrewerySprite_Variant_Reaper'), {
  family: 'lil-flacko',
  variant: 'bounty-hunter'
});
assert.deepEqual(parseRelicId('PirateCalamariSprite_Variant_Gold'), {
  family: 'squiplash',
  variant: 'gold'
});
assert.deepEqual(parseRelicId('LushlyZest_Variant_A'), { family: 'mini-miku', variant: 'base' });
assert.deepEqual(parseRelicId('BarrelOfFishSprite_Variant_CheatMaster'), {
  family: 'barry-o-fish',
  variant: 'cheat-master'
});
assert.deepEqual(parseRelicId('Squibbly_Variant_LootHacker'), {
  family: 'lil-squibbly',
  variant: 'loot-hacker'
});
assert.deepEqual(parseRelicId('WhiteTigerSprite_Variant_Reaper'), {
  family: 'sir-oscar',
  variant: 'bounty-hunter'
});
assert.deepEqual(parseCreatureSpriteId('BR_Creature_Sprite_UnbotheredFish_TrickTreat'), {
  family: 'kelper',
  variant: 'trick-or-treat'
});
assert.deepEqual(parseRelicId('FeedJet_Variant_Bounty'), { family: 'transponder-snail', variant: 'bounty-hunter' });
assert.deepEqual(parseCreatureSpriteId('BR_Creature_Sprite_BarrelOfFish_BountyHunter'), {
  family: 'barry-o-fish',
  variant: 'bounty-hunter'
});
assert.deepEqual(parseRelicId('WayfinderSprite_Variant_LootHacker'), {
  family: 'wayfinder',
  variant: 'loot-hacker'
});
assert.deepEqual(parseRelicId('RePeteSprite_Variant_Galaxy'), {
  family: 're-pete',
  variant: 'galaxy'
});
assert.deepEqual(parseRelicId('Zero_Point_Piece_Variant_A'), {
  family: 'zee',
  variant: 'base'
});
assert.deepEqual(parseRelicId('828c9446-3eb8-497e-a282-d95b92243c14:RePeteSprite_Variant_A'), {
  family: 're-pete',
  variant: 'base'
});
assert.deepEqual(parseRelicId('ParrotSprite_Variant_Gold'), {
  family: 're-pete',
  variant: 'gold'
});
assert.deepEqual(parseRelicId('WayfinderSprite_Variant_A'), { family: 'wayfinder', variant: 'base' });
assert.deepEqual(parseRelicId('RePeteSprite_Variant_A'), { family: 're-pete', variant: 'base' });
assert.deepEqual(parseRelicId('PeelyBonesSprite_Variant_A'), { family: 'halfpeeld', variant: 'base' });
assert.deepEqual(parseRelicId('CompassSprite_Variant_A'), { family: 'wayfinder', variant: 'base' });
assert.deepEqual(parseRelicId('ParrotSprite_Variant_CheatMaster'), {
  family: 're-pete',
  variant: 'cheat-master'
});
assert.deepEqual(parseRelicId('ZeroPointPieceSprite_Variant_A'), { family: 'zee', variant: 'base' });
assert.deepEqual(parseRelicId('828c9446-3eb8-497e-a282-d95b92243c14:CompassSprite_Variant_LootHacker'), {
  family: 'wayfinder',
  variant: 'loot-hacker'
});
assert.equal(parseRelicId('Quest:quest_s42_spritemastery_kelper'), null);
assert.deepEqual(parseCreatureSpriteId('CollectableCreature:Kelper'), { family: 'kelper', variant: 'base' });
assert.deepEqual(parseCreatureSpriteId('CollectableCreatureSprite:FeedJet_Gold'), {
  family: 'transponder-snail',
  variant: 'gold'
});
assert.deepEqual(parseCreatureSpriteId('BR_Creature_Sprite_TreasureMap_Cheatmaster'), {
  family: 'exmarks',
  variant: 'cheat-master'
});
assert.deepEqual(parseCreatureSpriteId('BR_Creature_Sprite_Compass_LootHacker'), {
  family: 'wayfinder',
  variant: 'loot-hacker'
});
assert.equal(
  parseSpriteLevels({
    profileChanges: [
      {
        profile: {
          items: {
            a: { templateId: 'CollectableCreature:Kelper', quantity: 1, attributes: { level: 4 } }
          }
        }
      }
    ]
  })['kelper:base'],
  4
);
assert.equal(
  parseSpriteLevels({
    profileChanges: [
      {
        profile: {
          items: {
            a: { templateId: 'Zero_Point_Piece_Variant_A', quantity: 1, attributes: { xp: 800, level: 2 } },
            b: { templateId: 'RePeteSprite_Variant_A', quantity: 1, attributes: { ml: true, xp: 4000, level: 5 } }
          }
        }
      }
    ]
  })['zee:base'],
  2
);
assert.equal(
  parseSpriteLevels({
    profileChanges: [
      {
        profile: {
          items: {
            a: { templateId: 'RePeteSprite_Variant_A', quantity: 1, attributes: { ml: true, xp: 4000, level: 5 } }
          }
        }
      }
    ]
  })['re-pete:base'],
  5
);
assert.deepEqual(
  [
    ...parseSpriteMastered({
      profileChanges: [
        {
          profile: {
            items: {
              a: { templateId: 'RePeteSprite_Variant_A', quantity: 1, attributes: { ml: true, level: 5 } },
              b: { templateId: 'Zero_Point_Piece_Variant_A', quantity: 1, attributes: { ml: true, level: 5 } }
            }
          }
        }
      ]
    })
  ].sort(),
  ['re-pete:base', 'zee:base']
);

const flattened = flattenMagpie({
  UnbotheredFish_Variant_A: 4,
  MagpieReward_MorningBell_RelicExtractor_S42: 3
});
assert.ok(flattened.some((item) => item.templateId === 'UnbotheredFish_Variant_A' && item.quantity === 4));
assert.ok(
  flattened.some((item) => item.templateId === 'MagpieReward_MorningBell_RelicExtractor_S42' && item.quantity === 3)
);
assert.equal(
  flattenMagpie({ UnbotheredFish_Variant_A: 0, CoinPile_Variant_Gold: 2 }).some(
    (item) => item.templateId === 'UnbotheredFish_Variant_A'
  ),
  false
);
assert.ok(flattenMagpie({ CoinPile_Variant_Gold: 2 }).some((item) => item.templateId === 'CoinPile_Variant_Gold'));

assert.equal(spriteXpToLevel(0), 1);
assert.equal(spriteXpToLevel(300), 1);
assert.equal(spriteXpToLevel(800), 2);
assert.equal(spriteXpToLevel(1275), 3);
assert.equal(spriteXpToLevel(2010), 4);
assert.equal(spriteXpToLevel(4000, true), 5);

const v2Items = parseMagpieV2Inventory({
  inventory: [
    {
      counts: {
        UnbotheredFish_Variant_A: 2,
        Currency_ExtractionPoints: 8765,
        TreasureChestSprite_Variant_A: 2
      },
      entitlementMetadata: {
        UnbotheredFish_Variant_A: '{"xp":4000,"ml":true}',
        TreasureChestSprite_Variant_A: '{"xp":2000,"ml":false}'
      }
    }
  ]
});
assert.equal(v2Items.find((item) => item.templateId === 'Currency_ExtractionPoints')?.quantity, 8765);
assert.equal(v2Items.find((item) => item.templateId === 'UnbotheredFish_Variant_A')?.attributes?.level, 5);
assert.equal(v2Items.find((item) => item.templateId === 'TreasureChestSprite_Variant_A')?.attributes?.level, 4);
assert.equal(parseSpriteLevels(itemsAsProfileForCheck(v2Items))['kelper:base'], 5);
assert.deepEqual([...parseSpriteMastered(itemsAsProfileForCheck(v2Items))].sort(), ['kelper:base']);
assert.equal(parseSpriteResources(itemsAsProfileForCheck(v2Items)).dust, 8765);

assert.deepEqual(parseRelicId('RookGecko_Variant_Cursed'), { family: 'lil-uzi', variant: 'cursed' });

function itemsAsProfileForCheck(
  list: { templateId?: string; quantity?: number | string; attributes?: Record<string, unknown> }[]
) {
  const items: Record<string, (typeof list)[number]> = {};
  list.forEach((item, i) => {
    items[`m-${i}`] = item;
  });
  return { profileChanges: [{ profile: { items, stats: { attributes: {} } } }] };
}

const gizmoV2 = parseMagpieV2Inventory({
  inventory: [
    {
      counts: {
        '/MorningBell/CosmicThunder/Item00': 4,
        '/MorningBell/CosmicThunder/Item01': 2,
        '/MorningBell/CosmicThunder/Item02': 3,
        '/MorningBell/CosmicThunder/Item03': 3,
        '/MorningBell/CosmicThunder/Item04': 2,
        '/MorningBell/CosmicThunder/Item00/UnseenStatus': 1
      }
    }
  ]
});
assert.equal(
  gizmoV2.some((item) => /UnseenStatus/i.test(item.templateId ?? '')),
  false
);
const gizmoRes = parseSpriteResources(itemsAsProfileForCheck(gizmoV2));
assert.ok(gizmoRes.gizmos.some((g) => g.id === 'golden-fireworks' && g.quantity === 0));
assert.ok(gizmoRes.gizmos.some((g) => g.id === 'sprite-locator' && g.quantity === 0));
assert.ok(gizmoRes.gizmos.some((g) => g.id === 'extraction-accelerator' && g.quantity === 3));
assert.ok(gizmoRes.gizmos.some((g) => g.id === 'portable-extractor' && g.quantity === 2));
assert.ok(gizmoRes.gizmos.every((g) => !/taco|llama|cheat|snack/.test(g.id)));

const renamedSlots = parseSpriteResources(
  itemsAsProfileForCheck(
    parseMagpieV2Inventory({
      inventory: [
        {
          counts: {
            '039e7691-eb2a-4ce2-99c5-63c831917870:/MorningBell/Override/Item00': 5,
            '/MorningBell/Override/Item01': 1,
            '/MorningBell/Override/Item02': 7,
            '/MorningBell/Override/Item03': 2,
            '/MorningBell/Override/Item04': 9,
            '/MorningBell/Override/Item00/UnseenStatus': 1
          }
        }
      ]
    })
  )
);
assert.ok(renamedSlots.gizmos.some((g) => g.id === 'extraction-accelerator' && g.quantity === 7));
assert.ok(renamedSlots.gizmos.some((g) => g.id === 'portable-extractor' && g.quantity === 9));
assert.ok(renamedSlots.gizmos.some((g) => g.id === 'golden-fireworks' && g.quantity === 0));
assert.ok(renamedSlots.gizmos.some((g) => g.id === 'lucky-locator' && g.quantity === 0));
assert.ok(renamedSlots.gizmos.every((g) => !/taco|llama|cheat|snack/.test(g.id)));

const fortnitemaresGizmos = parseSpriteResources(
  itemsAsProfileForCheck(
    parseMagpieV2Inventory({
      inventory: [
        {
          counts: {
            '/MorningBell/CosmicThunder/Item05': 2,
            '/MorningBell/Override/Item06': 4,
            WID_JunkFoodBucket_Gizmo: 1,
            MagpieReward_MorningBell_LuckyLocator: 3
          }
        }
      ]
    })
  )
);
assert.ok(fortnitemaresGizmos.gizmos.some((g) => g.id === 'lucky-locator' && g.quantity === 4));
assert.ok(fortnitemaresGizmos.gizmos.some((g) => g.id === 'sprite-locator' && g.quantity === 0));
assert.ok(fortnitemaresGizmos.gizmos.every((g) => !/taco|llama|cheat|snack/.test(g.id)));

const spriteBag = parseMagpieV2Inventory({
  inventory: [
    {
      counts: { UnbotheredFish_Variant_A: 2, Currency_ExtractionPoints: 8765 },
      entitlementMetadata: { UnbotheredFish_Variant_A: '{"xp":4000,"ml":true}' }
    }
  ]
});
const gizmoBag = parseMagpieV2Inventory({
  inventory: [{ counts: { '/MorningBell/CosmicThunder/Item00': 4 } }]
});
const fullBag = parseMagpieV2Inventory({
  inventory: [
    {
      counts: {
        '828c9446-3eb8-497e-a282-d95b92243c14:UnbotheredFish_Variant_A': 1,
        '039e7691-eb2a-4ce2-99c5-63c831917870:/MorningBell/CosmicThunder/Item00': 4,
        RePeteSprite_Variant_A: 3
      },
      entitlementMetadata: { RePeteSprite_Variant_A: '{"xp":800,"ml":false}' }
    }
  ]
});
const emptyUnfiltered = parseMagpieV2Inventory({ inventory: [] });
const merged = mergeMagpieItems(spriteBag, gizmoBag, emptyUnfiltered, fullBag);
assert.equal(merged.filter((item) => magpieLeaf(item.templateId).includes('UnbotheredFish_Variant_A')).length, 1);
assert.equal(merged.find((item) => magpieLeaf(item.templateId).includes('UnbotheredFish_Variant_A'))?.quantity, 2);
assert.equal(merged.filter((item) => /Item00/.test(item.templateId ?? '')).length, 1);
assert.ok(merged.some((item) => item.templateId === 'RePeteSprite_Variant_A' && item.quantity === 3));
const mergedRes = parseSpriteResources(itemsAsProfileForCheck(merged));
assert.equal(mergedRes.dust, 8765);
assert.ok(mergedRes.gizmos.some((g) => g.id === 'golden-fireworks' && g.quantity === 0));
assert.ok(mergedRes.gizmos.every((g) => !/taco|llama|cheat|snack/.test(g.id)));
assert.equal(parseSpriteLevels(itemsAsProfileForCheck(merged))['kelper:base'], 5);
assert.equal(parseSpriteLevels(itemsAsProfileForCheck(merged))['re-pete:base'], 2);
assert.ok(parseSpriteMastered(itemsAsProfileForCheck(merged)).has('kelper:base'));

const v4210Bag = parseMagpieV2Inventory({
  inventory: [
    {
      counts: {
        CompassSprite_Variant_A: 1,
        ParrotSprite_Variant_Gold: 1,
        ZeroPointPieceSprite_Variant_A: 1,
        PeelyBonesSprite_Variant_A: 2,
        'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee:WayfinderSprite_Variant_CheatMaster': 1
      },
      entitlementMetadata: {
        CompassSprite_Variant_A: '{"xp":4000,"ml":true}',
        ZeroPointPieceSprite_Variant_A: '{"xp":800,"ml":false}',
        PeelyBonesSprite_Variant_A: '{"xp":2000,"ml":false}'
      }
    }
  ]
});
const v4210Profile = itemsAsProfileForCheck(v4210Bag);
assert.equal(parseSpriteLevels(v4210Profile)['wayfinder:base'], 5);
assert.equal(parseSpriteLevels(v4210Profile)['re-pete:gold'], 1);
assert.equal(parseSpriteLevels(v4210Profile)['zee:base'], 2);
assert.equal(parseSpriteLevels(v4210Profile)['halfpeeld:base'], 4);
assert.equal(parseSpriteLevels(v4210Profile)['wayfinder:cheat-master'], 1);
assert.ok(parseSpriteMastered(v4210Profile).has('wayfinder:base'));
assert.deepEqual(collectMagpieModuleIds(v4210Bag).sort(), ['aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee']);
assert.deepEqual(
  collectMagpieModuleIds({
    modules: [{ moduleId: '11111111-2222-3333-4444-555555555555' }],
    inventory: [{ counts: { '828c9446-3eb8-497e-a282-d95b92243c14:UnbotheredFish_Variant_A': 1 } }]
  }).sort(),
  ['11111111-2222-3333-4444-555555555555', '828c9446-3eb8-497e-a282-d95b92243c14']
);

function magpieLeaf(id: string | undefined) {
  return id?.replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:/i, '') ?? '';
}

console.log('sprites-account self-check passed');

// Export album: every catalog entry appears once when walking families in album order.
const albumKeys = SPRITE_EXPORT_ORDER.flatMap((slug) => SPRITE_ENTRIES.filter((entry) => entry.slug === slug)).map((e) => e.key);
assert.equal(albumKeys.length, SPRITE_ENTRIES.length);
assert.equal(new Set(albumKeys).size, SPRITE_ENTRIES.length);

// Card art matches Fortnite.GG: rarity gradient, frozen gradient, gold texture.
assert.deepEqual(spriteCardTheme({ rarity: 'rare', variant: 'base' }), { stops: [[0, '#104273'], [1, 'transparent']], texture: null });
assert.equal(spriteCardTheme({ rarity: 'epic', variant: 'frozen' }).stops[0][1], '#3d8fc4');
assert.equal(spriteCardTheme({ rarity: 'rare', variant: 'gold' }).texture, '/elementals/backgrounds/gold.webp');
console.log('sprite album + card theme ok');
