import React, { useState } from 'react';
import { LogOut, Loader2, ChevronLeft, ChevronRight, X, Trash2 } from 'lucide-react';
import Card from '../ui/Card';
import { formatDateTimeBR, formatWhatsApp } from '../../utils/formatters';

const PAGE_SIZE = 20;

function Pagination({ currentPage, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-between pt-3 border-t border-warm-100 mt-3">
      <span className="text-xs text-warm-500">
        Página {currentPage} de {totalPages}
      </span>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="p-1.5 rounded-md hover:bg-warm-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronLeft size={16} className="text-warm-700" />
        </button>
        <button
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          className="p-1.5 rounded-md hover:bg-warm-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronRight size={16} className="text-warm-700" />
        </button>
      </div>
    </div>
  );
}

export default function AdminDashboard({
  data,
  loading,
  error,
  period,
  onPeriodChange,
  filters,
  onFiltersChange,
  onLogout,
  onCancelAppointment,
}) {
  const [rankingPage, setRankingPage] = useState(1);
  const [appointmentsPage, setAppointmentsPage] = useState(1);
  const [cancelingId, setCancelingId] = useState(null);

  const ranking = data?.peopleRanking || [];
  const appointments = data?.appointments || [];

  const rankingTotalPages = Math.ceil(ranking.length / PAGE_SIZE);
  const appointmentsTotalPages = Math.ceil(appointments.length / PAGE_SIZE);

  const pagedRanking = ranking.slice(
    (rankingPage - 1) * PAGE_SIZE,
    rankingPage * PAGE_SIZE
  );
  const pagedAppointments = appointments.slice(
    (appointmentsPage - 1) * PAGE_SIZE,
    appointmentsPage * PAGE_SIZE
  );

  const handlePeriodChange = (value) => {
    setRankingPage(1);
    setAppointmentsPage(1);
    onPeriodChange(value);
  };

  const handleFiltersChange = (value) => {
    setRankingPage(1);
    setAppointmentsPage(1);
    onFiltersChange(value);
  };

  const handleCancel = async (item) => {
    const confirmed = window.confirm(
      `Cancelar agendamento?\n\nNome: ${item.nome}\nSacerdote: ${item.sacerdote}\nData: ${formatDateTimeBR(item.dataHora)}`
    );
    if (!confirmed) return;

    setCancelingId(item.id);
    if (onCancelAppointment) {
      await onCancelAppointment(item.id, item.calendarId);
    }
    setCancelingId(null);
  };

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <h2 className="text-xl sm:text-2xl font-bold text-warm-900">
          Direções Espirituais
        </h2>
        <button
          onClick={onLogout}
          className="flex items-center gap-2 px-4 py-2 border border-warm-200 rounded-lg text-sm font-semibold text-warm-700 hover:bg-warm-50 cursor-pointer transition-colors"
        >
          <LogOut size={16} />
          Sair
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <select
          className="px-3 py-2.5 border border-warm-200 rounded-lg text-sm bg-white cursor-pointer"
          value={period}
          onChange={(e) => handlePeriodChange(e.target.value)}
        >
          <option value="week">Semana</option>
          <option value="month">Mês</option>
          <option value="semester">Semestre</option>
          <option value="year">Ano</option>
        </select>
        <input
          className="px-3 py-2.5 border border-warm-200 rounded-lg text-sm"
          placeholder="Filtrar por nome"
          value={filters.nome}
          onChange={(e) => handleFiltersChange({ ...filters, nome: e.target.value })}
        />
        <input
          className="px-3 py-2.5 border border-warm-200 rounded-lg text-sm"
          placeholder="Filtrar por email"
          value={filters.email}
          onChange={(e) => handleFiltersChange({ ...filters, email: e.target.value })}
        />
        <input
          className="px-3 py-2.5 border border-warm-200 rounded-lg text-sm"
          placeholder="Filtrar por celular"
          value={filters.telefone}
          onChange={(e) => handleFiltersChange({ ...filters, telefone: formatWhatsApp(e.target.value) })}
        />
        <button
          onClick={() => handleFiltersChange({ nome: '', email: '', telefone: '' })}
          disabled={!filters.nome && !filters.email && !filters.telefone}
          className="flex items-center justify-center gap-2 px-3 py-2.5 border border-warm-200 rounded-lg text-sm font-semibold text-warm-700 bg-white hover:bg-warm-50 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <X size={15} />
          Limpar filtros
        </button>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-warm-500 text-sm py-8 justify-center">
          <Loader2 size={18} className="animate-spin" />
          Carregando painel...
        </div>
      )}

      {!loading && error && (
        <p className="text-sm text-red-500 text-center py-8">{error}</p>
      )}

      {!loading && !error && data && (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            <KpiCard label="Direções no período" value={data.totals?.direcoesNoPeriodo || 0} />
            <KpiCard label="Pessoas únicas" value={data.totals?.pessoasUnicas || 0} />
            <KpiCard label="Pe Alexandre Lugli" value={data.byPriest?.['Pe Alexandre Lugli'] || 0} />
            <KpiCard label="Pe Luciano Guimarães" value={data.byPriest?.['Pe Luciano Guimarães'] || 0} />
          </div>

          {/* Content grid */}
          <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
            {/* People ranking */}
            <Card className="p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-warm-900 text-sm">
                  Frequência por pessoa
                </h3>
                {ranking.length > 0 && (
                  <span className="text-xs text-warm-400">{ranking.length} pessoas</span>
                )}
              </div>
              {ranking.length === 0 && (
                <p className="text-sm text-warm-400">Sem dados para o filtro atual.</p>
              )}
              {pagedRanking.map((person, index) => (
                <div
                  key={`${person.email}-${(rankingPage - 1) * PAGE_SIZE + index}`}
                  className="flex items-center justify-between py-2.5 border-b border-warm-50 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-warm-900 truncate">
                      {person.nome || '-'}
                    </p>
                    <p className="text-xs text-warm-500 truncate">
                      {person.email || person.telefone || '-'}
                    </p>
                  </div>
                  <span className="ml-3 min-w-[28px] text-center bg-accent text-white text-xs font-bold px-2 py-1 rounded-full">
                    {person.total}
                  </span>
                </div>
              ))}
              <Pagination
                currentPage={rankingPage}
                totalPages={rankingTotalPages}
                onPageChange={setRankingPage}
              />
            </Card>

            {/* Appointments table */}
            <Card className="p-4 overflow-hidden">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-warm-900 text-sm">
                  Agendamentos
                </h3>
                {appointments.length > 0 && (
                  <span className="text-xs text-warm-400">{appointments.length} registros</span>
                )}
              </div>
              <div className="overflow-auto border border-warm-100 rounded-lg">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-warm-50">
                      <th className="text-left px-3 py-2.5 text-warm-700 font-semibold sticky top-0 bg-warm-50 border-b border-warm-100">Data</th>
                      <th className="text-left px-3 py-2.5 text-warm-700 font-semibold sticky top-0 bg-warm-50 border-b border-warm-100">Sacerdote</th>
                      <th className="text-left px-3 py-2.5 text-warm-700 font-semibold sticky top-0 bg-warm-50 border-b border-warm-100">Nome</th>
                      <th className="text-left px-3 py-2.5 text-warm-700 font-semibold sticky top-0 bg-warm-50 border-b border-warm-100 hidden md:table-cell">Email</th>
                      <th className="text-left px-3 py-2.5 text-warm-700 font-semibold sticky top-0 bg-warm-50 border-b border-warm-100 hidden md:table-cell">WhatsApp</th>
                      <th className="text-left px-3 py-2.5 text-warm-700 font-semibold sticky top-0 bg-warm-50 border-b border-warm-100 hidden lg:table-cell">1a vez</th>
                      <th className="text-center px-3 py-2.5 text-warm-700 font-semibold sticky top-0 bg-warm-50 border-b border-warm-100 w-16">Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedAppointments.length === 0 && (
                      <tr>
                        <td className="px-3 py-4 text-warm-400" colSpan={7}>
                          Nenhum registro encontrado.
                        </td>
                      </tr>
                    )}
                    {pagedAppointments.map((item) => (
                      <tr key={item.id} className="border-b border-warm-50 hover:bg-warm-50/50">
                        <td className="px-3 py-2.5 text-warm-800 whitespace-nowrap">
                          {formatDateTimeBR(item.dataHora)}
                        </td>
                        <td className="px-3 py-2.5 text-warm-800">{item.sacerdote}</td>
                        <td className="px-3 py-2.5 text-warm-800 font-medium">{item.nome}</td>
                        <td className="px-3 py-2.5 text-warm-600 hidden md:table-cell">{item.email || '-'}</td>
                        <td className="px-3 py-2.5 text-warm-600 hidden md:table-cell">
                          {item.telefone ? formatWhatsApp(item.telefone) : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-warm-600 hidden lg:table-cell">
                          {item.primeiraVez ? 'Sim' : 'Não'}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <button
                            onClick={() => handleCancel(item)}
                            disabled={cancelingId === item.id}
                            className="p-1.5 rounded-md text-red-500 hover:bg-red-50 cursor-pointer transition-colors disabled:opacity-30"
                            title="Cancelar agendamento"
                          >
                            {cancelingId === item.id ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Trash2 size={14} />
                            )}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={appointmentsPage}
                totalPages={appointmentsTotalPages}
                onPageChange={setAppointmentsPage}
              />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function KpiCard({ label, value }) {
  return (
    <Card className="p-4 bg-gradient-to-br from-warm-50 to-primary-50 border-primary-100">
      <span className="block text-xs text-warm-600 uppercase tracking-wide font-semibold mb-2">
        {label}
      </span>
      <strong className="text-2xl sm:text-3xl text-warm-900 leading-none">
        {value}
      </strong>
    </Card>
  );
}
