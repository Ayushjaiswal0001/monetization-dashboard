const JOBS_BY_CRON = new Map([
  ['*/5 * * * *', { name: 'publish', path: '/api/cron/publish' }],
  ['17 * * * *', { name: 'analytics', path: '/api/cron/analytics' }],
  ['7,37 * * * *', { name: 'schedule', path: '/api/cron/schedule' }],
  ['43 */2 * * *', { name: 'viral', path: '/api/cron/viral' }]
]);

const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 15_000;

function resolveApiBaseUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('API_BASE_URL is invalid.');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('API_BASE_URL must be an HTTPS URL without credentials, query, or fragment.');
  }
  return url.toString().replace(/\/+$/, '');
}

async function callCronEndpoint(baseUrl, cronSecret, job) {
  const response = await fetch(`${baseUrl}${job.path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cronSecret}`,
      Accept: 'application/json'
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`HTTP_${response.status}`);
  return response.status;
}

async function dispatch(baseUrl, cronSecret, job) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const status = await callCronEndpoint(baseUrl, cronSecret, job);
      console.log(JSON.stringify({ job: job.name, status, attempt, result: 'ok' }));
      return;
    } catch (error) {
      const code = error instanceof Error ? error.message : 'REQUEST_FAILED';
      if (attempt === MAX_ATTEMPTS) {
        console.error(JSON.stringify({ job: job.name, attempt, result: 'failed', code }));
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 1000 * (2 ** (attempt - 1))));
    }
  }
}

export default {
  scheduled(controller, env, context) {
    const job = JOBS_BY_CRON.get(controller.cron);
    if (!job) {
      console.error(JSON.stringify({ result: 'failed', code: 'UNKNOWN_CRON' }));
      return;
    }
    if (!env.CRON_SECRET) {
      console.error(JSON.stringify({ job: job.name, result: 'failed', code: 'CRON_SECRET_MISSING' }));
      return;
    }

    let baseUrl;
    try {
      baseUrl = resolveApiBaseUrl(env.API_BASE_URL);
    } catch {
      console.error(JSON.stringify({ job: job.name, result: 'failed', code: 'API_BASE_URL_INVALID' }));
      return;
    }
    context.waitUntil(dispatch(baseUrl, env.CRON_SECRET, job));
  }
};
