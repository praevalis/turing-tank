export const evidenceKinds = ['fact', 'estimate', 'opinion'] as const;
export type EvidenceKind = (typeof evidenceKinds)[number];

export const evidenceRelationshipKinds = ['supports', 'challenges', 'related'] as const;
export type EvidenceRelationshipKind = (typeof evidenceRelationshipKinds)[number];
