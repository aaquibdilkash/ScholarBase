"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { requestInstitutionDomain } from "@/app/actions/institution";
import { FormCancelButton } from "@/components/ui/FormCancelButton";
import { TurnstileWidget, type TurnstileWidgetHandle } from "@/components/ui/TurnstileWidget";
import {
  INSTITUTION_TURNSTILE_ACTION,
  TURNSTILE_INCOMPLETE_MESSAGE,
  TURNSTILE_SITE_KEY,
  TURNSTILE_UNAVAILABLE_MESSAGE,
} from "@/constants/turnstile";
import { useFormDraft } from "@/hooks/useFormDraft";
import {
  MAX_INSTITUTION_NAME,
  MAX_INSTITUTION_REQUEST_DETAILS,
  MAX_INSTITUTION_REQUEST_EMAIL,
  MAX_INSTITUTION_WEBSITE,
} from "@/lib/constants";
import { useToast } from "@/components/ui/Toast";
import { TextField } from "@/components/ui/TextField";

export function InstitutionDomainRequestForm({
  defaultEmail,
  showHeader = true,
}: {
  defaultEmail: string;
  showHeader?: boolean;
}) {
  const { toast } = useToast();
  const [draft, updateDraftField, resetDraft] = useFormDraft(
    "draft_institution_domain_request",
    {
      email: defaultEmail,
      confirmationEmail: defaultEmail,
      institutionName: "",
      website: "",
      details: "",
    },
  );
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!TURNSTILE_SITE_KEY || !turnstileToken) {
      toast(
        TURNSTILE_SITE_KEY
          ? TURNSTILE_INCOMPLETE_MESSAGE
          : TURNSTILE_UNAVAILABLE_MESSAGE,
        "error",
      );
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData(event.currentTarget);
      formData.set("turnstileToken", turnstileToken);
      const result = await requestInstitutionDomain(formData);
      if (!result.success) {
        toast(result.error, "error");
        turnstileRef.current?.reset();
        return;
      }

      setSubmittedEmail(draft.confirmationEmail);
      resetDraft();
      setSubmitted(true);
      toast("Your institution request was submitted.", "success");
    } catch {
      turnstileRef.current?.reset();
      toast("Could not submit the institution request.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-300">
        Your request is with the ScholarBase team. Approval confirmation will be sent to {submittedEmail}. You can register after the domain has been reviewed and added to the approved directory.
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="sb-card space-y-5 p-4 sm:p-6"
    >
      {showHeader && (
        <div>
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">
            Request an institution domain
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Use your institutional or research-lab email. An administrator will
            review the domain before it is approved.
          </p>
        </div>
      )}

      <div className="space-y-4">
        <TextField
          id="institutionEmail"
          name="institutionEmail"
          type="email"
          label="Institutional email"
          placeholder="you@institution.edu"
          required
          maxLength={MAX_INSTITUTION_REQUEST_EMAIL}
          value={draft.email}
          onValueChange={(value) => updateDraftField("email", value)}
        />
        <TextField
          id="confirmationEmail"
          name="confirmationEmail"
          type="email"
          label="Send approval confirmation to"
          placeholder="you@institution.edu"
          required
          maxLength={MAX_INSTITUTION_REQUEST_EMAIL}
          value={draft.confirmationEmail}
          onValueChange={(value) => updateDraftField("confirmationEmail", value)}
        />
        <TextField
          id="institutionName"
          name="institutionName"
          label="Institution or research lab name"
          placeholder="Institution or research lab name"
          required
          maxLength={MAX_INSTITUTION_NAME}
          value={draft.institutionName}
          onValueChange={(value) => updateDraftField("institutionName", value)}
        />
        <TextField
          id="institutionWebsite"
          name="website"
          type="url"
          label="Institution website"
          optional
          placeholder="https://institution.example"
          maxLength={MAX_INSTITUTION_WEBSITE}
          value={draft.website}
          onValueChange={(value) => updateDraftField("website", value)}
        />
        <TextField
          id="institutionDetails"
          name="details"
          as="textarea"
          label="Verification details"
          optional
          className="min-h-24 resize-y"
          placeholder="Optional details to help us verify the institution"
          maxLength={MAX_INSTITUTION_REQUEST_DETAILS}
          value={draft.details}
          onValueChange={(value) => updateDraftField("details", value)}
        />
      </div>

      <TurnstileWidget
        ref={turnstileRef}
        action={INSTITUTION_TURNSTILE_ACTION}
        onTokenChange={setTurnstileToken}
        className="flex justify-center"
      />

      <div className="mt-2 flex justify-end gap-3">
        <FormCancelButton href="/login" />
        <button
          type="submit"
          disabled={submitting || !TURNSTILE_SITE_KEY || !turnstileToken}
          className="sb-button-primary"
        >
          {submitting ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Sending request...
            </span>
          ) : (
            "Request review"
          )}
        </button>
      </div>
    </form>
  );
}
