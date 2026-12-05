import { strict as assert } from 'node:assert';
import { mapApiSpriteFamilyId, SPRITE_FAMILIES, spriteShortName } from './sprites';
import { applySpriteLocaleFile, fallbackCatalog, resolveSpriteLabel } from './sprites-catalog';

// Empty between seasons: no fallback labels and no ids resolve until the new Sprites ship.
assert.equal(SPRITE_FAMILIES.length, 0);
assert.deepEqual(fallbackCatalog(), { names: {}, abilities: {}, sources: {} });
assert.equal(mapApiSpriteFamilyId('TreasureChestSprite'), null);

const base = fallbackCatalog();
const merged = applySpriteLocaleFile(base, {
  sprites: {
    plundarrgh: { name: 'Elemental Plundarrgh traduzido', ability: 'Habilidade custom' },
    chester: { name: 'Elemental Chester' }
  }
});
assert.equal(merged.names.plundarrgh, 'Elemental Plundarrgh traduzido');
assert.equal(merged.abilities.plundarrgh, 'Habilidade custom');
assert.equal(merged.sources.plundarrgh, 'locale-file');
assert.equal(merged.names.chester, 'Elemental Chester');
assert.equal(merged.sources.kelper, undefined);

const labeled = resolveSpriteLabel(
  'plundarrgh',
  { name: 'Elemental Plundargh', ability: 'fallback' },
  {
    names: { plundarrgh: 'Elemental Plundarrgh' },
    abilities: { plundarrgh: 'api ability' },
    sources: { plundarrgh: 'locale-file' }
  }
);
assert.equal(labeled.name, 'Elemental Plundarrgh');
assert.equal(labeled.ability, 'api ability');

const pt = applySpriteLocaleFile(fallbackCatalog(), {
  sprites: {
    'lil-uzi': { name: 'Elemental Uzizinho' },
    'sir-oscar': { name: 'Elemental Sir Óscar' },
    wayfinder: { name: 'Elemental Localizador' }
  }
});
assert.equal(
  spriteShortName(resolveSpriteLabel('lil-uzi', { name: "Elemental Lil' Uzi Vert Jr.", ability: '' }, pt).name),
  'Uzizinho'
);
assert.equal(
  spriteShortName(resolveSpriteLabel('sir-oscar', { name: 'Elemental Sir Oscar the Second', ability: '' }, pt).name),
  'Sir Óscar'
);
assert.equal(
  spriteShortName(resolveSpriteLabel('wayfinder', { name: 'Elemental Wayfinder', ability: '' }, pt).name),
  'Localizador'
);

console.log('sprites-catalog self-check passed');
