import type {
  AbdcTier,
  ExtractionDataType,
  FullTextSource,
  PaperOrigin,
  Quartile,
  ReviewRole,
  ReviewStage,
  ScreeningStatus,
  SearchSourceDb,
  WosIndex,
} from "@prisma/client";

export interface WorkspaceWorkDTO {
  id: string;
  openAlexId: string | null;
  doi: string | null;
  slug: string | null;
  title: string;
  authorsJson: unknown;
  publicationYear: number | null;
  abstract: string | null;
  journalName: string | null;
  journalIssn: string | null;
  journalId: string | null;
  abdcSnapshot: AbdcTier | null;
  scopusSnapshot: Quartile | null;
  wosSnapshot: WosIndex | null;
  jcrIfSnapshot: number | null;
  oaPdfUrl: string | null;
  landingUrl: string | null;
  citationCount: number;
  referencedCount: number;
  isEnriched: boolean;
  isIndexable: boolean;
}

export interface WorkspaceDecisionDTO {
  id: string;
  userId: string;
  stage: ReviewStage;
  decision: ScreeningStatus;
  reasonTag: string | null;
  notes: string | null;
  decidedAt: string | Date;
  user: {
    id: string;
    name: string | null;
    handle: string | null;
  };
}

export interface WorkspaceCellDTO {
  id: string;
  reviewPaperId: string;
  columnId: string;
  value: string;
  verbatimQuote: string | null;
  sectionHint: string | null;
  sourceBasis: FullTextSource;
  isQuoteVerified: boolean;
  editedByUser: boolean;
}

export interface WorkspacePaperDTO {
  id: string;
  projectId: string;
  workId: string;
  stage: ReviewStage;
  finalStatus: ScreeningStatus;
  exclusionReason: string | null;
  fullTextSource: FullTextSource;
  addedVia: PaperOrigin;
  seedPaperId: string | null;
  notes: string | null;
  qualityScore: number | null;
  qualityNotes: string | null;
  work: WorkspaceWorkDTO;
  decisions: WorkspaceDecisionDTO[];
  cells: WorkspaceCellDTO[];
}

export interface WorkspaceColumnDTO {
  id: string;
  key: string;
  label: string;
  promptInstruction: string;
  dataType: ExtractionDataType;
  sortOrder: number;
}

export interface WorkspaceSearchLogDTO {
  id: string;
  sourceDatabase: SearchSourceDb;
  queryString: string;
  totalHits: number;
  importedCount: number;
  duplicatesSkipped: number;
  executedAt: string | Date;
}

export interface WorkspaceCollaboratorDTO {
  id: string;
  userId: string;
  role: ReviewRole;
  user: {
    id: string;
    name: string | null;
    handle: string | null;
    avatarUrl: string | null;
  };
}

export interface WorkspaceProjectDTO {
  id: string;
  userId: string;
  title: string;
  slug: string;
  researchQuestion: string | null;
  framework: string;
  picoBlocks: unknown;
  inclusionCriteria: string[];
  exclusionCriteria: string[];
  isBlindScreening: boolean;
  isPublicProtocol: boolean;
  recordsIdentified: number;
  duplicatesRemoved: number;
  screenedCount: number;
  excludedTitleAbstract: number;
  fullTextAssessed: number;
  excludedFullText: number;
  includedCount: number;
  qualityAppraisalJson?: unknown;
  metaAnalysisJson?: unknown;
  zenodoDepositId?: string | null;
  zenodoDoi?: string | null;
  zenodoRecordUrl?: string | null;
  zenodoMintedAt?: string | Date | null;
  collaborators: WorkspaceCollaboratorDTO[];
  searchLogs: WorkspaceSearchLogDTO[];
  columns: WorkspaceColumnDTO[];
  papers: WorkspacePaperDTO[];
}
