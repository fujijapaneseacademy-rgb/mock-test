import React, { useEffect, useRef, useState } from 'react';
import { Cloud, CloudOff, Loader2, LogOut, UserCheck } from 'lucide-react';
import { StudentProfile } from '../types';
import { GoogleUser, verifyGoogleCredential } from '../utils/cloudSync';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
            context?: 'signin' | 'signup' | 'use';
            itp_support?: boolean;
            use_fedcm_for_prompt?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              type?: 'standard' | 'icon';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              logo_alignment?: 'left' | 'center';
            }
          ) => void;
          prompt: () => void;
          disableAutoSelect: () => void;
        };
      };
    };
  }
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline';

interface GoogleSignInButtonProps {
  profile: StudentProfile;
  syncState: SyncState;
  cloudflareConfigured: boolean;
  onGoogleSignIn: (user: GoogleUser) => Promise<void>;
  onSignOut: () => void;
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  profile,
  syncState,
  cloudflareConfigured,
  onGoogleSignIn,
  onSignOut,
}) => {
  const buttonContainerRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const clientId = (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID as string | undefined;

  const isSignedIn = profile.authProvider === 'google' && !!profile.googleSub;

  useEffect(() => {
    if (isSignedIn || !clientId) return;

    let cancelled = false;
    let attempts = 0;

    const initGoogle = () => {
      if (cancelled) return;
      const gsi = window.google?.accounts?.id;
      if (!gsi) {
        if (attempts < 30) {
          attempts += 1;
          setTimeout(initGoogle, 250);
        }
        return;
      }

      gsi.initialize({
        client_id: clientId,
        auto_select: false,
        cancel_on_tap_outside: false,
        context: 'signin',
        itp_support: true,
        use_fedcm_for_prompt: false,
        callback: async (response) => {
          if (!response.credential) return;
          setIsVerifying(true);
          setErrorMsg(null);
          try {
            const verified = await verifyGoogleCredential(response.credential);
            if (verified.success && verified.user) {
              await onGoogleSignIn(verified.user);
            } else {
              setErrorMsg(verified.error || 'Google sign-in failed');
            }
          } catch {
            setErrorMsg('Failed to verify Google session');
          } finally {
            setIsVerifying(false);
          }
        },
      });

      if (buttonContainerRef.current) {
        buttonContainerRef.current.innerHTML = '';
        gsi.renderButton(buttonContainerRef.current, {
          theme: 'outline',
          size: 'medium',
          shape: 'pill',
          text: 'signin',
        });
      }

      // Trigger Google One Tap prompt
      try {
        gsi.prompt();
      } catch {
        // Ignore One Tap suppression errors (e.g., cooldown)
      }
    };

    initGoogle();

    return () => {
      cancelled = true;
    };
  }, [clientId, isSignedIn, onGoogleSignIn]);

  const handleSignOut = () => {
    try {
      window.google?.accounts?.id?.disableAutoSelect();
    } catch {
      // ignore
    }
    setMenuOpen(false);
    onSignOut();
  };

  if (isSignedIn) {
    return (
      <div className="relative">
        <button
          onClick={() => setMenuOpen((prev) => !prev)}
          className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border border-stone-200 bg-white hover:bg-stone-50 transition-colors cursor-pointer"
          title={`${profile.name} (${profile.email})`}
        >
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.name}
              className="w-6 h-6 rounded-full object-cover border border-stone-200"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-800 flex items-center justify-center text-xs font-bold">
              {profile.name?.charAt(0)?.toUpperCase() || 'G'}
            </div>
          )}
          <span className="hidden md:inline text-xs font-semibold text-stone-800 max-w-[110px] truncate">
            {profile.name.split(' ')[0]}
          </span>
          {syncState === 'syncing' ? (
            <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin" />
          ) : cloudflareConfigured && syncState === 'synced' ? (
            <Cloud className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <CloudOff className="w-3.5 h-3.5 text-stone-400" />
          )}
        </button>

        {menuOpen && (
          <div className="absolute right-0 mt-2 w-64 bg-white border border-stone-200 rounded-xl shadow-lg p-3 z-50 text-xs">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-stone-100">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  className="w-8 h-8 rounded-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <UserCheck className="w-6 h-6 text-indigo-700" />
              )}
              <div className="min-w-0">
                <div className="font-bold text-stone-900 truncate">{profile.name}</div>
                <div className="text-[11px] text-stone-500 truncate">{profile.email}</div>
              </div>
            </div>

            <div className="py-2 flex items-center justify-between text-[11px] text-stone-600">
              <span>Fuji Cloud Sync:</span>
              <span className="font-semibold">
                {!cloudflareConfigured
                  ? 'Local'
                  : syncState === 'syncing'
                  ? 'Syncing...'
                  : syncState === 'synced'
                  ? 'Synced'
                  : 'Local'}
              </span>
            </div>

            <button
              onClick={handleSignOut}
              className="w-full mt-1 px-2.5 py-2 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        )}
      </div>
    );
  }

  if (!clientId) {
    return (
      <div
        className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-dashed border-stone-300 bg-stone-50 text-[11px] font-medium text-stone-500"
        title="Set VITE_GOOGLE_CLIENT_ID in .env to enable Google One Tap & Sign-In"
      >
        <span>Google Sign-In (Setup Pending)</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      {isVerifying ? (
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-stone-200 bg-white text-xs font-medium text-stone-700">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
          <span>Signing in...</span>
        </div>
      ) : (
        <div ref={buttonContainerRef} className="min-h-[32px] flex items-center" />
      )}
      {errorMsg && (
        <span
          className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md font-medium max-w-[180px] truncate"
          title={errorMsg}
        >
          {errorMsg}
        </span>
      )}
    </div>
  );
};
