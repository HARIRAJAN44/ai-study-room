// Optional: set this to your deployed Cloudflare Worker URL before building a release APK
// e.g. 'https://ai-study-room-backend.<your-subdomain>.workers.dev'
export const DEFAULT_CLOUDFLARE_WORKER_URL = '';

export const CANDIDATE_LIVE_URLS: string[] = [
  ...(DEFAULT_CLOUDFLARE_WORKER_URL ? [DEFAULT_CLOUDFLARE_WORKER_URL] : []),
  'http://10.0.2.2:8787',
  'http://localhost:8787',
];

