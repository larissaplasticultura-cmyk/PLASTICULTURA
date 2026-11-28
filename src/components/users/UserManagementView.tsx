import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Edit3,
  Globe,
  KeyRound,
  Laptop,
  Link2,
  Lock,
  MapPin,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Share,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  UserInviteLink,
  UserPermissionKey,
  UserPermissions,
  UserProfile,
  UserRole,
  UserStatus,
} from '../../types';
import {
  ALL_PERMISSION_KEYS,
  PERMISSION_CATEGORIES,
  PERMISSION_DEFINITIONS,
  PERMISSION_PRESETS,
  formatFarmScopeSummary,
  getDefaultPermissionsForRole,
  normalizePermissions,
  resolveAllowedFarmIds,
} from '../../utils/permissions';
import { PWAInstallButton } from '../common/PWAInstallButton';

const EXPIRATION_OPTIONS = [
  { label: 'Sem expiração (Permanente até revogar)', hours: 0 },
  { label: '30 dias', hours: 720 },
  { label: '7 dias', hours: 168 },
  { label: '72 horas (3 dias)', hours: 72 },
  { label: '24 horas', hours: 24 },
];

export const UserManagementView: React.FC = () => {
  const {
    isAdmin,
    currentUser,
    allFarms,
    managedUsers,
    userInvites,
    isLoadingUsers,
    appPublicUrl,
    firebaseUser,
    firebaseSyncStatus,
    firebaseSyncError,
    connectFirebaseCloud,
    disconnectFirebaseCloud,
    syncNowToFirebase,
    saveManagedUser,
    toggleManagedUserStatus,
    deleteManagedUser,
    createUserInvite,
    revokeUserInvite,
    showToast,
  } = useApp();

  const [subTab, setSubTab] = useState<'users' | 'invites' | 'publish'>('users');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterFarm, setFilterFarm] = useState<string>('ALL_FILTER');
  const [filterStatus, setFilterStatus] = useState<'ALL' | UserStatus>('ALL');

  // User Create/Edit Modal (sem e-mail e sem senha)
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [formName, setFormName] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('Operador');
  const [formJobTitle, setFormJobTitle] = useState('');
  const [formAllFarms, setFormAllFarms] = useState<boolean>(false);
  const [formAllowedFarmIds, setFormAllowedFarmIds] = useState<string[]>([]);
  const [formAuthorizationNotes, setFormAuthorizationNotes] = useState<string>('');
  const [formStatus, setFormStatus] = useState<UserStatus>('Ativo');
  const [formExpiresInHours, setFormExpiresInHours] = useState<number>(0);
  const [formPermissions, setFormPermissions] = useState<UserPermissions>(() =>
    getDefaultPermissionsForRole('Operador')
  );
  const [copySourceUserId, setCopySourceUserId] = useState<string>('');
  const [isSavingUser, setIsSavingUser] = useState(false);

  // Delete Confirmation Modal
  const [deletingUser, setDeletingUser] = useState<UserProfile | null>(null);

  // QR / Access Link Modal
  const [qrModalUser, setQrModalUser] = useState<UserProfile | null>(null);
  const [inviteValidityHours, setInviteValidityHours] = useState<number>(0);
  const [activeInvite, setActiveInvite] = useState<UserInviteLink | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isGeneratingInvite, setIsGeneratingInvite] = useState(false);

  // Official App QR Code
  const [officialAppQrUrl, setOfficialAppQrUrl] = useState<string>('');

  const resolvedPublicUrl = useMemo(() => {
    if (appPublicUrl && appPublicUrl.startsWith('http')) return appPublicUrl;
    if (typeof window !== 'undefined') return window.location.origin;
    return '';
  }, [appPublicUrl]);

  useEffect(() => {
    if (!resolvedPublicUrl) return;
    QRCode.toDataURL(resolvedPublicUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#4A072E', light: '#FFFFFF' },
    })
      .then(setOfficialAppQrUrl)
      .catch(() => setOfficialAppQrUrl(''));
  }, [resolvedPublicUrl]);

  useEffect(() => {
    if (!activeInvite?.url) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(activeInvite.url, {
      width: 320,
      margin: 2,
      color: { dark: '#4A072E', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [activeInvite]);

  const stats = useMemo(() => {
    const total = managedUsers.length;
    const ativos = managedUsers.filter((u) => u.status === 'Ativo').length;
    const bloqueados = managedUsers.filter((u) => u.status === 'Inativo').length;
    const convitesAtivos = userInvites.filter((i) => i.status === 'Ativo').length;
    return { total, ativos, bloqueados, convitesAtivos };
  }, [managedUsers, userInvites]);

  const adminActiveInvite = useMemo(
    () => userInvites.find((i) => i.userId === currentUser.id && i.status === 'Ativo') || null,
    [userInvites, currentUser.id]
  );

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return managedUsers.filter((u) => {
      if (filterStatus !== 'ALL' && u.status !== filterStatus) return false;
      if (filterFarm !== 'ALL_FILTER') {
        const resolved = resolveAllowedFarmIds(u, allFarms);
        if (filterFarm === 'ALL') {
          if (resolved !== null) return false;
        } else {
          if (resolved !== null && !resolved.includes(filterFarm)) return false;
        }
      }
      if (q) {
        const farmText = formatFarmScopeSummary(u, allFarms);
        const hay = `${u.name} ${u.login || ''} ${u.jobTitle || ''} ${farmText} ${u.role} ${u.authorizationNotes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [managedUsers, searchTerm, filterFarm, filterStatus, allFarms]);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-[#F0E4EB] rounded-2xl p-8 text-center space-y-3 shadow-xs">
        <Lock className="w-10 h-10 text-[#8E1057] mx-auto" />
        <h2 className="text-lg font-extrabold text-[#1E120D]">Acesso Exclusivo do Administrador</h2>
        <p className="text-xs text-[#1E120D]/65 max-w-md mx-auto">
          Somente o administrador do sistema pode cadastrar usuários, configurar permissões individuais ou gerar links e QR Codes de acesso.
        </p>
      </div>
    );
  }

  const openCreateUserModal = () => {
    setEditingUser(null);
    setFormName('');
    setFormRole('Operador');
    setFormJobTitle('');
    setFormAllFarms(false);
    setFormAllowedFarmIds(allFarms[0] ? [allFarms[0].id] : []);
    setFormAuthorizationNotes('');
    setFormStatus('Ativo');
    setFormExpiresInHours(0);
    setFormPermissions(getDefaultPermissionsForRole('Operador'));
    setCopySourceUserId('');
    setIsUserModalOpen(true);
  };

  const openEditUserModal = (user: UserProfile) => {
    setEditingUser(user);
    setFormName(user.name);
    setFormRole(user.role);
    setFormJobTitle(user.jobTitle || '');
    const resolved = resolveAllowedFarmIds(user, allFarms);
    if (resolved === null) {
      setFormAllFarms(true);
      setFormAllowedFarmIds(allFarms.map((f) => f.id));
    } else {
      setFormAllFarms(false);
      setFormAllowedFarmIds(resolved);
    }
    setFormAuthorizationNotes(user.authorizationNotes || '');
    setFormStatus(user.status);
    setFormPermissions(normalizePermissions(user.role, user.permissions));
    setCopySourceUserId('');
    setIsUserModalOpen(true);
  };

  const handleRoleChange = (role: UserRole) => {
    setFormRole(role);
    setFormPermissions(getDefaultPermissionsForRole(role));
    if (role === 'Administrador') {
      setFormAllFarms(true);
      setFormAllowedFarmIds(allFarms.map((f) => f.id));
    }
  };

  const handleToggleFarmSelection = (farmId: string) => {
    setFormAllFarms(false);
    setFormAllowedFarmIds((prev) =>
      prev.includes(farmId) ? prev.filter((id) => id !== farmId) : [...prev, farmId]
    );
  };

  const handleCopyFromUser = (sourceId: string) => {
    setCopySourceUserId(sourceId);
    if (!sourceId) return;
    const source = managedUsers.find((u) => u.id === sourceId);
    if (!source) return;
    setFormPermissions(normalizePermissions(formRole, source.permissions));
    const resolved = resolveAllowedFarmIds(source, allFarms);
    if (resolved === null) {
      setFormAllFarms(true);
      setFormAllowedFarmIds(allFarms.map((f) => f.id));
    } else {
      setFormAllFarms(false);
      setFormAllowedFarmIds(resolved);
    }
    if (source.authorizationNotes && !formAuthorizationNotes.trim()) {
      setFormAuthorizationNotes(source.authorizationNotes);
    }
    showToast('info', 'Permissões copiadas', `Modelo importado de ${source.name}.`);
  };

  const togglePermission = (key: UserPermissionKey) => {
    if (key === 'access_user_management' && formRole !== 'Administrador') {
      return;
    }
    setFormPermissions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const setCategoryPermissions = (category: string, enabled: boolean) => {
    const keys = PERMISSION_DEFINITIONS.filter((d) => d.category === category).map((d) => d.key);
    setFormPermissions((prev) => {
      const next = { ...prev };
      keys.forEach((k) => {
        if (k === 'access_user_management' && formRole !== 'Administrador') {
          next[k] = false;
        } else {
          next[k] = enabled;
        }
      });
      return next;
    });
  };

  const handleSaveUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formAllFarms && formAllowedFarmIds.length === 0) {
      showToast(
        'error',
        'Selecione ao menos uma fazenda',
        'Marque pelo menos 1 fazenda autorizada ou habilite Acesso Global.'
      );
      return;
    }

    const isGlobal =
      formAllFarms || (allFarms.length > 0 && formAllowedFarmIds.length >= allFarms.length);
    const derivedAllowedIds = isGlobal ? allFarms.map((f) => f.id) : formAllowedFarmIds;
    const derivedScope = isGlobal
      ? 'ALL'
      : derivedAllowedIds.length === 1
        ? derivedAllowedIds[0]
        : 'CUSTOM';

    setIsSavingUser(true);
    const res = await saveManagedUser({
      id: editingUser?.id,
      name: formName,
      role: formRole,
      jobTitle: formJobTitle,
      farmScope: derivedScope,
      allowedFarmIds: derivedAllowedIds,
      authorizationNotes: formAuthorizationNotes.trim() || undefined,
      status: formStatus,
      permissions: formPermissions,
      ...(!editingUser ? { expiresInHours: formExpiresInHours } : {}),
    });
    setIsSavingUser(false);
    if (res.success) {
      setIsUserModalOpen(false);
      if (!editingUser && res.user && res.invite) {
        setQrModalUser(res.user);
        setActiveInvite(res.invite);
      }
    }
  };

  const handleOpenQrForUser = async (user: UserProfile) => {
    setQrModalUser(user);
    const existingActive = userInvites.find((i) => i.userId === user.id && i.status === 'Ativo');
    if (existingActive) {
      setActiveInvite(existingActive);
      return;
    }
    setActiveInvite(null);
    setIsGeneratingInvite(true);
    const res = await createUserInvite(user.id, inviteValidityHours);
    setIsGeneratingInvite(false);
    if (res.success && res.invite) {
      setActiveInvite(res.invite);
    }
  };

  const handleGenerateFreshInvite = async (revokePrevious = true) => {
    if (!qrModalUser) return;
    setIsGeneratingInvite(true);
    const res = await createUserInvite(qrModalUser.id, inviteValidityHours, revokePrevious);
    setIsGeneratingInvite(false);
    if (res.success && res.invite) {
      setActiveInvite(res.invite);
    }
  };

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('success', 'Copiado', `${label} copiado para a área de transferência.`);
    } catch {
      showToast('info', 'Link disponível', text);
    }
  };

  const downloadQrImage = (dataUrl: string, filename: string) => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const countActivePermissions = (perms: UserPermissions, role: UserRole) => {
    const normalized = normalizePermissions(role, perms);
    return ALL_PERMISSION_KEYS.filter((k) => Boolean(normalized[k])).length;
  };

  const totalPermCount = ALL_PERMISSION_KEYS.length;

  return (
    <div className="space-y-6 text-[#1E120D]">
      {/* Cabeçalho */}
      <div className="bg-white border border-[#F0E4EB] rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#8E1057] uppercase tracking-wider mb-1">
            <ShieldCheck className="w-4 h-4 text-[#D65F95]" />
            Administração & Autorizações Personalizadas
          </div>
          <h2 className="text-xl font-extrabold text-[#1E120D] tracking-tight">
            Usuários, Permissões & Nuvem Firebase
          </h2>
          <p className="text-xs text-[#1E120D]/65 mt-0.5">
            Controle quem entra por QR Code ou Link, personalize acessos por fazenda e módulo (19 permissões) e mantenha tudo salvo no Firebase.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PWAInstallButton variant="card" />
          <button
            type="button"
            onClick={openCreateUserModal}
            className="min-h-[44px] flex items-center gap-2 bg-[#8E1057] hover:bg-[#750D48] text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-xs transition whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>Cadastrar Usuário</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#F0E4EB] rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#1E120D]/60 block">
            Usuários Cadastrados
          </span>
          <div className="text-2xl font-black text-[#1E120D] mt-1 tabular-nums">{stats.total}</div>
          <span className="text-[11px] text-[#1E120D]/60">Contas no controle de acesso</span>
        </div>
        <div className="bg-white border border-[#F0E4EB] rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
            Usuários Ativos
          </span>
          <div className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">{stats.ativos}</div>
          <span className="text-[11px] text-[#1E120D]/60">Autorizados a entrar</span>
        </div>
        <div className="bg-white border border-[#F0E4EB] rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 block">
            Bloqueados / Inativos
          </span>
          <div className="text-2xl font-black text-rose-700 mt-1 tabular-nums">{stats.bloqueados}</div>
          <span className="text-[11px] text-[#1E120D]/60">Acesso suspenso</span>
        </div>
        <div className="bg-white border border-[#F0E4EB] rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#8E1057] block">
            QR Codes / Links Ativos
          </span>
          <div className="text-2xl font-black text-[#8E1057] mt-1 tabular-nums">{stats.convitesAtivos}</div>
          <span className="text-[11px] text-[#1E120D]/60">Acessos válidos no sistema</span>
        </div>
      </div>

      {/* Cartões: Nuvem Firebase + QR Code Exclusivo da Administradora */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Firebase Cloud Persistence Card */}
        <div className="bg-white border border-[#F0E4EB] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8E1057]">
              {firebaseUser ? (
                <Cloud className="w-4 h-4 text-emerald-600" />
              ) : (
                <CloudOff className="w-4 h-4 text-[#8E1057]" />
              )}
              <span>Persistência em Nuvem (Firebase Firestore)</span>
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#1E120D]">
              {firebaseSyncStatus === 'synced'
                ? 'Sincronização em Tempo Real Ativa'
                : firebaseSyncStatus === 'syncing'
                  ? 'Sincronizando dados com o Firebase...'
                  : firebaseSyncStatus === 'error'
                    ? 'Atenção na Conexão com o Firebase'
                    : 'Conecte para Salvar Tudo Permanentemente na Nuvem'}
            </h3>
            <p className="text-xs text-[#1E120D]/70 leading-relaxed">
              {firebaseUser ? (
                <>
                  Conectado como <strong>{firebaseUser.email || firebaseUser.displayName}</strong>.
                  Todas as alterações em parcelas, estoque, instalações, retiradas, atividades e usuários ficam salvas no banco Firebase.
                </>
              ) : (
                <>
                  O login diário continua <strong>exclusivo por QR Code ou Link</strong>. Conecte sua conta Google de administradora (<strong>larissaplasticultura@gmail.com</strong>) uma vez para ativar o salvamento automático em nuvem.
                </>
              )}
            </p>
            {firebaseSyncError && (
              <p className="text-[11px] text-rose-700 font-semibold bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                {firebaseSyncError}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!firebaseUser ? (
              <button
                type="button"
                onClick={() => void connectFirebaseCloud()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#8E1057] hover:bg-[#750D48] text-white text-xs font-extrabold flex items-center gap-2 shadow-xs transition"
              >
                <Cloud className="w-4 h-4" />
                <span>Conectar Google ao Firebase</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void syncNowToFirebase()}
                  disabled={firebaseSyncStatus === 'syncing'}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#8E1057] hover:bg-[#750D48] disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${firebaseSyncStatus === 'syncing' ? 'animate-spin' : ''}`}
                  />
                  <span>Sincronizar Agora</span>
                </button>
                <button
                  type="button"
                  onClick={() => void disconnectFirebaseCloud()}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#F0E4EB] hover:bg-[#FAF6F8] text-[#1E120D]/75 text-xs font-semibold transition"
                >
                  Desconectar Nuvem
                </button>
              </>
            )}
          </div>
        </div>

        {/* Cartão de Acesso Exclusivo da Administradora (QR Code & Link) */}
        <div className="bg-gradient-to-r from-[#4A072E] to-[#8E1057] text-white rounded-2xl p-4 sm:p-5 shadow-sm border border-[#D65F95]/30 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-pink-200">
              <QrCode className="w-3.5 h-3.5" />
              Meu Acesso de Administradora (Sem E-mail)
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-white">
              Entre no sistema somente pelo seu QR Code ou Link exclusivo
            </h3>
            <p className="text-xs text-pink-100/85">
              {adminActiveInvite
                ? adminActiveInvite.neverExpires
                  ? 'Seu link de acesso permanente está ativo. Guarde-o ou escaneie o QR Code quando trocar de aparelho.'
                  : `Seu link atual está ativo até ${new Date(adminActiveInvite.expiresAt!).toLocaleString('pt-BR')}.`
                : 'Gere agora seu QR Code e Link exclusivo de Administradora.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {adminActiveInvite && (
              <button
                type="button"
                onClick={() => copyToClipboard(adminActiveInvite.url, 'Seu link de Administradora')}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar Meu Link</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleOpenQrForUser(currentUser)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-white text-[#4A072E] hover:bg-pink-50 text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition"
            >
              <QrCode className="w-4 h-4" />
              <span>{adminActiveInvite ? 'Ver Meu QR Code' : 'Gerar Meu QR Code'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sub-Navegação */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white border border-[#F0E4EB] rounded-xl shadow-xs w-fit">
        <button
          type="button"
          onClick={() => setSubTab('users')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 whitespace-nowrap ${
            subTab === 'users'
              ? 'bg-[#8E1057] text-white shadow-xs'
              : 'text-[#1E120D]/70 hover:text-[#1E120D] hover:bg-[#FAF6F8]'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Usuários e Permissões</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('invites')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 whitespace-nowrap ${
            subTab === 'invites'
              ? 'bg-[#8E1057] text-white shadow-xs'
              : 'text-[#1E120D]/70 hover:text-[#1E120D] hover:bg-[#FAF6F8]'
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>Links & QR Codes de Acesso</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('publish')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 whitespace-nowrap ${
            subTab === 'publish'
              ? 'bg-[#8E1057] text-white shadow-xs'
              : 'text-[#1E120D]/70 hover:text-[#1E120D] hover:bg-[#FAF6F8]'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>Publicação & Aplicativo (PWA)</span>
        </button>
      </div>

      {/* TAB 1: USUÁRIOS E PERMISSÕES */}
      {subTab === 'users' && (
        <div className="bg-white border border-[#F0E4EB] rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#F0E4EB] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-[#1E120D]/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por nome, cargo, fazenda ou observação..."
                className="w-full min-h-[42px] bg-[#FAF6F8] border border-[#F0E4EB] rounded-xl pl-9 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#8E1057]"
              />
            </div>

            <select
              value={filterFarm}
              onChange={(e) => setFilterFarm(e.target.value)}
              className="min-h-[42px] bg-[#FAF6F8] border border-[#F0E4EB] rounded-xl px-3 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#8E1057]"
            >
              <option value="ALL_FILTER">Todas as Fazendas (Filtro)</option>
              <option value="ALL">Acesso Global (4 Fazendas)</option>
              {allFarms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.code})
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'ALL' | UserStatus)}
              className="min-h-[42px] bg-[#FAF6F8] border border-[#F0E4EB] rounded-xl px-3 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#8E1057]"
            >
              <option value="ALL">Todos os Status</option>
              <option value="Ativo">Somente Ativos</option>
              <option value="Inativo">Somente Inativos / Bloqueados</option>
            </select>
          </div>

          {isLoadingUsers ? (
            <div className="p-8 text-center text-xs text-[#1E120D]/60">Carregando usuários...</div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-xs text-[#1E120D]/60">
                Nenhum usuário encontrado para os filtros aplicados.
              </p>
              <button
                type="button"
                onClick={openCreateUserModal}
                className="px-4 py-2 rounded-xl bg-[#8E1057] text-white text-xs font-bold"
              >
                Cadastrar Primeiro Usuário
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF6F8] text-[#1E120D]/80 font-bold border-b border-[#F0E4EB] uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Usuário</th>
                      <th className="py-3 px-4">Cargo / Perfil</th>
                      <th className="py-3 px-4">Fazendas Liberadas</th>
                      <th className="py-3 px-4">Autorizações</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0E4EB]">
                    {filteredUsers.map((u) => {
                      const activePermsCount = countActivePermissions(u.permissions, u.role);
                      const normalized = normalizePermissions(u.role, u.permissions);
                      const isSelf = u.id === currentUser.id;
                      const activeUserLink = userInvites.find(
                        (i) => i.userId === u.id && i.status === 'Ativo'
                      );
                      const farmSummary = formatFarmScopeSummary(u, allFarms);
                      return (
                        <tr key={u.id} className="hover:bg-[#FAF6F8]/60 transition">
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-[#1E120D] flex items-center gap-2">
                              <span>{u.name}</span>
                              {isSelf && (
                                <span className="text-[10px] font-bold text-[#8E1057]">· Você</span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#1E120D]/65 mt-0.5">
                              {activeUserLink ? (
                                <span className="text-emerald-700 font-semibold">
                                  QR Code / Link ativo {activeUserLink.neverExpires ? '(Permanente)' : ''}
                                </span>
                              ) : (
                                <span className="text-amber-700 font-semibold">
                                  Sem QR Code / Link ativo — clique em QR Code
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-[#1E120D]">{u.role}</div>
                            <div className="text-[11px] text-[#1E120D]/60">
                              {u.jobTitle || 'Função padrão'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 max-w-[220px]">
                            <span className="font-semibold text-[#8E1057] block truncate" title={farmSummary}>
                              {farmSummary}
                            </span>
                            {u.authorizationNotes && (
                              <span
                                className="text-[11px] text-[#1E120D]/60 block truncate mt-0.5"
                                title={u.authorizationNotes}
                              >
                                {u.authorizationNotes}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-[#1E120D] tabular-nums">
                              {activePermsCount} de {totalPermCount} permissões
                            </div>
                            <div className="text-[11px] text-[#1E120D]/60">
                              {normalized.access_plasticulture_activities
                                ? normalized.create_plasticulture_activities
                                  ? 'Cria Ativ.'
                                  : 'Só Consulta Ativ.'
                                : 'Sem Ativ.'}{' '}
                              · {normalized.view_financial_values ? 'Vê R$' : 'Sem R$'} ·{' '}
                              {normalized.edit_records ? 'Edita' : 'Leitura'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                                u.status === 'Ativo' ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {u.status === 'Ativo' ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <Ban className="w-3.5 h-3.5" />
                              )}
                              {u.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenQrForUser(u)}
                                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#FAF6F8] hover:bg-[#F0E4EB] text-[#8E1057] border border-[#D65F95]/40 font-bold text-[11px] flex items-center gap-1 transition"
                                title="Gerar QR Code e Link de Convite"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                <span>QR Code</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditUserModal(u)}
                                className="min-h-[36px] p-2 rounded-lg text-[#1E120D]/70 hover:text-[#8E1057] hover:bg-[#FAF6F8] transition"
                                title="Editar usuário e permissões"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  toggleManagedUserStatus(
                                    u.id,
                                    u.status === 'Ativo' ? 'Inativo' : 'Ativo'
                                  )
                                }
                                disabled={isSelf && u.status === 'Ativo'}
                                className={`min-h-[36px] p-2 rounded-lg transition disabled:opacity-40 ${
                                  u.status === 'Ativo'
                                    ? 'text-amber-700 hover:bg-amber-50'
                                    : 'text-emerald-700 hover:bg-emerald-50'
                                }`}
                                title={u.status === 'Ativo' ? 'Bloquear usuário' : 'Ativar usuário'}
                              >
                                {u.status === 'Ativo' ? (
                                  <Ban className="w-4 h-4" />
                                ) : (
                                  <Unlock className="w-4 h-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingUser(u)}
                                disabled={isSelf}
                                className="min-h-[36px] p-2 rounded-lg text-rose-700 hover:bg-rose-50 disabled:opacity-30 transition"
                                title="Excluir usuário"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="md:hidden divide-y divide-[#F0E4EB]">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const activeUserLink = userInvites.find(
                    (i) => i.userId === u.id && i.status === 'Ativo'
                  );
                  const activePermsCount = countActivePermissions(u.permissions, u.role);
                  return (
                    <div key={u.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-extrabold text-sm text-[#1E120D]">
                            {u.name} {isSelf ? '· Você' : ''}
                          </h4>
                          <p className="text-xs text-[#1E120D]/65">
                            {activeUserLink ? 'QR Code / Link ativo' : 'Sem link ativo gerado'}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-bold ${
                            u.status === 'Ativo' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {u.status}
                        </span>
                      </div>
                      <div className="text-xs text-[#1E120D]/75 space-y-1">
                        <div>
                          <strong>{u.role}</strong> · {u.jobTitle || 'Função padrão'}
                        </div>
                        <div className="text-[#8E1057] font-semibold">
                          Fazendas: {formatFarmScopeSummary(u, allFarms)}
                        </div>
                        <div className="tabular-nums">
                          {activePermsCount} de {totalPermCount} permissões ativas
                        </div>
                        {u.authorizationNotes && (
                          <div className="text-[11px] text-[#1E120D]/60 italic">
                            Obs.: {u.authorizationNotes}
                          </div>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleOpenQrForUser(u)}
                          className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-[#FAF6F8] border border-[#D65F95]/40 text-[#8E1057] text-xs font-bold"
                        >
                          <QrCode className="w-4 h-4" />
                          <span>QR Code</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditUserModal(u)}
                          className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-[#8E1057] text-white text-xs font-bold"
                        >
                          <Edit3 className="w-4 h-4" />
                          <span>Permissões</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSelf && u.status === 'Ativo'}
                          onClick={() =>
                            toggleManagedUserStatus(
                              u.id,
                              u.status === 'Ativo' ? 'Inativo' : 'Ativo'
                            )
                          }
                          className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border border-[#F0E4EB] text-xs font-semibold text-amber-800 disabled:opacity-40"
                        >
                          {u.status === 'Ativo' ? 'Bloquear' : 'Ativar'}
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => setDeletingUser(u)}
                          className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 text-xs font-semibold text-rose-700 disabled:opacity-40"
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: LINKS & QR CODES DE ACESSO */}
      {subTab === 'invites' && (
        <div className="bg-white border border-[#F0E4EB] rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#F0E4EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-[#1E120D]">
                Links e QR Codes de Acesso ({userInvites.length})
              </h3>
              <p className="text-xs text-[#1E120D]/60">
                Cada usuário acessa diretamente pelo seu QR Code ou Link individual (sem e-mail). Você pode revogar qualquer acesso a qualquer momento.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {managedUsers.filter((u) => u.status === 'Ativo').length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const firstActive =
                      managedUsers.find((u) => u.status === 'Ativo' && u.id === currentUser.id) ||
                      managedUsers.find((u) => u.status === 'Ativo');
                    if (firstActive) handleOpenQrForUser(firstActive);
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#8E1057] hover:bg-[#750D48] text-white text-xs font-bold flex items-center gap-2 transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Gerar QR Code / Link</span>
                </button>
              )}
            </div>
          </div>

          {userInvites.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <QrCode className="w-10 h-10 text-[#D65F95] mx-auto" />
              <p className="text-sm font-bold text-[#1E120D]">Nenhum acesso gerado ainda</p>
              <p className="text-xs text-[#1E120D]/60">
                Clique em "QR Code" ao lado de qualquer usuário ativo para gerar seu link de acesso direto.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F0E4EB]">
              {userInvites.map((inv) => {
                const owner = managedUsers.find((u) => u.id === inv.userId);
                return (
                  <div
                    key={inv.id}
                    className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[#FAF6F8]/60 transition"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#1E120D]">{inv.userName}</span>
                        <span className="text-xs text-[#8E1057] font-semibold">· {inv.userRole}</span>
                        <span
                          className={`text-xs font-bold ${
                            inv.status === 'Ativo'
                              ? 'text-emerald-700'
                              : inv.status === 'Utilizado'
                                ? 'text-[#8E1057]'
                                : 'text-rose-700'
                          }`}
                        >
                          · {inv.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#1E120D]/65 font-mono break-all">{inv.url}</div>
                      <div className="text-[11px] text-[#1E120D]/60 tabular-nums">
                        Criado em {new Date(inv.createdAt).toLocaleString('pt-BR')} ·{' '}
                        {inv.neverExpires || !inv.expiresAt
                          ? 'Sem expiração (até revogar)'
                          : `Expira em ${new Date(inv.expiresAt).toLocaleString('pt-BR')}`}
                        {typeof inv.useCount === 'number' && inv.useCount > 0 && (
                          <> · {inv.useCount} acesso{inv.useCount > 1 ? 's' : ''}</>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {inv.status === 'Ativo' && owner && (
                        <button
                          type="button"
                          onClick={() => {
                            setQrModalUser(owner);
                            setActiveInvite(inv);
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#FAF6F8] hover:bg-[#F0E4EB] text-[#8E1057] border border-[#D65F95]/40 text-xs font-bold flex items-center gap-1.5"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Ver QR Code</span>
                        </button>
                      )}
                      {inv.status === 'Ativo' && (
                        <>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(inv.url, 'Link de convite')}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#F0E4EB] hover:bg-[#FAF6F8] text-xs font-semibold flex items-center gap-1.5"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => revokeUserInvite(inv.id)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold flex items-center gap-1.5"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Revogar</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PUBLICAÇÃO & APLICATIVO (PWA) */}
      {subTab === 'publish' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Official URL + QR */}
          <div className="lg:col-span-6 bg-white border border-[#F0E4EB] rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#8E1057] uppercase tracking-wider">
              <Globe className="w-4 h-4" />
              Link Oficial de Acesso
            </div>
            <h3 className="text-base font-extrabold text-[#1E120D]">
              Endereço Web & QR Code do Aplicativo
            </h3>
            <p className="text-xs text-[#1E120D]/70 leading-relaxed">
              Compartilhe o link oficial ou o QR Code abaixo para abrir o aplicativo no celular ou notebook. Para entrar diretamente sem e-mail, gere o <strong>QR Code / Link Individual</strong> de cada usuário.
            </p>

            <div className="p-3 rounded-xl bg-[#FAF6F8] border border-[#F0E4EB] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-mono text-[#1E120D] break-all">{resolvedPublicUrl}</span>
              <button
                type="button"
                onClick={() => copyToClipboard(resolvedPublicUrl, 'Link oficial do aplicativo')}
                className="min-h-[40px] shrink-0 px-3 py-1.5 rounded-lg bg-[#8E1057] hover:bg-[#750D48] text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar Link</span>
              </button>
            </div>

            {officialAppQrUrl && (
              <div className="flex flex-col sm:flex-row items-center gap-4 pt-2">
                <img
                  src={officialAppQrUrl}
                  alt="QR Code oficial do Plasticultura Fazendas"
                  className="w-40 h-40 rounded-xl border border-[#F0E4EB] p-1.5 bg-white"
                />
                <div className="space-y-2 text-xs text-[#1E120D]/75">
                  <p className="font-bold text-[#1E120D]">Acesso Rápido via Câmera</p>
                  <p>
                    Aponte a câmera do celular para abrir o <strong>Plasticultura Fazendas</strong>. Para entrada direta sem digitar nada, utilize o QR Code individual de cada usuário na aba anterior.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      downloadQrImage(officialAppQrUrl, 'qrcode-plasticultura-fazendas.png')
                    }
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#D65F95]/50 text-[#8E1057] font-bold inline-flex items-center gap-1.5 hover:bg-[#FAF6F8]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar QR Code Oficial</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* PWA Installation Guide */}
          <div className="lg:col-span-6 bg-white border border-[#F0E4EB] rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#8E1057] uppercase tracking-wider">
              <Download className="w-4 h-4" />
              Aplicativo Instalável (PWA)
            </div>
            <h3 className="text-base font-extrabold text-[#1E120D]">
              Instalar Plasticultura Fazendas no Dispositivo
            </h3>
            <p className="text-xs text-[#1E120D]/70 leading-relaxed">
              O sistema está configurado com manifesto PWA, ícone próprio El Ciruelo, tela de abertura dedicada e funcionamento em tela cheia sem barra de navegador.
            </p>

            <div>
              <PWAInstallButton variant="card" showFallbackInfo />
            </div>

            <div className="space-y-2.5 text-xs pt-2">
              <div className="p-3.5 rounded-xl bg-[#FAF6F8] border border-[#F0E4EB]">
                <div className="font-bold text-[#1E120D] flex items-center gap-2 mb-1">
                  <Smartphone className="w-4 h-4 text-[#8E1057]" />
                  <span>Celulares Android (Chrome)</span>
                </div>
                <p className="text-[#1E120D]/70">
                  Clique em <strong>Instalar Aplicativo</strong> ou abra o menu <strong>⋮ → Instalar aplicativo</strong> para criar o atalho na tela inicial.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF6F8] border border-[#F0E4EB]">
                <div className="font-bold text-[#1E120D] flex items-center gap-2 mb-1">
                  <Share className="w-4 h-4 text-[#8E1057]" />
                  <span>iPhone / iPad (Safari)</span>
                </div>
                <p className="text-[#1E120D]/70">
                  Toque em <strong>Compartilhar</strong> no Safari e escolha <strong>Adicionar à Tela de Início</strong>.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF6F8] border border-[#F0E4EB]">
                <div className="font-bold text-[#1E120D] flex items-center gap-2 mb-1">
                  <Laptop className="w-4 h-4 text-[#8E1057]" />
                  <span>Notebooks e Computadores (Chrome / Edge)</span>
                </div>
                <p className="text-[#1E120D]/70">
                  Clique no ícone de instalação na barra de endereço para fixar o <strong>Plasticultura Fazendas</strong> na área de trabalho.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CADASTRO / EDIÇÃO + AUTORIZAÇÕES PERSONALIZADAS */}
      {isUserModalOpen && (
        <div className="fixed inset-0 bg-[#1E120D]/70 z-50 flex items-center justify-center p-4 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-[#F0E4EB] my-8 overflow-hidden">
            <div className="p-5 border-b border-[#F0E4EB] flex items-center justify-between bg-[#FAF6F8]">
              <div>
                <h3 className="text-base font-extrabold text-[#1E120D]">
                  {editingUser ? `Editar Usuário — ${editingUser.name}` : 'Cadastrar Novo Usuário'}
                </h3>
                <p className="text-xs text-[#1E120D]/60">
                  Personalize exatamente quais fazendas, informações financeiras e ações este usuário poderá acessar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsUserModalOpen(false)}
                className="p-2 rounded-lg text-[#1E120D]/50 hover:text-[#1E120D]"
                aria-label="Fechar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveUserSubmit}
              className="p-5 space-y-5 max-h-[80vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
                <div>
                  <label className="block font-bold text-[#1E120D] mb-1">Nome Completo *</label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ex: Edicarlos Oliveira"
                    className="w-full min-h-[42px] bg-[#FAF6F8] border border-[#F0E4EB] rounded-xl px-3 focus:outline-none focus:ring-2 focus:ring-[#8E1057]"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#1E120D] mb-1">Cargo ou Função</label>
                  <input
                    type="text"
                    value={formJobTitle}
                    onChange={(e) => setFormJobTitle(e.target.value)}
                    placeholder="Ex: Supervisor de Plasticultura"
                    className="w-full min-h-[42px] bg-[#FAF6F8] border border-[#F0E4EB] rounded-xl px-3 focus:outline-none focus:ring-2 focus:ring-[#8E1057]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#1E120D] mb-1">Perfil Base *</label>
                  <select
                    value={formRole}
                    onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                    className="w-full min-h-[42px] bg-[#FAF6F8] border border-[#F0E4EB] rounded-xl px-3 font-semibold focus:outline-none focus:ring-2 focus:ring-[#8E1057]"
                  >
                    <option value="Operador">Operador</option>
                    <option value="Gestor">Gestor</option>
                    <option value="Administrador">Administrador</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#1E120D] mb-1">Status do Usuário *</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as UserStatus)}
                    className="w-full min-h-[42px] bg-[#FAF6F8] border border-[#F0E4EB] rounded-xl px-3 font-semibold focus:outline-none focus:ring-2 focus:ring-[#8E1057]"
                  >
                    <option value="Ativo">Ativo (Autorizado)</option>
                    <option value="Inativo">Inativo (Bloqueado)</option>
                  </select>
                </div>
                {!editingUser && (
                  <div>
                    <label className="block font-bold text-[#1E120D] mb-1">
                      Validade do QR Code / Link
                    </label>
                    <select
                      value={formExpiresInHours}
                      onChange={(e) => setFormExpiresInHours(Number(e.target.value))}
                      className="w-full min-h-[42px] bg-[#FAF6F8] border border-[#F0E4EB] rounded-xl px-3 font-semibold focus:outline-none focus:ring-2 focus:ring-[#8E1057]"
                    >
                      {EXPIRATION_OPTIONS.map((opt) => (
                        <option key={opt.hours} value={opt.hours}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block font-bold text-[#1E120D] mb-1">
                    Copiar Permissões de Outro Usuário
                  </label>
                  <select
                    value={copySourceUserId}
                    onChange={(e) => handleCopyFromUser(e.target.value)}
                    className="w-full min-h-[42px] bg-[#FAF6F8] border border-[#F0E4EB] rounded-xl px-3 font-medium focus:outline-none focus:ring-2 focus:ring-[#8E1057]"
                  >
                    <option value="">Selecionar modelo...</option>
                    {managedUsers
                      .filter((u) => u.id !== editingUser?.id)
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.role})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* Seleção Multi-Fazenda Personalizada */}
              <div className="p-4 rounded-2xl bg-[#FAF6F8] border border-[#F0E4EB] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#8E1057] flex items-center gap-1.5">
                      <MapPin className="w-4 h-4" />
                      Fazendas Autorizadas (1, várias ou todas)
                    </h4>
                    <p className="text-[11px] text-[#1E120D]/60">
                      Escolha exatamente em quais fazendas este usuário pode visualizar e operar.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#D65F95]/40 text-xs font-bold text-[#8E1057] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formAllFarms}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setFormAllFarms(checked);
                        if (checked) {
                          setFormAllowedFarmIds(allFarms.map((f) => f.id));
                        }
                      }}
                      className="w-4 h-4 accent-[#8E1057]"
                    />
                    <span>Todas as Fazendas (Global)</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {allFarms.map((farm) => {
                    const checked = formAllFarms || formAllowedFarmIds.includes(farm.id);
                    return (
                      <label
                        key={farm.id}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                          checked
                            ? 'bg-white border-[#8E1057]/60 font-bold text-[#1E120D] shadow-2xs'
                            : 'bg-white/60 border-[#F0E4EB] text-[#1E120D]/70 hover:bg-white'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleFarmSelection(farm.id)}
                          className="w-4 h-4 accent-[#8E1057]"
                        />
                        <div className="min-w-0">
                          <div className="truncate">{farm.name}</div>
                          <div className="text-[10px] text-[#8E1057] font-semibold">
                            Código: {farm.code}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Presets Personalizados & Matriz Completa de Permissões */}
              <div className="pt-2 space-y-4">
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#8E1057] flex items-center gap-1.5">
                        <Shield className="w-4 h-4" />
                        Autorizações Granulares ({countActivePermissions(formPermissions, formRole)} de {totalPermCount} ativas)
                      </h4>
                      <p className="text-[11px] text-[#1E120D]/60">
                        Use um modelo rápido abaixo ou personalize cada permissão individualmente por categoria.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {PERMISSION_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setFormRole(preset.role);
                          setFormPermissions(preset.permissions);
                          if (preset.role === 'Administrador') {
                            setFormAllFarms(true);
                            setFormAllowedFarmIds(allFarms.map((f) => f.id));
                          }
                        }}
                        title={preset.description}
                        className="px-3 py-1.5 rounded-xl border border-[#F0E4EB] bg-[#FAF6F8] hover:bg-[#F0E4EB] text-[11px] font-bold text-[#1E120D] flex items-center gap-1.5 transition"
                      >
                        <Sparkles className="w-3 h-3 text-[#8E1057]" />
                        <span>{preset.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  {PERMISSION_CATEGORIES.map((category) => {
                    const defs = PERMISSION_DEFINITIONS.filter((d) => d.category === category);
                    return (
                      <div
                        key={category}
                        className="border border-[#F0E4EB] rounded-2xl p-3.5 space-y-2.5 bg-white"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F0E4EB]">
                          <span className="text-xs font-extrabold text-[#1E120D] uppercase tracking-wider">
                            {category}
                          </span>
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => setCategoryPermissions(category, true)}
                              className="text-[#8E1057] hover:underline font-bold"
                            >
                              Marcar tudo
                            </button>
                            <span className="text-[#1E120D]/30">|</span>
                            <button
                              type="button"
                              onClick={() => setCategoryPermissions(category, false)}
                              className="text-[#1E120D]/60 hover:underline font-semibold"
                            >
                              Limpar
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {defs.map((perm) => {
                            const lockedByRole =
                              perm.key === 'access_user_management' && formRole !== 'Administrador';
                            const checked = lockedByRole ? false : Boolean(formPermissions[perm.key]);
                            return (
                              <label
                                key={perm.key}
                                className={`flex items-start gap-3 p-3 rounded-xl border transition cursor-pointer ${
                                  lockedByRole
                                    ? 'bg-stone-50 border-stone-200 opacity-60 cursor-not-allowed'
                                    : checked
                                      ? 'bg-[#FAF6F8] border-[#8E1057]/50'
                                      : 'bg-white border-[#F0E4EB] hover:border-[#D65F95]/40'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={lockedByRole}
                                  onChange={() => togglePermission(perm.key)}
                                  className="mt-0.5 w-4 h-4 accent-[#8E1057]"
                                />
                                <div className="text-xs">
                                  <div className="font-bold text-[#1E120D]">
                                    {perm.label}{' '}
                                    <span className="font-normal text-[#8E1057]">
                                      · {perm.module}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[#1E120D]/60 mt-0.5 leading-snug">
                                    {perm.description}
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Notas de Autorização */}
              <div className="text-xs">
                <label className="block font-bold text-[#1E120D] mb-1">
                  Observações da Autorização (opcional)
                </label>
                <textarea
                  value={formAuthorizationNotes}
                  onChange={(e) => setFormAuthorizationNotes(e.target.value)}
                  rows={2}
                  maxLength={500}
                  placeholder="Ex: Liberado apenas para conferência de cobertura na Safra 2026 sem visualização de valores financeiros."
                  className="w-full bg-[#FAF6F8] border border-[#F0E4EB] rounded-xl p-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#8E1057]"
                />
              </div>

              {!editingUser && (
                <div className="p-3 rounded-xl bg-[#FAF6F8] border border-[#F0E4EB] text-xs text-[#1E120D]/75 flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-[#8E1057] shrink-0" />
                  <span>
                    Ao salvar, o sistema gera automaticamente o <strong>QR Code e o Link de acesso</strong> (sem e-mail e sem senha).
                  </span>
                </div>
              )}

              <div className="pt-4 border-t border-[#F0E4EB] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsUserModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#F0E4EB] text-xs font-bold text-[#1E120D]/70 hover:bg-[#FAF6F8]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingUser}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#8E1057] hover:bg-[#750D48] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {isSavingUser
                      ? 'Salvando...'
                      : editingUser
                        ? 'Salvar Autorizações'
                        : 'Cadastrar e Gerar QR Code'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL QR CODE & LINK DE CONVITE */}
      {qrModalUser && (
        <div className="fixed inset-0 bg-[#1E120D]/70 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-[#F0E4EB] overflow-hidden">
            <div className="p-5 border-b border-[#F0E4EB] flex items-center justify-between bg-[#FAF6F8]">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E1057]">
                  Acesso Exclusivo por QR Code & Link
                </p>
                <h3 className="text-base font-extrabold text-[#1E120D]">
                  QR Code & Link — {qrModalUser.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setQrModalUser(null);
                  setActiveInvite(null);
                }}
                className="p-2 rounded-lg text-[#1E120D]/50 hover:text-[#1E120D]"
                aria-label="Fechar modal QR Code"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF6F8] border border-[#F0E4EB]">
                <div>
                  <span className="font-bold text-[#1E120D]">Validade do link:</span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={inviteValidityHours}
                    onChange={(e) => setInviteValidityHours(Number(e.target.value))}
                    className="min-h-[38px] bg-white border border-[#F0E4EB] rounded-lg px-2.5 text-xs font-semibold"
                  >
                    {EXPIRATION_OPTIONS.map((opt) => (
                      <option key={opt.hours} value={opt.hours}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleGenerateFreshInvite(true)}
                    disabled={isGeneratingInvite}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#8E1057] hover:bg-[#750D48] text-white font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{isGeneratingInvite ? 'Gerando...' : 'Gerar Novo'}</span>
                  </button>
                </div>
              </div>

              {isGeneratingInvite ? (
                <div className="py-10 text-center text-[#1E120D]/60">Gerando QR Code seguro...</div>
              ) : activeInvite ? (
                <div className="space-y-4">
                  <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-[#FAF6F8] border border-[#F0E4EB]">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR Code de acesso para ${qrModalUser.name}`}
                        className="w-52 h-52 rounded-xl bg-white p-2 border border-[#F0E4EB]"
                      />
                    ) : (
                      <div className="w-52 h-52 flex items-center justify-center text-[#1E120D]/40">
                        Carregando QR Code...
                      </div>
                    )}
                    <p className="text-[11px] text-[#1E120D]/65 mt-2 text-center tabular-nums">
                      {activeInvite.neverExpires || !activeInvite.expiresAt ? (
                        <strong>Acesso Permanente (válido até revogar)</strong>
                      ) : (
                        <>
                          Válido até{' '}
                          <strong>{new Date(activeInvite.expiresAt).toLocaleString('pt-BR')}</strong>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-[#FAF6F8] border border-[#F0E4EB] space-y-1.5">
                    <div className="font-bold text-[#8E1057] flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Link Direto de Acesso (sem e-mail)</span>
                    </div>
                    <div className="font-mono text-[11px] text-[#1E120D] break-all">
                      {activeInvite.url}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => copyToClipboard(activeInvite.url, 'Link de acesso')}
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-[#8E1057] hover:bg-[#750D48] text-white font-bold flex items-center justify-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Link</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadQrImage(
                          qrDataUrl,
                          `qrcode-${qrModalUser.login || qrModalUser.id}.png`
                        )
                      }
                      className="min-h-[42px] px-3 py-2 rounded-xl border border-[#D65F95]/50 text-[#8E1057] font-bold flex items-center justify-center gap-1.5 hover:bg-[#FAF6F8]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Baixar QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await revokeUserInvite(activeInvite.id);
                        setActiveInvite(null);
                      }}
                      className="min-h-[42px] px-3 py-2 rounded-xl border border-rose-200 text-rose-700 font-bold flex items-center justify-center gap-1.5 hover:bg-rose-50"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Revogar</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center text-[#1E120D]/60">
                  Clique em "Gerar Novo" para criar um QR Code e link de acesso.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR EXCLUSÃO DE USUÁRIO */}
      {deletingUser && (
        <div className="fixed inset-0 bg-[#1E120D]/70 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#F0E4EB] space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-100 text-rose-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#1E120D]">Excluir Usuário</h3>
                <p className="text-xs text-[#1E120D]/70 mt-1">
                  Tem certeza de que deseja excluir <strong>{deletingUser.name}</strong> (
                  {deletingUser.role})? Todos os links e QR Codes vinculados também serão removidos.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#F0E4EB] text-xs font-bold text-[#1E120D]/70 hover:bg-[#FAF6F8]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteManagedUser(deletingUser.id);
                  setDeletingUser(null);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
