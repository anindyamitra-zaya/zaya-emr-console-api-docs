import { useEffect, useState } from 'react';
import { Eye, EyeOff, ShieldCheck, X } from 'lucide-react';
import { AuthCredentials, AuthCredentialsUpdate, SavedAuthStatus } from '../types/openapi';

interface AuthModalProps {
  isOpen: boolean;
  auth: AuthCredentials;
  authStatus: SavedAuthStatus;
  onSaveAuth: (next: AuthCredentialsUpdate) => Promise<void>;
  onClearAuth: () => Promise<void>;
  onClose: () => void;
}

export function AuthModal({
  isOpen,
  auth,
  authStatus,
  onSaveAuth,
  onClearAuth,
  onClose,
}: AuthModalProps) {
  const [draftClientId, setDraftClientId] = useState(auth.clientId);
  const [draftClientSecret, setDraftClientSecret] = useState(auth.clientSecret);
  const [draftAccessToken, setDraftAccessToken] = useState(auth.accessToken);
  const [clearedFields, setClearedFields] = useState({
    clientId: false,
    clientSecret: false,
    accessToken: false,
  });
  const [showSecret, setShowSecret] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDraftClientId(auth.clientId);
    setDraftClientSecret(auth.clientSecret);
    setDraftAccessToken(auth.accessToken);
    setClearedFields({ clientId: false, clientSecret: false, accessToken: false });
    setErrorMessage(null);
  }, [isOpen, auth.clientId, auth.clientSecret, auth.accessToken]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const hasAnySaved =
    authStatus.hasClientId || authStatus.hasClientSecret || authStatus.hasAccessToken;

  const buildFieldUpdate = (
    draft: string,
    initialLocal: string,
    isCleared: boolean
  ): string | null | undefined => {
    const trimmed = draft.trim();
    if (trimmed) return trimmed;
    if (isCleared || initialLocal.trim().length > 0) return null;
    return undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSaving(true);
    try {
      await onSaveAuth({
        clientId: buildFieldUpdate(draftClientId, auth.clientId, clearedFields.clientId),
        clientSecret: buildFieldUpdate(
          draftClientSecret,
          auth.clientSecret,
          clearedFields.clientSecret
        ),
        accessToken: buildFieldUpdate(
          draftAccessToken,
          auth.accessToken,
          clearedFields.accessToken
        ),
      });
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to save authorization credentials.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleClear = async () => {
    setErrorMessage(null);
    setIsSaving(true);
    try {
      await onClearAuth();
      setDraftClientId('');
      setDraftClientSecret('');
      setDraftAccessToken('');
      setClearedFields({ clientId: false, clientSecret: false, accessToken: false });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to clear authorization credentials.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#DDD9D0] dark:border-[#18323B] px-5 py-4">
          <div>
            <h2
              id="auth-modal-title"
              className="text-[17px] font-semibold text-[#2A2A2A] dark:text-white"
            >
              API Authentication Credentials
            </h2>
            <p className="text-[13px] text-[#6B6B66] dark:text-[#96A8AD] mt-0.5">
              Authorize once to use your credentials across every API page.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close authentication modal"
            className="p-1.5 rounded-md border border-[#D5D1C7] bg-[#F7F6F3] text-[#2A2A2A] hover:bg-[#EAE7DF] dark:border-[#18323B] dark:bg-[#0C2832] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-start gap-2.5 rounded-md border border-[#BBDCE0] bg-[#E9F4F5] text-[#1D4347] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#EFEEEA] p-3.5 text-[13px]">
            <ShieldCheck
              className="w-4 h-4 text-[#007C89] dark:text-[#E7B75F] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              Your Client ID, Client secret, and Access token are saved once for this session so
              you never have to re-enter them in Try it. They are stored in a secure server
              session cookie—never in browser storage, copied snippets, or shareable links.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="auth-client-id-input"
                className="text-[13px] font-semibold text-[#2A2A2A] dark:text-[#EFEEEA]"
              >
                Client ID (
                <code className="font-mono text-[12px] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded">
                  client_id
                </code>
                )
              </label>
              {authStatus.hasClientId && (
                <div className="flex items-center gap-2 shrink-0">
                  {clearedFields.clientId ? (
                    <>
                      <span className="font-mono text-[11.5px] text-[#9F2433] dark:text-[#F47A88]">
                        Will remove on save
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setClearedFields((prev) => ({ ...prev, clientId: false }));
                          setDraftClientId(auth.clientId);
                        }}
                        className="text-[11.5px] font-semibold text-[#007C89] dark:text-[#E7B75F] hover:underline cursor-pointer"
                      >
                        Undo
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="font-mono text-[11.5px] text-[#0D6847] dark:text-[#4CE0A0]">
                        Saved ({authStatus.masked.clientId})
                      </span>
                      <button
                        type="button"
                        aria-label="Remove saved client_id"
                        onClick={() => {
                          setClearedFields((prev) => ({ ...prev, clientId: true }));
                          setDraftClientId('');
                        }}
                        className="text-[11.5px] font-medium text-[#9F2433] dark:text-[#F47A88] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
            <input
              id="auth-client-id-input"
              type="text"
              value={draftClientId}
              onChange={(e) => {
                setDraftClientId(e.target.value);
                if (clearedFields.clientId && e.target.value.trim()) {
                  setClearedFields((prev) => ({ ...prev, clientId: false }));
                }
              }}
              placeholder={
                clearedFields.clientId
                  ? 'Will be removed when you click Save & Authorize'
                  : authStatus.hasClientId && !draftClientId
                  ? 'Saved — leave blank to keep current value'
                  : 'Enter Client ID'
              }
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-md border border-[#D5D1C7] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#001D28] px-3 py-2 font-mono text-[13px] text-[#2A2A2A] dark:text-[#EFEEEA] placeholder:text-[#6B6B66] dark:placeholder:text-[#96A8AD]/70 focus:border-[#007C89] dark:focus:border-[#E7B75F] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="auth-client-secret-input"
                className="text-[13px] font-semibold text-[#2A2A2A] dark:text-[#EFEEEA]"
              >
                Client secret (
                <code className="font-mono text-[12px] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded">
                  client_secret
                </code>
                )
              </label>
              {authStatus.hasClientSecret && (
                <div className="flex items-center gap-2 shrink-0">
                  {clearedFields.clientSecret ? (
                    <>
                      <span className="font-mono text-[11.5px] text-[#9F2433] dark:text-[#F47A88]">
                        Will remove on save
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setClearedFields((prev) => ({ ...prev, clientSecret: false }));
                          setDraftClientSecret(auth.clientSecret);
                        }}
                        className="text-[11.5px] font-semibold text-[#007C89] dark:text-[#E7B75F] hover:underline cursor-pointer"
                      >
                        Undo
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="font-mono text-[11.5px] text-[#0D6847] dark:text-[#4CE0A0]">
                        Saved ({authStatus.masked.clientSecret})
                      </span>
                      <button
                        type="button"
                        aria-label="Remove saved client_secret"
                        onClick={() => {
                          setClearedFields((prev) => ({ ...prev, clientSecret: true }));
                          setDraftClientSecret('');
                        }}
                        className="text-[11.5px] font-medium text-[#9F2433] dark:text-[#F47A88] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
            <div className="relative">
              <input
                id="auth-client-secret-input"
                type={showSecret ? 'text' : 'password'}
                value={draftClientSecret}
                onChange={(e) => {
                  setDraftClientSecret(e.target.value);
                  if (clearedFields.clientSecret && e.target.value.trim()) {
                    setClearedFields((prev) => ({ ...prev, clientSecret: false }));
                  }
                }}
                placeholder={
                  clearedFields.clientSecret
                    ? 'Will be removed when you click Save & Authorize'
                    : authStatus.hasClientSecret && !draftClientSecret
                    ? 'Saved — leave blank to keep current value'
                    : 'Enter Client secret'
                }
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-md border border-[#D5D1C7] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#001D28] px-3 py-2 pr-10 font-mono text-[13px] text-[#2A2A2A] dark:text-[#EFEEEA] placeholder:text-[#6B6B66] dark:placeholder:text-[#96A8AD]/70 focus:border-[#007C89] dark:focus:border-[#E7B75F] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowSecret((v) => !v)}
                aria-label={showSecret ? 'Hide client secret' : 'Show client secret'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#6B6B66] hover:text-[#2A2A2A] dark:text-[#96A8AD] dark:hover:text-white cursor-pointer"
              >
                {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="auth-access-token-input"
                className="text-[13px] font-semibold text-[#2A2A2A] dark:text-[#EFEEEA]"
              >
                Access token (
                <code className="font-mono text-[12px] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded">
                  access_token
                </code>
                )
              </label>
              {authStatus.hasAccessToken && (
                <div className="flex items-center gap-2 shrink-0">
                  {clearedFields.accessToken ? (
                    <>
                      <span className="font-mono text-[11.5px] text-[#9F2433] dark:text-[#F47A88]">
                        Will remove on save
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setClearedFields((prev) => ({ ...prev, accessToken: false }));
                          setDraftAccessToken(auth.accessToken);
                        }}
                        className="text-[11.5px] font-semibold text-[#007C89] dark:text-[#E7B75F] hover:underline cursor-pointer"
                      >
                        Undo
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="font-mono text-[11.5px] text-[#0D6847] dark:text-[#4CE0A0]">
                        Saved ({authStatus.masked.accessToken})
                      </span>
                      <button
                        type="button"
                        aria-label="Remove saved access_token"
                        onClick={() => {
                          setClearedFields((prev) => ({ ...prev, accessToken: true }));
                          setDraftAccessToken('');
                        }}
                        className="text-[11.5px] font-medium text-[#9F2433] dark:text-[#F47A88] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
            <div className="relative">
              <input
                id="auth-access-token-input"
                type={showToken ? 'text' : 'password'}
                value={draftAccessToken}
                onChange={(e) => {
                  setDraftAccessToken(e.target.value);
                  if (clearedFields.accessToken && e.target.value.trim()) {
                    setClearedFields((prev) => ({ ...prev, accessToken: false }));
                  }
                }}
                placeholder={
                  clearedFields.accessToken
                    ? 'Will be removed when you click Save & Authorize'
                    : authStatus.hasAccessToken && !draftAccessToken
                    ? 'Saved — leave blank to keep current value'
                    : 'Enter Access token (at_...)'
                }
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-md border border-[#D5D1C7] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#001D28] px-3 py-2 pr-10 font-mono text-[13px] text-[#2A2A2A] dark:text-[#EFEEEA] placeholder:text-[#6B6B66] dark:placeholder:text-[#96A8AD]/70 focus:border-[#007C89] dark:focus:border-[#E7B75F] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                aria-label={showToken ? 'Hide access token' : 'Show access token'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#6B6B66] hover:text-[#2A2A2A] dark:text-[#96A8AD] dark:hover:text-white cursor-pointer"
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="rounded-md border border-[#F5BEC5] bg-[#FCE4E7] px-3 py-2 text-[12.5px] text-[#9F2433] dark:border-[#7D2B38] dark:bg-[#4D2028] dark:text-[#F47A88]"
            >
              {errorMessage}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#DDD9D0] dark:border-[#18323B] px-5 py-3.5 bg-[#F7F6F3] dark:bg-[#06222C] rounded-b-lg">
          <button
            type="button"
            onClick={handleClear}
            disabled={isSaving || (!hasAnySaved && !draftClientId && !draftClientSecret && !draftAccessToken)}
            className="text-[13px] font-semibold px-3 py-1.5 rounded bg-white text-[#2A2A2A] border border-[#D5D1C7] hover:bg-[#EAE7DF] dark:bg-[#0C2832] dark:text-[#EFEEEA] dark:border-[#18323B] dark:hover:bg-[#13343F] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            Clear Credentials
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-3.5 py-2 text-[13px] font-semibold rounded-md bg-white text-[#2A2A2A] border border-[#D5D1C7] hover:bg-[#EAE7DF] dark:bg-[#0C2832] dark:text-[#EFEEEA] dark:border-[#18323B] dark:hover:bg-[#13343F] cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-[13px] font-semibold bg-[#007C89] text-white hover:bg-[#006570] dark:bg-[#E7B75F] dark:text-[#001D28] dark:hover:bg-[#D9A74E] rounded-md cursor-pointer transition-colors disabled:opacity-60"
            >
              {isSaving ? 'Saving...' : 'Save & Authorize'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
