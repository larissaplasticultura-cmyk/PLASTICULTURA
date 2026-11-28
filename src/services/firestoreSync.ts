import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
  serverTimestamp,
  Timestamp,
  WORKSPACE_ID,
  type FirebaseUser,
} from '../firebase';
import type {
  ActivityTypeItem,
  AuditLog,
  Farm,
  Parcel,
  PlasticInstallation,
  PlasticMaterial,
  PlasticRemoval,
  PlasticultureActivity,
  PlasticultureCatalogItem,
  PlasticulturePlanActivity,
  Sector,
  SerroplastRecord,
  StockItem,
  StockMovement,
  UserInviteLink,
  UserProfile,
} from '../types';
import { normalizePermissions } from '../utils/permissions';

interface DocMeta {
  ownerUid: string;
  createdAt: Timestamp;
  authorizedUids: string[];
  authorizedEmails: string[];
}

const metaCache = new Map<string, DocMeta>();

function sanitizeId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  return (cleaned || `doc-${Date.now()}`).slice(0, 128);
}

function clampStr(val: unknown, maxLen: number): string | undefined {
  if (val === undefined || val === null) return undefined;
  const str = String(val);
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

function clampReqStr(val: unknown, maxLen: number, fallback = '-'): string {
  const str = clampStr(val, maxLen);
  return str && str.length > 0 ? str : fallback;
}

function nonNegNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      out[k] = v.map((item) =>
        item && typeof item === 'object' && !(item instanceof Timestamp)
          ? stripUndefined(item as Record<string, unknown>)
          : item
      );
    } else if (
      v &&
      typeof v === 'object' &&
      !(v instanceof Timestamp) &&
      Object.getPrototypeOf(v) === Object.prototype
    ) {
      out[k] = stripUndefined(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

function tsToIso(val: unknown, fallback?: string): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && typeof (val as { toDate?: unknown }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) return val;
  return fallback || new Date().toISOString();
}

function mergeList(existing: string[] | undefined, extra: string | null | undefined, max = 50): string[] {
  const set = new Set<string>(existing || []);
  if (extra && extra.trim()) set.add(extra.trim());
  return Array.from(set).slice(0, max);
}

function buildEnvelope(
  collectionName: string,
  docId: string,
  user: FirebaseUser,
  includeAuthorized = true
): Record<string, unknown> {
  const key = `${collectionName}/${docId}`;
  const cached = metaCache.get(key);
  const authorizedUids = mergeList(cached?.authorizedUids, user.uid, 50);
  const baseEmails = mergeList(cached?.authorizedEmails, BOOTSTRAP_ADMIN_EMAIL, 50);
  const authorizedEmails = mergeList(baseEmails, user.email, 50);

  const env: Record<string, unknown> = {
    id: docId,
    workspaceId: WORKSPACE_ID,
    ownerUid: cached?.ownerUid || user.uid,
    createdAt: cached?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (includeAuthorized) {
    env.authorizedUids = authorizedUids.length > 0 ? authorizedUids : [user.uid];
    env.authorizedEmails = authorizedEmails;
  }

  return env;
}

function recordMeta(collectionName: string, docId: string, data: Record<string, unknown>): void {
  if (data.createdAt instanceof Timestamp && typeof data.ownerUid === 'string') {
    metaCache.set(`${collectionName}/${docId}`, {
      ownerUid: data.ownerUid,
      createdAt: data.createdAt,
      authorizedUids: Array.isArray(data.authorizedUids) ? (data.authorizedUids as string[]) : [],
      authorizedEmails: Array.isArray(data.authorizedEmails) ? (data.authorizedEmails as string[]) : [],
    });
  }
}

function stripEnvelope<T>(data: Record<string, unknown>): T {
  const {
    workspaceId: _w,
    ownerUid: _o,
    authorizedUids: _au,
    authorizedEmails: _ae,
    createdAt,
    updatedAt,
    createdAtIso,
    updatedAtIso,
    ...rest
  } = data;

  const out: Record<string, unknown> = { ...rest };
  if ('createdAtIso' in data || createdAt !== undefined) {
    out.createdAt = tsToIso(createdAtIso ?? createdAt);
  }
  if ('updatedAtIso' in data || updatedAt !== undefined) {
    out.updatedAt = tsToIso(updatedAtIso ?? updatedAt);
  }
  return out as T;
}

// --- Serializers matching firestore.rules allowlists strictly ---

function serializeFarm(item: Farm, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('farms', id, user),
    name: clampReqStr(item.name, 120),
    code: clampReqStr(item.code, 24),
    location: clampStr(item.location, 200),
    totalHectares: nonNegNum(item.totalHectares),
    serroplastHectares: item.serroplastHectares !== undefined ? nonNegNum(item.serroplastHectares) : undefined,
    manager: clampStr(item.manager, 120),
    contactPhone: clampStr(item.contactPhone, 40),
    createdAtIso: clampStr(item.createdAt, 64),
  });
}

