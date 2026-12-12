import type { ExamPaperKind, ExamType } from "@prisma/client";

export interface SyllabusUnitDef {
  unitNumber: number;
  code: string;
  title: string;
  slug: string;
  topics: readonly string[];
}

export interface SyllabusSubjectDef {
  examType: ExamType;
  paperKind: ExamPaperKind;
  code: string;
  name: string;
  slug: string;
  units: readonly SyllabusUnitDef[];
}

export const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  UGC_NET: "UGC-NET",
  CSIR_NET: "CSIR-NET",
  SET: "State SET",
  BET: "DBT-BET",
  OTHER: "Research Exam",
};

export const PAPER_KIND_LABELS: Record<ExamPaperKind, string> = {
  PAPER_1: "Paper 1 (General)",
  PAPER_2: "Paper 2 (Subject)",
  COMBINED: "Full Paper (1 + 2)",
};

export const QUESTION_TYPE_LABELS = {
  SINGLE_CHOICE: "Single Choice",
  MULTI_STATEMENT: "Multiple Statements",
  ASSERTION_REASON: "Assertion & Reason",
  MATCH_THE_FOLLOWING: "Match the Following",
  SEQUENCE_ORDER: "Sequence / Order",
  PASSAGE_BASED: "Reading Comprehension",
  DATA_INTERPRETATION: "Data Interpretation",
} as const;

