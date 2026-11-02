import React, { useState } from 'react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { formatDateTimeBR } from '../../utils/formatters';

export default function MySessionsPanel({
  sessions,
  loading,
  error,
  onReload,
  onCancel,
  onClose,
  // Email-based mode
  emailMode = false,
  lookupEmail = '',
  onLookupEmailChange,
  onLookupSubmit,
}) {
  const [cancelingId, setCancelingId] = useState(null);
  const hasSessions = sessions.length > 0;

  const handleCancel = async (eventId, sacerdote, dataHora) => {
    const confirmed = window.confirm(
      `Tem certeza que deseja cancelar a direção espiritual?\n\nSacerdote: ${sacerdote}\nData: ${formatDateTimeBR(dataHora)}\n\nEsta ação não pode ser desfeita.`
    );
    if (!confirmed) return;

    setCancelingId(eventId);
    await onCancel(eventId);
    setCancelingId(null);
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-warm-900">Minhas Direções</h2>
        <Button variant="ghost" onClick={onClose}>Voltar</Button>
      </div>

      {emailMode && (
        <form
          onSubmit={(e) => { e.preventDefault(); onLookupSubmit(); }}
          className="flex gap-2 mb-6"
        >
          <div className="flex-1">
            <Input
              placeholder="Digite seu e-mail para buscar"
              type="email"
              value={lookupEmail}
              onChange={(e) => onLookupEmailChange(e.target.value)}
            />
          </div>
          <Button type="submit" loading={loading} className="shrink-0">
            Buscar
          </Button>
        </form>
      )}

      {!emailMode && (
        <div className="flex gap-2 mb-4">
          <Button variant="secondary" onClick={onReload} loading={loading} className="rounded-lg">
            Atualizar
          </Button>
        </div>
      )}

      {error && (
        <p className="text-sm text-red-500 bg-red-50 rounded-lg px-4 py-3 mb-4">{error}</p>
      )}

      {!loading && !hasSessions && (
        <div className="text-center py-8">
          <p className="text-sm text-warm-500">
            {emailMode && !lookupEmail
              ? 'Digite seu e-mail acima para buscar suas direções.'
              : 'Nenhuma direção futura encontrada.'}
          </p>
        </div>
      )}

      <div className="space-y-3">
        {sessions.map((session) => (
          <div key={session.eventId} className="border border-warm-200 rounded-xl p-4 bg-white">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-warm-900">{session.sacerdote}</p>
                <p className="text-sm text-accent font-semibold mt-0.5">
                  {formatDateTimeBR(session.dataHora)}
                </p>
                {session.nome && (
                  <p className="text-xs text-warm-500 mt-1">{session.nome}</p>
                )}
              </div>
              <Button
                variant="ghost"
                className="text-red-600 shrink-0"
                loading={cancelingId === session.eventId}
                onClick={() => handleCancel(session.eventId, session.sacerdote, session.dataHora)}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
