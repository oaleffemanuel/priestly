import React from 'react';
import useAdmin from '../../hooks/useAdmin';
import AdminLogin from './AdminLogin';
import AdminDashboard from './AdminDashboard';

export default function AdminPage() {
  const {
    token,
    data,
    loading,
    error,
    loginError,
    loginLoading,
    period,
    setPeriod,
    filters,
    setFilters,
    login,
    logout,
    cancelAppointment,
  } = useAdmin();

  return (
    <div className="min-h-screen bg-warm-50 p-4 sm:p-6 font-sans">
      <div className="max-w-6xl mx-auto">
        {/* Top bar */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="text-xs font-bold text-warm-500 tracking-widest">PRIESTLY</p>
            <h1 className="text-lg sm:text-xl font-bold text-warm-900 mt-1">
              Painel Administrativo
            </h1>
          </div>
          <a
            href={window.location.pathname.endsWith('/admin') ? '/' : '#/'}
            className="text-sm font-semibold text-accent hover:text-accent-dark"
          >
            Ir para Agendamento
          </a>
        </div>

        {!token ? (
          <AdminLogin
            onLogin={login}
            loading={loginLoading}
            error={loginError}
          />
        ) : (
          <AdminDashboard
            data={data}
            loading={loading}
            error={error}
            period={period}
            onPeriodChange={setPeriod}
            filters={filters}
            onFiltersChange={setFilters}
            onLogout={logout}
            onCancelAppointment={cancelAppointment}
          />
        )}
      </div>
    </div>
  );
}
