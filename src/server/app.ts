import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { csrfGuard, requireAuth } from './auth/session';
import type { AppBindings, AppEnv } from './context';
import { HttpError } from './http';
import { activityRoutes } from './routes/activity';
import { authRoutes } from './routes/auth';
import { dashboardRoutes } from './routes/dashboard';
import { documentRoutes } from './routes/documents';
import { employeeRoutes } from './routes/employees';
import { historyRoutes } from './routes/histories';
import { masterRoutes } from './routes/master';
import { setupRoutes } from './routes/setup';
import { userRoutes } from './routes/users';

/**
 * Builds the API. The same app runs inside the Spacefast worker (src/worker.ts)
 * and on Node for local development and tests (src/server/dev-server.ts, tests/).
 */
export function createApp(getBindings: (env: unknown) => AppBindings) {
  const app = new Hono<AppEnv>().basePath('/api');

  app.use('*', async (c, next) => {
    c.set('bindings', getBindings(c.env));
    await next();
  });
  app.use('*', secureHeaders({ crossOriginResourcePolicy: 'same-origin' }));
  app.use('*', async (c, next) => {
    await next();
    // API responses carry personal (synthetic) data: never cache them in shared caches.
    if (!c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'no-store');
  });
  app.use('*', csrfGuard);

  app.get('/health', (c) => c.json({ status: 'ok', app: 'SIMPEG Lite', demo: c.get('bindings').demoMode }));

  app.route('/auth', authRoutes);
  app.route('/setup', setupRoutes);

  // Everything below requires a signed-in user.
  app.use('/dashboard/*', requireAuth);
  app.use('/employees/*', requireAuth);
  app.use('/documents/*', requireAuth);
  app.use('/departments/*', requireAuth);
  app.use('/positions/*', requireAuth);
  app.use('/options', requireAuth);
  app.use('/users/*', requireAuth);
  app.use('/activity-logs/*', requireAuth);

  app.route('/dashboard', dashboardRoutes);
  app.route('/employees', historyRoutes);
  app.route('/employees', employeeRoutes);
  app.route('/', documentRoutes);
  app.route('/', masterRoutes);
  app.route('/users', userRoutes);
  app.route('/activity-logs', activityRoutes);

  app.notFound((c) => c.json({ message: 'Endpoint tidak ditemukan.' }, 404));

  app.onError((error, c) => {
    if (error instanceof HttpError) {
      return c.json({ message: error.message, ...(error.errors ? { errors: error.errors } : {}) }, error.status);
    }
    // Unexpected errors: log details server-side, return a generic message (no stack traces to clients).
    console.error('[simpeg] unhandled error', c.req.method, c.req.path, error);
    return c.json({ message: 'Terjadi kesalahan pada server. Silakan coba lagi.' }, 500);
  });

  return app;
}
