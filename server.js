const express = require('express');
const { google } = require('googleapis');
const cors = require('cors');
const jwt = require('jsonwebtoken');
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

const PRIMARY_CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID || fileCreds.calendar_id;
const SECONDARY_CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID_PADRE2 || fileCreds.calendar_id_padre2 || null;
const SPREADSHEET_ID = process.env.GOOGLE_SPREADSHEET_ID || fileCreds.spreadsheet_id || null;
const GOOGLE_CLIENT_EMAIL = process.env.GOOGLE_CLIENT_EMAIL || fileCreds.client_email;
const GOOGLE_PRIVATE_KEY = (process.env.GOOGLE_PRIVATE_KEY || fileCreds.private_key || '').replace(/\\n/g, '\n');
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-change-me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';
const SLOT_INTERVAL_MINUTES = 20;
const BUSINESS_START_HOUR = 8;
const BUSINESS_END_HOUR = 20;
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
      if (hour === BUSINESS_END_HOUR && minute > 40) continue;

      const totalMinutes = hour * 60 + minute;
      if (totalMinutes >= LUNCH_START_MINUTES && totalMinutes <= LUNCH_END_MINUTES) {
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

// ROTA PARA CRIAR O AGENDAMENTO
app.post('/agendar', async (req, res) => {
  const { nome, email, telefone, dataHora, sacerdote, primeiraVez } = req.body;

  if (!nome || !email || !telefone || !dataHora || !sacerdote) {
    return res.status(400).json({ error: 'Campos obrigatorios ausentes.' });
  }

  const emailNormalizado = String(email).trim().toLowerCase();
  const telefoneNumerico = String(telefone).replace(/\D/g, '');

  if (!EMAIL_REGEX.test(emailNormalizado)) {
    return res.status(400).json({ error: 'Email invalido. Use o formato nome@dominio.com.' });
  }

  if (!WHATSAPP_REGEX.test(telefoneNumerico)) {
    return res.status(400).json({ error: 'WhatsApp invalido. Use DDD + 9 + 8 digitos (11 numeros).' });
  }

  const calendarId = getCalendarIdForPriest(sacerdote);

  try {
    const authClient = await auth.getClient();
    const startTime = new Date(dataHora);
    const endTime = new Date(startTime.getTime() + 20 * 60000); // 20 minutos exatos

    const event = {
      summary: `DIREÇÃO: ${nome} (${sacerdote})`,
      description: `📱 WhatsApp: ${telefoneNumerico}\n📧 Email: ${emailNormalizado}\nAgendado via Priestly App`,
      start: { dateTime: startTime.toISOString(), timeZone: 'America/Sao_Paulo' },
      end: { dateTime: endTime.toISOString(), timeZone: 'America/Sao_Paulo' },
    };

    await calendar.events.insert({
      auth: authClient,
      calendarId,
      resource: event,
    });

    // Write to Google Sheets (non-blocking — Sheets failure does not fail the booking)
    try {
      await appendToAgendamentosSheet(authClient, {
        nome,
        email: emailNormalizado,
        telefone: telefoneNumerico,
        sacerdote,
        dataHora: startTime.toISOString(),
        primeiraVez: primeiraVez || false,
      });
      await upsertUsuario(authClient, {
        nome,
        email: emailNormalizado,
        telefone: telefoneNumerico,
        primeiraVez: primeiraVez || false,
      });
    } catch (sheetsError) {
      console.error('Sheets write failed (non-blocking):', sheetsError?.message);
    }

    res.status(200).json({
      success: true,
      calendarUsed: calendarId,
      warning: sacerdote === PRIEST_B && !SECONDARY_CALENDAR_ID
        ? `Agenda de ${PRIEST_B} nao configurada; usando agenda principal.`
        : undefined
    });
  } catch (error) {
    console.error('Erro ao criar agendamento:', error?.message || error);
    res.status(500).json({
      error: 'Erro ao criar agendamento',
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
    const timeMax = new Date(`${data}T21:00:00-03:00`).toISOString();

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

  const calendarsToRead = [
    { id: PRIMARY_CALENDAR_ID, sacerdote: PRIEST_A },
    SECONDARY_CALENDAR_ID ? { id: SECONDARY_CALENDAR_ID, sacerdote: PRIEST_B } : null
  ].filter(Boolean);

  try {
    const authClient = await auth.getClient();
    const eventsByCalendar = await Promise.all(
      calendarsToRead.map(async ({ id, sacerdote }) => {
        const response = await calendar.events.list({
          auth: authClient,
          calendarId: id,
          timeMin: start.toISOString(),
          timeMax: end.toISOString(),
          singleEvents: true,
          orderBy: 'startTime',
          maxResults: 2500
        });
        return { sacerdote, calendarId: id, items: response.data.items || [] };
      })
    );

    const flattened = eventsByCalendar.flatMap(({ sacerdote, calendarId, items }) =>
      items.map((event) => {
        const parsedSummary = parseSummary(event.summary || '');
        const nomeContato = parsedSummary.nome || 'Sem nome';
        const sacerdoteEvento = parsedSummary.sacerdote || sacerdote || getPriestByCalendarId(calendarId);
        const emailContato = parseDescriptionField(event.description || '', 'Email').toLowerCase();
        const telefoneContato = parseDescriptionField(event.description || '', 'WhatsApp').replace(/\D/g, '');
        const startDateTime = event.start?.dateTime || event.start?.date || '';

        return {
          id: event.id,
          nome: nomeContato,
          email: emailContato,
          telefone: telefoneContato,
          sacerdote: sacerdoteEvento,
          dataHora: startDateTime,
          calendarId
        };
      })
    );

    const nomeFilter = normalizeText(nome);
    const emailFilter = normalizeText(email);
    const telefoneFilter = String(telefone).replace(/\D/g, '');

    const filtered = flattened.filter((item) => {
      const nomeOk = !nomeFilter || normalizeText(item.nome).includes(nomeFilter);
      const emailOk = !emailFilter || normalizeText(item.email).includes(emailFilter);
      const telefoneOk = !telefoneFilter || item.telefone.includes(telefoneFilter);
      return nomeOk && emailOk && telefoneOk;
    });

    const byPriest = {
      [PRIEST_A]: 0,
      [PRIEST_B]: 0
    };

    const personCounter = new Map();
    filtered.forEach((item) => {
      byPriest[item.sacerdote] = (byPriest[item.sacerdote] || 0) + 1;
      const uniqueKey = item.email || item.telefone || normalizeText(item.nome);
      const prev = personCounter.get(uniqueKey) || { nome: item.nome, email: item.email, telefone: item.telefone, total: 0 };
      prev.total += 1;
      personCounter.set(uniqueKey, prev);
    });

    const peopleRanking = Array.from(personCounter.values()).sort((a, b) => b.total - a.total);

    res.json({
      meta: {
        period: periodResolved,
        start: start.toISOString(),
        end: end.toISOString()
      },
      totals: {
        direcoesNoPeriodo: filtered.length,
        pessoasUnicas: personCounter.size
      },
      byPriest,
      peopleRanking,
      appointments: filtered.sort((a, b) => new Date(a.dataHora) - new Date(b.dataHora))
    });
  } catch (error) {
    console.error('Erro ao montar painel admin:', error?.message || error);
    res.status(500).json({
      error: 'Erro ao buscar dados do painel admin',
      details: error?.message || 'Erro inesperado'
    });
  }
});

app.listen(3001, () => console.log('🔥 Priestly Backend rodando na porta 3001'));
