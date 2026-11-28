import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Laptop,
  Link2,
  LogIn,
  QrCode,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ElCirueloLogo } from '../common/ElCirueloLogo';
import { PWAInstallButton } from '../common/PWAInstallButton';

export const LoginView: React.FC = () => {
  const {
    needsAdminBootstrap,
    bootstrapAdminName,
    loginWithAccessLink,
    bootstrapAdminAccount,
  } = useApp();

  const [urlToken, setUrlToken] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return params.get('invite')?.trim() || params.get('acesso')?.trim() || '';
  });
  const [linkLoading, setLinkLoading] = useState<boolean>(Boolean(urlToken));
  const [linkError, setLinkError] = useState<string>('');

  // First-run Admin bootstrap state (name only — no email or password)
  const [adminName, setAdminName] = useState<string>(bootstrapAdminName);

  // Manual link/code paste state
  const [pastedLink, setPastedLink] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    setAdminName(bootstrapAdminName);
  }, [bootstrapAdminName]);

  const clearTokenFromUrl = () => {
    setUrlToken('');
    setLinkError('');
    setLinkLoading(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('invite');
      url.searchParams.delete('acesso');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  };

  // Automatic direct access whenever opened via QR Code or Access Link (?invite= or ?acesso=)
  useEffect(() => {
    if (!urlToken) {
      setLinkLoading(false);
      return;
    }

    let active = true;
    const authenticateByUrl = async () => {
      setLinkLoading(true);
      setLinkError('');
      const res = await loginWithAccessLink(urlToken);
      if (!active) return;
      if (res.success) {
        clearTokenFromUrl();
      } else {
        setLinkError(res.message || 'Não foi possível validar este QR Code ou Link.');
        setLinkLoading(false);
      }
    };
    authenticateByUrl();
    return () => {
      active = false;
    };
  }, [urlToken, loginWithAccessLink]);

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (adminName.trim().length < 2) {
      setErrorMsg('Informe o nome da administradora (mínimo 2 caracteres).');
      return;
    }
    setSubmitting(true);
    const res = await bootstrapAdminAccount(adminName.trim());
    setSubmitting(false);
    if (!res.success) {
      setErrorMsg(res.message || 'Erro ao ativar acesso de administradora.');
    }
  };

  const handlePastedLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!pastedLink.trim()) {
      setErrorMsg('Cole o link de acesso ou o código do seu QR Code.');
      return;
    }
    setSubmitting(true);
    const res = await loginWithAccessLink(pastedLink);
    setSubmitting(false);
    if (!res.success) {
      setErrorMsg(res.message || 'Link ou código de acesso inválido, revogado ou expirado.');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6F8] flex flex-col justify-center p-4 sm:p-6 lg:p-10 text-[#1E120D]">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden shadow-2xl border border-[#F0E4EB] bg-white items-stretch">
        {/* Left Brand & Platform Overview */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#4A072E] via-[#5A0A37] to-[#8E1057] text-white p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <ElCirueloLogo variant="dark" size="lg" />
            <div className="mt-6">
              <p className="text-[11px] font-bold uppercase tracking-widest text-pink-200/90">
                Acesso Exclusivo por QR Code ou Link
              </p>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white mt-1">
                PLASTICULTURA FAZENDAS
              </h1>
              <p className="text-xs sm:text-sm text-pink-100/85 mt-3 leading-relaxed">
                Plataforma oficial El Ciruelo para gestão de áreas cobertas, estruturas, estoque de filmes agrícolas e atividades operacionais das fazendas.
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[#D65F95]/30 space-y-3 text-xs text-pink-100/90">
            <div className="flex items-start gap-2.5">
              <QrCode className="w-4 h-4 text-[#D65F95] shrink-0 mt-0.5" />
              <span>Entrada direta por QR Code ou Link individual, sem e-mail e sem senha.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#D65F95] shrink-0 mt-0.5" />
              <span>Permissões individuais por usuário, perfil e fazenda vinculada.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Smartphone className="w-4 h-4 text-[#D65F95] shrink-0 mt-0.5" />
              <span>Escaneie pela câmera do Android ou iPhone para entrar instantaneamente.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Laptop className="w-4 h-4 text-[#D65F95] shrink-0 mt-0.5" />
              <span>Instalável como aplicativo no celular ou notebook.</span>
            </div>
          </div>
        </div>

        {/* Right Access Panel */}
        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center bg-white">
          {urlToken ? (
            linkLoading ? (
              <div className="py-12 text-center space-y-3">
                <div className="w-10 h-10 border-4 border-[#F0E4EB] border-t-[#8E1057] rounded-full animate-spin mx-auto" />
                <p className="text-sm font-bold text-[#1E120D]">Validando QR Code / Link de acesso...</p>
                <p className="text-xs text-[#1E120D]/60">Conectando ao seu perfil autorizado.</p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-extrabold text-rose-900">Acesso indisponível</h2>
                    <p className="text-xs text-rose-800 mt-1 leading-relaxed">
                      {linkError || 'Este QR Code ou Link de acesso não é válido ou foi revogado.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearTokenFromUrl}
                  className="w-full min-h-[44px] rounded-xl bg-[#8E1057] hover:bg-[#750D48] text-white text-xs font-bold transition shadow-xs"
                >
                  Voltar para Acesso por Link
                </button>
              </div>
            )
          ) : needsAdminBootstrap ? (
            /* First-Run Admin Activation (No email, no password — generates permanent Admin QR Code & Link) */
            <form onSubmit={handleBootstrapSubmit} className="space-y-4">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8E1057]">
                  <ShieldCheck className="w-4 h-4" />
                  Primeiro Acesso do Sistema
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E120D] mt-1">
                  Ativar Acesso da Administradora
                </h2>
                <p className="text-xs text-[#1E120D]/65 mt-1 leading-relaxed">
                  Não é necessário e-mail nem senha. Ao confirmar abaixo, o sistema ativa seu perfil de Administradora e gera imediatamente o seu <strong>QR Code e Link exclusivos</strong> para os próximos acessos.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1E120D] mb-1.5">
                  Nome da Administradora
                </label>
                <input
                  type="text"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="Ex: Larissa Pereira"
                  className="w-full min-h-[44px] bg-[#FAF6F8] border border-[#F0E4EB] rounded-xl px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#8E1057]"
                  required
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-[#FAF6F8] border border-[#F0E4EB] text-xs text-[#1E120D]/75 flex items-start gap-2.5">
                <QrCode className="w-4 h-4 text-[#8E1057] shrink-0 mt-0.5" />
                <span>
                  Todos os usuários cadastrados por você também receberão acesso exclusivamente por <strong>QR Code ou Link</strong>, com controle total de revogação e permissões.
                </span>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#8E1057] hover:bg-[#750D48] disabled:opacity-60 text-white text-sm font-bold shadow-sm transition"
              >
                <UserCheck className="w-4 h-4" />
                <span>
                  {submitting ? 'Gerando acesso...' : 'Ativar Acesso e Gerar Meu QR Code / Link'}
                </span>
              </button>

              <div className="pt-2">
                <PWAInstallButton variant="login" showFallbackInfo />
              </div>
            </form>
          ) : (
            /* Standard QR Code / Link-Only Entry Screen */
            <form onSubmit={handlePastedLinkSubmit} className="space-y-4">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8E1057]">
                  <QrCode className="w-3.5 h-3.5" />
                  Acesso por QR Code ou Link
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E120D] mt-1">
                  Entrar no Plasticultura Fazendas
                </h2>
                <p className="text-xs text-[#1E120D]/65 mt-1 leading-relaxed">
                  O sistema não utiliza login por e-mail ou senha. Para entrar, aponte a câmera do celular para o seu <strong>QR Code</strong>, abra o seu <strong>Link de acesso</strong> ou cole o link abaixo.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#FAF6F8] border border-[#F0E4EB] space-y-1.5 text-xs text-[#1E120D]/80">
                <div className="font-bold text-[#8E1057] flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4" />
                  <span>Como entrar rapidamente</span>
                </div>
                <p>
                  • <strong>Via QR Code:</strong> abra a câmera do celular e escaneie o seu QR Code para entrar direto.
                </p>
                <p>
                  • <strong>Via Link:</strong> clique no link recebido ou cole o endereço completo no campo abaixo.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1E120D] mb-1.5">
                  Colar Link ou Código de Acesso
                </label>
                <div className="relative">
                  <Link2 className="w-4 h-4 text-[#1E120D]/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={pastedLink}
                    onChange={(e) => setPastedLink(e.target.value)}
                    placeholder="https://.../?invite=... ou código do acesso"
                    className="w-full min-h-[44px] bg-[#FAF6F8] border border-[#F0E4EB] rounded-xl pl-10 pr-3.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#8E1057]"
                    required
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#8E1057] hover:bg-[#750D48] disabled:opacity-60 text-white text-sm font-bold shadow-sm transition"
              >
                <LogIn className="w-4 h-4" />
                <span>{submitting ? 'Validando acesso...' : 'Entrar com Link de Acesso'}</span>
              </button>

              <div className="pt-2 space-y-2">
                <PWAInstallButton variant="login" showFallbackInfo />
                <p className="text-[11px] text-center text-[#1E120D]/55">
                  Ainda não possui seu link ou QR Code? Solicite ao administrador do sistema.
                </p>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
