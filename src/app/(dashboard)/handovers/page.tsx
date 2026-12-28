"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Label } from "@/components/ui/Input";
import { SearchSelect, type SearchOption } from "@/components/ui/SearchSelect";
import { JalaliDatePicker } from "@/components/ui/JalaliDatePicker";
import { PageSkeleton, PageError } from "@/components/ui/LoadState";
import { EmptyState } from "@/components/ui/EmptyState";
import { apiJson, errorMessage } from "@/lib/api";
import { toFaDigits } from "@/lib/utils";
import { formatJalali, formatJalaliShort } from "@/lib/jalali";
import { useRole } from "@/hooks/useRole";
import {
  HANDOVER_TEMPLATE, emptyHandoverItems, diffHandoverItems, STATUS_LABELS,
  type HandoverItem, type HandoverItemStatus,
} from "@/lib/handover";
import {
  clearHandoverDraft, handoverDraftKey, isHandoverDraftMeaningful,
  readHandoverDraft, saveHandoverDraft, type HandoverDraft,
} from "@/lib/handoverDraft";

type Kind = "TENANT" | "BUYER" | "RETURN";
const KIND_LABELS: Record<Kind, string> = { TENANT: "تحویل به مستاجر", BUYER: "تحویل به خریدار", RETURN: "تخلیه و تحویل برگشتی" };

interface HandoverRow {
  id: string; kind: Kind; parentId: string | null; advisorId: string;
  customerId: string | null; propertyId: string | null; address: string | null;
  delivererName: string; delivererPhone: string | null;
  receiverName: string; receiverPhone: string | null;
  items: HandoverItem[]; delivererSignature: string | null; receiverSignature: string | null; advisorSignature: string | null;
  notes: string | null; handedAt: string; createdAt: string;
  advisor: { id: string; name: string };
  customer: { id: string; name: string; phone: string } | null;
  property: { id: string; title: string; code: string | null; address: string | null; region: string } | null;
  parent?: { id: string; items: HandoverItem[]; receiverName: string; handedAt: string } | null;
  returns?: { id: string; createdAt: string }[];
}

function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.7));
    };
    img.onerror = reject;
    img.src = url;
  });
}

function SignaturePad({ value, onChange, label }: { value: string | null; onChange: (v: string | null) => void; label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (value) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.src = value;
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  function pos(e: React.PointerEvent) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * canvas.width, y: ((e.clientY - rect.top) / rect.height) * canvas.height };
  }
  return (
    <div>
      <Label>{label}</Label>
      <canvas
        ref={canvasRef} width={600} height={260}
        className="handover-signature h-40 w-full touch-none rounded-xl border border-[var(--line)] bg-white sm:h-44"
        onPointerDown={(e) => { drawing.current = true; const ctx = canvasRef.current!.getContext("2d")!; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); }}
        onPointerMove={(e) => { if (!drawing.current) return; const ctx = canvasRef.current!.getContext("2d")!; ctx.strokeStyle = "#111"; ctx.lineWidth = 3; ctx.lineCap = "round"; const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); }}
        onPointerUp={() => { drawing.current = false; onChange(canvasRef.current!.toDataURL("image/png")); }}
        onPointerLeave={() => { drawing.current = false; }}
      />
      <button type="button" className="mt-2 inline-flex min-h-11 items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-[13px] font-bold text-red-700 pressable" onClick={() => {
        const canvas = canvasRef.current!;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        onChange(null);
      }}>✕ پاک کردن امضا</button>
    </div>
  );
}

const STATUS_BTNS: { value: Exclude<HandoverItemStatus, null>; label: string; cls: string }[] = [
  { value: "OK", label: "سالم ✓", cls: "bg-emerald-600 text-white" },
  { value: "DEFECTIVE", label: "معیوب ✕", cls: "bg-red-600 text-white" },
  { value: "MISSING", label: "ندارد —", cls: "bg-neutral-500 text-white" },
];

