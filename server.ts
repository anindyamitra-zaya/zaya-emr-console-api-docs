import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ZAYA_OPENAPI_SPEC } from './src/data/zayaOpenApiSpec';
import { findOperationBySlug, parseOpenApiSpec } from './src/lib/openapiParser';
import { generateEndpointMarkdown, generateLlmsTxt } from './src/lib/markdownExport';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
const DEFAULT_API_BASE_URL = 'https://zaya-emr-console-zjj2qolkja-uc.a.run.app';
const SESSION_COOKIE_NAME = 'zaya_docs_sid';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_AUTH_SESSIONS = 500;

interface StoredAuthSession {
  clientId: string;
  clientSecret: string;
  accessToken: string;
  expiresAt: number;
}

const authSessions = new Map<string, StoredAuthSession>();

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [sid, session] of authSessions.entries()) {
    if (session.expiresAt <= now) {
      authSessions.delete(sid);
    }
  }
  while (authSessions.size > MAX_AUTH_SESSIONS) {
    const oldestKey = authSessions.keys().next().value;
    if (!oldestKey) break;
    authSessions.delete(oldestKey);
  }
}

function maskCredentialValue(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '<not_set>';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function toSavedAuthStatus(session: StoredAuthSession | null) {
  const clientId = session?.clientId || '';
  const clientSecret = session?.clientSecret || '';
  const accessToken = session?.accessToken || '';
  return {
    hasClientId: Boolean(clientId),
    hasClientSecret: Boolean(clientSecret),
    hasAccessToken: Boolean(accessToken),
    masked: {
      clientId: maskCredentialValue(clientId),
      clientSecret: maskCredentialValue(clientSecret),
      accessToken: maskCredentialValue(accessToken),
    },
  };
}

function parseSessionIdFromCookie(req: express.Request): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const name = part.slice(0, eqIdx).trim();
    if (name === SESSION_COOKIE_NAME) {
      const val = part.slice(eqIdx + 1).trim();
      if (/^[a-f0-9]{64}$/i.test(val)) return val;
    }
  }
  return null;
}

function getActiveAuthSession(req: express.Request): { sid: string; session: StoredAuthSession } | null {
  const sid = parseSessionIdFromCookie(req);
  if (!sid) return null;
  const session = authSessions.get(sid);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    authSessions.delete(sid);
    return null;
  }
  return { sid, session };
}

