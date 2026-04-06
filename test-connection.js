const { google } = require('googleapis');
const creds = require('./credentials.js');

async function test() {
  try {
    console.log("--- 🛡️ Iniciando Autenticação do Priestly ---");

    // 1. Configura o cliente de autenticação usando o arquivo credentials.js
    const auth = new google.auth.GoogleAuth({
      credentials: {
        client_email: creds.client_email,
        private_key: creds.private_key.replace(/\\n/g, '\n'),
      },
      scopes: ['https://www.googleapis.com/auth/calendar'],
    });

    const authClient = await auth.getClient();
    const calendar = google.calendar({ version: 'v3', auth: authClient });

    console.log("⏳ Solicitando acesso à agenda...");

    // 2. Tenta buscar os detalhes da agenda pelo ID
    const res = await calendar.calendars.get({
      calendarId: creds.calendar_id,
    });

    console.log("✅ CONEXÃO ESTABELECIDA!");
    console.log("Nome da Agenda:", res.data.summary);
    console.log("Fuso Horário:", res.data.timeZone);

  } catch (err) {
    console.error("❌ ERRO DE AUTENTICAÇÃO:");
    console.log("Mensagem:", err.message);
    
    if (err.message.includes("404")) {
      console.log("\n💡 DICA: O ID da agenda não foi encontrado. Verifique se copiou o ID correto nas configurações do Google Agenda.");
    } else if (err.message.includes("invalid_grant")) {
      console.log("\n💡 DICA: Problema na Private Key. Certifique-se de que copiou a chave INTEIRA, incluindo as linhas BEGIN e END.");
    }
  }
}

test();