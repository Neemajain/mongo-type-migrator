#!/usr/bin/env node
import { Command } from 'commander';
import fs from 'fs';
import path from 'path';
import { migrateWithRules } from './migrator';
import { MigrateOptions } from './types';

const program = new Command();

program
  .name('mongo-type-migrator')
  .description('Migrate field types in MongoDB collections.')
  .version('0.1.0');

program
  .command('migrate')
  .requiredOption('--uri <uri>', 'MongoDB connection string (e.g. mongodb://localhost:27017)')
  .requiredOption('--db <db>', 'Database name')
  .requiredOption('--collection <collection>', 'Collection name')
  .requiredOption('--config <file>', 'Rules JSON file path (array of rules).')
  .option('--batchSize <n>', 'Batch size for bulkWrite', (v) => Number(v), 500)
  .option('--dryRun', 'Do not perform writes; only show candidates', true)
  .option('--no-dryRun', 'Disable dry-run and actually execute updates')
  .option('--backup', 'Create a backup collection for docs that will be changed', false)
  .option('--limit <n>', 'Maximum docs to process (for testing)', (v) => Number(v), null)
  .action(async (opts) => {
    const filePath = path.resolve(process.cwd(), opts.config);
    if (!fs.existsSync(filePath)) {
      console.error('Rules file not found:', filePath);
      process.exit(2);
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    const rules = JSON.parse(raw);
    const options: MigrateOptions = {
      uri: opts.uri,
      db: opts.db,
      collection: opts.collection,
      batchSize: opts.batchSize,
      dryRun: !!opts.dryRun,
      backup: !!opts.backup,
      limit: opts.limit,
      backupCollectionName: null
    };

    console.log('Running migrate with options:', { ...options, configFile: filePath });
    try {
      const res = await migrateWithRules(rules, options);
      console.log('Migration summary:', JSON.stringify(res, null, 2));
      console.log('If dry-run was true, re-run with --no-dryRun to apply changes (after review).');
    } catch (err: any) {
      console.error('Migration failed:', err?.message ?? err);
      process.exit(1);
    }
  });

program.parse(process.argv);
