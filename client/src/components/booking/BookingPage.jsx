import React, { useState, useCallback, useEffect } from 'react';
import {
  PRIESTS,
  BOOKING_PROFILE_KEY,
  BOOKING_PROFILES_KEY,
  GOOGLE_CALENDAR_TOKEN_KEY
} from '../../utils/constants';
import useAvailability from '../../hooks/useAvailability';
import useBooking from '../../hooks/useBooking';
import Card from '../ui/Card';
import StepIndicator from './StepIndicator';
import PriestSelector from './PriestSelector';
import DateTimePicker from './DateTimePicker';
import PersonalInfoForm from './PersonalInfoForm';
import BookingConfirmation from './BookingConfirmation';
import MySessionsPanel from './MySessionsPanel';
import Button from '../ui/Button';
import { connectGoogleCalendarWithPopup, hasValidGoogleToken } from '../../utils/googleOAuth';

const INITIAL_FORM = { nome: '', email: '', telefone: '', primeiraVez: false };

function loadLocalJson(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function normalizeName(value = '') {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function upsertProfile(profiles = [], profile) {
  const key = normalizeName(profile.nome);
  if (!key) return profiles;
  const filtered = profiles.filter((item) => normalizeName(item.nome) !== key);
  return [profile, ...filtered].slice(0, 30);
}

export default function BookingPage() {
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(new Date());
  const [time, setTime] = useState(null);
  const [priest, setPriest] = useState(PRIESTS[0].name);
  const [formData, setFormData] = useState(() => {
    const savedProfile = loadLocalJson(BOOKING_PROFILE_KEY, {});
    return { ...INITIAL_FORM, ...savedProfile };
  });
  const [savedProfiles, setSavedProfiles] = useState(() => loadLocalJson(BOOKING_PROFILES_KEY, []));
  const [googleToken, setGoogleToken] = useState(() => loadLocalJson(GOOGLE_CALENDAR_TOKEN_KEY, null));
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState('');
  const [googleUser, setGoogleUser] = useState(null);
  const [viewMySessions, setViewMySessions] = useState(false);
  const [mySessions, setMySessions] = useState([]);
  const [validationErrors, setValidationErrors] = useState({});
  const [lookupEmail, setLookupEmail] = useState('');
  const [bookingResult, setBookingResult] = useState(null);
  const isGoogleConnected = hasValidGoogleToken(googleToken);

  const { slots, loading: slotsLoading, error: slotsError } = useAvailability(date, priest);
  const {
    submit,
    getGoogleSession,
    getMySessionsByEmail,
    cancelMySessionByEmail,
    validate,
    loading: bookingLoading,
    error: bookingError,
    sessionsLoading,
    sessionsError
  } = useBooking();

  useEffect(() => {
    localStorage.setItem(BOOKING_PROFILE_KEY, JSON.stringify(formData));
  }, [formData]);

  useEffect(() => {
    if (googleToken && !hasValidGoogleToken(googleToken)) {
      setGoogleToken(null);
      localStorage.removeItem(GOOGLE_CALENDAR_TOKEN_KEY);
    }
  }, [googleToken]);

  useEffect(() => {
    const hydrateGoogleUser = async () => {
      const token = hasValidGoogleToken(googleToken) ? googleToken.accessToken : '';
      if (!token) {
        setGoogleUser(null);
        return;
      }
      const user = await getGoogleSession(token);
      setGoogleUser(user);
      if (user?.email) {
        setFormData((prev) => ({ ...prev, email: prev.email || user.email }));
      }
    };
    hydrateGoogleUser();
  }, [googleToken, getGoogleSession]);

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
    const formPayload = {
      ...formData,
      email: formData.email || googleUser?.email || '',
    };

    const errors = validate(formPayload);
    if (errors) {
      setValidationErrors(errors);
      return;
    }
    setValidationErrors({});

    const result = await submit({
      formData: formPayload,
      date,
      time,
      priest,
      googleAccessToken: hasValidGoogleToken(googleToken) ? googleToken.accessToken : ''
    });
    if (result.success) {
      setBookingResult(result);
      const profileToPersist = {
        nome: formData.nome.trim(),
        email: formPayload.email.trim().toLowerCase(),
        telefone: formData.telefone,
        primeiraVez: formData.primeiraVez || false,
      };
      localStorage.setItem(BOOKING_PROFILE_KEY, JSON.stringify(profileToPersist));

      const profiles = upsertProfile(savedProfiles, profileToPersist);
      setSavedProfiles(profiles);
      localStorage.setItem(BOOKING_PROFILES_KEY, JSON.stringify(profiles));
      setStep(3);
    }
  };

  const handleReset = useCallback(() => {
    setStep(1);
    setDate(new Date());
    setTime(null);
    const savedProfile = loadLocalJson(BOOKING_PROFILE_KEY, {});
    setFormData({ ...INITIAL_FORM, ...savedProfile });
    setValidationErrors({});
  }, []);

  const handleFormDataChange = useCallback((nextFormData) => {
    const typedName = normalizeName(nextFormData.nome);
    if (typedName.length < 3) {
      setFormData(nextFormData);
      return;
    }

    const match = savedProfiles.find((profile) => normalizeName(profile.nome).startsWith(typedName));
    if (!match) {
      setFormData(nextFormData);
      return;
    }

    setFormData({
      ...nextFormData,
      email: match.email || nextFormData.email,
      telefone: match.telefone || nextFormData.telefone,
      primeiraVez: typeof match.primeiraVez === 'boolean' ? match.primeiraVez : nextFormData.primeiraVez
    });
  }, [savedProfiles]);

  const handleConnectGoogle = useCallback(async () => {
    setGoogleError('');
    setGoogleLoading(true);
    try {
      const tokenData = await connectGoogleCalendarWithPopup();
      setGoogleToken(tokenData);
      localStorage.setItem(GOOGLE_CALENDAR_TOKEN_KEY, JSON.stringify(tokenData));
      const user = await getGoogleSession(tokenData.accessToken);
      setGoogleUser(user);
      if (user?.email) {
        setFormData((prev) => ({ ...prev, email: prev.email || user.email }));
      }
    } catch (error) {
      setGoogleError(error?.message || 'Não foi possível conectar ao Google Calendar.');
    } finally {
      setGoogleLoading(false);
    }
  }, [getGoogleSession]);

  const handleDisconnectGoogle = useCallback(() => {
    setGoogleToken(null);
    setGoogleUser(null);
    localStorage.removeItem(GOOGLE_CALENDAR_TOKEN_KEY);
  }, []);

  const handleOpenMySessions = useCallback(() => {
    setViewMySessions(true);
    setMySessions([]);
    // Pre-fill lookup email from form data or Google user
    const email = formData.email || googleUser?.email || '';
    setLookupEmail(email);
  }, [formData.email, googleUser]);

  const handleLookupSessions = useCallback(async () => {
    if (!lookupEmail) return;
    const sessions = await getMySessionsByEmail(lookupEmail);
    setMySessions(sessions);
  }, [lookupEmail, getMySessionsByEmail]);

  const handleCancelByEmail = useCallback(async (eventId) => {
    const ok = await cancelMySessionByEmail(eventId, lookupEmail);
    if (ok) {
      // Refresh the list
      const sessions = await getMySessionsByEmail(lookupEmail);
      setMySessions(sessions);
    }
  }, [lookupEmail, cancelMySessionByEmail, getMySessionsByEmail]);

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

            <div className="space-y-2 mb-5">
              <Button
                variant="secondary"
                className="rounded-lg w-full"
                onClick={handleConnectGoogle}
                loading={googleLoading}
              >
                {isGoogleConnected ? '✓ Google conectado' : 'Entrar com Google (opcional)'}
              </Button>
              {isGoogleConnected && googleUser && (
                <p className="text-xs text-warm-500 px-1 truncate">{googleUser.email}</p>
              )}
              {isGoogleConnected && (
                <Button
                  variant="ghost"
                  className="justify-start text-red-600 text-xs"
                  onClick={handleDisconnectGoogle}
                >
                  Desconectar Google
                </Button>
              )}
              {googleError && (
                <p className="text-xs text-red-500">{googleError}</p>
              )}
            </div>

            <div className="mb-5">
              <Button
                variant="ghost"
                className="justify-start w-full text-left"
                onClick={handleOpenMySessions}
              >
                Minhas direções
              </Button>
            </div>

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
            {!viewMySessions && <StepIndicator currentStep={step} />}

            {viewMySessions ? (
              <MySessionsPanel
                sessions={mySessions}
                loading={sessionsLoading}
                error={sessionsError}
                onReload={handleLookupSessions}
                onCancel={handleCancelByEmail}
                onClose={() => setViewMySessions(false)}
                emailMode={true}
                lookupEmail={lookupEmail}
                onLookupEmailChange={setLookupEmail}
                onLookupSubmit={handleLookupSessions}
              />
            ) : step === 1 ? (
              <DateTimePicker
                date={date}
                onDateChange={handleDateChange}
                slots={slots}
                loading={slotsLoading}
                error={slotsError}
                selectedTime={time}
                onTimeSelect={handleTimeSelect}
              />
            ) : null}

            {!viewMySessions && step === 2 && (
              <PersonalInfoForm
                formData={formData}
                onChange={handleFormDataChange}
                onSubmit={handleSubmit}
                onBack={() => setStep(1)}
                onConnectGoogle={handleConnectGoogle}
                loading={bookingLoading}
                submitError={bookingError}
                validationErrors={validationErrors}
                googleConnected={isGoogleConnected}
                googleLoading={googleLoading}
                googleError={googleError}
              />
            )}

            {!viewMySessions && step === 3 && (
              <BookingConfirmation
                priest={priest}
                date={date}
                time={time}
                name={formData.nome}
                onReset={handleReset}
                googleConnected={isGoogleConnected}
                attendeeInviteSent={bookingResult?.attendeeInviteSent}
                gcalLink={bookingResult?.gcalLink}
              />
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
