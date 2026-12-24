"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import QRCode from "qrcode";
import { useAdminCopy } from "../admin/i18n/admin-copy";

export type TableRow = {
  id: string;
  label: string;
  isActive: boolean;
  qrStatus: "active" | "inactive" | "deleted";
  qrVersion: number;
};

type SelectedQr = {
  version: number;
  tableId: string;
  url: string;
  recovered: boolean;
};

type PendingRotation = {
  tableId: string;
  expectedVersion: number;
  rotationId: string;
};

const PENDING_ROTATION_KEY = "thehood:table-qr-pending-rotation:v1";

export function useTableManagement() {
  const { t } = useAdminCopy();
  const tableRevision = useRef(0);
  const recoveringTable = useRef<TableRow | null>(null);
  const rotating = useRef<PendingRotation | null>(null);
  const [tables, setTables] = useState<TableRow[]>([]);
  // Keep only unsaved input. Background snapshots supply all other labels.
  const [draftLabels, setDraftLabels] = useState<Record<string, string>>({});
  function editLabel(table: TableRow, value: string) {
    setDraftLabels(current => {
      const next = { ...current };
      if (value === table.label) delete next[table.id];
      else next[table.id] = value;
      return next;
    });
  }
  function applyTables(rows: TableRow[]) {
    const stillActive = (id: string, version: number) =>
      rows.find(row => row.id === id && row.isActive && row.qrStatus === "active" && row.qrVersion === version);
    const recovery = recoveringTable.current;
    if (recovery && !stillActive(recovery.id, recovery.qrVersion)) recoveringTable.current = null;
    const rotation = rotating.current;
    if (rotation) {
      const row = rows.find(entry => entry.id === rotation.tableId);
      const source = row?.qrVersion === rotation.expectedVersion &&
        (row.qrStatus === "deleted" || (row.qrStatus === "active" && row.isActive));
      if (!source && !stillActive(rotation.tableId, rotation.expectedVersion + 1)) rotating.current = null;
    }
    setSelectedQr(qr => qr && stillActive(qr.tableId, qr.version) ? qr : null);
    setTables(rows);
    setDraftLabels(current => Object.fromEntries(
      rows.filter(row => current[row.id] !== undefined && current[row.id] !== row.label)
        .map(row => [row.id, current[row.id]]),
    ));
  }
  const [newLabel, setNewLabel] = useState("");
  const [selection, setSelectedQr] = useState<SelectedQr | null>(null);
  // Keep only the credential in state. Even a request that finishes after a
  // rename must render the committed label, never a draft or captured value.
  const selectedRow = selection && tables.find(row => row.id === selection.tableId &&
    row.isActive && row.qrStatus === "active" && row.qrVersion === selection.version);
  const selectedQr = selectedRow && selection ? { ...selection, label: selectedRow.label } : null;
  const [qrDrawerOpen, setQrDrawerOpen] = useState(false);
  const [pendingRotation, setPendingRotation] = useState<PendingRotation | null>(null);
  const [qrSvg, setQrSvg] = useState<{ url: string; svg: string } | null>(null);
  const [recoveryKey, setRecoveryKey] = useState<
    "qrPendingRecovery" | "qrRotationOutdated" | "qrGeneratedNotice" |
    "qrDeletedNotice" | "qrRecoveredNotice" | "qrRetryRecovery" | null
  >(null);
  const recoveryMessage = recoveryKey ? t[recoveryKey] : "";
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const canCreate = !loading && !loadFailed && !saving && Boolean(newLabel.trim());

  function retryLoad() {
    if (saving || loading) return;
    setLoading(true);
    setLoadFailed(false);
    setLoadAttempt((attempt) => attempt + 1);
  }

  useEffect(() => {
    let active = true;
    const revision = tableRevision.current;
    fetch("/api/admin/tables", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error("Table list unavailable");
        return data.tables as TableRow[];
      })
      .then((data) => {
        if (!active || revision !== tableRevision.current) return;
        setLoadFailed(false);
        applyTables(data);
        try {
          const stored = localStorage.getItem(PENDING_ROTATION_KEY);
          const pending = stored ? JSON.parse(stored) as PendingRotation : null;
          const table = pending && data.find((entry) => entry.id === pending.tableId);
          if (
            pending && table && table.qrStatus === "active" &&
            typeof pending.rotationId === "string" &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(pending.rotationId) &&
            Number.isSafeInteger(pending.expectedVersion) && pending.expectedVersion >= 1 &&
            (table.qrVersion === pending.expectedVersion || table.qrVersion === pending.expectedVersion + 1)
          ) {
            setPendingRotation(pending);
            setRecoveryKey("qrPendingRecovery");
          } else if (pending) {
            localStorage.removeItem(PENDING_ROTATION_KEY);
            setRecoveryKey("qrRotationOutdated");
          }
        } catch {
          try { localStorage.removeItem(PENDING_ROTATION_KEY); } catch {}
        }
      })
      .catch(() => {
        if (active && revision === tableRevision.current) setLoadFailed(true);
      })
      .finally(() => {
        if (!active) return;
        // Re-read sibling changes without replacing a newer local write.
        if (revision !== tableRevision.current) setLoadAttempt(value => value + 1);
        else setLoading(false);
      });
    return () => { active = false; };
  }, [loadAttempt]);

  const selectedUrl = selectedQr?.url;
  useEffect(() => {
    let active = true;
    if (!selectedUrl) return;
    QRCode.toString(selectedUrl, {
      type: "svg",
      errorCorrectionLevel: "H",
      margin: 4,
      width: 320,
      color: { dark: "#252b20", light: "#ffffff" },
    })
      .then((svg) => { if (active) setQrSvg({ url: selectedUrl, svg }); })
      .catch(() => { if (active) setError(t.tableRequestError); });
    return () => { active = false; };
  }, [selectedUrl, t.tableRequestError]);

  // A sibling tab starts a rotation before its request, then removes its
  // marker after confirmation. Never keep the retired URL available to copy.
  useEffect(() => {
    function changed(event: StorageEvent) {
      if (event.key !== PENDING_ROTATION_KEY) return;
      if (!event.newValue) setLoadAttempt(value => value + 1);
      const marker = event.newValue ?? event.oldValue;
      let pending;
      try { pending = marker && JSON.parse(marker); } catch { return; }
      if (!pending || pending.tableId === recoveringTable.current?.id) recoveringTable.current = null;
      if (rotating.current && pending?.tableId === rotating.current.tableId &&
          pending.rotationId !== rotating.current.rotationId) rotating.current = null;
      if (!selection || pending?.tableId !== selection.tableId) return;
      setQrDrawerOpen(false);
      setSelectedQr(null);
      setRecoveryKey("qrRotationOutdated");
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [selection]);

  async function parseResponse(response: Response) {
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 409) throw new Error(t.duplicateTableLabel);
      throw new Error(data.error || t.tableRequestError);
    }
    return data;
  }

  async function createTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canCreate) return;
    setSaving(true);
    setError("");
    try {
      const data = await parseResponse(await fetch("/api/admin/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: newLabel }),
      }));
      tableRevision.current++;
      setTables((current) => current.some(row => row.id === data.table.id) ? current : [...current, data.table].sort((a, b) => a.label.localeCompare(b.label)));
      setSelectedQr({ tableId: data.table.id, url: data.url, version: data.table.qrVersion, recovered: false });
      setRecoveryKey("qrGeneratedNotice");
      setNewLabel("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.tableRequestError);
    } finally { setSaving(false); }
  }

  async function updateTable(table: TableRow, changes: { label?: string; isActive?: boolean }) {
    setSaving(true);
    setError("");
    try {
      const data = await parseResponse(await fetch(`/api/admin/tables/${encodeURIComponent(table.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      }));
      const updated: TableRow = {
        ...table,
        ...changes,
        qrStatus: data.qrStatus ?? table.qrStatus,
        isActive: data.isActive ?? table.isActive,
        label: changes.label?.trim().replace(/\s+/g, " ") ?? table.label,
      };
      tableRevision.current++;
      setTables((current) => current.map((entry) => entry.id === table.id ? updated : entry)
        .sort((a, b) => a.label.localeCompare(b.label)));
      if (changes.label !== undefined) setDraftLabels(current => {
        if (current[table.id] !== changes.label) return current;
        const next = { ...current };
        delete next[table.id];
        return next;
      });
      if (updated.qrStatus !== "active") {
        setSelectedQr((current) => current?.tableId === table.id ? null : current);
        if (updated.qrStatus === "inactive") {
          setPendingRotation(null);
          try { localStorage.removeItem(PENDING_ROTATION_KEY); } catch {}
        }
      }
      return updated;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.tableRequestError);
      return null;
    } finally { setSaving(false); }
  }

  async function deleteQr(table: TableRow) {
    if (table.qrStatus !== "inactive" || !window.confirm(t.deleteTableQrWarning)) return;
    setSaving(true);
    setError("");
    try {
      const data = await parseResponse(await fetch(`/api/admin/tables/${encodeURIComponent(table.id)}`, { method: "DELETE" }));
      tableRevision.current++;
      setTables((current) => current.map((entry) => entry.id === table.id
        ? { ...entry, qrStatus: data.qrStatus, isActive: false, qrVersion: entry.qrVersion + 1 }
        : entry));
      setSelectedQr((current) => current?.tableId === table.id ? null : current);
      setPendingRotation((current) => current?.tableId === table.id ? null : current);
      try { localStorage.removeItem(PENDING_ROTATION_KEY); } catch {}
      setRecoveryKey("qrDeletedNotice");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.tableRequestError);
    } finally { setSaving(false); }
  }

  async function submitRotation(pending: PendingRotation) {
    const table = tables.find((entry) => entry.id === pending.tableId);
    if (!table || (table.qrStatus !== "active" && table.qrStatus !== "inactive" && table.qrStatus !== "deleted")) return;
    setSaving(true);
    setError("");
    setSelectedQr(null);
    rotating.current = pending;
    function finishRotation() {
      setPendingRotation(current => current?.rotationId === pending.rotationId ? null : current);
      try {
        const saved = localStorage.getItem(PENDING_ROTATION_KEY);
        if (saved && JSON.parse(saved).rotationId === pending.rotationId) localStorage.removeItem(PENDING_ROTATION_KEY);
      } catch { /* A subsequent reload revalidates any retained marker. */ }
    }
    try {
      const response = await fetch(`/api/admin/tables/${encodeURIComponent(table.id)}/rotate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rotationId: pending.rotationId, expectedVersion: pending.expectedVersion }),
      });
      if (rotating.current !== pending) return;
      if (response.status === 409) {
        const latest = await fetch("/api/admin/tables", { cache: "no-store" });
        if (latest.ok) {
          const refreshed = await latest.json();
          if (rotating.current !== pending) return;
          tableRevision.current++;
          applyTables(refreshed.tables);
        }
        finishRotation();
        setRecoveryKey("qrRotationOutdated");
        return;
      }
      const data = await parseResponse(response);
      if (rotating.current !== pending || data.qrVersion !== pending.expectedVersion + 1) {
        setRecoveryKey("qrRotationOutdated");
        return;
      }
      tableRevision.current++;
      setTables((current) => current.map((entry) => entry.id === table.id
        ? { ...entry, qrStatus: "active", isActive: true, qrVersion: data.qrVersion }
        : entry));
      setSelectedQr({ tableId: table.id, url: data.url, version: data.qrVersion, recovered: data.recovered });
      setQrDrawerOpen(true);
      setRecoveryKey(data.recovered ? "qrRecoveredNotice" : "qrGeneratedNotice");
      finishRotation();
    } catch (cause) {
      if (rotating.current !== pending) return;
      setError(cause instanceof Error ? cause.message : t.tableRequestError);
      setRecoveryKey("qrRetryRecovery");
    } finally {
      if (rotating.current !== pending) {
        finishRotation();
        setRecoveryKey("qrRotationOutdated");
      }
      rotating.current = null;
      setSaving(false);
    }
  }

  async function rotateQr(table: TableRow) {
    if (table.qrStatus !== "active" || !window.confirm(t.rotateTableWarning)) return;
    const pending = { tableId: table.id, expectedVersion: table.qrVersion, rotationId: crypto.randomUUID() };
    try { localStorage.setItem(PENDING_ROTATION_KEY, JSON.stringify(pending)); }
    catch { setError(t.qrRecoveryStorageError); return; }
    setPendingRotation(pending);
    setRecoveryKey("qrPendingRecovery");
    await submitRotation(pending);
  }

  async function activateTable(table: TableRow) {
    if (table.qrStatus !== "inactive" || !window.confirm(t.activateTableQrWarning)) return;
    const updated = await updateTable(table, { isActive: true });
    if (!updated) return;
    const pending = { tableId: table.id, expectedVersion: updated.qrVersion, rotationId: crypto.randomUUID() };
    try { localStorage.setItem(PENDING_ROTATION_KEY, JSON.stringify(pending)); }
    catch { setError(t.qrRecoveryStorageError); return; }
    setPendingRotation(pending);
    setRecoveryKey("qrPendingRecovery");
    await submitRotation(pending);
  }

  async function generateQr(table: TableRow) {
    if (table.qrStatus !== "deleted") return;
    const pending = { tableId: table.id, expectedVersion: table.qrVersion, rotationId: crypto.randomUUID() };
    try { localStorage.setItem(PENDING_ROTATION_KEY, JSON.stringify(pending)); }
    catch { setError(t.qrRecoveryStorageError); return; }
    setPendingRotation(pending);
    setRecoveryKey("qrPendingRecovery");
    await submitRotation(pending);
  }

  async function recoverLatestQr(table: TableRow) {
    if (table.qrStatus !== "active") return;
    recoveringTable.current = table;
    setSaving(true);
    setError("");
    setSelectedQr(null);
    try {
      const data = await parseResponse(await fetch(`/api/admin/tables/${encodeURIComponent(table.id)}/recover`, { cache: "no-store" }));
      if (recoveringTable.current !== table) return;
      if (data.qrVersion !== table.qrVersion) throw new Error(t.qrRotationOutdated);
      setSelectedQr({ tableId: table.id, url: data.url, version: data.qrVersion, recovered: true });
      setQrDrawerOpen(true);
      setRecoveryKey("qrRecoveredNotice");
    } catch (cause) {
      if (recoveringTable.current !== table) return;
      setError(cause instanceof Error ? cause.message : t.tableRequestError);
    } finally {
      recoveringTable.current = null;
      setSaving(false);
    }
  }

  const currentQrSvg = selectedQr && qrSvg?.url === selectedQr.url ? qrSvg.svg : "";
  return {
    tables, draftLabels, editLabel, newLabel, setNewLabel, selectedQr, qrDrawerOpen: qrDrawerOpen && !!selectedQr, setQrDrawerOpen, pendingRotation,
    recoveryMessage, loading, loadFailed, retryLoad, saving, error, currentQrSvg, canCreate, createTable, updateTable,
    deleteQr, submitRotation, rotateQr, activateTable, generateQr, recoverLatestQr,
  };
}
