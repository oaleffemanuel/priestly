export const API_BASE = process.env.REACT_APP_API_BASE_URL || 'http://localhost:3001';

export const ADMIN_TOKEN_KEY = 'priestly_admin_token';
export const BOOKING_PROFILE_KEY = 'priestly_booking_profile';
export const BOOKING_PROFILES_KEY = 'priestly_booking_profiles';
export const GOOGLE_CALENDAR_TOKEN_KEY = 'priestly_google_calendar_token';
export const GOOGLE_CALENDAR_SCOPE = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/calendar.events'
].join(' ');
export const GOOGLE_OAUTH_CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID || '';

export const PRIESTS = [
  { id: 'pe-alexandre', name: 'Pe Alexandre Lugli' },
  { id: 'pe-luciano', name: 'Pe Luciano Guimarães' },
];
