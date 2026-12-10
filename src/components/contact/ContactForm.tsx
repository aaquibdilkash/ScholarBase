"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState, useActionState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { useAuthModal } from "@/components/interactions/AuthModal";
import { useToast } from "@/components/ui/Toast";
import { useUser } from "@/hooks/useUser";
import { useFormDraft } from "@/hooks/useFormDraft";
import { sendContactMessage } from "@/app/actions/contact";
import { TurnstileWidget, type TurnstileWidgetHandle } from "@/components/ui/TurnstileWidget";
import {
  CONTACT_FORM_TURNSTILE_ACTION,
  TURNSTILE_INCOMPLETE_MESSAGE,
  TURNSTILE_SITE_KEY,
  TURNSTILE_UNAVAILABLE_MESSAGE,
} from "@/constants/turnstile";
import {
  MAX_CONTACT_NAME,
  MAX_CONTACT_EMAIL,
  MAX_CONTACT_SUBJECT,
  MAX_CONTACT_MESSAGE,
} from "@/lib/constants";
import { TextField } from "@/components/ui/TextField";
import {
  CONTACT_NAME_TIP,
  CONTACT_EMAIL_TIP,
  CONTACT_SUBJECT_TIP,
  CONTACT_MESSAGE_TIP,
} from "@/constants/tooltips";

const DRAFT_KEY = "draft_contact";

const initialState = {
  message: "",
  success: false,
};

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="sb-button-primary w-full justify-center py-3 text-base font-semibold"
    >
      {pending ? (
        <span className="flex items-center gap-2">
          <Loader2 className="animate-spin h-5 w-5" />
          Sending...
        </span>
      ) : (
        "Send Message"
      )}
    </button>
  );
}

export function ContactForm() {
  const [state, formAction] = useActionState(sendContactMessage, initialState);
  const { toast } = useToast();
  const { openAuthModal } = useAuthModal();
  const { user } = useUser();
  const lastShownRef = useRef<string | null>(null);

  const [draftFields, updateDraftField, resetDraft] = useFormDraft(DRAFT_KEY, {
    name: (user?.user_metadata.name as string | undefined) || "",
    email: user?.email || "",
    subject: "",
    message: "",
  });

  const { name, email, subject, message } = draftFields;

  // Cloudflare Turnstile (server-verified before any email is sent — see
  // `sendContactMessage`).
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);

  useEffect(() => {
    if (state.message && state.message !== lastShownRef.current) {
      lastShownRef.current = state.message;
      toast(state.message, state.success ? "success" : "error");
      if (state.success) {
        resetDraft();
        turnstileRef.current?.reset();
      }
    }
  }, [state, toast, resetDraft]);

  const handleFormAction = (formData: FormData) => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (!TURNSTILE_SITE_KEY || !turnstileToken) {
      toast(
        TURNSTILE_SITE_KEY
          ? TURNSTILE_INCOMPLETE_MESSAGE
          : TURNSTILE_UNAVAILABLE_MESSAGE,
        "error",
      );
      return;
    }
    formData.set("turnstileToken", turnstileToken);
    formAction(formData);
  };

  return (
    <form action={handleFormAction} className="space-y-5">
      {/* Adding a hidden input to see the message for non-JS users */}
      {state.message && !state.success && (
         <div className="p-3 bg-red-100 dark:bg-red-900/20 border border-red-300 dark:border-red-500/30 rounded-md">
           <p className="text-sm text-red-700 dark:text-red-300">{state.message}</p>
         </div>
      )}
       <TextField
         id="name"
         name="name"
         label="Your Name"
         tip={CONTACT_NAME_TIP}
         value={name}
         onValueChange={(value) => updateDraftField("name", value)}
         required
         placeholder="Jane Doe"
         maxLength={MAX_CONTACT_NAME}
       />

       <TextField
         id="email"
         name="email"
         type="email"
         label="Email Address"
         tip={CONTACT_EMAIL_TIP}
         value={email}
         onValueChange={(value) => updateDraftField("email", value)}
         required
         placeholder="you@university.edu"
         maxLength={MAX_CONTACT_EMAIL}
       />

       <TextField
         id="subject"
         name="subject"
         label="Subject"
         tip={CONTACT_SUBJECT_TIP}
         value={subject}
         onValueChange={(value) => updateDraftField("subject", value)}
         required
         placeholder="Business Partnership Inquiry"
         maxLength={MAX_CONTACT_SUBJECT}
       />

       <TextField
         id="message"
         name="message"
         as="textarea"
         label="Message"
         tip={CONTACT_MESSAGE_TIP}
         value={message}
         onValueChange={(value) => updateDraftField("message", value)}
         required
         rows={6}
         className="resize-y"
         placeholder="Tell us about your inquiry..."
         maxLength={MAX_CONTACT_MESSAGE}
       />

      <TurnstileWidget
        ref={turnstileRef}
        action={CONTACT_FORM_TURNSTILE_ACTION}
        onTokenChange={setTurnstileToken}
        className="flex justify-center"
      />

      <SubmitButton />

      <p className="text-xs text-center text-slate-500 dark:text-slate-400">
        By submitting this form, you agree to our{" "}
        <Link prefetch={false}
          href="/privacy"
          className="text-blue-600 hover:text-blue-700 dark:text-blue-400"
        >
          Privacy Policy
        </Link>
      </p>
    </form>
  );
}

