import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';
import type {
  UserPermissionKey,
  UserPermissions,
  UserProfile,
  UserRole,
  UserStatus,
} from './src/types/index.ts';
import { ALL_PERMISSION_KEYS, normalizePermissions } from './src/utils/permissions.ts';

interface StoredUser {
  id: string;
  name: string;
  email?: string;
  login: string;
  role: UserRole;
  jobTitle: string;
  farmScope: string;
  allowedFarmIds?: string[];
  farmAssigned?: string;
  authorizationNotes?: string;
  status: UserStatus;
  permissions: UserPermissions;
  passwordHash?: string;
  passwordSalt?: string;
  tokenVersion: number;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
  avatarUrl?: string;
}

interface StoredInvite {
  id: string;
  userId: string;
  token: string;
  expiresAt: string | null;
  neverExpires?: boolean;
  reusable?: boolean;
  createdAt: string;
  createdBy: string;
  revoked: boolean;
  revokedAt?: string;
  usedAt?: string;
  lastUsedAt?: string;
  useCount?: number;
}

interface AccessControlStore {
  sessionSecret?: string;
  adminBootstrapped: boolean;
  users: StoredUser[];
  invites: StoredInvite[];
}

interface TokenPayload {
  sub: string;
  role: UserRole;
  v: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
}

const PORT = Number(process.env.PORT || 3000);
const ENV_SESSION_SECRET = process.env.SESSION_SECRET?.trim() || '';
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'access-control.json');

const FARM_NAMES: Record<string, string> = {
  'farm-lab1': 'Labrunier I',
  'farm-lab2': 'Labrunier II',
  'farm-br-uvas': 'Brasil Uvas',
  'farm-vale-uvas': 'Vale das Uvas',
};

const VALID_ROLES: UserRole[] = ['Administrador', 'Gestor', 'Operador'];
const VALID_STATUSES: UserStatus[] = ['Ativo', 'Inativo'];
const VALID_PERMISSION_KEYS: UserPermissionKey[] = ALL_PERMISSION_KEYS;

function createDefaultStore(): AccessControlStore {
  const now = new Date().toISOString();
  return {
    sessionSecret: crypto.randomBytes(32).toString('hex'),
    adminBootstrapped: false,
    users: [
      {
        id: 'user-larissa',
        name: 'Larissa Pereira',
        email: '',
        login: 'larissa.pereira',
        role: 'Administrador',
        jobTitle: 'Administradora Geral de Plasticultura',
        farmScope: 'ALL',
        status: 'Ativo',
        permissions: normalizePermissions('Administrador'),
        tokenVersion: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'user-carlos',
        name: 'Carlos Eduardo Mendes',
        email: '',
        login: 'carlos.mendes',
        role: 'Gestor',
        jobTitle: 'Gestor Agrícola',
        farmScope: 'farm-lab1',
        farmAssigned: 'Labrunier I',
        status: 'Ativo',
        permissions: normalizePermissions('Gestor'),
        tokenVersion: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'user-joao',
        name: 'João Marcos da Silva',
        email: '',
        login: 'joao.silva',
        role: 'Operador',
        jobTitle: 'Operador de Campo',
        farmScope: 'farm-br-uvas',
        farmAssigned: 'Brasil Uvas',
        status: 'Ativo',
        permissions: normalizePermissions('Operador'),
        tokenVersion: 1,
        createdAt: now,
        updatedAt: now,
      },
    ],
    invites: [],
  };
}