function serializeSector(item: Sector, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('sectors', id, user),
    farmId: sanitizeId(item.farmId),
    name: clampReqStr(item.name, 120),
    code: clampReqStr(item.code, 40),
    totalHectares: item.totalHectares !== undefined ? nonNegNum(item.totalHectares) : undefined,
    supervisorDefault: clampStr(item.supervisorDefault, 120),
    createdAtIso: clampStr(item.createdAt, 64),
  });
}

function serializeParcel(item: Parcel, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('parcels', id, user),
    farmId: sanitizeId(item.farmId),
    farmCode: clampReqStr(item.farmCode, 24),
    farmName: clampReqStr(item.farmName, 120),
    sector: clampReqStr(item.sector, 120),
    sectorId: item.sectorId ? sanitizeId(item.sectorId) : undefined,
    parcelCode: clampReqStr(item.parcelCode, 120),
    supervisor: clampStr(item.supervisor, 120),
    variety: clampStr(item.variety, 120),
    hectares: nonNegNum(item.hectares),
    situation: item.situation,
    structureStatus: item.structureStatus,
    structureNotes: clampStr(item.structureNotes, 500),
    currentPlasticType: clampStr(item.currentPlasticType, 150),
    currentPlasticId: item.currentPlasticId ? sanitizeId(item.currentPlasticId) : undefined,
    currentMetersCovered:
      item.currentMetersCovered !== undefined ? nonNegNum(item.currentMetersCovered) : undefined,
    coverageHistory: Array.isArray(item.coverageHistory) ? item.coverageHistory.slice(-50) : [],
    hasDuplicateFlag: typeof item.hasDuplicateFlag === 'boolean' ? item.hasDuplicateFlag : undefined,
    duplicateNotes: clampStr(item.duplicateNotes, 500),
    additionalInfo: clampStr(item.additionalInfo, 500),
    source: clampStr(item.source, 200),
    lastAuditedAt: clampStr(item.lastAuditedAt, 64),
    lastAuditedBy: clampStr(item.lastAuditedBy, 120),
    createdAtIso: clampStr(item.createdAt, 64),
    updatedAtIso: clampStr(item.updatedAt, 64),
  });
}

function serializePlastic(item: PlasticMaterial, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('plastics', id, user),
    name: clampReqStr(item.name, 150),
    category: clampReqStr(item.category, 80),
    thicknessMicrons: nonNegNum(item.thicknessMicrons),
    widthMeters: item.widthMeters !== undefined ? nonNegNum(item.widthMeters) : undefined,
    color: clampStr(item.color, 60),
    manufacturer: clampStr(item.manufacturer, 120),
    rollLengthMeters: item.rollLengthMeters !== undefined ? nonNegNum(item.rollLengthMeters) : undefined,
    pricePerMeter: nonNegNum(item.pricePerMeter),
    supplier: clampStr(item.supplier, 120),
    acquisitionDate: clampStr(item.acquisitionDate, 32),
    lifespanExpectedMonths:
      item.lifespanExpectedMonths !== undefined ? nonNegNum(item.lifespanExpectedMonths) : undefined,
    minStockAlertMeters:
      item.minStockAlertMeters !== undefined ? nonNegNum(item.minStockAlertMeters) : undefined,
    notes: clampStr(item.notes, 500),
    createdAtIso: clampStr(item.createdAt, 64),
    updatedAtIso: clampStr(item.updatedAt, 64),
  });
}

function serializeStock(item: StockItem, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('stock', id, user),
    farmId: sanitizeId(item.farmId),
    plasticId: sanitizeId(item.plasticId),
    batchNumber: clampReqStr(item.batchNumber, 80),
    condition: item.condition,
    metersAvailable: nonNegNum(item.metersAvailable),
    costPerMeter: nonNegNum(item.costPerMeter),
    originDetails: clampStr(item.originDetails, 300),
    lastUpdated: clampStr(item.lastUpdated, 64),
  });
}

function serializeMovement(item: StockMovement, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('movements', id, user),
    type: clampReqStr(item.type, 40),
    farmId: sanitizeId(item.farmId),
    plasticId: sanitizeId(item.plasticId),
    batchNumber: clampStr(item.batchNumber, 80),
    condition: item.condition,
    meters: nonNegNum(item.meters),
    costPerMeter: item.costPerMeter !== undefined ? nonNegNum(item.costPerMeter) : undefined,
    totalCost: item.totalCost !== undefined ? nonNegNum(item.totalCost) : undefined,
    destinationFarmId: item.destinationFarmId ? sanitizeId(item.destinationFarmId) : undefined,
    originFarmId: item.originFarmId ? sanitizeId(item.originFarmId) : undefined,
    parcelId: item.parcelId ? sanitizeId(item.parcelId) : undefined,
    coverageId: item.coverageId ? sanitizeId(item.coverageId) : undefined,
    removalId: item.removalId ? sanitizeId(item.removalId) : undefined,
    reason: clampStr(item.reason, 300),
    notes: clampStr(item.notes, 500),
    operatorId: clampStr(item.operatorId, 128),
    operatorName: clampStr(item.operatorName, 120),
    operatorRole: item.operatorRole,
    timestamp: clampReqStr(item.timestamp, 64, new Date().toISOString()),
  });
}

