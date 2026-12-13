"use client";
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { PhoneInput, Select, Label, Textarea } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { classifyPhoneHits } from "@/lib/customerDup";
import { MultiRegionPicker } from "@/components/ui/MultiRegionPicker";
import dynamic from "next/dynamic";
import { Input } from "@/components/ui/Input";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useRole } from "@/hooks/useRole";
import { apiFetch, apiJson, errorMessage } from "@/lib/api";
import Link from "next/link";
import { CUSTOMER_SOURCE_LABELS, CUSTOMER_SOURCE_OPTIONS } from "@/lib/constants";
import { Check } from "lucide-react";

// نقد ۹ — انتخابگر تاریخ تنبل بارگذاری می‌شود
const JalaliDatePicker = dynamic(
  () => import("@/components/ui/JalaliDatePicker").then((m) => m.JalaliDatePicker),
  { ssr: false, loading: () => <div className="h-10 rounded-[12px] border border-[var(--line)] bg-[var(--paper-2)] animate-pulse" /> }
);


const DRAFT_KEY = "saj-new-customer-draft";
const EMPTY_FORM: Record<string, string> = { name: "", phone: "", type: "BUYER", source: "", preferredDealType: "", preferredType: "", budgetMax: "", budgetMaxMonthly: "", nextFollowUpAt: "", description: "", preferredSizeMin: "", preferredSizeMax: "", assignedAgentId: "" };

type CustomerDraft = {
  form: Record<string, string>;
  areas: string[];
};

function readDraft(): CustomerDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const d = parsed as Partial<CustomerDraft>;
    if (!d.form || typeof d.form !== "object") return null;
    const form: Record<string, string> = { ...EMPTY_FORM };
    for (const [k, v] of Object.entries(d.form)) {
      if (typeof v === "string" && k in form) form[k] = v;
    }
    // The form no longer offers مالک/فروشنده (owners are created from the
    // property form); an old draft with one of those types falls back to خریدار.
    if (form.type === "OWNER" || form.type === "SELLER") form.type = "BUYER";
    return {
      form,
      areas: Array.isArray(d.areas) ? d.areas.filter((a): a is string => typeof a === "string") : [],
    };
  } catch {
    return null;
  }
}

