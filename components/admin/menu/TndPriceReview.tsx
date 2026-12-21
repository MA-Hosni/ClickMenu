"use client";

import ConfirmButton from "../ConfirmButton";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAdmin } from "../../../features/admin/AdminProvider";

interface CatalogReviewState {
  revision: number;
  reviewedRevision: number | null;
  reviewedAt: number | null;
}

export default function TndPriceReview() {
  const { saved, dirty, saving, t, reload, operationalReads } = useAdmin();
  const [review, setReview] = useState<CatalogReviewState | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingReview, setSavingReview] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [commandError, setError] = useState("");
  const error = commandError || (loadFailed ? t.tndReviewLoadError : "");
  const [notice, setNotice] = useState("");
  const [staleRevision, setStaleRevision] = useState<number | null>(null);

  const sequence = useRef(0);
  const refreshReview = useCallback(async (background = false) => {
    const current = ++sequence.current;
    if (!background) setLoading(true);
    try {
      const response = await fetch("/api/admin/catalog/review", { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (background && !response.ok) return Number(response.headers.get("Retry-After")) * 1000 || 5000;
      const data = await response.json();
      if (current !== sequence.current) return 0;
      if (!response.ok) throw new Error(t.tndReviewLoadError);
      setReview(data as CatalogReviewState);
      setLoadFailed(false);
      return 0;
    } catch {
      if (background || current !== sequence.current) return 5000;
      setReview(null);
      setLoadFailed(true);
      return 5000;
    } finally {
      if (!background) setLoading(false);
    }
  }, [t.tndReviewLoadError]);

  useEffect(() => {
    const timer = window.setTimeout(() => { setNotice(""); setError(""); void refreshReview(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshReview, saved.revision]);

  // A remote save may invalidate the review. Never replace a local catalog draft.
  useEffect(() => {
    if (loading || savingReview || saving || dirty) return;
    const read = () => refreshReview(true);
    operationalReads.add(read);
    return () => { operationalReads.delete(read); };
  }, [operationalReads, loading, savingReview, saving, dirty, refreshReview]);

  const reviewed = Boolean(
    !dirty && !loading &&
      review &&
      review.revision === saved.revision &&
      review.reviewedRevision === saved.revision &&
      review.reviewedAt !== null && Number.isSafeInteger(review.reviewedAt) && review.reviewedAt > 0,
  );
  const currentStateKnown = Boolean(review && review.revision === saved.revision);

  async function confirmReview() {

    setSavingReview(true);
    setError("");
    setNotice("");
    setStaleRevision(null);
    try {
      const response = await fetch("/api/admin/catalog/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedRevision: saved.revision }),
      });
      if (!response.ok) {
        if (response.status === 409) {
          setStaleRevision(saved.revision);
          await refreshReview();
        }
        if (response.status === 409) throw new Error(t.tndReviewConflict);
        if (response.status === 422) throw new Error(t.tndReviewInvalidCatalog);
        throw new Error(t.tndReviewFailed);
      }

      await refreshReview();
      setNotice(t.tndReviewSuccess);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.tndReviewFailed);
    } finally {
      setSavingReview(false);
    }
  }

  return (
    <section
      className={reviewed || loading || dirty ? "text-sm" : "my-3 grid gap-3 rounded-md border-s-4 border-admin-attention-ink bg-admin-attention-bg p-3 text-sm leading-relaxed lg:grid-cols-2"}
      aria-labelledby="tnd-price-review-title"
    >
      <div className={reviewed || loading || dirty ? "sr-only" : undefined}>
        <h2
          className="font-sans text-base font-semibold tracking-normal leading-snug"
          id="tnd-price-review-title"
        >
          {t.tndReviewTitle}
        </h2>
        {!reviewed && !loading && !dirty && <p className="mt-1">{t.tndReviewExplanation} {t.menuWorkspace.includeUnavailable}</p>}
      </div>
      <div className="grid min-w-0 justify-items-start gap-2">
        <div className="min-w-0" role="status" aria-live="polite">
          {loading ? (
            <p className="py-1.5 text-admin-muted">
              {t.tndReviewLoading}
            </p>
          ) : reviewed ? (
            <details className="text-[0.8125rem]">
              <summary className="cursor-pointer min-h-9 py-1.5 font-medium text-admin-on">
                {t.tndReviewReviewed(saved.revision)}
              </summary>
              <p className="pb-2 text-admin-muted">{t.tndReviewEditInvalidates} {t.tndReviewNoConversion}</p>
            </details>
          ) : dirty ? (
            <p className="py-2 text-admin-attention-ink">
              {t.tndReviewUnsaved}
            </p>
          ) : loadFailed ? null : !currentStateKnown ? (
            <p className="text-admin-muted">
              {t.tndReviewRefreshRequired}
            </p>
          ) : (
            <p className="text-admin-muted">
              {t.tndReviewUnreviewed(saved.revision)}
            </p>
          )}
        </div>
        {!reviewed && !loading && !dirty && (
          <p>{t.tndReviewNoConversion} {t.tndReviewEditInvalidates}</p>
        )}
        {error && (
          <p
            className="flex items-start justify-between flex-wrap gap-2.5 bg-admin-error-bg p-[12px_16px] rounded-[6px] text-sm text-admin-error"
            role="alert"
          >
            {error}
          </p>
        )}
        {notice && (
          <p className="flex items-center gap-2.5 bg-admin-success-bg p-[12px_16px] rounded-[6px] text-sm text-admin-on" role="status">
            {notice}
          </p>
        )}
        {(staleRevision === saved.revision || (review && !currentStateKnown)) && (
          <ConfirmButton
            type="button"
            variant="outline"
            disabled={saving}
            action={t.reloadSaved} consequence={t.confirmReloadSaved} onConfirm={reload}
          >
            {t.reloadSaved}
          </ConfirmButton>
        )}
        {!reviewed && !dirty && !loading && <ConfirmButton variant="outline" className="min-h-11 h-auto max-w-full whitespace-normal"
          type="button"
          action={t.tndReviewButton} destructive={false}
          consequence={t.tndReviewUnreviewed(saved.revision) + " " + t.tndReviewConfirm}
          onConfirm={confirmReview}
          disabled={
            loading || savingReview || saving || dirty || saved.revision < 1 ||
            !currentStateKnown
          }
        >
          {savingReview ? t.tndReviewSaving : t.tndReviewButton}
        </ConfirmButton>}
      </div>
    </section>
  );
}
