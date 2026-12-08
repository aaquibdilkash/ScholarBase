/**
 * Group-thread membership helpers.
 *
 * A former member keeps a `leftAt` participant row so the thread survives as a
 * read-only archive (see `removeGroupParticipant`). That row must never count
 * toward the header, the online tally, or the group read-receipt cutoff: a
 * scholar who left three days ago is not a participant anymore, and their
 * frozen `lastReadAt` would otherwise pin every newer message to "unread".
 */

export type GroupParticipantLike = {
  leftAt?: string | Date | null;
  user: { id: string };
};

export function activeGroupParticipants<T extends GroupParticipantLike>(
  participants: readonly T[],
): T[] {
  return participants.filter((participant) => !participant.leftAt);
}

export function onlineGroupPeerCount<T extends GroupParticipantLike>(
  participants: readonly T[],
  viewerId: string | undefined,
  onlineUserIds: ReadonlySet<string>,
): number {
  return activeGroupParticipants(participants).filter(
    (participant) =>
      participant.user.id !== viewerId &&
      onlineUserIds.has(participant.user.id),
  ).length;
}

export function groupPeerReadCutoff<T extends GroupParticipantLike>(
  participants: readonly T[],
  viewerId: string | undefined,
  readAt: Readonly<Record<string, number>>,
): number {
  const peers = activeGroupParticipants(participants).filter(
    (participant) => participant.user.id !== viewerId,
  );
  if (peers.length === 0) return 0;
  return Math.min(
    ...peers.map((participant) => readAt[participant.user.id] ?? 0),
  );
}

export function groupHeaderSubtitle(
  hasLeft: boolean,
  participantCount: number,
  onlineCount: number,
): string {
  if (hasLeft) return "You left this group";
  if (onlineCount > 0) return `${onlineCount} online`;
  return `${participantCount} participant${participantCount === 1 ? "" : "s"}`;
}
