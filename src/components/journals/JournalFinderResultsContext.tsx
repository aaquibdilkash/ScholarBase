"use client";

import {
  createContext,
  useContext,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

import type { FilterValues } from "@/lib/list-filters/types";
import type { JournalWithAuthor } from "@/types/cards";
import type { JournalEvidencePaper } from "@/app/actions/journals";

export type MatchScoresById = Record<string, number>;
export type MatchReasonsById = Record<string, string>;
export type EvidencePapersById = Record<string, JournalEvidencePaper[]>;

type JournalFinderResultsContextValue = {
  results: JournalWithAuthor[] | null;
  setResults: Dispatch<SetStateAction<JournalWithAuthor[] | null>>;
  matchScores: MatchScoresById;
  setMatchScores: Dispatch<SetStateAction<MatchScoresById>>;
  matchReasons: MatchReasonsById;
  setMatchReasons: Dispatch<SetStateAction<MatchReasonsById>>;
  evidencePapers: EvidencePapersById;
  setEvidencePapers: Dispatch<SetStateAction<EvidencePapersById>>;
  isLowConfidence: boolean;
  setIsLowConfidence: Dispatch<SetStateAction<boolean>>;
  clearMatchResults: () => void;
  sharedFilters: FilterValues;
  setSharedFilters: Dispatch<SetStateAction<FilterValues>>;
  filterResetCount: number;
  requestResetFilters: () => void;
};

const JournalFinderResultsContext =
  createContext<JournalFinderResultsContextValue | null>(null);

export function JournalFinderResultsProvider({
  initialFilters = {},
  children,
}: {
  initialFilters?: FilterValues;
  children: ReactNode;
}) {
  const [results, setResults] = useState<JournalWithAuthor[] | null>(null);
  const [matchScores, setMatchScores] = useState<MatchScoresById>({});
  const [matchReasons, setMatchReasons] = useState<MatchReasonsById>({});
  const [evidencePapers, setEvidencePapers] = useState<EvidencePapersById>({});
  const [isLowConfidence, setIsLowConfidence] = useState(false);
  const [sharedFilters, setSharedFilters] = useState<FilterValues>(initialFilters);
  const [filterResetCount, setFilterResetCount] = useState(0);

  const clearMatchResults = () => {
    setResults(null);
    setMatchScores({});
    setMatchReasons({});
    setEvidencePapers({});
    setIsLowConfidence(false);
  };

  const requestResetFilters = () => {
    setSharedFilters({});
    setFilterResetCount((count) => count + 1);
  };

  return (
    <JournalFinderResultsContext.Provider
      value={{
        results,
        setResults,
        matchScores,
        setMatchScores,
        matchReasons,
        setMatchReasons,
        evidencePapers,
        setEvidencePapers,
        isLowConfidence,
        setIsLowConfidence,
        clearMatchResults,
        sharedFilters,
        setSharedFilters,
        filterResetCount,
        requestResetFilters,
      }}
    >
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
