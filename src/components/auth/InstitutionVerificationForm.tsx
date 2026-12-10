"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { requestInstitutionVerification } from "@/app/actions/institution-verification";
import { MAX_INSTITUTION_VERIFICATION_EMAIL } from "@/lib/constants";
import { useToast } from "@/components/ui/Toast";
import { FieldLabel } from "@/components/ui/FieldLabel";

const VERIFICATION_TTL_MS = 20 * 60 * 1000;
const VERIFICATION_RESEND_COOLDOWN_MS = 60 * 1000;

type InstitutionVerificationFormProps = {
  institutionEmail: string | null;
  institutionVerifiedAt: Date | null;
  pendingInstitutionEmail: string | null;
  institutionVerificationExpiresAt: Date | null;
  verificationStatus?: string;
};

export function InstitutionVerificationForm({
  institutionEmail: verifiedInstitutionEmail,
  institutionVerifiedAt,
  pendingInstitutionEmail,
  institutionVerificationExpiresAt,
  verificationStatus,
}: InstitutionVerificationFormProps) {
  const { toast } = useToast();
  const [institutionEmail, setInstitutionEmail] = useState(
    pendingInstitutionEmail ?? "",
  );
  const initialResendAt = useMemo(() => {
    if (!pendingInstitutionEmail || !institutionVerificationExpiresAt) return null;
    return (
      institutionVerificationExpiresAt.getTime() -
      VERIFICATION_TTL_MS +
      VERIFICATION_RESEND_COOLDOWN_MS
    );
  }, [institutionVerificationExpiresAt, pendingInstitutionEmail]);
  const [pendingEmail, setPendingEmail] = useState(pendingInstitutionEmail);
  const [pendingExpiresAt, setPendingExpiresAt] = useState<Date | null>(
    institutionVerificationExpiresAt,
  );
  const [pendingExpired, setPendingExpired] = useState(
    () =>
      institutionVerificationExpiresAt !== null &&
      institutionVerificationExpiresAt.getTime() <= Date.now(),
  );
  const [resendAt, setResendAt] = useState<number | null>(initialResendAt);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const resendSecondsRemaining = resendAt
    ? Math.max(0, Math.ceil((resendAt - now) / 1000))
    : 0;
  const isPendingEmailSelected =
    pendingEmail !== null &&
    institutionEmail.trim().toLowerCase() === pendingEmail;
  const isResendCoolingDown =
    !institutionVerifiedAt && isPendingEmailSelected && resendSecondsRemaining > 0;

  useEffect(() => {
    setPendingEmail(pendingInstitutionEmail);
    setPendingExpiresAt(institutionVerificationExpiresAt);
    setResendAt(initialResendAt);
  }, [
    initialResendAt,
    institutionVerificationExpiresAt,
    pendingInstitutionEmail,
  ]);

  // The banner used to read "Verification is pending" until the next request,
  // even long after the 20-minute token expired — so an old email from an
  // earlier deployment looked current. Flip the state exactly when it expires.
  useEffect(() => {
    if (!pendingExpiresAt) {
      setPendingExpired(false);
      return;
    }

    const msRemaining = pendingExpiresAt.getTime() - Date.now();
    if (msRemaining <= 0) {
      setPendingExpired(true);
      return;
    }

    setPendingExpired(false);
    const timer = window.setTimeout(() => setPendingExpired(true), msRemaining);
    return () => window.clearTimeout(timer);
  }, [pendingExpiresAt]);

  useEffect(() => {
    if (!resendAt || resendAt <= Date.now()) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [resendAt]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    setSubmitting(true);

    try {
      const result = await requestInstitutionVerification(
        new FormData(event.currentTarget),
      );

      if (result.success) {
        setMessage(result.message);
        const submittedEmail = institutionEmail.trim().toLowerCase();
        if (submittedEmail && result.message.startsWith("Verification email")) {
          setPendingEmail(submittedEmail);
          setPendingExpiresAt(new Date(Date.now() + VERIFICATION_TTL_MS));
          setResendAt(Date.now() + VERIFICATION_RESEND_COOLDOWN_MS);
          setNow(Date.now());
        }
      } else {
        toast(result.message || result.error, "error");
        setError(result.error);
      }
    } catch {
      setError("We could not start verification. Please try again later.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mt-6 border-t border-slate-200/70 pt-6 dark:border-slate-800">
      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
        Institutional verification
      </h3>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Verify an institutional email without changing your ScholarBase sign-in
        email.
      </p>

      {institutionVerifiedAt && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-300">
          <p className="font-semibold">Institutional email verified</p>
          <p className="mt-1">{verifiedInstitutionEmail}</p>
        </div>
      )}

      {verificationStatus === "verified" && institutionVerifiedAt && (
        <p
          role="status"
          className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-300"
        >
          Institutional email verified successfully.
        </p>
      )}

      {verificationStatus === "expired" && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-300"
        >
          This verification link has expired. Send a new verification email.
        </p>
      )}

      {verificationStatus === "invalid" && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-300"
        >
          This verification link is invalid or has already been used. Send a
          new verification email if needed.
        </p>
      )}

      {pendingInstitutionEmail && !institutionVerifiedAt && !pendingExpired && (
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-300">
          Verification is pending for <strong>{pendingInstitutionEmail}</strong>.
          Check that inbox and spam folder, or resend after 60 seconds.
        </p>
      )}

      {pendingInstitutionEmail && !institutionVerifiedAt && pendingExpired && (
        <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
          The verification link sent to{" "}
          <strong>{pendingInstitutionEmail}</strong> has expired. Send a new one
          to finish verifying.
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          {institutionVerifiedAt
            ? "Verify another institutional email"
            : "Verify an institutional email"}
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <FieldLabel htmlFor="institution-email">
              {institutionVerifiedAt
                ? "New institutional email"
                : "Institutional email"}
            </FieldLabel>
            <input
              id="institution-email"
              name="institutionEmail"
              type="email"
              value={institutionEmail}
              onChange={(event) => setInstitutionEmail(event.target.value)}
              className="sb-input mt-2 px-3 py-2 sm:px-3 sm:py-2"
              placeholder="you@university.edu"
              maxLength={MAX_INSTITUTION_VERIFICATION_EMAIL}
              required
            />
          </div>
          <button
            type="submit"
            disabled={
              submitting ||
              institutionEmail.trim().length === 0 ||
              isResendCoolingDown
            }
            className="sb-button-primary w-full shrink-0 sm:w-auto"
          >
            {submitting
              ? "Sending..."
              : isResendCoolingDown
                ? `Resend in ${resendSecondsRemaining}s`
                : isPendingEmailSelected
                  ? pendingExpired
                    ? "Send new verification email"
                    : "Resend verification email"
                  : "Send verification email"}
          </button>
        </div>
        <div className="space-y-3">
          <Link prefetch={false}
            href={
              institutionEmail.trim()
                ? `/request-institution?email=${encodeURIComponent(institutionEmail.trim())}`
                : "/request-institution"
            }
            className="block w-fit text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Can’t find your institution? Request it here.
          </Link>
          {message && (
            <p className="text-sm text-emerald-600" role="status">
              {message}
            </p>
          )}
          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