function readStore(): AccessControlStore {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      const initial = createDefaultStore();
      writeStore(initial);
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as AccessControlStore;
    if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
      const initial = createDefaultStore();
      writeStore(initial);
      return initial;
    }
    let needsSave = false;
    let sessionSecret = parsed.sessionSecret;
    if (!sessionSecret) {
      sessionSecret = crypto.randomBytes(32).toString('hex');
      needsSave = true;
    }
    const store: AccessControlStore = {
      sessionSecret,
      adminBootstrapped: Boolean(parsed.adminBootstrapped),
      users: parsed.users.map((u) => {
        const scope = u.farmScope || 'ALL';
        const allowedFarmIds = Array.isArray(u.allowedFarmIds)
          ? u.allowedFarmIds.filter((fid) => Object.prototype.hasOwnProperty.call(FARM_NAMES, fid))
          : scope !== 'ALL' && scope !== 'CUSTOM' && Object.prototype.hasOwnProperty.call(FARM_NAMES, scope)
            ? [scope]
            : [];
        return {
          ...u,
          email: u.email || '',
          login: u.login || (u.email ? u.email.split('@')[0] : '') || u.id,
          farmScope: scope,
          allowedFarmIds,
          authorizationNotes: u.authorizationNotes || '',
          status: VALID_STATUSES.includes(u.status) ? u.status : 'Ativo',
          permissions: normalizePermissions(u.role, u.permissions),
          tokenVersion: typeof u.tokenVersion === 'number' ? u.tokenVersion : 1,
        };
      }),
      invites: Array.isArray(parsed.invites) ? parsed.invites : [],
    };
    if (needsSave) {
      writeStore(store);
    }
    return store;
  } catch {
    const initial = createDefaultStore();
    writeStore(initial);
    return initial;
  }
}

function writeStore(store: AccessControlStore): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
}

