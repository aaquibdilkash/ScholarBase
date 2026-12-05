import type { Prisma } from "@prisma/client";

import type { JournalSourceData } from "@/lib/openalex/journal-source-data";

export type ExistingJournalSourceFields = {
  openAlexDoajListed: boolean | null;
  aboutSourceUrl: string | null;
  subjectArea: string | null;
  scopusIndexStatus: string;
  abdcIndexStatus: string;
  sjrScore: number | null;
  sjrQuartile: string;
  sjrSourceUrl: string | null;
};

type JournalSourcePatch = Pick<
  Prisma.JournalUncheckedCreateInput,
  | "openAlexDoajListed"
  | "subjectArea"
  | "aboutSourceUrl"
  | "scopusIndexStatus"
  | "scopusCheckedAt"
  | "scopusSourceUrl"
  | "scopusDataVersion"
  | "abdcRanking"
  | "abdcIndexStatus"
  | "abdcCheckedAt"
  | "abdcSourceUrl"
  | "abdcYear"
  | "sjrScore"
  | "sjrQuartile"
  | "sjrYear"
  | "sjrSourceUrl"
>;

export function journalSourceFieldPatch(
  sourceData: JournalSourceData,
  existing?: ExistingJournalSourceFields,
  checkedAt = new Date(),
): JournalSourcePatch {
  const patch: JournalSourcePatch = {};

  if (sourceData.doajListed && existing?.openAlexDoajListed !== true) {
    patch.openAlexDoajListed = true;
  }
  if (sourceData.doajSubjects && !existing?.subjectArea) {
    patch.subjectArea = sourceData.doajSubjects;
  }
  if (sourceData.aimsScopeUrl && !existing?.aboutSourceUrl) {
    patch.aboutSourceUrl = sourceData.aimsScopeUrl;
  }
  if (sourceData.scopusStatus && existing?.scopusIndexStatus === "UNKNOWN") {
    patch.scopusIndexStatus = sourceData.scopusStatus;
    patch.scopusCheckedAt = checkedAt;
    patch.scopusSourceUrl = sourceData.scopusSourceUrl;
    patch.scopusDataVersion = sourceData.scopusDataVersion;
  } else if (sourceData.scopusStatus && !existing) {
    patch.scopusIndexStatus = sourceData.scopusStatus;
    patch.scopusCheckedAt = checkedAt;
    patch.scopusSourceUrl = sourceData.scopusSourceUrl;
    patch.scopusDataVersion = sourceData.scopusDataVersion;
  }
  if (sourceData.abdcRanking && existing?.abdcIndexStatus === "UNKNOWN") {
    patch.abdcRanking = sourceData.abdcRanking;
    patch.abdcIndexStatus = "VERIFIED";
    patch.abdcCheckedAt = checkedAt;
    patch.abdcSourceUrl = "https://abdc.edu.au/abdc-journal-quality-list/";
    patch.abdcYear = sourceData.abdcYear;
  } else if (sourceData.abdcRanking && !existing) {
    patch.abdcRanking = sourceData.abdcRanking;
    patch.abdcIndexStatus = "VERIFIED";
    patch.abdcCheckedAt = checkedAt;
    patch.abdcSourceUrl = "https://abdc.edu.au/abdc-journal-quality-list/";
    patch.abdcYear = sourceData.abdcYear;
  }
  if (sourceData.sjrScore !== undefined && existing?.sjrScore == null) {
    patch.sjrScore = sourceData.sjrScore;
    patch.sjrYear = sourceData.sjrYear;
    patch.sjrSourceUrl = sourceData.sjrSourceUrl;
  } else if (
    sourceData.sjrScore !== undefined &&
    existing?.sjrScore !== null &&
    existing?.sjrScore !== undefined &&
    existing.sjrScore > 100 &&
    existing.sjrSourceUrl?.startsWith("https://www.scimagojr.com/")
  ) {
    patch.sjrScore = sourceData.sjrScore;
    patch.sjrYear = sourceData.sjrYear;
    patch.sjrSourceUrl = sourceData.sjrSourceUrl;
  } else if (sourceData.sjrScore !== undefined && !existing) {
    patch.sjrScore = sourceData.sjrScore;
    patch.sjrYear = sourceData.sjrYear;
    patch.sjrSourceUrl = sourceData.sjrSourceUrl;
  }
  if (
    sourceData.sjrQuartile &&
    (existing?.sjrQuartile === "NONE" || !existing)
  ) {
    patch.sjrQuartile = sourceData.sjrQuartile;
    patch.sjrYear = sourceData.sjrYear;
    patch.sjrSourceUrl = sourceData.sjrSourceUrl;
  }

  return patch;
}
