export const credentialTypes = ['password', 'provider'] as const;
export type CredentialType = (typeof credentialTypes)[number];

export const credentialStatuses = ['active', 'disabled'] as const;
export type CredentialStatus = (typeof credentialStatuses)[number];
