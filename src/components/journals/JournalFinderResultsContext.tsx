"use client";

import {
  createContext,
  useContext,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

import type { JournalWithAuthor } from "@/types/cards";

type JournalFinderResultsContextValue = {
  results: JournalWithAuthor[] | null;
  setResults: Dispatch<SetStateAction<JournalWithAuthor[] | null>>;
};

const JournalFinderResultsContext =
  createContext<JournalFinderResultsContextValue | null>(null);

export function JournalFinderResultsProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [results, setResults] = useState<JournalWithAuthor[] | null>(null);

  return (
    <JournalFinderResultsContext.Provider value={{ results, setResults }}>
      {children}
    </JournalFinderResultsContext.Provider>
  );
}

export function useJournalFinderResults() {
  const context = useContext(JournalFinderResultsContext);
  if (!context) {
    throw new Error(
      "useJournalFinderResults must be used within JournalFinderResultsProvider",
    );
  }
  return context;
}
