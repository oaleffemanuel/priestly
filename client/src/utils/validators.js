const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WHATSAPP_REGEX = /^\d{2}9\d{8}$/;

export function validateEmail(email) {
  if (!email || !email.trim()) return 'Informe seu e-mail.';
  if (!EMAIL_REGEX.test(email.trim())) return 'E-mail inválido. Use o formato nome@dominio.com.';
  return null;
}

export function validateWhatsApp(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return 'Informe seu WhatsApp.';
  if (!WHATSAPP_REGEX.test(digits)) return 'WhatsApp inválido. Use DDD + 9 + 8 dígitos (ex.: 31999999999).';
  return null;
}

export function validateName(name) {
  if (!name || !name.trim()) return 'Informe seu nome completo.';
  if (name.trim().length < 3) return 'Nome deve ter pelo menos 3 caracteres.';
  return null;
}
