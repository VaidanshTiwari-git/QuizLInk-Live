import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogOut, Sparkles } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../firebase/authContext';
import { ThemeModeSwitcher } from './ThemeModeSwitcher';

export const Navbar: React.FC<{ hideAuth?: boolean }> = ({ hideAuth = false }) => {
  const { user, signInWithGoogle, signOut } = useAuth();
  const { reduceMotion, systemReduceMotion, effectiveReduceMotion, toggleReduceMotion } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPhotoFailed(false);
  }, [user?.photoURL]);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  const handleSignIn = async () => {
    const signedIn = await signInWithGoogle();
    if (signedIn && location.pathname !== '/') {
      navigate('/');
    }
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOut();
    navigate('/');
  };

  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Organizer';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <header className="no-print sticky top-0 z-30 ql-header transition-colors w-full">
      <div className="w-full max-w-full lg:max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Clickable brand wordmark linking to home */}
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <Link
            to="/"
            className="ql-header-brand cursor-pointer font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 hover:opacity-80 transition-opacity duration-200 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-lg px-1 -mx-1"
          >
            QuizLink
          </Link>
        </div>

        {/* Zone 2: Concise navigation links */}
        {!hideAuth && (
          user ? (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
              <Link
                to="/dashboard"
                className={`ql-header-nav-link hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                  location.pathname === '/dashboard'
                    ? 'ql-header-nav-link-active text-slate-900 dark:text-white underline underline-offset-8'
                    : ''
                }`}
              >
                Dashboard
              </Link>
            </nav>
          ) : (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
              <Link
                to="/#workflow"
                onClick={(e) => {
                  if (location.pathname === '/') {
                    e.preventDefault();
                    document.getElementById('workflow')?.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                className="ql-header-nav-link hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                How it works
              </Link>
              <Link
                to="/#features"
                onClick={(e) => {
                  if (location.pathname === '/') {
                    e.preventDefault();
                    document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                className="ql-header-nav-link hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Features
              </Link>
            </nav>
          )
        )}

        {/* Zone 3: Top-right account menu or Sign in */}
        {!hideAuth && (
          <div className="flex items-center shrink-0 relative" ref={menuRef}>
          {user ? (
            <>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
                className="ql-btn-primary w-10 h-10 min-w-[40px] min-h-[40px] !rounded-full overflow-hidden font-semibold text-sm flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:focus-visible:ring-slate-300 transition-transform duration-200 active:scale-95"
              >
                {user.photoURL && !photoFailed ? (
                  <img
                    src={user.photoURL}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setPhotoFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{initial}</span>
                )}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-12 w-[min(18.5rem,calc(100vw-1.5rem))] ql-card py-2 z-50"
                >
                  <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-700/70">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {displayName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {user.email}
                    </p>
                  </div>

                  <div className="py-1">
                    <Link
                      to="/dashboard"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="w-full px-4 py-2.5 min-h-[44px] flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/75 dark:hover:bg-slate-800/70 transition-colors"
                    >
                      <LayoutDashboard className="w-4 h-4 shrink-0" />
                      My Dashboard
                    </Link>

                    <div className="px-4 py-2.5 space-y-2 border-t border-slate-200/70 dark:border-slate-700/60">
                      <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                        Theme
                      </span>
                      <ThemeModeSwitcher size="sm" className="w-full" />
                    </div>

                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={effectiveReduceMotion}
                      onClick={toggleReduceMotion}
                      className="w-full px-4 py-2.5 min-h-[44px] flex items-center justify-between gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/75 dark:hover:bg-slate-800/70 transition-colors"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>Reduce motion</span>
                      </span>
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-md ${
                          effectiveReduceMotion
                            ? 'ql-theme-pill-active'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {systemReduceMotion && !reduceMotion
                          ? 'System'
                          : effectiveReduceMotion
                          ? 'On'
                          : 'Off'}
                      </span>
                    </button>
                  </div>

                  <div className="pt-1 border-t border-slate-200/80 dark:border-slate-700/70">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      className="w-full px-4 py-2.5 min-h-[44px] flex items-center gap-2.5 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="ql-btn-primary px-3.5 sm:px-4 py-2 min-h-[38px] sm:min-h-[40px] text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
            >
              Sign in<span className="hidden min-[400px]:inline"> with Google</span>
            </button>
          )}
          </div>
        )}
      </div>
    </header>
  );
};
