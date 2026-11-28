import type {
  Farm,
  UserPermissionKey,
  UserPermissions,
  UserProfile,
  UserRole,
} from '../types/index.ts';

export type PermissionCategory =
  | 'Geral & Financeiro'
  | 'Atividades de Plasticultura'
  | 'Ações em Registros'
  | 'Estoque & Campo'
  | 'Áreas Cobertas & Importação'
  | 'Cadastros Gerais'
  | 'Relatórios & Segurança';

export interface PermissionDefinition {
  key: UserPermissionKey;
  label: string;
  description: string;
  module: string;
  category: PermissionCategory;
  adminOnly?: boolean;
}

export const PERMISSION_CATEGORIES: PermissionCategory[] = [
  'Geral & Financeiro',
  'Atividades de Plasticultura',
  'Ações em Registros',
  'Estoque & Campo',
  'Áreas Cobertas & Importação',
  'Cadastros Gerais',
  'Relatórios & Segurança',
];

export const PERMISSION_DEFINITIONS: PermissionDefinition[] = [
  {
    key: 'view_info',
    label: 'Visualizar painéis e informações',
    description: 'Consultar dashboard, estoque, instalações e históricos das fazendas liberadas.',
    module: 'Geral',
    category: 'Geral & Financeiro',
  },
  {
    key: 'view_financial_values',
    label: 'Visualizar valores financeiros (R$)',
    description: 'Exibir custos por metro, valor por hectare (R$/ha), economias e prejuízos.',
    module: 'Financeiro',
    category: 'Geral & Financeiro',
  },
  {
    key: 'access_plasticulture_activities',
    label: 'Acessar aba Atividades de Plasticultura',
    description: 'Visualizar a aba Atividades de Plasticultura e acompanhar as tarefas lançadas.',
    module: 'Atividades Plasticultura',
    category: 'Atividades de Plasticultura',
  },
  {
    key: 'create_plasticulture_activities',
    label: 'Registrar "Nova Atividade" (Plasticultura)',
    description: 'Exibir o botão "Nova Atividade" (e "Gerar Atividade") para cadastrar novas atividades na aba.',
    module: 'Atividades Plasticultura',
    category: 'Atividades de Plasticultura',
  },
  {
    key: 'manage_plasticulture_activities',
    label: 'Alterar status e gerenciar atividades',
    description: 'Mudar status (Programada, Em andamento, Finalizada), editar ou excluir tarefas (conforme ações em registros).',
    module: 'Atividades Plasticultura',
    category: 'Atividades de Plasticultura',
  },
  {
    key: 'view_plasticulture_spreadsheet',
    label: 'Visualizar "Planilha Original (Parreiral 2027)"',
    description: 'Exibir a sub-aba Planilha Original (239 linhas) dentro de Atividades de Plasticultura.',
    module: 'Atividades Plasticultura',
    category: 'Atividades de Plasticultura',
  },
  {
    key: 'access_plasticulture_catalog',
    label: 'Exibir "Cadastros & Vínculos" (Atividades)',
    description: 'Mostrar o botão "Cadastros & Vínculos" na aba Atividades de Plasticultura e liberar seu acesso.',
    module: 'Atividades Plasticultura',
    category: 'Atividades de Plasticultura',
  },
  {
    key: 'export_plasticulture_csv',
    label: 'Exibir "Exportar CSV" (Atividades)',
    description: 'Mostrar o botão "Exportar CSV" dentro da aba Atividades de Plasticultura.',
    module: 'Atividades Plasticultura',
    category: 'Atividades de Plasticultura',
  },
  {
    key: 'create_records',
    label: 'Cadastrar novos registros gerais',
    description: 'Criar novos lançamentos operacionais nos demais módulos liberados.',
    module: 'Operacional',
    category: 'Ações em Registros',
  },
  {
    key: 'edit_records',
    label: 'Editar registros existentes',
    description: 'Alterar dados já lançados, editar atividades e observações.',
    module: 'Operacional',
    category: 'Ações em Registros',
  },
  {
    key: 'delete_records',
    label: 'Excluir registros',
    description: 'Remover atividades, tipos de serviço e itens de cadastro.',
    module: 'Operacional',
    category: 'Ações em Registros',
  },
  {
    key: 'manage_stock',
    label: 'Movimentar almoxarifado / estoque',
    description: 'Registrar entradas, baixas avulsas e transferências de plástico entre fazendas.',
    module: 'Estoque',
    category: 'Estoque & Campo',
  },
  {
    key: 'manage_installations',
    label: 'Registrar instalações e trocas',
    description: 'Lançar novas coberturas de plástico e substituições nas parcelas.',
    module: 'Instalações',
    category: 'Estoque & Campo',
  },
  {
    key: 'manage_removals',
    label: 'Registrar retiradas e reuso',
    description: 'Lançar retiradas em campo, reaproveitamento de lotes e descartes.',
    module: 'Retiradas',
    category: 'Estoque & Campo',
  },
  {
    key: 'access_covered_areas',
    label: 'Acessar áreas cobertas & Serroplast',
    description: 'Consultar áreas com plasticultura, estrutura física e histórico Serroplast.',
    module: 'Áreas Cobertas',
    category: 'Áreas Cobertas & Importação',
  },
  {
    key: 'confirm_covered_areas',
    label: 'Confirmar cobertura, estrutura e R$/ha',
    description: 'Alterar confirmações de plástico/estrutura das parcelas e ajustar valor R$/ha.',
    module: 'Áreas Cobertas',
    category: 'Áreas Cobertas & Importação',
  },
  {
    key: 'import_official_data',
    label: 'Importar PDFs / planilhas oficiais',
    description: 'Executar importação em lote de dados oficiais e registros Serroplast.',
    module: 'Importação',
    category: 'Áreas Cobertas & Importação',
  },
  {
    key: 'access_catalogs',
    label: 'Visualizar fazendas, parcelas e plásticos',
    description: 'Acessar Fazendas & Parcelas e Catálogo de Plásticos.',
    module: 'Cadastros',
    category: 'Cadastros Gerais',
  },
  {
    key: 'manage_catalogs',
    label: 'Editar fazendas, parcelas e plásticos',
    description: 'Criar e editar fazendas, setores, parcelas, materiais plásticos e itens auxiliares.',
    module: 'Cadastros',
    category: 'Cadastros Gerais',
  },
  {
    key: 'access_reports',
    label: 'Visualizar relatórios consolidados',
    description: 'Acessar a central de relatórios operacionais e comparativos.',
    module: 'Relatórios',
    category: 'Relatórios & Segurança',
  },
  {
    key: 'export_reports',
    label: 'Exportar Excel, PDF e backups',
    description: 'Baixar planilhas Excel (.xlsx), PDFs, imprimir relatórios e gerar backup JSON.',
    module: 'Relatórios',
    category: 'Relatórios & Segurança',
  },
  {
    key: 'access_audit_logs',
    label: 'Acessar trilha de auditoria',
    description: 'Consultar histórico completo de ações e logs de segurança do sistema.',
    module: 'Auditoria',
    category: 'Relatórios & Segurança',
  },
  {
    key: 'access_user_management',
    label: 'Acessar gestão de usuários',
    description: 'Gerenciar usuários, autorizações personalizadas, QR Codes e links (exclusivo Administrador).',
    module: 'Segurança',
    category: 'Relatórios & Segurança',
    adminOnly: true,
  },
];

