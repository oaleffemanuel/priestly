import { GOOGLE_CALENDAR_SCOPE, GOOGLE_OAUTH_CLIENT_ID } from './constants';

function parseHashParams(hash) {
  const raw = String(hash || '').replace(/^#/, '');
  const params = new URLSearchParams(raw);
  return {
    accessToken: params.get('access_token') || '',
    expiresIn: Number(params.get('expires_in') || 0),
    state: params.get('state') || '',
    error: params.get('error') || '',
  };
}

export function hasValidGoogleToken(tokenData) {
  if (!tokenData?.accessToken || !tokenData?.expiresAt) return false;
  return Number(tokenData.expiresAt) > Date.now() + 30_000;
}

export function connectGoogleCalendarWithPopup() {
  return new Promise((resolve, reject) => {
    if (!GOOGLE_OAUTH_CLIENT_ID) {
      reject(new Error('REACT_APP_GOOGLE_CLIENT_ID não configurado.'));
      return;
    }

    const state = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const redirectUri = window.location.origin + window.location.pathname;
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', GOOGLE_OAUTH_CLIENT_ID);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'token');
    authUrl.searchParams.set('scope', GOOGLE_CALENDAR_SCOPE);
    authUrl.searchParams.set('include_granted_scopes', 'true');
    authUrl.searchParams.set('prompt', 'consent');
    authUrl.searchParams.set('state', state);

    const popup = window.open(
      authUrl.toString(),
      'priestly-google-oauth',
      'width=520,height=680,menubar=no,toolbar=no,status=no'
    );

    if (!popup) {
      reject(new Error('Não foi possível abrir o popup do Google.'));
      return;
    }

    const timer = window.setInterval(() => {
      if (popup.closed) {
        window.clearInterval(timer);
        reject(new Error('Conexão com Google cancelada.'));
        return;
      }

      let popupHref = '';
      let popupHash = '';
      try {
        popupHref = popup.location.href;
        popupHash = popup.location.hash || '';
      } catch {
        return;
      }

      if (!popupHref.startsWith(redirectUri) || !popupHash) return;

      const data = parseHashParams(popupHash);
      if (data.state !== state) {
        window.clearInterval(timer);
        popup.close();
        reject(new Error('Falha de validação no OAuth.'));
        return;
      }

      if (data.error) {
        window.clearInterval(timer);
        popup.close();
        reject(new Error(`Google OAuth falhou: ${data.error}`));
        return;
      }

      window.clearInterval(timer);
      popup.close();
      resolve({
        accessToken: data.accessToken,
        expiresAt: Date.now() + data.expiresIn * 1000,
      });
    }, 400);
  });
}
