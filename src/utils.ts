import { ObjectId } from 'mongodb';

export function looksLikeObjectId(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  return /^[0-9a-fA-F]{24}$/.test(val);
}

export function toObjectId(val: unknown): ObjectId {
  if (val instanceof ObjectId) return val;
  if (typeof val === 'string' && looksLikeObjectId(val)) return new ObjectId(val);
  throw new Error('Value is not a valid ObjectId string');
}

export function toNumber(val: unknown): number {
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const n = Number(val);
    if (!Number.isNaN(n)) return n;
  }
  throw new Error('Value is not a number');
}

export function toString(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val === null || val === undefined) return String(val);
  return JSON.stringify(val);
}
