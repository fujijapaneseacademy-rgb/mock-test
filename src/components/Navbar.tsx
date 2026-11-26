import React, { useState } from 'react';
import { motion } from 'motion/react';
import { JLPTLevel, StudentProfile, UserRole } from '../types';
import { getTrialStatus } from '../utils/securityStorage';
import { CurrencyCode, CURRENCY_CONFIGS } from '../utils/currency';
import { FujiLogo } from './FujiLogo';
import { GoogleSignInButton, SyncState } from './GoogleSignInButton';
import { GoogleUser } from '../utils/cloudSync';
import { ShieldCheck, GraduationCap, User, ChevronDown, Sparkles, Globe } from 'lucide-react';

export type NavTab =
  | 'dashboard'
  | 'srs'
  | 'mock-exams'
  | 'speaking-lab'
  | 'career-hub'
  | 'study'
  | 'mistakes'
  | 'planner'
  | 'teacher-portal'
  | 'admin-portal'
  | 'intelligence-centre'
  | 'billing';

interface NavbarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  selectedLevel: JLPTLevel;
  onSelectLevel: (level: JLPTLevel) => void;
  profile: StudentProfile;
  onOpenCashfree: () => void;
  userRole: UserRole;
  onSelectRole: (role: UserRole) => void;
  mistakesCount?: number;
  currency?: CurrencyCode;
  onSelectCurrency?: (currency: CurrencyCode) => void;
  syncState?: SyncState;
  cloudflareConfigured?: boolean;
  onGoogleSignIn?: (user: GoogleUser) => Promise<void>;
  onSignOut?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onSelectTab,
  selectedLevel,
  onSelectLevel,
  profile,
  onOpenCashfree,
  userRole,
  onSelectRole,
  mistakesCount = 0,
  currency = 'INR',
  onSelectCurrency,
  syncState = 'idle',
  cloudflareConfigured = false,
  onGoogleSignIn,
  onSignOut,
}) => {
  const trial = getTrialStatus(profile);
  const levels: JLPTLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-[#FAF9F6]/85 backdrop-blur-xl border-b border-stone-200/80 shadow-[0_2px_20px_rgba(28,25,23,0.03)]">
      <div className="h-0.5 w-full fuji-prism-bar opacity-80" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 sm:gap-4 h-14 sm:h-16">
          {/* Zone 1: Wordmark & Role Indicator */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <button
              onClick={() => {
                if (userRole === 'admin') onSelectTab('admin-portal');
                else if (userRole === 'teacher') onSelectTab('teacher-portal');
                else onSelectTab('dashboard');
              }}
              className="text-left group cursor-pointer focus-visible:outline-none min-w-0"
            >
              <span className="text-sm sm:text-xl font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0 flex items-center gap-1.5 sm:gap-2.5">
                <FujiLogo className="w-5 h-5 sm:w-7 sm:h-7 shrink-0" />
                <span className="sm:hidden">Fuji</span>
                <span className="hidden sm:inline">Fuji Japanese Academy</span>
                <span className="text-xs font-normal text-stone-600 tracking-wider hidden xl:inline ml-1 font-serif">
                  富士アカデミー
                </span>
              </span>
            </button>

            {/* Seamless Role Switcher Dropdown */}
            <div className="relative">
              <button
                onClick={() => setRoleMenuOpen(!roleMenuOpen)}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-all flex items-center gap-1.5 cursor-pointer ${
                  userRole === 'admin'
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : userRole === 'teacher'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-indigo-50 border-indigo-300 text-indigo-900'
                }`}
                title="Switch between Student, Teacher, and Super Admin modes"
              >
                {userRole === 'admin' ? (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 text-rose-700" />
                    <span>Admin</span>
                  </>
                ) : userRole === 'teacher' ? (
                  <>
                    <GraduationCap className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Teacher</span>
                  </>
                ) : (
                  <>
                    <User className="w-3.5 h-3.5 text-indigo-700" />
                    <span>Student</span>
                  </>
                )}
                <ChevronDown className="w-3 h-3 opacity-60" />
              </button>

              {roleMenuOpen && (
                <div className="absolute left-0 mt-2 w-48 bg-white border border-stone-200 rounded-xl shadow-lg p-1.5 z-50 animate-in fade-in zoom-in-95 text-xs">
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase text-stone-400">
                    Switch Active Portal:
                  </div>
                  <button
                    onClick={() => {
                      onSelectRole('student');
                      onSelectTab('dashboard');
                      setRoleMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center gap-2 cursor-pointer ${
                      userRole === 'student' ? 'bg-indigo-50 font-bold text-indigo-900' : 'hover:bg-stone-50 text-stone-700'
                    }`}
                  >
                    <User className="w-3.5 h-3.5 text-indigo-600" />
                    <div>
                      <div>Student Portal</div>
                      <div className="text-[10px] text-stone-400 font-normal">Exams & Spaced Drills</div>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      onSelectRole('teacher');
                      onSelectTab('teacher-portal');
                      setRoleMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center gap-2 cursor-pointer ${
                      userRole === 'teacher' ? 'bg-emerald-50 font-bold text-emerald-900' : 'hover:bg-stone-50 text-stone-700'
                    }`}
                  >
                    <GraduationCap className="w-3.5 h-3.5 text-emerald-600" />
                    <div>
                      <div>Teacher Portal</div>
                      <div className="text-[10px] text-stone-400 font-normal">Batches & Approvals</div>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      onSelectRole('admin');
                      onSelectTab('admin-portal');
                      setRoleMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center gap-2 cursor-pointer ${
                      userRole === 'admin' ? 'bg-rose-50 font-bold text-rose-900' : 'hover:bg-stone-50 text-stone-700'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-rose-600" />
                    <div>
                      <div>Super Admin</div>
                      <div className="text-[10px] text-stone-400 font-normal">Question Bank & AI Gen</div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Zone 3: Currency Switcher, Level Selector, Google Sign-In & Trial Action */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Global Currency Switcher */}
            {onSelectCurrency && (
              <div className="hidden md:flex items-center bg-stone-100 rounded-lg px-2 py-1 border border-stone-200 gap-1">
                <Globe className="w-3.5 h-3.5 text-stone-500" />
                <select
                  aria-label="Select Currency"
                  value={currency}
                  onChange={(e) => onSelectCurrency(e.target.value as CurrencyCode)}
                  className="bg-transparent text-xs font-semibold text-stone-700 focus:outline-none cursor-pointer"
                >
                  {(Object.keys(CURRENCY_CONFIGS) as CurrencyCode[]).map((code) => (
                    <option key={code} value={code}>
                      {CURRENCY_CONFIGS[code].label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Quick Level Switcher */}
            <div className="hidden sm:flex items-center bg-stone-100 rounded-lg p-0.5 border border-stone-200">
              {levels.map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => onSelectLevel(lvl)}
                  className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    selectedLevel === lvl
                      ? 'bg-stone-900 text-white shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                  title={`Switch to JLPT ${lvl}`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            {/* Google Sign-In & One Tap */}
            {onGoogleSignIn && onSignOut && (
              <GoogleSignInButton
                profile={profile}
                syncState={syncState}
                cloudflareConfigured={cloudflareConfigured}
                onGoogleSignIn={onGoogleSignIn}
                onSignOut={onSignOut}
              />
            )}

            {/* Trial / Subscription Trigger */}
            <button
              onClick={onOpenCashfree}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                trial.isPro
                  ? 'bg-stone-900 text-white hover:bg-stone-800'
                  : trial.isExpired
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-indigo-900 text-white hover:bg-indigo-800'
              }`}
            >
              {trial.isPro ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  <span className="sm:hidden">Pro</span>
                  <span className="hidden sm:inline">Pro Active</span>
                </>
              ) : trial.isExpired ? (
                'Upgrade'
              ) : (
                <>
                  <span className="sm:hidden">Trial</span>
                  <span className="hidden sm:inline">14-Day Trial</span>
                  <span className="text-indigo-200 font-mono tabular-nums">({trial.daysRemaining}d)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Desktop Navigation Row strictly separated by Portal Role */}
        {userRole === 'student' ? (
          <nav className="hidden lg:flex items-center gap-6 py-2 border-t border-stone-200/70 text-xs font-semibold text-stone-600">
            {(
              [
                { id: 'dashboard', label: 'Dashboard' },
                { id: 'srs', label: 'SRS Cards' },
                { id: 'mock-exams', label: 'Mock Exams' },
                { id: 'speaking-lab', label: 'Speaking & Drills', spark: true },
                { id: 'career-hub', label: 'Career & Global' },
                { id: 'mistakes', label: 'Mistakes', badge: mistakesCount },
                { id: 'planner', label: 'Revision Plan' },
                { id: 'study', label: 'Materials' },
                { id: 'billing', label: 'Trial & Access' },
              ] as Array<{ id: NavTab; label: string; badge?: number; spark?: boolean }>
            ).map((item) => {
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`relative hover:text-stone-900 transition-colors whitespace-nowrap shrink-0 pb-1.5 cursor-pointer flex items-center gap-1 ${
                    isActive ? 'text-indigo-950 font-bold' : ''
                  }`}
                >
                  {item.spark && <Sparkles className="w-3 h-3 text-indigo-600" />}
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="px-1.5 py-0.2 text-[10px] font-bold bg-rose-100 text-rose-800 rounded-full">
                      {item.badge}
                    </span>
                  )}
                  {isActive && (
                    <motion.span
                      layoutId="fuji-nav-indicator"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-indigo-900"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        ) : userRole === 'teacher' ? (
          <div className="hidden lg:flex items-center justify-between py-2 border-t border-emerald-200/70 text-xs">
            <div className="flex items-center gap-2 text-emerald-950 font-bold">
              <GraduationCap className="w-4 h-4 text-emerald-700" />
              <span>Teacher & Faculty Portal</span>
              <span className="font-normal text-emerald-700">
                — Manage Batches, Student Attendance, Intervention Alerts, Question Review & Announcements
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-semibold text-[11px]">
              Faculty Role Active
            </span>
          </div>
        ) : (
          <div className="hidden lg:flex items-center justify-between py-2 border-t border-rose-200/70 text-xs">
            <div className="flex items-center gap-3 text-rose-950 font-bold">
              <ShieldCheck className="w-4 h-4 text-rose-700" />
              <span>Super Admin Command Center</span>
              <div className="flex items-center gap-1.5 ml-2">
                <button
                  onClick={() => onSelectTab('admin-portal')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    currentTab !== 'intelligence-centre'
                      ? 'bg-rose-900 text-white'
                      : 'bg-rose-50 text-rose-900 hover:bg-rose-100'
                  }`}
                >
                  Admin Portal
                </button>
                <button
                  onClick={() => onSelectTab('intelligence-centre')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors flex items-center gap-1 ${
                    currentTab === 'intelligence-centre'
                      ? 'bg-stone-900 text-amber-300'
                      : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>FUJI INTELLIGENCE CENTRE</span>
                </button>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-900 font-semibold text-[11px]">
              Super Admin Active
            </span>
          </div>
        )}

        {/* Mobile Navigation Row (Student Portal only; Teacher & Admin have dedicated portal tabs) */}
        {userRole === 'student' && (
          <div className="flex lg:hidden items-center justify-around py-2 border-t border-stone-200 text-xs font-medium text-stone-600 overflow-x-auto">
            <button
              onClick={() => onSelectTab('dashboard')}
              className={`cursor-pointer whitespace-nowrap px-2 ${currentTab === 'dashboard' ? 'text-indigo-950 font-bold' : ''}`}
            >
              Dashboard
            </button>
            <button
              onClick={() => onSelectTab('srs')}
              className={`cursor-pointer whitespace-nowrap px-2 ${currentTab === 'srs' ? 'text-indigo-950 font-bold' : ''}`}
            >
              SRS
            </button>
            <button
              onClick={() => onSelectTab('mock-exams')}
              className={`cursor-pointer whitespace-nowrap px-2 ${currentTab === 'mock-exams' ? 'text-indigo-950 font-bold' : ''}`}
            >
              Exams
            </button>
            <button
              onClick={() => onSelectTab('speaking-lab')}
              className={`cursor-pointer whitespace-nowrap px-2 ${currentTab === 'speaking-lab' ? 'text-indigo-950 font-bold' : ''}`}
            >
              Speaking
            </button>
            <button
              onClick={() => onSelectTab('career-hub')}
              className={`cursor-pointer whitespace-nowrap px-2 ${currentTab === 'career-hub' ? 'text-indigo-950 font-bold' : ''}`}
            >
              Career
            </button>
            <button
              onClick={() => onSelectTab('mistakes')}
              className={`cursor-pointer whitespace-nowrap px-2 ${currentTab === 'mistakes' ? 'text-indigo-950 font-bold' : ''}`}
            >
              Mistakes
            </button>
            <button
              onClick={() => onSelectTab('planner')}
              className={`cursor-pointer whitespace-nowrap px-2 ${currentTab === 'planner' ? 'text-indigo-950 font-bold' : ''}`}
            >
              Planner
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
