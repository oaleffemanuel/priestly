# Deploy: Render (backend) + GitHub Pages (frontend)

## 1) Segurança antes de subir para o GitHub
- Não suba `credentials.js`.
- Use variáveis de ambiente no backend (Render).
- Se alguma chave privada já foi exposta, revogue e gere nova no Google Cloud.

## 2) Backend no Render
Crie um novo `Web Service` apontando para este repositório.

- Root Directory: `.`
- Build Command: `npm install`
- Start Command: `node server.js`

Configure estas Environment Variables no Render:
- `GOOGLE_CLIENT_EMAIL`
- `GOOGLE_PRIVATE_KEY` (com `\\n` nas quebras)
- `GOOGLE_CALENDAR_ID`
- `GOOGLE_CALENDAR_ID_PADRE2`
- `ADMIN_USERNAME`
- `ADMIN_PASSWORD`
- `JWT_SECRET`
- `JWT_EXPIRES_IN` (ex.: `8h`)

Após deploy, copie a URL do backend (ex.: `https://priestly-api.onrender.com`).

## 3) Frontend no GitHub Pages
No arquivo `client/.env.production`, configure:

```env
REACT_APP_API_BASE_URL=https://SUA-URL-DO-RENDER.onrender.com
```

Depois rode:

```bash
cd client
npm run deploy
```

Isso publica o build no branch `gh-pages`.

## 4) Ajuste de homepage (opcional, recomendado)
No `client/package.json`, adicione:

```json
"homepage": "https://SEU-USUARIO.github.io/NOME-DO-REPO"
```

Então rode novamente:

```bash
cd client
npm run deploy
```

## 5) Rotas
- Agendamento: `/#/`
- Admin: `/#/admin`

O app já cria `404.html` automaticamente no build para fallback de SPA no GitHub Pages.
