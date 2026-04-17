import React from 'react';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import { Clock, Loader2 } from 'lucide-react';

export default function DateTimePicker({
  date,
  onDateChange,
  slots,
  loading,
  error,
  selectedTime,
  onTimeSelect,
}) {
  return (
    <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
      {/* Calendar */}
      <div className="flex-1 min-w-0">
        <h2 className="text-base font-bold text-warm-900 mb-4 flex items-center gap-2">
          Selecione uma data
        </h2>
        <div className="bg-warm-50 rounded-xl p-3 sm:p-4">
          <Calendar
            onChange={onDateChange}
            value={date}
            minDate={new Date()}
            locale="pt-BR"
          />
        </div>
      </div>

      {/* Time slots */}
      <div className="lg:w-52 lg:border-l lg:border-warm-100 lg:pl-6">
        <h2 className="text-base font-bold text-warm-900 mb-4 flex items-center gap-2">
          <Clock size={16} className="text-accent" />
          Horários
        </h2>

        {loading && (
          <div className="flex items-center gap-2 text-warm-500 text-sm py-4">
            <Loader2 size={16} className="animate-spin" />
            Carregando...
          </div>
        )}

        {!loading && error && (
          <p className="text-sm text-red-500 py-2">{error}</p>
        )}

        {!loading && !error && slots.length === 0 && (
          <p className="text-sm text-warm-500 py-2">
            Sem horários disponíveis nesta data.
          </p>
        )}

        {!loading && !error && slots.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-1 gap-2 max-h-80 lg:max-h-96 overflow-y-auto pr-1">
            {slots.map((time) => (
              <button
                key={time}
                onClick={() => onTimeSelect(time)}
                className={`px-3 py-2.5 rounded-lg text-sm font-semibold transition-all duration-150 cursor-pointer
                  ${selectedTime === time
                    ? 'bg-accent text-white shadow-md'
                    : 'border border-accent/30 text-accent hover:bg-primary-50 hover:border-accent'
                  }`}
              >
                {time}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
