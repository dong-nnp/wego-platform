import { communityApi } from '../api/community.api';

const publicationRevisions = new Map<string, number>();

function publicationKey(userId: number, tripId: number): string {
  return `@wego/community-published/${userId}/${tripId}`;
}

export function rememberTripPublication(userId: number, tripId: number): void {
  const key = publicationKey(userId, tripId);
  publicationRevisions.set(key, (publicationRevisions.get(key) ?? 0) + 1);
}

export async function hasTripPublication(userId: number, tripId: number): Promise<boolean> {
  const key = publicationKey(userId, tripId);
  const revision = publicationRevisions.get(key) ?? 0;
  // Always consult BE: an old local flag must not block publishing after all posts are deleted.
  const result = await communityApi.listPosts({ userId, tripId, limit: 1 });
  // A request started before a successful publication cannot clear its new state.
  if ((publicationRevisions.get(key) ?? 0) !== revision) return true;
  return result.total > 0 || result.data.length > 0;
}
