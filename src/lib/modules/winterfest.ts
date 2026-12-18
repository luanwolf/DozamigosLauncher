import { composeMCP, queryProfile } from '$lib/modules/mcp';
import { extractGrantedItems, type GrantedItem } from '$lib/utils/mcp-loot';
import { parseWinterfest, pickWinterfestReward, type WinterfestStatus } from '$lib/modules/winterfest-parse';
import type { AccountData } from '$types/account';
import type { FullQueryProfile } from '$types/game/mcp';

export * from '$lib/modules/winterfest-parse';

/** Which present holds which reward is the same for every account, so one map serves all. */
const LEARNED_KEY = 'dozamigos:winterfest:nodes';
export const WINTERFEST_AUTO_KEY = 'autoClaimWinterfest';

function readLearned(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(LEARNED_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

/** Saves which reward a present held: from a claim response, or marked by hand on the page. */
export function markWinterfestReward(nodeId: string, templateId: string) {
  localStorage.setItem(LEARNED_KEY, JSON.stringify({ ...readLearned(), [nodeId]: templateId }));
}

function learn(nodeId: string, granted: GrantedItem[]) {
  const reward = pickWinterfestReward(granted);
  if (reward) markWinterfestReward(nodeId, reward);
}

function statusOf(athena: FullQueryProfile<'athena'>): WinterfestStatus {
  return parseWinterfest(athena.profileChanges[0].profile.items, readLearned());
}

export async function fetchWinterfestStatus(account: AccountData): Promise<WinterfestStatus> {
  return statusOf(await queryProfile(account, 'athena'));
}

export type WinterfestOpenResult = {
  opened: number;
  received: GrantedItem[];
  /** One entry per opened present: the item it gave (templateId), when the response said. */
  rewards: string[];
  status: WinterfestStatus;
};

/**
 * Opens presents while the account has keys. `nodeId` opens that one present;
 * without it, presents go in `openableNodes` order (known outfits first).
 */
export async function openWinterfestPresents(account: AccountData, nodeId?: string): Promise<WinterfestOpenResult> {
  let status = await fetchWinterfestStatus(account);
  if (!status.graphId) throw new Error('O Festival Invernal não está ativo nesta conta.');

  const queue = nodeId ? [nodeId] : [...status.openableNodes];
  const received: GrantedItem[] = [];
  const rewards: string[] = [];
  let opened = 0;
  let lastError: unknown = null;

  while (status.keys > 0 && queue.length) {
    const node = queue.shift()!;
    try {
      const response = await composeMCP<FullQueryProfile<'athena'>>(account, 'UnlockRewardNode', 'athena', {
        nodeId: node,
        rewardGraphId: status.graphId,
        rewardCfg: ''
      });
      const granted = extractGrantedItems(response);
      learn(node, granted);
      received.push(...granted);
      const reward = pickWinterfestReward(granted);
      if (reward) rewards.push(reward);
      opened++;
    } catch (error) {
      // A wrong or locked node is skipped so one bad id does not block the rest.
      lastError = error;
    }
    status = await fetchWinterfestStatus(account);
  }

  if (!opened && lastError) throw lastError;
  return { opened, received, rewards, status };
}
