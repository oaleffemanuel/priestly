import React from 'react';
import { CheckCircle, CalendarCheck, ExternalLink } from 'lucide-react';
import Button from '../ui/Button';
import { formatDateBR } from '../../utils/formatters';

export default function BookingConfirmation({
  priest,
  date,
  time,
  name,
  onReset,
  googleConnected = false,
  attendeeInviteSent = false,
  gcalLink = null,
}) {
  return (
    <div className="text-center py-6 sm:py-10 max-w-md mx-auto">
      <div className="flex justify-center mb-5">
        <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
          <CheckCircle size={32} className="text-green-600" />
        </div>
      </div>

      <h2 className="text-xl sm:text-2xl font-bold text-warm-900 mb-2">
        Agendamento Confirmado!
      </h2>
      <p className="text-warm-500 mb-8">
        Seu horário foi reservado com sucesso.
      </p>

      <div className="bg-warm-50 rounded-xl p-5 text-left mb-6 border border-warm-100">
        <div className="flex items-center gap-2 mb-4">
          <CalendarCheck size={18} className="text-accent" />
          <span className="font-bold text-warm-800 text-sm">Resumo do agendamento</span>
        </div>

        <div className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-warm-500">Nome</span>
            <span className="font-medium text-warm-900">{name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-warm-500">Sacerdote</span>
            <span className="font-medium text-warm-900">{priest}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-warm-500">Data</span>
            <span className="font-medium text-warm-900 capitalize">{formatDateBR(date)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-warm-500">Horário</span>
            <span className="font-medium text-warm-900">{time}</span>
          </div>
        </div>
      </div>

      {/* Invite status */}
      {attendeeInviteSent ? (
        <p className="text-sm text-green-700 bg-green-50 rounded-lg px-4 py-3 mb-4 text-left">
          Você receberá um convite por e-mail com os detalhes do agendamento.
        </p>
      ) : gcalLink ? (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 mb-4 text-left">
          <p className="text-sm text-amber-800 mb-2">
            Adicione manualmente ao seu Google Calendar:
          </p>
          <a
            href={gcalLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:text-accent-dark"
          >
            <ExternalLink size={14} />
            Adicionar ao Google Calendar
          </a>
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        <p className="text-sm text-warm-600 text-left mb-1">
          Você pode consultar e cancelar em "Minhas direções" usando seu e-mail.
        </p>
        <Button onClick={onReset} variant="secondary" className="rounded-lg">
          Agendar outro horário
        </Button>
      </div>
    </div>
  );
}
