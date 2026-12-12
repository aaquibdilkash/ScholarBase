# Exam Paper Input Directory

Place official PDF question papers and final answer keys in the subject-code subfolders:

- `data/papers/00/` — UGC-NET Paper 1 (Code 00: Teaching & Research Aptitude)
- `data/papers/08/` — UGC-NET Commerce (Code 08)
- `data/papers/17/` — UGC-NET Management (Code 17)

PDFs and extracted output inside `data/papers/` are gitignored so large source files stay out of version control.

## Quick Runbook

1. Seed the 3 subjects and 30 syllabus units (also auto-seeded on first `/learn` visit):
   ```bash
   node scripts/exam-prep/import-pyq.mjs --seed-syllabus
   ```
2. Extract a paper + answer key locally:
   ```bash
   python3 scripts/exam-prep/extract_pyq.py \
     --pdf data/papers/08/commerce-june-2026.pdf \
     --answer-key-pdf data/papers/08/commerce-june-2026-key.pdf \
     --subject ugc-net-commerce \
     --paper-title "UGC-NET Commerce June 2026" \
     --year 2026 \
     --session "June 2026" \
     --with-explanations \
     --out-dir data/papers/08/out-june-2026
   ```
3. Visually verify `data/papers/08/out-june-2026/review.html`, then import to PostgreSQL:
   ```bash
   node scripts/exam-prep/import-pyq.mjs \
     --file data/papers/08/out-june-2026/extracted.json \
     --author-id <your-user-id> \
     --publish
   ```
