'use client';

import {
  CircleCheck,
  CircleX,
  KeyRound,
  LogOut,
  Monitor,
  MonitorSmartphone,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  SunMoon,
  UserRound,
  Wrench,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { IconSwap } from '@/components/ui/MorphIcon';
import { SlidePanels } from '@/components/ui/SlidePanels';
import { Tabs } from '@/components/ui/Tabs';
import { authApi } from '@/lib/api/auth';
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { API_BASE_URL, API_MODE, PASSWORD_MIN } from '@/lib/config';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime, formatInteger, initials } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { spring } from '@/lib/motion';
import { securityService } from '@/lib/services/security';
import { revealOrigin, useTheme } from '@/lib/theme/theme';

import { SettingsNav } from './StoreSettings';

const TABS = [
  { value: 'profile', label: 'Profile', icon: UserRound },
  { value: 'appearance', label: 'Appearance', icon: SunMoon },
  { value: 'security', label: 'Security', icon: ShieldCheck },
  { value: 'system', label: 'System', icon: Wrench },
];

export function SettingsView() {
  const { access } = useAuth();
  const [tab, setTab] = useState('profile');
  const index = TABS.findIndex((t) => t.value === tab);

  // Security overview (Stitch design 146). MFA and sessions are not in the API yet.
  const security = useResource(() => securityService.overview(), []);
  const roleNames = access?.roles.map((r) => r.name).join(', ');
  const kpiData =
    security.data !== undefined || security.error ? { ...(security.data ?? { mfa: null, activeSessions: null }), roleNames } : undefined;
  const kpiCards = [
    {
      id: 'password',
      label: 'Password status',
      value: () => 'Set',
      caption: () => (access && !access.isOwner ? 'Changed by the main admin' : 'Change it under Security'),
      captionTone: 'success',
      onSelect: () => setTab('security'),
    },
    { id: 'mfa', label: 'Multi-factor authentication', value: (d) => d.mfa, caption: () => 'Method not chosen yet', captionTone: 'warning' },
    {
      id: 'sessions',
      label: 'Active sessions',
      value: (d) => (d.activeSessions === null ? null : `${formatInteger(d.activeSessions)} ${d.activeSessions === 1 ? 'device' : 'devices'}`),
      caption: () => 'Including this one',
    },
    {
      id: 'role',
      label: 'Assigned role',
      value: (d) => (access ? d.roleNames || 'None' : null),
      caption: () => 'You can’t change your own roles',
      onSelect: () => setTab('profile'),
    },
  ];

  return (
    <>
      <SettingsNav />
      <PageHeader title="My account" description="Your profile, appearance and sign-in security." />
      <KpiGrid label="Security overview" cards={kpiCards} data={kpiData} />
      <Tabs tabs={TABS} value={tab} onChange={setTab} ariaLabel="Settings sections" idBase="settings" className="mb-5" />
      <SlidePanels index={index} panelKey={tab} id="settings-panel" labelledBy={`settings-tab-${tab}`}>
        <div className="max-w-2xl">
          {tab === 'profile' && <ProfilePanel />}
          {tab === 'appearance' && <AppearancePanel />}
          {tab === 'security' && <SecurityPanel />}
          {tab === 'system' && <SystemPanel />}
        </div>
      </SlidePanels>
    </>
  );
}

function Panel({ title, description, children }) {
  return (
    <section className="mb-4 rounded-lg border border-border bg-surface p-4 shadow-card sm:p-5">
      <h2 className="text-section text-fg">{title}</h2>
      {description && <p className="mt-1 mb-4 text-caption text-muted">{description}</p>}
      {children}
    </section>
  );
}

