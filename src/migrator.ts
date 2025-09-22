import { MongoClient, ObjectId } from 'mongodb';
import { MigrationRule, MigrateOptions } from './types';
import { looksLikeObjectId, toObjectId, toNumber, toString } from './utils';

export async function migrateWithRules(
  rules: MigrationRule[],
  options: MigrateOptions
): Promise<{ matched: number; modified: number; details: any[] }> {
  const {
    uri,
    db,
    collection: collectionName,
    batchSize = 500,
    dryRun = true,
    backup = false,
    limit = null,
    backupCollectionName = null
  } = options;

  const client = new MongoClient(uri);
  await client.connect();
  try {
    const database = client.db(db);
    const coll = database.collection(collectionName);

    // optional backup collection name
    const backupCollName =
      backupCollectionName ?? `${collectionName}__backup__${Date.now()}`;
    const backupColl = backup ? database.collection(backupCollName) : null;

    let totalMatched = 0;
    let totalModified = 0;
    const details: any[] = [];

    for (const rule of rules) {
      // build filter for this rule
      const { field, action, validateRegex } = rule;
      const regex = validateRegex ? new RegExp(validateRegex) : null;

      // For string->ObjectId: string type AND match hex 24
      let filter: any;
      if (action === 'toObjectId') {
        filter = {
          $and: [
            { [field]: { $exists: true } },
            { [field]: { $type: 'string' } },
            { [field]: { $regex: /^[0-9a-fA-F]{24}$/ } }
          ]
        };
        if (regex) filter.$and.push({ [field]: { $regex: regex } });
      } else if (action === 'toNumber') {
        filter = {
          $and: [
            { [field]: { $exists: true } },
            { [field]: { $type: 'string' } } // we try converting strings that look numeric
          ]
        };
        if (regex) filter.$and.push({ [field]: { $regex: regex } });
      } else if (action === 'toString') {
        filter = { [field]: { $exists: true } };
        if (regex) filter[field] = { $regex: regex };
      } else {
        throw new Error(`Unsupported action ${action}`);
      }

      // Count candidates (respect limit)
      const count = await coll.countDocuments(filter);
      const toProcess = limit ? Math.min(count, limit) : count;
      totalMatched += toProcess;

      // Cursor and batched bulk writes
      const cursor = coll
        .find(filter)
        .project({ [field]: 1 })
        .batchSize(batchSize);

      let processed = 0;
      let batchOps: any[] = [];
      const docsToBackup: any[] = [];

      while (await cursor.hasNext()) {
        const doc = await cursor.next();
        if (!doc) continue;
        processed++;
        // compute new value
        const currentVal = doc[field];
        let newVal: any;
        try {
          if (action === 'toObjectId') {
            if (!looksLikeObjectId(currentVal)) {
              // skip
              continue;
            }
            newVal = toObjectId(currentVal);
          } else if (action === 'toNumber') {
            try {
              newVal = toNumber(currentVal);
            } catch {
              continue;
            }
          } else if (action === 'toString') {
            newVal = toString(currentVal);
          }
        } catch (err: any) {
          details.push({ _id: doc._id, field, error: err.message });
          continue;
        }

        // prepare update op
        batchOps.push({
          updateOne: {
            filter: { _id: doc._id },
            update: { $set: { [field]: newVal } }
          }
        });

        if (backup && backupColl) {
          docsToBackup.push(doc);
        }

        // execute when batch full or no more docs
        if (batchOps.length >= batchSize) {
          if (!dryRun) {
            if (backup && backupColl && docsToBackup.length > 0) {
              await backupColl.insertMany(docsToBackup, { ordered: false }).catch(() => {});
            }
            const res = await coll.bulkWrite(batchOps, { ordered: false });
            totalModified += (res.modifiedCount ?? 0) + (res.upsertedCount ?? 0);
          }
          batchOps = [];
          docsToBackup.length = 0;
        }

        if (limit && processed >= limit) break;
      }

      // final flush for remaining batchOps
      if (batchOps.length > 0) {
        if (!dryRun) {
          if (backup && backupColl && docsToBackup.length > 0) {
            await backupColl.insertMany(docsToBackup, { ordered: false }).catch(() => {});
          }
          const res = await coll.bulkWrite(batchOps, { ordered: false });
          totalModified += (res.modifiedCount ?? 0) + (res.upsertedCount ?? 0);
        }
      }

      details.push({
        rule,
        matchedCount: processed,
        modifiedCount: dryRun ? 0 : undefined // set to undefined if we want to compute later
      });
    }

    await cursorCloseSafe(client); // no-op helper
    return { matched: totalMatched, modified: totalModified, details };
  } finally {
    await client.close();
  }
}

/** helper: placeholder to be explicit that cursor was closed */
async function cursorCloseSafe(_client: MongoClient) {
  return;
}
