const express = require('express');
const { google } = require('googleapis');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
require('dotenv').config();

let fileCreds = {};
try {
  fileCreds = require('./credentials.js');
} catch (error) {
  fileCreds = {};
}

const app = express();
app.use(cors());
app.use(express.json());

const DB_PATH = process.env.SQLITE_DB_PATH || path.join(__dirname, 'priestly.db');
const db = new sqlite3.Database(DB_PATH);

function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      return resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function dbGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      return resolve(row || null);
    });
  });
}

function dbAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      return resolve(rows || []);
    });
  });
}

async function initializeLocalDatabase() {
  await dbRun('PRAGMA journal_mode = WAL');
  await dbRun('PRAGMA foreign_keys = ON');
  await dbRun(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT,
      telefone TEXT NOT NULL UNIQUE,
      primeira_vez INTEGER DEFAULT 0,
      booking_count INTEGER DEFAULT 0,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL
    )
  `);
  await dbRun(`
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id TEXT NOT NULL UNIQUE,
      calendar_id TEXT NOT NULL,
      user_event_id TEXT,
      user_google_sub TEXT,
      user_google_email TEXT,
      user_google_name TEXT,
      nome TEXT NOT NULL,
      email TEXT NOT NULL,
      telefone TEXT NOT NULL,
      sacerdote TEXT NOT NULL,
      data_hora TEXT NOT NULL,
      primeira_vez INTEGER DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      canceled_at TEXT
    )
  `);
  await dbRun('CREATE INDEX IF NOT EXISTS idx_bookings_data_hora ON bookings(data_hora)');
  await dbRun('CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status)');
  await dbRun('CREATE INDEX IF NOT EXISTS idx_bookings_email ON bookings(email)');
  await dbRun('CREATE INDEX IF NOT EXISTS idx_bookings_telefone ON bookings(telefone)');
  await dbRun(`
    CREATE TABLE IF NOT EXISTS app_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      google_sub TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      nome TEXT,
      picture TEXT,
      last_login_at TEXT NOT NULL
    )
  `);

  const alterStatements = [
    'ALTER TABLE bookings ADD COLUMN user_event_id TEXT',
    'ALTER TABLE bookings ADD COLUMN user_google_sub TEXT',
    'ALTER TABLE bookings ADD COLUMN user_google_email TEXT',
    'ALTER TABLE bookings ADD COLUMN user_google_name TEXT'
  ];
  for (const stmt of alterStatements) {
    try {
      await dbRun(stmt);
    } catch (error) {
      if (!String(error?.message || '').includes('duplicate column name')) throw error;
    }
  }

  await dbRun('CREATE INDEX IF NOT EXISTS idx_bookings_user_sub ON bookings(user_google_sub)');
}

const PRIMARY_CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID || fileCreds.calendar_id;
const SECONDARY_CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID_PADRE2 || fileCreds.calendar_id_padre2 || null;
const SPREADSHEET_ID = process.env.GOOGLE_SPREADSHEET_ID || fileCreds.spreadsheet_id || null;
const GOOGLE_CLIENT_EMAIL = process.env.GOOGLE_CLIENT_EMAIL || fileCreds.client_email;
const GOOGLE_PRIVATE_KEY = (process.env.GOOGLE_PRIVATE_KEY || fileCreds.private_key || '').replace(/\\n/g, '\n');
const GOOGLE_OAUTH_CLIENT_ID = process.env.GOOGLE_OAUTH_CLIENT_ID || '';
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-change-me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';
const SLOT_INTERVAL_MINUTES = 20;
const BUSINESS_START_HOUR = 8;
const BUSINESS_END_HOUR = 20;
const BUSINESS_END_MINUTE = 40; // Last slot at 20:40
const LUNCH_START_MINUTES = 13 * 60;
const LUNCH_END_MINUTES = 14 * 60 + 40;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WHATSAPP_REGEX = /^\d{2}9\d{8}$/;
const PRIEST_A = "Pe Alexandre Lugli";
const PRIEST_B = "Pe Luciano Guimarães";

if (!GOOGLE_CLIENT_EMAIL || !GOOGLE_PRIVATE_KEY || !PRIMARY_CALENDAR_ID) {
  console.error('Configuração ausente. Defina GOOGLE_CLIENT_EMAIL, GOOGLE_PRIVATE_KEY e GOOGLE_CALENDAR_ID no .env.');
  process.exit(1);
}

// Startup config log (safe — no secrets)
console.log('=== PRIESTLY CONFIG ===');
console.log('Service Account:', GOOGLE_CLIENT_EMAIL);
console.log('Padre 1 Calendar:', PRIMARY_CALENDAR_ID);
console.log('Padre 2 Calendar:', SECONDARY_CALENDAR_ID || '(usando calendario do Padre 1)');
console.log('Spreadsheet:', SPREADSHEET_ID || '(desabilitado)');
console.log('Admin User:', ADMIN_USERNAME);
console.log('OAuth Client ID:', GOOGLE_OAUTH_CLIENT_ID ? `${GOOGLE_OAUTH_CLIENT_ID.slice(0, 20)}...` : '(nao configurado)');
console.log('======================');

function createAdminToken(username) {
  return jwt.sign({ username, role: 'admin' }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function requireAdminAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Nao autenticado.' });
  }

  const token = authHeader.replace('Bearer ', '').trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.admin = decoded;
    return next();
  } catch (error) {
    return res.status(401).json({ error: 'Token invalido ou expirado.' });
  }
}

async function getGoogleUserFromAccessToken(accessToken) {
  const userAuth = new google.auth.OAuth2(GOOGLE_OAUTH_CLIENT_ID || undefined);
  userAuth.setCredentials({ access_token: String(accessToken || '') });
  try {
    const response = await oauth2Api.userinfo.get({ auth: userAuth });
    const data = response.data || {};

    if (!data.id || !data.email) {
      throw new Error('Google user info ausente para o token informado.');
    }

    return {
      googleSub: String(data.id),
      email: String(data.email).toLowerCase(),
      nome: data.name ? String(data.name) : '',
      picture: data.picture ? String(data.picture) : ''
    };
  } catch (error) {
    const tokenInfo = await oauth2Api.tokeninfo({ access_token: String(accessToken || '') });
    const data = tokenInfo.data || {};
    if (!data.user_id || !data.email) {
      throw new Error('Token Google sem escopos de perfil/email. Reconecte sua conta Google.');
    }

    return {
      googleSub: String(data.user_id),
      email: String(data.email).toLowerCase(),
      nome: '',
      picture: ''
    };
  }
}

async function requireGoogleUserAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Nao autenticado com Google.' });
  }

  const accessToken = authHeader.replace('Bearer ', '').trim();
  if (!accessToken) {
    return res.status(401).json({ error: 'Token Google ausente.' });
  }

  try {
    const googleUser = await getGoogleUserFromAccessToken(accessToken);
    await upsertAppUser(googleUser);
    req.googleUser = googleUser;
    req.googleAccessToken = accessToken;
    return next();
  } catch (error) {
    return res.status(401).json({ error: 'Token Google invalido ou expirado.' });
  }
}

function getCalendarIdForPriest(sacerdote) {
  const agendas = {
    [PRIEST_A]: PRIMARY_CALENDAR_ID,
    [PRIEST_B]: SECONDARY_CALENDAR_ID || PRIMARY_CALENDAR_ID
  };
  return agendas[sacerdote] || PRIMARY_CALENDAR_ID;
}

function getPriestByCalendarId(calendarId) {
  if (calendarId === PRIMARY_CALENDAR_ID) return PRIEST_A;
  if (calendarId === SECONDARY_CALENDAR_ID) return PRIEST_B;
  return 'Sacerdote';
}

function generateTimeSlots() {
  const slots = [];

  for (let hour = BUSINESS_START_HOUR; hour <= BUSINESS_END_HOUR; hour++) {
    for (let minute = 0; minute < 60; minute += SLOT_INTERVAL_MINUTES) {
      if (hour === BUSINESS_END_HOUR && minute > BUSINESS_END_MINUTE) continue;

      const totalMinutes = hour * 60 + minute;
      if (totalMinutes >= LUNCH_START_MINUTES && totalMinutes < LUNCH_END_MINUTES) {
        continue;
      }

      const hh = String(hour).padStart(2, '0');
      const mm = String(minute).padStart(2, '0');
      slots.push(`${hh}:${mm}`);
    }
  }

  return slots;
}

function hasOverlap(slotStart, slotEnd, busyStart, busyEnd) {
  return slotStart < busyEnd && slotEnd > busyStart;
}

function normalizeText(value = '') {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function parseDescriptionField(description = '', label) {
  const re = new RegExp(`${label}:\\s*(.+)`, 'i');
  const match = String(description).match(re);
  return match ? match[1].trim() : '';
}

function parseSummary(summary = '') {
  const match = String(summary).match(/^DIREÇÃO:\s*(.*?)\s*\((.*?)\)\s*$/i);
  if (!match) return { nome: '', sacerdote: '' };
  return { nome: match[1].trim(), sacerdote: match[2].trim() };
}

function getDateRangeByPeriod(period = 'month', referenceDateRaw) {
  const now = referenceDateRaw ? new Date(`${referenceDateRaw}T00:00:00-03:00`) : new Date();
  const periodKey = normalizeText(period);
  const start = new Date(now);
  const end = new Date(now);

  if (periodKey === 'week' || periodKey === 'semana') {
    const day = start.getDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    start.setDate(start.getDate() + diffToMonday);
    start.setHours(0, 0, 0, 0);
    end.setTime(start.getTime());
    end.setDate(end.getDate() + 7);
    return { start, end, period: 'week' };
  }

  if (periodKey === 'semester' || periodKey === 'semestre') {
    const month = start.getMonth();
    const semesterStartMonth = month < 6 ? 0 : 6;
    start.setMonth(semesterStartMonth, 1);
    start.setHours(0, 0, 0, 0);
    end.setTime(start.getTime());
    end.setMonth(semesterStartMonth + 6, 1);
    return { start, end, period: 'semester' };
  }

  if (periodKey === 'year' || periodKey === 'ano') {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
    end.setTime(start.getTime());
    end.setFullYear(start.getFullYear() + 1);
    return { start, end, period: 'year' };
  }

  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  end.setTime(start.getTime());
  end.setMonth(start.getMonth() + 1);
  return { start, end, period: 'month' };
}

async function saveLocalBooking(data) {
  const nowIso = new Date().toISOString();
  await dbRun(
    `INSERT OR REPLACE INTO bookings (
      event_id, calendar_id, user_event_id, user_google_sub, user_google_email, user_google_name, nome, email, telefone, sacerdote, data_hora, primeira_vez, status, created_at, canceled_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, NULL)`,
    [
      data.eventId,
      data.calendarId,
      data.userEventId || null,
      data.userGoogleSub || null,
      data.userGoogleEmail || null,
      data.userGoogleName || null,
      data.nome,
      data.email,
      data.telefone,
      data.sacerdote,
      data.dataHora,
      data.primeiraVez ? 1 : 0,
      nowIso
    ]
  );
}

async function upsertLocalUser(data) {
  const nowIso = new Date().toISOString();
  await dbRun(
    `INSERT INTO users (nome, email, telefone, primeira_vez, booking_count, first_seen_at, last_seen_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)
     ON CONFLICT(telefone) DO UPDATE SET
       nome = excluded.nome,
       email = excluded.email,
       primeira_vez = users.primeira_vez,
       booking_count = users.booking_count + 1,
       last_seen_at = excluded.last_seen_at`,
    [
      data.nome,
      data.email,
      data.telefone,
      data.primeiraVez ? 1 : 0,
      nowIso,
      nowIso
    ]
  );
}

async function upsertAppUser(data) {
  await dbRun(
    `INSERT INTO app_users (google_sub, email, nome, picture, last_login_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(google_sub) DO UPDATE SET
       email = excluded.email,
       nome = excluded.nome,
       picture = excluded.picture,
       last_login_at = excluded.last_login_at`,
    [
      data.googleSub,
      data.email,
      data.nome || null,
      data.picture || null,
      new Date().toISOString()
    ]
  );
}

async function markBookingAsCanceled(eventId, calendarId) {
  await dbRun(
    `UPDATE bookings
      SET status = 'canceled', canceled_at = ?
      WHERE event_id = ? AND calendar_id = ?`,
    [new Date().toISOString(), eventId, calendarId]
  );
}

async function getDashboardDataFromDb({ start, end, period, nome, email, telefone }) {
  const nomeFilter = normalizeText(nome);
  const emailFilter = normalizeText(email);
  const telefoneFilter = String(telefone || '').replace(/\D/g, '');

  const rows = await dbAll(
    `SELECT event_id AS id, calendar_id AS calendarId, nome, email, telefone, sacerdote, data_hora AS dataHora, primeira_vez AS primeiraVez
     FROM bookings
     WHERE status = 'active'
       AND data_hora >= ?
       AND data_hora < ?
       AND (? = '' OR lower(nome) LIKE '%' || ? || '%')
       AND (? = '' OR lower(email) LIKE '%' || ? || '%')
       AND (? = '' OR telefone LIKE '%' || ? || '%')
     ORDER BY data_hora ASC`,
    [
      start.toISOString(),
      end.toISOString(),
      nomeFilter,
      nomeFilter,
      emailFilter,
      emailFilter,
      telefoneFilter,
      telefoneFilter
    ]
  );

  const byPriest = {
    [PRIEST_A]: 0,
    [PRIEST_B]: 0
  };

  const personCounter = new Map();
  rows.forEach((item) => {
    byPriest[item.sacerdote] = (byPriest[item.sacerdote] || 0) + 1;
    const uniqueKey = item.email || item.telefone || normalizeText(item.nome);
    const prev = personCounter.get(uniqueKey) || {
      nome: item.nome,
      email: item.email,
      telefone: item.telefone,
      total: 0
    };
    prev.total += 1;
    personCounter.set(uniqueKey, prev);
  });

  return {
    meta: {
      period,
      start: start.toISOString(),
      end: end.toISOString()
    },
    totals: {
      direcoesNoPeriodo: rows.length,
      pessoasUnicas: personCounter.size
    },
    byPriest,
    peopleRanking: Array.from(personCounter.values()).sort((a, b) => b.total - a.total),
    appointments: rows
  };
}

// Configuração da Autenticação (A mesma que funcionou no teste!)
const auth = new google.auth.GoogleAuth({
  credentials: {
    client_email: GOOGLE_CLIENT_EMAIL,
    private_key: GOOGLE_PRIVATE_KEY,
  },
  scopes: [
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/spreadsheets',
  ],
});

const calendar = google.calendar({ version: 'v3' });
const sheets = google.sheets({ version: 'v4' });
const oauth2Api = google.oauth2({ version: 'v2' });

initializeLocalDatabase()
  .then(() => console.log(`🗄️ SQLite inicializado em: ${DB_PATH}`))
  .catch((error) => {
    console.error('Falha ao inicializar SQLite:', error?.message || error);
    process.exit(1);
  });

async function appendToAgendamentosSheet(authClient, data) {
  if (!SPREADSHEET_ID) return;

  await sheets.spreadsheets.values.append({
    auth: authClient,
    spreadsheetId: SPREADSHEET_ID,
    range: 'Agendamentos!A:G',
    valueInputOption: 'USER_ENTERED',
    resource: {
      values: [[
        new Date().toISOString(),
        data.nome,
        data.email,
        data.telefone,
        data.sacerdote,
        data.dataHora,
        data.primeiraVez ? 'Sim' : 'Não',
      ]],
    },
  });
}

async function upsertUsuario(authClient, data) {
  if (!SPREADSHEET_ID) return;

  const response = await sheets.spreadsheets.values.get({
    auth: authClient,
    spreadsheetId: SPREADSHEET_ID,
    range: 'Usuarios!A:F',
  });

  const rows = response.data.values || [];
  const existingIndex = rows.findIndex((row, i) =>
    i > 0 && (row[1] === data.email || row[2] === data.telefone)
  );

  if (existingIndex >= 0) {
    const currentCount = parseInt(rows[existingIndex][4] || '0', 10);
    await sheets.spreadsheets.values.update({
      auth: authClient,
      spreadsheetId: SPREADSHEET_ID,
      range: `Usuarios!E${existingIndex + 1}:F${existingIndex + 1}`,
      valueInputOption: 'USER_ENTERED',
      resource: { values: [[currentCount + 1, new Date().toISOString()]] },
    });
  } else {
    await sheets.spreadsheets.values.append({
      auth: authClient,
      spreadsheetId: SPREADSHEET_ID,
      range: 'Usuarios!A:F',
      valueInputOption: 'USER_ENTERED',
      resource: {
        values: [[
          data.nome,
          data.email,
          data.telefone,
          data.primeiraVez ? 'Sim' : 'Não',
          1,
          new Date().toISOString(),
        ]],
      },
    });
  }
}

app.post('/auth/login', (req, res) => {
  const { username, password } = req.body || {};

  if (!username || !password) {
    return res.status(400).json({ error: 'Usuario e senha sao obrigatorios.' });
  }

  const validUser = String(username).trim() === ADMIN_USERNAME;
  const validPass = String(password) === ADMIN_PASSWORD;
  if (!validUser || !validPass) {
    return res.status(401).json({ error: 'Credenciais invalidas.' });
  }

  const token = createAdminToken(ADMIN_USERNAME);
  return res.json({ token, tokenType: 'Bearer', expiresIn: JWT_EXPIRES_IN });
});

app.get('/auth/me', requireAdminAuth, (req, res) => {
  res.json({ username: req.admin.username, role: req.admin.role });
});

app.get('/auth/google/session', requireGoogleUserAuth, async (req, res) => {
  res.json({
    authenticated: true,
    user: {
      sub: req.googleUser.googleSub,
      email: req.googleUser.email,
      name: req.googleUser.nome || '',
      picture: req.googleUser.picture || ''
    }
  });
});

app.get('/minhas-direcoes', requireGoogleUserAuth, async (req, res) => {
  try {
    const rows = await dbAll(
      `SELECT
        event_id AS eventId,
        user_event_id AS userEventId,
        calendar_id AS calendarId,
        nome,
        email,
        telefone,
        sacerdote,
        data_hora AS dataHora,
        status
      FROM bookings
      WHERE user_google_sub = ?
        AND status = 'active'
      ORDER BY data_hora ASC`,
      [req.googleUser.googleSub]
    );
    return res.json({ sessions: rows });
  } catch (error) {
    return res.status(500).json({
      error: 'Erro ao buscar suas direcoes',
      details: error?.message || 'Erro inesperado'
    });
  }
});

app.post('/minhas-direcoes/:eventId/cancelar', requireGoogleUserAuth, async (req, res) => {
  const { eventId } = req.params;
  try {
    const booking = await dbGet(
      `SELECT event_id, calendar_id, user_event_id, user_google_sub, status
       FROM bookings
       WHERE event_id = ?`,
      [String(eventId)]
    );

    if (!booking || booking.user_google_sub !== req.googleUser.googleSub) {
      return res.status(404).json({ error: 'Direcao nao encontrada para este usuario.' });
    }
    if (booking.status !== 'active') {
      return res.status(400).json({ error: 'Direcao ja cancelada.' });
    }

    const priestAuth = await auth.getClient();
    await calendar.events.delete({
      auth: priestAuth,
      calendarId: booking.calendar_id,
      eventId: booking.event_id
    });

    if (booking.user_event_id) {
      const userAuth = new google.auth.OAuth2(GOOGLE_OAUTH_CLIENT_ID || undefined);
      userAuth.setCredentials({ access_token: req.googleAccessToken });
      try {
        await calendar.events.delete({
          auth: userAuth,
          calendarId: 'primary',
          eventId: booking.user_event_id
        });
      } catch (error) {
        // Non-blocking: user may have already removed event.
      }
    }

    await markBookingAsCanceled(booking.event_id, booking.calendar_id);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({
      error: 'Erro ao cancelar direcao',
      details: error?.message || 'Erro inesperado'
    });
  }
});

app.post('/minhas-direcoes/:eventId/reagendar', requireGoogleUserAuth, async (req, res) => {
  const { eventId } = req.params;
  const { novaDataHora } = req.body || {};
  if (!novaDataHora) {
    return res.status(400).json({ error: 'novaDataHora e obrigatorio.' });
  }

  const newStart = new Date(novaDataHora);
  if (Number.isNaN(newStart.getTime())) {
    return res.status(400).json({ error: 'novaDataHora invalida.' });
  }
  const newEnd = new Date(newStart.getTime() + 20 * 60000);

  try {
    const booking = await dbGet(
      `SELECT event_id, calendar_id, user_event_id, user_google_sub, status
       FROM bookings
       WHERE event_id = ?`,
      [String(eventId)]
    );

    if (!booking || booking.user_google_sub !== req.googleUser.googleSub) {
      return res.status(404).json({ error: 'Direcao nao encontrada para este usuario.' });
    }
    if (booking.status !== 'active') {
      return res.status(400).json({ error: 'Direcao ja cancelada.' });
    }

    const priestAuth = await auth.getClient();
    await calendar.events.patch({
      auth: priestAuth,
      calendarId: booking.calendar_id,
      eventId: booking.event_id,
      resource: {
        start: { dateTime: newStart.toISOString(), timeZone: 'America/Sao_Paulo' },
        end: { dateTime: newEnd.toISOString(), timeZone: 'America/Sao_Paulo' }
      },
      sendUpdates: 'all',
      sendNotifications: true
    });

    if (booking.user_event_id) {
      const userAuth = new google.auth.OAuth2(GOOGLE_OAUTH_CLIENT_ID || undefined);
      userAuth.setCredentials({ access_token: req.googleAccessToken });
      await calendar.events.patch({
        auth: userAuth,
        calendarId: 'primary',
        eventId: booking.user_event_id,
        resource: {
          start: { dateTime: newStart.toISOString(), timeZone: 'America/Sao_Paulo' },
          end: { dateTime: newEnd.toISOString(), timeZone: 'America/Sao_Paulo' }
        },
        sendUpdates: 'none',
        sendNotifications: false
      });
    }

    await dbRun(
      'UPDATE bookings SET data_hora = ? WHERE event_id = ?',
      [newStart.toISOString(), booking.event_id]
    );

    return res.json({ success: true, dataHora: newStart.toISOString() });
  } catch (error) {
    return res.status(500).json({
      error: 'Erro ao reagendar direcao',
      details: error?.message || 'Erro inesperado'
    });
  }
});

// ROTA PARA CRIAR O AGENDAMENTO
app.post('/agendar', async (req, res) => {
  const {
    nome,
    email,
    telefone,
    dataHora,
    sacerdote,
    primeiraVez,
    googleAccessToken = ''
  } = req.body;

  console.log('[AGENDAR] Recebido:', { nome, email: email ? '***' : '', telefone: telefone ? '***' : '', dataHora, sacerdote, primeiraVez, hasGoogleToken: Boolean(googleAccessToken) });

  if (!nome || !telefone || !dataHora || !sacerdote) {
    return res.status(400).json({ error: 'Campos obrigatorios ausentes.' });
  }

  // Resolve email: use provided email, or try Google token, or fail
  let emailNormalizado = String(email || '').trim().toLowerCase();
  let googleUser = null;
  let userGoogleSub = '';

  if (googleAccessToken) {
    try {
      googleUser = await getGoogleUserFromAccessToken(googleAccessToken);
      await upsertAppUser(googleUser);
      if (!emailNormalizado) emailNormalizado = googleUser.email;
      userGoogleSub = googleUser.googleSub;
    } catch (error) {
      console.warn('[AGENDAR] Google token invalido, continuando com email do formulario:', error?.message);
    }
  }

  if (!emailNormalizado || !EMAIL_REGEX.test(emailNormalizado)) {
    return res.status(400).json({ error: 'Email valido e obrigatorio.' });
  }

  const telefoneNumerico = String(telefone).replace(/\D/g, '');

  if (!WHATSAPP_REGEX.test(telefoneNumerico)) {
    return res.status(400).json({ error: 'WhatsApp invalido. Use DDD + 9 + 8 digitos (11 numeros).' });
  }

  const calendarId = getCalendarIdForPriest(sacerdote);

  try {
    const authClient = await auth.getClient();
    console.log('[AGENDAR] Google Auth OK. Criando evento no calendario:', calendarId);

    const startTime = new Date(dataHora);
    const endTime = new Date(startTime.getTime() + SLOT_INTERVAL_MINUTES * 60000);

    const nomeFormatado = String(nome).trim();
    const whatsappFormatado = `(${telefoneNumerico.slice(0, 2)}) ${telefoneNumerico.slice(2, 7)}-${telefoneNumerico.slice(7)}`;

    const event = {
      summary: `Direção Espiritual - ${nomeFormatado}`,
      description: [
        `Nome: ${nomeFormatado}`,
        `Email: ${emailNormalizado}`,
        `WhatsApp: ${whatsappFormatado}`,
        `Primeira vez: ${primeiraVez ? 'Sim' : 'Não'}`,
        `Sacerdote: ${sacerdote}`,
        '',
        'Agendado via Priestly App'
      ].join('\n'),
      start: { dateTime: startTime.toISOString(), timeZone: 'America/Sao_Paulo' },
      end: { dateTime: endTime.toISOString(), timeZone: 'America/Sao_Paulo' },
      attendees: [
        { email: emailNormalizado, displayName: nomeFormatado }
      ],
      guestsCanModify: false,
      guestsCanSeeOtherGuests: false,
    };

    // sendUpdates: 'all' sends a Google Calendar invite email to the attendee
    let createdEvent;
    let attendeeInviteSent = true;
    try {
      createdEvent = await calendar.events.insert({
        auth: authClient,
        calendarId,
        resource: event,
        sendUpdates: 'all',
      });
      console.log('[AGENDAR] Evento criado COM convite por email:', createdEvent.data?.id);
    } catch (inviteError) {
      // Service accounts on free Google accounts may not be able to send invites.
      // Fallback: create event without attendees.
      console.warn('[AGENDAR] Falha ao criar com convite (tentando sem attendees):', inviteError?.message);
      attendeeInviteSent = false;
      const eventNoAttendees = { ...event };
      delete eventNoAttendees.attendees;
      createdEvent = await calendar.events.insert({
        auth: authClient,
        calendarId,
        resource: eventNoAttendees,
        sendUpdates: 'none',
      });
      console.log('[AGENDAR] Evento criado SEM convite (fallback):', createdEvent.data?.id);
    }

    // Try to create event on user's personal Google Calendar (non-blocking)
    let userCalendarEventId = '';
    let userCalendarSyncWarning;
    if (googleAccessToken) {
      try {
        const userAuth = new google.auth.OAuth2(GOOGLE_OAUTH_CLIENT_ID || undefined);
        userAuth.setCredentials({ access_token: String(googleAccessToken) });
        const userEvent = await calendar.events.insert({
          auth: userAuth,
          calendarId: 'primary',
          resource: {
            summary: `Direção Espiritual com ${sacerdote}`,
            description: `Agendamento Priestly\nSacerdote: ${sacerdote}\nNome: ${nomeFormatado}\nContato: ${emailNormalizado}`,
            start: { dateTime: startTime.toISOString(), timeZone: 'America/Sao_Paulo' },
            end: { dateTime: endTime.toISOString(), timeZone: 'America/Sao_Paulo' },
            extendedProperties: {
              private: {
                priestlyPriestEventId: createdEvent.data?.id || '',
                priestlyPriestCalendarId: calendarId
              }
            }
          },
          sendUpdates: 'none',
          sendNotifications: false
        });
        userCalendarEventId = userEvent.data?.id || '';
        console.log('[AGENDAR] Evento criado no calendario pessoal do usuario:', userCalendarEventId);
      } catch (userCalendarError) {
        console.warn('[AGENDAR] Falha ao criar evento no calendario pessoal (nao-bloqueante):', userCalendarError?.message);
        userCalendarSyncWarning = 'Nao foi possivel salvar no seu Google Calendar pessoal, mas o agendamento foi criado com sucesso.';
      }
    }

    // Write to Google Sheets (non-blocking)
    try {
      await appendToAgendamentosSheet(authClient, {
        nome: nomeFormatado,
        email: emailNormalizado,
        telefone: telefoneNumerico,
        sacerdote,
        dataHora: startTime.toISOString(),
        primeiraVez: primeiraVez || false,
      });
      await upsertUsuario(authClient, {
        nome: nomeFormatado,
        email: emailNormalizado,
        telefone: telefoneNumerico,
        primeiraVez: primeiraVez || false,
      });
    } catch (sheetsError) {
      console.warn('[AGENDAR] Sheets write failed (non-blocking):', sheetsError?.message);
    }

    // Write to local SQLite (non-blocking)
    try {
      await saveLocalBooking({
        eventId: createdEvent.data?.id || '',
        calendarId,
        userEventId: userCalendarEventId,
        userGoogleSub: userGoogleSub,
        userGoogleEmail: emailNormalizado,
        userGoogleName: googleUser?.nome || nomeFormatado,
        nome: nomeFormatado,
        email: emailNormalizado,
        telefone: telefoneNumerico,
        sacerdote,
        dataHora: startTime.toISOString(),
        primeiraVez: primeiraVez || false
      });
      await upsertLocalUser({
        nome: nomeFormatado,
        email: emailNormalizado,
        telefone: telefoneNumerico,
        primeiraVez: primeiraVez || false
      });
      console.log('[AGENDAR] Salvo no SQLite com sucesso.');
    } catch (dbError) {
      console.warn('[AGENDAR] SQLite write failed (non-blocking):', dbError?.message || dbError);
    }

    console.log('[AGENDAR] Agendamento concluido com sucesso para:', nomeFormatado);

    // Generate a "Add to Google Calendar" link as fallback if invite wasn't sent
    const gcalLink = !attendeeInviteSent
      ? `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Direção Espiritual com ${sacerdote}`)}&dates=${startTime.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}/${endTime.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}&details=${encodeURIComponent(`Sacerdote: ${sacerdote}\nAgendado via Priestly App`)}`
      : undefined;

    res.status(200).json({
      success: true,
      booking: {
        eventId: createdEvent.data?.id || '',
        calendarId,
        userCalendarEventId,
        userGoogleSub,
        nome: nomeFormatado,
        email: emailNormalizado,
        telefone: telefoneNumerico,
        sacerdote,
        dataHora: startTime.toISOString()
      },
      attendeeInviteSent,
      gcalLink,
      userCalendarSynced: Boolean(userCalendarEventId),
      userCalendarSyncWarning,
      calendarUsed: calendarId,
      warning: sacerdote === PRIEST_B && !SECONDARY_CALENDAR_ID
        ? `Agenda de ${PRIEST_B} nao configurada; usando agenda principal.`
        : undefined
    });
  } catch (error) {
    console.error('[AGENDAR] ERRO ao criar agendamento:', error?.message || error);
    res.status(500).json({
      error: 'Erro ao criar agendamento',
      details: error?.message || 'Erro inesperado'
    });
  }
});