function ProfilePanel() {
  const { user, access } = useAuth();
  return (
    <>
    <Panel title="Profile" description="Profile editing arrives with the user-management API.">
      <div className="flex items-center gap-4">
        <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-h4 text-primary-ink">
          {initials(user.firstName, user.lastName)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold text-fg">
            {user.firstName} {user.lastName}
          </p>
          <p className="truncate text-caption text-muted">{user.email}</p>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-4 text-body">
        <div>
          <dt className="text-meta text-muted">Email</dt>
          <dd className="mt-1">
            <StatusBadge status={user.emailVerified ? 'ACTIVE' : 'PENDING'} label={user.emailVerified ? 'Verified' : 'Not verified'} />
          </dd>
        </div>
        <div>
          <dt className="text-meta text-muted">Account created</dt>
          <dd className="mt-1 text-fg">{formatDate(user.createdAt)}</dd>
        </div>
      </dl>
    </Panel>
    <Panel title="Your access" description="What your roles let you do here. Only an owner can change your roles.">
      {access ? (
        <dl className="grid grid-cols-2 gap-4 text-body">
          <div className="col-span-2">
            <dt className="text-meta text-muted">Roles</dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {access.roles.length === 0 && <span className="text-muted">None</span>}
              {access.roles.map((role) => (
                <StatusBadge key={role.id} status={role.templateKey === 'owner' ? 'TRADE' : 'NOT_APPLIED'} label={role.name} />
              ))}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="text-meta text-muted">Permissions</dt>
            <dd className="mt-1 text-fg">
              {access.isOwner ? 'Every permission (owner)' : `${access.permissions.length} permissions`}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="text-caption text-muted">Your access could not be loaded. The API still checks every request.</p>
      )}
    </Panel>
    </>
  );
}

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

/**
 * Theme picker: a radio group of three cards with live previews. Each preview renders
 * real tokens by setting its own data-theme, so it stays accurate when the palette
 * changes. The selection ring slides between cards (shared layoutId).
 */
function AppearancePanel() {
  const { preference, resolved, setTheme } = useTheme();

  return (
    <Panel title="Theme" description="Saved on this device. System follows your device's light or dark setting.">
      <fieldset>
        <legend className="sr-only">Theme</legend>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {THEME_OPTIONS.map((option) => {
            const selected = preference === option.value;
            const Icon = option.icon;
            return (
              <label
                key={option.value}
                className={cn(
                  'relative flex cursor-pointer flex-col gap-2 rounded-lg border p-1.5 transition-[transform,border-color] duration-100 ease-out active:scale-[0.97] sm:p-2',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
                  selected ? 'border-transparent' : 'border-border hover:border-border-strong',
                )}
              >
                <input
                  type="radio"
                  name="theme"
                  value={option.value}
                  checked={selected}
                  onChange={(event) => setTheme(option.value, { origin: revealOrigin({ currentTarget: event.currentTarget.parentElement }) })}
                  className="sr-only"
                />
                {selected && (
                  <motion.span
                    layoutId="theme-choice"
                    transition={spring.snappy}
                    aria-hidden
                    className="pointer-events-none absolute -inset-px rounded-lg border-2 border-primary"
                  />
                )}
                <ThemePreview theme={option.value} />
                <span className="flex items-center gap-1.5 px-0.5 text-body font-semibold text-fg">
                  <Icon aria-hidden className={cn('size-4 shrink-0', selected ? 'text-primary-ink' : 'text-muted')} />
                  {option.label}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <p className="mt-4 text-caption text-muted" aria-live="polite">
        {preference === 'system' ? `Following your device, currently ${resolved}.` : `Always ${resolved}.`}{' '}
        The sun and moon button in the <span className="lg:hidden">top bar</span>
        <span className="hidden lg:inline">sidebar</span> switches it too.
      </p>
    </Panel>
  );
}

function ThemePreview({ theme }) {
  if (theme === 'system') {
    return (
      <span aria-hidden className="grid h-16 grid-cols-2 overflow-hidden rounded-md border border-border sm:h-20">
        <MiniApp theme="light" />
        <MiniApp theme="dark" />
      </span>
    );
  }
  return (
    <span aria-hidden className="block h-16 overflow-hidden rounded-md border border-border sm:h-20">
      <MiniApp theme={theme} />
    </span>
  );
}

/** A tiny flat sketch of the app shell, rendered with the given theme's tokens. */
function MiniApp({ theme }) {
  return (
    <span data-theme={theme} className="flex h-full bg-bg">
      <span className="w-1/4 border-r border-border bg-surface" />
      <span className="flex flex-1 flex-col gap-1 p-1.5">
        <span className="h-1.5 w-3/4 rounded-full bg-fg" />
        <span className="h-1.5 w-1/2 rounded-full bg-subtle" />
        <span className="mt-auto h-3 w-1/2 max-w-8 rounded-sm bg-primary" />
      </span>
    </span>
  );
}

function SecurityPanel() {
  const { access, changePassword, logoutAll } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    const next = {};
    if (!form.current) next.current = 'Enter your current password.';
    if (form.next.length < PASSWORD_MIN) next.next = `Use at least ${PASSWORD_MIN} characters.`;
    if (form.confirm !== form.next) next.confirm = 'The passwords do not match.';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await changePassword({ currentPassword: form.current, newPassword: form.next });
      setForm({ current: '', next: '', confirm: '' });
      toast({ title: 'Password changed', description: 'Your other sessions were signed out.', tone: 'success' });
    } catch (error) {
      if (error?.code === 'INVALID_CREDENTIALS') setErrors({ current: 'That is not your current password.' });
      else setErrors({ next: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  async function signOutEverywhere() {
    setSigningOut(true);
    try {
      const { revokedSessions } = await logoutAll();
      toast({ title: 'Signed out everywhere', description: `${revokedSessions} session(s) ended.`, tone: 'success' });
      router.replace('/login');
    } catch (error) {
      toast({ title: 'Could not sign out everywhere', description: errorMessage(error), tone: 'danger' });
      setSigningOut(false);
      setConfirmOpen(false);
    }
  }

  return (
    <>
      {/* Only the main admin changes passwords: their own here, everyone else's under Staff. */}
      {access && !access.isOwner ? (
        <Panel title="Password" description="Only the main admin can change your password. Ask them if you need a new one." />
      ) : (
      <Panel title="Change password" description="Changing it signs you out on every other device.">
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
          <TextField label="Current password" type="password" autoComplete="current-password" value={form.current} onChange={set('current')} error={errors.current} />
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            hint={`At least ${PASSWORD_MIN} characters. Avoid common passwords and your name.`}
            value={form.next}
            onChange={set('next')}
            error={errors.next}
          />
          <TextField label="Confirm new password" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
          <div>
            <Button type="submit" icon={KeyRound} loading={saving}>
              Update password
            </Button>
          </div>
        </form>
      </Panel>
      )}

      <Panel title="Sessions" description="End every admin session for your account, including this one.">
        <Button variant="danger" icon={LogOut} onClick={() => setConfirmOpen(true)}>
          Sign out everywhere
        </Button>
      </Panel>

      <Dialog
        open={confirmOpen}
        onClose={() => !signingOut && setConfirmOpen(false)}
        title="Sign out everywhere?"
        description="Every admin session for your account ends, including this one."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={signingOut}>
              Cancel
            </Button>
            <Button variant="danger" onClick={signOutEverywhere} loading={signingOut}>
              Sign out everywhere
            </Button>
          </>
        }
      />
    </>
  );
}

function SystemPanel() {
  const { sessionExpiresAt } = useAuth();
  const [health, setHealth] = useState({ state: 'idle' });

  async function check() {
    setHealth({ state: 'checking' });
    try {
      await authApi.health();
      setHealth({ state: 'ok' });
    } catch (error) {
      setHealth({ state: 'down', message: errorMessage(error) });
    }
  }

  const icon = health.state === 'ok' ? CircleCheck : health.state === 'down' ? CircleX : MonitorSmartphone;

  return (
    <Panel title="Connection" description="Where this app sends requests.">
      <dl className="grid grid-cols-1 gap-4 text-body sm:grid-cols-2">
        <div>
          <dt className="text-meta text-muted">API mode</dt>
          <dd className="mt-1">
            <StatusBadge status={API_MODE === 'mock' ? 'PENDING' : 'ACTIVE'} label={API_MODE === 'mock' ? 'Mock (sample data)' : 'Live'} />
          </dd>
        </div>
        <div>
          <dt className="text-meta text-muted">API base URL</dt>
          <dd className="mt-1 font-mono text-meta break-all text-fg">{API_BASE_URL}</dd>
        </div>
        <div>
          <dt className="text-meta text-muted">Session ends</dt>
          <dd className="mt-1 text-fg">{sessionExpiresAt ? formatDateTime(sessionExpiresAt) : 'After a reload this is not reported'}</dd>
        </div>
      </dl>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button variant="secondary" icon={RefreshCw} onClick={check} loading={health.state === 'checking'}>
          Check API health
        </Button>
        {health.state !== 'idle' && health.state !== 'checking' && (
          <span className={`flex items-center gap-2 text-body ${health.state === 'ok' ? 'text-success' : 'text-danger'}`}>
            <IconSwap icon={icon} iconKey={health.state} />
            {health.state === 'ok' ? 'API is up' : health.message}
          </span>
        )}
      </div>
    </Panel>
  );
}
