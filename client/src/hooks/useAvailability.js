import { useEffect, useState } from 'react';
import axios from 'axios';
import { API_BASE } from '../utils/constants';
import { formatDate } from '../utils/formatters';

export default function useAvailability(date, priest) {
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    const fetchSlots = async () => {
      setLoading(true);
      setError('');

      try {
        const response = await axios.get(`${API_BASE}/disponibilidade`, {
          params: { data: formatDate(date), sacerdote: priest },
        });

        if (!cancelled) {
          setSlots(response.data?.availableSlots || []);
        }
      } catch {
        if (!cancelled) {
          setSlots([]);
          setError('Não foi possível carregar os horários. Verifique se o servidor está online.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchSlots();
    return () => { cancelled = true; };
  }, [date, priest]);

  return { slots, loading, error };
}
