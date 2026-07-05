/** The four actions the service authorises, as defined by the task. */
export enum Action {
  READ = 'approval:read',
  CREATE = 'approval:create',
  DECIDE = 'approval:decide',
  CANCEL = 'approval:cancel',
}

/** Resolved identity + permissions for a single request. */
export interface AuthContext {
  workspaceId: string;
  userId: string;
  actions: Action[];
}
