import http from 'node:http';
import { exec } from 'node:child_process';

const clientId = process.env.YOUTUBE_CLIENT_ID;
const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
const redirectUri = 'http://127.0.0.1:8765/oauth2callback';

if (!clientId || !clientSecret) {
  console.error('Missing YOUTUBE_CLIENT_ID or YOUTUBE_CLIENT_SECRET in .env');
  process.exit(1);
}

const channelLabel = process.argv[2] || 'CHANNEL';
const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
authUrl.searchParams.set('client_id', clientId);
authUrl.searchParams.set('redirect_uri', redirectUri);
authUrl.searchParams.set('response_type', 'code');
authUrl.searchParams.set('scope', 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly');
authUrl.searchParams.set('access_type', 'offline');
authUrl.searchParams.set('prompt', 'consent');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, redirectUri);
  if (url.pathname !== '/oauth2callback') {
    res.writeHead(404).end('Not found');
    return;
  }
  const code = url.searchParams.get('code');
  if (!code) {
    res.writeHead(400).end('Missing code');
    return;
  }

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  const data = await tokenRes.json();
  if (!data.refresh_token) {
    console.error('Token exchange failed:', data);
    res.writeHead(500).end('No refresh_token returned. Check console.');
  } else {
    console.log(`\nYOUTUBE_REFRESH_TOKEN_${channelLabel}=${data.refresh_token}\n`);
    res.writeHead(200).end(`Success for ${channelLabel}! You can close this tab and return to PowerShell.`);
  }
  server.close();
});

server.listen(8765, '127.0.0.1', () => {
  console.log(`\nOpening browser for ${channelLabel}...`);
  console.log(`If it does not open, visit:\n${authUrl.toString()}\n`);
  exec(`start "" "${authUrl.toString()}"`);
});
