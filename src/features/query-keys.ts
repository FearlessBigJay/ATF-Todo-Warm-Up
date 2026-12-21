export const queryKeys = {
  lists: ['lists'] as const,
  profile: (userId: string) => ['profile', userId] as const,
  /** Every tasks query returns Task[] so optimistic patches can target them all. */
  tasks: ['tasks'] as const,
  listTasks: (listId: string) => ['tasks', 'list', listId] as const,
  upNext: ['tasks', 'up-next'] as const,
  search: (q: string) => ['tasks', 'search', q] as const,
}
