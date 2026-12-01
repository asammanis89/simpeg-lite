import '../styles/app.css';
import type { Role } from '../../shared/constants';
import { ROLE_LABELS } from '../../shared/constants';
import { api } from './api';
import { startMotion } from './motion';
import { startOverflowMenus } from './overflow';
import { initTheme, themeToggleButton } from './theme';
import { $, confirmDialog, html, initials, raw, setHtml, showError, toast } from './dom';

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  employee_id: number | null;
}

interface NavItem {
  key: string;
  label: string;
  icon: string;
  href: string;
  roles: Role[];
  section: string;
}

const NAV: NavItem[] = [
  { key: 'dashboard', label: 'Dasbor', icon: 'grid-1x2', href: '/app/dashboard.html', roles: ['admin', 'hr', 'employee'], section: 'Utama' },
  { key: 'profile', label: 'Profil Saya', icon: 'person-vcard', href: '/app/employee.html?me=1', roles: ['employee'], section: 'Utama' },
  { key: 'employees', label: 'Data Pegawai', icon: 'people', href: '/app/employees.html', roles: ['admin', 'hr'], section: 'Kepegawaian' },
  { key: 'departments', label: 'Unit Kerja', icon: 'diagram-3', href: '/app/departments.html', roles: ['admin', 'hr'], section: 'Data Master' },
  { key: 'positions', label: 'Jabatan', icon: 'briefcase', href: '/app/positions.html', roles: ['admin', 'hr'], section: 'Data Master' },
  { key: 'users', label: 'Manajemen Akun', icon: 'person-gear', href: '/app/users.html', roles: ['admin'], section: 'Administrasi' },
  { key: 'site', label: 'Tampilan Situs', icon: 'palette-fill', href: '/app/site.html', roles: ['admin'], section: 'Administrasi' },
  { key: 'activity', label: 'Log Aktivitas', icon: 'clock-history', href: '/app/activity.html', roles: ['admin'], section: 'Administrasi' },
  { key: 'account', label: 'Akun & Kata Sandi', icon: 'shield-lock', href: '/app/account.html', roles: ['admin', 'hr', 'employee'], section: 'Akun' },
];

export const DEMO_NOTICE = 'Demo portofolio independen — bukan sistem resmi pemerintah. Seluruh data bersifat sintetis.';

/**
 * Renders the authenticated app shell (banner, sidebar, top bar) and returns the signed-in user.
 * Pages pass the roles allowed to view them; others are sent to the dashboard (the API enforces this too).
 */
export async function mountApp(activeKey: string, allowed: Role[] = ['admin', 'hr', 'employee']): Promise<{ user: CurrentUser; content: HTMLElement }> {
  let user: CurrentUser;
  try {
    user = (await api<{ user: CurrentUser }>('/auth/me')).user;
  } catch (error) {
    showError(error);
    throw error;
  }
  if (!allowed.includes(user.role)) {
    location.replace('/app/dashboard.html');
    throw new Error('forbidden');
  }

  const pageContent = $('#page')!;
  pageContent.remove();
  // Keep page-level siblings such as modal dialogs; they are re-attached after the shell is rendered.
  const keep = [...document.body.children].filter((el) => el.tagName !== 'SCRIPT');
  const items = NAV.filter((item) => item.roles.includes(user.role));
  const sections = [...new Set(items.map((i) => i.section))];

  setHtml(
    document.body,
    html`<a class="visually-hidden-focusable btn btn-light position-absolute m-2" href="#main">Lewati ke konten</a>
    <div class="demo-banner" role="note">${DEMO_NOTICE}</div>
    <div class="app-shell">
      <aside class="sidebar" id="sidebar" aria-label="Navigasi utama">
        <a class="brand" href="/app/dashboard.html"><img src="/brand/icon.svg" class="brand-icon" width="38" height="38" alt="" />
          <span><span class="brand-name d-block">SIMPEG Lite</span><span class="brand-sub">Sistem Info Kepegawaian</span></span></a>
        <nav>
          ${sections.map(
            (section) => html`<div class="nav-section">${section}</div>
              ${items
                .filter((i) => i.section === section)
                .map(
                  (i) => html`<a class="nav-link ${i.key === activeKey ? 'active' : ''}" href="${i.href}" ${i.key === activeKey ? raw('aria-current="page"') : ''}><i class="bi bi-${i.icon}" aria-hidden="true"></i>${i.label}</a>`,
                )}`,
          )}
        </nav>
        <div class="sidebar-footer"><div class="fw-bold mb-1 sf-title">Demo portofolio</div>Data pegawai sintetis. Tidak terhubung dengan sistem pemerintah mana pun.
          <a class="d-inline-block mt-2 fw-semibold text-decoration-none" href="/tentang.html"><i class="bi bi-info-circle me-1" aria-hidden="true"></i>Tentang aplikasi</a></div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button class="btn btn-light d-lg-none" id="menu-toggle" aria-controls="sidebar" aria-expanded="false" aria-label="Buka menu"><i class="bi bi-list fs-5"></i></button>
          <div class="today d-none d-md-flex"><i class="bi bi-calendar3" aria-hidden="true"></i>${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
          <div class="ms-auto d-flex align-items-center gap-2">
            ${themeToggleButton()}
            <div class="text-end d-none d-sm-block lh-sm">
              <div class="fw-semibold small">${user.name}</div>
              <div class="text-muted" style="font-size:.75rem">${ROLE_LABELS[user.role]}</div>
            </div>
            <span class="avatar" aria-hidden="true">${initials(user.name)}</span>
            <button class="btn btn-outline-secondary btn-sm ms-1" id="logout"><i class="bi bi-box-arrow-right" aria-hidden="true"></i><span class="d-none d-md-inline ms-1">Keluar</span></button>
          </div>
        </header>
        <main class="content" id="main" tabindex="-1"></main>
      </div>
    </div>`,
  );
  const main = $('#main')!;
  main.append(pageContent);
  pageContent.hidden = false;
  document.body.append(...keep);
  initTheme();
  startMotion();
  startOverflowMenus();

  // Mobile drawer
  const sidebar = $('#sidebar')!;
  const toggle = $<HTMLButtonElement>('#menu-toggle')!;
  const close = () => {
    sidebar.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
    $('.sidebar-backdrop')?.remove();
  };
  toggle.addEventListener('click', () => {
    sidebar.classList.add('open');
    toggle.setAttribute('aria-expanded', 'true');
    const backdrop = document.createElement('div');
    backdrop.className = 'sidebar-backdrop';
    backdrop.addEventListener('click', close);
    document.body.append(backdrop);
  });
  document.addEventListener('keydown', (e) => e.key === 'Escape' && close());

  $('#logout')!.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Keluar', message: 'Akhiri sesi Anda sekarang?', confirmText: 'Keluar', danger: false }))) return;
    try {
      await api('/auth/logout', { method: 'POST' });
      location.href = '/?logout=1';
    } catch (error) {
      showError(error);
    }
  });

  const flash = sessionStorage.getItem('flash');
  if (flash) {
    sessionStorage.removeItem('flash');
    toast(flash);
  }
  return { user, content: pageContent };
}

/** Show a success toast on the next page (used after redirects). */
export function flashNext(message: string) {
  sessionStorage.setItem('flash', message);
}
