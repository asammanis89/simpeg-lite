import type { Role } from '../shared/constants';
import type { Db, Dialect } from './db/types';

/** Values injected per request (by the worker entry or the local Node server). */
export interface AppBindings {
  db: Db;
  dialect: Dialect;
  /** Secret for one-off setup endpoints (migrate/seed). Unset = endpoints disabled. */
  setupToken?: string;
  /** Allows resetting demo data from the admin UI. */
  demoMode: boolean;
  /** `Secure` cookies require HTTPS; disabled only for local http://localhost. */
  secureCookies: boolean;
}

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  employee_id: number | null;
}

export type AppEnv = {
  Variables: {
    bindings: AppBindings;
    user: SessionUser;
    sessionId: string;
  };
};