export const INITIAL_SYLLABUS_SUBJECTS: readonly SyllabusSubjectDef[] = [
  {
    examType: "UGC_NET",
    paperKind: "PAPER_1",
    code: "00",
    name: "General Paper on Teaching & Research Aptitude",
    slug: "ugc-net-paper-1",
    units: [
      {
        unitNumber: 1,
        code: "UNIT_1",
        title: "Teaching Aptitude",
        slug: "unit-1-teaching-aptitude",
        topics: [
          "Teaching Concept, Objectives & Levels",
          "Learner Characteristics",
          "Factors Affecting Teaching",
          "Methods of Teaching & MOOCs",
          "Teaching Support System",
          "Evaluation Systems & CBT",
        ],
      },
      {
        unitNumber: 2,
        code: "UNIT_2",
        title: "Research Aptitude",
        slug: "unit-2-research-aptitude",
        topics: [
          "Positivism & Post-positivism",
          "Methods of Research",
          "Steps of Research",
          "Thesis & Referencing Styles",
          "ICT in Research",
          "Research Ethics",
        ],
      },
      {
        unitNumber: 3,
        code: "UNIT_3",
        title: "Comprehension",
        slug: "unit-3-comprehension",
        topics: ["Reading Comprehension Passage"],
      },
      {
        unitNumber: 4,
        code: "UNIT_4",
        title: "Communication",
        slug: "unit-4-communication",
        topics: [
          "Communication Types & Characteristics",
          "Effective & Classroom Communication",
          "Barriers to Communication",
          "Mass-Media and Society",
        ],
      },
      {
        unitNumber: 5,
        code: "UNIT_5",
        title: "Mathematical Reasoning and Aptitude",
        slug: "unit-5-mathematical-reasoning",
        topics: [
          "Number & Letter Series",
          "Coding-Decoding & Relationships",
          "Percentages, Ratios, Profit & Loss, Averages",
        ],
      },
      {
        unitNumber: 6,
        code: "UNIT_6",
        title: "Logical Reasoning",
        slug: "unit-6-logical-reasoning",
        topics: [
          "Categorical Propositions & Square of Opposition",
          "Formal & Informal Fallacies",
          "Deductive vs Inductive & Venn Diagrams",
          "Indian Logic, Pramanas & Hetvabhasas",
        ],
      },
      {
        unitNumber: 7,
        code: "UNIT_7",
        title: "Data Interpretation",
        slug: "unit-7-data-interpretation",
        topics: [
          "Table, Bar, Pie, Line & Histogram DI",
          "Quantitative & Qualitative Data",
          "Data and Governance",
        ],
      },
      {
        unitNumber: 8,
        code: "UNIT_8",
        title: "Information and Communication Technology (ICT)",
        slug: "unit-8-ict",
        topics: [
          "ICT Abbreviations & Terminology",
          "Internet, Intranet & Conferencing",
          "Digital Initiatives in Higher Education",
          "ICT and Governance",
        ],
      },
      {
        unitNumber: 9,
        code: "UNIT_9",
        title: "People, Development and Environment",
        slug: "unit-9-people-development-environment",
        topics: [
          "MDGs and SDGs",
          "Pollution & Human Health",
          "Renewable & Energy Resources",
          "Environmental Acts, Protocols & Agreements",
        ],
      },
      {
        unitNumber: 10,
        code: "UNIT_10",
        title: "Higher Education System",
        slug: "unit-10-higher-education-system",
        topics: [
          "Ancient Indian Institutions",
          "Post-Independence Higher Education",
          "Policies, Governance & Administration",
        ],
      },
    ],
  },
  {
    examType: "UGC_NET",
    paperKind: "PAPER_2",
    code: "08",
    name: "Commerce",
    slug: "ugc-net-commerce",
    units: [
      {
        unitNumber: 1,
        code: "UNIT_1",
        title: "Business Environment and International Business",
        slug: "unit-1-business-environment-international-business",
        topics: [
          "Economic, Legal & Political Environment",
          "International Trade Theories & Entry Modes",
          "FDI, FPI & Balance of Payments",
          "Regional Trade Blocs, IMF, World Bank & WTO",
        ],
      },
      {
        unitNumber: 2,
        code: "UNIT_2",
        title: "Accounting and Auditing",
        slug: "unit-2-accounting-and-auditing",
        topics: [
          "Accounting Principles & Partnership Accounts",
          "Corporate & Holding Company Accounts",
          "Marginal, Standard, ABC & Target Costing",
          "Ratio, Funds Flow, Cash Flow, Ind AS & IFRS",
          "Auditing & Recent Audit Trends",
        ],
      },
      {
        unitNumber: 3,
        code: "UNIT_3",
        title: "Business Economics",
        slug: "unit-3-business-economics",
        topics: [
          "Demand Elasticity & AR/MR Relationship",
          "Utility & Indifference Curve Analysis",
          "Cost Curves & Returns to Scale",
          "Market Structures & Pricing Strategies",
        ],
      },
      {
        unitNumber: 4,
        code: "UNIT_4",
        title: "Business Finance",
        slug: "unit-4-business-finance",
        topics: [
          "Cost of Capital & Capital Structure",
          "Capital Budgeting & Dividend Theories",
          "Working Capital & Risk-Return",
          "Forex, Hedging, GDR/ADR & International Finance",
        ],
      },
      {
        unitNumber: 5,
        code: "UNIT_5",
        title: "Business Statistics and Research Methods",
        slug: "unit-5-business-statistics-research-methods",
        topics: [
          "Central Tendency, Dispersion & Skewness",
          "Correlation, Regression & Probability",
          "Sampling, CLT & Standard Error",
          "Hypothesis Testing (t, z, ANOVA, Chi-square, Mann-Whitney, Kruskal-Wallis)",
        ],
      },
      {
        unitNumber: 6,
        code: "UNIT_6",
        title: "Business Management and Human Resource Management",
        slug: "unit-6-business-management-and-hrm",
        topics: [
          "Management Functions & Organization Structure",
          "Motivation, Leadership & OB",
          "HRM, HRP, Selection, Appraisal & Compensation",
          "Corporate Governance & Industrial Relations",
        ],
      },
      {
        unitNumber: 7,
        code: "UNIT_7",
        title: "Banking and Financial Institutions",
        slug: "unit-7-banking-and-financial-institutions",
        topics: [
          "Indian Banking System & RBI Monetary Policy",
          "Basel Norms & NPA Management",
          "Money/Capital Markets, DFIs, NBFCs & Mutual Funds",
          "Insurance & IRDAI",
        ],
      },
      {
        unitNumber: 8,
        code: "UNIT_8",
        title: "Marketing Management",
        slug: "unit-8-marketing-management",
        topics: [
          "Marketing Mix & STP",
          "Product Life Cycle, Pricing & Promotion",
          "Distribution Channels & Logistics",
          "Consumer Behaviour, Services & Digital Marketing",
        ],
      },
      {
        unitNumber: 9,
        code: "UNIT_9",
        title: "Legal Aspects of Business",
        slug: "unit-9-legal-aspects-of-business",
        topics: [
          "Indian Contract Act & Special Contracts",
          "Sale of Goods & Negotiable Instruments",
          "Companies Act 2013 & LLP",
          "Competition Act, IT Act, RTI, IPR & GST",
        ],
      },
      {
        unitNumber: 10,
        code: "UNIT_10",
        title: "Income-tax and Corporate Tax Planning",
        slug: "unit-10-income-tax-corporate-tax-planning",
        topics: [
          "Residential Status & Heads of Income",
          "Deductions, Clubbing & International Taxation",
          "Corporate Tax Planning",
          "TDS, Advance Tax & E-filing",
        ],
      },
    ],
  },
  {
    examType: "UGC_NET",
    paperKind: "PAPER_2",
    code: "17",
    name: "Management",
    slug: "ugc-net-management",
    units: [
      {
        unitNumber: 1,
        code: "UNIT_1",
        title: "Management, Managerial Economics & Business Ethics",
        slug: "unit-1-management-economics-ethics",
        topics: [
          "Management Theories, Functions & Decision Making",
          "Managerial Economics, Demand & Market Structures",
          "National Income & Inflation",
          "Business Ethics, CSR & Corporate Governance",
        ],
      },
      {
        unitNumber: 2,
        code: "UNIT_2",
        title: "Organisational Behaviour & Human Resource Management",
        slug: "unit-2-ob-and-hrm",
        topics: [
          "OB Theories, Perception, Motivation & Leadership",
          "Culture, Diversity, Stress & Whistle Blowing",
          "HRM, HRP, Recruitment, Training & Compensation",
        ],
      },
      {
        unitNumber: 3,
        code: "UNIT_3",
        title: "Strategic HRM, OD & Industrial Relations",
        slug: "unit-3-strategic-hrm-od-ir",
        topics: [
          "Strategic HRM, Competency Mapping & Balanced Scorecard",
          "Performance Appraisal, OD & Change Management",
          "Industrial Relations, Trade Unions, IHRM & Green HRM",
        ],
      },
      {
        unitNumber: 4,
        code: "UNIT_4",
        title: "Accounting & Financial Management",
        slug: "unit-4-accounting-financial-management",
        topics: [
          "Financial Statements, Ratio, DuPont, Funds & Cash Flow",
          "Marginal, Standard Costing & Variance Analysis",
          "Capital Structure, Cost of Capital, ZBB & Leverages",
        ],
      },
      {
        unitNumber: 5,
        code: "UNIT_5",
        title: "Valuation, Capital Budgeting, M&A & Derivatives",
        slug: "unit-5-valuation-capital-budgeting-derivatives",
        topics: [
          "TVM, Bond/Share Valuation & Capital Budgeting",
          "Dividend Theories & M&A Restructuring",
          "CAPM, APT, Derivatives & Working Capital",
        ],
      },
      {
        unitNumber: 6,
        code: "UNIT_6",
        title: "Strategic Management & Marketing Foundations",
        slug: "unit-6-strategic-management-marketing",
        topics: [
          "PEST, Porter's Five Forces, RBV, Value Chain & SWOT",
          "BCG, GE, Ansoff Matrix & McKinsey 7s",
          "Marketing STP, Product, Pricing, Place & Promotion",
        ],
      },
      {
        unitNumber: 7,
        code: "UNIT_7",
        title: "Consumer Behaviour, Brand, Supply Chain & Services Marketing",
        slug: "unit-7-consumer-brand-scm-services",
        topics: [
          "Consumer & Industrial Buying Behaviour",
          "Brand Equity & Strategy",
          "Supply Chain, Sales Force, Services, Retail & Digital Marketing",
        ],
      },
      {
        unitNumber: 8,
        code: "UNIT_8",
        title: "Statistics, Operations Management & Operations Research",
        slug: "unit-8-statistics-operations-or",
        topics: [
          "Probability Distributions & Hypothesis Testing",
          "Facility Layout, ERP, Scheduling & SQC/Six Sigma",
          "Transportation, Queuing, Decision Theory & PERT/CPM",
        ],
      },
      {
        unitNumber: 9,
        code: "UNIT_9",
        title: "International Business & Information Technology",
        slug: "unit-9-international-business-it",
        topics: [
          "Trade Theories, BoP, FDI, WTO & EXIM",
          "MIS, DSS, AI, Big Data, Data Warehousing & Mining",
        ],
      },
      {
        unitNumber: 10,
        code: "UNIT_10",
        title: "Entrepreneurship Development & Small Business",
        slug: "unit-10-entrepreneurship-ssi",
        topics: [
          "Entrepreneurship, Intrapreneurship, Women & Rural",
          "Feasibility Analysis & Business Plan",
          "SSI Policy, Industrial Sickness & Micro Finance",
        ],
      },
    ],
  },
] as const;

export function getSubjectDefBySlug(slug: string): SyllabusSubjectDef | undefined {
  return INITIAL_SYLLABUS_SUBJECTS.find((s) => s.slug === slug);
}