export default function HandoversPage() {
  const { isOwner } = useRole();
  const [rows, setRows] = useState<HandoverRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionOk, setActionOk] = useState("");
  const [view, setView] = useState<"list" | "form" | "detail">("list");
  const [detail, setDetail] = useState<HandoverRow | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [parentId, setParentId] = useState<string | null>(null);
  const [parentItems, setParentItems] = useState<HandoverItem[] | null>(null);
  const [kind, setKind] = useState<Kind>("TENANT");
  const [customerId, setCustomerId] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [address, setAddress] = useState("");
  const [delivererName, setDelivererName] = useState("");
  const [delivererPhone, setDelivererPhone] = useState("");
  const [receiverName, setReceiverName] = useState("");
  const [receiverPhone, setReceiverPhone] = useState("");
  const [items, setItems] = useState<HandoverItem[]>(emptyHandoverItems());
  const [delivererSignature, setDelivererSignature] = useState<string | null>(null);
  const [receiverSignature, setReceiverSignature] = useState<string | null>(null);
  // امضای ثابت مشاور: یک بار ثبت می‌شود و در هر کارت تحویل خودکار می‌آید
  const [myName, setMyName] = useState("");
  const [myId, setMyId] = useState("");
  const [pendingDraft, setPendingDraft] = useState<HandoverDraft | null>(null);
  const [draftNotice, setDraftNotice] = useState("");
  const [mySignature, setMySignature] = useState<string | null>(null);
  const [advisorSignature, setAdvisorSignature] = useState<string | null>(null);
  const [advisorManual, setAdvisorManual] = useState(false);
  const [sigBusy, setSigBusy] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [custSearch, setCustSearch] = useState("");
  const [propSearch, setPropSearch] = useState("");
  const [customerOptions, setCustomerOptions] = useState<SearchOption[]>([]);
  const [propertyOptions, setPropertyOptions] = useState<SearchOption[]>([]);
  const [dealSearch, setDealSearch] = useState("");
  // جستجوی فهرست: مالک (تحویل‌دهنده)، مستاجر (تحویل‌گیرنده)، بازه تاریخ تحویل
  const [ownerQ, setOwnerQ] = useState("");
  const [tenantQ, setTenantQ] = useState("");
  const [fromDate, setFromDate] = useState<string | null>(null);
  const [toDate, setToDate] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const hasSearch = Boolean(ownerQ.trim() || tenantQ.trim() || fromDate || toDate);
  const [dealId, setDealId] = useState("");
  interface DealOption { id: string; customerId: string; propertyId: string; sellerName: string; sellerPhone: string | null; buyerName: string; buyerPhone: string | null; propertyTitle: string; propertyCode: string | null; address: string | null; dealType: string }
  const [dealOptions, setDealOptions] = useState<DealOption[]>([]);
  const sheetRef = useRef<HTMLDivElement>(null);
  const appendixRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (ownerQ.trim()) params.set("owner", ownerQ.trim());
    if (tenantQ.trim()) params.set("tenant", tenantQ.trim());
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    setSearching(true);
    try {
      setRows(await apiJson<HandoverRow[]>(`/api/handovers?${params.toString()}`));
      setLoadError("");
    } catch (e) { setLoadError(errorMessage(e)); }
    setSearching(false);
    setLoading(false);
  }, [ownerQ, tenantQ, fromDate, toDate]);
  useEffect(() => {
    const t = setTimeout(() => { load(); }, 350);
    return () => clearTimeout(t);
  }, [load]);
  function clearSearch() { setOwnerQ(""); setTenantQ(""); setFromDate(null); setToDate(null); }
  useEffect(() => {
    apiJson<{ userId: string; name: string; signature: string | null }>("/api/handovers/my-signature")
      .then((d) => {
        setMyName(d.name); setMySignature(d.signature); setMyId(d.userId);
        // پیش‌نویس ناتمام همین مشاور روی همین گوشی؟ ادامه‌اش پیشنهاد می‌شود
        const draft = readHandoverDraft(window.localStorage, handoverDraftKey(d.userId));
        if (draft && isHandoverDraftMeaningful(draft)) setPendingDraft(draft);
      })
      .catch(() => { /* امضای ثابت اختیاری است */ });
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ limit: "50", category: "customers" });
        if (custSearch.trim()) params.set("search", custSearch.trim());
        const d = await apiJson<{ customers?: { id: string; name: string; phone?: string }[] } | { id: string; name: string; phone?: string }[]>(`/api/customers?${params.toString()}`);
        const cs = Array.isArray(d) ? d : d.customers ?? [];
        setCustomerOptions(cs.map((c) => ({ id: c.id, label: c.name, sub: c.phone ? toFaDigits(c.phone) : undefined })));
      } catch { /* جستجو اختیاری است */ }
    }, 300);
    return () => clearTimeout(t);
  }, [custSearch]);
  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ limit: "50", category: "customers" });
        if (propSearch.trim()) params.set("search", propSearch.trim());
        const d = await apiJson<{ properties?: { id: string; title: string; code?: string | null; region?: string; address?: string | null }[] } | { id: string; title: string; code?: string | null; region?: string; address?: string | null }[]>(`/api/properties?${params.toString()}`);
        const ps = Array.isArray(d) ? d : d.properties ?? [];
        setPropertyOptions(ps.map((p) => ({ id: p.id, label: `${p.code ? toFaDigits(p.code) + " — " : ""}${p.title}`, sub: p.address || p.region })));
      } catch { /* جستجو اختیاری است */ }
    }, 300);
    return () => clearTimeout(t);
  }, [propSearch]);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (dealSearch.trim()) params.set("search", dealSearch.trim());
        setDealOptions(await apiJson<DealOption[]>(`/api/handovers/deals?${params.toString()}`));
      } catch { /* انتخاب معامله اختیاری است */ }
    }, 300);
    return () => clearTimeout(t);
  }, [dealSearch]);

  // ذخیرهٔ خودکار پیش‌نویس روی گوشی — هر تغییری در فرم، با مکث کوتاه ذخیره می‌شود
  useEffect(() => {
    if (view !== "form" || !myId) return;
    const draft: HandoverDraft = {
      savedAt: Date.now(), editingId, parentId, parentItems, kind, dealId,
      customerId, propertyId, address, delivererName, delivererPhone,
      receiverName, receiverPhone, items, delivererSignature, receiverSignature,
      advisorSignature, advisorManual, notes,
    };
    if (!isHandoverDraftMeaningful(draft)) return;
    const t = setTimeout(() => {
      const result = saveHandoverDraft(window.localStorage, handoverDraftKey(myId), draft);
      if (result === "no-photos") setDraftNotice("پیش‌نویس روی گوشی ذخیره شد، ولی حافظهٔ گوشی برای عکس‌ها جا نداشت؛ عکس‌ها را بعد از ثبت نهایی دوباره اضافه کنید");
      else if (result === "no-photos-signatures") setDraftNotice("پیش‌نویس روی گوشی ذخیره شد، ولی حافظهٔ گوشی برای عکس‌ها و امضاها جا نداشت؛ آن‌ها را در پایان دوباره بگیرید");
      else if (result === "failed") setDraftNotice("ذخیرهٔ پیش‌نویس روی گوشی ممکن نشد؛ فرم را تا ثبت نهایی نبندید");
    }, 800);
    return () => clearTimeout(t);
  }, [view, myId, editingId, parentId, parentItems, kind, dealId, customerId, propertyId, address,
    delivererName, delivererPhone, receiverName, receiverPhone, items, delivererSignature,
    receiverSignature, advisorSignature, advisorManual, notes]);

  function restoreDraft(d: HandoverDraft) {
    setEditingId(d.editingId); setParentId(d.parentId); setParentItems(d.parentItems);
    setKind(d.kind); setDealId(d.dealId); setCustomerId(d.customerId); setPropertyId(d.propertyId);
    setAddress(d.address); setDelivererName(d.delivererName); setDelivererPhone(d.delivererPhone);
    setReceiverName(d.receiverName); setReceiverPhone(d.receiverPhone); setItems(d.items);
    setDelivererSignature(d.delivererSignature); setReceiverSignature(d.receiverSignature);
    setAdvisorSignature(d.advisorSignature ?? mySignature); setAdvisorManual(d.advisorManual);
    setNotes(d.notes); setPendingDraft(null);
    setDraftNotice(d.photosDropped
      ? "پیش‌نویس قبلی برگشت؛ عکس‌ها به‌خاطر پر بودن حافظهٔ گوشی ذخیره نشده بودند و باید دوباره گرفته شوند"
      : "پیش‌نویس قبلی برگشت؛ از همان‌جا ادامه بدهید");
    setView("form");
  }
  function deleteDraft() {
    if (myId) clearHandoverDraft(window.localStorage, handoverDraftKey(myId));
    setPendingDraft(null); setDraftNotice("");
  }

  function resetForm() {
    setEditingId(null); setParentId(null); setParentItems(null); setKind("TENANT");
    setCustomerId(""); setPropertyId(""); setAddress(""); setDealId("");
    setDelivererName(""); setDelivererPhone(""); setReceiverName(""); setReceiverPhone("");
    setItems(emptyHandoverItems()); setDelivererSignature(null); setReceiverSignature(null); setNotes("");
    setAdvisorManual(false); setAdvisorSignature(mySignature);
  }
  function fillForm(r: HandoverRow) {
    setCustomerId(r.customerId ?? ""); setPropertyId(r.propertyId ?? ""); setAddress(r.address ?? "");
    setDelivererName(r.delivererName); setDelivererPhone(r.delivererPhone ?? "");
    setReceiverName(r.receiverName); setReceiverPhone(r.receiverPhone ?? "");
    setItems(r.items); setDelivererSignature(r.delivererSignature); setReceiverSignature(r.receiverSignature);
    setAdvisorManual(false); setAdvisorSignature(r.advisorSignature ?? mySignature);
    setNotes(r.notes ?? "");
  }
  async function openDetail(id: string) {
    try {
      setDetail(await apiJson<HandoverRow>(`/api/handovers/${id}`));
      setView("detail");
    } catch (e) { setActionError(errorMessage(e)); }
  }
  async function startReturn(r: HandoverRow) {
    try {
      const full = await apiJson<HandoverRow>(`/api/handovers/${r.id}`);
      resetForm();
      setKind("RETURN"); setParentId(full.id); setParentItems(full.items);
      setCustomerId(full.customerId ?? ""); setPropertyId(full.propertyId ?? ""); setAddress(full.address ?? "");
      setDelivererName(full.receiverName); setDelivererPhone(full.receiverPhone ?? "");
      setReceiverName(full.delivererName); setReceiverPhone(full.delivererPhone ?? "");
      setItems(full.items.map((i) => ({ ...i, status: null, note: "", photos: [] })));
      setView("form");
    } catch (e) { setActionError(errorMessage(e)); }
  }
  async function submit() {
    setSaving(true); setActionError("");
    const body = {
      kind, parentId, customerId: customerId || null, propertyId: propertyId || null,
      address: address || null, delivererName, delivererPhone: delivererPhone || null,
      receiverName, receiverPhone: receiverPhone || null, items,
      delivererSignature, receiverSignature, advisorSignature, notes: notes || null,
    };
    try {
      const saved = editingId
        ? await apiJson<HandoverRow>(`/api/handovers/${editingId}`, { method: "PATCH", body: JSON.stringify(body) })
        : await apiJson<HandoverRow>("/api/handovers", { method: "POST", body: JSON.stringify(body) });
      if (myId) clearHandoverDraft(window.localStorage, handoverDraftKey(myId));
      setPendingDraft(null); setDraftNotice("");
      setActionOk("صورتجلسه ثبت شد");
      await load();
      await openDetail(saved.id);
    } catch (e) { setActionError(errorMessage(e)); }
    setSaving(false);
  }

  async function saveMySignature(sig: string | null) {
    setSigBusy(true);
    try {
      const d = await apiJson<{ name: string; signature: string | null }>("/api/handovers/my-signature", {
        method: "PUT", body: JSON.stringify({ signature: sig }),
      });
      setMyName(d.name); setMySignature(d.signature); setAdvisorSignature(d.signature); setAdvisorManual(false);
      setActionOk(sig ? "امضای ثابت شما ذخیره شد؛ از این به بعد خودکار در کارت تحویل می‌آید" : "امضای ثابت شما حذف شد");
    } catch (e) { setActionError(errorMessage(e)); }
    setSigBusy(false);
  }

  // تصویر برگه: اول html-to-image (رندر واقعی مرورگر)، اگر خالی/سفید شد html2canvas-pro؛
  // خالی بودن با نمونه‌برداری از پیکسل‌ها چک می‌شود تا PDF سفید دست مشتری نرود.
  async function renderSheet(el: HTMLElement): Promise<HTMLCanvasElement> {
    const isBlank = (c: HTMLCanvasElement) => {
      if (!c.width || !c.height) return true;
      const ctx = c.getContext("2d");
      if (!ctx) return true;
      const { data } = ctx.getImageData(0, 0, c.width, c.height);
      let dark = 0;
      for (let i = 0; i < data.length; i += 4 * 97) {
        if (data[i] < 200 || data[i + 1] < 200 || data[i + 2] < 200) dark++;
      }
      return dark < 20;
    };
    // برگه عرض ثابت A4 (۷۹۴px) دارد و روی گوشی داخل قاب اسکرول‌دار بریده دیده می‌شود؛
    // برای PDF یک کپی کامل بیرون از قاب رندر می‌شود تا هیچ سمتی بریده نشود.
    const clone = el.cloneNode(true) as HTMLElement;
    clone.classList.add("handover-pdf-clone");
    document.body.appendChild(clone);
    try {
      try {
        const { toCanvas } = await import("html-to-image");
        const c = await toCanvas(clone, { pixelRatio: 2, backgroundColor: "#ffffff", cacheBust: true, width: 794, height: clone.scrollHeight });
        if (!isBlank(c)) return c;
      } catch { /* روش دوم */ }
      const { default: html2canvas } = await import("html2canvas-pro");
      const c = await html2canvas(clone, { scale: 2, backgroundColor: "#ffffff", width: 794, windowWidth: 900 });
      if (isBlank(c)) throw new Error("blank sheet");
      return c;
    } finally {
      clone.remove();
    }
  }

  async function buildPdf(): Promise<File | null> {
    if (!sheetRef.current || !detail) return null;
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    const page1 = await renderSheet(sheetRef.current);
    // مقیاس جا شدن کامل در یک صفحه A4: اگر برگه بلندتر از نسبت A4 بود، کوچک شود تا هیچ نوشته‌ای بریده نشود.
    const fit = Math.min(210 / page1.width, 297 / page1.height);
    const w = page1.width * fit;
    const h = page1.height * fit;
    pdf.addImage(page1.toDataURL("image/jpeg", 0.92), "JPEG", (210 - w) / 2, 0, w, h);
    if (appendixRef.current && appendixRef.current.childElementCount > 0) {
      const app = await renderSheet(appendixRef.current);
      const pageH = (297 / 210) * app.width;
      let y = 0;
      while (y < app.height) {
        const slice = document.createElement("canvas");
        slice.width = app.width; slice.height = Math.min(pageH, app.height - y);
        slice.getContext("2d")?.drawImage(app, 0, y, app.width, slice.height, 0, 0, app.width, slice.height);
        pdf.addPage();
        pdf.addImage(slice.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 210, (slice.height / app.width) * 210);
        y += pageH;
      }
    }
    const blob = pdf.output("blob");
    if (blob.size < 5000) throw new Error("empty pdf");
    const safeName = detail.receiverName.replace(/[\\/:*?"<>|]/g, " ").trim().replace(/\s+/g, "-");
    const fileName = `Saj-صورتجلسه-تحویل-${safeName}-${formatJalaliShort(detail.handedAt).replaceAll("/", "-")}.pdf`;
    return new File([blob], fileName, { type: "application/pdf" });
  }

  // دانلود فایل: لینک باید در صفحه باشد و آدرسش فوری لغو نشود، وگرنه فایرفاکس فایل خالی/خراب می‌دهد.
  function downloadFile(file: File) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function downloadPdf() {
    setPdfBusy(true);
    try {
      const file = await buildPdf();
      if (!file) return;
      downloadFile(file);
    } catch { setActionError("ساخت فایل PDF انجام نشد؛ یک بار دیگر تلاش کنید"); }
    setPdfBusy(false);
  }
  async function sharePdf() {
    setPdfBusy(true);
    try {
      const file = await buildPdf();
      if (!file || !detail) return;
      const text = `سلام ${detail.receiverName}، صورتجلسه ${KIND_LABELS[detail.kind]} ملک به پیوست ارسال می‌شود. — املاک ساج`;
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "صورتجلسه تحویل ملک", text });
      } else {
        downloadFile(file);
        setActionOk("فایل PDF دانلود شد؛ از واتساپ یا تلگرام برای مشتری بفرستید");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setActionError("ساخت یا ارسال فایل PDF انجام نشد؛ یک بار دیگر تلاش کنید");
    }
    setPdfBusy(false);
  }

  async function addPhoto(idx: number, e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const dataUrl = await compressPhoto(f);
    setItems((prev) => prev.map((i, j) => j === idx && i.photos.length < 2 ? { ...i, photos: [...i.photos, dataUrl] } : i));
  }

  const checked = items.filter((i) => i.status).length;
  const diffs = detail?.parent ? diffHandoverItems(detail.parent.items, detail.items) : [];
  const formDiffs = parentItems ? diffHandoverItems(parentItems, items) : [];
  const photoItems = detail ? detail.items.filter((i) => i.photos.length > 0) : [];

  return (
    <div>
      <Header
        title="کارت تحویل"
        subtitle="چک‌لیست تحویل ملک و صورتجلسه تخلیه"
        action={view === "list" ? <Button onClick={() => { resetForm(); setView("form"); }}>+ تحویل تازه</Button> : undefined}
      />
      <div className="mx-auto max-w-3xl space-y-3 p-4 sm:p-6">
        {actionError && <div className="rounded-xl bg-red-50 p-3 text-[13px] text-red-700">{actionError}</div>}
        {actionOk && <div className="success-pop rounded-xl bg-emerald-50 p-3 text-[13px] text-emerald-700">{actionOk}</div>}

        {view === "list" && pendingDraft && (
          <div className="rounded-xl bg-[var(--amber-soft)] p-3 text-[13px] text-[var(--amber)]">
            <div className="font-bold">پیش‌نویس ناتمام کارت تحویل دارید</div>
            <div className="mt-1">
              {KIND_LABELS[pendingDraft.kind]}
              {pendingDraft.receiverName ? ` — ${pendingDraft.receiverName}` : ""}
              {` · ${toFaDigits(String(pendingDraft.items.filter((i) => i.status).length))} از ${toFaDigits(String(pendingDraft.items.length))} قلم بررسی شده`}
            </div>
            <div className="mt-2 flex gap-2">
              <Button size="sm" onClick={() => restoreDraft(pendingDraft)}>ادامهٔ پیش‌نویس</Button>
              <Button size="sm" variant="outline" onClick={deleteDraft}>حذف پیش‌نویس</Button>
            </div>
          </div>
        )}

        {view === "list" && (
          <>
          <Card className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-[var(--ink)]">جستجو</h2>
              {hasSearch && <Button size="sm" variant="outline" onClick={clearSearch}>پاک کردن جستجو</Button>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>مالک / تحویل‌دهنده (نام یا موبایل)</Label><Input value={ownerQ} onChange={(e) => setOwnerQ(e.target.value)} placeholder="مثلاً رضایی یا ۰۹۱۷..." /></div>
              <div><Label>مستاجر / تحویل‌گیرنده (نام یا موبایل)</Label><Input value={tenantQ} onChange={(e) => setTenantQ(e.target.value)} placeholder="مثلاً کریمی یا ۰۹۱۷..." /></div>
              <div><Label>تاریخ تحویل از</Label><JalaliDatePicker value={fromDate} onChange={setFromDate} allowPast placeholder="از تاریخ..." /></div>
              <div><Label>تاریخ تحویل تا</Label><JalaliDatePicker value={toDate} onChange={setToDate} allowPast placeholder="تا تاریخ..." /></div>
            </div>
            <div className="text-[12px] text-[var(--ink-3)]">
              {searching ? "در حال جستجو..." : hasSearch ? `${toFaDigits(String(rows.length))} کارت پیدا شد` : isOwner ? "همه کارت‌های تحویل" : "فقط کارت‌های تحویل خودتان"}
            </div>
          </Card>
          {loading ? <PageSkeleton /> : loadError ? <PageError message={loadError} /> :
          rows.length === 0 ? <EmptyState><Card className="space-y-3 p-6 text-center text-[var(--ink-2)]">
            <div>{hasSearch ? "با این جستجو کارتی پیدا نشد" : "هنوز صورتجلسه تحویلی ثبت نشده"}</div>
            {hasSearch && <Button size="sm" variant="outline" onClick={clearSearch}>پاک کردن جستجو</Button>}
          </Card></EmptyState> : (
            rows.map((r) => {
              const ok = r.items.filter((i) => i.status === "OK").length;
              const bad = r.items.filter((i) => i.status === "DEFECTIVE").length;
              return (
                <Card key={r.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-[var(--ink)]">{KIND_LABELS[r.kind]} — {r.receiverName}</div>
                      <div className="mt-1 text-[12px] text-[var(--ink-3)]">
                        {formatJalali(r.handedAt)} · مشاور: {r.advisor.name}
                        {r.property ? ` · ${r.property.title}` : ""}{r.address ? ` · ${r.address}` : ""}
                      </div>
                      <div className="mt-1 text-[12px] text-[var(--ink-2)]">
                        تحویل‌دهنده (مالک): {r.delivererName}{r.delivererPhone ? <> — <bdi dir="ltr">{toFaDigits(r.delivererPhone)}</bdi></> : ""}
                        {r.receiverPhone ? <> · موبایل تحویل‌گیرنده: <bdi dir="ltr">{toFaDigits(r.receiverPhone)}</bdi></> : ""}
                      </div>
                      <div className="mt-1 text-[12px] text-[var(--ink-2)]">
                        سالم {toFaDigits(String(ok))} · معیوب {toFaDigits(String(bad))} از {toFaDigits(String(r.items.length))} قلم
                        {r.delivererSignature && r.receiverSignature ? " · امضاشده" : " · بدون امضای کامل"}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => openDetail(r.id)}>مشاهده صورتجلسه</Button>
                    {r.kind !== "RETURN" && <Button size="sm" variant="outline" onClick={() => startReturn(r)}>ثبت تخلیه و مقایسه</Button>}
                  </div>
                </Card>
              );
            })
          )}
          </>
        )}

        {view === "form" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-[var(--ink)]">{editingId ? "ویرایش صورتجلسه" : KIND_LABELS[kind]}</h2>
              <Button size="sm" variant="outline" onClick={() => setView("list")}>برگشت</Button>
            </div>
            {!parentId && !editingId && (
              <div className="flex gap-2">
                {(["TENANT", "BUYER"] as Kind[]).map((k) => (
                  <Button key={k} size="sm" variant={kind === k ? "primary" : "outline"} onClick={() => setKind(k)}>{KIND_LABELS[k]}</Button>
                ))}
              </div>
            )}
            <Card className="space-y-3 p-4">
              <SearchSelect label="قرارداد / معامله بسته‌شده (فروشنده و خریدار خودکار پر می‌شوند)" value={dealId}
                options={dealOptions.map((d) => ({ id: d.id, label: `${d.sellerName} ← ${d.buyerName}`, sub: `${d.propertyCode ? toFaDigits(d.propertyCode) + " — " : ""}${d.propertyTitle}` }))}
                placeholder="جستجوی معامله بسته‌شده..." onSearchChange={setDealSearch}
                onChange={(id) => {
                  setDealId(id);
                  const d = dealOptions.find((x) => x.id === id);
                  if (!d) return;
                  setDelivererName(d.sellerName); setDelivererPhone(d.sellerPhone ?? "");
                  setReceiverName(d.buyerName); setReceiverPhone(d.buyerPhone ?? "");
                  setCustomerId(d.customerId); setPropertyId(d.propertyId);
                  if (d.address) setAddress(d.address);
                  setKind(d.dealType === "RENT" ? "TENANT" : "BUYER");
                }} />
              <SearchSelect label="مشتری (از لیست CRM)" value={customerId} options={customerOptions} placeholder="جستجوی مشتری..." onSearchChange={setCustSearch}
                onChange={(id) => { setCustomerId(id); const o = customerOptions.find((c) => c.id === id); if (o && !receiverName) setReceiverName(o.label); }} />
              <SearchSelect label="ملک / فایل (از لیست CRM)" value={propertyId} options={propertyOptions} placeholder="جستجوی فایل..." onSearchChange={setPropSearch}
                onChange={(id) => { setPropertyId(id); const o = propertyOptions.find((p) => p.id === id); if (o?.sub && !address) setAddress(o.sub); }} />
              <div><Label>آدرس ملک (دستی هم می‌شود نوشت)</Label><Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="آدرس کامل ملک" /></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label>نام و نام خانوادگی تحویل‌دهنده *</Label><Input value={delivererName} onChange={(e) => setDelivererName(e.target.value)} /></div>
                <div><Label>موبایل تحویل‌دهنده</Label><Input value={delivererPhone} onChange={(e) => setDelivererPhone(e.target.value)} inputMode="tel" /></div>
                <div><Label>نام و نام خانوادگی تحویل‌گیرنده *</Label><Input value={receiverName} onChange={(e) => setReceiverName(e.target.value)} /></div>
                <div><Label>موبایل تحویل‌گیرنده</Label><Input value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} inputMode="tel" /></div>
              </div>
            </Card>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--ink-3)]">
              <span>{draftNotice || "پیش‌نویس این فرم خودکار روی همین گوشی ذخیره می‌شود؛ اگر صفحه بسته شود یا بیرون بیفتید، کارتان نمی‌پرد"}</span>
              <button type="button" className="underline" onClick={deleteDraft}>حذف پیش‌نویس</button>
            </div>
            <div className="text-[13px] text-[var(--ink-2)]">بررسی‌شده: {toFaDigits(String(checked))} از {toFaDigits(String(items.length))} قلم</div>
            {formDiffs.length > 0 && (
              <div className="rounded-xl bg-amber-50 p-3 text-[13px] text-amber-800">
                اختلاف با روز تحویل: {formDiffs.map((d) => `${d.name}: ${d.before ? STATUS_LABELS[d.before] : "—"} ← ${d.after ? STATUS_LABELS[d.after] : "—"}`).join(" · ")}
              </div>
            )}

            {HANDOVER_TEMPLATE.map((cat) => (
              <Card key={cat.category} className="p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="font-bold text-[var(--ink)]">{cat.category}</h3>
                  <Button size="sm" variant="outline" onClick={() => setItems(items.map((i) => i.category === cat.category ? { ...i, status: "OK" } : i))}>همه سالم ✓</Button>
                </div>
                <div className="divide-y divide-[var(--line)]">
                  {items.map((item, idx) => item.category !== cat.category ? null : (
                    <div key={idx} className="py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[14px] text-[var(--ink)]">{item.name}</div>
                          {item.hint && <div className="text-[11px] text-[var(--ink-3)]">{item.hint}</div>}
                          {parentItems && (() => { const b = parentItems.find((p) => p.name === item.name); return b?.status ? <div className="text-[11px] text-amber-700">روز تحویل: {STATUS_LABELS[b.status]}</div> : null; })()}
                        </div>
                        <div className="flex gap-1">
                          {STATUS_BTNS.map((b) => (
                            <button key={b.value} type="button"
                              className={`morph-state spring-press rounded-full px-3 py-1 text-[12px] font-medium ${item.status === b.value ? b.cls + " scale-105" : "bg-[var(--paper-2)] text-[var(--ink-2)]"}`}
                              onClick={() => setItems(items.map((i, j) => j === idx ? { ...i, status: i.status === b.value ? null : b.value } : i))}>
                              {b.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      {item.status && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <Input className="min-w-40 flex-1" placeholder="توضیح (اختیاری)" value={item.note}
                            onChange={(e) => setItems(items.map((i, j) => j === idx ? { ...i, note: e.target.value } : i))} />
                          {item.photos.map((p, pi) => (
                            <span key={pi} className="relative">
                              <img src={p} alt="" className="h-12 w-12 rounded-lg object-cover" />
                              <button type="button" aria-label="حذف عکس" className="absolute -top-1 -left-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[11px] text-white"
                                onClick={() => setItems(items.map((i, j) => j === idx ? { ...i, photos: i.photos.filter((_, k) => k !== pi) } : i))}>✕</button>
                            </span>
                          ))}
                          {item.photos.length < 2 && (
                            <>
                              <label className="cursor-pointer rounded-xl bg-[var(--sea)] px-3 py-2 text-[12px] font-medium text-white hover:bg-[#0F4A4A] pressable">
                                📷 دوربین — عکس {toFaDigits(String(item.photos.length + 1))} (اختیاری)
                                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => addPhoto(idx, e)} />
                              </label>
                              <label className="cursor-pointer rounded-xl bg-[var(--sea)] px-3 py-2 text-[12px] font-medium text-white hover:bg-[#0F4A4A] pressable">
                                🖼 گالری
                                <input type="file" accept="image/*" className="hidden" onChange={(e) => addPhoto(idx, e)} />
                              </label>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <AddCustomItem onAdd={(name) => setItems([...items, { category: cat.category, name, status: null, note: "", photos: [] }])} />
              </Card>
            ))}

            <Card className="space-y-3 p-4">
              <div><Label>توضیحات کلی</Label><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-[13px] text-[var(--ink-2)]">تحویل‌دهنده: <b>{delivererName || "—"}</b></div>
                  <SignaturePad label="امضای تحویل‌دهنده" value={delivererSignature} onChange={setDelivererSignature} />
                </div>
                <div>
                  <div className="mb-1 text-[13px] text-[var(--ink-2)]">تحویل‌گیرنده: <b>{receiverName || "—"}</b></div>
                  <SignaturePad label="امضای تحویل‌گیرنده" value={receiverSignature} onChange={setReceiverSignature} />
                </div>
              </div>
              <div className="rounded-xl border border-[var(--line)] p-3">
                <div className="mb-1 text-[13px] text-[var(--ink-2)]">مشاور: <b>{myName || "—"}</b></div>
                {!advisorManual && advisorSignature ? (
                  <div>
                    <img src={advisorSignature} alt="امضای مشاور" className="handover-signature h-20 w-full rounded-xl border border-[var(--line)] bg-white object-contain" />
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
                      <span className="text-emerald-700">امضای ثابت شما خودکار آمد؛ نیازی به امضای دوباره نیست</span>
                      <button type="button" className="inline-flex min-h-11 items-center rounded-xl bg-[var(--steel-soft)] border border-[var(--steel-line)] text-[var(--steel)] font-semibold hover:bg-[var(--steel-line)] px-3 py-2 pressable" onClick={() => { setAdvisorManual(true); setAdvisorSignature(null); }}>امضای دستی برای همین صورتجلسه</button>
                      <button type="button" className="inline-flex min-h-11 items-center rounded-xl bg-[var(--steel-soft)] border border-[var(--steel-line)] text-[var(--steel)] font-semibold hover:bg-[var(--steel-line)] px-3 py-2 pressable" disabled={sigBusy} onClick={() => { setAdvisorManual(true); setAdvisorSignature(null); }}>تغییر امضای ثابت</button>
                      <button type="button" className="inline-flex min-h-11 items-center rounded-xl border border-red-200 bg-red-50 px-3 py-2 font-bold text-red-700 pressable" disabled={sigBusy} onClick={() => saveMySignature(null)}>✕ حذف امضای ثابت</button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <SignaturePad label={mySignature ? "امضای مشاور (دستی)" : "امضای مشاور — یک بار بزنید، ثابت می‌ماند"} value={advisorSignature} onChange={setAdvisorSignature} />
                    <div className="mt-1 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" disabled={sigBusy || !advisorSignature} onClick={() => saveMySignature(advisorSignature)}>
                        {mySignature ? "ذخیره به‌عنوان امضای ثابت تازه" : "ذخیره به‌عنوان امضای ثابت من"}
                      </Button>
                      {mySignature && (
                        <Button size="sm" variant="outline" disabled={sigBusy} onClick={() => { setAdvisorManual(false); setAdvisorSignature(mySignature); }}>
                          برگشت به امضای ثابت
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <Button className="w-full" disabled={saving} onClick={submit}>{saving ? "در حال ثبت..." : "ثبت نهایی صورتجلسه"}</Button>
            </Card>
          </div>
        )}

        {view === "detail" && detail && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setView("list")}>برگشت</Button>
              <Button size="sm" onClick={sharePdf} disabled={pdfBusy}>{pdfBusy ? "در حال ساخت PDF..." : "ارسال PDF به مشتری"}</Button>
              <Button size="sm" variant="outline" onClick={downloadPdf} disabled={pdfBusy}>دانلود PDF</Button>
              <Button size="sm" variant="outline" onClick={() => { setEditingId(detail.id); setKind(detail.kind); setParentId(detail.parentId); setParentItems(detail.parent?.items ?? null); fillForm(detail); setView("form"); }}>ویرایش</Button>
              {detail.kind !== "RETURN" && <Button size="sm" variant="outline" onClick={() => startReturn(detail)}>ثبت تخلیه و مقایسه</Button>}
              {isOwner && <Button size="sm" variant="danger" onClick={async () => {
                if (!confirm("صورتجلسه حذف شود؟")) return;
                try { await apiJson(`/api/handovers/${detail.id}`, { method: "DELETE" }); await load(); setView("list"); }
                catch (e) { setActionError(errorMessage(e)); }
              }}>حذف</Button>}
            </div>
            {diffs.length > 0 && (
              <div className="rounded-xl bg-amber-50 p-3 text-[13px] text-amber-800">
                <b>اختلاف با صورتجلسه تحویل:</b> {diffs.map((d) => `${d.name}: ${d.before ? STATUS_LABELS[d.before] : "—"} ← ${d.after ? STATUS_LABELS[d.after] : "—"}`).join(" · ")}
              </div>
            )}
            {detail.parent && diffs.length === 0 && (
              <div className="success-pop rounded-xl bg-emerald-50 p-3 text-[13px] text-emerald-700">وضعیت همه اقلام با روز تحویل یکسان است.</div>
            )}

            {/* برگه صورتجلسه — صفحه اول PDF (یک صفحه A4) */}
            <div className="overflow-x-auto">
              <div ref={sheetRef} dir="rtl" className="handover-sheet relative mx-auto w-[794px] overflow-hidden bg-white p-6 text-neutral-900">
                {/* واترمارک لوگوی ساج مثل قراردادها — زیر متن، خوانایی را به‌هم نمی‌زند */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/saj-logo.png" alt="" aria-hidden="true" draggable={false} className="contract-watermark" />
                <div className="relative z-10">
                <div className="mb-3 flex items-center justify-between border-b-2 border-neutral-800 pb-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/saj-logo.png" alt="املاک ساج" className="h-10 w-auto object-contain" />
                  <div className="text-lg font-bold">صورتجلسه تحویل</div>
                  <div className="text-[12px]">تاریخ: {formatJalali(detail.handedAt)}</div>
                </div>
                <div className="mb-3 grid grid-cols-2 gap-2 text-[12px]">
                  <div>تحویل‌دهنده: <b>{detail.delivererName}</b>{detail.delivererPhone ? <> — <bdi dir="ltr">{toFaDigits(detail.delivererPhone)}</bdi></> : ""}</div>
                  <div>تحویل‌گیرنده: <b>{detail.receiverName}</b>{detail.receiverPhone ? <> — <bdi dir="ltr">{toFaDigits(detail.receiverPhone)}</bdi></> : ""}</div>
                  <div className="col-span-2">نشانی ملک: {detail.address || detail.property?.address || detail.property?.region || "—"}{detail.property ? ` (${detail.property.title})` : ""}</div>
                </div>
                <div className="grid grid-cols-2 gap-x-4">
                  {HANDOVER_TEMPLATE.map((cat) => (
                    <div key={cat.category} className="mb-2">
                      <div className="bg-neutral-100 px-2 py-0.5 text-[12px] font-bold">{cat.category}</div>
                      {detail.items.filter((i) => i.category === cat.category).map((i, idx) => (
                        <div key={idx} className="flex items-baseline justify-between gap-2 border-b border-neutral-200 px-2 py-0.5 text-[11px]">
                          <span className="min-w-0 break-words">{i.name}{i.note ? ` — ${i.note}` : ""}{i.photos.length ? <span dir="rtl" className="[unicode-bidi:isolate]"> ({toFaDigits(String(i.photos.length))} عکس در پیوست)</span> : ""}</span>
                          <b className={i.status === "DEFECTIVE" ? "text-red-700" : i.status === "OK" ? "text-emerald-700" : "text-neutral-500"}>
                            {i.status ? STATUS_LABELS[i.status] : "—"}
                          </b>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                {detail.notes && <div className="mt-2 text-[12px]">توضیحات: {detail.notes}</div>}
                <div className="mt-4 grid grid-cols-3 gap-6 text-[12px]">
                  <div>
                    <div>تحویل‌دهنده: <b>{detail.delivererName}</b></div>
                    {detail.delivererSignature
                      ? <img src={detail.delivererSignature} alt="امضای تحویل‌دهنده" className="mt-1 h-20 w-full object-contain" />
                      : <div className="mt-8 border-t border-neutral-400 pt-1 text-neutral-500">امضا ثبت نشده است</div>}
                  </div>
                  <div>
                    <div>مشاور: <b>{detail.advisor.name}</b></div>
                    {detail.advisorSignature
                      ? <img src={detail.advisorSignature} alt="امضای مشاور" className="mt-1 h-20 w-full object-contain" />
                      : <div className="mt-8 border-t border-neutral-400 pt-1 text-neutral-500">امضا ثبت نشده است</div>}
                  </div>
                  <div>
                    <div>تحویل‌گیرنده: <b>{detail.receiverName}</b></div>
                    {detail.receiverSignature
                      ? <img src={detail.receiverSignature} alt="امضای تحویل‌گیرنده" className="mt-1 h-20 w-full object-contain" />
                      : <div className="mt-8 border-t border-neutral-400 pt-1 text-neutral-500">امضا ثبت نشده است</div>}
                  </div>
                </div>
                </div>
              </div>
            </div>

            {/* پیوست عکس‌ها */}
            {photoItems.length > 0 && (
              <div className="overflow-x-auto">
                <div ref={appendixRef} dir="rtl" className="handover-sheet relative mx-auto w-[794px] overflow-hidden bg-white p-6 text-neutral-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/saj-logo.png" alt="" aria-hidden="true" draggable={false} className="contract-watermark" />
                  <div className="relative z-10">
                  <div className="mb-3 flex items-center gap-3 border-b-2 border-neutral-800 pb-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/saj-logo.png" alt="املاک ساج" className="h-8 w-auto object-contain" />
                    <div className="text-base font-bold">پیوست عکس‌های صورتجلسه {KIND_LABELS[detail.kind]} — {detail.receiverName}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    {photoItems.map((i, idx) => (
                      <div key={idx}>
                        <div className="mb-1 text-[12px] font-bold">{i.category} — {i.name} ({i.status ? STATUS_LABELS[i.status] : "—"})</div>
                        <div className="flex gap-2">
                          {i.photos.map((p, pi) => <img key={pi} src={p} alt={i.name} className="w-[calc(50%-4px)] rounded border border-neutral-300 object-cover" />)}
                        </div>
                        {i.note && <div className="mt-1 text-[11px]">{i.note}</div>}
                      </div>
                    ))}
                  </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function AddCustomItem({ onAdd }: { onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <div className="mt-2 flex gap-2">
      <Input placeholder="قلم دیگری هست؟ اینجا بنویسید" value={name} onChange={(e) => setName(e.target.value)} />
      <Button size="sm" variant="outline" onClick={() => { if (name.trim()) { onAdd(name.trim()); setName(""); } }}>افزودن</Button>
    </div>
  );
}