function serializeInstallation(item: PlasticInstallation, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('installations', id, user),
    farmId: sanitizeId(item.farmId),
    sector: clampStr(item.sector, 120),
    parcelId: sanitizeId(item.parcelId),
    parcelCode: clampStr(item.parcelCode, 120),
    plasticId: sanitizeId(item.plasticId),
    plasticName: clampStr(item.plasticName, 150),
    batchNumber: clampStr(item.batchNumber, 80),
    conditionUsed: item.conditionUsed,
    metersInstalled: nonNegNum(item.metersInstalled),
    costPerMeter: item.costPerMeter !== undefined ? nonNegNum(item.costPerMeter) : undefined,
    totalCost: item.totalCost !== undefined ? nonNegNum(item.totalCost) : undefined,
    installationDate: clampStr(item.installationDate, 32),
    responsibleName: clampStr(item.responsibleName, 120),
    isSubstitution: typeof item.isSubstitution === 'boolean' ? item.isSubstitution : undefined,
    substitutedPlasticName: clampStr(item.substitutedPlasticName, 150),
    status: item.status,
    metersActiveRemaining: nonNegNum(item.metersActiveRemaining),
    notes: clampStr(item.notes, 500),
    registeredBy: clampStr(item.registeredBy, 120),
    registeredRole: item.registeredRole,
    createdAtIso: clampStr(item.createdAt, 64),
  });
}

function serializeRemoval(item: PlasticRemoval, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('removals', id, user),
    installationId: item.installationId ? sanitizeId(item.installationId) : undefined,
    farmId: sanitizeId(item.farmId),
    parcelId: sanitizeId(item.parcelId),
    plasticId: sanitizeId(item.plasticId),
    plasticName: clampStr(item.plasticName, 150),
    removalDate: clampStr(item.removalDate, 32),
    totalMetersRemoved: nonNegNum(item.totalMetersRemoved),
    reusableMeters: nonNegNum(item.reusableMeters),
    discardedMeters: nonNegNum(item.discardedMeters),
    reusableValue: item.reusableValue !== undefined ? nonNegNum(item.reusableValue) : undefined,
    discardedValue: item.discardedValue !== undefined ? nonNegNum(item.discardedValue) : undefined,
    generatedBatchNumber: clampStr(item.generatedBatchNumber, 80),
    reason: clampStr(item.reason, 120),
    responsibleName: clampStr(item.responsibleName, 120),
    notes: clampStr(item.notes, 500),
    registeredBy: clampStr(item.registeredBy, 120),
    registeredRole: item.registeredRole,
    createdAtIso: clampStr(item.createdAt, 64),
  });
}

function serializeSerroplast(item: SerroplastRecord, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('serroplastRecords', id, user),
    sigla: item.sigla,
    fazendaNome: clampReqStr(item.fazendaNome, 120),
    setorFazenda: clampStr(item.setorFazenda, 120),
    supervisor: clampStr(item.supervisor, 120),
    setorInterno: clampStr(item.setorInterno, 120),
    parcela: clampReqStr(item.parcela, 120),
    variedade: clampStr(item.variedade, 120),
    areaHa: nonNegNum(item.areaHa),
    situacao: clampStr(item.situacao, 80),
    plasticulturaConfirmada: item.plasticulturaConfirmada,
    estruturaConfirmada: item.estruturaConfirmada,
    data1: clampStr(item.data1, 32),
    cobertura1: clampStr(item.cobertura1, 150),
    data2: clampStr(item.data2, 32),
    cobertura2: clampStr(item.cobertura2, 150),
    data3: clampStr(item.data3, 32),
    cobertura3: clampStr(item.cobertura3, 150),
    informacao: clampStr(item.informacao, 500),
    ativo: Boolean(item.ativo),
    motivoInativacao: clampStr(item.motivoInativacao, 300),
    inativadoEm: clampStr(item.inativadoEm, 64),
    dataImportacao: clampStr(item.dataImportacao, 64),
    criadoEm: clampStr(item.criadoEm, 64),
    atualizadoEm: clampStr(item.atualizadoEm, 64),
    notasAuditoria: clampStr(item.notasAuditoria, 500),
  });
}

