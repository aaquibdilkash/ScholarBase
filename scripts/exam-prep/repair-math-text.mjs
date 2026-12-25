/**
 * One-time repair script for exam content corrupted by string-escaping
 * (`\frac` -> form-feed + `rac`, `\times` -> tab + `imes`), currency `$`
 * colliding with KaTeX inline math, and ExamPaper titles missing the year.
 *
 * Safe by default: runs as a dry run and prints counts + sample diffs.
 * Pass `--apply` to write changes back to Postgres in small batches.
 *
 * Usage:
 *   node scripts/exam-prep/repair-math-text.mjs
 *   node scripts/exam-prep/repair-math-text.mjs --apply
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";
import {
  escapeCurrencyDollars,
  repairCorruptedLatex,
} from "../../src/lib/exam-prep/exam-text.mjs";

const APPLY = process.argv.includes("--apply");
const BATCH_SIZE = 200;

function repairText(value) {
  if (typeof value !== "string" || value.length === 0) return value;
  return escapeCurrencyDollars(repairCorruptedLatex(value));
}

function repairOptions(options) {
  if (!Array.isArray(options)) return { changed: false, next: options };
  let changed = false;
  const next = options.map((opt) => {
    if (!opt || typeof opt !== "object" || typeof opt.text !== "string") {
      return opt;
    }
    const fixed = repairText(opt.text);
    if (fixed !== opt.text) {
      changed = true;
      return { ...opt, text: fixed };
    }
    return opt;
  });
  return { changed, next };
}

const PAPER_TITLE_JUNK_SUFFIX =
  /\s*[-–—|]?\s*Question\s+Paper\s+PDF(?:\s*\(\s*Free\s+Download\s*\))?\s*/gi;

function cleanPaperTitle(title, year) {
  if (!title) return title;
  const cleaned = title
    .replace(PAPER_TITLE_JUNK_SUFFIX, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!year) return cleaned;
  if (/\b(19|20)\d{2}\b/.test(cleaned)) return cleaned;
  return `${cleaned} ${year}`;
}

async function main() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DIRECT_URL or DATABASE_URL must be set.");
  }

  const pool = new Pool({ connectionString, max: 2 });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    console.log(APPLY ? "Running in --apply mode" : "Running in DRY-RUN mode");

    // 1. Audit & repair ExamPaper titles (strip scraped PDF junk + backfill year).
    const papers = await prisma.examPaper.findMany({
      select: { id: true, title: true, year: true },
    });

    let papersUpdated = 0;
    for (const paper of papers) {
      const nextTitle = cleanPaperTitle(paper.title, paper.year);
      if (nextTitle !== paper.title) {
        papersUpdated += 1;
        if (papersUpdated <= 10) {
          console.log(`[paper] "${paper.title}" -> "${nextTitle}"`);
        }
        if (APPLY) {
          await prisma.examPaper.update({
            where: { id: paper.id },
            data: { title: nextTitle },
          });
        }
      }
    }
    console.log(`Papers needing title cleanup/year: ${papersUpdated}/${papers.length}`);

    // 2. Audit & repair ExamQuestion stem, explanation, and options.
    let cursor = undefined;
    let scanned = 0;
    let questionsUpdated = 0;

    while (true) {
      const rows = await prisma.examQuestion.findMany({
        take: BATCH_SIZE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        orderBy: { id: "asc" },
        select: {
          id: true,
          stem: true,
          explanation: true,
          options: true,
        },
      });
      if (rows.length === 0) break;
      cursor = rows[rows.length - 1].id;
      scanned += rows.length;

      for (const row of rows) {
        const nextStem = repairText(row.stem);
        const nextExplanation = repairText(row.explanation);
        const optResult = repairOptions(row.options);

        const stemChanged = nextStem !== row.stem;
        const expChanged = nextExplanation !== row.explanation;
        if (!stemChanged && !expChanged && !optResult.changed) continue;

        questionsUpdated += 1;
        if (questionsUpdated <= 10) {
          console.log(
            `[question ${row.id}] stem=${stemChanged} explanation=${expChanged} options=${optResult.changed}`,
          );
        }
        if (APPLY) {
          await prisma.examQuestion.update({
            where: { id: row.id },
            data: {
              ...(stemChanged ? { stem: nextStem } : {}),
              ...(expChanged ? { explanation: nextExplanation } : {}),
              ...(optResult.changed ? { options: optResult.next } : {}),
            },
          });
        }
      }
    }

    console.log(
      `Questions scanned: ${scanned}, needing repair: ${questionsUpdated}`,
    );

    // 3. Report unmapped questions (unitId IS NULL) to explain any hub sum gap.
    const unmapped = await prisma.$queryRaw`
      SELECT s."name", COUNT(q."id")::bigint AS count
      FROM "ExamQuestion" q
      JOIN "ExamSubject" s ON s."id" = q."subjectId"
      WHERE q."isDeleted" = false AND q."unitId" IS NULL
      GROUP BY s."name"
      ORDER BY count DESC
    `;
    if (unmapped.length > 0) {
      console.log("Questions with unitId = NULL:");
      for (const row of unmapped) {
        console.log(`  - ${row.name}: ${Number(row.count)}`);
      }
    } else {
      console.log("All active questions are mapped to a syllabus unit.");
    }

    if (!APPLY) {
      console.log("Dry run complete. Re-run with --apply to persist changes.");
    }
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