export const ALL_PERMISSION_KEYS: UserPermissionKey[] = PERMISSION_DEFINITIONS.map((d) => d.key);

export interface PermissionPreset {
  id: string;
  label: string;
  description: string;
  role: UserRole;
  permissions: UserPermissions;
}

export function getDefaultPermissionsForRole(role: UserRole): UserPermissions {
  if (role === 'Administrador') {
    return {
      view_info: true,
      view_financial_values: true,
      create_records: true,
      edit_records: true,
      delete_records: true,
      manage_stock: true,
      manage_installations: true,
      manage_removals: true,
      access_covered_areas: true,
      confirm_covered_areas: true,
      import_official_data: true,
      access_plasticulture_activities: true,
      create_plasticulture_activities: true,
      manage_plasticulture_activities: true,
      view_plasticulture_spreadsheet: true,
      access_plasticulture_catalog: true,
      export_plasticulture_csv: true,
      access_catalogs: true,
      manage_catalogs: true,
      access_reports: true,
      export_reports: true,
      access_audit_logs: true,
      access_user_management: true,
    };
  }
  if (role === 'Gestor') {
    return {
      view_info: true,
      view_financial_values: true,
      create_records: true,
      edit_records: true,
      delete_records: false,
      manage_stock: true,
      manage_installations: true,
      manage_removals: true,
      access_covered_areas: true,
      confirm_covered_areas: true,
      import_official_data: true,
      access_plasticulture_activities: true,
      create_plasticulture_activities: true,
      manage_plasticulture_activities: true,
      view_plasticulture_spreadsheet: true,
      access_plasticulture_catalog: true,
      export_plasticulture_csv: true,
      access_catalogs: true,
      manage_catalogs: true,
      access_reports: true,
      export_reports: true,
      access_audit_logs: true,
      access_user_management: false,
    };
  }
  return {
    view_info: true,
    view_financial_values: false,
    create_records: true,
    edit_records: false,
    delete_records: false,
    manage_stock: false,
    manage_installations: true,
    manage_removals: true,
    access_covered_areas: true,
    confirm_covered_areas: false,
    import_official_data: false,
    access_plasticulture_activities: true,
    create_plasticulture_activities: true,
    manage_plasticulture_activities: true,
    view_plasticulture_spreadsheet: false,
    access_plasticulture_catalog: false,
    export_plasticulture_csv: false,
    access_catalogs: false,
    manage_catalogs: false,
    access_reports: false,
    export_reports: false,
    access_audit_logs: false,
    access_user_management: false,
  };
}