function serializeActivity(item: PlasticultureActivity, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('activities', id, user),
    farmId: sanitizeId(item.farmId),
    farmCode: clampStr(item.farmCode, 24),
    farmName: clampStr(item.farmName, 120),
    sector: clampStr(item.sector, 120),
    parcelId: item.parcelId ? sanitizeId(item.parcelId) : undefined,
    parcelCode: clampStr(item.parcelCode, 120),
    executionDate: clampReqStr(item.executionDate, 32, new Date().toISOString().slice(0, 10)),
    activityType: clampReqStr(item.activityType, 120),
    serviceDescription: clampStr(item.serviceDescription, 500),
    supervisor: clampStr(item.supervisor, 120),
    teamName: clampStr(item.teamName, 120),
    peopleCount: item.peopleCount !== undefined ? nonNegNum(item.peopleCount) : undefined,
    hoursWorked: item.hoursWorked !== undefined ? nonNegNum(item.hoursWorked) : undefined,
    status: item.status,
    observations: clampStr(item.observations, 500),
    history: Array.isArray(item.history) ? item.history.slice(-50) : [],
    createdBy: clampStr(item.createdBy, 120),
    createdAtIso: clampStr(item.createdAt, 64),
    updatedAtIso: clampStr(item.updatedAt, 64),
  });
}

function serializeActivityType(item: ActivityTypeItem, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('activityTypes', id, user),
    name: clampReqStr(item.name, 120),
    active: Boolean(item.active),
    isDefault: typeof item.isDefault === 'boolean' ? item.isDefault : undefined,
    createdAtIso: clampStr(item.createdAt, 64),
    updatedAtIso: clampStr(item.updatedAt, 64),
  });
}

function serializePlanActivity(item: PlasticulturePlanActivity, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('planActivities', id, user),
    farmId: sanitizeId(item.farmId),
    farmCode: clampStr(item.farmCode, 24),
    farmName: clampStr(item.farmName, 120),
    sector: clampStr(item.sector, 120),
    supervisor: clampStr(item.supervisor, 120),
    parcelId: item.parcelId ? sanitizeId(item.parcelId) : undefined,
    parcelCode: clampReqStr(item.parcelCode, 120),
    variety: clampStr(item.variety, 120),
    areaHa: nonNegNum(item.areaHa),
    activityType: clampReqStr(item.activityType, 120),
    customActivityDescription: clampStr(item.customActivityDescription, 300),
    startDate: clampStr(item.startDate, 32),
    endDate: clampStr(item.endDate, 32),
    status: item.status,
    responsible: clampStr(item.responsible, 120),
    observations: clampStr(item.observations, 500),
    spreadsheetOrigin: item.spreadsheetOrigin ? { ...item.spreadsheetOrigin } : undefined,
    createdBy: clampStr(item.createdBy, 120),
    createdAtIso: clampStr(item.createdAt, 64),
    updatedAtIso: clampStr(item.updatedAt, 64),
  });
}

function serializeCatalogItem(item: PlasticultureCatalogItem, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('catalogItems', id, user),
    category: item.category,
    name: clampReqStr(item.name, 150),
    farmIds: Array.isArray(item.farmIds) ? item.farmIds.slice(0, 20).map(sanitizeId) : [],
    active: Boolean(item.active),
    sectorName: clampStr(item.sectorName, 120),
    varietyName: clampStr(item.varietyName, 120),
    supervisorName: clampStr(item.supervisorName, 120),
    areaHa: item.areaHa !== undefined ? nonNegNum(item.areaHa) : undefined,
    notes: clampStr(item.notes, 400),
    isSystemDefault: typeof item.isSystemDefault === 'boolean' ? item.isSystemDefault : undefined,
    createdAtIso: clampStr(item.createdAt, 64),
    updatedAtIso: clampStr(item.updatedAt, 64),
  });
}

function serializeAuditLog(item: AuditLog, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('auditLogs', id, user),
    action: clampReqStr(item.action, 120),
    category: clampReqStr(item.category, 40),
    details: clampReqStr(item.details, 1000),
    userId: clampStr(item.userId, 128),
    userName: clampStr(item.userName, 120),
    userRole: item.userRole,
    timestamp: clampReqStr(item.timestamp, 64, new Date().toISOString()),
  });
}

function serializeManagedUser(item: UserProfile, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  const allowedFarmIds = Array.isArray(item.allowedFarmIds)
    ? item.allowedFarmIds.slice(0, 20).map(sanitizeId)
    : item.farmScope && item.farmScope !== 'ALL' && item.farmScope !== 'CUSTOM'
      ? [sanitizeId(item.farmScope)]
      : [];

  return stripUndefined({
    ...buildEnvelope('users', id, user, false),
    name: clampReqStr(item.name, 120),
    email: clampStr(item.email || '', 200),
    login: clampReqStr(item.login || item.id, 120),
    role: item.role,
    jobTitle: clampStr(item.jobTitle, 120),
    farmScope: clampReqStr(item.farmScope || 'ALL', 64),
    allowedFarmIds,
    farmAssigned: clampStr(item.farmAssigned, 200),
    authorizationNotes: clampStr(item.authorizationNotes, 500),
    status: item.status,
    permissions: normalizePermissions(item.role, item.permissions),
    lastLoginAt: clampStr(item.lastLoginAt, 64),
    createdAtIso: clampStr(item.createdAt, 64),
    updatedAtIso: clampStr(item.updatedAt, 64),
  });
}

