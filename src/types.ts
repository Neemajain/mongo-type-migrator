export type Action = 'toObjectId' | 'toNumber' | 'toString' | 'custom';

export interface MigrationRule {
  field: string;              // dotted path like "contract_id" or "meta.owner.id"
  action: Action;
  validateRegex?: string;     // optional regex to narrow candidates
  // customTransform is a JS expression string (advanced). For now we only support built-ins.
}

export interface MigrateOptions {
  uri: string;
  db: string;
  collection: string;
  batchSize?: number;
  dryRun?: boolean;
  backup?: boolean;
  limit?: number | null;
  backupCollectionName?: string | null;
}
