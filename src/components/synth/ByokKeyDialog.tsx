"use client";

import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { Select } from "@/components/ui/Select";
import { ByokKeyField } from "@/components/ui/ByokKeyField";
import { readLocalByokKey, writeLocalByokKey } from "@/lib/byok";
import { MAX_GROQ_API_KEY } from "@/lib/constants";
import { MAX_SYNTH_GEMINI_KEY } from "@/lib/synth/constants";

export type ByokProvider = "gemini" | "groq";
export type SynthByokProvider =
  | "gemini"
  | "openai"
  | "anthropic"
  | "openrouter"
  | "groq";

const SYNTH_BYOK_PROVIDER_KEY = "scholarsynth_byok_provider";

const SYNTH_PROVIDER_META: Record<
  SynthByokProvider,
  {
    label: string;
    placeholder: string;
    consoleUrl: string;
    consoleLabel: string;
    maxLength: number;
  }
> = {
  gemini: {
    label: "Google Gemini (gemini-3.5-flash-lite)",
    placeholder: "AIza...",
    consoleUrl: "https://aistudio.google.com/apikey",
    consoleLabel: "Google AI Studio",
    maxLength: MAX_SYNTH_GEMINI_KEY,
  },
  openai: {
    label: "OpenAI (gpt-4o-mini)",
    placeholder: "sk-...",
    consoleUrl: "https://platform.openai.com/api-keys",
    consoleLabel: "OpenAI Platform",
    maxLength: 260,
  },
  anthropic: {
    label: "Anthropic (claude-3.5-haiku)",
    placeholder: "sk-ant-...",
    consoleUrl: "https://console.anthropic.com/settings/keys",
    consoleLabel: "Anthropic Console",
    maxLength: 260,
  },
  openrouter: {
    label: "OpenRouter (multi-model)",
    placeholder: "sk-or-...",
    consoleUrl: "https://openrouter.ai/keys",
    consoleLabel: "OpenRouter Keys",
    maxLength: 260,
  },
  groq: {
    label: "Groq (openai/gpt-oss-20b)",
    placeholder: "gsk_...",
    consoleUrl: "https://console.groq.com/keys",
    consoleLabel: "Groq Console",
    maxLength: MAX_GROQ_API_KEY,
  },
};

export function readSynthByokProvider(): SynthByokProvider {
  if (typeof window === "undefined") return "gemini";
  try {
    const raw = window.localStorage.getItem(SYNTH_BYOK_PROVIDER_KEY);
    if (raw && raw in SYNTH_PROVIDER_META) return raw as SynthByokProvider;
  } catch {
    // ignore
  }
  return "gemini";
}

const BYOK_PROVIDER_CONFIG: Record<
  ByokProvider,
  {
    storageKey: string;
    dialogLabel: string;
    title: string;
    inputId: string;
    inputLabel: string;
    placeholder: string;
    maxLength: number;
    tip: string;
    sharedDescription: string;
    helpSummary: string;
    consoleUrl: string;
    consoleLabel: string;
    helpNote: string;
  }
> = {
  gemini: {
    storageKey: "scholarsynth_byok_gemini_key",
    dialogLabel: "AI extraction API key",
    title: "BYOK API Key for AI Extraction",
    inputId: "synth-gemini-api-key",
    inputLabel: "Provider API key",
    placeholder: "AIza...",
    maxLength: 260,
    tip: "Your key is sent to ScholarBase only to proxy this extraction request to your selected AI provider. It is stored only in this browser when you click Save — never in your account or review project.",
    sharedDescription:
      "Uses ScholarBase's shared Gemini quota. Choose your own key to use Gemini, OpenAI, Anthropic, OpenRouter, or Groq instead.",
    helpSummary: "How to get an API key",
    consoleUrl: "https://aistudio.google.com/apikey",
    consoleLabel: "Google AI Studio",
    helpNote:
      "free access can vary by region, and charges may apply.",
  },
  groq: {
    storageKey: "shield_byok_groq_key",
    dialogLabel: "Groq API key",
    title: "Groq Key for AI Rewriter",
    inputId: "shield-groq-api-key",
    inputLabel: "Groq API key",
    placeholder: "gsk_...",
    maxLength: MAX_GROQ_API_KEY,
    tip: "Your key is sent to ScholarBase only to proxy this rewrite request to Groq. It is stored only in this browser when you click Save — never in your account or Shield draft.",
    sharedDescription:
      "Uses ScholarBase's shared Groq account and quota. Choose your own key to use your Groq account instead.",
    helpSummary: "How to get a Groq API key",
    consoleUrl: "https://console.groq.com/keys",
    consoleLabel: "Groq Console",
    helpNote:
      "free access and browser-search availability can vary, and charges may apply.",
  },
};

