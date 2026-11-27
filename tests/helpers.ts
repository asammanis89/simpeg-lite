import { createApp } from '../src/server/app';
import { migrate } from '../src/server/db/migrations';
import { DEMO_PASSWORD, seed } from '../src/server/db/seed';
import { createMysqlDb } from '../src/server/db/mysql-adapter';
import { createSqliteDb } from '../src/server/db/sqlite-adapter';
import type { Db, Dialect } from '../src/server/db/types';

/**
 * TEST_MYSQL_URL=mysql://user:pass@127.0.0.1:3307/simpeg_test runs the whole suite against MySQL/MariaDB
 * (same engine family as Spacefast's database). Without it, an in-memory SQLite database is used.
 */
const MYSQL_URL = process.env.TEST_MYSQL_URL;
let mysqlDb: ReturnType<typeof createMysqlDb> | null = null;

async function freshDatabase(): Promise<{ db: Db; dialect: Dialect }> {
  if (!MYSQL_URL) return { db: createSqliteDb(':memory:'), dialect: 'sqlite' };
  mysqlDb ??= createMysqlDb(MYSQL_URL);
  const conn = await mysqlDb.pool.getConnection();
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    const [tables] = await conn.query('SHOW TABLES');
    for (const row of tables as Record<string, string>[]) await conn.query(`DROP TABLE \`${Object.values(row)[0]}\``);
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  } finally {
    conn.release();
  }
  return { db: mysqlDb, dialect: 'mysql' };
}

export async function closeTestDatabase() {
  await mysqlDb?.end();
  mysqlDb = null;
}

export const ACCOUNTS = {
  admin: 'admin@simpeg-demo.test',
  hr: 'operator@simpeg-demo.test',
  employee: 'pegawai@simpeg-demo.test',
} as const;

export const SETUP_TOKEN = 'test-setup-token-0123456789abcdef';

/** Fresh in-memory database + app per test file. */
export async function createTestApp(options: { demoMode?: boolean } = {}) {
  const { db, dialect } = await freshDatabase();
  await migrate(db, dialect);
  await seed(db, { employees: 25 });
  const app = createApp(() => ({ db, dialect, setupToken: SETUP_TOKEN, demoMode: options.demoMode ?? false, secureCookies: false }));

  const request = (path: string, init: RequestInit & { cookie?: string; json?: unknown } = {}) => {
    const headers = new Headers(init.headers);
    if (init.cookie) headers.set('cookie', init.cookie);
    if (init.json !== undefined) headers.set('content-type', 'application/json');
    const method = (init.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && !headers.has('x-requested-with')) headers.set('x-requested-with', 'fetch');
    return app.request(`http://localhost/api${path}`, {
      ...init,
      method,
      headers,
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
    });
  };

  const login = async (role: keyof typeof ACCOUNTS, password = DEMO_PASSWORD) => {
    const res = await request('/auth/login', { method: 'POST', json: { email: ACCOUNTS[role], password } });
    if (res.status !== 200) throw new Error(`login ${role} failed: ${res.status} ${await res.text()}`);
    const cookie = res.headers.get('set-cookie')!.split(';')[0]!;
    return cookie;
  };

  return { app, db, request, login };
}

export function validEmployee(overrides: Record<string, unknown> = {}) {
  return {
    employee_number: 'DEMO-9000000001',
    full_name: 'Pegawai Uji Coba',
    gender: 'P',
    birth_place: 'Bandung',
    birth_date: '1990-05-17',
    email: 'uji.coba@pegawai-demo.test',
    phone: '081234567890',
    address: 'Jl. Uji No. 1',
    employment_type: 'PNS',
    rank_grade: 'III/a',
    department_id: 1,
    position_id: 1,
    status: 'aktif',
    hire_date: '2015-03-01',
    ...overrides,
  };
}
