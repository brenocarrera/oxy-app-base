export default function handler(req, res) {
  const base = process.env.APP_BASE_URL || `https://${req.headers.host}`;
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: `${base}/api/auth/callback`,
    response_type: 'code',
    scope: 'email profile',
    access_type: 'online',
  });
  res.writeHead(302, { Location: `https://accounts.google.com/o/oauth2/v2/auth?${params}` });
  return res.end();
}