function serializeAccessLink(item: UserInviteLink, user: FirebaseUser): Record<string, unknown> {
  const id = sanitizeId(item.id);
  return stripUndefined({
    ...buildEnvelope('accessLinks', id, user, false),
    userId: sanitizeId(item.userId),
    userName: clampStr(item.userName, 120),
    userRole: item.userRole,
    farmScope: clampStr(item.farmScope, 64),
    token: clampReqStr(item.token, 200),
    url: clampStr(item.url, 500),
    expiresAt: item.expiresAt ? clampStr(item.expiresAt, 64) : undefined,
    neverExpires: Boolean(item.neverExpires),
    createdBy: clampReqStr(item.createdBy, 120, user.displayName || 'Administrador'),
    revoked: Boolean(item.revoked),
    revokedAt: clampStr(item.revokedAt, 64),
    lastUsedAt: clampStr(item.lastUsedAt, 64),
    useCount: item.useCount !== undefined ? nonNegNum(item.useCount) : 0,
    status: item.status,
  });
}

// --- Batch helpers ---

interface BatchOp {
  collectionName: string;
  id: string;
  data: Record<string, unknown>;
}

async function commitBatchedOps(ops: BatchOp[]): Promise<void> {
  const CHUNK_SIZE = 350;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.set(doc(db, op.collectionName, op.id), op.data);
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, chunk[0]?.collectionName || 'batch');
    }
  }
}

