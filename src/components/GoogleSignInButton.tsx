import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            element: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              width?: number;
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill';
              locale?: string;
            }
          ) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  disabled?: boolean;
  onCredential: (credential: string) => Promise<void>;
  onDevGoogleSelect: (account: { email: string; name: string }) => Promise<void>;
}

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  disabled,
  onCredential,
  onDevGoogleSelect,
}) => {
  const gsiContainerRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);
  onCredentialRef.current = onCredential;

  const [showDevModal, setShowDevModal] = useState(false);
  const [devEmail, setDevEmail] = useState('nguyenvanan@gmail.com');
  const [devName, setDevName] = useState('Nguyễn Văn An');
  const [submitting, setSubmitting] = useState(false);

  // Load official Google Identity Services once when VITE_GOOGLE_CLIENT_ID is provided
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !gsiContainerRef.current) return;

    const initGsi = () => {
      if (!window.google?.accounts?.id || !gsiContainerRef.current) return;
      gsiContainerRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          if (response.credential) {
            onCredentialRef.current(response.credential);
          }
        },
      });
      window.google.accounts.id.renderButton(gsiContainerRef.current, {
        theme: 'outline',
        size: 'large',
        width: 360,
        text: 'continue_with',
        shape: 'rectangular',
        locale: 'vi',
      });
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      if (window.google?.accounts?.id) {
        initGsi();
      } else {
        existing.addEventListener('load', initGsi, { once: true });
      }
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGsi;
    document.head.appendChild(script);
  }, []);

  if (GOOGLE_CLIENT_ID) {
    return (
      <div className="flex w-full justify-center">
        <div ref={gsiContainerRef} className="w-full flex justify-center" />
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setShowDevModal(true)}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        Tiếp tục với Google
      </button>

      {/* Local Google Account Picker Modal (when VITE_GOOGLE_CLIENT_ID is not yet configured) */}
      {showDevModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-extrabold text-rose-500">
                  G
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Đăng nhập bằng Google</h3>
                  <p className="text-xs text-slate-500">
                    Chế độ Local Dev (thêm <code className="rounded bg-slate-100 px-1">VITE_GOOGLE_CLIENT_ID</code> để dùng OAuth thật)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDevModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              className="mt-5 space-y-3.5"
              onSubmit={async (e) => {
                e.preventDefault();
                setSubmitting(true);
                try {
                  await onDevGoogleSelect({ email: devEmail, name: devName });
                  setShowDevModal(false);
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Email Google
                </label>
                <input
                  type="email"
                  required
                  value={devEmail}
                  onChange={(e) => setDevEmail(e.target.value)}
                  placeholder="tenban@gmail.com"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tên hiển thị
                </label>
                <input
                  type="text"
                  required
                  value={devName}
                  onChange={(e) => setDevName(e.target.value)}
                  placeholder="Nguyễn Văn An"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDevModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-azota-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-azota-700 disabled:opacity-60"
                >
                  {submitting ? 'Đang xác thực...' : 'Xác nhận đăng nhập Google'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
