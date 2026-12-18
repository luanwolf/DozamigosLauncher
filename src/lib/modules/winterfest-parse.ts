import winterfest from '$lib/data/winterfest.json';

export type WinterfestRewardType =
  | 'outfit'
  | 'glider'
  | 'pickaxe'
  | 'backpack'
  | 'wrap'
  | 'contrail'
  | 'spray'
  | 'emoji'
  | 'jamTrack'
  | 'sprite';

export type WinterfestReward = {
  templateId: string;
  name: string;
  type: WinterfestRewardType;
  rarity: string;
  image: string;
};

export type WinterfestRewardState = WinterfestReward & {
  owned: boolean;
  /** Present that holds this reward, once Epic told us (a claim response) or the data file says so. */
  nodeId: string | null;
};

export type WinterfestStatus = {
  /** Item id of the AthenaRewardGraph — `rewardGraphId` for UnlockRewardNode. Null outside Winterfest. */
  graphId: string | null;
  /** Raw reward-graph item, for the diagnostics button (node ids are not documented). */
  graph: { templateId?: string; attributes?: Record<string, unknown> } | null;
  keys: number;
  claimedNodes: string[];
  /** Presents still closed, in the order the auto-claim opens them (outfits first). */
  openableNodes: string[];
  rewards: WinterfestRewardState[];
  /** What came out of the most recently opened present, when the launcher knows it. */
  lastOpened: WinterfestItem | null;
  /** Opened presents whose reward we don't know yet (opened in-game, before the launcher saw it). */
  unknownClaimed: string[];
  /** Profile templateIds that look like Winterfest loot, for the diagnostics panel. */
  related: string[];
};

type ProfileItem = { templateId?: string; quantity?: number; attributes?: Record<string, unknown> };
type RewardKey = { static_key_template_id?: string; unlock_keys_used?: number };

export const WINTERFEST_REWARDS = winterfest.rewards as WinterfestReward[];

export type WinterfestItem = { templateId: string; name: string; image: string };

const nameAfterColon = (templateId: string) => (templateId.split(':')[1] ?? templateId).toLowerCase();

/** Name and picture for anything a present gave, even an item missing from winterfest.json. */
export function describeWinterfestItem(templateId: string): WinterfestItem {
  const suffix = nameAfterColon(templateId);
  const reward = WINTERFEST_REWARDS.find((r) => nameAfterColon(r.templateId) === suffix);
  return reward
    ? { templateId, name: reward.name, image: reward.image }
    : { templateId, name: suffix, image: `https://fortnite-api.com/images/cosmetics/br/${suffix}/icon.png` };
}

/** The item a present gave: a known Winterfest reward first, else the first real item (no tokens or quests). */
export function pickWinterfestReward(granted: { templateId: string }[]): string | null {
  const known = WINTERFEST_REWARDS.find((r) =>
    granted.some((item) => nameAfterColon(item.templateId) === nameAfterColon(r.templateId))
  );
  if (known) return known.templateId;
  return granted.find((item) => !/^(Token|Quest|ChallengeBundle|AccountResource|Currency):/i.test(item.templateId))
    ?.templateId ?? null;
}
export const WINTERFEST_END = new Date(winterfest.end);

export function isWinterfestLive(now = Date.now()) {
  return now < WINTERFEST_END.getTime();
}

/**
 * Reads Winterfest from the athena profile. Epic keeps the present tree in an `AthenaRewardGraph`
 * item: claimed nodes in `reward_nodes_claimed`, the daily key as a Token item.
 * `learned` maps node → reward templateId, filled from earlier claim responses.
 */
export function parseWinterfest(
  items: Record<string, ProfileItem>,
  learned: Record<string, string> = {}
): WinterfestStatus {
  const entries = Object.entries(items ?? {});
  const graphs = entries.filter(([, item]) => /^AthenaRewardGraph:/i.test(item.templateId ?? ''));
  const graph = graphs.find(([, item]) => /winterfest|xmas|holiday/i.test(item.templateId ?? '')) ?? graphs[0];
  const attributes = graph?.[1].attributes ?? {};
  const claimedNodes = Array.isArray(attributes.reward_nodes_claimed)
    ? (attributes.reward_nodes_claimed as unknown[]).filter((n): n is string => typeof n === 'string')
    : [];

  const keyTemplates = new Set(
    ((attributes.reward_keys as RewardKey[] | undefined) ?? [])
      .map((key) => key.static_key_template_id?.toLowerCase())
      .filter(Boolean)
  );
  const keys = entries
    .filter(([, item]) => keyTemplates.has(item.templateId?.toLowerCase()))
    .reduce((sum, [, item]) => sum + (item.quantity ?? 0), 0);

  const nodeRewards: Record<string, string> = { ...(winterfest.nodeRewards as Record<string, string>), ...learned };
  const nodeFor = (templateId: string) =>
    Object.entries(nodeRewards).find(([, id]) => id.toLowerCase() === templateId.toLowerCase())?.[0] ?? null;

  const ownedIds = new Set(entries.map(([, item]) => item.templateId?.toLowerCase()));
  const claimed = new Set(claimedNodes);
  // Sprites are not cosmetics: Snowbud shows up as quest/token items named after SnowmanSprite.
  const ownsSprite = (slug: string) =>
    [...ownedIds].some((id) => id?.includes(`${slug}sprite`) && !id.includes('winterfest_key'));
  const rewards = WINTERFEST_REWARDS.map((reward) => {
    const nodeId = nodeFor(reward.templateId);
    const suffix = reward.templateId.split(':')[1].toLowerCase();
    // Epic sometimes files the same item under another prefix, so match on the name after ':'.
    const owned =
      reward.type === 'sprite'
        ? ownsSprite(suffix)
        : [...ownedIds].some((id) => id === reward.templateId.toLowerCase() || id?.endsWith(`:${suffix}`));
    return { ...reward, nodeId, owned: owned || (!!nodeId && claimed.has(nodeId)) };
  });

  // shortcut: node ids are not in the profile until claimed. s44 uses ERG.Node.A.<n> (seen: A.3);
  // the rest of candidateNodes is a fallback. Failed nodes are skipped without spending the key.
  const typeOf = (node: string) => rewards.find((r) => r.nodeId === node)?.type;
  const rank = (node: string) => (typeOf(node) === 'outfit' ? 0 : typeOf(node) ? 2 : 1);
  const openableNodes = graph
    ? (winterfest.candidateNodes as string[]).filter((node) => !claimed.has(node)).sort((a, b) => rank(a) - rank(b))
    : [];

  const hints = ['winterfest', 'snowman', ...WINTERFEST_REWARDS.map((r) => r.templateId.split(':')[1].toLowerCase())];
  const related = entries
    .map(([, item]) => item.templateId ?? '')
    .filter((id) => !/^AthenaRewardGraph:/i.test(id) && hints.some((hint) => id.toLowerCase().includes(hint)));

  const unknownClaimed = claimedNodes.filter((node) => !nodeRewards[node]);
  const lastNode = claimedNodes.at(-1);
  const lastOpened = lastNode && nodeRewards[lastNode] ? describeWinterfestItem(nodeRewards[lastNode]) : null;

  return {
    graphId: graph?.[0] ?? null,
    graph: graph?.[1] ?? null,
    keys,
    claimedNodes,
    unknownClaimed,
    lastOpened,
    openableNodes,
    rewards,
    related
  };
}