export const PERMISSION_PRESETS: PermissionPreset[] = [
  {
    id: 'plasticultura_atividades_criar',
    label: 'Somente Atividades (Pode Criar Nova)',
    description: 'Acessa apenas Atividades de Plasticultura e registra novas atividades, sem Planilha Original, Cadastros & Vínculos ou Exportar CSV.',
    role: 'Operador',
    permissions: {
      view_info: false,
      view_financial_values: false,
      create_records: true,
      edit_records: false,
      delete_records: false,
      manage_stock: false,
      manage_installations: false,
      manage_removals: false,
      access_covered_areas: false,
      confirm_covered_areas: false,
      import_official_data: false,
      access_plasticulture_activities: true,
      create_plasticulture_activities: true,
      manage_plasticulture_activities: true,
      view_plasticulture_spreadsheet: false,
      access_plasticulture_catalog: false,
      export_plasticulture_csv: false,
      access_catalogs: false,
      manage_catalogs: false,
      access_reports: false,
      export_reports: false,
      access_audit_logs: false,
      access_user_management: false,
    },
  },
  {
    id: 'plasticultura_atividades_consulta',
    label: 'Somente Atividades (Sem Nova Atividade)',
    description: 'Acessa apenas Atividades de Plasticultura para acompanhar e atualizar status, sem criar Nova Atividade, sem Planilha Original, Cadastros & Vínculos ou CSV.',
    role: 'Operador',
    permissions: {
      view_info: false,
      view_financial_values: false,
      create_records: false,
      edit_records: false,
      delete_records: false,
      manage_stock: false,
      manage_installations: false,
      manage_removals: false,
      access_covered_areas: false,
      confirm_covered_areas: false,
      import_official_data: false,
      access_plasticulture_activities: true,
      create_plasticulture_activities: false,
      manage_plasticulture_activities: true,
      view_plasticulture_spreadsheet: false,
      access_plasticulture_catalog: false,
      export_plasticulture_csv: false,
      access_catalogs: false,
      manage_catalogs: false,
      access_reports: false,
      export_reports: false,
      access_audit_logs: false,
      access_user_management: false,
    },
  },
  {
    id: 'campo',
    label: 'Operador de Campo',
    description: 'Instalações, retiradas e atividades de campo, sem dados financeiros, Planilha Original ou exclusões.',
    role: 'Operador',
    permissions: getDefaultPermissionsForRole('Operador'),
  },
  {
    id: 'conferente',
    label: 'Conferente de Áreas',
    description: 'Focado em áreas cobertas, estrutura física, Serroplast e confirmação de parcelas.',
    role: 'Operador',
    permissions: {
      ...getDefaultPermissionsForRole('Operador'),
      edit_records: true,
      manage_installations: false,
      manage_removals: false,
      access_covered_areas: true,
      confirm_covered_areas: true,
      access_catalogs: true,
      access_reports: true,
    },
  },
  {
    id: 'estoque',
    label: 'Almoxarife / Estoque',
    description: 'Gestão completa de estoque, entradas, transferências e catálogo de plásticos.',
    role: 'Gestor',
    permissions: {
      ...getDefaultPermissionsForRole('Operador'),
      view_financial_values: true,
      edit_records: true,
      manage_stock: true,
      manage_installations: true,
      manage_removals: true,
      access_catalogs: true,
      manage_catalogs: true,
      access_reports: true,
      export_reports: true,
    },
  },
  {
    id: 'gestor',
    label: 'Gestor Completo',
    description: 'Acesso gerencial completo às fazendas vinculadas, relatórios e importação.',
    role: 'Gestor',
    permissions: getDefaultPermissionsForRole('Gestor'),
  },
  {
    id: 'admin',
    label: 'Administrador Total',
    description: 'Controle irrestrito do sistema, usuários, QR Codes e segurança.',
    role: 'Administrador',
    permissions: getDefaultPermissionsForRole('Administrador'),
  },
];