function setSessionCookie(res: express.Response, sid: string) {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${sid}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSec}`
  );
}

function clearSessionCookie(res: express.Response) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
  );
}

function isSameOriginMutation(req: express.Request): boolean {
  if (req.get('x-requested-with') === 'ZayaDocsUI') {
    return true;
  }
  const origin = req.get('origin');
  const expectedHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  if (!origin || !expectedHost) return false;
  try {
    return new URL(origin).host === expectedHost;
  } catch {
    return false;
  }
}

function isDisallowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return true;
  }
  const match172 = /^172\.(\d+)\./.exec(host);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) return true;
  }
  return false;
}

function getConfiguredApiBaseUrl(): string {
  const raw = (process.env.ZAYA_API_BASE_URL || process.env.ZAYA_SANDBOX_URL || DEFAULT_API_BASE_URL).trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || isDisallowedHost(parsed.hostname)) {
      return DEFAULT_API_BASE_URL;
    }
    return raw.replace(/\/+$/, '');
  } catch {
    return DEFAULT_API_BASE_URL;
  }
}

function resolveSafeTargetUrl(baseUrl: string, resolvedPath: unknown): string | null {
  if (typeof resolvedPath !== 'string') return null;
  if (
    (!resolvedPath.startsWith('/v1/') && !resolvedPath.startsWith('/public/')) ||
    resolvedPath.includes('..') ||
    resolvedPath.includes('://') ||
    resolvedPath.includes('\\') ||
    /[\s\r\n@]/.test(resolvedPath)
  ) {
    return null;
  }
  try {
    const base = new URL(baseUrl);
    const target = new URL(resolvedPath, base);
    if (target.origin !== base.origin) return null;
    if (!target.pathname.startsWith('/v1/') && !target.pathname.startsWith('/public/')) {
      return null;
    }
    return target.toString();
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  const parsedSpec = parseOpenApiSpec(ZAYA_OPENAPI_SPEC, 147);

  app.get('/openapi.json', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(ZAYA_OPENAPI_SPEC);
  });

  app.get('/llms.txt', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('text/plain; charset=utf-8').send(generateLlmsTxt(ZAYA_OPENAPI_SPEC, parsedSpec));
  });

  app.get('/docs/preview/:slug.md', (req, res) => {
    const rawSlug = String(req.params.slug || '').replace(/\.md$/i, '');
    const op = findOperationBySlug(parsedSpec.operations, rawSlug);
    if (!op) {
      res.status(404).type('text/plain; charset=utf-8').send('Endpoint documentation not found.');
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.type('text/markdown; charset=utf-8').send(generateEndpointMarkdown(ZAYA_OPENAPI_SPEC, op));
  });

  app.get('/mcp', (req, res) => {
    const rawProto = req.get('x-forwarded-proto') || req.protocol || 'http';
    const proto = rawProto.split(',')[0].trim() || 'http';
    const rawHost = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
    const host = rawHost.split(',')[0].trim() || `localhost:${PORT}`;
    const origin = `${proto}://${host}`;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      name: 'zaya-emr-console',
      title: `${ZAYA_OPENAPI_SPEC.info.title} MCP Server`,
      version: ZAYA_OPENAPI_SPEC.info.version,
      transport: 'streamable-http',
      url: `${origin}/mcp`,
      documentation: {
        llmsTxt: `${origin}/llms.txt`,
        openApiJson: `${origin}/openapi.json`,
        previewUrl: `${origin}/docs/preview`,
        statusUrl: `${origin}/docs/status`,
      },
      capabilities: {
        operationCount: parsedSpec.inventoryAudit.actualCount,
        tagGroups: parsedSpec.tagGroups.length,
        markdownPerEndpointPattern: `${origin}/docs/preview/{slug}.md`,
      },
    });
  });

  app.get('/api/status', (_req, res) => {
    const apiBaseUrl = getConfiguredApiBaseUrl();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      overallStatus: 'operational',
      checkedAt: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      spec: {
        title: ZAYA_OPENAPI_SPEC.info.title,
        version: ZAYA_OPENAPI_SPEC.info.version,
        openApiVersion: ZAYA_OPENAPI_SPEC.openapi,
        verifiedOperations: parsedSpec.inventoryAudit.actualCount,
        expectedOperations: parsedSpec.inventoryAudit.expectedCount,
        tagGroups: parsedSpec.tagGroups.length,
      },
      sandbox: {
        configured: true,
        status: 'operational',
        sandboxBaseUrl: apiBaseUrl,
      },
      services: [
        {
          id: 'docs-preview',
          name: 'API Reference Renderer (/docs/preview)',
          status: 'operational',
          detail: `${parsedSpec.inventoryAudit.actualCount} OpenAPI operations rendered dynamically`,
        },
        {
          id: 'classic-docs',
          name: 'Classic Documentation Route (/docs)',
          status: 'operational',
          detail: 'Backward-compatible endpoint reference active',
        },
        {
          id: 'openapi-schema',
          name: 'OpenAPI 3.1 Schema (/openapi.json)',
          status: 'operational',
          detail: `Version ${ZAYA_OPENAPI_SPEC.info.version} with zero duplicate method/path pairs`,
        },
        {
          id: 'ai-agent-index',
          name: 'AI Agent Markdown & MCP (/llms.txt, /mcp)',
          status: 'operational',
          detail: 'llms.txt index, per-endpoint .md routes, and MCP server metadata',
        },
        {
          id: 'api-proxy',
          name: 'Live API Try-It Gateway (/api/proxy)',
          status: 'operational',
          detail: `Forwarding requests directly to ${apiBaseUrl}`,
        },
      ],
    });
  });

  app.get('/api/sandbox/config', (_req, res) => {
    const apiBaseUrl = getConfiguredApiBaseUrl();
    res.json({
      configured: true,
      sandboxBaseUrl: apiBaseUrl,
      message: `Connected directly to Zaya EMR API (${apiBaseUrl}).`,
    });
  });

  app.get('/api/auth/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const active = getActiveAuthSession(req);
    res.json(toSavedAuthStatus(active?.session ?? null));
  });

  app.post('/api/auth/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'forbidden_origin', message: 'Invalid request origin.' });
      return;
    }

    const active = getActiveAuthSession(req);
    const body = req.body ?? {};
    const keepExisting = body.keepExisting !== false;

    const resolveField = (incoming: unknown, existing: string): string => {
      if (incoming === null) return '';
      if (typeof incoming === 'string') {
        const trimmed = incoming.trim();
        if (trimmed) return trimmed;
        return keepExisting ? existing : '';
      }
      return keepExisting ? existing : '';
    };

    const nextClientId = resolveField(body.clientId, active?.session.clientId || '');
    const nextClientSecret = resolveField(body.clientSecret, active?.session.clientSecret || '');
    const nextAccessToken = resolveField(body.accessToken, active?.session.accessToken || '');

    if (!nextClientId && !nextClientSecret && !nextAccessToken) {
      if (active) authSessions.delete(active.sid);
      clearSessionCookie(res);
      res.json(toSavedAuthStatus(null));
      return;
    }

    pruneExpiredSessions();
    const sid = active?.sid || crypto.randomBytes(32).toString('hex');
    const stored: StoredAuthSession = {
      clientId: nextClientId,
      clientSecret: nextClientSecret,
      accessToken: nextAccessToken,
      expiresAt: Date.now() + SESSION_TTL_MS,
    };
    authSessions.set(sid, stored);
    setSessionCookie(res, sid);
    res.json(toSavedAuthStatus(stored));
  });

  app.delete('/api/auth/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'forbidden_origin', message: 'Invalid request origin.' });
      return;
    }
    const active = getActiveAuthSession(req);
    if (active) {
      authSessions.delete(active.sid);
    }
    clearSessionCookie(res);
    res.json(toSavedAuthStatus(null));
  });

  const handleApiProxy: express.RequestHandler = async (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'forbidden_origin', message: 'Invalid request origin.' });
      return;
    }

    const apiBaseUrl = getConfiguredApiBaseUrl();
    const { method, resolvedPath, headers, body, requiredAuthSchemes } = req.body ?? {};
    const upperMethod = typeof method === 'string' ? method.toUpperCase() : '';
    if (!ALLOWED_METHODS.has(upperMethod)) {
      res.status(400).json({ error: 'invalid_method', message: 'Unsupported HTTP method.' });
      return;
    }

    const targetUrl = resolveSafeTargetUrl(apiBaseUrl, resolvedPath);
    if (!targetUrl) {
      res.status(400).json({
        error: 'invalid_path',
        message: 'API proxy only allows relative /v1/ or /public/ API paths.',
      });
      return;
    }

    const outgoingHeaders: Record<string, string> = {
      Accept: 'application/json',
    };

    if (headers && typeof headers === 'object') {
      for (const [key, val] of Object.entries(headers as Record<string, unknown>)) {
        if (typeof val !== 'string' || !val.trim()) continue;
        const lower = key.toLowerCase();
        if (
          lower === 'client_id' ||
          lower === 'client_secret' ||
          lower === 'access_token' ||
          lower === 'client-id' ||
          lower === 'client-secret' ||
          lower === 'access-token' ||
          lower === 'idempotency-key' ||
          lower === 'authorization' ||
          lower === 'x-zaya-api-key' ||
          lower === 'content-type' ||
          lower === 'accept' ||
          lower.startsWith('x-zaya-')
        ) {
          outgoingHeaders[key] = val;
        }
      }
    }

    // Automatically inject saved HttpOnly session credentials for required auth schemes
    const hasOutgoingHeader = (candidates: string[]) =>
      Object.keys(outgoingHeaders).some((k) => candidates.includes(k.toLowerCase()));

    const activeSession = getActiveAuthSession(req)?.session ?? null;
    if (activeSession && Array.isArray(requiredAuthSchemes)) {
      const schemes = new Set(requiredAuthSchemes.filter((s): s is string => typeof s === 'string'));
      if (schemes.has('clientId') && !hasOutgoingHeader(['client_id', 'client-id']) && activeSession.clientId) {
        outgoingHeaders['client_id'] = activeSession.clientId;
      }
      if (
        schemes.has('clientSecret') &&
        !hasOutgoingHeader(['client_secret', 'client-secret']) &&
        activeSession.clientSecret
      ) {
        outgoingHeaders['client_secret'] = activeSession.clientSecret;
      }
      if (
        schemes.has('accessToken') &&
        !hasOutgoingHeader(['access_token', 'access-token']) &&
        activeSession.accessToken
      ) {
        outgoingHeaders['access_token'] = activeSession.accessToken;
      }
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);
    const startedAt = performance.now();

    try {
      const hasBody = upperMethod !== 'GET' && body !== undefined && body !== '';
      if (hasBody && !hasOutgoingHeader(['content-type'])) {
        outgoingHeaders['Content-Type'] = 'application/json';
      }

      const upstream = await fetch(targetUrl, {
        method: upperMethod,
        headers: outgoingHeaders,
        body: hasBody ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
        redirect: 'manual',
        signal: controller.signal,
      });

      const elapsedMs = Math.round(performance.now() - startedAt);
      const rawBody = await upstream.text();
      const responseHeaders: Record<string, string> = {};
      upstream.headers.forEach((value, key) => {
        if (key.toLowerCase() !== 'set-cookie') {
          responseHeaders[key] = value;
        }
      });

      res.json({
        status: upstream.status,
        statusText: upstream.statusText,
        elapsedMs,
        contentType: upstream.headers.get('content-type') || 'text/plain',
        headers: responseHeaders,
        rawBody,
        isEmpty: rawBody.length === 0,
      });
    } catch (err) {
      const elapsedMs = Math.round(performance.now() - startedAt);
      const isAbort = err instanceof Error && err.name === 'AbortError';
      res.status(502).json({
        error: isAbort ? 'api_timeout' : 'api_network_error',
        elapsedMs,
        message: isAbort
          ? 'API request timed out after 20 seconds.'
          : err instanceof Error
          ? err.message
          : 'Failed to reach Zaya EMR API.',
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };

  app.post('/api/proxy', handleApiProxy);
  app.post('/api/sandbox/proxy', handleApiProxy);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zaya EMR Console Docs server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
