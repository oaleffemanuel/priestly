import { useState, useCallback } from 'react';
import axios from 'axios';
import { API_BASE } from '../utils/constants';
import { onlyDigits } from '../utils/formatters';
import { validateEmail, validateWhatsApp, validateName } from '../utils/validators';

export default function useBooking() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState('');

  const validate = (formData) => {
    const errors = {};
    const nameErr = validateName(formData.nome);
    const emailErr = validateEmail(formData.email);
    const phoneErr = validateWhatsApp(formData.telefone);

    if (nameErr) errors.nome = nameErr;
    if (emailErr) errors.email = emailErr;
    if (phoneErr) errors.telefone = phoneErr;

    return Object.keys(errors).length > 0 ? errors : null;
  };

  const submit = async ({ formData, date, time, priest, googleAccessToken }) => {
    setError('');
    setLoading(true);

    try {
      const [h, m] = time.split(':');
      const dateTime = new Date(date);
      dateTime.setHours(parseInt(h, 10), parseInt(m, 10), 0, 0);

      const response = await axios.post(`${API_BASE}/agendar`, {
        nome: formData.nome.trim(),
        email: formData.email.trim().toLowerCase(),
        telefone: onlyDigits(formData.telefone),
        dataHora: dateTime.toISOString(),
        sacerdote: priest,
        primeiraVez: formData.primeiraVez || false,
        googleAccessToken: googleAccessToken || '',
      });

      return {
        success: true,
        booking: response.data?.booking || null,
        attendeeInviteSent: response.data?.attendeeInviteSent ?? false,
        gcalLink: response.data?.gcalLink || null,
      };
    } catch (err) {
      setError(err?.response?.data?.error || 'Erro ao conectar com o servidor. Tente novamente.');
      return { success: false };
    } finally {
      setLoading(false);
    }
  };

  const authConfig = (googleAccessToken) => ({
    headers: { Authorization: `Bearer ${googleAccessToken}` }
  });

  const getGoogleSession = useCallback(async (googleAccessToken) => {
    if (!googleAccessToken) return null;
    try {
      const response = await axios.get(`${API_BASE}/auth/google/session`, authConfig(googleAccessToken));
      return response.data?.user || null;
    } catch {
      return null;
    }
  }, []);

  // Google-auth based sessions
  const getMySessions = async (googleAccessToken) => {
    if (!googleAccessToken) return [];
    setSessionsLoading(true);
    setSessionsError('');
    try {
      const response = await axios.get(`${API_BASE}/minhas-direcoes`, authConfig(googleAccessToken));
      return response.data?.sessions || [];
    } catch (err) {
      setSessionsError(err?.response?.data?.error || 'Não foi possível carregar suas direções.');
      return [];
    } finally {
      setSessionsLoading(false);
    }
  };

  // Email-based sessions (no Google auth needed)
  const getMySessionsByEmail = async (email) => {
    if (!email) return [];
    setSessionsLoading(true);
    setSessionsError('');
    try {
      const response = await axios.get(`${API_BASE}/minhas-direcoes-email`, {
        params: { email: email.trim().toLowerCase() }
      });
      return response.data?.sessions || [];
    } catch (err) {
      setSessionsError(err?.response?.data?.error || 'Não foi possível carregar suas direções.');
      return [];
    } finally {
      setSessionsLoading(false);
    }
  };

  const cancelMySession = async (googleAccessToken, eventId) => {
    if (!googleAccessToken || !eventId) return false;
    try {
      await axios.post(`${API_BASE}/minhas-direcoes/${eventId}/cancelar`, {}, authConfig(googleAccessToken));
      return true;
    } catch (err) {
      setSessionsError(err?.response?.data?.error || 'Não foi possível cancelar esta direção.');
      return false;
    }
  };

  // Email-based cancellation (no Google auth needed)
  const cancelMySessionByEmail = async (eventId, email) => {
    if (!eventId || !email) return false;
    try {
      await axios.post(`${API_BASE}/cancelar-por-email`, {
        eventId,
        email: email.trim().toLowerCase()
      });
      return true;
    } catch (err) {
      setSessionsError(err?.response?.data?.error || 'Não foi possível cancelar esta direção.');
      return false;
    }
  };

  const rescheduleMySession = async (googleAccessToken, eventId, novaDataHora) => {
    if (!googleAccessToken || !eventId || !novaDataHora) return false;
    try {
      await axios.post(
        `${API_BASE}/minhas-direcoes/${eventId}/reagendar`,
        { novaDataHora },
        authConfig(googleAccessToken)
      );
      return true;
    } catch (err) {
      setSessionsError(err?.response?.data?.error || 'Não foi possível reagendar esta direção.');
      return false;
    }
  };

  return {
    submit,
    getGoogleSession,
    getMySessions,
    getMySessionsByEmail,
    cancelMySession,
    cancelMySessionByEmail,
    rescheduleMySession,
    validate,
    loading,
    error,
    sessionsLoading,
    sessionsError
  };
}