/**
 * Shared BYOK API key modal supporting both Gemini (Scholar Synth) and Groq
 * (Shield AI Rewriter). Keys are stored only in this browser when saved.
 */
export function ByokKeyDialog({
  open,
  onClose,
  onSaved,
  provider = "gemini",
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: (key: string, synthProvider?: SynthByokProvider) => void;
  provider?: ByokProvider;
}) {
  const cfg = BYOK_PROVIDER_CONFIG[provider];
  const [mode, setMode] = useState<"shared" | "byok">("shared");
  const [key, setKey] = useState("");
  const [synthProvider, setSynthProvider] = useState<SynthByokProvider>("gemini");

  useEffect(() => {
    if (!open) return;
    const saved = readLocalByokKey(cfg.storageKey);
    setKey(saved);
    setMode(saved ? "byok" : "shared");
    if (provider === "gemini") {
      setSynthProvider(readSynthByokProvider());
    }
  }, [open, cfg.storageKey, provider]);

  const activeSynthMeta = SYNTH_PROVIDER_META[synthProvider];

  const save = () => {
    if (provider === "gemini") {
      try {
        window.localStorage.setItem(SYNTH_BYOK_PROVIDER_KEY, synthProvider);
      } catch {
        // ignore
      }
    }
    if (mode === "shared") {
      writeLocalByokKey(cfg.storageKey, "");
      onSaved?.("", synthProvider);
    } else {
      writeLocalByokKey(cfg.storageKey, key);
      onSaved?.(key.trim(), synthProvider);
    }
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      label={cfg.dialogLabel}
      className="m-auto w-[calc(100%-1.5rem)] max-w-md rounded-3xl border border-slate-200 p-0 dark:border-slate-800"
    >
      <div className="space-y-3 bg-white p-5 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-amber-500" />
          <h2 className="text-base font-bold text-slate-950 dark:text-white">
            {cfg.title}
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode("shared")}
            aria-pressed={mode === "shared"}
            className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold sm:text-sm ${
              mode === "shared"
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            ScholarBase key
          </button>
          <button
            type="button"
            onClick={() => setMode("byok")}
            aria-pressed={mode === "byok"}
            className={`min-h-9 rounded-lg px-3 py-1.5 text-xs font-semibold sm:text-sm ${
              mode === "byok"
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            My own key
          </button>
        </div>

        {mode === "byok" ? (
          <>
            {provider === "gemini" && (
              <div className="space-y-1">
                <label
                  htmlFor="synth-byok-provider"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  AI Provider
                </label>
                <Select
                  id="synth-byok-provider"
                  value={synthProvider}
                  onChange={(e) => setSynthProvider(e.target.value as SynthByokProvider)}
                  className="text-xs! sm:text-sm!"
                >
                  {(Object.keys(SYNTH_PROVIDER_META) as SynthByokProvider[]).map((p) => (
                    <option key={p} value={p}>
                      {SYNTH_PROVIDER_META[p].label}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <ByokKeyField
              id={cfg.inputId}
              label={provider === "gemini" ? `${synthProvider.toUpperCase()} API key` : cfg.inputLabel}
              tip={cfg.tip}
              maxLength={provider === "gemini" ? activeSynthMeta.maxLength : cfg.maxLength}
              value={key}
              onValueChange={setKey}
              placeholder={provider === "gemini" ? activeSynthMeta.placeholder : cfg.placeholder}
              inputClassName="sb-input text-sm!"
            />
            <details className="text-xs leading-5 text-slate-600 dark:text-slate-300">
              <summary className="cursor-pointer font-semibold">
                {cfg.helpSummary}
              </summary>
              <p className="mt-1">
                Sign in to{" "}
                <a
                  href={provider === "gemini" ? activeSynthMeta.consoleUrl : cfg.consoleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  {provider === "gemini" ? activeSynthMeta.consoleLabel : cfg.consoleLabel}
                </a>
                , create an API key, then paste it here. Check your plan, usage
                limits, and billing first: {cfg.helpNote}
              </p>
            </details>
          </>
        ) : (
          <p className="text-xs leading-5 text-slate-600 dark:text-slate-300 sm:text-sm">
            {cfg.sharedDescription}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 sm:text-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white dark:bg-sky-600 sm:text-sm"
          >
            Save Key
          </button>
        </div>
      </div>
    </Dialog>
  );
}
