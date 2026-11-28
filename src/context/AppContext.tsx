import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from 'react';
import {
  Farm,
  Sector,
  Parcel,
  PlasticMaterial,
  StockItem,
  StockMovement,
  PlasticInstallation,
  PlasticRemoval,
  UserProfile,
  AuditLog,
  DashboardFilters,
  UserRole,
  ParcelSituation,
  StructureStatus,
  SerroplastRecord,
  ActivityStatus,
  PlasticultureActivity,
  ActivityTypeItem,
  PlasticulturePlanActivity,
  PlasticulturePlanActivityStatus,
  PlasticultureCatalogItem,
  UserPermissionKey,
  UserPermissions,
  UserStatus,
  UserInviteLink,
} from '../types';
import { AppStorageService } from '../services/storage';
import { computeFarmAreaSummary, FarmAreaSummaryReport } from '../utils/farmAreaSummary';
import { resolveAllowedFarmIds, userHasPermission } from '../utils/permissions';
import {
  auth,
  onAuthStateChanged,
  signInWithGoogleCloud,
  signOutGoogleCloud,
  type FirebaseUser,
} from '../firebase';
import {
  checkIsFirebaseAdmin,
  CloudSerializers,
  deleteUserFromCloud,
  ensureAdminMarker,
  pushFullSnapshotToCloud,
  saveInviteToCloud,
  saveSettingToCloud,
  saveUserToCloud,
  seedCloudIfEmpty,
  subscribeToCloudWorkspace,
  syncDiffToCloud,
  type WorkspaceSnapshotData,
} from '../services/firestoreSync';

interface ToastNotification {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}

export interface SaveManagedUserInput {
  id?: string;
  name: string;
  email?: string;
  login?: string;
  role: UserRole;
  jobTitle?: string;
  farmScope: string;
  allowedFarmIds?: string[];
  authorizationNotes?: string;
  status: UserStatus;
  permissions: UserPermissions;
  expiresInHours?: number;
}

export type FirebaseSyncStatus = 'disconnected' | 'syncing' | 'synced' | 'error';

const AUTH_TOKEN_STORAGE_KEY = 'plasticultura_auth_token_v1';

