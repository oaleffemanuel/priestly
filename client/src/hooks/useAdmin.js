import { useEffect, useState, useMemo, useCallback } from 'react';
import axios from 'axios';
import { API_BASE, ADMIN_TOKEN_KEY } from '../utils/constants';
import { onlyDigits } from '../utils/formatters';

export default function useAdmin() {
  const [token, setToken] = useState(localStorage.getItem(ADMIN_TOKEN_KEY) || '');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [period, setPeriod] = useState('month');
  const [filters, setFilters] = useState({ nome: '', email: '', telefone: '' });
  const [refreshTick, setRefreshTick] = useState(0);

  const axiosConfig = useMemo(
    () => ({ headers: { Authorization: `Bearer ${token}` } }),
    [token]
  );

  const login = useCallback(async (username, password) => {
    setLoginLoading(true);
    setLoginError('');

    try {
      const response = await axios.post(`${API_BASE}/auth/login`, { username, password });
      const newToken = response.data?.token;
      if (!newToken) throw new Error();

      localStorage.setItem(ADMIN_TOKEN_KEY, newToken);
      setToken(newToken);
      return true;
    } catch {
      setLoginError('Usuário ou senha inválidos.');
      return false;
    } finally {
      setLoginLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setToken('');
    setData(null);
  }, []);

  const cancelAppointment = useCallback(async (eventId, calendarId) => {
    if (!token) return false;
    try {
      await axios.post(`${API_BASE}/admin/cancelar`, { eventId, calendarId }, axiosConfig);
      // Refresh data after cancel
      setRefreshTick((t) => t + 1);
      return true;
    } catch (err) {
      if (err?.response?.status === 401) {
        logout();
      }
      return false;
    }
  }, [token, axiosConfig, logout]);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;

    const fetchData = async () => {
      setLoading(true);
      setError('');

      try {
        const response = await axios.get(`${API_BASE}/admin/agendamentos`, {
          ...axiosConfig,
          params: {
            period,
            nome: filters.nome,
            email: filters.email,
            telefone: onlyDigits(filters.telefone),
          },
        });

        if (!cancelled) setData(response.data);
      } catch (err) {
        if (cancelled) return;

        if (err?.response?.status === 401) {
          logout();
          setError('Sua sessão expirou. Faça login novamente.');
          return;
        }
        setData(null);
        setError('Não foi possível carregar o painel.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchData();
    return () => { cancelled = true; };
  }, [token, period, filters, axiosConfig, logout, refreshTick]);

  return {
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
  };
}