function getSessionSecret(store: AccessControlStore): string {
  if (ENV_SESSION_SECRET) return ENV_SESSION_SECRET;
  if (store.sessionSecret) return store.sessionSecret;
  store.sessionSecret = crypto.randomBytes(32).toString('hex');
  writeStore(store);
  return store.sessionSecret;
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

function verifyPassword(password: string, storedHash?: string, storedSalt?: string): boolean {
  if (!storedHash || !storedSalt) return false;
  const candidate = crypto.scryptSync(password, storedSalt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function verifyEnvPasscode(candidate: string, envPasscode: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(envPasscode).digest();
  return crypto.timingSafeEqual(a, b);
}

function signSessionToken(user: StoredUser, store: AccessControlStore): string {
  const secret = getSessionSecret(store);
  const payload: TokenPayload = {
    sub: user.id,
    role: user.role,
    v: user.tokenVersion,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadEncoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payloadEncoded).digest('base64url');
  return `${payloadEncoded}.${sig}`;
}

function verifySessionToken(token: string, store: AccessControlStore): TokenPayload | null {
  const secret = getSessionSecret(store);
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadEncoded, sig] = parts;
  if (!payloadEncoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(payloadEncoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadEncoded, 'base64url').toString('utf-8')) as TokenPayload;
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function formatFarmAssignedLabel(farmScope: string, allowedFarmIds?: string[], fallback?: string): string {
  const ids = Array.isArray(allowedFarmIds) && allowedFarmIds.length > 0
    ? allowedFarmIds
    : farmScope !== 'ALL' && farmScope !== 'CUSTOM' && FARM_NAMES[farmScope]
      ? [farmScope]
      : [];
  if (farmScope === 'ALL' || ids.length === 0 || ids.length >= Object.keys(FARM_NAMES).length) {
    return 'Todas as Fazendas';
  }
  const names = ids.map((id) => FARM_NAMES[id] || id);
  return names.join(', ') || fallback || 'Fazenda vinculada';
}

function sanitizeUser(user: StoredUser): UserProfile {
  const allowedFarmIds = Array.isArray(user.allowedFarmIds)
    ? user.allowedFarmIds
    : user.farmScope !== 'ALL' && user.farmScope !== 'CUSTOM' && FARM_NAMES[user.farmScope]
      ? [user.farmScope]
      : [];

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    login: user.login,
    role: user.role,
    jobTitle: user.jobTitle,
    farmScope: user.farmScope,
    allowedFarmIds,
    farmAssigned: formatFarmAssignedLabel(user.farmScope, allowedFarmIds, user.farmAssigned),
    authorizationNotes: user.authorizationNotes || '',
    status: user.status,
    permissions: normalizePermissions(user.role, user.permissions),
    hasPasswordSet: Boolean(user.passwordHash),
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    avatarUrl: user.avatarUrl || '',
  };
}

function getEnvAdminPasscode(): string {
  const val = process.env.ADMIN_PASSCODE?.trim();
  return val || '';
}

function getPublicBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL' && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const protoHeader = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
  const proto = protoHeader || req.protocol || 'https';
  const hostHeader = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim();
  const host = hostHeader || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function getInviteStatus(invite: StoredInvite): 'Ativo' | 'Expirado' | 'Revogado' | 'Utilizado' {
  if (invite.revoked) return 'Revogado';
  if (!invite.reusable && invite.usedAt) return 'Utilizado';
  if (!invite.neverExpires && invite.expiresAt && new Date(invite.expiresAt).getTime() <= Date.now()) return 'Expirado';
  return 'Ativo';
}

function sanitizeInvite(invite: StoredInvite, baseUrl: string, users: StoredUser[]) {
  const owner = users.find((u) => u.id === invite.userId);
  return {
    id: invite.id,
    userId: invite.userId,
    userName: owner?.name || 'Usuário removido',
    userEmail: owner?.email || '',
    userRole: owner?.role || 'Operador',
    farmScope: owner?.farmScope || 'ALL',
    allowedFarmIds: owner?.allowedFarmIds || [],
    token: invite.token,
    url: `${baseUrl}/?invite=${encodeURIComponent(invite.token)}`,
    expiresAt: invite.expiresAt,
    neverExpires: Boolean(invite.neverExpires),
    createdAt: invite.createdAt,
    createdBy: invite.createdBy,
    revoked: invite.revoked,
    revokedAt: invite.revokedAt,
    usedAt: invite.usedAt,
    lastUsedAt: invite.lastUsedAt,
    useCount: invite.useCount || 0,
    status: getInviteStatus(invite),
  };
}

function slugifyLogin(name: string, existingUsers: StoredUser[], excludeUserId?: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '') || 'usuario';
  let candidate = base;
  let suffix = 1;
  while (
    existingUsers.some(
      (u) => u.id !== excludeUserId && u.login.toLowerCase() === candidate
    )
  ) {
    suffix += 1;
    candidate = `${base}.${suffix}`;
  }
  return candidate;
}

function createAccessLinkRecord(
  userId: string,
  createdBy: string,
  expiresInHours: number
): StoredInvite {
  const now = new Date();
  const isPermanent = !expiresInHours || expiresInHours <= 0;
  const boundedHours = isPermanent ? 0 : Math.max(1, Math.min(8760, expiresInHours));
  const expiresAt = isPermanent
    ? null
    : new Date(now.getTime() + boundedHours * 60 * 60 * 1000).toISOString();

  return {
    id: `inv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    userId,
    token: crypto.randomBytes(24).toString('base64url'),
    expiresAt,
    neverExpires: isPermanent,
    reusable: true,
    createdAt: now.toISOString(),
    createdBy,
    revoked: false,
    useCount: 0,
  };
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação obrigatória.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const store = readStore();
  const payload = verifySessionToken(token, store);
  if (!payload) {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Entre novamente pelo seu link ou QR Code.' });
    return;
  }

  const user = store.users.find((u) => u.id === payload.sub);
  if (!user || user.status !== 'Ativo' || user.tokenVersion !== payload.v) {
    res.status(401).json({ error: 'Acesso revogado ou usuário inativo.' });
    return;
  }

  req.authUser = user;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'Administrador' || req.authUser.status !== 'Ativo') {
    res.status(403).json({ error: 'Somente o administrador pode gerenciar usuários e permissões.' });
    return;
  }
  next();
}

function resolveFarmAuthorization(
  farmScopeInput: unknown,
  allowedFarmIdsInput: unknown
): { farmScope: string; allowedFarmIds: string[] } | null {
  const allFarmIds = Object.keys(FARM_NAMES);
  if (Array.isArray(allowedFarmIdsInput)) {
    const validIds = Array.from(
      new Set(
        allowedFarmIdsInput
          .filter((id): id is string => typeof id === 'string')
          .map((id) => id.trim())
          .filter((id) => Object.prototype.hasOwnProperty.call(FARM_NAMES, id))
      )
    );
    if (farmScopeInput === 'ALL' || validIds.length >= allFarmIds.length) {
      return { farmScope: 'ALL', allowedFarmIds: [] };
    }
    if (validIds.length === 1) {
      return { farmScope: validIds[0], allowedFarmIds: validIds };
    }
    if (validIds.length > 1) {
      return { farmScope: 'CUSTOM', allowedFarmIds: validIds };
    }
    return null;
  }

  if (typeof farmScopeInput !== 'string') return null;
  const trimmed = farmScopeInput.trim();
  if (trimmed === 'ALL') {
    return { farmScope: 'ALL', allowedFarmIds: [] };
  }
  if (Object.prototype.hasOwnProperty.call(FARM_NAMES, trimmed)) {
    return { farmScope: trimmed, allowedFarmIds: [trimmed] };
  }
  return null;
}

function parsePermissionsInput(role: UserRole, input: unknown): UserPermissions {
  if (!input || typeof input !== 'object') {
    return normalizePermissions(role);
  }
  const partial: Partial<UserPermissions> = {};
  const obj = input as Record<string, unknown>;
  for (const key of VALID_PERMISSION_KEYS) {
    if (typeof obj[key] === 'boolean') {
      partial[key] = obj[key] as boolean;
    }
  }
  return normalizePermissions(role, partial);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Ensure initial store exists on disk
  readStore();

  // Public auth status (no user list or secrets leaked)
  app.get('/api/auth/status', (req, res) => {
    const store = readStore();
    const hasEnvPasscode = Boolean(getEnvAdminPasscode());
    const primaryAdmin = store.users.find((u) => u.role === 'Administrador' && u.status === 'Ativo');
    const needsAdminBootstrap = !store.adminBootstrapped;

    res.json({
      hasEnvPasscode,
      needsAdminBootstrap,
      adminName: needsAdminBootstrap ? primaryAdmin?.name || 'Larissa Pereira' : undefined,
      appPublicUrl: getPublicBaseUrl(req),
    });
  });

  // One-time inline first-run Admin activation via QR Code & Link (no email or password required)
  app.post('/api/auth/bootstrap-admin', (req, res) => {
    const store = readStore();
    if (store.adminBootstrapped) {
      res.status(403).json({ error: 'Configuração inicial já concluída. Entre utilizando seu QR Code ou Link de acesso.' });
      return;
    }

    const { name } = req.body as { name?: unknown };
    const adminIndex = store.users.findIndex((u) => u.role === 'Administrador');
    if (adminIndex < 0) {
      res.status(500).json({ error: 'Conta administradora padrão não encontrada.' });
      return;
    }

    const now = new Date().toISOString();
    const currentAdmin = store.users[adminIndex];
    if (typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 120) {
      currentAdmin.name = name.trim();
      currentAdmin.login = slugifyLogin(currentAdmin.name, store.users, currentAdmin.id);
    }
    currentAdmin.status = 'Ativo';
    currentAdmin.permissions = normalizePermissions('Administrador');
    currentAdmin.lastLoginAt = now;
    currentAdmin.updatedAt = now;
    store.adminBootstrapped = true;

    // Ensure the Administrator has an active permanent QR Code / Link immediately
    let adminInvite = store.invites.find(
      (inv) => inv.userId === currentAdmin.id && getInviteStatus(inv) === 'Ativo'
    );
    if (!adminInvite) {
      adminInvite = createAccessLinkRecord(currentAdmin.id, currentAdmin.name, 0);
      store.invites.push(adminInvite);
    }

    writeStore(store);

    const token = signSessionToken(currentAdmin, store);
    const baseUrl = getPublicBaseUrl(req);
    res.json({
      token,
      user: sanitizeUser(currentAdmin),
      accessLink: sanitizeInvite(adminInvite, baseUrl, store.users),
    });
  });

  // Legacy login endpoint (kept only for optional env passcode fallback if configured)
  app.post('/api/auth/login', (req, res) => {
    const { identifier, password } = req.body as { identifier?: unknown; password?: unknown };
    if (typeof identifier !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'O acesso ao sistema é realizado somente por QR Code ou Link.' });
      return;
    }

    const cleanId = identifier.trim().toLowerCase();
    const store = readStore();
    const user = store.users.find(
      (u) => (u.email && u.email.toLowerCase() === cleanId) || u.login.toLowerCase() === cleanId
    );

    if (!user || user.status !== 'Ativo') {
      res.status(401).json({ error: 'Acesso não autorizado. Utilize seu QR Code ou Link de acesso.' });
      return;
    }

    const envPasscode = getEnvAdminPasscode();
    const isEnvAdminMatch =
      user.role === 'Administrador' &&
      Boolean(envPasscode) &&
      verifyEnvPasscode(password, envPasscode);
    const isStoredMatch = verifyPassword(password, user.passwordHash, user.passwordSalt);

    if (!isEnvAdminMatch && !isStoredMatch) {
      res.status(401).json({ error: 'Acesso exclusivo por QR Code ou Link de convite.' });
      return;
    }

    user.lastLoginAt = new Date().toISOString();
    writeStore(store);

    const token = signSessionToken(user, store);
    res.json({ token, user: sanitizeUser(user) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  app.post('/api/auth/logout', requireAuth, (_req, res) => {
    res.json({ success: true });
  });

  // Public invite / access link validation
  app.get('/api/auth/invite/:token', (req, res) => {
    const token = String(req.params.token || '').trim();
    if (!token || token.length > 200) {
      res.status(400).json({ valid: false, reason: 'Link ou QR Code de acesso inválido.' });
      return;
    }

    const store = readStore();
    const invite = store.invites.find((inv) => {
      const a = Buffer.from(inv.token);
      const b = Buffer.from(token);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    });

    if (!invite) {
      res.status(404).json({ valid: false, reason: 'Link ou QR Code de acesso não encontrado.' });
      return;
    }

    const status = getInviteStatus(invite);
    if (status === 'Revogado') {
      res.status(403).json({ valid: false, reason: 'Este acesso foi revogado pelo administrador.' });
      return;
    }
    if (status === 'Utilizado') {
      res.status(410).json({ valid: false, reason: 'Este link já foi utilizado. Solicite um novo QR Code ao administrador.' });
      return;
    }
    if (status === 'Expirado') {
      res.status(410).json({ valid: false, reason: 'Este link ou QR Code expirou. Solicite um novo ao administrador.' });
      return;
    }

    const user = store.users.find((u) => u.id === invite.userId);
    if (!user) {
      res.status(404).json({ valid: false, reason: 'Usuário vinculado não encontrado.' });
      return;
    }
    if (user.status !== 'Ativo') {
      res.status(403).json({ valid: false, reason: 'Este usuário está bloqueado ou inativo pelo administrador.' });
      return;
    }

    res.json({
      valid: true,
      expiresAt: invite.expiresAt,
      neverExpires: Boolean(invite.neverExpires),
      user: {
        name: user.name,
        login: user.login,
        role: user.role,
        jobTitle: user.jobTitle,
        farmScope: user.farmScope,
        allowedFarmIds: user.allowedFarmIds || [],
        farmAssigned: formatFarmAssignedLabel(user.farmScope, user.allowedFarmIds, user.farmAssigned),
      },
    });
  });

  // Direct passwordless / email-less login via QR Code or Access Link
  app.post('/api/auth/access-by-link', (req, res) => {
    const { token } = req.body as { token?: unknown };
    if (typeof token !== 'string' || !token.trim()) {
      res.status(400).json({ error: 'Link ou código de acesso inválido.' });
      return;
    }

    const cleanToken = token.trim();
    const store = readStore();
    const invite = store.invites.find((inv) => {
      const a = Buffer.from(inv.token);
      const b = Buffer.from(cleanToken);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    });

    if (!invite) {
      res.status(404).json({ error: 'Link ou QR Code de acesso não encontrado.' });
      return;
    }

    const status = getInviteStatus(invite);
    if (status !== 'Ativo') {
      res.status(403).json({
        error:
          status === 'Revogado'
            ? 'Este acesso foi revogado pelo administrador.'
            : status === 'Utilizado'
              ? 'Este link já foi utilizado.'
              : 'Este link ou QR Code expirou. Solicite um novo ao administrador.',
      });
      return;
    }

    const user = store.users.find((u) => u.id === invite.userId);
    if (!user || user.status !== 'Ativo') {
      res.status(403).json({ error: 'Usuário bloqueado, inativo ou não autorizado.' });
      return;
    }

    const now = new Date().toISOString();
    user.lastLoginAt = now;
    user.updatedAt = now;
    invite.lastUsedAt = now;
    invite.useCount = (invite.useCount || 0) + 1;
    // Keep reusable links active so the user can always sign in via their QR Code / Link until revoked
    if (invite.reusable === undefined) {
      invite.reusable = true;
    }

    writeStore(store);

    const sessionToken = signSessionToken(user, store);
    res.json({ token: sessionToken, user: sanitizeUser(user) });
  });

  // Backwards-compatible alias for direct link activation without password
  app.post('/api/auth/activate-invite', (req, res) => {
    const { token } = req.body as { token?: unknown };
    if (typeof token !== 'string' || !token.trim()) {
      res.status(400).json({ error: 'Token de acesso obrigatório.' });
      return;
    }
    const cleanToken = token.trim();
    const store = readStore();
    const invite = store.invites.find((inv) => {
      const a = Buffer.from(inv.token);
      const b = Buffer.from(cleanToken);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    });
    if (!invite || getInviteStatus(invite) !== 'Ativo') {
      res.status(403).json({ error: 'Link ou QR Code inválido, revogado ou expirado.' });
      return;
    }
    const user = store.users.find((u) => u.id === invite.userId);
    if (!user || user.status !== 'Ativo') {
      res.status(403).json({ error: 'Usuário inativo ou não autorizado.' });
      return;
    }
    const now = new Date().toISOString();
    user.lastLoginAt = now;
    invite.lastUsedAt = now;
    invite.useCount = (invite.useCount || 0) + 1;
    invite.reusable = true;
    writeStore(store);

    const sessionToken = signSessionToken(user, store);
    res.json({ token: sessionToken, user: sanitizeUser(user) });
  });

  app.get('/api/config/public-url', requireAuth, (req, res) => {
    res.json({ publicUrl: getPublicBaseUrl(req) });
  });

  // Admin-only: List users & invites
  app.get('/api/users', requireAuth, requireAdmin, (req, res) => {
    const store = readStore();
    const baseUrl = getPublicBaseUrl(req);
    res.json({
      users: store.users.map(sanitizeUser),
      invites: store.invites
        .map((inv) => sanitizeInvite(inv, baseUrl, store.users))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      publicUrl: baseUrl,
    });
  });

  // Admin-only: Create user (no email or password required; auto-generates QR Code / Link)
  app.post('/api/users', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const role = VALID_ROLES.includes(body.role as UserRole) ? (body.role as UserRole) : null;
    const status = VALID_STATUSES.includes(body.status as UserStatus) ? (body.status as UserStatus) : 'Ativo';
    const farmAuth = resolveFarmAuthorization(body.farmScope ?? 'ALL', body.allowedFarmIds);
    const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim() : '';
    const authorizationNotes =
      typeof body.authorizationNotes === 'string' ? body.authorizationNotes.trim().slice(0, 500) : '';
    const expiresInHours = body.expiresInHours !== undefined ? Number(body.expiresInHours) : 0;

    if (name.length < 2 || name.length > 120) {
      res.status(400).json({ error: 'Informe um nome completo válido.' });
      return;
    }
    if (!role) {
      res.status(400).json({ error: 'Cargo/perfil inválido.' });
      return;
    }
    if (!farmAuth) {
      res.status(400).json({ error: 'Selecione pelo menos uma fazenda válida ou Todas as Fazendas.' });
      return;
    }

    const store = readStore();
    const login =
      typeof body.login === 'string' && body.login.trim()
        ? body.login.trim().toLowerCase()
        : slugifyLogin(name, store.users);

    const now = new Date().toISOString();
    const id = `user-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const permissions = parsePermissionsInput(role, body.permissions);

    const newUser: StoredUser = {
      id,
      name,
      email,
      login,
      role,
      jobTitle: jobTitle || role,
      farmScope: farmAuth.farmScope,
      allowedFarmIds: farmAuth.allowedFarmIds,
      farmAssigned: formatFarmAssignedLabel(farmAuth.farmScope, farmAuth.allowedFarmIds),
      authorizationNotes,
      status,
      permissions,
      tokenVersion: 1,
      createdAt: now,
      updatedAt: now,
    };

    store.users.push(newUser);

    let generatedInvite: StoredInvite | null = null;
    if (status === 'Ativo') {
      generatedInvite = createAccessLinkRecord(
        newUser.id,
        req.authUser!.name,
        Number.isFinite(expiresInHours) ? expiresInHours : 0
      );
      store.invites.push(generatedInvite);
    }

    writeStore(store);

    const baseUrl = getPublicBaseUrl(req);
    res.status(201).json({
      user: sanitizeUser(newUser),
      invite: generatedInvite ? sanitizeInvite(generatedInvite, baseUrl, store.users) : undefined,
    });
  });

  // Admin-only: Update user & permissions (no email required)
  app.put('/api/users/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const store = readStore();
    const user = store.users.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : user.name;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : (user.email || '');
    const login = typeof body.login === 'string' && body.login.trim()
      ? body.login.trim().toLowerCase()
      : user.login || slugifyLogin(name, store.users, user.id);
    const role = VALID_ROLES.includes(body.role as UserRole) ? (body.role as UserRole) : user.role;
    const status = VALID_STATUSES.includes(body.status as UserStatus) ? (body.status as UserStatus) : user.status;
    const farmAuth =
      body.farmScope !== undefined || body.allowedFarmIds !== undefined
        ? resolveFarmAuthorization(body.farmScope ?? user.farmScope, body.allowedFarmIds)
        : { farmScope: user.farmScope, allowedFarmIds: user.allowedFarmIds || [] };
    const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim() : user.jobTitle;
    const authorizationNotes =
      typeof body.authorizationNotes === 'string'
        ? body.authorizationNotes.trim().slice(0, 500)
        : user.authorizationNotes || '';

    if (name.length < 2 || name.length > 120) {
      res.status(400).json({ error: 'Nome completo inválido.' });
      return;
    }
    if (!farmAuth) {
      res.status(400).json({ error: 'Selecione pelo menos uma fazenda válida ou Todas as Fazendas.' });
      return;
    }

    // Prevent removing/blocking the last active Administrador
    const otherActiveAdmins = store.users.filter(
      (u) => u.id !== user.id && u.role === 'Administrador' && u.status === 'Ativo'
    );
    if ((role !== 'Administrador' || status !== 'Ativo') && otherActiveAdmins.length === 0) {
      res.status(400).json({
        error: 'O sistema precisa manter pelo menos um Administrador ativo.',
      });
      return;
    }

    user.name = name;
    user.email = email;
    user.login = login;
    user.role = role;
    user.jobTitle = jobTitle || role;
    user.farmScope = farmAuth.farmScope;
    user.allowedFarmIds = farmAuth.allowedFarmIds;
    user.farmAssigned = formatFarmAssignedLabel(farmAuth.farmScope, farmAuth.allowedFarmIds);
    user.authorizationNotes = authorizationNotes;
    user.status = status;
    user.permissions = body.permissions !== undefined
      ? parsePermissionsInput(role, body.permissions)
      : normalizePermissions(role, user.permissions);

    if (status === 'Inativo') {
      user.tokenVersion += 1;
    }

    user.updatedAt = new Date().toISOString();
    writeStore(store);

    res.json({ user: sanitizeUser(user) });
  });

  // Admin-only: Quick Block / Unblock
  app.patch('/api/users/:id/status', requireAuth, requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const { status } = req.body as { status?: unknown };
    if (!VALID_STATUSES.includes(status as UserStatus)) {
      res.status(400).json({ error: 'Status inválido.' });
      return;
    }

    const store = readStore();
    const user = store.users.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    if (status === 'Inativo' && user.role === 'Administrador') {
      const otherAdmins = store.users.filter(
        (u) => u.id !== user.id && u.role === 'Administrador' && u.status === 'Ativo'
      );
      if (otherAdmins.length === 0) {
        res.status(400).json({ error: 'Não é possível bloquear o último administrador ativo.' });
        return;
      }
    }

    user.status = status as UserStatus;
    if (user.status === 'Inativo') {
      user.tokenVersion += 1;
    }
    user.updatedAt = new Date().toISOString();
    writeStore(store);

    res.json({ user: sanitizeUser(user) });
  });

  // Admin-only: Delete user
  app.delete('/api/users/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    if (req.authUser?.id === id) {
      res.status(400).json({ error: 'Você não pode excluir o próprio usuário conectado.' });
      return;
    }

    const store = readStore();
    const target = store.users.find((u) => u.id === id);
    if (!target) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    if (target.role === 'Administrador') {
      const otherAdmins = store.users.filter(
        (u) => u.id !== target.id && u.role === 'Administrador' && u.status === 'Ativo'
      );
      if (otherAdmins.length === 0) {
        res.status(400).json({ error: 'Não é possível excluir o último administrador ativo.' });
        return;
      }
    }

    store.users = store.users.filter((u) => u.id !== id);
    store.invites = store.invites.filter((inv) => inv.userId !== id);
    writeStore(store);

    res.json({ success: true });
  });

  // Admin-only: Generate Access Link + QR Code token (supports permanent links with expiresInHours = 0)
  app.post('/api/invites', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const { userId, expiresInHours, revokePrevious } = req.body as {
      userId?: unknown;
      expiresInHours?: unknown;
      revokePrevious?: unknown;
    };
    if (typeof userId !== 'string' || !userId.trim()) {
      res.status(400).json({ error: 'Selecione um usuário válido para gerar o acesso.' });
      return;
    }

    const parsedHours = expiresInHours !== undefined ? Number(expiresInHours) : 0;
    const effectiveHours = Number.isFinite(parsedHours) ? parsedHours : 0;

    const store = readStore();
    const user = store.users.find((u) => u.id === userId.trim());
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    if (user.status !== 'Ativo') {
      res.status(400).json({ error: 'Reative o usuário antes de gerar um link ou QR Code de acesso.' });
      return;
    }

    if (revokePrevious) {
      const nowIso = new Date().toISOString();
      store.invites.forEach((inv) => {
        if (inv.userId === user.id && !inv.revoked) {
          inv.revoked = true;
          inv.revokedAt = nowIso;
        }
      });
    }

    const newInvite = createAccessLinkRecord(user.id, req.authUser!.name, effectiveHours);
    store.invites.push(newInvite);
    writeStore(store);

    const baseUrl = getPublicBaseUrl(req);
    res.status(201).json({
      invite: sanitizeInvite(newInvite, baseUrl, store.users),
    });
  });

  // Admin-only: Revoke invite link
  app.post('/api/invites/:id/revoke', requireAuth, requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const store = readStore();
    const invite = store.invites.find((inv) => inv.id === id);
    if (!invite) {
      res.status(404).json({ error: 'Link de convite não encontrado.' });
      return;
    }

    invite.revoked = true;
    invite.revokedAt = new Date().toISOString();
    writeStore(store);

    const baseUrl = getPublicBaseUrl(req);
    res.json({
      invite: sanitizeInvite(invite, baseUrl, store.users),
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Plasticultura Fazendas server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
