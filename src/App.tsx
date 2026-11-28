/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/layout/Header';
import { Sidebar, ActiveTab } from './components/layout/Sidebar';
import { GlobalFilterBar } from './components/layout/GlobalFilterBar';
import { ToastContainer } from './components/common/ToastContainer';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { LoginView } from './components/auth/LoginView';
import { DashboardView } from './components/dashboard/DashboardView';
import { FarmsHierarchyView } from './components/farms/FarmsHierarchyView';
import { OfficialDataImportView } from './components/import/OfficialDataImportView';
import { PlasticsCatalogView } from './components/plastics/PlasticsCatalogView';
import { StockControlView } from './components/stock/StockControlView';
import { InstallationView } from './components/installation/InstallationView';
import { RemovalView } from './components/removal/RemovalView';
import { ReportsView } from './components/reports/ReportsView';
import { AuditSecurityView } from './components/audit/AuditSecurityView';
import { SerroplastHistoryView } from './components/serroplast/SerroplastHistoryView';
import { ActivitiesView } from './components/activities/ActivitiesView';
import { PlasticultureActivitiesView } from './components/activities/PlasticultureActivitiesView';
import { PlasticultureCatalogView } from './components/activities/PlasticultureCatalogView';
import { UserManagementView } from './components/users/UserManagementView';
import { AlertTriangle, Check, Copy, Download, Link2, Lock, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';

const MainContent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAlertsModalOpen, setIsAlertsModalOpen] = useState(false);
  const [bootstrapQrUrl, setBootstrapQrUrl] = useState<string>('');
  const {
    isAuthenticated,
    isAuthLoading,
    isAdmin,
    hasPermission,
    kpis,
    bootstrapAccessLink,
    clearBootstrapAccessLink,
    showToast
  } = useApp();

  useEffect(() => {
    if (!bootstrapAccessLink?.url) {
      setBootstrapQrUrl('');
      return;
    }
    QRCode.toDataURL(bootstrapAccessLink.url, {
      width: 300,
      margin: 2,
      color: { dark: '#4A072E', light: '#FFFFFF' },
    })
      .then(setBootstrapQrUrl)
      .catch(() => setBootstrapQrUrl(''));
  }, [bootstrapAccessLink]);

  const canAccessTab = useMemo(() => {
    const map: Record<ActiveTab, boolean> = {
      dashboard: hasPermission('view_info'),
      activities: hasPermission('view_info'),
      'plasticulture-activities': hasPermission('access_plasticulture_activities'),
      'plasticulture-catalog': hasPermission('access_plasticulture_catalog'),
      serroplast: hasPermission('access_covered_areas'),
      farms: hasPermission('access_catalogs'),
      import: hasPermission('import_official_data'),
      plastics: hasPermission('access_catalogs'),
      stock: hasPermission('view_info') || hasPermission('manage_stock'),
      installation: hasPermission('view_info') || hasPermission('manage_installations'),
      removal: hasPermission('view_info') || hasPermission('manage_removals'),
      reports: hasPermission('access_reports'),
      users: isAdmin && hasPermission('access_user_management'),
      audit: hasPermission('access_audit_logs'),
    };
    return map;
  }, [hasPermission, isAdmin]);

  // Se o usuário autenticado não tiver acesso à aba atual, redireciona para a primeira aba autorizada
  useEffect(() => {
    if (!isAuthenticated) return;
    if (!canAccessTab[activeTab]) {
      const order: ActiveTab[] = [
        'dashboard',
        'plasticulture-activities',
        'activities',
        'serroplast',
        'reports',
        'farms',
        'plasticulture-catalog',
        'stock',
        'installation',
        'removal',
        'audit',
        'users',
      ];
      const firstAllowed = order.find(t => canAccessTab[t]);
      if (firstAllowed) setActiveTab(firstAllowed);
    }
  }, [isAuthenticated, activeTab, canAccessTab]);

  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-[#FAF6F8] flex flex-col items-center justify-center p-6 text-[#1E120D]">
        <div className="w-10 h-10 border-4 border-[#F0E4EB] border-t-[#8E1057] rounded-full animate-spin mb-3" />
        <p className="text-sm font-bold text-[#8E1057]">Carregando Plasticultura Fazendas...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <ToastContainer />
        <OfflineIndicator />
        <LoginView />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF6F8] flex flex-col antialiased text-[#1E120D]">
      {/* Camada de Notificações Toast & Offline */}
      <ToastContainer />
      <OfflineIndicator />

      {/* Cabeçalho Superior */}
      <Header 
        onToggleSidebar={() => setIsSidebarOpen(prev => !prev)} 
        onOpenAlerts={() => setIsAlertsModalOpen(true)}
      />

      <div className="flex flex-1">
        {/* Menu Lateral */}
        <Sidebar 
          activeTab={activeTab} 
          setActiveTab={setActiveTab}
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
        />

        {/* Área de Conteúdo Principal */}
        <main className="flex-1 lg:pl-72 p-4 sm:p-6 max-w-7xl mx-auto w-full">
          {/* Barra de Filtros Operacionais */}
          {activeTab !== 'users' && (
            <div className="no-print">
              <GlobalFilterBar />
            </div>
          )}

          {/* Módulos protegidos por permissão */}
          <div className="transition-all duration-200">
            {!canAccessTab[activeTab] ? (
              <div className="bg-white border border-[#F0E4EB] rounded-2xl p-8 text-center space-y-2 shadow-xs">
                <Lock className="w-9 h-9 text-[#8E1057] mx-auto" />
                <h2 className="text-base font-extrabold text-[#1E120D]">Módulo não autorizado</h2>
                <p className="text-xs text-[#1E120D]/65">
                  Seu perfil não possui permissão para acessar esta funcionalidade. Solicite ao administrador caso precise de liberação.
                </p>
              </div>
            ) : (
              <>
                {activeTab === 'dashboard' && (
                  <DashboardView 
                    onNavigate={(tab) => setActiveTab(tab)} 
                    onOpenStockModal={() => setActiveTab('stock')}
                  />
                )}
                {activeTab === 'activities' && <ActivitiesView />}
                {activeTab === 'plasticulture-activities' && (
                  <PlasticultureActivitiesView onOpenCatalog={() => setActiveTab('plasticulture-catalog')} />
                )}
                {activeTab === 'plasticulture-catalog' && (
                  <PlasticultureCatalogView onNavigateToActivities={() => setActiveTab('plasticulture-activities')} />
                )}
                {activeTab === 'serroplast' && <SerroplastHistoryView />}
                {activeTab === 'farms' && <FarmsHierarchyView />}
                {activeTab === 'import' && <OfficialDataImportView />}
                {activeTab === 'plastics' && <PlasticsCatalogView />}
                {activeTab === 'stock' && <StockControlView />}
                {activeTab === 'installation' && (
                  <InstallationView onNavigateToRemoval={() => setActiveTab('removal')} />
                )}
                {activeTab === 'removal' && <RemovalView />}
                {activeTab === 'reports' && <ReportsView />}
                {activeTab === 'users' && <UserManagementView />}
                {activeTab === 'audit' && <AuditSecurityView />}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Modal de Alertas de Estoque Baixo */}
      {isAlertsModalOpen && (
        <div className="fixed inset-0 bg-[#1E120D]/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#F0E4EB] animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0E4EB]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-[#1E120D] text-base">
                  Alertas de Estoque Crítico ({kpis.lowStockAlertsCount})
                </h3>
              </div>
              <button 
                onClick={() => setIsAlertsModalOpen(false)}
                className="text-[#1E120D]/40 hover:text-[#1E120D] p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-3 max-h-[60vh] overflow-y-auto">
              {kpis.lowStockItems.length === 0 ? (
                <p className="text-xs text-[#1E120D]/60 text-center py-4">
                  Não existem alertas de estoque baixo no momento.
                </p>
              ) : (
                kpis.lowStockItems.map(({ stock: item, plastic, farm }) => (
                  <div key={item.id} className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold text-[#1E120D]">
                      <span>{plastic.name}</span>
                      <span className="text-amber-800 font-black tabular-nums">{item.metersAvailable.toLocaleString('pt-BR')} m</span>
                    </div>
                    <div className="text-[11px] text-[#1E120D]/70 flex items-center justify-between">
                      <span>Fazenda: <strong>{farm.name}</strong> • Lote: <span className="font-mono">{item.batchNumber}</span></span>
                      <span className="tabular-nums">Mínimo: {plastic.minStockAlertMeters.toLocaleString('pt-BR')}m</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-[#F0E4EB] flex justify-end">
              <button
                onClick={() => {
                  setIsAlertsModalOpen(false);
                  setActiveTab('stock');
                }}
                className="px-4 py-2 bg-[#8E1057] hover:bg-[#750D48] text-white font-bold text-xs rounded-xl transition shadow-xs"
              >
                Ir para Controle de Estoque
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Boas-Vindas com QR Code & Link Exclusivo da Administradora */}
      {bootstrapAccessLink && (
        <div className="fixed inset-0 bg-[#1E120D]/75 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-[#F0E4EB] overflow-hidden">
            <div className="p-5 border-b border-[#F0E4EB] flex items-center justify-between bg-gradient-to-r from-[#4A072E] to-[#8E1057] text-white">
              <div className="flex items-center gap-2.5">
                <QrCode className="w-5 h-5 text-pink-200 shrink-0" />
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-pink-200">
                    Acesso de Administradora Ativado
                  </p>
                  <h3 className="text-base font-extrabold text-white">
                    Seu QR Code & Link Exclusivo
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={clearBootstrapAccessLink}
                className="p-1.5 rounded-lg text-white/70 hover:text-white"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-[#1E120D]/75 leading-relaxed">
                Guarde este <strong>QR Code</strong> ou <strong>Link de acesso</strong>. Ele permite entrar diretamente como Administradora sem usar e-mail ou senha (também disponível a qualquer momento em <strong>Usuários e Acessos</strong>).
              </p>

              <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-[#FAF6F8] border border-[#F0E4EB]">
                {bootstrapQrUrl ? (
                  <img
                    src={bootstrapQrUrl}
                    alt="QR Code da Administradora"
                    className="w-48 h-48 rounded-xl bg-white p-2 border border-[#F0E4EB]"
                  />
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center text-[#1E120D]/40">
                    Gerando QR Code...
                  </div>
                )}
                <span className="text-[11px] font-bold text-[#8E1057] mt-2">
                  Acesso Permanente (válido até revogar)
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF6F8] border border-[#F0E4EB] space-y-1">
                <div className="font-bold text-[#8E1057] flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Seu Link de Administradora</span>
                </div>
                <div className="font-mono text-[11px] text-[#1E120D] break-all">
                  {bootstrapAccessLink.url}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(bootstrapAccessLink.url);
                      showToast('success', 'Link copiado', 'Seu link de Administradora foi copiado.');
                    } catch {
                      showToast('info', 'Link disponível', bootstrapAccessLink.url);
                    }
                  }}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-[#8E1057] hover:bg-[#750D48] text-white font-bold flex items-center justify-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Meu Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!bootstrapQrUrl) return;
                    const link = document.createElement('a');
                    link.href = bootstrapQrUrl;
                    link.download = 'qrcode-administradora.png';
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                  }}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-[#D65F95]/50 text-[#8E1057] font-bold flex items-center justify-center gap-1.5 hover:bg-[#FAF6F8]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar QR Code</span>
                </button>
              </div>

              <button
                type="button"
                onClick={clearBootstrapAccessLink}
                className="w-full min-h-[44px] rounded-xl bg-[#1E120D] hover:bg-stone-800 text-white font-bold flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>Entendido, Continuar para o Sistema</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainContent />
      </AppProvider>
    </ErrorBoundary>
  );
}
