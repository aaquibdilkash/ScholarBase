"use client";

import { useState } from "react";
import { Award, Download, Loader2 } from "lucide-react";
import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";

const styles = StyleSheet.create({
  page: {
    padding: 48,
    fontFamily: "Helvetica",
    backgroundColor: "#ffffff",
    color: "#0f172a",
  },
  borderBox: {
    border: "2 solid #1e3a8a",
    padding: 36,
    height: "100%",
    justifyContent: "space-between",
  },
  header: {
    fontSize: 11,
    letterSpacing: 2,
    textTransform: "uppercase",
    color: "#1d4ed8",
    marginBottom: 10,
  },
  title: {
    fontSize: 26,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    marginBottom: 18,
  },
  body: {
    fontSize: 12,
    lineHeight: 1.7,
    color: "#334155",
    marginBottom: 14,
  },
  recipient: {
    fontSize: 20,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    marginBottom: 6,
  },
  submeta: {
    fontSize: 10,
    color: "#475569",
    marginBottom: 20,
  },
  statGrid: {
    flexDirection: "row",
    gap: 16,
    marginTop: 8,
    marginBottom: 22,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#f8fafc",
    border: "1 solid #cbd5e1",
    padding: 14,
  },
  statValue: {
    fontSize: 20,
    fontFamily: "Helvetica-Bold",
    color: "#1e3a8a",
  },
  statLabel: {
    fontSize: 9,
    color: "#475569",
    marginTop: 4,
    textTransform: "uppercase",
  },
  footer: {
    borderTop: "1 solid #cbd5e1",
    paddingTop: 12,
    fontSize: 9,
    color: "#64748b",
    lineHeight: 1.5,
  },
});

function ReviewerCertificatePdf({
  scholarName,
  handle,
  orcidUrl,
  reviewCount,
  venueCount,
  issuedOn,
}: {
  scholarName: string;
  handle: string | null;
  orcidUrl: string | null;
  reviewCount: number;
  venueCount: number;
  issuedOn: string;
}) {
  return (
    <Document title={`Peer Review Certificate — ${scholarName}`} author="ScholarBase Academic Publishing">
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.borderBox}>
          <View>
            <Text style={styles.header}>ScholarBase Academic Publishing</Text>
            <Text style={styles.title}>Certificate of Verified Peer Review Service</Text>
            <Text style={styles.body}>This certifies that</Text>
            <Text style={styles.recipient}>{scholarName}</Text>
            <Text style={styles.submeta}>
              {[handle ? `@${handle}` : null, orcidUrl ? `ORCID: ${orcidUrl}` : null]
                .filter(Boolean)
                .join(" · ") || "Verified ScholarBase Peer Reviewer"}
            </Text>
            <Text style={styles.body}>
              has completed independent peer-review evaluations recorded on ScholarBase&apos;s verified editorial audit log. Under double-blind confidentiality policy, individual manuscript titles remain strictly private.
            </Text>
            <View style={styles.statGrid}>
              <View style={styles.statCard}>
                <Text style={styles.statValue}>{reviewCount}</Text>
                <Text style={styles.statLabel}>Verified Peer Reviews Completed</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statValue}>{venueCount}</Text>
                <Text style={styles.statLabel}>Academic Venues Served</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statValue}>{issuedOn}</Text>
                <Text style={styles.statLabel}>Date Issued (UTC)</Text>
              </View>
            </View>
          </View>
          <View style={styles.footer}>
            <Text>
              ScholarBase Verified Academic Record · Issued automatically from completed non-conflicted review logs at scholarbase.app
            </Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

export function ReviewerCertificateButton({
  scholarName,
  handle,
  orcidUrl,
  reviewCount,
  venueCount,
}: {
  scholarName: string;
  handle: string | null;
  orcidUrl: string | null;
  reviewCount: number;
  venueCount: number;
}) {
  const [busy, setBusy] = useState(false);

  async function handleDownload() {
    setBusy(true);
    try {
      const issuedOn = new Date().toISOString().slice(0, 10);
      const blob = await pdf(
        <ReviewerCertificatePdf
          scholarName={scholarName}
          handle={handle}
          orcidUrl={orcidUrl}
          reviewCount={reviewCount}
          venueCount={venueCount}
          issuedOn={issuedOn}
        />,
      ).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `scholarbase-reviewer-certificate-${handle || "scholar"}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={busy}
      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-60 dark:text-emerald-300"
      title="Download verified peer-review recognition certificate (PDF)"
    >
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <Award className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>
        {reviewCount} verified {reviewCount === 1 ? "review" : "reviews"}
      </span>
      <Download className="h-3 w-3 opacity-80" aria-hidden="true" />
    </button>
  );
}
