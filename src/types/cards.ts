/**
 * Shared content-card types used across list card components.
 * These wrap the Prisma models with the author + votes + counts shape
 * that ListPageCardShell and VoteButton expect.
 */
import type {
    Article,
    AcademicPosition,
    Admission,
    CallForPaper,
    HelpPost,
    ResearchTool,
    ResearchGrant,
    Course,
    Journal,
    ExamsAndResults,
    Contribution,
    Publication,
    ResearchSurvey,
    SocialPost,
    Supervisor,
    Recommendation,
    JournalReview,
    JournalOutcome,
} from "@prisma/client";
import type { VoteType } from "./votes";
import type { MentionUser } from "@/components/interactions/CommentThread";

export type UserVote = { voteType: VoteType }[] | undefined | false;
export type UserBookmark = { id: string }[] | undefined | false;

/**
 * Author shape used by cards. Structural (not `extends User`) so that
 * action-returned objects containing extra/missing User fields still satisfy it.
 */
export interface AuthorWithFollowers {
    id: string;
    name: string | null;
    handle: string | null;
    avatarUrl: string | null;
    institutionVerifiedAt?: Date | string | null;
    email?: string | null;
    bio?: string | null;
    createdAt?: Date;
    followers?: { followerId: string }[];
}

// Prisma stores mentions as JSON. When fetching from DB, mentions is JsonValue;
// after parsing/casting it becomes MentionUser[]. This type represents the
// client-side shape where mentions has been properly typed.
export type SocialPostWithAuthor = Omit<Partial<SocialPost>, "mentions"> & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    mentions?: MentionUser[] | null;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type ArticleWithAuthor = Partial<Article> & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    slug: string;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type AcademicPositionWithAuthor = Partial<AcademicPosition> & {
    id: string;
    createdAt: Date;
    deadline: Date | null;
    title: string;
    institution: string;
    description: string;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type AdmissionWithAuthor = Partial<Admission> & {
    id: string;
    createdAt: Date;
    deadline: Date | null;
    university: string;
    department: string | null;
    location?: string | null;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type CallForPaperWithAuthor = Partial<CallForPaper> & {
    id: string;
    createdAt: Date;
    title: string;
    eventDate: Date | null;
    location: string | null;
    publisher?: string | null;
    journalId?: string | null;
    journal?: { id: string; title: string } | null;
    deadline: Date | null;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type HelpPostWithAuthor = Partial<HelpPost> & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    title: string;
    subject: string | null;
    category: string;
    message: string;
    editedAt: Date | null;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type ResearchToolWithAuthor = Partial<ResearchTool> & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    name: string;
    description: string | null;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type ResearchGrantWithAuthor = Partial<ResearchGrant> & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    title: string;
    description: string;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type CourseWithAuthor = Partial<Course> & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    title: string;
    link: string;
    description: string;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type JournalWithAuthor = Partial<Journal> & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
    reviewCount?: number;
    ratingSum?: number;
  };

export type ResultWithAuthor = Partial<ExamsAndResults> & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    title: string;
    type: string;
    description: string;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type ContributionWithAuthor = Partial<Contribution> & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type PublicationWithAuthor = Omit<Partial<Publication>, "publicationAuthors"> & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    publicationType: string;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
    journal?: { id: string; title: string | null } | null;
    publicationAuthors?: {
      userId: string;
      authorOrder: number;
      user: {
        id: string;
        name: string | null;
        handle: string | null;
      };
    }[];
};

export type SurveyWithAuthor = Partial<ResearchSurvey> & {
    id: string;
    title: string;
    description: string | null;
    privacy: string;
    status: string;
    shareData: boolean;
    authorId: string;
    createdAt: Date;
    updatedAt: Date;
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    totalResponses: number;
    totalQuestions: number;
    totalBlocks: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type SupervisorWithAuthor = Partial<Supervisor> & {
        id: string;
    createdAt: Date;
    author: AuthorWithFollowers;
        // Zero-compute materialized aggregates — cards never hydrate rows
    recommendationCount?: number;
    ratingSum?: number;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

export type RecommendationWithAuthor = Partial<Recommendation> & {
    id: string;
    createdAt: Date;
    updatedAt?: Date;
    rating: number;
    feedback: string;
    turnaroundTimeDays: number;
    responsivenessScore: number;
    guidanceScore: number;
    supervisorId: string;
    supervisor?: { id: string; name: string | null };
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};

/**
 * A journal review card. Mirrors RecommendationWithAuthor: the same materialized
 * counters, the viewer's filtered vote/bookmark state, and the parent journal
 * relation (needed for the card header + notification deep links).
 */
export type JournalReviewWithAuthor = Partial<JournalReview> & {
    id: string;
    createdAt: Date;
    updatedAt?: Date;
    rating: number;
    feedback: string;
    outcome: JournalOutcome;
    turnaroundTimeDays: number;
    editorialQualityScore: number;
    peerReviewRigorScore: number;
    journalId: string;
    journal?: { id: string; title: string | null };
    author: AuthorWithFollowers;
    totalVotes: number;
    totalBookmarks: number;
    totalComments: number;
    votes: UserVote;
    bookmarks: UserBookmark;
};
