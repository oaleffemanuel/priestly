import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import Input from '../ui/Input';
import Button from '../ui/Button';
import { formatWhatsApp } from '../../utils/formatters';

export default function PersonalInfoForm({
  formData,
  onChange,
  onSubmit,
  onBack,
  onConnectGoogle,
  loading,
  submitError,
  validationErrors,
  googleConnected,
  googleLoading,
  googleError,
}) {
  const [touched, setTouched] = useState({});

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const getError = (field) => {
    return touched[field] ? validationErrors?.[field] : null;
  };

  return (
    <div className="max-w-md mx-auto">
      <button
        onClick={onBack}
        className="flex items-center gap-1.5 text-sm font-semibold text-accent hover:text-accent-dark mb-6 cursor-pointer"
      >
        <ArrowLeft size={16} />
        Voltar para horários
      </button>

      <h2 className="text-lg font-bold text-warm-900 mb-1">
        Seus dados
      </h2>
      <p className="text-sm text-warm-500 mb-6">
        Preencha as informações abaixo para confirmar o agendamento.
      </p>

      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
        <Input
          label="Nome completo *"
          value={formData.nome}
          onChange={(e) => onChange({ ...formData, nome: e.target.value })}
          onBlur={() => handleBlur('nome')}
          error={getError('nome')}
          placeholder="Seu nome completo"
          required
        />

        <Input
          label="E-mail *"
          type="email"
          value={formData.email}
          onChange={(e) => onChange({ ...formData, email: e.target.value })}
          onBlur={() => handleBlur('email')}
          error={getError('email')}
          placeholder="voce@email.com"
          required
        />

        <Input
          label="WhatsApp *"
          type="tel"
          inputMode="numeric"
          value={formData.telefone}
          onChange={(e) => onChange({ ...formData, telefone: formatWhatsApp(e.target.value) })}
          onBlur={() => handleBlur('telefone')}
          error={getError('telefone')}
          placeholder="(31) 99999-9999"
          maxLength={15}
          required
        />

        <label className="flex items-start gap-3 cursor-pointer mt-1">
          <input
            type="checkbox"
            checked={formData.primeiraVez || false}
            onChange={(e) => onChange({ ...formData, primeiraVez: e.target.checked })}
            className="mt-0.5 w-4 h-4 rounded border-warm-300 text-accent focus:ring-accent cursor-pointer"
          />
          <span className="text-sm text-warm-700">
            É sua primeira direção espiritual?
          </span>
        </label>

        {!googleConnected && (
          <div className="rounded-lg border border-warm-200 bg-warm-50 p-3">
            <p className="text-xs text-warm-600 mb-2">
              Conecte seu Google para salvar automaticamente no seu calendário pessoal (opcional).
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={onConnectGoogle}
              loading={googleLoading}
              className="rounded-lg w-full"
            >
              Conectar Google Calendar
            </Button>
            {googleError && (
              <p className="text-xs text-red-500 mt-2">{googleError}</p>
            )}
          </div>
        )}

        {googleConnected && (
          <p className="text-xs text-green-600 bg-green-50 rounded-lg px-4 py-2">
            ✓ Google Calendar conectado — o agendamento será salvo no seu calendário pessoal.
          </p>
        )}

        {submitError && (
          <p className="text-sm text-red-500 bg-red-50 rounded-lg px-4 py-3">
            {submitError}
          </p>
        )}

        <Button type="submit" loading={loading} className="mt-2">
          Confirmar Agendamento
        </Button>
      </form>
    </div>
  );
}
