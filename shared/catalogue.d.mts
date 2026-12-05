export function listEvidence<T extends { referencePhotos?: unknown[] } | undefined>(evidence: T): T
export function catalogueAccess(spot: unknown): { parking: string; cell: string; evidence: Record<string, unknown> }
