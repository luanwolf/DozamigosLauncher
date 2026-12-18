import { strict as assert } from 'node:assert';
import elementais from '$lib/data/elementais.json';
import { mapApiSpriteFamilyId, SPRITE_FAMILIES, spriteShortName } from './sprites';
import { applySpriteLocaleFile, fallbackCatalog, resolveSpriteLabel } from './sprites-catalog';

// Every current family has a fallback label; ids from older seasons don't resolve.
assert.equal(Object.keys(fallbackCatalog().names).length, SPRITE_FAMILIES.length);
assert.equal(mapApiSpriteFamilyId('TreasureChestSprite'), null);

// src/lib/data/elementais.json wins over the downloaded catalog and the fallback.
const edited = resolveSpriteLabel('water', { name: 'fallback', ability: 'fallback' }, {
  names: { water: 'Elemental de Água (API)' },
  abilities: { water: 'api' },
  sources: { water: 'locale-file' }
});
assert.equal(edited.name, elementais.water.nome);
assert.equal(edited.ability, elementais.water.descricao);
assert.equal(Object.keys(elementais).length, SPRITE_FAMILIES.length);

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