app.post('/cancelar', async (req, res) => {
  const { eventId, calendarId } = req.body || {};

  if (!eventId || !calendarId) {
    return res.status(400).json({ error: 'eventId e calendarId sao obrigatorios para cancelar.' });
  }

  try {
    const authClient = await auth.getClient();
    await calendar.events.delete({
      auth: authClient,
      calendarId: String(calendarId),
      eventId: String(eventId)
    });

    try {
      await markBookingAsCanceled(String(eventId), String(calendarId));
    } catch (dbError) {
      console.error('SQLite cancel update failed (non-blocking):', dbError?.message || dbError);
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    const code = error?.code || error?.response?.status;
    if (code === 404) {
      return res.status(404).json({ error: 'Agendamento nao encontrado ou ja cancelado.' });
    }
    console.error('Erro ao cancelar agendamento:', error?.message || error);
    return res.status(500).json({
      error: 'Erro ao cancelar agendamento',
      details: error?.message || 'Erro inesperado'
    });
  }
});

app.get('/disponibilidade', async (req, res) => {
  const { data, sacerdote = PRIEST_A } = req.query; // Ex: 2026-03-26

  if (!data) {
    return res.status(400).json({ error: 'Parametro "data" e obrigatorio. Use formato YYYY-MM-DD.' });
  }

  const calendarId = getCalendarIdForPriest(sacerdote);
  const authClient = await auth.getClient();

  try {
    // Horario comercial local (America/Sao_Paulo), convertido para UTC.
    const timeMin = new Date(`${data}T08:00:00-03:00`).toISOString();
    const timeMax = new Date(`${data}T21:20:00-03:00`).toISOString();

    // Consulta apenas a agenda do sacerdote escolhido.
    const response = await calendar.freebusy.query({
      auth: authClient,
      resource: {
        timeMin,
        timeMax,
        items: [{ id: calendarId }]
      }
    });

    const busyRanges = response.data?.calendars?.[calendarId]?.busy || [];
    const slots = generateTimeSlots();
    const availableSlots = slots.filter((slot) => {
      const [hour, minute] = slot.split(':').map(Number);
      const slotStart = new Date(`${data}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00-03:00`);
      const slotEnd = new Date(slotStart.getTime() + SLOT_INTERVAL_MINUTES * 60000);

      return !busyRanges.some((busy) => {
        const busyStart = new Date(busy.start);
        const busyEnd = new Date(busy.end);
        return hasOverlap(slotStart, slotEnd, busyStart, busyEnd);
      });
    });

    res.json({
      date: data,
      sacerdote,
      calendarUsed: calendarId,
      warning: sacerdote === PRIEST_B && !SECONDARY_CALENDAR_ID
        ? `Agenda de ${PRIEST_B} nao configurada; usando agenda principal.`
        : undefined,
      availableSlots,
      busy: busyRanges
    });
  } catch (error) {
    console.error('Erro ao buscar disponibilidade:', error?.message || error);
    res.status(500).json({
      error: "Erro ao buscar horarios",
      details: error?.message || 'Erro inesperado'
    });
  }
});

app.get('/admin/agendamentos', requireAdminAuth, async (req, res) => {
  const { period = 'month', referenceDate, nome = '', email = '', telefone = '' } = req.query;
  const { start, end, period: periodResolved } = getDateRangeByPeriod(period, referenceDate);
  try {
    const dashboardData = await getDashboardDataFromDb({
      start,
      end,
      period: periodResolved,
      nome,
      email,
      telefone
    });
    res.json(dashboardData);
  } catch (error) {
    console.error('Erro ao montar painel admin via SQLite:', error?.message || error);
    res.status(500).json({
      error: 'Erro ao buscar dados do painel admin',
      details: error?.message || 'Erro inesperado'
    });
  }
});

// Health check
app.get('/health', async (req, res) => {
  let googleAuthOk = false;
  try {
    await auth.getClient();
    googleAuthOk = true;
  } catch (error) {
    console.error('[HEALTH] Google Auth falhou:', error?.message);
  }
  res.json({ ok: true, googleAuth: googleAuthOk, timestamp: new Date().toISOString() });
});

// Debug config (non-sensitive)
app.get('/debug/config', (req, res) => {
  const mask = (id) => id ? `${id.slice(0, 12)}...@${id.split('@').pop()}` : null;
  res.json({
    serviceAccount: GOOGLE_CLIENT_EMAIL,
    priests: [
      { name: PRIEST_A, calendarId: mask(PRIMARY_CALENDAR_ID) },
      { name: PRIEST_B, calendarId: mask(SECONDARY_CALENDAR_ID) || `(fallback: ${mask(PRIMARY_CALENDAR_ID)})` }
    ],
    oauthConfigured: Boolean(GOOGLE_OAUTH_CLIENT_ID),
    sheetsConfigured: Boolean(SPREADSHEET_ID),
    slotMinutes: SLOT_INTERVAL_MINUTES,
    businessHours: `${BUSINESS_START_HOUR}:00 - ${BUSINESS_END_HOUR}:${BUSINESS_END_MINUTE}`,
    lunchBreak: '13:00 - 14:40',
  });
});

// Email-based appointment lookup (no Google auth required)
// Tries SQLite first, falls back to Google Calendar search
app.get('/minhas-direcoes-email', async (req, res) => {
  const { email } = req.query;
  if (!email || !EMAIL_REGEX.test(String(email).trim().toLowerCase())) {
    return res.status(400).json({ error: 'Email valido e obrigatorio.' });
  }

  const emailNorm = String(email).trim().toLowerCase();
  console.log('[MINHAS-DIRECOES-EMAIL] Buscando para:', emailNorm);

  try {
    // 1. Try SQLite first
    const dbRows = await dbAll(
      `SELECT
        event_id AS eventId,
        calendar_id AS calendarId,
        nome,
        email,
        telefone,
        sacerdote,
        data_hora AS dataHora,
        primeira_vez AS primeiraVez,
        status
      FROM bookings
      WHERE lower(email) = ?
        AND status = 'active'
        AND data_hora >= ?
      ORDER BY data_hora ASC`,
      [emailNorm, new Date().toISOString()]
    );

    if (dbRows.length > 0) {
      console.log('[MINHAS-DIRECOES-EMAIL] Encontrados', dbRows.length, 'resultados no SQLite');
      return res.json({ sessions: dbRows, source: 'database' });
    }

    // 2. Fallback: search Google Calendar events directly
    console.log('[MINHAS-DIRECOES-EMAIL] Nenhum resultado no SQLite, buscando no Google Calendar...');
    const authClient = await auth.getClient();
    const now = new Date();
    const sixMonthsFromNow = new Date(now);
    sixMonthsFromNow.setMonth(sixMonthsFromNow.getMonth() + 6);

    const calendarIds = [PRIMARY_CALENDAR_ID];
    if (SECONDARY_CALENDAR_ID && SECONDARY_CALENDAR_ID !== PRIMARY_CALENDAR_ID) {
      calendarIds.push(SECONDARY_CALENDAR_ID);
    }

    const gcalSessions = [];
    for (const calId of calendarIds) {
      try {
        const eventsResponse = await calendar.events.list({
          auth: authClient,
          calendarId: calId,
          timeMin: now.toISOString(),
          timeMax: sixMonthsFromNow.toISOString(),
          singleEvents: true,
          orderBy: 'startTime',
          q: emailNorm,
        });

        const events = eventsResponse.data?.items || [];
        const priestName = getPriestByCalendarId(calId);

        for (const ev of events) {
          // Match by attendee email or description containing the email
          const isAttendee = (ev.attendees || []).some(
            (a) => String(a.email || '').toLowerCase() === emailNorm
          );
          const inDescription = String(ev.description || '').toLowerCase().includes(emailNorm);

          if (isAttendee || inDescription) {
            const nome = parseDescriptionField(ev.description, 'Nome') || ev.summary?.replace(/^Direção Espiritual\s*-\s*/i, '') || '';
            const telefone = parseDescriptionField(ev.description, 'WhatsApp') || '';
            const primeiraVezStr = parseDescriptionField(ev.description, 'Primeira vez');

            gcalSessions.push({
              eventId: ev.id,
              calendarId: calId,
              nome: nome.trim(),
              email: emailNorm,
              telefone: telefone.replace(/\D/g, ''),
              sacerdote: priestName,
              dataHora: ev.start?.dateTime || ev.start?.date || '',
              primeiraVez: primeiraVezStr === 'Sim' ? 1 : 0,
              status: 'active',
            });
          }
        }
      } catch (calError) {
        console.warn('[MINHAS-DIRECOES-EMAIL] Erro ao buscar calendario', calId.slice(0, 12) + '...:', calError?.message);
      }
    }

    console.log('[MINHAS-DIRECOES-EMAIL] Encontrados', gcalSessions.length, 'resultados no Google Calendar');
    return res.json({ sessions: gcalSessions, source: 'google_calendar' });
  } catch (error) {
    console.error('[MINHAS-DIRECOES-EMAIL] Erro:', error?.message);
    return res.status(500).json({ error: 'Erro ao buscar suas direcoes.' });
  }
});

// Email-based cancellation (no Google auth required)
app.post('/cancelar-por-email', async (req, res) => {
  const { eventId, email } = req.body || {};

  if (!eventId || !email) {
    return res.status(400).json({ error: 'eventId e email sao obrigatorios.' });
  }

  const emailNorm = String(email).trim().toLowerCase();

  try {
    const booking = await dbGet(
      `SELECT event_id, calendar_id, user_event_id, email, status
       FROM bookings WHERE event_id = ?`,
      [String(eventId)]
    );

    if (!booking || booking.email.toLowerCase() !== emailNorm) {
      return res.status(404).json({ error: 'Agendamento nao encontrado para este email.' });
    }
    if (booking.status !== 'active') {
      return res.status(400).json({ error: 'Agendamento ja cancelado.' });
    }

    const authClient = await auth.getClient();
    await calendar.events.delete({
      auth: authClient,
      calendarId: booking.calendar_id,
      eventId: booking.event_id
    });

    await markBookingAsCanceled(booking.event_id, booking.calendar_id);
    console.log('[CANCELAR-EMAIL] Cancelado:', booking.event_id, 'por', emailNorm);
    return res.json({ success: true });
  } catch (error) {
    const code = error?.code || error?.response?.status;
    if (code === 404) {
      await markBookingAsCanceled(String(eventId), '');
      return res.json({ success: true, note: 'Evento ja removido do calendario.' });
    }
    console.error('[CANCELAR-EMAIL] Erro:', error?.message);
    return res.status(500).json({ error: 'Erro ao cancelar agendamento.' });
  }
});

// Admin cancel endpoint
app.post('/admin/cancelar', requireAdminAuth, async (req, res) => {
  const { eventId, calendarId } = req.body || {};

  if (!eventId || !calendarId) {
    return res.status(400).json({ error: 'eventId e calendarId sao obrigatorios.' });
  }

  try {
    const authClient = await auth.getClient();
    await calendar.events.delete({
      auth: authClient,
      calendarId: String(calendarId),
      eventId: String(eventId)
    });
    await markBookingAsCanceled(String(eventId), String(calendarId));
    console.log('[ADMIN-CANCELAR] Cancelado:', eventId);
    return res.json({ success: true });
  } catch (error) {
    const code = error?.code || error?.response?.status;
    if (code === 404) {
      await markBookingAsCanceled(String(eventId), String(calendarId));
      return res.json({ success: true, note: 'Evento ja removido do calendario.' });
    }
    console.error('[ADMIN-CANCELAR] Erro:', error?.message);
    return res.status(500).json({ error: 'Erro ao cancelar agendamento.' });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`🔥 Priestly Backend rodando na porta ${PORT}`));
