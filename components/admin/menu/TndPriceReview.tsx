"use client";

import { Button } from "@/components/ui/button";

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
    if (!operationalReads || loading || savingReview || saving || dirty) return;
    const read = () => refreshReview(true);
    operationalReads.add(read);
    return () => { operationalReads.delete(read); };
  }, [operationalReads, loading, savingReview, saving, dirty, refreshReview]);

  const reviewed = Boolean(
    !dirty &&
      review &&
      review.revision === saved.revision &&
      review.reviewedRevision === saved.revision &&
      review.reviewedAt !== null && Number.isSafeInteger(review.reviewedAt) && review.reviewedAt > 0,
  );
  const currentStateKnown = Boolean(review && review.revision === saved.revision);

  async function confirmReview() {
    if (!window.confirm(t.tndReviewConfirm)) return;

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
      className="grid grid-cols-[minmax(200px,0.75fr)_minmax(0,1.25fr)] gap-9 p-[28px_0] border-b border-admin-line items-start [@media(max-width:900px)]:gap-6 [@media(max-width:900px)]:grid-cols-[minmax(170px,0.6fr)_minmax(0,1fr)] [@media(max-width:640px)]:block [@media(max-width:640px)]:p-[24px_0]"
      aria-labelledby="tnd-price-review-title"
    >
      <div>
        <h2
          className="text-[1rem] font-medium leading-[1.4] m-[15px_0_8px] [@media(max-width:640px)]:mt-0"
          id="tnd-price-review-title"
        >
          {t.tndReviewTitle}
        </h2>
        <p className="text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70 [@media(max-width:640px)]:max-w-none [@media(max-width:640px)]:mb-5">
          {t.tndReviewExplanation}
        </p>
      </div>
      <div>
        {loading ? (
          <p
            className="text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70 [@media(max-width:640px)]:max-w-none [@media(max-width:640px)]:mb-5"
            role="status"
          >
            {t.tndReviewLoading}
          </p>
        ) : reviewed ? (
          <p
            className="text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70 [@media(max-width:640px)]:max-w-none [@media(max-width:640px)]:mb-5"
            role="status"
          >
            {t.tndReviewReviewed(saved.revision)}
          </p>
        ) : dirty ? (
          <p
            className="text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70 [@media(max-width:640px)]:max-w-none [@media(max-width:640px)]:mb-5"
            role="status"
          >
            {t.tndReviewUnsaved}
          </p>
        ) : !currentStateKnown ? (
          <p
            className="text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70 [@media(max-width:640px)]:max-w-none [@media(max-width:640px)]:mb-5"
            role="status"
          >
            {t.tndReviewRefreshRequired}
          </p>
        ) : (
          <p
            className="text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70 [@media(max-width:640px)]:max-w-none [@media(max-width:640px)]:mb-5"
            role="status"
          >
            {t.tndReviewUnreviewed(saved.revision)}
          </p>
        )}
        <p className="text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70 [@media(max-width:640px)]:max-w-none [@media(max-width:640px)]:mb-5">
          {t.tndReviewNoConversion}
        </p>
        <p className="text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70 [@media(max-width:640px)]:max-w-none [@media(max-width:640px)]:mb-5">
          {t.tndReviewEditInvalidates}
        </p>
        {error && (
          <p
            className="flex items-start justify-between flex-wrap gap-2.5 bg-admin-error-bg p-[12px_16px] rounded-[6px] text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70"
            role="alert"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            className="flex items-center gap-2.5 bg-admin-success-bg p-[12px_16px] rounded-[6px] text-[0.8125rem] text-admin-muted leading-[1.7] m-0 max-w-70"
            role="status"
          >
            {notice}
          </p>
        )}
        {(staleRevision === saved.revision || (review && !currentStateKnown)) && (
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => {
              if (window.confirm(t.confirmReloadSaved)) void reload();
            }}
          >
            {t.reloadSaved}
          </Button>
        )}
        <Button variant="unstyled"
          type="button"
          className="border border-admin-control rounded-[6px] min-h-9.5 inline-flex items-center justify-center gap-2 p-[8px_14px] text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] text-admin-ink bg-admin-surface hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink [@media(max-width:640px)]:min-h-11"
          onClick={() => void confirmReview()}
          disabled={
            loading || savingReview || saving || dirty || saved.revision < 1 ||
            !currentStateKnown || reviewed
          }
        >
          {savingReview ? t.tndReviewSaving : t.tndReviewButton}
        </Button>
      </div>
    </section>
  );
}