export async function ensureAdminMarker(user: FirebaseUser): Promise<void> {
  if (!user.emailVerified || user.email?.toLowerCase() !== BOOTSTRAP_ADMIN_EMAIL) return;
  const path = `admins/${user.uid}`;
  try {
    const ref = doc(db, 'admins', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(
        ref,
        stripUndefined({
          uid: user.uid,
          email: user.email,
          name: clampStr(user.displayName || 'Administradora', 120),
          workspaceId: WORKSPACE_ID,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function checkIsFirebaseAdmin(user: FirebaseUser): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export interface WorkspaceSnapshotData {
  farms: Farm[];
  sectors: Sector[];
  parcels: Parcel[];
  plastics: PlasticMaterial[];
  stock: StockItem[];
  movements: StockMovement[];
  installations: PlasticInstallation[];
  removals: PlasticRemoval[];
  serroplastRecords: SerroplastRecord[];
  activities: PlasticultureActivity[];
  activityTypes: ActivityTypeItem[];
  plasticulturePlanActivities: PlasticulturePlanActivity[];
  plasticultureCatalogItems: PlasticultureCatalogItem[];
  auditLogs: AuditLog[];
  coveredHectareValue: number;
  users?: UserProfile[];
  invites?: UserInviteLink[];
}

export async function seedCloudIfEmpty(
  user: FirebaseUser,
  isFirebaseAdmin: boolean,
  localData: WorkspaceSnapshotData
): Promise<boolean> {
  const isBootstrapEmail = user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
  try {
    const farmsQuery = isBootstrapEmail
      ? collection(db, 'farms')
      : query(
          collection(db, 'farms'),
          where('authorizedEmails', 'array-contains', user.email || '')
        );
    const farmsSnap = await getDocs(farmsQuery);
    if (!farmsSnap.empty) {
      if (isBootstrapEmail) {
        const settingsSnap = await getDoc(doc(db, 'settings', 'workspace'));
        if (settingsSnap.exists()) return false;
      } else {
        return false;
      }
    } else if (!isBootstrapEmail) {
      // Non-admin user without existing shared docs can check ownerUid-scoped farms
      const ownFarmsSnap = await getDocs(
        query(collection(db, 'farms'), where('ownerUid', '==', user.uid))
      );
      if (!ownFarmsSnap.empty) return false;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'farms');
  }

  // Batch 1: settings + farms + plastics + activityTypes (so existsAfter(/farms/{id}) succeeds for batches 2+)
  const batch1: BatchOp[] = [
    {
      collectionName: 'settings',
      id: 'workspace',
      data: stripUndefined({
        ...buildEnvelope('settings', 'workspace', user),
        coveredHectareValue: nonNegNum(localData.coveredHectareValue),
        initialized: true,
        updatedBy: clampStr(user.displayName || user.email || 'Admin', 120),
      }),
    },
    ...localData.farms.map((f) => ({
      collectionName: 'farms',
      id: sanitizeId(f.id),
      data: serializeFarm(f, user),
    })),
    ...localData.plastics.map((p) => ({
      collectionName: 'plastics',
      id: sanitizeId(p.id),
      data: serializePlastic(p, user),
    })),
    ...localData.activityTypes.map((t) => ({
      collectionName: 'activityTypes',
      id: sanitizeId(t.id),
      data: serializeActivityType(t, user),
    })),
  ];

  await commitBatchedOps(batch1);

  const batch2: BatchOp[] = [
    ...localData.sectors.map((s) => ({
      collectionName: 'sectors',
      id: sanitizeId(s.id),
      data: serializeSector(s, user),
    })),
    ...localData.parcels.map((p) => ({
      collectionName: 'parcels',
      id: sanitizeId(p.id),
      data: serializeParcel(p, user),
    })),
    ...localData.stock.map((s) => ({
      collectionName: 'stock',
      id: sanitizeId(s.id),
      data: serializeStock(s, user),
    })),
    ...localData.movements.map((m) => ({
      collectionName: 'movements',
      id: sanitizeId(m.id),
      data: serializeMovement(m, user),
    })),
    ...localData.installations.map((i) => ({
      collectionName: 'installations',
      id: sanitizeId(i.id),
      data: serializeInstallation(i, user),
    })),
    ...localData.removals.map((r) => ({
      collectionName: 'removals',
      id: sanitizeId(r.id),
      data: serializeRemoval(r, user),
    })),
    ...localData.serroplastRecords.map((r) => ({
      collectionName: 'serroplastRecords',
      id: sanitizeId(r.id),
      data: serializeSerroplast(r, user),
    })),
    ...localData.activities.map((a) => ({
      collectionName: 'activities',
      id: sanitizeId(a.id),
      data: serializeActivity(a, user),
    })),
    ...localData.plasticulturePlanActivities.map((a) => ({
      collectionName: 'planActivities',
      id: sanitizeId(a.id),
      data: serializePlanActivity(a, user),
    })),
    ...localData.plasticultureCatalogItems.map((c) => ({
      collectionName: 'catalogItems',
      id: sanitizeId(c.id),
      data: serializeCatalogItem(c, user),
    })),
    ...localData.auditLogs.slice(0, 150).map((l) => ({
      collectionName: 'auditLogs',
      id: sanitizeId(l.id),
      data: serializeAuditLog(l, user),
    })),
  ];

  if (isFirebaseAdmin) {
    if (localData.users) {
      batch2.push(
        ...localData.users.map((u) => ({
          collectionName: 'users',
          id: sanitizeId(u.id),
          data: serializeManagedUser(u, user),
        }))
      );
    }
    if (localData.invites) {
      batch2.push(
        ...localData.invites.map((inv) => ({
          collectionName: 'accessLinks',
          id: sanitizeId(inv.id),
          data: serializeAccessLink(inv, user),
        }))
      );
    }
  }

  await commitBatchedOps(batch2);
  return true;
}

export async function pushFullSnapshotToCloud(
  user: FirebaseUser,
  isFirebaseAdmin: boolean,
  data: WorkspaceSnapshotData
): Promise<void> {
  const batch1: BatchOp[] = [
    {
      collectionName: 'settings',
      id: 'workspace',
      data: stripUndefined({
        ...buildEnvelope('settings', 'workspace', user),
        coveredHectareValue: nonNegNum(data.coveredHectareValue),
        initialized: true,
        updatedBy: clampStr(user.displayName || user.email || 'Admin', 120),
      }),
    },
    ...data.farms.map((f) => ({
      collectionName: 'farms',
      id: sanitizeId(f.id),
      data: serializeFarm(f, user),
    })),
    ...data.plastics.map((p) => ({
      collectionName: 'plastics',
      id: sanitizeId(p.id),
      data: serializePlastic(p, user),
    })),
    ...data.activityTypes.map((t) => ({
      collectionName: 'activityTypes',
      id: sanitizeId(t.id),
      data: serializeActivityType(t, user),
    })),
  ];
  await commitBatchedOps(batch1);

  const batch2: BatchOp[] = [
    ...data.sectors.map((s) => ({ collectionName: 'sectors', id: sanitizeId(s.id), data: serializeSector(s, user) })),
    ...data.parcels.map((p) => ({ collectionName: 'parcels', id: sanitizeId(p.id), data: serializeParcel(p, user) })),
    ...data.stock.map((s) => ({ collectionName: 'stock', id: sanitizeId(s.id), data: serializeStock(s, user) })),
    ...data.movements.map((m) => ({ collectionName: 'movements', id: sanitizeId(m.id), data: serializeMovement(m, user) })),
    ...data.installations.map((i) => ({ collectionName: 'installations', id: sanitizeId(i.id), data: serializeInstallation(i, user) })),
    ...data.removals.map((r) => ({ collectionName: 'removals', id: sanitizeId(r.id), data: serializeRemoval(r, user) })),
    ...data.serroplastRecords.map((r) => ({ collectionName: 'serroplastRecords', id: sanitizeId(r.id), data: serializeSerroplast(r, user) })),
    ...data.activities.map((a) => ({ collectionName: 'activities', id: sanitizeId(a.id), data: serializeActivity(a, user) })),
    ...data.plasticulturePlanActivities.map((a) => ({ collectionName: 'planActivities', id: sanitizeId(a.id), data: serializePlanActivity(a, user) })),
    ...data.plasticultureCatalogItems.map((c) => ({ collectionName: 'catalogItems', id: sanitizeId(c.id), data: serializeCatalogItem(c, user) })),
  ];
  if (isFirebaseAdmin && data.users) {
    batch2.push(...data.users.map((u) => ({ collectionName: 'users', id: sanitizeId(u.id), data: serializeManagedUser(u, user) })));
  }
  await commitBatchedOps(batch2);
}

// --- Incremental Sync for Changed Entities ---

export async function syncDiffToCloud<T extends { id: string }>(
  collectionName: string,
  prevList: T[],
  nextList: T[],
  user: FirebaseUser | null,
  serializer: (item: T, u: FirebaseUser) => Record<string, unknown>,
  options: { allowUpdate?: boolean; allowDelete?: boolean } = {}
): Promise<void> {
  if (!user || !user.emailVerified) return;
  const { allowUpdate = true, allowDelete = true } = options;

  const prevMap = new Map(prevList.map((i) => [i.id, i]));
  const nextMap = new Map(nextList.map((i) => [i.id, i]));
  const ops: BatchOp[] = [];
  const deletes: string[] = [];

  for (const item of nextList) {
    const prev = prevMap.get(item.id);
    if (!prev) {
      ops.push({ collectionName, id: sanitizeId(item.id), data: serializer(item, user) });
    } else if (allowUpdate && JSON.stringify(prev) !== JSON.stringify(item)) {
      ops.push({ collectionName, id: sanitizeId(item.id), data: serializer(item, user) });
    }
  }

  if (allowDelete) {
    for (const oldItem of prevList) {
      if (!nextMap.has(oldItem.id)) {
        deletes.push(sanitizeId(oldItem.id));
      }
    }
  }

  if (ops.length > 0) {
    await commitBatchedOps(ops);
  }
  for (const id of deletes) {
    try {
      await deleteDoc(doc(db, collectionName, id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${id}`);
    }
  }
}

export async function saveSettingToCloud(
  coveredHectareValue: number,
  user: FirebaseUser | null
): Promise<void> {
  if (!user || !user.emailVerified) return;
  const path = 'settings/workspace';
  try {
    await setDoc(
      doc(db, 'settings', 'workspace'),
      stripUndefined({
        ...buildEnvelope('settings', 'workspace', user),
        coveredHectareValue: nonNegNum(coveredHectareValue),
        initialized: true,
        updatedBy: clampStr(user.displayName || user.email || 'Admin', 120),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveUserToCloud(userProfile: UserProfile, user: FirebaseUser | null): Promise<void> {
  if (!user || !user.emailVerified) return;
  const id = sanitizeId(userProfile.id);
  try {
    await setDoc(doc(db, 'users', id), serializeManagedUser(userProfile, user));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${id}`);
  }
}

export async function deleteUserFromCloud(userId: string, user: FirebaseUser | null): Promise<void> {
  if (!user || !user.emailVerified) return;
  const id = sanitizeId(userId);
  try {
    await deleteDoc(doc(db, 'users', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${id}`);
  }
}

export async function saveInviteToCloud(invite: UserInviteLink, user: FirebaseUser | null): Promise<void> {
  if (!user || !user.emailVerified) return;
  const id = sanitizeId(invite.id);
  try {
    await setDoc(doc(db, 'accessLinks', id), serializeAccessLink(invite, user));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `accessLinks/${id}`);
  }
}

export const CloudSerializers = {
  farm: serializeFarm,
  sector: serializeSector,
  parcel: serializeParcel,
  plastic: serializePlastic,
  stock: serializeStock,
  movement: serializeMovement,
  installation: serializeInstallation,
  removal: serializeRemoval,
  serroplast: serializeSerroplast,
  activity: serializeActivity,
  activityType: serializeActivityType,
  planActivity: serializePlanActivity,
  catalogItem: serializeCatalogItem,
  auditLog: serializeAuditLog,
  user: serializeManagedUser,
  accessLink: serializeAccessLink,
};

// --- Real-Time Listeners ---

export interface CloudListenerCallbacks {
  onFarms: (list: Farm[]) => void;
  onSectors: (list: Sector[]) => void;
  onParcels: (list: Parcel[]) => void;
  onPlastics: (list: PlasticMaterial[]) => void;
  onStock: (list: StockItem[]) => void;
  onMovements: (list: StockMovement[]) => void;
  onInstallations: (list: PlasticInstallation[]) => void;
  onRemovals: (list: PlasticRemoval[]) => void;
  onSerroplast: (list: SerroplastRecord[]) => void;
  onActivities: (list: PlasticultureActivity[]) => void;
  onActivityTypes: (list: ActivityTypeItem[]) => void;
  onPlanActivities: (list: PlasticulturePlanActivity[]) => void;
  onCatalogItems: (list: PlasticultureCatalogItem[]) => void;
  onAuditLogs: (list: AuditLog[]) => void;
  onCoveredHectareValue: (val: number) => void;
  onUsers?: (list: UserProfile[]) => void;
}

function subscribeCol<T>(
  collectionName: string,
  user: FirebaseUser,
  allowEmptyUpdates: boolean,
  handler: (items: T[]) => void,
  mapper?: (raw: Record<string, unknown>) => T
): Unsubscribe {
  const isBootstrapEmail = user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
  const targetQuery = isBootstrapEmail
    ? collection(db, collectionName)
    : collectionName === 'users' || collectionName === 'accessLinks'
      ? query(collection(db, collectionName), where('ownerUid', '==', user.uid))
      : query(
          collection(db, collectionName),
          where('authorizedEmails', 'array-contains', user.email || '')
        );

  let seenData = false;
  return onSnapshot(
    targetQuery,
    (snapshot) => {
      if (snapshot.empty) {
        if (!allowEmptyUpdates || !seenData) return;
        handler([]);
        return;
      }
      seenData = true;
      const items: T[] = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        recordMeta(collectionName, d.id, raw);
        const clean = stripEnvelope<T>(raw);
        return mapper ? mapper(clean as Record<string, unknown>) : clean;
      });
      handler(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, collectionName);
    }
  );
}

export function subscribeToCloudWorkspace(
  user: FirebaseUser,
  isFirebaseAdmin: boolean,
  callbacks: CloudListenerCallbacks
): () => void {
  const unsubs: Unsubscribe[] = [];
  const isBootstrapEmail = user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;

  const settingsTarget = isBootstrapEmail
    ? collection(db, 'settings')
    : query(collection(db, 'settings'), where('authorizedEmails', 'array-contains', user.email || ''));

  unsubs.push(
    onSnapshot(
      settingsTarget,
      (snapshot) => {
        const workspaceDoc = snapshot.docs.find((d) => d.id === 'workspace') || snapshot.docs[0];
        if (!workspaceDoc) return;
        const raw = workspaceDoc.data() as Record<string, unknown>;
        recordMeta('settings', workspaceDoc.id, raw);
        if (typeof raw.coveredHectareValue === 'number') {
          callbacks.onCoveredHectareValue(raw.coveredHectareValue);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/workspace');
      }
    )
  );

  unsubs.push(subscribeCol<Farm>('farms', user, false, callbacks.onFarms));
  unsubs.push(subscribeCol<Sector>('sectors', user, true, callbacks.onSectors));
  unsubs.push(subscribeCol<Parcel>('parcels', user, true, callbacks.onParcels));
  unsubs.push(subscribeCol<PlasticMaterial>('plastics', user, false, callbacks.onPlastics));
  unsubs.push(subscribeCol<StockItem>('stock', user, true, callbacks.onStock));
  unsubs.push(
    subscribeCol<StockMovement>('movements', user, true, (list) => {
      callbacks.onMovements(list.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || '')));
    })
  );
  unsubs.push(
    subscribeCol<PlasticInstallation>('installations', user, true, (list) => {
      callbacks.onInstallations(list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    })
  );
  unsubs.push(
    subscribeCol<PlasticRemoval>('removals', user, true, (list) => {
      callbacks.onRemovals(list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    })
  );
  unsubs.push(subscribeCol<SerroplastRecord>('serroplastRecords', user, true, callbacks.onSerroplast));
  unsubs.push(
    subscribeCol<PlasticultureActivity>('activities', user, true, (list) => {
      callbacks.onActivities(list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    })
  );
  unsubs.push(subscribeCol<ActivityTypeItem>('activityTypes', user, true, callbacks.onActivityTypes));
  unsubs.push(subscribeCol<PlasticulturePlanActivity>('planActivities', user, true, callbacks.onPlanActivities));
  unsubs.push(subscribeCol<PlasticultureCatalogItem>('catalogItems', user, true, callbacks.onCatalogItems));
  unsubs.push(
    subscribeCol<AuditLog>('auditLogs', user, true, (list) => {
      callbacks.onAuditLogs(list.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || '')));
    })
  );

  if (isFirebaseAdmin && callbacks.onUsers) {
    const onUsersCb = callbacks.onUsers;
    unsubs.push(
      subscribeCol<UserProfile>(
        'users',
        user,
        true,
        onUsersCb,
        (raw) => {
          const u = raw as unknown as UserProfile;
          return {
            ...u,
            permissions: normalizePermissions(u.role, u.permissions),
          };
        }
      )
    );
  }

  return () => {
    unsubs.forEach((u) => {
      try {
        u();
      } catch {
        // Ignore cleanup errors
      }
    });
  };
}
