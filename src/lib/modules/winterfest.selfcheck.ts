import { strict as assert } from 'node:assert';
import { describeWinterfestItem, parseWinterfest, pickWinterfestReward, WINTERFEST_REWARDS } from './winterfest-parse';

const items = {
  graph: {
    templateId: 'AthenaRewardGraph:s44_winterfest',
    attributes: {
      reward_nodes_claimed: ['ERG.Node.A.1'],
      reward_keys: [{ static_key_template_id: 'Token:athena_s44_winterfest_key' }]
    }
  },
  key: { templateId: 'Token:athena_s44_winterfest_key', quantity: 2 },
  glider: { templateId: 'AthenaGlider:glider_holidayllama', quantity: 1 }
};

const status = parseWinterfest(items, {
  'ERG.Node.A.1': 'AthenaGlider:Glider_HolidayLlama',
  'ERG.Node.C.1': 'AthenaPickaxe:Pickaxe_GarlandLeaves',
  'ERG.Node.D.1': 'AthenaCharacter:Character_PatientBengal'
});

assert.equal(status.graphId, 'graph');
assert.equal(status.keys, 2);
assert.deepEqual(status.claimedNodes, ['ERG.Node.A.1']);
// Known outfit first, unknown presents next, known non-outfits last; claimed ones never.
assert.equal(status.openableNodes[0], 'ERG.Node.D.1');
assert.equal(status.openableNodes.at(-1), 'ERG.Node.C.1');
assert.ok(!status.openableNodes.includes('ERG.Node.A.1'));
assert.equal(status.rewards.find((r) => r.type === 'glider')?.owned, true);
assert.equal(status.rewards.find((r) => r.name === 'Renael')?.nodeId, 'ERG.Node.D.1');

// Outside Winterfest there is nothing to open.
const off = parseWinterfest({ key: { templateId: 'Token:other', quantity: 3 } });
assert.equal(off.graphId, null);
assert.equal(off.keys, 0);
assert.deepEqual(off.openableNodes, []);

console.log('winterfest self-check passed');

// Snowbud is a sprite: owned via its quest/token items, not a cosmetic templateId.
const withSprite = parseWinterfest({ q: { templateId: 'Quest:Quest_SnowmanSprite_Extract' } });
assert.ok(withSprite.rewards.find((r) => r.type === 'sprite')?.owned);
assert.ok(!parseWinterfest({}).rewards.some((r) => r.owned));
console.log('winterfest sprite ok');

// A present opened in-game has no known reward until it is marked by hand.
const graphItem = { g: { templateId: 'AthenaRewardGraph:s44_winterfest', attributes: { reward_nodes_claimed: ['ERG.Node.A.3'] } } };
assert.deepEqual(parseWinterfest(graphItem).unknownClaimed, ['ERG.Node.A.3']);
const marked = parseWinterfest(graphItem, { 'ERG.Node.A.3': 'AthenaDance:Spray_S44WinterFest' });
assert.deepEqual(marked.unknownClaimed, []);
assert.ok(marked.rewards.find((r) => r.templateId === 'AthenaDance:Spray_S44WinterFest')?.owned);
console.log('winterfest manual mark ok');

// Whatever a present gave is kept, even when it is not one of the 15 known rewards.
assert.equal(pickWinterfestReward([{ templateId: 'Token:foo' }, { templateId: 'AthenaDance:spray_s44winterfest' }]), 'AthenaDance:Spray_S44WinterFest');
assert.equal(pickWinterfestReward([{ templateId: 'Quest:q1' }, { templateId: 'AthenaCharacter:cid_new' }]), 'AthenaCharacter:cid_new');
assert.equal(pickWinterfestReward([{ templateId: 'Token:only' }]), null);
const opened = parseWinterfest(graphItem, { 'ERG.Node.A.3': 'AthenaCharacter:cid_new' });
assert.equal(opened.lastOpened?.name, 'cid_new');
assert.deepEqual(opened.unknownClaimed, []);
assert.equal(describeWinterfestItem('AthenaDance:Spray_S44WinterFest').name, WINTERFEST_REWARDS.find((r) => r.templateId === 'AthenaDance:Spray_S44WinterFest')?.name);
console.log('winterfest opened item ok');
