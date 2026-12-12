import { Article, AcademicPosition, Admission, CallForPaper, Course, ResearchGrant, User, Supervisor, Recommendation, SocialPost, HelpPost, Exam, ExamQuestion, ResearchSurvey, User as Scholar } from "@prisma/client";
import type { VoteType } from "./votes";

export type TrendingItemType =
    | 'academicPosition'
    | 'admission'
    | 'callForPaper'
    | 'article'
    | 'social-post'
    | 'journal'
    | 'researchTool'
    | 'help-post'
    | 'exam'
    | 'examQuestion'
    | 'course'
    | 'grant'
    | 'contribution'
    | 'publication'
    | 'survey'
    | 'supervisor'
    | 'scholar';

type TrendingItemBase = {
    score: number;
    totalVotes: number;
    totalComments: number;
    author: User;
    votes: { userId: string; voteType: VoteType }[];
    bookmarks: { id: string }[];
};

export type TrendingSupervisor = Supervisor & {
    author: User;
    recommendations: Recommendation[];
    score: number;
    type: 'supervisor';
    votes: { userId: string; voteType: VoteType }[];
    bookmarks: { id: string }[];
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
};

/** Raw supervisor row fetched in `getTrendingSupervisors` before scoring. */
export type SupervisorWithVotesAndRecommendations = Supervisor & {
    author: User;
    recommendations: Recommendation[];
    votes: { userId: string; voteType: VoteType }[];
    bookmarks: { id: string }[];
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
};

export type TrendingScholar = Scholar & {
    score: number;
    type: 'scholar';
    // RULE 6: materialized counters (also present on the User base type).
    followersCount: number;
    followingCount: number;
};

export type TrendingItem =
    | (AcademicPosition & TrendingItemBase & { type: 'academicPosition' })
    | (Admission & TrendingItemBase & { type: 'admission' })
    | (CallForPaper & TrendingItemBase & { type: 'callForPaper' })
    | (Article & TrendingItemBase & { type: 'article' })
    | (SocialPost & TrendingItemBase & { type: 'social-post' })
    | (import("@prisma/client").Journal & TrendingItemBase & { type: 'journal' })
    | (import("@prisma/client").ResearchTool & TrendingItemBase & { type: 'researchTool' })
    | (HelpPost & TrendingItemBase & { type: 'help-post' })
    | (Exam & TrendingItemBase & { type: 'exam' })
    | (ExamQuestion & TrendingItemBase & { type: 'examQuestion' })
    | (Course & TrendingItemBase & { type: 'course' })
    | (ResearchGrant & TrendingItemBase & { type: 'grant' })
    | (import("@prisma/client").Contribution & TrendingItemBase & { type: 'contribution' })
    | (import("@prisma/client").Publication & TrendingItemBase & { type: 'publication' })
    | (ResearchSurvey & TrendingItemBase & { type: 'survey' })
    | TrendingSupervisor
    | TrendingScholar;