export function normalizePermissions(
  role: UserRole,
  partial?: Partial<UserPermissions> | null
): UserPermissions {
  const defaults = getDefaultPermissionsForRole(role);
  const p = partial || {};
  const boolOr = (key: UserPermissionKey, fallback: boolean): boolean =>
    typeof p[key] === 'boolean' ? Boolean(p[key]) : fallback;

  const baseCreate = boolOr('create_records', defaults.create_records);
  const baseEdit = boolOr('edit_records', defaults.edit_records);
  const baseCovered = boolOr('access_covered_areas', defaults.access_covered_areas);
  const baseCatalogs = boolOr('access_catalogs', defaults.access_catalogs);
  const basePlastAct = boolOr('access_plasticulture_activities', defaults.access_plasticulture_activities);
  const baseManagePlastAct = boolOr(
    'manage_plasticulture_activities',
    typeof p.access_plasticulture_activities === 'boolean'
      ? basePlastAct && (baseCreate || baseEdit)
      : defaults.manage_plasticulture_activities
  );
  const baseReports = boolOr('access_reports', defaults.access_reports);
  const baseExportReports = boolOr(
    'export_reports',
    typeof p.access_reports === 'boolean' ? baseReports : defaults.export_reports
  );

  return {
    view_info: boolOr('view_info', defaults.view_info),
    view_financial_values: boolOr('view_financial_values', defaults.view_financial_values),
    create_records: baseCreate,
    edit_records: baseEdit,
    delete_records: boolOr('delete_records', defaults.delete_records),
    manage_stock: boolOr(
      'manage_stock',
      typeof p.create_records === 'boolean' ? baseCreate || baseEdit : defaults.manage_stock
    ),
    manage_installations: boolOr(
      'manage_installations',
      typeof p.create_records === 'boolean' ? baseCreate : defaults.manage_installations
    ),
    manage_removals: boolOr(
      'manage_removals',
      typeof p.create_records === 'boolean' ? baseCreate : defaults.manage_removals
    ),
    access_covered_areas: baseCovered,
    confirm_covered_areas: boolOr(
      'confirm_covered_areas',
      typeof p.edit_records === 'boolean' ? baseCovered && baseEdit : defaults.confirm_covered_areas
    ),
    import_official_data: boolOr(
      'import_official_data',
      typeof p.access_catalogs === 'boolean' ? baseCatalogs && baseCreate : defaults.import_official_data
    ),
    access_plasticulture_activities: basePlastAct,
    create_plasticulture_activities: boolOr(
      'create_plasticulture_activities',
      typeof p.manage_plasticulture_activities === 'boolean' || typeof p.create_records === 'boolean'
        ? basePlastAct && baseCreate
        : defaults.create_plasticulture_activities
    ),
    manage_plasticulture_activities: baseManagePlastAct,
    view_plasticulture_spreadsheet: boolOr(
      'view_plasticulture_spreadsheet',
      defaults.view_plasticulture_spreadsheet
    ),
    access_plasticulture_catalog: boolOr(
      'access_plasticulture_catalog',
      typeof p.access_catalogs === 'boolean' ? baseCatalogs : defaults.access_plasticulture_catalog
    ),
    export_plasticulture_csv: boolOr(
      'export_plasticulture_csv',
      typeof p.export_reports === 'boolean' ? baseExportReports : defaults.export_plasticulture_csv
    ),
    access_catalogs: baseCatalogs,
    manage_catalogs: boolOr(
      'manage_catalogs',
      typeof p.access_catalogs === 'boolean'
        ? baseCatalogs && (baseCreate || baseEdit)
        : defaults.manage_catalogs
    ),
    access_reports: baseReports,
    export_reports: baseExportReports,
    access_audit_logs: boolOr('access_audit_logs', defaults.access_audit_logs),
    access_user_management:
      role === 'Administrador'
        ? boolOr('access_user_management', true)
        : false,
  };
}

