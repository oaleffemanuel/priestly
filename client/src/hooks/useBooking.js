import { useState } from 'react';
import axios from 'axios';
import { API_BASE } from '../utils/constants';
import { onlyDigits } from '../utils/formatters';
import { validateEmail, validateWhatsApp, validateName } from '../utils/validators';

export default function useBooking() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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

  const submit = async ({ formData, date, time, priest }) => {
    setError('');
    setLoading(true);

    try {
      const [h, m] = time.split(':');
      const dateTime = new Date(date);
      dateTime.setHours(parseInt(h, 10), parseInt(m, 10), 0);

      await axios.post(`${API_BASE}/agendar`, {
        nome: formData.nome.trim(),
        email: formData.email.trim().toLowerCase(),
        telefone: onlyDigits(formData.telefone),
        dataHora: dateTime.toISOString(),
        sacerdote: priest,
        primeiraVez: formData.primeiraVez || false,
      });

      return true;
    } catch {
      setError('Erro ao conectar com o servidor. Tente novamente.');
      return false;
    } finally {
      setLoading(false);
    }
  };

  return { submit, validate, loading, error };
}
