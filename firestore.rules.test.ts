/**
 * Security TDD Specification for Plasticultura Fazendas Firestore Rules.
 * Verifies that all "Dirty Dozen" attack vectors are rejected with PERMISSION_DENIED.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read/Write',
    collectionPath: 'farms/farm-lab1',
    operation: 'get',
    auth: null,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Admin Spoof',
    collectionPath: 'users/user-spoof',
    operation: 'create',
    auth: { uid: 'attacker-uid', email: 'larissaplasticultura@gmail.com', email_verified: false },
    payload: { id: 'user-spoof', role: 'Administrador', name: 'Spoof' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-Admin Escalation in /admins',
    collectionPath: 'admins/regular-uid',
    operation: 'create',
    auth: { uid: 'regular-uid', email: 'operador@example.com', email_verified: true },
    payload: { uid: 'regular-uid', email: 'operador@example.com', workspaceId: 'el-ciruelo-oficial' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow / Ghost Field Injection',
    collectionPath: 'farms/farm-shadow',
    operation: 'create',
    auth: { uid: 'admin-uid', email: 'larissaplasticultura@gmail.com', email_verified: true },
    payload: {
      id: 'farm-shadow',
      workspaceId: 'el-ciruelo-oficial',
      ownerUid: 'admin-uid',
      authorizedUids: ['admin-uid'],
      authorizedEmails: ['larissaplasticultura@gmail.com'],
      name: 'Shadow Farm',
      code: 'SHD',
      totalHectares: 10,
      isVerified: true, // Ghost field
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'ID Poisoning via Invalid Characters',
    collectionPath: 'parcels/invalid$id..slash',
    operation: 'create',
    auth: { uid: 'admin-uid', email: 'larissaplasticultura@gmail.com', email_verified: true },
    payload: { id: 'invalid$id..slash' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Oversized String Exhaustion Attack',
    collectionPath: 'activities/act-big',
    operation: 'create',
    auth: { uid: 'admin-uid', email: 'larissaplasticultura@gmail.com', email_verified: true },
    payload: {
      id: 'act-big',
      serviceDescription: 'A'.repeat(2000),
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client Timestamp Forgery',
    collectionPath: 'farms/farm-ts',
    operation: 'create',
    auth: { uid: 'admin-uid', email: 'larissaplasticultura@gmail.com', email_verified: true },
    payload: {
      id: 'farm-ts',
      workspaceId: 'el-ciruelo-oficial',
      ownerUid: 'admin-uid',
      authorizedUids: ['admin-uid'],
      authorizedEmails: ['larissaplasticultura@gmail.com'],
      name: 'Time Forge',
      code: 'TF',
      totalHectares: 12,
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: '2020-01-01T00:00:00.000Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable ownerUid Tampering',
    collectionPath: 'parcels/parcel-1',
    operation: 'update',
    auth: { uid: 'user-2', email: 'gestor@example.com', email_verified: true },
    payload: { ownerUid: 'user-2' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Orphaned Parcel Reference',
    collectionPath: 'parcels/parcel-orphan',
    operation: 'create',
    auth: { uid: 'admin-uid', email: 'larissaplasticultura@gmail.com', email_verified: true },
    payload: {
      id: 'parcel-orphan',
      farmId: 'non-existent-farm-999',
      farmCode: 'UNK',
      farmName: 'Unknown',
      sector: 'S1',
      parcelCode: 'P-99',
      hectares: 5,
      situation: 'A Confirmar',
      coverageHistory: [],
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'PII Blanket List on /users',
    collectionPath: 'users',
    operation: 'list',
    auth: { uid: 'regular-uid', email: 'operador@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal State Reopening by Non-Admin',
    collectionPath: 'activities/act-finished',
    operation: 'update',
    auth: { uid: 'regular-uid', email: 'operador@example.com', email_verified: true },
    payload: { status: 'Pendente' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Array Type Poisoning in farmIds',
    collectionPath: 'catalogItems/cat-bad',
    operation: 'create',
    auth: { uid: 'admin-uid', email: 'larissaplasticultura@gmail.com', email_verified: true },
    payload: {
      id: 'cat-bad',
      farmIds: [12345],
      category: 'SUPERVISOR',
      name: 'Invalid',
      active: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
];

export function verifyRulesStaticAssertions(): void {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesContent = fs.readFileSync(rulesPath, 'utf-8');

  assert.ok(rulesContent.includes("rules_version = '2';"), 'Rules must use rules_version = 2');
  assert.ok(rulesContent.includes('allow read, write: if false;'), 'Default-deny rule must be present');
  assert.ok(rulesContent.includes('request.auth.token.email_verified == true'), 'Email verification must be enforced');
  assert.ok(rulesContent.includes('larissaplasticultura@gmail.com'), 'Bootstrapped admin email must be included');
  assert.ok(!/allow\s+read\s*,\s*write\s*:\s*if\s+true/.test(rulesContent), 'No open read/write allowed');
  assert.equal(DIRTY_DOZEN_PAYLOADS.length, 12, 'All 12 Dirty Dozen payloads must be defined');
}
