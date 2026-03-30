import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { loginUser, registerUser } from '@/api/client';
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, UserCircle2 } from 'lucide-react';

const Login = () => {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Username and password are required');
      return;
    }

    if (isRegister && password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      const res = isRegister
        ? await registerUser(username.trim(), password, confirmPassword)
        : await loginUser(username.trim(), password);

      login(res.token, res.user);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f3f4f7]">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl items-center justify-center px-4 py-8">
        <div className="w-full max-w-[500px] rounded-[20px] border border-subtle bg-white px-7 py-7 shadow-[0_14px_34px_rgba(15,23,42,0.08)]">
          <div className="text-center">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-subtle bg-white shadow-sm">
              <KeyRound className="h-5 w-5 text-[#f09131]" />
            </div>
            <h1 className="mt-4 font-heading text-[1.85rem] font-semibold tracking-[-0.03em] text-text-primary">Perform AI</h1>
            <p className="mt-1.5 text-[1rem] font-medium text-text-secondary">
              Sign in or create an account
            </p>
          </div>

          <div className="mt-7 flex border-b border-subtle">
            <button
              type="button"
              onClick={() => { setIsRegister(false); setError(''); }}
              className={`flex-1 pb-2.5 text-[1rem] font-semibold transition-colors ${
                !isRegister ? 'border-b-2 border-text-primary text-text-primary' : 'text-text-secondary'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setIsRegister(true); setError(''); }}
              className={`flex-1 pb-2.5 text-[1rem] font-semibold transition-colors ${
                isRegister ? 'border-b-2 border-text-primary text-text-primary' : 'text-text-secondary'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4.5">
            <div>
              <label className="mb-2 block text-[0.98rem] font-semibold text-text-primary">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-text-secondary/65" />
                <input
                  type="text"
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="username"
                  className="h-12 w-full rounded-xl border border-subtle bg-white pl-12 pr-4 text-[0.98rem] font-medium text-text-primary placeholder:text-text-secondary/55 focus:border-text-primary/25 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-[0.98rem] font-semibold text-text-primary">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-text-secondary/65" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  className="h-12 w-full rounded-xl border border-subtle bg-white pl-12 pr-12 text-[0.98rem] font-medium text-text-primary placeholder:text-text-secondary/55 focus:border-text-primary/25 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-text-secondary/70 hover:text-text-primary"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {isRegister && (
              <div>
                <label className="mb-2 block text-[0.98rem] font-semibold text-text-primary">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-text-secondary/65" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    autoComplete="new-password"
                    className="h-12 w-full rounded-xl border border-subtle bg-white pl-12 pr-12 text-[0.98rem] font-medium text-text-primary placeholder:text-text-secondary/55 focus:border-text-primary/25 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-text-secondary/70 hover:text-text-primary"
                  >
                    {showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-error/20 bg-error/10 px-3 py-2">
                <p className="text-sm text-error">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0f172a] text-[0.98rem] font-semibold text-white transition-colors hover:bg-[#111d34] disabled:opacity-50"
            >
              {loading ? 'Please wait...' : isRegister ? 'Register' : 'Sign In'}
              {!loading && <ArrowRight className="h-5 w-5" />}
            </button>
          </form>

          <div className="mt-5">
            <p className="text-center text-[0.9rem] text-text-secondary">or continue with</p>
            <button
              type="button"
              className="mt-3.5 flex w-full items-center justify-between rounded-xl border border-subtle bg-white px-4 py-2.5 text-left hover:bg-[#fafafa]"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#f2f5fb]">
                  <UserCircle2 className="h-5 w-5 text-text-secondary" />
                </span>
                <div className="leading-tight">
                  <p className="text-[0.92rem] font-semibold text-text-primary">Continue with Google</p>
                  <p className="text-[0.78rem] text-text-secondary">Use your Google account</p>
                </div>
              </div>
              <span className="text-[1.1rem] font-semibold text-[#4285F4]">G</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
