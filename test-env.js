require('dotenv').config();
const { google } = require('googleapis');

async function testConnection() {
  console.log("--- 🛠️ Iniciando Debug do Priestly ---");

  // Verificação 1: O arquivo .env foi lido?
  if (!process.env.GOOGLE_CLIENT_EMAIL) {
    console.error("❌ ERRO: O Node não conseguiu ler o arquivo .env.");
    console.log("DICA: Verifique se o nome do arquivo é exatamente '.env' (com o ponto no início).");
    return;
  }

  // Verificação 2: A chave privada está correta?
  if (!process.env.GOOGLE_PRIVATE_KEY || !process.env.GOOGLE_PRIVATE_KEY.includes("BEGIN PRIVATE KEY")) {
    console.error("❌ ERRO: A GOOGLE_PRIVATE_KEY parece estar incompleta ou mal formatada no .env.");
    return;
  }

  try {
    const auth = new google.auth.JWT(
      process.env.GOOGLE_CLIENT_EMAIL,
      null,
      process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      ['https://www.googleapis.com/auth/calendar']
    );

    const calendar = google.calendar({ version: 'v3', auth });

    console.log("⏳ Tentando conexão com o Google...");
    const res = await calendar.calendars.get({
      calendarId: process.env.GOOGLE_CALENDAR_ID,
    });

    console.log("✅ CONECTADO COM SUCESSO!");
    console.log("Agenda encontrada:", res.data.summary);

  } catch (err) {
    console.error("❌ ERRO NA API:");
    console.log(err.message);
  }
}

testConnection();