import React, { useState, useCallback } from 'react';
import { PRIESTS } from '../../utils/constants';
import useAvailability from '../../hooks/useAvailability';
import useBooking from '../../hooks/useBooking';
import Card from '../ui/Card';
import StepIndicator from './StepIndicator';
import PriestSelector from './PriestSelector';
import DateTimePicker from './DateTimePicker';
import PersonalInfoForm from './PersonalInfoForm';
import BookingConfirmation from './BookingConfirmation';

const INITIAL_FORM = { nome: '', email: '', telefone: '', primeiraVez: false };

export default function BookingPage() {
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(new Date());
  const [time, setTime] = useState(null);
  const [priest, setPriest] = useState(PRIESTS[0].name);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [validationErrors, setValidationErrors] = useState({});

  const { slots, loading: slotsLoading, error: slotsError } = useAvailability(date, priest);
  const { submit, validate, loading: bookingLoading, error: bookingError } = useBooking();

  const handlePriestChange = useCallback((value) => {
    setPriest(value);
    setTime(null);
    if (step > 1) setStep(1);
  }, [step]);

  const handleDateChange = useCallback((newDate) => {
    setDate(newDate);
    setTime(null);
    if (step > 1) setStep(1);
  }, [step]);

  const handleTimeSelect = useCallback((selectedTime) => {
    setTime(selectedTime);
    setStep(2);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = validate(formData);
    if (errors) {
      setValidationErrors(errors);
      return;
    }
    setValidationErrors({});

    const success = await submit({ formData, date, time, priest });
    if (success) setStep(3);
  };

  const handleReset = useCallback(() => {
    setStep(1);
    setDate(new Date());
    setTime(null);
    setFormData(INITIAL_FORM);
    setValidationErrors({});
  }, []);

  return (
    <div className="min-h-screen bg-warm-50 flex items-start md:items-center justify-center p-4 sm:p-6 font-sans">
      <Card className="w-full max-w-4xl overflow-hidden">
        <div className="flex flex-col md:flex-row min-h-[580px]">
          {/* Sidebar */}
          <div className="md:w-72 lg:w-80 bg-gradient-to-b from-warm-50 to-white p-5 sm:p-6 md:border-r border-b md:border-b-0 border-warm-100">
            <div className="text-xs font-bold text-warm-500 tracking-widest mb-2">
              PRIESTLY
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-warm-900 mb-1">
              Direção Espiritual
            </h1>
            <p className="text-sm text-warm-500 mb-6">
              Agende seu horário
            </p>

            <PriestSelector value={priest} onChange={handlePriestChange} />

            {step >= 2 && time && (
              <div className="mt-6 p-4 bg-primary-50 rounded-xl border border-primary-100">
                <p className="text-sm text-warm-700 mb-1">
                  Atendimento com
                </p>
                <p className="font-bold text-warm-900 text-sm">{priest}</p>
                <p className="text-accent font-bold text-sm mt-2">
                  {time} {'\u2014'}{' '}
                  {date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}
                </p>
              </div>
            )}
          </div>

          {/* Main content */}
          <div className="flex-1 p-5 sm:p-6 md:p-8">
            <StepIndicator currentStep={step} />

            {step === 1 && (
              <DateTimePicker
                date={date}
                onDateChange={handleDateChange}
                slots={slots}
                loading={slotsLoading}
                error={slotsError}
                selectedTime={time}
                onTimeSelect={handleTimeSelect}
              />
            )}

            {step === 2 && (
              <PersonalInfoForm
                formData={formData}
                onChange={setFormData}
                onSubmit={handleSubmit}
                onBack={() => setStep(1)}
                loading={bookingLoading}
                submitError={bookingError}
                validationErrors={validationErrors}
              />
            )}

            {step === 3 && (
              <BookingConfirmation
                priest={priest}
                date={date}
                time={time}
                name={formData.nome}
                onReset={handleReset}
              />
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
