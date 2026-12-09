import { Check, LogOut, Menu as MenuIcon, Monitor, Moon, Sun } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCluster } from '@/context/ClusterContext';
import { IconButton } from '@/components/ui/Button';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/Menu';
import { StatusDot, type Status } from '@/components/ui/StatusDot';
import { useTheme, type ThemePreference } from '@/hooks/useTheme';
import { cn } from '@/lib/cn';
import { SearchBox } from './SearchBox';

interface TopbarProps {
  query: string;
  onQueryChange: (q: string) => void;
  onSearch: (q: string) => void;
  scopeHint?: string;
  onOpenNav: () => void;
}

const THEMES: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

function ThemeMenu() {
  const { preference, setPreference } = useTheme();
  const Current = preference === 'dark' ? Moon : preference === 'light' ? Sun : Monitor;
  return (
    <Menu width={176} trigger={<IconButton label="Change theme"><Current className="h-[18px] w-[18px]" /></IconButton>}>
      {THEMES.map(({ value, label, icon: Icon }) => (
        <MenuItem key={value} icon={<Icon className="h-4 w-4" />} onSelect={() => setPreference(value)} hint={preference === value ? undefined : undefined} selected={false}>
          <span className="flex items-center justify-between">{label}{preference === value && <Check className="h-4 w-4 text-accent-ink" />}</span>
        </MenuItem>
      ))}
    </Menu>
  );
}

/** Who is signed in, and the way out. Absent when the naming server runs without authentication. */
function AccountMenu() {
  const { state, logout } = useAuth();
  if (state.status !== 'authed') return null;
  const { username } = state.session;
  return (
    <Menu
      width={208}
      trigger={
        <IconButton label={`Account: ${username}`}>
          <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-[13px] font-semibold uppercase text-white">{username[0]}</span>
        </IconButton>
      }
    >
      <MenuLabel>Signed in as <span className="font-semibold text-ink">{username}</span></MenuLabel>
      <MenuSeparator />
      <MenuItem icon={<LogOut className="h-4 w-4" />} onSelect={() => void logout()}>Sign out</MenuItem>
    </Menu>
  );
}

/** At-a-glance health of the whole system, linking to the details. */
function ConnectionPill() {
  const { naming, nodes } = useCluster();
  const down = nodes.filter((n) => n.status === 'offline').length;
  let status: Status = 'online';
  let label = 'Connected';
  if (naming.status === 'checking') { status = 'checking'; label = 'Connecting'; }
  else if (naming.status === 'offline') { status = 'offline'; label = 'Disconnected'; }
  else if (down > 0) { status = 'offline'; label = 'Degraded'; }
  return (
    <a
      href="#/servers"
      className={cn(
        'focus-ring hidden h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors sm:inline-flex',
        status === 'offline' ? 'border-bad/30 bg-bad-soft text-bad' : 'border-line bg-surface text-ink-2 hover:bg-subtle',
      )}
    >
      <StatusDot status={status} className="ring-0" />
      {label}
    </a>
  );
}

export function Topbar({ query, onQueryChange, onSearch, scopeHint, onOpenNav }: TopbarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6">
      <IconButton label="Open menu" onClick={onOpenNav} className="-ml-2 lg:hidden"><MenuIcon className="h-5 w-5" /></IconButton>
      <SearchBox value={query} onChange={onQueryChange} onSubmit={onSearch} scopeHint={scopeHint} />
      <div className="ml-auto flex items-center gap-2">
        <ConnectionPill />
        <ThemeMenu />
        <AccountMenu />
      </div>
    </header>
  );
}