export function extractAccessToken(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  try {
    if (/^https?:\/\//i.test(trimmed) || trimmed.includes('?')) {
      const url = new URL(
        trimmed.startsWith('http') ? trimmed : `https://local.app/${trimmed.replace(/^\/+/, '')}`
      );
      const param = url.searchParams.get('invite') || url.searchParams.get('acesso');
      if (param) return param.trim();
    }
  } catch {
    // Fallback to raw token handling
  }
  const match = trimmed.match(/[?&](?:invite|acesso)=([^&#]+)/i);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]).trim();
    } catch {
      return match[1].trim();
    }
  }
  return trimmed;
}

type SyncCollectionKey =
  | 'farms'
  | 'sectors'
  | 'parcels'
  | 'plastics'
  | 'stock'
  | 'movements'
  | 'installations'
  | 'removals'
  | 'serroplastRecords'
  | 'activities'
  | 'activityTypes'
  | 'plasticulturePlanActivities'
  | 'plasticultureCatalogItems'
  | 'auditLogs'
  | 'coveredHectareValue';

function captureLocalSnapshot(): WorkspaceSnapshotData {
  return {
    farms: AppStorageService.getFarms(),
    sectors: AppStorageService.getSectors(),
    parcels: AppStorageService.getParcels(),
    plastics: AppStorageService.getPlastics(),
    stock: AppStorageService.getStock(),
    movements: AppStorageService.getMovements(),
    installations: AppStorageService.getInstallations(),
    removals: AppStorageService.getRemovals(),
    serroplastRecords: AppStorageService.getSerroplastRecords(),
    activities: AppStorageService.getActivities(),
    activityTypes: AppStorageService.getActivityTypes(),
    plasticulturePlanActivities: AppStorageService.getPlasticulturePlanActivities(),
    plasticultureCatalogItems: AppStorageService.getPlasticultureCatalogItems(),
    auditLogs: AppStorageService.getAuditLogs(),
    coveredHectareValue: AppStorageService.getCoveredHectareValue(),
  };
}

interface AppContextType {
  // Entidades (escopo aplicado conforme fazendas vinculadas do usuário)
  farms: Farm[];
  allFarms: Farm[];
  sectors: Sector[];
  parcels: Parcel[];
  plastics: PlasticMaterial[];
  stock: StockItem[];
  movements: StockMovement[];
  installations: PlasticInstallation[];
  removals: PlasticRemoval[];
  auditLogs: AuditLog[];
  serroplastRecords: SerroplastRecord[];
  activities: PlasticultureActivity[];
  activityTypes: ActivityTypeItem[];
  plasticulturePlanActivities: PlasticulturePlanActivity[];
  plasticultureCatalogItems: PlasticultureCatalogItem[];

  // Firebase Cloud Sync
  firebaseUser: FirebaseUser | null;
  isFirebaseAdmin: boolean;
  firebaseSyncStatus: FirebaseSyncStatus;
  firebaseSyncError: string | null;
  connectFirebaseCloud: () => Promise<{ success: boolean; message: string }>;
  disconnectFirebaseCloud: () => Promise<void>;
  syncNowToFirebase: () => Promise<{ success: boolean; message: string }>;

  // Auth & Controle de Acesso (exclusivo por QR Code ou Link)
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  needsAdminBootstrap: boolean;
  bootstrapAdminName: string;
  bootstrapAccessLink: UserInviteLink | null;
  clearBootstrapAccessLink: () => void;
  appPublicUrl: string;
  currentUser: UserProfile;
  availableUsers: UserProfile[];
  isAdmin: boolean;
  isFarmRestricted: boolean;
  restrictedFarmId: string | null;
  allowedFarmIds: string[] | null;
  hasPermission: (key: UserPermissionKey) => boolean;
  canPerform: (
    action:
      | 'CREATE_MASTER'
      | 'EDIT_MASTER'
      | 'STOCK_OPERATION'
      | 'INSTALLATION'
      | 'REMOVAL'
      | 'SYSTEM_CONFIG'
  ) => boolean;
  loginWithAccessLink: (tokenOrUrl: string) => Promise<{ success: boolean; message?: string }>;
  bootstrapAdminAccount: (
    name?: string
  ) => Promise<{ success: boolean; message?: string; accessLink?: UserInviteLink }>;
  logout: () => Promise<void>;

  // Gestão de Usuários e Links de Acesso (exclusivo Administrador)
  managedUsers: UserProfile[];
  userInvites: UserInviteLink[];
  isLoadingUsers: boolean;
  loadUsersAndInvites: () => Promise<void>;
  saveManagedUser: (
    input: SaveManagedUserInput
  ) => Promise<{ success: boolean; message: string; user?: UserProfile; invite?: UserInviteLink }>;
  toggleManagedUserStatus: (
    userId: string,
    status: UserStatus
  ) => Promise<{ success: boolean; message: string }>;
  deleteManagedUser: (userId: string) => Promise<{ success: boolean; message: string }>;
  createUserInvite: (
    userId: string,
    expiresInHours: number,
    revokePrevious?: boolean
  ) => Promise<{ success: boolean; message: string; invite?: UserInviteLink }>;
  revokeUserInvite: (inviteId: string) => Promise<{ success: boolean; message: string }>;

  // Filtros Globais
  filters: DashboardFilters;
  setFilters: React.Dispatch<React.SetStateAction<DashboardFilters>>;
  resetFilters: () => void;

  // Métodos de Cadastro
  saveFarm: (farm: Farm) => void;
  saveSector: (sector: Sector) => void;
  saveParcel: (parcel: Parcel) => void;
  confirmParcelSituation: (params: {
    parcelId: string;
    situation: ParcelSituation;
    structureStatus?: StructureStatus;
    structureNotes?: string;
    currentPlasticType?: string;
    currentMetersCovered?: number;
    notes?: string;
  }) => { success: boolean; message: string };
  addCoverageToParcel: (params: {
    parcelId: string;
    coverageDate: string;
    plasticType: string;
    plasticId?: string;
    metersInstalled: number;
    isCurrentConfirmed: boolean;
    responsible: string;
    notes?: string;
  }) => { success: boolean; message: string };
  importOfficialParcels: (parcels: Parcel[]) => {
    success: boolean;
    message: string;
    count: number;
  };
  savePlastic: (plastic: PlasticMaterial) => void;

  // Operações de Estoque
  addStockEntry: (params: {
    farmId: string;
    plasticId: string;
    batchNumber: string;
    condition: 'NOVO' | 'REUTILIZADO';
    meters: number;
    costPerMeter: number;
    reason: string;
    notes?: string;
    originDetails?: string;
  }) => { success: boolean; message: string };

  addStockExit: (params: {
    stockItemId: string;
    meters: number;
    reason: string;
    notes?: string;
  }) => { success: boolean; message: string };

  transferStock: (params: {
    sourceStockItemId: string;
    destinationFarmId: string;
    meters: number;
    reason: string;
    notes?: string;
  }) => { success: boolean; message: string };

  registerInstallation: (params: {
    farmId: string;
    sector: string;
    parcelId: string;
    stockItemId: string;
    metersInstalled: number;
    installationDate: string;
    responsibleName: string;
    isSubstitution?: boolean;
    notes?: string;
  }) => { success: boolean; message: string };

  registerRemoval: (params: {
    installationId?: string;
    farmId: string;
    parcelId: string;
    plasticId: string;
    totalMetersRemoved: number;
    reusableMeters: number;
    discardedMeters: number;
    removalDate: string;
    reason: any;
    responsibleName: string;
    notes?: string;
  }) => { success: boolean; message: string };

  // Serroplast Oficial
  saveSerroplastRecord: (record: SerroplastRecord) => void;
  toggleSerroplastStatus: (
    id: string,
    ativo: boolean,
    motivo?: string
  ) => { success: boolean; message: string };
  importSerroplastBatch: (records: SerroplastRecord[]) => {
    success: boolean;
    addedCount: number;
    updatedCount: number;
    total: number;
    message: string;
  };

  // Atividades de Plasticultura
  saveActivity: (activity: PlasticultureActivity) => { success: boolean; message: string };
  updateActivityStatus: (
    activityId: string,
    status: ActivityStatus,
    notes?: string
  ) => { success: boolean; message: string };
  deleteActivity: (activityId: string) => { success: boolean; message: string };
  saveActivityType: (params: {
    id?: string;
    name: string;
    active?: boolean;
  }) => { success: boolean; message: string; item?: ActivityTypeItem };
  deleteActivityType: (id: string) => { success: boolean; message: string };

  // Atividades de Plasticultura (Plano de Parreiral 2027)
  savePlasticulturePlanActivity: (activity: PlasticulturePlanActivity) => {
    success: boolean;
    message: string;
  };
  updatePlasticulturePlanActivityStatus: (
    activityId: string,
    status: PlasticulturePlanActivityStatus
  ) => { success: boolean; message: string };
  deletePlasticulturePlanActivity: (activityId: string) => {
    success: boolean;
    message: string;
  };

  // Cadastro de Itens para Atividades de Plasticultura (Vínculo por Fazenda)
  savePlasticultureCatalogItem: (item: PlasticultureCatalogItem) => {
    success: boolean;
    message: string;
    item?: PlasticultureCatalogItem;
  };
  deletePlasticultureCatalogItem: (itemId: string) => {
    success: boolean;
    message: string;
  };

  // Sistema
  resetToDefaults: () => void;
  exportBackupJson: () => void;
  importBackupJson: (fileContent: string) => { success: boolean; message: string };

  // Notificações
  toasts: ToastNotification[];
  removeToast: (id: string) => void;
  showToast: (
    type: 'success' | 'error' | 'info' | 'warning',
    title: string,
    message?: string
  ) => void;

  // KPIs & Análises Consolidadas
  kpis: {
    totalHectares: number;
    coveredHectares: number;
    uncoveredHectares: number;
    toConfirmHectares: number;
    coverageRatePercentage: number;
    totalParcelsCount: number;
    coveredParcelsCount: number;
    uncoveredParcelsCount: number;
    toConfirmParcelsCount: number;
    duplicateParcelsCount: number;
    totalMetersPurchased: number;
    totalMetersInStock: number;
    totalMetersInStockNew: number;
    totalMetersInStockReused: number;
    totalMetersInstalledActive: number;
    totalMetersRemoved: number;
    totalMetersReused: number;
    totalMetersDiscarded: number;
    reuseRatePercentage: number;
    lossRatePercentage: number;
    totalSavedFromReuse: number;
    totalLossFromDiscard: number;
    lowStockAlertsCount: number;
    lowStockItems: { stock: StockItem; plastic: PlasticMaterial; farm: Farm }[];
  };

  // Resumo independente por fazenda: Plasticultura vs. Estrutura Física + Valor por Hectare Coberto
  coveredHectareValue: number;
  updateCoveredHectareValue: (value: number) => { success: boolean; message: string };
  farmAreaSummary: FarmAreaSummaryReport;
}

const AppContext = createContext<AppContextType | null>(null);

const DEFAULT_FILTERS: DashboardFilters = {
  farmId: 'all',
  plasticId: 'all',
  sector: 'all',
  supervisor: 'all',
  variety: 'all',
  situation: 'ALL',
  condition: 'ALL',
  hasDuplicatesOnly: false,
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    AppStorageService.initStorage();
  }, []);

  const [farms, setFarms] = useState<Farm[]>(() => AppStorageService.getFarms());
  const [sectors, setSectors] = useState<Sector[]>(() => AppStorageService.getSectors());
  const [parcels, setParcels] = useState<Parcel[]>(() => AppStorageService.getParcels());
  const [plastics, setPlastics] = useState<PlasticMaterial[]>(() => AppStorageService.getPlastics());
  const [stock, setStock] = useState<StockItem[]>(() => AppStorageService.getStock());
  const [movements, setMovements] = useState<StockMovement[]>(() => AppStorageService.getMovements());
  const [installations, setInstallations] = useState<PlasticInstallation[]>(() =>
    AppStorageService.getInstallations()
  );
  const [removals, setRemovals] = useState<PlasticRemoval[]>(() => AppStorageService.getRemovals());
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => AppStorageService.getAuditLogs());
  const [serroplastRecords, setSerroplastRecords] = useState<SerroplastRecord[]>(() =>
    AppStorageService.getSerroplastRecords()
  );
  const [activities, setActivities] = useState<PlasticultureActivity[]>(() =>
    AppStorageService.getActivities()
  );
  const [activityTypes, setActivityTypes] = useState<ActivityTypeItem[]>(() =>
    AppStorageService.getActivityTypes()
  );
  const [plasticulturePlanActivities, setPlasticulturePlanActivities] = useState<
    PlasticulturePlanActivity[]
  >(() => AppStorageService.getPlasticulturePlanActivities());
  const [plasticultureCatalogItems, setPlasticultureCatalogItems] = useState<
    PlasticultureCatalogItem[]
  >(() => AppStorageService.getPlasticultureCatalogItems());
  const [coveredHectareValue, setCoveredHectareValue] = useState<number>(() =>
    AppStorageService.getCoveredHectareValue()
  );

  // Estado Firebase Cloud Sync
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState<boolean>(false);
  const [firebaseSyncStatus, setFirebaseSyncStatus] = useState<FirebaseSyncStatus>('disconnected');
  const [firebaseSyncError, setFirebaseSyncError] = useState<string | null>(null);

  const firebaseUserRef = useRef<FirebaseUser | null>(null);
  const isFirebaseAdminRef = useRef<boolean>(false);
  useEffect(() => {
    firebaseUserRef.current = firebaseUser;
    isFirebaseAdminRef.current = isFirebaseAdmin;
  }, [firebaseUser, isFirebaseAdmin]);

  // Estado de Autenticação com persistência de sessão para PWA / atualização de página
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authenticatedUser, setAuthenticatedUser] = useState<UserProfile | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [needsAdminBootstrap, setNeedsAdminBootstrap] = useState<boolean>(false);
  const [bootstrapAdminName, setBootstrapAdminName] = useState<string>('Larissa Pereira');
  const [bootstrapAccessLink, setBootstrapAccessLink] = useState<UserInviteLink | null>(null);
  const [appPublicUrl, setAppPublicUrl] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.origin : ''
  );

  // Gestão de Usuários e Links de Acesso (Administrador)
  const [managedUsers, setManagedUsers] = useState<UserProfile[]>([]);
  const [userInvites, setUserInvites] = useState<UserInviteLink[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState<boolean>(false);

  const [filters, setFiltersState] = useState<DashboardFilters>(DEFAULT_FILTERS);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);

  const showToast = useCallback(
    (type: 'success' | 'error' | 'info' | 'warning', title: string, message?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
      setToasts((prev) => [...prev, { id, type, title, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearBootstrapAccessLink = useCallback(() => {
    setBootstrapAccessLink(null);
  }, []);

  // Escuta sessão do Firebase Auth e ativa listeners em tempo real no Firestore
  useEffect(() => {
    let unsubWorkspace: (() => void) | null = null;
    let active = true;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubWorkspace) {
        unsubWorkspace();
        unsubWorkspace = null;
      }

      if (!active) return;

      if (!user) {
        setFirebaseUser(null);
        setIsFirebaseAdmin(false);
        setFirebaseSyncStatus('disconnected');
        setFirebaseSyncError(null);
        return;
      }

      if (!user.emailVerified) {
        setFirebaseUser(user);
        setIsFirebaseAdmin(false);
        setFirebaseSyncStatus('error');
        setFirebaseSyncError('Conta Google sem e-mail verificado.');
        return;
      }

      setFirebaseUser(user);
      setFirebaseSyncStatus('syncing');
      setFirebaseSyncError(null);

      try {
        await ensureAdminMarker(user);
        const adminFlag = await checkIsFirebaseAdmin(user);
        if (!active) return;
        setIsFirebaseAdmin(adminFlag);

        const initialLocal = captureLocalSnapshot();
        await seedCloudIfEmpty(user, adminFlag, initialLocal);
        if (!active) return;

        unsubWorkspace = subscribeToCloudWorkspace(user, adminFlag, {
          onFarms: (list) => {
            AppStorageService.setFarmsFromCloud(list);
            setFarms(list);
          },
          onSectors: (list) => {
            AppStorageService.setSectorsFromCloud(list);
            setSectors(list);
          },
          onParcels: (list) => {
            AppStorageService.setParcelsFromCloud(list);
            setParcels(list);
          },
          onPlastics: (list) => {
            AppStorageService.setPlasticsFromCloud(list);
            setPlastics(list);
          },
          onStock: (list) => {
            AppStorageService.setStockFromCloud(list);
            setStock(list);
          },
          onMovements: (list) => {
            AppStorageService.setMovementsFromCloud(list);
            setMovements(list);
          },
          onInstallations: (list) => {
            AppStorageService.setInstallationsFromCloud(list);
            setInstallations(list);
          },
          onRemovals: (list) => {
            AppStorageService.setRemovalsFromCloud(list);
            setRemovals(list);
          },
          onSerroplast: (list) => {
            AppStorageService.setSerroplastFromCloud(list);
            setSerroplastRecords(list);
          },
          onActivities: (list) => {
            AppStorageService.setActivitiesFromCloud(list);
            setActivities(list);
          },
          onActivityTypes: (list) => {
            AppStorageService.setActivityTypesFromCloud(list);
            setActivityTypes(list);
          },
          onPlanActivities: (list) => {
            AppStorageService.setPlanActivitiesFromCloud(list);
            setPlasticulturePlanActivities(list);
          },
          onCatalogItems: (list) => {
            AppStorageService.setCatalogItemsFromCloud(list);
            setPlasticultureCatalogItems(list);
          },
          onAuditLogs: (list) => {
            AppStorageService.setAuditLogsFromCloud(list);
            setAuditLogs(list);
          },
          onCoveredHectareValue: (val) => {
            AppStorageService.setCoveredHectareValueFromCloud(val);
            setCoveredHectareValue(val);
          },
          onUsers: (list) => {
            AppStorageService.setUsersFromCloud(list);
          },
        });

        setFirebaseSyncStatus('synced');
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Erro ao conectar ao Firebase Firestore.';
        setFirebaseSyncStatus('error');
        setFirebaseSyncError(msg);
      }
    });

    return () => {
      active = false;
      if (unsubWorkspace) unsubWorkspace();
      unsubscribeAuth();
    };
  }, []);

  const connectFirebaseCloud = useCallback(async () => {
    try {
      setFirebaseSyncStatus('syncing');
      setFirebaseSyncError(null);
      const user = await signInWithGoogleCloud();
      showToast(
        'success',
        'Nuvem Firebase Conectada',
        `Sincronizando com ${user.email || 'sua conta Google'}.`
      );
      return { success: true, message: 'Firebase conectado com sucesso.' };
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Não foi possível concluir o login Google.';
      const code = typeof (err as { code?: unknown })?.code === 'string'
        ? (err as { code: string }).code
        : '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      let msg = rawMsg;
      if (code === 'auth/unauthorized-domain' || rawMsg.includes('auth/unauthorized-domain')) {
        msg = `Domínio "${host}" não autorizado no Firebase. Adicione "${host}" em Authentication → Configurações → Domínios autorizados no Console do Firebase (ou acesse pelo link oficial do app no AI Studio).`;
      } else if (code === 'auth/popup-blocked' || rawMsg.includes('auth/popup-blocked')) {
        msg = 'O navegador bloqueou a janela de login Google. Libere os pop-ups para este site e tente novamente.';
      } else if (code === 'auth/popup-closed-by-user' || rawMsg.includes('auth/popup-closed-by-user')) {
        msg = 'A janela de login Google foi fechada antes de concluir a conexão.';
      }
      setFirebaseSyncStatus('error');
      setFirebaseSyncError(msg);
      showToast('error', 'Falha na conexão Firebase', msg);
      return { success: false, message: msg };
    }
  }, [showToast]);

  const disconnectFirebaseCloud = useCallback(async () => {
    try {
      await signOutGoogleCloud();
      setFirebaseSyncStatus('disconnected');
      setFirebaseSyncError(null);
      showToast('info', 'Nuvem Firebase Desconectada', 'Operando em modo local.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao desconectar do Firebase.';
      showToast('error', 'Erro', msg);
    }
  }, [showToast]);

  const syncNowToFirebase = useCallback(async () => {
    const user = firebaseUserRef.current;
    if (!user || !user.emailVerified) {
      return {
        success: false,
        message: 'Conecte sua conta Google primeiro para sincronizar na nuvem.',
      };
    }
    try {
      setFirebaseSyncStatus('syncing');
      setFirebaseSyncError(null);
      const snapshot = captureLocalSnapshot();
      if (isFirebaseAdminRef.current) {
        snapshot.users = managedUsers;
        snapshot.invites = userInvites;
      }
      await pushFullSnapshotToCloud(user, isFirebaseAdminRef.current, snapshot);
      setFirebaseSyncStatus('synced');
      showToast('success', 'Nuvem Sincronizada', 'Todos os registros locais foram salvos no Firebase.');
      return { success: true, message: 'Sincronização concluída.' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao enviar dados para o Firebase.';
      setFirebaseSyncStatus('error');
      setFirebaseSyncError(msg);
      showToast('error', 'Erro na sincronização', msg);
      return { success: false, message: msg };
    }
  }, [managedUsers, userInvites, showToast]);

  // Verifica status inicial de autenticação e restaura sessão salva
  useEffect(() => {
    let active = true;
    const initAuth = async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (res.ok && active) {
          const data = await res.json();
          setNeedsAdminBootstrap(Boolean(data.needsAdminBootstrap));
          if (data.adminName) setBootstrapAdminName(data.adminName);
          if (data.appPublicUrl) setAppPublicUrl(data.appPublicUrl);
        }

        const params =
          typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const urlToken = params?.get('invite')?.trim() || params?.get('acesso')?.trim() || '';

        if (!urlToken && typeof window !== 'undefined') {
          const savedToken = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
          if (savedToken) {
            const meRes = await fetch('/api/auth/me', {
              headers: { Authorization: `Bearer ${savedToken}` },
            });
            if (meRes.ok && active) {
              const meData = await meRes.json();
              if (meData.user) {
                setAuthToken(savedToken);
                setAuthenticatedUser(meData.user);
                AppStorageService.setCurrentUser(meData.user);
              }
            } else {
              window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
            }
          }
        }
      } catch {
        // Offline fallback handled cleanly by UI
      } finally {
        if (active) setIsAuthLoading(false);
      }
    };
    initAuth();
    return () => {
      active = false;
    };
  }, []);

  const currentUser: UserProfile = useMemo(
    () => authenticatedUser || AppStorageService.getCurrentUser(),
    [authenticatedUser]
  );

  const isAuthenticated = Boolean(authToken && authenticatedUser);
  const isAdmin =
    isAuthenticated && currentUser.role === 'Administrador' && currentUser.status === 'Ativo';

  const allowedFarmIds = useMemo(
    () => (isAuthenticated ? resolveAllowedFarmIds(currentUser, farms) : null),
    [isAuthenticated, currentUser, farms]
  );

  const restrictedFarmId = useMemo(
    () => (allowedFarmIds && allowedFarmIds.length === 1 ? allowedFarmIds[0] : null),
    [allowedFarmIds]
  );

  const isFarmRestricted = allowedFarmIds !== null;

  // Mantém o filtro de fazenda coerente com o escopo de fazendas autorizadas
  useEffect(() => {
    if (restrictedFarmId) {
      setFiltersState((prev) => ({
        ...prev,
        farmId: restrictedFarmId,
        sector: 'all',
        supervisor: 'all',
        variety: 'all',
      }));
    } else if (allowedFarmIds && allowedFarmIds.length > 1) {
      setFiltersState((prev) => {
        if (prev.farmId !== 'all' && !allowedFarmIds.includes(prev.farmId)) {
          return {
            ...prev,
            farmId: 'all',
            sector: 'all',
            supervisor: 'all',
            variety: 'all',
          };
        }
        return prev;
      });
    }
  }, [restrictedFarmId, allowedFarmIds]);

  const setFilters: React.Dispatch<React.SetStateAction<DashboardFilters>> = useCallback(
    (updater) => {
      setFiltersState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (restrictedFarmId) {
          return { ...next, farmId: restrictedFarmId };
        }
        if (
          allowedFarmIds &&
          next.farmId !== 'all' &&
          !allowedFarmIds.includes(next.farmId)
        ) {
          return { ...next, farmId: 'all' };
        }
        return next;
      });
    },
    [restrictedFarmId, allowedFarmIds]
  );

  const loadUsersAndInvites = useCallback(async () => {
    if (!authToken || currentUser.role !== 'Administrador') return;
    setIsLoadingUsers(true);
    try {
      const res = await fetch('/api/users', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setManagedUsers(Array.isArray(data.users) ? data.users : []);
        setUserInvites(Array.isArray(data.invites) ? data.invites : []);
        if (data.publicUrl) setAppPublicUrl(data.publicUrl);
      } else if (res.status === 401) {
        if (typeof window !== 'undefined') {
          window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
        }
        setAuthToken(null);
        setAuthenticatedUser(null);
      }
    } catch {
      showToast('error', 'Falha de conexão', 'Não foi possível carregar os usuários.');
    } finally {
      setIsLoadingUsers(false);
    }
  }, [authToken, currentUser.role, showToast]);

  useEffect(() => {
    if (isAdmin && authToken) {
      loadUsersAndInvites();
    } else {
      setManagedUsers([]);
      setUserInvites([]);
    }
  }, [isAdmin, authToken, loadUsersAndInvites]);

  const loginWithAccessLink = useCallback(async (tokenOrUrl: string) => {
    const token = extractAccessToken(tokenOrUrl);
    if (!token) {
      return { success: false, message: 'Cole um link de acesso válido ou escaneie seu QR Code.' };
    }
    try {
      const res = await fetch('/api/auth/access-by-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, message: data.error || 'Link ou QR Code inválido ou expirado.' };
      }
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, data.token);
      }
      setAuthToken(data.token);
      setAuthenticatedUser(data.user);
      setNeedsAdminBootstrap(false);
      AppStorageService.setCurrentUser(data.user);
      return { success: true };
    } catch {
      return { success: false, message: 'Erro de comunicação com o servidor de acesso.' };
    }
  }, []);

  const bootstrapAdminAccount = useCallback(async (name?: string) => {
    try {
      const res = await fetch('/api/auth/bootstrap-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) {
        return {
          success: false,
          message: data.error || 'Não foi possível ativar o acesso de administradora.',
        };
      }
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, data.token);
      }
      setAuthToken(data.token);
      setAuthenticatedUser(data.user);
      setNeedsAdminBootstrap(false);
      if (data.accessLink) {
        setBootstrapAccessLink(data.accessLink as UserInviteLink);
      }
      AppStorageService.setCurrentUser(data.user);
      return { success: true, accessLink: data.accessLink as UserInviteLink | undefined };
    } catch {
      return {
        success: false,
        message: 'Erro de comunicação ao ativar acesso de administradora.',
      };
    }
  }, []);

  const logout = useCallback(async () => {
    if (authToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
    setAuthToken(null);
    setAuthenticatedUser(null);
    setBootstrapAccessLink(null);
    setManagedUsers([]);
    setUserInvites([]);
    setFiltersState(DEFAULT_FILTERS);
  }, [authToken]);

  const saveManagedUser = useCallback(
    async (input: SaveManagedUserInput) => {
      if (!authToken || !isAdmin) {
        return { success: false, message: 'Somente o administrador pode gerenciar usuários.' };
      }
      try {
        const isEdit = Boolean(input.id);
        const res = await fetch(
          isEdit ? `/api/users/${encodeURIComponent(input.id!)}` : '/api/users',
          {
            method: isEdit ? 'PUT' : 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify(input),
          }
        );
        const data = await res.json();
        if (!res.ok) {
          showToast('error', 'Erro ao salvar usuário', data.error);
          return { success: false, message: data.error || 'Erro ao salvar usuário.' };
        }
        if (data.user?.id === currentUser.id) {
          setAuthenticatedUser(data.user);
          AppStorageService.setCurrentUser(data.user);
        }
        await loadUsersAndInvites();

        const fbUser = firebaseUserRef.current;
        if (fbUser && isFirebaseAdminRef.current) {
          if (data.user) {
            void saveUserToCloud(data.user as UserProfile, fbUser).catch(() => {});
          }
          if (data.invite) {
            void saveInviteToCloud(data.invite as UserInviteLink, fbUser).catch(() => {});
          }
        }

        showToast(
          'success',
          isEdit ? 'Usuário atualizado' : 'Usuário cadastrado com QR Code',
          isEdit
            ? `${data.user.name} salvo com sucesso.`
            : `${data.user.name} cadastrado. QR Code e Link prontos para uso.`
        );
        return {
          success: true,
          message: 'Usuário salvo com sucesso.',
          user: data.user as UserProfile,
          invite: data.invite as UserInviteLink | undefined,
        };
      } catch {
        return { success: false, message: 'Erro de comunicação ao salvar usuário.' };
      }
    },
    [authToken, isAdmin, currentUser.id, loadUsersAndInvites, showToast]
  );

  const toggleManagedUserStatus = useCallback(
    async (userId: string, status: UserStatus) => {
      if (!authToken || !isAdmin) {
        return {
          success: false,
          message: 'Somente o administrador pode bloquear ou ativar usuários.',
        };
      }
      try {
        const res = await fetch(`/api/users/${encodeURIComponent(userId)}/status`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ status }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast('error', 'Operação não permitida', data.error);
          return { success: false, message: data.error || 'Erro ao atualizar status.' };
        }
        await loadUsersAndInvites();

        const fbUser = firebaseUserRef.current;
        if (fbUser && isFirebaseAdminRef.current && data.user) {
          void saveUserToCloud(data.user as UserProfile, fbUser).catch(() => {});
        }

        showToast(
          status === 'Ativo' ? 'success' : 'warning',
          status === 'Ativo' ? 'Usuário ativado' : 'Usuário bloqueado',
          `${data.user.name} agora está ${status}.`
        );
        return { success: true, message: `Status atualizado para ${status}.` };
      } catch {
        return { success: false, message: 'Erro de comunicação ao alterar status.' };
      }
    },
    [authToken, isAdmin, loadUsersAndInvites, showToast]
  );

  const deleteManagedUser = useCallback(
    async (userId: string) => {
      if (!authToken || !isAdmin) {
        return { success: false, message: 'Somente o administrador pode excluir usuários.' };
      }
      try {
        const res = await fetch(`/api/users/${encodeURIComponent(userId)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const data = await res.json();
        if (!res.ok) {
          showToast('error', 'Não foi possível excluir', data.error);
          return { success: false, message: data.error || 'Erro ao excluir usuário.' };
        }
        await loadUsersAndInvites();

        const fbUser = firebaseUserRef.current;
        if (fbUser && isFirebaseAdminRef.current) {
          void deleteUserFromCloud(userId, fbUser).catch(() => {});
        }

        showToast(
          'success',
          'Usuário excluído',
          'Cadastro e links de acesso removidos com segurança.'
        );
        return { success: true, message: 'Usuário excluído.' };
      } catch {
        return { success: false, message: 'Erro de comunicação ao excluir usuário.' };
      }
    },
    [authToken, isAdmin, loadUsersAndInvites, showToast]
  );

  const createUserInvite = useCallback(
    async (userId: string, expiresInHours: number, revokePrevious?: boolean) => {
      if (!authToken || !isAdmin) {
        return { success: false, message: 'Somente o administrador pode gerar links de acesso.' };
      }
      try {
        const res = await fetch('/api/invites', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ userId, expiresInHours, revokePrevious }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast('error', 'Erro ao gerar acesso', data.error);
          return { success: false, message: data.error || 'Erro ao gerar acesso.' };
        }
        await loadUsersAndInvites();

        const fbUser = firebaseUserRef.current;
        if (fbUser && isFirebaseAdminRef.current && data.invite) {
          void saveInviteToCloud(data.invite as UserInviteLink, fbUser).catch(() => {});
        }

        showToast('success', 'QR Code & Link gerados', 'Acesso pronto para compartilhamento.');
        return {
          success: true,
          message: 'Acesso gerado.',
          invite: data.invite as UserInviteLink,
        };
      } catch {
        return { success: false, message: 'Erro ao gerar link de acesso.' };
      }
    },
    [authToken, isAdmin, loadUsersAndInvites, showToast]
  );

  const revokeUserInvite = useCallback(
    async (inviteId: string) => {
      if (!authToken || !isAdmin) {
        return { success: false, message: 'Somente o administrador pode revogar links.' };
      }
      try {
        const res = await fetch(`/api/invites/${encodeURIComponent(inviteId)}/revoke`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const data = await res.json();
        if (!res.ok) {
          showToast('error', 'Erro ao revogar', data.error);
          return { success: false, message: data.error || 'Erro ao revogar acesso.' };
        }
        await loadUsersAndInvites();

        const fbUser = firebaseUserRef.current;
        if (fbUser && isFirebaseAdminRef.current && data.invite) {
          void saveInviteToCloud(data.invite as UserInviteLink, fbUser).catch(() => {});
        }

        showToast(
          'info',
          'Acesso revogado',
          'Este QR Code e link não poderão mais ser utilizados.'
        );
        return { success: true, message: 'Link revogado.' };
      } catch {
        return { success: false, message: 'Erro ao revogar acesso.' };
      }
    },
    [authToken, isAdmin, loadUsersAndInvites, showToast]
  );

  const applySnapshotToState = useCallback((snap: WorkspaceSnapshotData) => {
    setFarms(snap.farms);
    setSectors(snap.sectors);
    setParcels(snap.parcels);
    setPlastics(snap.plastics);
    setStock(snap.stock);
    setMovements(snap.movements);
    setInstallations(snap.installations);
    setRemovals(snap.removals);
    setAuditLogs(snap.auditLogs);
    setSerroplastRecords(snap.serroplastRecords);
    setActivities(snap.activities);
    setActivityTypes(snap.activityTypes);
    setPlasticulturePlanActivities(snap.plasticulturePlanActivities);
    setPlasticultureCatalogItems(snap.plasticultureCatalogItems);
    setCoveredHectareValue(snap.coveredHectareValue);
  }, []);

  const syncCollectionsWithCloud = useCallback(
    async (
      prev: WorkspaceSnapshotData,
      next: WorkspaceSnapshotData,
      collections: SyncCollectionKey[]
    ) => {
      const user = firebaseUserRef.current;
      if (!user || !user.emailVerified) return;

      setFirebaseSyncStatus('syncing');
      try {
        const tasks: Promise<void>[] = [];
        for (const key of collections) {
          switch (key) {
            case 'farms':
              tasks.push(syncDiffToCloud('farms', prev.farms, next.farms, user, CloudSerializers.farm));
              break;
            case 'sectors':
              tasks.push(
                syncDiffToCloud('sectors', prev.sectors, next.sectors, user, CloudSerializers.sector)
              );
              break;
            case 'parcels':
              tasks.push(
                syncDiffToCloud('parcels', prev.parcels, next.parcels, user, CloudSerializers.parcel)
              );
              break;
            case 'plastics':
              tasks.push(
                syncDiffToCloud('plastics', prev.plastics, next.plastics, user, CloudSerializers.plastic)
              );
              break;
            case 'stock':
              tasks.push(syncDiffToCloud('stock', prev.stock, next.stock, user, CloudSerializers.stock));
              break;
            case 'movements':
              tasks.push(
                syncDiffToCloud(
                  'movements',
                  prev.movements,
                  next.movements,
                  user,
                  CloudSerializers.movement
                )
              );
              break;
            case 'installations':
              tasks.push(
                syncDiffToCloud(
                  'installations',
                  prev.installations,
                  next.installations,
                  user,
                  CloudSerializers.installation
                )
              );
              break;
            case 'removals':
              tasks.push(
                syncDiffToCloud(
                  'removals',
                  prev.removals,
                  next.removals,
                  user,
                  CloudSerializers.removal
                )
              );
              break;
            case 'serroplastRecords':
              tasks.push(
                syncDiffToCloud(
                  'serroplastRecords',
                  prev.serroplastRecords,
                  next.serroplastRecords,
                  user,
                  CloudSerializers.serroplast
                )
              );
              break;
            case 'activities':
              tasks.push(
                syncDiffToCloud(
                  'activities',
                  prev.activities,
                  next.activities,
                  user,
                  CloudSerializers.activity
                )
              );
              break;
            case 'activityTypes':
              tasks.push(
                syncDiffToCloud(
                  'activityTypes',
                  prev.activityTypes,
                  next.activityTypes,
                  user,
                  CloudSerializers.activityType
                )
              );
              break;
            case 'plasticulturePlanActivities':
              tasks.push(
                syncDiffToCloud(
                  'planActivities',
                  prev.plasticulturePlanActivities,
                  next.plasticulturePlanActivities,
                  user,
                  CloudSerializers.planActivity
                )
              );
              break;
            case 'plasticultureCatalogItems':
              tasks.push(
                syncDiffToCloud(
                  'catalogItems',
                  prev.plasticultureCatalogItems,
                  next.plasticultureCatalogItems,
                  user,
                  CloudSerializers.catalogItem
                )
              );
              break;
            case 'auditLogs':
              tasks.push(
                syncDiffToCloud(
                  'auditLogs',
                  prev.auditLogs,
                  next.auditLogs,
                  user,
                  CloudSerializers.auditLog,
                  { allowUpdate: false, allowDelete: false }
                )
              );
              break;
            case 'coveredHectareValue':
              if (prev.coveredHectareValue !== next.coveredHectareValue) {
                tasks.push(saveSettingToCloud(next.coveredHectareValue, user));
              }
              break;
          }
        }
        await Promise.all(tasks);
        setFirebaseSyncStatus('synced');
        setFirebaseSyncError(null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Falha ao sincronizar alteração no Firebase.';
        setFirebaseSyncStatus('error');
        setFirebaseSyncError(msg);
        showToast('error', 'Erro ao salvar na nuvem', 'A alteração foi salva localmente, mas falhou no Firebase.');
      }
    },
    [showToast]
  );

  const commitMutation = useCallback(
    <T,>(collections: SyncCollectionKey[], action: () => T): T => {
      const prev = captureLocalSnapshot();
      const result = action();
      const next = captureLocalSnapshot();
      applySnapshotToState(next);
      void syncCollectionsWithCloud(prev, next, [...collections, 'auditLogs']);
      return result;
    },
    [applySnapshotToState, syncCollectionsWithCloud]
  );

  const hasPermission = useCallback(
    (key: UserPermissionKey): boolean => {
      if (!isAuthenticated) return false;
      return userHasPermission(currentUser, key);
    },
    [isAuthenticated, currentUser]
  );

  const canPerform = useCallback(
    (
      action:
        | 'CREATE_MASTER'
        | 'EDIT_MASTER'
        | 'STOCK_OPERATION'
        | 'INSTALLATION'
        | 'REMOVAL'
        | 'SYSTEM_CONFIG'
    ): boolean => {
      if (!isAuthenticated || currentUser.status !== 'Ativo') return false;
      if (action === 'SYSTEM_CONFIG') return currentUser.role === 'Administrador';
      if (action === 'CREATE_MASTER') {
        return (
          userHasPermission(currentUser, 'manage_catalogs') ||
          (userHasPermission(currentUser, 'access_catalogs') &&
            userHasPermission(currentUser, 'create_records'))
        );
      }
      if (action === 'EDIT_MASTER') {
        return (
          userHasPermission(currentUser, 'manage_catalogs') ||
          (userHasPermission(currentUser, 'access_catalogs') &&
            userHasPermission(currentUser, 'edit_records'))
        );
      }
      if (action === 'STOCK_OPERATION') {
        return userHasPermission(currentUser, 'manage_stock');
      }
      if (action === 'INSTALLATION') {
        return userHasPermission(currentUser, 'manage_installations');
      }
      if (action === 'REMOVAL') {
        return userHasPermission(currentUser, 'manage_removals');
      }
      return false;
    },
    [isAuthenticated, currentUser]
  );

  const canModifyCatalog = useCallback(
    (isEdit: boolean): boolean =>
      hasPermission('manage_catalogs') ||
      (hasPermission('access_catalogs') && hasPermission(isEdit ? 'edit_records' : 'create_records')),
    [hasPermission]
  );

  // CADASTRO
  const saveFarm = useCallback(
    (farm: Farm) => {
      const isEdit = farms.some((f) => f.id === farm.id);
      if (!canModifyCatalog(isEdit)) {
        showToast('error', 'Acesso Negado', 'Você não tem permissão para salvar fazendas.');
        return;
      }
      commitMutation(['farms'], () => AppStorageService.saveFarm(farm, currentUser));
      showToast('success', 'Fazenda salva com sucesso!');
    },
    [farms, currentUser, canModifyCatalog, commitMutation, showToast]
  );

  const saveSector = useCallback(
    (sector: Sector) => {
      const isEdit = sectors.some((s) => s.id === sector.id);
      if (!canModifyCatalog(isEdit)) {
        showToast('error', 'Acesso Negado', 'Você não tem permissão para salvar setores.');
        return;
      }
      commitMutation(['sectors'], () => AppStorageService.saveSector(sector, currentUser));
      showToast('success', 'Setor salvo com sucesso!');
    },
    [sectors, currentUser, canModifyCatalog, commitMutation, showToast]
  );

  const saveParcel = useCallback(
    (parcel: Parcel) => {
      const isEdit = parcels.some((p) => p.id === parcel.id);
      if (!canModifyCatalog(isEdit)) {
        showToast('error', 'Acesso Negado', 'Você não tem permissão para salvar parcelas.');
        return;
      }
      commitMutation(['parcels', 'farms'], () => AppStorageService.saveParcel(parcel, currentUser));
      showToast('success', 'Parcela salva com sucesso!');
    },
    [parcels, currentUser, canModifyCatalog, commitMutation, showToast]
  );

  const confirmParcelSituation = useCallback(
    (params: Omit<Parameters<typeof AppStorageService.confirmParcelSituation>[0], 'currentUser'>) => {
      if (!hasPermission('confirm_covered_areas')) {
        const msg = 'Você não tem permissão para confirmar cobertura ou estrutura de parcelas.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['parcels', 'serroplastRecords'], () =>
        AppStorageService.confirmParcelSituation({ ...params, currentUser })
      );
      if (res.success) {
        showToast('success', 'Situação Confirmada', res.message);
      } else {
        showToast('error', 'Erro', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const addCoverageToParcel = useCallback(
    (params: Omit<Parameters<typeof AppStorageService.addCoverageToParcel>[0], 'currentUser'>) => {
      if (!hasPermission('confirm_covered_areas') && !hasPermission('manage_installations')) {
        const msg = 'Você não tem permissão para registrar novas coberturas.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['parcels', 'serroplastRecords'], () =>
        AppStorageService.addCoverageToParcel({ ...params, currentUser })
      );
      if (res.success) {
        showToast('success', 'Cobertura Registrada', res.message);
      } else {
        showToast('error', 'Erro', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const importOfficialParcels = useCallback(
    (newParcels: Parcel[]) => {
      if (!hasPermission('import_official_data')) {
        const msg = 'Você não tem permissão para importar parcelas oficiais.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg, count: 0 };
      }
      const res = commitMutation(['parcels', 'farms'], () =>
        AppStorageService.importOfficialParcels(newParcels, currentUser)
      );
      if (res.success) {
        showToast('success', 'Importação Concluída', res.message);
      } else {
        showToast('error', 'Erro na Importação', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const savePlastic = useCallback(
    (plastic: PlasticMaterial) => {
      const isEdit = plastics.some((p) => p.id === plastic.id);
      if (!canModifyCatalog(isEdit)) {
        showToast('error', 'Acesso Negado', 'Você não tem permissão para salvar plásticos.');
        return;
      }
      commitMutation(['plastics'], () => AppStorageService.savePlastic(plastic, currentUser));
      showToast('success', 'Material plástico salvo com sucesso!');
    },
    [plastics, currentUser, canModifyCatalog, commitMutation, showToast]
  );

  // ESTOQUE & MOVIMENTAÇÕES
  const addStockEntry = useCallback(
    (params: Omit<Parameters<typeof AppStorageService.addStockEntry>[0], 'currentUser'>) => {
      if (!hasPermission('manage_stock')) {
        const msg = 'Você não tem permissão para movimentar ou lançar entradas de estoque.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['stock', 'movements'], () =>
        AppStorageService.addStockEntry({ ...params, currentUser })
      );
      if (res.success) {
        showToast('success', 'Entrada concluída', res.message);
      } else {
        showToast('error', 'Erro na entrada', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const addStockExit = useCallback(
    (params: Omit<Parameters<typeof AppStorageService.addStockExit>[0], 'currentUser'>) => {
      if (!hasPermission('manage_stock')) {
        const msg = 'Você não tem permissão para lançar baixas de estoque.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['stock', 'movements'], () =>
        AppStorageService.addStockExit({ ...params, currentUser })
      );
      if (res.success) {
        showToast('success', 'Baixa concluída', res.message);
      } else {
        showToast('error', 'Erro na baixa', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const transferStock = useCallback(
    (params: Omit<Parameters<typeof AppStorageService.transferStock>[0], 'currentUser'>) => {
      if (!hasPermission('manage_stock')) {
        const msg = 'Você não tem permissão para transferir estoque.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['stock', 'movements'], () =>
        AppStorageService.transferStock({ ...params, currentUser })
      );
      if (res.success) {
        showToast('success', 'Transferência realizada', res.message);
      } else {
        showToast('error', 'Falha na transferência', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const registerInstallation = useCallback(
    (params: Omit<Parameters<typeof AppStorageService.registerInstallation>[0], 'currentUser'>) => {
      if (!hasPermission('manage_installations')) {
        const msg = 'Você não tem permissão para registrar instalações.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['installations', 'parcels', 'stock', 'movements'], () =>
        AppStorageService.registerInstallation({ ...params, currentUser })
      );
      if (res.success) {
        showToast('success', 'Instalação registrada', res.message);
      } else {
        showToast('error', 'Erro ao instalar', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const registerRemoval = useCallback(
    (params: Omit<Parameters<typeof AppStorageService.registerRemoval>[0], 'currentUser'>) => {
      if (!hasPermission('manage_removals')) {
        const msg = 'Você não tem permissão para registrar retiradas.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['removals', 'installations', 'parcels', 'stock', 'movements'], () =>
        AppStorageService.registerRemoval({ ...params, currentUser })
      );
      if (res.success) {
        showToast('success', 'Retirada registrada', res.message);
      } else {
        showToast('error', 'Erro ao registrar retirada', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const resetToDefaults = useCallback(() => {
    if (!isAdmin) {
      showToast('error', 'Acesso Negado', 'Somente o administrador pode restaurar a base de dados.');
      return;
    }
    AppStorageService.resetToDefaults();
    const next = captureLocalSnapshot();
    applySnapshotToState(next);
    const user = firebaseUserRef.current;
    if (user && user.emailVerified) {
      setFirebaseSyncStatus('syncing');
      void pushFullSnapshotToCloud(user, isFirebaseAdminRef.current, next)
        .then(() => setFirebaseSyncStatus('synced'))
        .catch(() => setFirebaseSyncStatus('error'));
    }
    showToast('info', 'Dados reinicializados', 'Base de dados restaurada para o padrão oficial.');
  }, [isAdmin, applySnapshotToState, showToast]);

  const exportBackupJson = useCallback(() => {
    if (!hasPermission('export_reports') && !isAdmin) {
      showToast('error', 'Acesso Negado', 'Você não tem permissão para exportar backups.');
      return;
    }
    const jsonStr = AppStorageService.exportAllData();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `backup_plasticultura_oficial_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('success', 'Backup exportado', 'Arquivo JSON baixado com sucesso.');
  }, [hasPermission, isAdmin, showToast]);

  const importBackupJson = useCallback(
    (content: string) => {
      if (!isAdmin) {
        const msg = 'Somente o administrador pode restaurar backups completos.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = AppStorageService.importData(content, currentUser);
      if (res.success) {
        const next = captureLocalSnapshot();
        applySnapshotToState(next);
        const user = firebaseUserRef.current;
        if (user && user.emailVerified) {
          setFirebaseSyncStatus('syncing');
          void pushFullSnapshotToCloud(user, isFirebaseAdminRef.current, next)
            .then(() => setFirebaseSyncStatus('synced'))
            .catch(() => setFirebaseSyncStatus('error'));
        }
        showToast('success', 'Backup restaurado', res.message);
      } else {
        showToast('error', 'Erro no backup', res.message);
      }
      return res;
    },
    [isAdmin, currentUser, applySnapshotToState, showToast]
  );

  // SERROPLAST
  const saveSerroplastRecord = useCallback(
    (record: SerroplastRecord) => {
      const isEdit = serroplastRecords.some((r) => r.id === record.id);
      if (
        !hasPermission('access_covered_areas') ||
        (!hasPermission('confirm_covered_areas') &&
          !hasPermission(isEdit ? 'edit_records' : 'create_records'))
      ) {
        showToast(
          'error',
          'Acesso Negado',
          'Você não tem permissão para salvar registros de áreas cobertas.'
        );
        return;
      }
      commitMutation(['serroplastRecords'], () =>
        AppStorageService.saveSerroplastRecord(record, currentUser)
      );
      showToast(
        'success',
        'Registro Serroplast salvo',
        `Parcela ${record.parcela} (${record.sigla}) atualizada.`
      );
    },
    [serroplastRecords, currentUser, hasPermission, commitMutation, showToast]
  );

  const toggleSerroplastStatus = useCallback(
    (id: string, ativo: boolean, motivo?: string) => {
      if (
        !hasPermission('access_covered_areas') ||
        (!hasPermission('confirm_covered_areas') && !hasPermission('edit_records'))
      ) {
        const msg = 'Você não tem permissão para alterar status de registros Serroplast.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['serroplastRecords'], () =>
        AppStorageService.toggleSerroplastStatus({ id, ativo, motivo, currentUser })
      );
      if (res.success) {
        showToast(
          ativo ? 'success' : 'info',
          ativo ? 'Registro reativado' : 'Registro inativado',
          res.message
        );
      } else {
        showToast('error', 'Erro', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const importSerroplastBatch = useCallback(
    (records: SerroplastRecord[]) => {
      if (
        !hasPermission('import_official_data') &&
        !(hasPermission('access_covered_areas') && hasPermission('create_records'))
      ) {
        const msg = 'Você não tem permissão para importar lotes Serroplast.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, addedCount: 0, updatedCount: 0, total: 0, message: msg };
      }
      const res = commitMutation(['serroplastRecords'], () =>
        AppStorageService.importSerroplastBatch(records, currentUser)
      );
      if (res.success) {
        showToast('success', 'Importação Serroplast', res.message);
      } else {
        showToast('error', 'Falha na Importação', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  // ATIVIDADES
  const saveActivity = useCallback(
    (activity: PlasticultureActivity) => {
      const isEdit = activities.some((a) => a.id === activity.id);
      if (!hasPermission(isEdit ? 'edit_records' : 'create_records')) {
        const msg = isEdit
          ? 'Você não tem permissão para editar registros.'
          : 'Você não tem permissão para cadastrar novos registros.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['activities'], () =>
        AppStorageService.saveActivity(activity, currentUser)
      );
      if (res.success) {
        showToast('success', 'Atividade Salva', res.message);
      } else {
        showToast('error', 'Erro', res.message);
      }
      return res;
    },
    [activities, currentUser, hasPermission, commitMutation, showToast]
  );

  const updateActivityStatus = useCallback(
    (activityId: string, status: ActivityStatus, notes?: string) => {
      if (!hasPermission('edit_records')) {
        const msg = 'Você não tem permissão para editar registros.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['activities'], () =>
        AppStorageService.updateActivityStatus({ activityId, status, notes, currentUser })
      );
      if (res.success) {
        showToast('success', 'Status Atualizado', res.message);
      } else {
        showToast('error', 'Erro', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const deleteActivity = useCallback(
    (activityId: string) => {
      if (!hasPermission('delete_records')) {
        const msg = 'Você não tem permissão para excluir registros.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['activities'], () =>
        AppStorageService.deleteActivity(activityId, currentUser)
      );
      if (res.success) {
        showToast('success', 'Atividade Excluída', res.message);
      } else {
        showToast('error', 'Erro ao Excluir', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const saveActivityType = useCallback(
    (params: { id?: string; name: string; active?: boolean }) => {
      const isEdit = Boolean(params.id);
      if (!hasPermission(isEdit ? 'edit_records' : 'create_records')) {
        const msg = 'Você não tem permissão para alterar tipos de atividade.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['activityTypes'], () =>
        AppStorageService.saveActivityType({ ...params, currentUser })
      );
      if (res.success) {
        showToast('success', 'Tipo de Atividade', res.message);
      } else {
        showToast('error', 'Atenção', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const deleteActivityType = useCallback(
    (id: string) => {
      if (!hasPermission('delete_records')) {
        const msg = 'Você não tem permissão para excluir registros.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['activityTypes'], () =>
        AppStorageService.deleteActivityType(id, currentUser)
      );
      if (res.success) {
        showToast('success', 'Tipo Excluído', res.message);
      } else {
        showToast('error', 'Não foi possível excluir', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  // ATIVIDADES DE PLASTICULTURA (PLANO PARREIRAL 2027)
  const savePlasticulturePlanActivity = useCallback(
    (activity: PlasticulturePlanActivity) => {
      const isEdit = plasticulturePlanActivities.some((a) => a.id === activity.id);
      const canSave = isEdit
        ? hasPermission('manage_plasticulture_activities') && hasPermission('edit_records')
        : hasPermission('access_plasticulture_activities') &&
          hasPermission('create_plasticulture_activities');
      if (!canSave) {
        const msg = isEdit
          ? 'Você não tem permissão para editar atividades de plasticultura.'
          : 'Você não tem permissão para registrar novas atividades de plasticultura.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['plasticulturePlanActivities'], () =>
        AppStorageService.savePlasticulturePlanActivity(activity, currentUser)
      );
      if (res.success) {
        showToast('success', 'Atividade Salva', res.message);
      } else {
        showToast('error', 'Erro ao Salvar', res.message);
      }
      return res;
    },
    [plasticulturePlanActivities, currentUser, hasPermission, commitMutation, showToast]
  );

  const updatePlasticulturePlanActivityStatus = useCallback(
    (activityId: string, status: PlasticulturePlanActivityStatus) => {
      if (!hasPermission('manage_plasticulture_activities')) {
        const msg = 'Você não tem permissão para atualizar atividades de plasticultura.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['plasticulturePlanActivities'], () =>
        AppStorageService.updatePlasticulturePlanActivityStatus({
          activityId,
          status,
          currentUser,
        })
      );
      if (res.success) {
        showToast('success', 'Status Atualizado', res.message);
      } else {
        showToast('error', 'Erro', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const deletePlasticulturePlanActivity = useCallback(
    (activityId: string) => {
      if (!hasPermission('manage_plasticulture_activities') || !hasPermission('delete_records')) {
        const msg = 'Você não tem permissão para excluir atividades de plasticultura.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['plasticulturePlanActivities'], () =>
        AppStorageService.deletePlasticulturePlanActivity(activityId, currentUser)
      );
      if (res.success) {
        showToast('success', 'Atividade Excluída', res.message);
      } else {
        showToast('error', 'Erro ao Excluir', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  // CADASTRO DE ITENS PARA ATIVIDADES DE PLASTICULTURA (VÍNCULO POR FAZENDA)
  const savePlasticultureCatalogItem = useCallback(
    (item: PlasticultureCatalogItem) => {
      const isEdit = plasticultureCatalogItems.some((i) => i.id === item.id);
      const allowed =
        canModifyCatalog(isEdit) ||
        (hasPermission('access_plasticulture_catalog') &&
          hasPermission(isEdit ? 'edit_records' : 'create_records'));
      if (!allowed) {
        const msg = 'Você não tem permissão para salvar itens de cadastro.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['plasticultureCatalogItems'], () =>
        AppStorageService.savePlasticultureCatalogItem(item, currentUser)
      );
      if (res.success) {
        showToast('success', 'Item Salvo', res.message);
      } else {
        showToast('error', 'Atenção', res.message);
      }
      return res;
    },
    [plasticultureCatalogItems, currentUser, canModifyCatalog, hasPermission, commitMutation, showToast]
  );

  const deletePlasticultureCatalogItem = useCallback(
    (itemId: string) => {
      if (
        (!hasPermission('manage_catalogs') &&
          !hasPermission('access_catalogs') &&
          !hasPermission('access_plasticulture_catalog')) ||
        !hasPermission('delete_records')
      ) {
        const msg = 'Você não tem permissão para excluir itens de cadastro.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['plasticultureCatalogItems'], () =>
        AppStorageService.deletePlasticultureCatalogItem(itemId, currentUser)
      );
      if (res.success) {
        showToast('success', 'Item Removido', res.message);
      } else {
        showToast('error', 'Não foi possível excluir', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const updateCoveredHectareValue = useCallback(
    (value: number) => {
      if (!hasPermission('confirm_covered_areas')) {
        const msg = 'Você não tem permissão para alterar o valor de referência por hectare.';
        showToast('error', 'Acesso Negado', msg);
        return { success: false, message: msg };
      }
      const res = commitMutation(['coveredHectareValue'], () =>
        AppStorageService.saveCoveredHectareValue(value, currentUser)
      );
      if (res.success) {
        showToast('success', 'Valor por Hectare Atualizado', res.message);
      } else {
        showToast('error', 'Valor Inválido', res.message);
      }
      return res;
    },
    [currentUser, hasPermission, commitMutation, showToast]
  );

  const resetFilters = useCallback(() => {
    setFiltersState({
      ...DEFAULT_FILTERS,
      farmId: restrictedFarmId || 'all',
    });
  }, [restrictedFarmId]);

  // Escopo automático por fazendas vinculadas (uma ou múltiplas) ao usuário autenticado
  const allowedFarmCodes = useMemo(() => {
    if (allowedFarmIds === null) return null;
    const set = new Set<string>();
    farms.forEach((f) => {
      if (allowedFarmIds.includes(f.id)) set.add(f.code);
    });
    return set;
  }, [farms, allowedFarmIds]);

  const scopedFarms = useMemo(
    () => (allowedFarmIds !== null ? farms.filter((f) => allowedFarmIds.includes(f.id)) : farms),
    [farms, allowedFarmIds]
  );

  const scopedSectors = useMemo(
    () =>
      allowedFarmIds !== null ? sectors.filter((s) => allowedFarmIds.includes(s.farmId)) : sectors,
    [sectors, allowedFarmIds]
  );

  const scopedParcels = useMemo(
    () =>
      allowedFarmIds !== null ? parcels.filter((p) => allowedFarmIds.includes(p.farmId)) : parcels,
    [parcels, allowedFarmIds]
  );

  const scopedStock = useMemo(
    () => (allowedFarmIds !== null ? stock.filter((s) => allowedFarmIds.includes(s.farmId)) : stock),
    [stock, allowedFarmIds]
  );

  const scopedMovements = useMemo(
    () =>
      allowedFarmIds !== null
        ? movements.filter((m) => allowedFarmIds.includes(m.farmId))
        : movements,
    [movements, allowedFarmIds]
  );

  const scopedInstallations = useMemo(
    () =>
      allowedFarmIds !== null
        ? installations.filter((i) => allowedFarmIds.includes(i.farmId))
        : installations,
    [installations, allowedFarmIds]
  );

  const scopedRemovals = useMemo(
    () =>
      allowedFarmIds !== null
        ? removals.filter((r) => allowedFarmIds.includes(r.farmId))
        : removals,
    [removals, allowedFarmIds]
  );

  const scopedSerroplastRecords = useMemo(
    () =>
      allowedFarmCodes !== null
        ? serroplastRecords.filter((r) => allowedFarmCodes.has(r.sigla))
        : serroplastRecords,
    [serroplastRecords, allowedFarmCodes]
  );

  const scopedActivities = useMemo(
    () =>
      allowedFarmIds !== null
        ? activities.filter((a) => allowedFarmIds.includes(a.farmId))
        : activities,
    [activities, allowedFarmIds]
  );

  const scopedPlasticulturePlanActivities = useMemo(
    () =>
      allowedFarmIds !== null
        ? plasticulturePlanActivities.filter((a) => allowedFarmIds.includes(a.farmId))
        : plasticulturePlanActivities,
    [plasticulturePlanActivities, allowedFarmIds]
  );

  const scopedPlasticultureCatalogItems = useMemo(
    () =>
      allowedFarmIds !== null
        ? plasticultureCatalogItems.filter((item) =>
            item.farmIds.some((fid) => allowedFarmIds.includes(fid))
          )
        : plasticultureCatalogItems,
    [plasticultureCatalogItems, allowedFarmIds]
  );

  // COMPUTED KPIS
  const kpis = useMemo(() => {
    const filteredParcels = scopedParcels.filter((p) => {
      if (filters.farmId !== 'all' && p.farmId !== filters.farmId) return false;
      if (filters.sector !== 'all' && p.sector !== filters.sector) return false;
      if (filters.supervisor !== 'all' && p.supervisor !== filters.supervisor) return false;
      if (filters.variety !== 'all' && p.variety !== filters.variety) return false;
      if (filters.situation !== 'ALL' && p.situation !== filters.situation) return false;
      if (filters.hasDuplicatesOnly && !p.hasDuplicateFlag) return false;
      return true;
    });

    const totalHectares = filteredParcels.reduce((sum, p) => sum + p.hectares, 0);
    const coveredHectares = filteredParcels
      .filter((p) => p.situation === 'Coberta')
      .reduce((sum, p) => sum + p.hectares, 0);

    const uncoveredHectares = filteredParcels
      .filter((p) => p.situation === 'Descoberta')
      .reduce((sum, p) => sum + p.hectares, 0);

    const toConfirmHectares = filteredParcels
      .filter((p) => p.situation === 'A Confirmar' || p.situation === 'Em Substituição')
      .reduce((sum, p) => sum + p.hectares, 0);

    const coverageRatePercentage =
      totalHectares > 0 ? Math.round((coveredHectares / totalHectares) * 100) : 0;

    const totalParcelsCount = filteredParcels.length;
    const coveredParcelsCount = filteredParcels.filter((p) => p.situation === 'Coberta').length;
    const uncoveredParcelsCount = filteredParcels.filter(
      (p) => p.situation === 'Descoberta'
    ).length;
    const toConfirmParcelsCount = filteredParcels.filter(
      (p) => p.situation === 'A Confirmar' || p.situation === 'Em Substituição'
    ).length;
    const duplicateParcelsCount = filteredParcels.filter((p) => p.hasDuplicateFlag).length;

    const filteredStock = scopedStock.filter((item) => {
      if (filters.farmId !== 'all' && item.farmId !== filters.farmId) return false;
      if (filters.plasticId !== 'all' && item.plasticId !== filters.plasticId) return false;
      if (filters.condition !== 'ALL' && item.condition !== filters.condition) return false;
      return true;
    });

    const filteredMovements = scopedMovements.filter((mov) => {
      if (filters.farmId !== 'all' && mov.farmId !== filters.farmId) return false;
      if (filters.plasticId !== 'all' && mov.plasticId !== filters.plasticId) return false;
      return true;
    });

    const filteredInstallations = scopedInstallations.filter((inst) => {
      if (filters.farmId !== 'all' && inst.farmId !== filters.farmId) return false;
      if (filters.plasticId !== 'all' && inst.plasticId !== filters.plasticId) return false;
      return true;
    });

    const filteredRemovals = scopedRemovals.filter((rem) => {
      if (filters.farmId !== 'all' && rem.farmId !== filters.farmId) return false;
      if (filters.plasticId !== 'all' && rem.plasticId !== filters.plasticId) return false;
      return true;
    });

    const totalMetersPurchased = filteredMovements
      .filter((m) => m.type === 'ENTRADA')
      .reduce((acc, m) => acc + m.meters, 0);

    const totalMetersInStockNew = filteredStock
      .filter((s) => s.condition === 'NOVO')
      .reduce((acc, s) => acc + s.metersAvailable, 0);

    const totalMetersInStockReused = filteredStock
      .filter((s) => s.condition === 'REUTILIZADO')
      .reduce((acc, s) => acc + s.metersAvailable, 0);

    const totalMetersInStock = totalMetersInStockNew + totalMetersInStockReused;

    const totalMetersInstalledActive = filteredInstallations.reduce(
      (acc, i) => acc + (i.status === 'CONCLUIDO_RETIRADO' ? 0 : i.metersActiveRemaining),
      0
    );

    const totalMetersRemoved = filteredRemovals.reduce((acc, r) => acc + r.totalMetersRemoved, 0);
    const totalMetersReused = filteredRemovals.reduce((acc, r) => acc + r.reusableMeters, 0);
    const totalMetersDiscarded = filteredRemovals.reduce((acc, r) => acc + r.discardedMeters, 0);
    const totalSavedFromReuse = filteredRemovals.reduce((acc, r) => acc + (r.reusableValue || 0), 0);
    const totalLossFromDiscard = filteredRemovals.reduce(
      (acc, r) => acc + (r.discardedValue || 0),
      0
    );

    const reuseRatePercentage =
      totalMetersRemoved > 0 ? Math.round((totalMetersReused / totalMetersRemoved) * 100) : 0;
    const lossRatePercentage =
      totalMetersRemoved > 0 ? Math.round((totalMetersDiscarded / totalMetersRemoved) * 100) : 0;

    const lowStockItems: { stock: StockItem; plastic: PlasticMaterial; farm: Farm }[] = [];
    scopedStock.forEach((item) => {
      const plastic = plastics.find((p) => p.id === item.plasticId);
      const farm = scopedFarms.find((f) => f.id === item.farmId);
      if (plastic && farm && item.metersAvailable <= (plastic.minStockAlertMeters || 1000)) {
        lowStockItems.push({ stock: item, plastic, farm });
      }
    });

    return {
      totalHectares,
      coveredHectares,
      uncoveredHectares,
      toConfirmHectares,
      coverageRatePercentage,
      totalParcelsCount,
      coveredParcelsCount,
      uncoveredParcelsCount,
      toConfirmParcelsCount,
      duplicateParcelsCount,
      totalMetersPurchased,
      totalMetersInStock,
      totalMetersInStockNew,
      totalMetersInStockReused,
      totalMetersInstalledActive,
      totalMetersRemoved,
      totalMetersReused,
      totalMetersDiscarded,
      reuseRatePercentage,
      lossRatePercentage,
      totalSavedFromReuse,
      totalLossFromDiscard,
      lowStockAlertsCount: lowStockItems.length,
      lowStockItems,
    };
  }, [
    scopedParcels,
    scopedStock,
    scopedMovements,
    scopedInstallations,
    scopedRemovals,
    plastics,
    scopedFarms,
    filters,
  ]);

  const farmAreaSummary = useMemo(
    () =>
      computeFarmAreaSummary(
        scopedFarms,
        scopedParcels,
        scopedSerroplastRecords,
        coveredHectareValue
      ),
    [scopedFarms, scopedParcels, scopedSerroplastRecords, coveredHectareValue]
  );

  return (
    <AppContext.Provider
      value={{
        farms: scopedFarms,
        allFarms: farms,
        sectors: scopedSectors,
        parcels: scopedParcels,
        plastics,
        stock: scopedStock,
        movements: scopedMovements,
        installations: scopedInstallations,
        removals: scopedRemovals,
        auditLogs,
        serroplastRecords: scopedSerroplastRecords,
        activities: scopedActivities,
        activityTypes,
        plasticulturePlanActivities: scopedPlasticulturePlanActivities,
        plasticultureCatalogItems: scopedPlasticultureCatalogItems,
        firebaseUser,
        isFirebaseAdmin,
        firebaseSyncStatus,
        firebaseSyncError,
        connectFirebaseCloud,
        disconnectFirebaseCloud,
        syncNowToFirebase,
        isAuthenticated,
        isAuthLoading,
        needsAdminBootstrap,
        bootstrapAdminName,
        bootstrapAccessLink,
        clearBootstrapAccessLink,
        appPublicUrl,
        currentUser,
        availableUsers: managedUsers.length > 0 ? managedUsers : [currentUser],
        isAdmin,
        isFarmRestricted,
        restrictedFarmId,
        allowedFarmIds,
        hasPermission,
        canPerform,
        loginWithAccessLink,
        bootstrapAdminAccount,
        logout,
        managedUsers,
        userInvites,
        isLoadingUsers,
        loadUsersAndInvites,
        saveManagedUser,
        toggleManagedUserStatus,
        deleteManagedUser,
        createUserInvite,
        revokeUserInvite,
        filters,
        setFilters,
        resetFilters,
        saveFarm,
        saveSector,
        saveParcel,
        confirmParcelSituation,
        addCoverageToParcel,
        importOfficialParcels,
        savePlastic,
        addStockEntry,
        addStockExit,
        transferStock,
        registerInstallation,
        registerRemoval,
        saveSerroplastRecord,
        toggleSerroplastStatus,
        importSerroplastBatch,
        saveActivity,
        updateActivityStatus,
        deleteActivity,
        saveActivityType,
        deleteActivityType,
        savePlasticulturePlanActivity,
        updatePlasticulturePlanActivityStatus,
        deletePlasticulturePlanActivity,
        savePlasticultureCatalogItem,
        deletePlasticultureCatalogItem,
        resetToDefaults,
        exportBackupJson,
        importBackupJson,
        toasts,
        removeToast,
        showToast,
        kpis,
        coveredHectareValue,
        updateCoveredHectareValue,
        farmAreaSummary,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = (): AppContextType => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp deve ser utilizado dentro de um AppProvider');
  return context;
};
