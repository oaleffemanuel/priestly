import React, { useEffect, useMemo, useState } from 'react';
import Calendar from 'react-calendar';
import axios from 'axios';

const API_BASE = process.env.REACT_APP_API_BASE_URL || 'http://localhost:3001';
const ADMIN_TOKEN_KEY = 'priestly_admin_token';
const IS_ADMIN_ROUTE = window.location.pathname.endsWith('/admin')
  || window.location.hash === '#/admin';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WHATSAPP_REGEX = /^\d{2}9\d{8}$/;

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function onlyDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function formatWhatsApp(value) {
  const digits = onlyDigits(value).slice(0, 11);

  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function formatDateTimeBR(dateTime) {
  if (!dateTime) return '-';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(dateTime));
}

function App() {
  const [dataSelecionada, setDataSelecionada] = useState(new Date());
  const [horarioSelecionado, setHorarioSelecionado] = useState(null);
  const [etapa, setEtapa] = useState(1);
  const [sacerdote, setSacerdote] = useState('Pe Alexandre Lugli');
  const [formData, setFormData] = useState({ nome: '', email: '', telefone: '' });
  const [loading, setLoading] = useState(false);
  const [loadingHorarios, setLoadingHorarios] = useState(true);
  const [erroHorarios, setErroHorarios] = useState('');
  const [horariosDisponiveis, setHorariosDisponiveis] = useState([]);

  const [adminToken, setAdminToken] = useState(localStorage.getItem(ADMIN_TOKEN_KEY) || '');
  const [adminCreds, setAdminCreds] = useState({ username: '', password: '' });
  const [adminLoginError, setAdminLoginError] = useState('');
  const [adminLoginLoading, setAdminLoginLoading] = useState(false);
  const [adminPeriod, setAdminPeriod] = useState('month');
  const [adminFilters, setAdminFilters] = useState({ nome: '', email: '', telefone: '' });
  const [adminData, setAdminData] = useState(null);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [erroAdmin, setErroAdmin] = useState('');

  const adminAxiosConfig = useMemo(() => ({
    headers: { Authorization: `Bearer ${adminToken}` }
  }), [adminToken]);

  useEffect(() => {
    if (IS_ADMIN_ROUTE) return;

    const carregarDisponibilidade = async () => {
      setLoadingHorarios(true);
      setErroHorarios('');

      try {
        const response = await axios.get(`${API_BASE}/disponibilidade`, {
          params: { data: formatDate(dataSelecionada), sacerdote }
        });

        const slots = response.data?.availableSlots || [];
        setHorariosDisponiveis(slots);
        setHorarioSelecionado((prevHorario) => {
          if (prevHorario && !slots.includes(prevHorario)) {
            setEtapa(1);
            return null;
          }
          return prevHorario;
        });
      } catch (err) {
        setHorariosDisponiveis([]);
        setErroHorarios('Nao foi possivel carregar os horarios. Verifique se o backend esta online.');
      } finally {
        setLoadingHorarios(false);
      }
    };

    carregarDisponibilidade();
  }, [dataSelecionada, sacerdote]);

  useEffect(() => {
    if (!IS_ADMIN_ROUTE || !adminToken) return;

    const carregarPainel = async () => {
      setLoadingAdmin(true);
      setErroAdmin('');

      try {
        const response = await axios.get(`${API_BASE}/admin/agendamentos`, {
          ...adminAxiosConfig,
          params: {
            period: adminPeriod,
            nome: adminFilters.nome,
            email: adminFilters.email,
            telefone: onlyDigits(adminFilters.telefone)
          }
        });

        setAdminData(response.data);
      } catch (err) {
        if (err?.response?.status === 401) {
          localStorage.removeItem(ADMIN_TOKEN_KEY);
          setAdminToken('');
          setAdminData(null);
          setErroAdmin('Sua sessão expirou. Faça login novamente.');
          return;
        }
        setAdminData(null);
        setErroAdmin('Nao foi possivel carregar o painel admin.');
      } finally {
        setLoadingAdmin(false);
      }
    };

    carregarPainel();
  }, [adminToken, adminPeriod, adminFilters, adminAxiosConfig]);

  const handleAgendar = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const email = formData.email.trim().toLowerCase();
      const telefoneNumerico = onlyDigits(formData.telefone);

      if (!EMAIL_REGEX.test(email)) {
        alert('Informe um e-mail valido no formato nome@dominio.com.');
        setLoading(false);
        return;
      }

      if (!WHATSAPP_REGEX.test(telefoneNumerico)) {
        alert('WhatsApp invalido. Use DDD + 9 + 8 digitos (ex.: 31999999999).');
        setLoading(false);
        return;
      }

      const [h, m] = horarioSelecionado.split(':');
      const dataFinal = new Date(dataSelecionada);
      dataFinal.setHours(parseInt(h, 10), parseInt(m, 10), 0);

      await axios.post(`${API_BASE}/agendar`, {
        ...formData,
        email,
        telefone: telefoneNumerico,
        dataHora: dataFinal.toISOString(),
        sacerdote
      });

      setEtapa(3);
    } catch (err) {
      alert('Erro ao conectar com o servidor!');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setAdminLoginLoading(true);
    setAdminLoginError('');

    try {
      const response = await axios.post(`${API_BASE}/auth/login`, {
        username: adminCreds.username,
        password: adminCreds.password
      });

      const token = response.data?.token;
      if (!token) throw new Error('Token ausente');

      localStorage.setItem(ADMIN_TOKEN_KEY, token);
      setAdminToken(token);
      setAdminCreds({ username: '', password: '' });
    } catch (err) {
      setAdminLoginError('Usuário ou senha inválidos.');
    } finally {
      setAdminLoginLoading(false);
    }
  };

  const handleAdminLogout = () => {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setAdminToken('');
    setAdminData(null);
  };

  if (IS_ADMIN_ROUTE) {
    return (
      <div style={styles.page}>
        <div style={styles.adminShell}>
          <div style={styles.adminTopBar}>
            <div>
              <p style={styles.adminEyebrow}>PRIESTLY</p>
              <h1 style={styles.adminPageTitle}>Painel Administrativo</h1>
            </div>
            <a href={window.location.pathname.endsWith('/admin') ? '/' : '#/'} style={styles.navLink}>Ir para Agendamento</a>
          </div>

          {!adminToken && (
            <div style={styles.loginCard}>
              <h2 style={styles.loginTitle}>Acesso Restrito</h2>
              <p style={styles.loginSubtitle}>Entre com usuário e senha de administrador.</p>
              <form onSubmit={handleAdminLogin} style={styles.form}>
                <div style={styles.inputGroup}>
                  <label style={styles.inputLabel}>Usuário</label>
                  <input
                    style={styles.input}
                    value={adminCreds.username}
                    onChange={(e) => setAdminCreds({ ...adminCreds, username: e.target.value })}
                    required
                  />
                </div>
                <div style={styles.inputGroup}>
                  <label style={styles.inputLabel}>Senha</label>
                  <input
                    type="password"
                    style={styles.input}
                    value={adminCreds.password}
                    onChange={(e) => setAdminCreds({ ...adminCreds, password: e.target.value })}
                    required
                  />
                </div>
                {adminLoginError && <p style={styles.errorText}>{adminLoginError}</p>}
                <button type="submit" style={styles.confirmBtn} disabled={adminLoginLoading}>
                  {adminLoginLoading ? 'Entrando...' : 'Entrar no Painel'}
                </button>
              </form>
            </div>
          )}

          {adminToken && (
            <div>
              <div style={styles.adminHeaderRow}>
                <h2 style={styles.adminTitle}>Direções Espirituais</h2>
                <button onClick={handleAdminLogout} style={styles.logoutBtn}>Sair</button>
              </div>

              <div style={styles.filterRow}>
                <select style={styles.adminSelect} value={adminPeriod} onChange={(e) => setAdminPeriod(e.target.value)}>
                  <option value="week">Semana</option>
                  <option value="month">Mês</option>
                  <option value="semester">Semestre</option>
                  <option value="year">Ano</option>
                </select>
                <input
                  style={styles.adminInput}
                  placeholder="Filtrar por nome"
                  value={adminFilters.nome}
                  onChange={(e) => setAdminFilters({ ...adminFilters, nome: e.target.value })}
                />
                <input
                  style={styles.adminInput}
                  placeholder="Filtrar por email"
                  value={adminFilters.email}
                  onChange={(e) => setAdminFilters({ ...adminFilters, email: e.target.value })}
                />
                <input
                  style={styles.adminInput}
                  placeholder="Filtrar por celular"
                  value={adminFilters.telefone}
                  onChange={(e) => setAdminFilters({ ...adminFilters, telefone: formatWhatsApp(e.target.value) })}
                />
              </div>

              {loadingAdmin && <p style={styles.muted}>Carregando painel...</p>}
              {!loadingAdmin && erroAdmin && <p style={styles.errorText}>{erroAdmin}</p>}

              {!loadingAdmin && !erroAdmin && adminData && (
                <>
                  <div style={styles.kpiGrid}>
                    <div style={styles.kpiCard}>
                      <span style={styles.kpiLabel}>Direções no período</span>
                      <strong style={styles.kpiValue}>{adminData.totals?.direcoesNoPeriodo || 0}</strong>
                    </div>
                    <div style={styles.kpiCard}>
                      <span style={styles.kpiLabel}>Pessoas únicas</span>
                      <strong style={styles.kpiValue}>{adminData.totals?.pessoasUnicas || 0}</strong>
                    </div>
                    <div style={styles.kpiCard}>
                      <span style={styles.kpiLabel}>Pe Alexandre Lugli</span>
                      <strong style={styles.kpiValue}>{adminData.byPriest?.['Pe Alexandre Lugli'] || 0}</strong>
                    </div>
                    <div style={styles.kpiCard}>
                      <span style={styles.kpiLabel}>Pe Luciano Guimarães</span>
                      <strong style={styles.kpiValue}>{adminData.byPriest?.['Pe Luciano Guimarães'] || 0}</strong>
                    </div>
                  </div>

                  <div style={styles.adminGrid}>
                    <div style={styles.panelCard}>
                      <h3 style={styles.panelTitle}>Frequência por pessoa</h3>
                      {adminData.peopleRanking?.length === 0 && <p style={styles.muted}>Sem dados para o filtro atual.</p>}
                      {adminData.peopleRanking?.slice(0, 12).map((person, index) => (
                        <div key={`${person.email}-${index}`} style={styles.rankingRow}>
                          <div>
                            <strong style={{ fontSize: '14px' }}>{person.nome || '-'}</strong>
                            <p style={styles.rankingSub}>{person.email || person.telefone || '-'}</p>
                          </div>
                          <span style={styles.badgeCount}>{person.total}</span>
                        </div>
                      ))}
                    </div>

                    <div style={styles.panelCard}>
                      <h3 style={styles.panelTitle}>Consultas registradas</h3>
                      <div style={styles.tableWrap}>
                        <table style={styles.table}>
                          <thead>
                            <tr>
                              <th style={styles.th}>Data</th>
                              <th style={styles.th}>Sacerdote</th>
                              <th style={styles.th}>Nome</th>
                              <th style={styles.th}>Email</th>
                              <th style={styles.th}>Celular</th>
                            </tr>
                          </thead>
                          <tbody>
                            {adminData.appointments?.length === 0 && (
                              <tr>
                                <td style={styles.td} colSpan={5}>Nenhum registro encontrado.</td>
                              </tr>
                            )}
                            {adminData.appointments?.map((item) => (
                              <tr key={item.id}>
                                <td style={styles.td}>{formatDateTimeBR(item.dataHora)}</td>
                                <td style={styles.td}>{item.sacerdote}</td>
                                <td style={styles.td}>{item.nome}</td>
                                <td style={styles.td}>{item.email || '-'}</td>
                                <td style={styles.td}>{item.telefone || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <style>{`
        .react-calendar { border: none !important; width: 100% !important; background: transparent !important; font-family: inherit !important; }
        .react-calendar__navigation { margin-bottom: 20px !important; display: flex !important; justify-content: space-between !important; }
        .react-calendar__navigation button { color: #006bff !important; font-weight: bold !important; font-size: 16px !important; min-width: 44px !important; background: none !important; border: none !important; cursor: pointer !important; }
        .react-calendar__month-view__weekdays { font-weight: bold !important; color: #6b7280 !important; font-size: 11px !important; text-transform: uppercase !important; text-decoration: none !important; }
        .react-calendar__month-view__weekdays__weekday abbr { text-decoration: none !important; border: none !important; }
        .react-calendar__tile { padding: 15px 5px !important; font-size: 14px !important; font-weight: 600 !important; color: #1f2937 !important; transition: 0.2s !important; border: none !important; background: none !important; cursor: pointer !important; }
        .react-calendar__tile--now { background: #f3f4f6 !important; border-radius: 50% !important; color: #006bff !important; }
        .react-calendar__tile--active { background: #006bff !important; color: white !important; border-radius: 50% !important; }
        .react-calendar__tile:enabled:hover { background-color: #e6f0ff !important; border-radius: 50% !important; color: #006bff !important; }
        .react-calendar__month-view__days__day--neighboringMonth { color: #d1d5db !important; }
      `}</style>

      <div style={styles.card}>
        <div style={styles.sidebar}>
          <div style={styles.brand}>PRIESTLY</div>
          <h1 style={styles.title}>Direção Espiritual</h1>
          <div style={styles.meta}>Consulta e agendamento</div>

          <div style={{ marginTop: '25px' }}>
            <label style={styles.label}>SELECIONE O SACERDOTE</label>
            <select
              value={sacerdote}
              onChange={(e) => {
                setSacerdote(e.target.value);
                setHorarioSelecionado(null);
                setEtapa(1);
              }}
              style={styles.select}
            >
              <option>Pe Alexandre Lugli</option>
              <option>Pe Luciano Guimarães</option>
            </select>
          </div>

          <div style={styles.adminTipBox}>
            <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.5 }}>
              Painel sensível em área separada e protegida por login.
            </p>
            <a href="#/admin" style={styles.navLink}>Abrir Painel Admin</a>
          </div>

          {etapa >= 2 && (
            <div style={styles.summaryBox}>
              <p style={{ margin: 0, fontSize: '14px' }}>Atendimento com {sacerdote}</p>
              <p style={{ margin: '8px 0 0 0', fontWeight: 'bold' }}>
                {horarioSelecionado}, {dataSelecionada.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}
              </p>
            </div>
          )}
        </div>

        <div style={styles.main}>
          {etapa === 1 && (
            <div style={{ display: 'flex', height: '100%' }}>
              <div style={{ flex: 1.5, paddingRight: '30px' }}>
                <h2 style={styles.sectionTitle}>Selecione uma data</h2>
                <Calendar onChange={setDataSelecionada} value={dataSelecionada} minDate={new Date()} locale="pt-BR" />
              </div>
              <div style={styles.timeSection}>
                <h2 style={styles.sectionTitle}>Horários</h2>
                <div style={styles.timeScroll}>
                  {loadingHorarios && <p style={styles.muted}>Carregando horários...</p>}
                  {!loadingHorarios && erroHorarios && <p style={styles.errorText}>{erroHorarios}</p>}
                  {!loadingHorarios && !erroHorarios && horariosDisponiveis.length === 0 && (
                    <p style={styles.muted}>Sem horários livres nesta data.</p>
                  )}
                  {!loadingHorarios && !erroHorarios && horariosDisponiveis.map((h) => (
                    <button key={h} onClick={() => { setHorarioSelecionado(h); setEtapa(2); }} style={styles.timeBtn}>
                      {h}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {etapa === 2 && (
            <div style={styles.formContainer}>
              <button onClick={() => setEtapa(1)} style={styles.backBtn}>Voltar para horários</button>
              <h2 style={{ marginBottom: '25px', fontSize: '20px' }}>Insira seus detalhes</h2>
              <form onSubmit={handleAgendar} style={styles.form}>
                <div style={styles.inputGroup}>
                  <label style={styles.inputLabel}>Nome completo *</label>
                  <input required style={styles.input} onChange={(e) => setFormData({ ...formData, nome: e.target.value })} />
                </div>
                <div style={styles.inputGroup}>
                  <label style={styles.inputLabel}>E-mail *</label>
                  <input
                    type="email"
                    required
                    style={styles.input}
                    placeholder="voce@email.com"
                    pattern="^[^\s@]+@[^\s@]+\.[^\s@]+$"
                    title="Use o formato nome@dominio.com"
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>
                <div style={styles.inputGroup}>
                  <label style={styles.inputLabel}>WhatsApp *</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    placeholder="(31) 99999-9999"
                    required
                    style={styles.input}
                    value={formData.telefone}
                    maxLength={15}
                    onChange={(e) => setFormData({ ...formData, telefone: formatWhatsApp(e.target.value) })}
                  />
                </div>
                <button type="submit" disabled={loading} style={styles.confirmBtn}>
                  {loading ? 'Processando...' : 'Confirmar Agendamento'}
                </button>
              </form>
            </div>
          )}

          {etapa === 3 && (
            <div style={styles.success}>
              <div style={{ fontSize: '50px', marginBottom: '20px' }}>OK</div>
              <h2 style={{ fontSize: '24px', marginBottom: '10px' }}>Agendamento Confirmado!</h2>
              <p style={{ color: '#6b7280' }}>Um e-mail de confirmação foi enviado para {formData.email}.</p>
              <button onClick={() => window.location.reload()} style={styles.confirmBtn}>Agendar outro</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const styles = {
  page: { backgroundColor: '#f9fafb', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', fontFamily: 'Inter, -apple-system, system-ui, sans-serif' },
  card: { backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.06)', width: '100%', maxWidth: '1320px', display: 'flex', minHeight: '680px', overflow: 'hidden', border: '1px solid #e5e7eb' },
  sidebar: { width: '32%', padding: '40px', borderRight: '1px solid #e5e7eb' },
  brand: { color: '#6b7280', fontWeight: '700', fontSize: '12px', letterSpacing: '1px', marginBottom: '15px' },
  title: { fontSize: '26px', color: '#1f2937', margin: '0 0 15px 0', fontWeight: '800' },
  meta: { color: '#4b5563', fontWeight: '600', fontSize: '15px' },
  label: { display: 'block', fontSize: '11px', fontWeight: '800', color: '#374151', marginBottom: '8px', letterSpacing: '0.5px' },
  select: { width: '100%', padding: '12px', borderRadius: '6px', border: '1px solid #d1d5db', backgroundColor: '#fff', cursor: 'pointer', fontSize: '14px' },
  summaryBox: { marginTop: '30px', padding: '15px', backgroundColor: '#eff6ff', borderRadius: '8px', color: '#1d4ed8', border: '1px solid #dbeafe' },
  adminTipBox: { marginTop: '26px', backgroundColor: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '8px', padding: '14px', color: '#134e4a', display: 'grid', gap: '10px' },
  navLink: { color: '#0f766e', fontWeight: '700', textDecoration: 'none' },
  main: { width: '68%', padding: '40px' },
  sectionTitle: { fontSize: '18px', fontWeight: '700', marginBottom: '25px', color: '#111827' },
  timeSection: { width: '180px', borderLeft: '1px solid #f3f4f6', paddingLeft: '20px' },
  timeScroll: { maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' },
  timeBtn: { width: '100%', padding: '12px', border: '1px solid #006bff', borderRadius: '4px', backgroundColor: 'white', color: '#006bff', fontWeight: '700', cursor: 'pointer', fontSize: '14px', transition: '0.2s' },
  muted: { color: '#6b7280', fontSize: '14px', margin: 0 },
  errorText: { color: '#dc2626', fontSize: '14px', margin: 0 },
  formContainer: { maxWidth: '420px', margin: '0 auto' },
  form: { display: 'flex', flexDirection: 'column', gap: '20px' },
  inputGroup: { display: 'flex', flexDirection: 'column', gap: '6px' },
  inputLabel: { fontSize: '13px', fontWeight: '700', color: '#374151' },
  input: { padding: '12px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '15px', outline: 'none' },
  confirmBtn: { backgroundColor: '#006bff', color: 'white', padding: '15px 30px', borderRadius: '30px', border: 'none', fontWeight: '700', cursor: 'pointer', fontSize: '16px', marginTop: '10px' },
  backBtn: { background: 'none', border: 'none', color: '#006bff', cursor: 'pointer', marginBottom: '25px', fontWeight: '700', padding: 0 },
  success: { textAlign: 'center', padding: '40px' },

  adminShell: { width: '100%', maxWidth: '1320px', backgroundColor: 'white', borderRadius: '10px', border: '1px solid #e2e8f0', padding: '24px' },
  adminTopBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' },
  adminEyebrow: { margin: 0, color: '#64748b', letterSpacing: '0.6px', fontWeight: '700', fontSize: '12px' },
  adminPageTitle: { margin: '6px 0 0 0', color: '#0f172a' },
  loginCard: { maxWidth: '420px', margin: '40px auto', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '24px' },
  loginTitle: { margin: 0, color: '#0f172a' },
  loginSubtitle: { margin: '8px 0 0 0', color: '#64748b' },
  adminHeaderRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' },
  adminTitle: { margin: 0, fontSize: '28px', color: '#0f172a' },
  logoutBtn: { border: '1px solid #cbd5e1', borderRadius: '8px', backgroundColor: 'white', padding: '10px 12px', cursor: 'pointer', fontWeight: '700' },
  filterRow: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '10px', marginBottom: '20px' },
  adminSelect: { padding: '11px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '14px' },
  adminInput: { padding: '11px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '14px' },
  kpiGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px', marginBottom: '16px' },
  kpiCard: { background: 'linear-gradient(145deg, #f8fafc, #ecfeff)', border: '1px solid #bae6fd', borderRadius: '10px', padding: '16px' },
  kpiLabel: { display: 'block', fontSize: '12px', color: '#475569', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.4px' },
  kpiValue: { fontSize: '30px', color: '#0f172a', lineHeight: 1 },
  adminGrid: { display: 'grid', gridTemplateColumns: '340px 1fr', gap: '14px' },
  panelCard: { border: '1px solid #e2e8f0', borderRadius: '10px', padding: '14px', backgroundColor: 'white' },
  panelTitle: { margin: '0 0 10px 0', fontSize: '16px', color: '#0f172a' },
  rankingRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid #f1f5f9' },
  rankingSub: { margin: '4px 0 0 0', color: '#64748b', fontSize: '12px' },
  badgeCount: { minWidth: '32px', textAlign: 'center', backgroundColor: '#0f766e', color: 'white', padding: '6px 8px', borderRadius: '999px', fontSize: '12px', fontWeight: '700' },
  tableWrap: { maxHeight: '460px', overflow: 'auto', border: '1px solid #f1f5f9', borderRadius: '8px' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '13px' },
  th: { textAlign: 'left', padding: '10px', backgroundColor: '#f8fafc', color: '#334155', borderBottom: '1px solid #e2e8f0', position: 'sticky', top: 0 },
  td: { textAlign: 'left', padding: '10px', borderBottom: '1px solid #f1f5f9', color: '#1e293b' }
};

export default App;