export function userHasPermission(user: UserProfile | null | undefined, key: UserPermissionKey): boolean {
  if (!user || user.status !== 'Ativo') return false;
  if (key === 'access_user_management') {
    return user.role === 'Administrador' && Boolean(user.permissions?.access_user_management ?? true);
  }
  if (user.role === 'Administrador') {
    if (!user.permissions) return true;
    return typeof user.permissions[key] === 'boolean' ? user.permissions[key] : true;
  }
  const normalized = normalizePermissions(user.role, user.permissions);
  return Boolean(normalized[key]);
}

export function resolveAllowedFarmIds(user: UserProfile | null | undefined, allFarms?: Farm[]): string[] | null {
  if (!user) return null;
  if (Array.isArray(user.allowedFarmIds) && user.allowedFarmIds.length > 0) {
    if (allFarms && allFarms.length > 0 && user.allowedFarmIds.length >= allFarms.length) {
      return null; // All farms selected -> global access
    }
    return Array.from(new Set(user.allowedFarmIds));
  }
  if (!user.farmScope || user.farmScope === 'ALL') {
    return null;
  }
  if (user.farmScope === 'CUSTOM') {
    return [];
  }
  return [user.farmScope];
}

export function userCanAccessFarm(user: UserProfile | null | undefined, farmId: string): boolean {
  const allowed = resolveAllowedFarmIds(user);
  if (allowed === null) return true;
  return allowed.includes(farmId);
}

export function formatFarmScopeSummary(
  user: Pick<UserProfile, 'farmScope' | 'allowedFarmIds' | 'farmAssigned'>,
  allFarms: Farm[]
): string {
  const ids = Array.isArray(user.allowedFarmIds) && user.allowedFarmIds.length > 0
    ? user.allowedFarmIds
    : user.farmScope && user.farmScope !== 'ALL' && user.farmScope !== 'CUSTOM'
      ? [user.farmScope]
      : [];

  if (user.farmScope === 'ALL' || ids.length === 0 || (allFarms.length > 0 && ids.length >= allFarms.length)) {
    return 'Todas as Fazendas';
  }
  const names = ids.map((id) => allFarms.find((f) => f.id === id)?.name || id);
  return names.join(', ');
}