export default function NewCustomerPage() {
  const router = useRouter();
  const [savedDraft] = useState<CustomerDraft | null>(() => readDraft());
  const [regions, setRegions] = useState<string[]>([]);
  const [propertyTypes, setPropertyTypes] = useState<{ value: string; label: string }[]>([]);
  const [agents, setAgents] = useState<{ id: string; name: string; role?: string }[]>([]);
  // شناسهٔ خودم — برای مدیر بدون مشاورِ انتخاب‌شده، مقصدِ ثبت خود مدیر است
  const [myId, setMyId] = useState("");
  const { role } = useRole();
  const [form, setForm] = useState<Record<string, string>>(() => savedDraft?.form ?? { ...EMPTY_FORM });
  // تکراریِ مشتری (غیرمالک) — ثبت دوباره مسدود می‌شود
  const [dupCustomer, setDupCustomer] = useState<{ id: string; name: string } | null>(null);
  // فقط مالک — با «اره» به مشتری تبدیل می‌شود
  const [ownerDup, setOwnerDup] = useState<{ id: string; name: string } | null>(null);
  // شماره‌ای که کاربر برای پیشنهاد تبدیل «نه» زده است
  const [ownerDismissedFor, setOwnerDismissedFor] = useState("");
  const [areas, setAreas] = useState<string[]>(() => savedDraft?.areas ?? []);
  const [error, setError] = useState("");
  const [followUpWarning, setFollowUpWarning] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const upd = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  // گزینه های دراپ دان ها (منطقه، نوع ملک، مشاور)؛ خطا بنر دارد و قابل تلاش دوباره است
  const loadOptions = useCallback(async () => {
    const settingsP = apiJson<{ regions?: string[]; propertyTypes?: { value: string; label: string }[] }>("/api/settings");
    const usersP = role === "OWNER"
      ? apiJson<{ id: string; name: string; role?: string }[]>("/api/users")
      : Promise.resolve(null);
    const meP = apiJson<{ user?: { id: string } }>("/api/auth/me");
    let err: unknown = null;
    try {
      const d = await settingsP;
      if (d.regions) setRegions(d.regions);
      if (d.propertyTypes) setPropertyTypes(d.propertyTypes);
    } catch (e) {
      err = e;
    }
    try {
      const users = await usersP;
      if (Array.isArray(users)) setAgents(users);
    } catch (e) {
      if (!err) err = e;
    }
    try {
      const me = await meP;
      if (me.user?.id) setMyId(me.user.id);
    } catch {
      // شناسهٔ خودم برای چک تکراری لازم است؛ اگر نیامد، چک بدون فیلتر مشاور می‌ماند
    }
    setOptionsError(err ? errorMessage(err) : null);
  }, [role]);

  useEffect(() => {
    const t = setTimeout(() => { void loadOptions(); }, 0);
    return () => clearTimeout(t);
  }, [loadOptions]);
  // هشدار شماره تکراری — با ۳۰۰ میلی‌ثانیه تأخیر، فقط وقتی شماره کامل است.
  // بدون دسته‌بندی جستجو می‌شود تا مالکِ فقط-مالک هم دیده شود؛ بعد جدا می‌کنیم:
  // مشتریِ غیرمالک → ثبت دوباره مسدود؛ فقط مالک → پیشنهاد تبدیل دستی.
  // مسدودی مشتری فقط برای همان مشاورِ مقصد است (پروفایل به‌ازای هر مشاور
  // جداست)؛ مشاور با جستجوی سرور فقط رکوردهای خودش را می‌بیند، مدیر با
  // مشاورِ انتخاب‌شده (یا خودش) فیلتر می‌کند.
  useEffect(() => {
    const phone = form.phone.trim();
    if (!/^[0-9]{10,15}$/.test(phone)) {
      // شماره ناقص/پاک‌شده → بنرهای کهنه پاک شوند (با تأخیر صفر تا setState همگام در افکت نباشد)
      const t = setTimeout(() => { setDupCustomer(null); setOwnerDup(null); }, 0);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    const t = setTimeout(() => {
      apiJson<{ customers?: { id: string; name: string; phone: string; type: string; assignedAgentId: string }[] }>(`/api/customers?search=${encodeURIComponent(phone)}&limit=100`)
        .then((d) => {
          if (cancelled) return;
          const list = Array.isArray(d) ? d : (d.customers ?? []);
          const effectiveAgentId = role === "OWNER" ? form.assignedAgentId || myId || null : null;
          const { customer, owner } = classifyPhoneHits(list, phone, effectiveAgentId);
          setDupCustomer(customer ? { id: customer.id, name: customer.name } : null);
          setOwnerDup(owner && phone !== ownerDismissedFor ? { id: owner.id, name: owner.name } : null);
        })
        .catch(() => {});
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [form.phone, form.assignedAgentId, myId, ownerDismissedFor, role]);

  // ذخیره پیش نویس با هر تغییر؛ فرم خالی پیش نویس را پاک می کند
  useEffect(() => {
    const isEmpty =
      Object.entries(form).every(([k, v]) => v === EMPTY_FORM[k]) && areas.length === 0;
    try {
      if (isEmpty) {
        window.localStorage.removeItem(DRAFT_KEY);
        return;
      }
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ form, areas }));
    } catch {
      // ذخیره سازی در دسترس نیست؛ ثبت مشتری مختل نمی شود
    }
  }, [form, areas]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.source) { setError("شیوه آشنایی را انتخاب کنید"); return; }
    if (dupCustomer) { setError("این شماره قبلاً به‌عنوان مشتری ثبت شده است"); return; }
    await doSubmit();
  }

  // overrides.name: تبدیل دستی مالک — نام از رکورد مالک می‌آید و state فرم هنوز به‌روز نشده است
  async function doSubmit(overrides?: { name?: string }) {
    setError("");
    setFollowUpWarning(false);
    setLoading(true);
    const dealType = form.preferredDealType;
    const body: Record<string, unknown> = { name: overrides?.name ?? form.name, phone: form.phone, type: form.type, stage: "INITIAL_CONTACT" };
    if (form.source) body.source = form.source;
    if (dealType) body.preferredDealType = dealType;
    if (form.preferredType) body.preferredType = form.preferredType;
    if (areas.length > 0) body.preferredAreas = areas;
    // بودجه فقط بر اساس نوع معامله — خرید فقط قیمت، رهن فقط ودیعه + اجاره
    if (dealType === "SALE") {
      if (form.budgetMax) body.budgetMax = form.budgetMax;
    } else if (dealType === "RENT") {
      if (form.budgetMax) body.budgetMax = form.budgetMax; // ودیعه
      if (form.budgetMaxMonthly) body.budgetMaxMonthly = form.budgetMaxMonthly;
    } else {
      if (form.budgetMax) body.budgetMax = form.budgetMax;
    }
    if (form.preferredSizeMin) body.preferredSizeMin = parseFloat(form.preferredSizeMin);
    if (form.preferredSizeMax) body.preferredSizeMax = parseFloat(form.preferredSizeMax);
    if (form.description) body.description = form.description;
    if (form.nextFollowUpAt) body.nextFollowUpAt = form.nextFollowUpAt;
    if (role === "OWNER" && form.assignedAgentId) body.assignedAgentId = form.assignedAgentId;
    let followUpFailed = false;
    try {
      const res = await apiFetch("/api/customers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      try {
        const data = (await res.json()) as { warnings?: unknown };
        followUpFailed = Array.isArray(data.warnings) && data.warnings.includes("followUpFailed");
      } catch {
        // بدنه خوانده نشد — مشتری ساخته شده، ادامه می‌دهیم
      }
    } catch (e) {
      setError(errorMessage(e));
      setLoading(false);
      return;
    }
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // پاک نشدن پیش نویس مانع رفتن به فهرست نیست
    }
    if (followUpFailed) {
      // مشتری ساخته شد ولی پیگیری ثبت نشد — به‌جای رفتن به فهرست، هشدار را همین‌جا نشان بده
      setFollowUpWarning(true);
      setLoading(false);
      return;
    }
    router.push("/customers");
  }

  const dealType = form.preferredDealType;

  return (
    <div>
      <Header title="مشتری جدید" />
      {optionsError && (
        <div className="mx-6 mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          <span className="flex-1">{"گزینه\u200Cهای فرم بارگذاری نشد"}: {optionsError}</span>
          <Button size="sm" variant="outline" onClick={() => void loadOptions()}>تلاش دوباره</Button>
        </div>
      )}
      {followUpWarning && (
        <div className="mx-6 mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800" role="alert">
          <span className="flex-1">مشتری ساخته شد، ولی پیگیری بعدی ثبت نشد — از صفحهٔ مشتری پیگیری را دوباره ثبت کنید.</span>
          <Button size="sm" variant="outline" onClick={() => router.push("/customers")}>رفتن به فهرست مشتری‌ها</Button>
        </div>
      )}
      <form onSubmit={submit} className="p-6 max-w-2xl space-y-4">
        {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <div className="grid gap-4 md:grid-cols-2">
          <div><Label htmlFor="f-name">نام و نام خانوادگی *</Label><Input id="f-name" value={form.name} onChange={(e) => upd("name", e.target.value)} required placeholder="مثلا رضا کریمی" className="mt-1" /></div>
          <div>
            <Label htmlFor="f-phone">شماره تماس *</Label>
            <PhoneInput id="f-phone" value={form.phone} onChange={(e) => { upd("phone", e.target.value); setDupCustomer(null); setOwnerDup(null); }} required placeholder="09171234567" className="mt-1" />
            {/* بازخورد زنده قالب شماره (specs/microinteractions) — همان قانون فعلی ۱۰ تا ۱۵ رقم؛ بررسی تکراری دست نمی‌خورد */}
            {form.phone.trim() !== "" && (
              /^[0-9]{10,15}$/.test(form.phone.trim()) ? (
                <p className="mt-1 inline-flex items-center gap-1 text-[12px] font-bold text-emerald-700" aria-live="polite">
                  <Check className="rule-check-in size-3.5" strokeWidth={3} aria-hidden="true" />
                  قالب شماره درست است
                </p>
              ) : (
                <p className="mt-1 text-[12px] text-[var(--ink-3)]" aria-live="polite">شماره باید ۱۰ تا ۱۵ رقم باشد</p>
              )
            )}
          </div>
          {dupCustomer && (
            <div className="md:col-span-2 rounded-[12px] border border-amber-300 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800">
              ⚠️ این شماره قبلاً به‌عنوان مشتری ثبت شده است —{" "}
              <Link href={`/customers/${dupCustomer.id}`} className="font-bold underline">مشاهده پروفایل</Link>
            </div>
          )}
          {!dupCustomer && ownerDup && (
            <div className="md:col-span-2 rounded-[12px] border border-[var(--sea)] bg-[var(--sea-soft)] px-3 py-2.5 text-[13px] text-[var(--sea)]">
              این شماره قبلاً ثبت شده — می‌خوای به‌عنوان مشتری ثبتش کنی؟{" "}
              <span className="inline-flex gap-2">
                <Button type="button" size="sm" onClick={() => { upd("name", ownerDup.name); setOwnerDup(null); void doSubmit({ name: ownerDup.name }); }}>اره</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => { setOwnerDismissedFor(form.phone.trim()); setOwnerDup(null); }}>نه</Button>
              </span>
            </div>
          )}
          <div>
            <Label htmlFor="f-source">شیوه آشنایی *</Label>
            <Select id="f-source" value={form.source} onChange={(e) => upd("source", e.target.value)} className="mt-1" required>
              <option value="">انتخاب کنید</option>
              {CUSTOMER_SOURCE_OPTIONS.map((s) => <option key={s} value={s}>{CUSTOMER_SOURCE_LABELS[s] ?? s}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="f-type">نوع</Label>
            <Select id="f-type"
              value={form.type}
              onChange={(e) => {
                const t = e.target.value;
                upd("type", t);
                // پیشنهاد خودکار نوع معامله بر اساس نقش؛ با خروج از TENANT اجارهٔ ماهانه پاک می‌شود
                if (t === "TENANT") upd("preferredDealType", "RENT");
                if (t === "BUYER") upd("preferredDealType", "SALE");
                if (t !== "TENANT") upd("budgetMaxMonthly", "");
              }}
              className="mt-1"
            >
              <option value="BUYER">خریدار</option>
              <option value="TENANT">مستاجر</option>
            </Select>
          </div>
          {role === "OWNER" && agents.length > 0 && (
            <div>
              <Label htmlFor="f-assignedAgentId">مشاور مسئول</Label>
              <Select id="f-assignedAgentId" value={form.assignedAgentId} onChange={(e) => upd("assignedAgentId", e.target.value)} className="mt-1">
                <option value="">خودم (مدیر)</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}{a.role === "OWNER" ? " (مدیر)" : ""}</option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <Label htmlFor="f-preferredDealType">نوع معامله *</Label>
            <Select id="f-preferredDealType"
              value={form.preferredDealType}
              onChange={(e) => {
                const v = e.target.value;
                upd("preferredDealType", v);
                // با تغییر نوع معامله، فیلد بودجه‌ی نوع دیگر پاک شود
                if (v === "SALE") upd("budgetMaxMonthly", "");
                if (v === "RENT") { /* budgetMax = ودیعه */ }
                if (!v) { upd("budgetMax", ""); upd("budgetMaxMonthly", ""); }
              }}
              className="mt-1"
              required
            >
              <option value="">انتخاب کنید</option>
              <option value="SALE">خرید / فروش</option>
              <option value="RENT">رهن و اجاره</option>
            </Select>
          </div>
          <div><Label htmlFor="f-preferredType">نوع ملک</Label><Select id="f-preferredType" value={form.preferredType} onChange={(e) => upd("preferredType", e.target.value)} className="mt-1"><option value="">—</option>{propertyTypes.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</Select></div>
          <div><Label htmlFor="f-preferredSizeMin">متراژ از</Label><Input id="f-preferredSizeMin" inputMode="numeric" dir="ltr" value={form.preferredSizeMin} onChange={(e) => upd("preferredSizeMin", e.target.value.replace(/[^0-9]/g, ""))} placeholder="مثلا 80" className="mt-1" /></div>
          <div><Label htmlFor="f-preferredSizeMax">متراژ تا</Label><Input id="f-preferredSizeMax" inputMode="numeric" dir="ltr" value={form.preferredSizeMax} onChange={(e) => upd("preferredSizeMax", e.target.value.replace(/[^0-9]/g, ""))} placeholder="مثلا 120" className="mt-1" /></div>

          {/* بودجه — جدا بر اساس نوع معامله */}
          {dealType === "SALE" && (
            <div className="md:col-span-2 rounded-[12px] border border-[var(--line)] bg-[var(--paper-2)] p-3">
              <div className="mb-2 text-[12px] font-bold text-[var(--ink-2)]">بودجه خرید</div>
              <MoneyInput
                label="سقف قیمت خرید (تومان)"
                value={form.budgetMax}
                onChange={(v) => upd("budgetMax", v)}
                placeholder="مثلا 3500000000"
                hint="مبلغ را عددی بنویسید — زیر فیلد خوانده می‌شود"
              />
            </div>
          )}
          {dealType === "RENT" && (
            <div className="md:col-span-2 rounded-[12px] border border-[var(--line)] bg-[var(--paper-2)] p-3">
              <div className="mb-2 text-[12px] font-bold text-[var(--ink-2)]">بودجه رهن و اجاره</div>
              <div className="grid gap-3 md:grid-cols-2">
                <MoneyInput
                  label="سقف ودیعه / رهن (تومان)"
                  value={form.budgetMax}
                  onChange={(v) => upd("budgetMax", v)}
                  placeholder="مثلا 500000000"
                  hint="ودیعه"
                />
                <MoneyInput
                  label="سقف اجاره ماهانه (تومان)"
                  value={form.budgetMaxMonthly}
                  onChange={(v) => upd("budgetMaxMonthly", v)}
                  placeholder="مثلا 15000000"
                  hint="اجاره ماه"
                />
              </div>
            </div>
          )}
          {!dealType && (
            <div className="md:col-span-2 rounded-[12px] border border-dashed border-[var(--line-2)] bg-white px-3 py-3 text-[12px] text-[var(--ink-3)]">
              ابتدا «نوع معامله» را انتخاب کنید تا فیلدهای بودجه درست نمایش داده شوند (خرید ≠ رهن/اجاره).
            </div>
          )}

          <div className="md:col-span-2">
            <Label>مناطق موردنظر (چندتایی)</Label>
            <div className="mt-1"><MultiRegionPicker regions={regions} value={areas} onChange={setAreas} /></div>
          </div>
          <div className="md:col-span-2"><Label htmlFor="f-description">توضیحات</Label><Textarea id="f-description" value={form.description} onChange={(e) => upd("description", e.target.value)} placeholder="توضیحات کلی درباره مشتری..." rows={3} className="mt-1" /></div>
          <div><Label htmlFor="f-nextFollowUpAt">پیگیری بعدی (شمسی)</Label><div className="mt-1"><JalaliDatePicker id="f-nextFollowUpAt" value={form.nextFollowUpAt || null} onChange={(v) => upd("nextFollowUpAt", v ?? "")} placeholder="انتخاب تاریخ" /></div></div>
        </div>
        <Button type="submit" disabled={loading}>{loading ? "در حال ثبت..." : "ثبت مشتری"}</Button>
      </form>
    </div>
  );
}
