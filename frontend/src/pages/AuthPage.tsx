import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { validatePassword, validateUsername } from '@/api/auth';
import { DfsError } from '@/api/http';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Logo';
import { useAuth } from '@/context/AuthContext';

type Mode = 'login' | 'register';

/** Sign-in / create-account page, shown whenever the naming server asks for authentication. */
export function AuthPage({ notice }: { notice?: string }) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [reveal, setReveal] = useState(false);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => { document.title = 'Sign in · DFS Drive'; }, []);

  const registering = mode === 'register';
  // At sign-in the server is the judge; the format rules only help while creating an account.
  const usernameError = registering ? validateUsername(username) : username ? null : 'Enter your username.';
  const passwordError = registering ? validatePassword(password) : password ? null : 'Enter your password.';
  const confirmError = registering && confirm !== password ? 'The passwords don’t match.' : null;
  const invalid = Boolean(usernameError || passwordError || confirmError);

  const switchMode = (next: Mode) => {
    setMode(next);
    setTouched(false);
    setServerError(null);
    setConfirm('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (invalid || busy) return;
    setBusy(true);
    setServerError(null);
    try {
      await (registering ? register : login)(username, password);
    } catch (err) {
      // the backend's own sentence is the most precise ("Invalid username or password.", "…try again in 30 seconds.")
      setServerError(err instanceof DfsError ? err.detail ?? err.message : 'Something went wrong.');
      setBusy(false);
    }
  };

  const show = touched;
  return (
    <div className="flex min-h-full items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-7">
          <h1 className="text-lg font-semibold tracking-tight text-ink">{registering ? 'Create your drive' : 'Welcome back'}</h1>
          <p className="mt-1 text-[13.5px] text-ink-3">
            {registering ? 'Your files live in a private space only you can open.' : 'Sign in to open your files.'}
          </p>

          {notice && !serverError && (
            <p role="status" className="mt-4 rounded-lg border border-line bg-subtle px-3 py-2 text-[13px] text-ink-2">{notice}</p>
          )}

          <form onSubmit={submit} noValidate className="mt-5 space-y-4">
            <div>
              <label htmlFor="auth-username" className="mb-1.5 block text-[13px] font-medium text-ink-2">Username</label>
              <input
                id="auth-username"
                data-autofocus
                value={username}
                onChange={(e) => { setUsername(e.target.value.toLowerCase()); setServerError(null); }}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={show && !!usernameError}
                className={`field ${show && usernameError ? 'border-bad focus:border-bad focus:ring-bad/15' : ''}`}
              />
              {show && usernameError && <p role="alert" className="mt-1.5 text-[13px] text-bad">{usernameError}</p>}
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-[13px] font-medium text-ink-2">Password</label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={reveal ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setServerError(null); }}
                  autoComplete={registering ? 'new-password' : 'current-password'}
                  aria-invalid={show && !!passwordError}
                  className={`field pr-10 ${show && passwordError ? 'border-bad focus:border-bad focus:ring-bad/15' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setReveal((r) => !r)}
                  aria-label={reveal ? 'Hide password' : 'Show password'}
                  className="focus-ring absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-ink-3 hover:bg-subtle hover:text-ink"
                >
                  {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {show && passwordError && <p role="alert" className="mt-1.5 text-[13px] text-bad">{passwordError}</p>}
            </div>

            {registering && (
              <div>
                <label htmlFor="auth-confirm" className="mb-1.5 block text-[13px] font-medium text-ink-2">Confirm password</label>
                <input
                  id="auth-confirm"
                  type={reveal ? 'text' : 'password'}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  aria-invalid={show && !!confirmError}
                  className={`field ${show && confirmError ? 'border-bad focus:border-bad focus:ring-bad/15' : ''}`}
                />
                {show && confirmError && <p role="alert" className="mt-1.5 text-[13px] text-bad">{confirmError}</p>}
              </div>
            )}

            {serverError && <p role="alert" className="rounded-lg border border-bad/30 bg-bad-soft px-3 py-2 text-[13px] text-bad">{serverError}</p>}

            <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full">
              {registering ? 'Create account' : 'Sign in'}
            </Button>
          </form>
        </div>

        <p className="mt-5 text-center text-[13.5px] text-ink-3">
          {registering ? 'Already have an account?' : 'New here?'}{' '}
          <button type="button" onClick={() => switchMode(registering ? 'login' : 'register')} className="focus-ring rounded font-medium text-accent-ink hover:underline">
            {registering ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </div>
    </div>
  );
}
