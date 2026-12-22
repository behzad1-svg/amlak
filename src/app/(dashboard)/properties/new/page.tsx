"use client";
import { useState, useEffect, useId, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { Input, NumberInput, PhoneInput, Select, Label, Textarea } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Toggle } from "@/components/ui/Toggle";
import { SearchSelect } from "@/components/ui/SearchSelect";
import Link from "next/link";
import { ImagePicker } from "@/components/properties/ImagePicker";
import { uploadPropertyImages } from "@/lib/propertyImagesClient";
import { toFaDigits } from "@/lib/utils";
import { MAX_PROPERTY_IMAGES } from "@/lib/propertyImages";
import { apiFetch, apiJson, errorMessage } from "@/lib/api";
import { formatTomanWithWords } from "@/lib/money";
import { calcPerMetre, calcTotal } from "@/lib/pricePerSqm";
import { CUSTOMER_SOURCE_LABELS, CUSTOMER_SOURCE_OPTIONS } from "@/lib/constants";

type Flags = {
  hasParking: boolean;
  hasStorage: boolean;
  hasElevator: boolean;
  hasTerrace: boolean;
  hasRenovated: boolean;
  isNewBuild: boolean;
};

const emptyFlags: Flags = {
  hasParking: false,
  hasStorage: false,
  hasElevator: false,
  hasTerrace: false,
  hasRenovated: false,
  isNewBuild: false,
};

// پیشنویس ثبت فایل: محتوای فرم در localStorage ذخیره شده و با باز شدن فرم،
// مقدارهای ذخیره شده در فرم قرار داده خواهند شد؛ پس از ثبت موفق، پیشنویس پاک خواهد شد
const DRAFT_KEY = "saj-new-property-draft-v1";

const emptyForm: Record<string, string> = {
  title: "", type: "APARTMENT", dealType: "SALE", region: "", ownerId: "",
  salePriceToman: "", pricePerSqm: "", depositToman: "", monthlyRentToman: "",
  sizeSqm: "", landSizeSqm: "", builtYear: "", address: "", description: "",
  floor: "", totalFloors: "", unitsPerFloor: "", unitCount: "",
  beds: "", passageWidth: "", buildingFrontage: "", buildingFloors: "",
  isAppraised: "false", source: "",
};

type PropertyDraft = {
  form: Record<string, string>;
  flags: Flags;
  accessUserIds: string[];
  isOfficeFile: boolean;
  // مالک انتخاب شده هم در پیشنویس ذخیره شده تا نام او پس از بازیابی دیده شود
  // (قیمت هر متر و قیمت کل هر دو به صورت رشته ذخیره شده است؛ اثر محاسبه متراژ
  // مبنا پس از بازیابی، مقدار سازگار را نگه خواهد داشت)
  owner?: { id: string; name: string; phone?: string } | null;
};

function readDraft(): PropertyDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const d = parsed as Partial<PropertyDraft>;
    if (!d.form || typeof d.form !== "object") return null;
    const form: Record<string, string> = { ...emptyForm };
    for (const [k, v] of Object.entries(d.form)) {
      if (typeof v === "string" && k in form) form[k] = v;
    }
    const flags: Flags = { ...emptyFlags };
    if (d.flags && typeof d.flags === "object") {
      for (const [k, v] of Object.entries(d.flags)) {
        if (typeof v === "boolean" && k in flags) (flags as Record<string, boolean>)[k] = v;
      }
    }
    const owner =
      d.owner && typeof d.owner === "object" && typeof d.owner.id === "string" && typeof d.owner.name === "string"
        ? d.owner
        : null;
    return {
      form,
      flags,
      accessUserIds: Array.isArray(d.accessUserIds)
        ? d.accessUserIds.filter((x): x is string => typeof x === "string")
        : [],
      isOfficeFile: d.isOfficeFile === true,
      owner,
    };
  } catch {
    return null;
  }
}

function CheckRow({
  flags,
  onChange,
  keys,
}: {
  flags: Flags;
  onChange: (k: keyof Flags, v: boolean) => void;
  keys: (keyof Flags)[];
}) {
  const labels: Record<keyof Flags, string> = {
    hasParking: "پارکینگ",
    hasStorage: "انباری",
    hasElevator: "آسانسور",
    hasTerrace: "تراس",
    hasRenovated: "بازسازی‌شده",
    isNewBuild: "نوساز",
  };
  return (
    <div className="md:col-span-2 grid grid-cols-2 gap-x-4 gap-y-2 pt-1">
      {keys.map((k) => (
        <div key={k} className="flex items-center justify-between gap-2 text-[13px] cursor-pointer" onClick={() => onChange(k, !flags[k])}>
          <Toggle checked={flags[k]} onChange={(v) => onChange(k, v)} label={labels[k]} stateText={["دارد", "ندارد"]} />
          <span className="min-w-0 flex-1 truncate" title={labels[k]}>{labels[k]}</span>
        </div>
      ))}
    </div>
  );
}

function Num({
  label,
  value,
  onChange,
  placeholder,
  decimal,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  decimal?: boolean;
}) {
  // نقد ۱۰ — برچسب با htmlFor به ورودی وصل است
  const fieldId = useId();
  return (
    <div>
      <Label htmlFor={fieldId}>{label}</Label>
      <NumberInput id={fieldId} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="mt-1" allowDecimal={decimal} />
    </div>
  );
}

export default function NewPropertyPage() {
  const router = useRouter();
  const [savedDraft] = useState<PropertyDraft | null>(() => readDraft());
  const [owners, setOwners] = useState<{ id: string; name: string; phone?: string }[]>(() =>
    savedDraft?.owner ? [{ id: savedDraft.owner.id, name: savedDraft.owner.name, phone: savedDraft.owner.phone }] : []
  );
  const [ownerSearch, setOwnerSearch] = useState("");
  const ownerIdRef = useRef("");
  const [regions, setRegions] = useState<string[]>([]);
  const [propertyTypes, setPropertyTypes] = useState<{ value: string; label: string }[]>([]);
  const [form, setForm] = useState<Record<string, string>>(() => savedDraft?.form ?? { ...emptyForm });
  const [flags, setFlags] = useState<Flags>(() => savedDraft?.flags ?? { ...emptyFlags });
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([]);
  const [accessUserIds, setAccessUserIds] = useState<string[]>(() => savedDraft?.accessUserIds ?? []);
  const [isOfficeFile, setIsOfficeFile] = useState(() => savedDraft?.isOfficeFile ?? false);
  const [error, setError] = useState("");
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // عکس‌ها بعد از ثبت فایل آپلود می‌شوند — فایل باید اول وجود داشته باشد
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [createdId, setCreatedId] = useState<string | null>(null);
  // ثبت مالک درون‌خطی — بدون رفتن به صفحه مشتریان
  const [showNewOwner, setShowNewOwner] = useState(false);
  const [newOwner, setNewOwner] = useState({ name: "", phone: "", source: "" });
  const [newOwnerMsg, setNewOwnerMsg] = useState("");
  const [newOwnerBusy, setNewOwnerBusy] = useState(false);
  const upd = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const setFlag = (k: keyof Flags, v: boolean) => setFlags((f) => ({ ...f, [k]: v }));
  const toggleAccess = (id: string) =>
    setAccessUserIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  // ذخیره پیشنویس با هر تغییر؛ فرم خالی پیشنویس را پاک خواهد کرد
  useEffect(() => {
    const isEmpty =
      Object.entries(form).every(([k, v]) => v === emptyForm[k]) &&
      Object.entries(flags).every(([k, v]) => v === (emptyFlags as Record<string, boolean>)[k]) &&
      accessUserIds.length === 0 &&
      !isOfficeFile;
    try {
      if (isEmpty) {
        window.localStorage.removeItem(DRAFT_KEY);
        return;
      }
      const owner = owners.find((o) => o.id === form.ownerId) ?? null;
      const draft: PropertyDraft = {
        form,
        flags,
        accessUserIds,
        isOfficeFile,
        owner: owner ? { id: owner.id, name: owner.name, phone: owner.phone } : null,
      };
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // localStorage در دسترس نیست یا پر است؛ ثبت فایل ادامه خواهد داشت
    }
  }, [form, flags, accessUserIds, isOfficeFile, owners]);

  // قیمت هر متر — محاسبه دوطرفه با قیمت کل، مثل محاسبه خودکار کمیسیون:
  // مقدار دستی هر فیلد تا وقتی فیلد دیگر عوض شود می‌ماند.
  const lastPriceField = useRef<"total" | "perMetre" | null>(null);
  // متراژ مبنا: زمین/ویلا/کلنگی → متراژ زمین، بقیه → متراژ
  const baseSizeNum = (() => {
    const villaLike = form.type === "VILLA" || form.type === "KOLANGI" || form.type === "LAND";
    const raw = villaLike ? form.landSizeSqm : form.sizeSqm;
    const n = parseFloat(raw || "");
    return Number.isFinite(n) && n > 0 ? n : 0;
  })();
  function onSalePrice(v: string) {
    upd("salePriceToman", v);
    lastPriceField.current = "total";
    // پاک شدن قیمت کل → متری هم پاک می‌شود ("" یعنی پاک کن، null یعنی دست نزن)
    const next = calcPerMetre(v, baseSizeNum);
    if (next !== null) upd("pricePerSqm", next);
  }
  function onPerMetre(v: string) {
    upd("pricePerSqm", v);
    lastPriceField.current = "perMetre";
    const next = calcTotal(v, baseSizeNum);
    if (next !== null) upd("salePriceToman", next);
  }
  // با عوض شدن متراژ مبنا (تغییر متراژ یا نوع ملک)، قیمتِ آخرین‌بار دستی‌واردشده
  // ثابت می‌ماند و دیگری دوباره محاسبه می‌شود
  useEffect(() => {
    void (async () => {
      if (baseSizeNum <= 0) return;
      if (lastPriceField.current === "perMetre") {
        if (form.pricePerSqm !== "") {
          const n = Math.round(Number(form.pricePerSqm) * baseSizeNum);
          if (Number.isFinite(n) && n > 0 && String(n) !== form.salePriceToman) upd("salePriceToman", String(n));
        }
      } else if (form.salePriceToman !== "") {
        const n = Math.round(Number(form.salePriceToman) / baseSizeNum);
        if (Number.isFinite(n) && n > 0 && String(n) !== form.pricePerSqm) upd("pricePerSqm", String(n));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseSizeNum]);

  // جستجوی مالک — سمت سرور (سقف ۱۰۰ تایی API؛ مالک انتخاب‌شده در لیست می‌ماند)
  useEffect(() => {
    ownerIdRef.current = form.ownerId;
  }, [form.ownerId]);
  const loadOwnerOptions = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: "100", category: "owners", showLost: "true" });
      if (ownerSearch.trim()) params.set("search", ownerSearch.trim());
      const d = await apiJson<{ customers?: { id: string; name: string; phone?: string }[] } | { id: string; name: string; phone?: string }[]>(`/api/customers?${params.toString()}`);
      const list = Array.isArray(d) ? d : d?.customers ?? [];
      setOwners((prev) => {
        const selId = ownerIdRef.current;
        if (!selId) return list;
        const sel = prev.find((o) => o.id === selId);
        if (sel && !list.some((o) => o.id === sel.id)) return [...list, sel];
        return list;
      });
    } catch {
      // جستجوی مالک اختیاری است؛ خطا نادیده گرفته می‌شود
    }
  }, [ownerSearch]);
  useEffect(() => {
    const t = setTimeout(() => { void loadOwnerOptions(); }, ownerSearch.trim() ? 280 : 0);
    return () => clearTimeout(t);
  }, [ownerSearch, loadOwnerOptions]);

  // واکشی فهرست انتخاب (مناطق، نوع ملک، کاربران) — خطا ساکت رد نخواهد شد؛
  // بنر بالای فرم با دکمه «تلاش دوباره» نشان داده خواهد شد
  const loadOptions = useCallback(async () => {
    const settingsP = apiJson<{ regions?: string[]; propertyTypes?: { value: string; label: string }[] }>("/api/settings");
    // دسترسی کامل برای کاربران دیگر؛ خود ثبت کننده همیشه کامل خواهد دید
    const agentsP = apiJson<{ user?: { id: string } }>("/api/auth/me").then((me) => {
      const meId = me?.user?.id;
      return apiJson<{ id: string; name: string; role: string; active?: boolean }[]>("/api/users").then((us) => {
        const list = (Array.isArray(us) ? us : []).filter(
          (u) => u.role === "AGENT" && u.id !== meId && u.active !== false
        );
        return list.map((u) => ({ id: u.id, name: u.name }));
      });
    });
    let err: unknown = null;
    try {
      const d = await settingsP;
      if (d.regions) setRegions(d.regions);
      if (d.propertyTypes) setPropertyTypes(d.propertyTypes);
    } catch (e) {
      err = e;
    }
    try {
      setAgents(await agentsP);
    } catch (e) {
      if (!err) err = e;
    }
    setOptionsError(err ? errorMessage(err) : null);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void loadOptions(); }, 0);
    return () => clearTimeout(t);
  }, [loadOptions]);

  // ثبت مالک تازه همین‌جا؛ اگر شماره تکراری باشد، همان مالک قبلی انتخاب می‌شود
  async function createOwner() {
    setNewOwnerMsg("");
    const name = newOwner.name.trim();
    const phone = newOwner.phone.trim();
    if (!name) { setNewOwnerMsg("نام مالک را وارد کنید"); return; }
    if (!/^[0-9]{11}$/.test(phone)) { setNewOwnerMsg("شماره باید ۱۱ رقم باشد"); return; }
    if (!newOwner.source) { setNewOwnerMsg("شیوه آشنایی را انتخاب کنید"); return; }
    setNewOwnerBusy(true);
    const pickExisting = async (): Promise<boolean> => {
      try {
        const found = await apiJson<{ customers?: { id: string; name: string; phone: string }[] } | { id: string; name: string; phone: string }[]>(
          `/api/customers?search=${encodeURIComponent(phone)}&showLost=true&limit=100&category=owners`
        );
        const list = Array.isArray(found) ? found : (found.customers ?? []);
        const hit = list.find((x) => x.phone === phone);
        if (!hit) return false;
        if (!owners.some((o) => o.id === hit.id)) setOwners((os) => [...os, { id: hit.id, name: hit.name, phone: hit.phone }]);
        upd("ownerId", hit.id);
        setNewOwnerMsg(`این شماره قبلاً برای «${hit.name}» ثبت شده است؛ همان مالک انتخاب شد.`);
        setShowNewOwner(false);
        return true;
      } catch {
        return false;
      }
    };
    try {
      if (await pickExisting()) return;
      const created = await apiJson<{ id: string; name: string; phone?: string }>("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, type: "OWNER", stage: "INITIAL_CONTACT", source: newOwner.source }),
      });
      setOwners((os) => [...os, { id: created.id, name: created.name, phone: created.phone }]);
      upd("ownerId", created.id);
      setNewOwner({ name: "", phone: "", source: "" });
      setShowNewOwner(false);
      setNewOwnerMsg("مالک جدید ثبت و انتخاب شد.");
    } catch (e) {
      // اگر هم‌زمان با همین شماره ثبت شده باشد، همان مالک قبلی را انتخاب کن
      if (e instanceof Error && e.message.includes("قبلا ثبت شده")) {
        if (await pickExisting()) return;
      }
      setNewOwnerMsg(errorMessage(e));
    } finally {
      setNewOwnerBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.region) {
      setError("منطقه را انتخاب کنید");
      return;
    }
    if (!form.ownerId) {
      setError("مالک را انتخاب کنید");
      return;
    }
    setLoading(true);

    try {
      const isApartment = form.type === "APARTMENT";
      const isVillaLike = form.type === "VILLA" || form.type === "KOLANGI" || form.type === "LAND";
      const isCommercialLike = form.type === "SHOP" || form.type === "OFFICE" || form.type === "COMMERCIAL";

      const body: Record<string, unknown> = {
        title: form.title,
        type: form.type,
        dealType: form.dealType,
        region: form.region,
        ownerId: form.ownerId,
        address: form.address || null,
        description: form.description.trim() || null,
        beds: form.beds ? parseInt(form.beds, 10) : null,
        hasParking: flags.hasParking,
        hasStorage: flags.hasStorage,
        hasElevator: flags.hasElevator,
        hasTerrace: flags.hasTerrace,
        hasRenovated: flags.hasRenovated,
        isNewBuild: flags.isNewBuild,
        isAppraised: form.isAppraised === "true",
        source: form.source || null,
        accessUserIds,
        isOfficeFile,
      };

      if (form.dealType === "SALE") body.salePriceToman = form.salePriceToman || null;
      else {
        body.depositToman = form.depositToman || null;
        body.monthlyRentToman = form.monthlyRentToman || null;
      }

      if (form.sizeSqm) body.sizeSqm = parseFloat(form.sizeSqm);
      if (form.builtYear) body.builtYear = parseInt(form.builtYear, 10);

      if (isApartment) {
        if (form.floor) body.floor = parseInt(form.floor, 10);
        if (form.totalFloors) body.totalFloors = parseInt(form.totalFloors, 10);
        if (form.unitsPerFloor) body.unitsPerFloor = parseInt(form.unitsPerFloor, 10);
        if (form.unitCount) body.unitCount = parseInt(form.unitCount, 10);
      }
      if (isVillaLike) {
        if (form.landSizeSqm) body.landSizeSqm = parseFloat(form.landSizeSqm);
        if (form.passageWidth) body.passageWidth = parseFloat(form.passageWidth);
        if (form.buildingFrontage) body.buildingFrontage = parseFloat(form.buildingFrontage);
        if (form.buildingFloors) body.buildingFloors = parseInt(form.buildingFloors, 10);
      }
      if (isCommercialLike) {
        if (form.passageWidth) body.passageWidth = parseFloat(form.passageWidth);
      }

      const res = await apiFetch("/api/properties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const created = (await res.json().catch(() => null)) as { id?: string } | null;
      // ثبت موفق — پیشنویس دیگر لازم نیست
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* خطا در پاک کردن پیشنویس مهم نیست */
      }
      // عکس‌ها بعد از ساخت فایل آپلود می‌شوند (فایل باید اول وجود داشته باشد)
      if (imageFiles.length > 0 && created?.id) {
        try {
          await uploadPropertyImages(created.id, imageFiles);
          router.push(`/properties/${created.id}`);
          return;
        } catch {
          // فایل ساخته شد ولی عکس‌ها نرفتند — کاربر از صفحه فایل دوباره تلاش می‌کند
          setCreatedId(created.id);
          setError("فایل ثبت شد ولی آپلود عکس ناموفق بود — از صفحه فایل دوباره تلاش کنید.");
          return;
        }
      }
      router.push("/properties");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ارتباط با سرور");
    } finally {
      setLoading(false);
    }
  }

  const saleWords = form.salePriceToman ? formatTomanWithWords(form.salePriceToman).words : "";
  const perMetreWords = form.pricePerSqm ? formatTomanWithWords(form.pricePerSqm).words : "";
  const depositWords = form.depositToman ? formatTomanWithWords(form.depositToman).words : "";
  const rentWords = form.monthlyRentToman ? formatTomanWithWords(form.monthlyRentToman).words : "";

  const t = form.type;
  const isApartment = t === "APARTMENT";
  const isVillaLike = t === "VILLA" || t === "KOLANGI" || t === "LAND";
  const isCommercialLike = t === "SHOP" || t === "OFFICE" || t === "COMMERCIAL";

  const sizeLabel = isVillaLike
    ? t === "LAND"
      ? "متراژ زمین / ملک (متر)"
      : "متراژ مسکونی — زیربنا (متر)"
    : "متراژ کل (متر)";

  return (
    <div>
      <Header title="فایل جدید" subtitle="کد فایل به‌صورت خودکار صادر می‌شود" />
      <form onSubmit={submit} className="p-6 max-w-2xl space-y-4">
        {optionsError && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            <span>بارگذاری مناطق و کاربران ناموفق بود: {optionsError}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void loadOptions()}>تلاش دوباره</Button>
          </div>
        )}
        {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        {createdId && (
          <div className="rounded-lg bg-[var(--sea-soft)] px-3 py-2 text-sm text-[var(--sea)]">
            <Link href={`/properties/${createdId}`} className="font-bold hover:underline">مشاهده فایل و آپلود عکس</Link>
          </div>
        )}

        <div className="rounded-[14px] border border-[var(--line)] bg-white p-4">
          <h3 className="text-[13px] font-bold mb-3">مشخصات اصلی</h3>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="f-title">عنوان *</Label>
              <Input id="f-title" value={form.title} onChange={(e) => upd("title", e.target.value)} required placeholder="مثلا آپارتمان ۲خوابه بهمنی" className="mt-1" />
            </div>
            <div>
              <Label htmlFor="f-type">نوع ملک</Label>
              <Select id="f-type" value={form.type} onChange={(e) => upd("type", e.target.value)} className="mt-1">
                {propertyTypes.map((pt) => <option key={pt.value} value={pt.value}>{pt.label}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="f-dealType">نوع معامله</Label>
              <Select id="f-dealType" value={form.dealType} onChange={(e) => upd("dealType", e.target.value)} className="mt-1">
                <option value="SALE">فروش</option>
                <option value="RENT">رهن و اجاره</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="f-region">منطقه *</Label>
              <Select id="f-region" value={form.region} onChange={(e) => upd("region", e.target.value)} className="mt-1" required>
                <option value="">انتخاب کنید</option>
                {regions.map((r) => <option key={r} value={r}>{r}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="f-source">منبع فایل</Label>
              <Select id="f-source" value={form.source} onChange={(e) => upd("source", e.target.value)} className="mt-1">
                <option value="">انتخاب کنید</option>
                {CUSTOMER_SOURCE_OPTIONS.map((s) => <option key={s} value={s}>{CUSTOMER_SOURCE_LABELS[s] ?? s}</option>)}
              </Select>
            </div>
            <div>
              <SearchSelect
                label="مالک"
                required
                value={form.ownerId}
                onChange={(id) => upd("ownerId", id)}
                onSearchChange={setOwnerSearch}
                options={owners.map((o) => ({ id: o.id, label: o.name, sub: o.phone ? toFaDigits(o.phone) : o.phone }))}
                placeholder="جستجوی مالک (نام یا شماره)..."
                emptyText="مشتری/مالکی با این عبارت نیست"
              />
              {!showNewOwner ? (
                <button type="button" onClick={() => { setShowNewOwner(true); setNewOwnerMsg(""); }} className="mt-1.5 text-[13px] font-medium text-[var(--pomegranate)] hover:underline">
                  + ثبت مالک جدید
                </button>
              ) : (
                <div className="mt-2 space-y-2 rounded-[12px] border border-[var(--line)] bg-[var(--paper-2)] p-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input value={newOwner.name} onChange={(e) => setNewOwner({ ...newOwner, name: e.target.value })} placeholder="نام و نام خانوادگی مالک" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void createOwner(); } }} />
                    <PhoneInput value={newOwner.phone} onChange={(e) => setNewOwner({ ...newOwner, phone: e.target.value })} placeholder="شماره تماس (مثلا ۰۹۱۷۰۰۰۰۰۰۴)" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void createOwner(); } }} />
                  </div>
                  <Select value={newOwner.source} onChange={(e) => setNewOwner({ ...newOwner, source: e.target.value })} aria-label="شیوه آشنایی مالک">
                    <option value="">شیوه آشنایی...</option>
                    {CUSTOMER_SOURCE_OPTIONS.map((s) => (
                      <option key={s} value={s}>{CUSTOMER_SOURCE_LABELS[s] ?? s}</option>
                    ))}
                  </Select>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" onClick={() => void createOwner()} disabled={newOwnerBusy}>{newOwnerBusy ? "..." : "ثبت مالک"}</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setShowNewOwner(false)}>انصراف</Button>
                  </div>
                </div>
              )}
              {newOwnerMsg && <p className="mt-1.5 text-[12.5px] text-[var(--ink-2)]">{newOwnerMsg}</p>}
            </div>
            <div>
              <Label htmlFor="f-address">آدرس دقیق</Label>
              <Input id="f-address" value={form.address} onChange={(e) => upd("address", e.target.value)} placeholder="خیابان، کوچه، پلاک..." className="mt-1" />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="f-description">توضیحات فایل</Label>
              <Textarea id="f-description" value={form.description} onChange={(e) => upd("description", e.target.value)} placeholder="نکات فایل: مالک عجله دارد، قیمت قابل مذاکره است..." rows={3} className="mt-1" />
            </div>
            {form.dealType === "SALE" ? (
              <>
                <div>
                  <Label htmlFor="f-salePriceToman">قیمت فروش (تومان)</Label>
                  <NumberInput id="f-salePriceToman" value={form.salePriceToman} onChange={(e) => onSalePrice(e.target.value)} placeholder="۳۵۰۰۰۰۰۰۰۰" className="mt-1" />
                  {saleWords && <p className="mt-1 text-xs text-[var(--ink-3)]">{saleWords}</p>}
                </div>
                <div>
                  <Label htmlFor="f-pricePerSqm">قیمت هر متر (تومان)</Label>
                  <NumberInput id="f-pricePerSqm" value={form.pricePerSqm} onChange={(e) => onPerMetre(e.target.value)} placeholder="۳۵۰۰۰۰۰۰" className="mt-1" disabled={baseSizeNum <= 0} />
                  {perMetreWords ? (
                    <p className="mt-1 text-xs text-[var(--ink-3)]">{perMetreWords}</p>
                  ) : baseSizeNum <= 0 ? (
                    <p className="mt-1 text-xs text-[var(--ink-3)]">اول متراژ را وارد کنید</p>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <div>
                  <Label htmlFor="f-depositToman">رهن / ودیعه (تومان)</Label>
                  <NumberInput id="f-depositToman" value={form.depositToman} onChange={(e) => upd("depositToman", e.target.value)} className="mt-1" />
                  {depositWords && <p className="mt-1 text-xs text-[var(--ink-3)]">{depositWords}</p>}
                </div>
                <div>
                  <Label htmlFor="f-monthlyRentToman">اجاره ماهانه (تومان)</Label>
                  <NumberInput id="f-monthlyRentToman" value={form.monthlyRentToman} onChange={(e) => upd("monthlyRentToman", e.target.value)} className="mt-1" />
                  {rentWords && <p className="mt-1 text-xs text-[var(--ink-3)]">{rentWords}</p>}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--line)] bg-white p-4">
          <h3 className="text-[13px] font-bold mb-3">
            مشخصات ملک
            {isApartment ? " — آپارتمان" : isVillaLike ? " — ویلایی / کلنگی / زمین" : isCommercialLike ? " — مغازه / اداری / تجاری" : ""}
          </h3>
          <div className="grid gap-4 md:grid-cols-2">
            <Num label={sizeLabel} value={form.sizeSqm} onChange={(v) => upd("sizeSqm", v)} decimal placeholder="۸۵.۵" />
            {(isApartment || isCommercialLike) && (
              <Num label="سال ساخت (شمسی)" value={form.builtYear} onChange={(v) => upd("builtYear", v)} placeholder="۱۳۹۸" />
            )}

            {isApartment && (
              <>
                <Num label="طبقه" value={form.floor} onChange={(v) => upd("floor", v)} placeholder="۲" />
                <Num label="تعداد طبقات ساختمان" value={form.totalFloors} onChange={(v) => upd("totalFloors", v)} placeholder="۴" />
                <Num label="تعداد واحد در هر طبقه" value={form.unitsPerFloor} onChange={(v) => upd("unitsPerFloor", v)} placeholder="۲" />
                <Num label="تعداد کل واحد" value={form.unitCount} onChange={(v) => upd("unitCount", v)} placeholder="۸" />
                <Num label="تعداد خواب" value={form.beds} onChange={(v) => upd("beds", v)} placeholder="۲" />
              </>
            )}

            {isVillaLike && (
              <>
                <Num label="متراژ زمین (متر)" value={form.landSizeSqm} onChange={(v) => upd("landSizeSqm", v)} decimal placeholder="۲۵۰" />
                <Num label="عرض گذر (متر)" value={form.passageWidth} onChange={(v) => upd("passageWidth", v)} decimal placeholder="۱۲" />
                <Num label="برِ ملک (متر)" value={form.buildingFrontage} onChange={(v) => upd("buildingFrontage", v)} decimal placeholder="۱۰" />
                <Num label="تعداد طبقات بنا" value={form.buildingFloors} onChange={(v) => upd("buildingFloors", v)} placeholder="۲" />
                {t !== "LAND" && <Num label="تعداد خواب" value={form.beds} onChange={(v) => upd("beds", v)} placeholder="۳" />}
              </>
            )}

            {isCommercialLike && (
              <>
                <Num label="تعداد اتاق" value={form.beds} onChange={(v) => upd("beds", v)} placeholder="—" />
                <Num label="عرض گذر (متر)" value={form.passageWidth} onChange={(v) => upd("passageWidth", v)} decimal placeholder="۱۰" />
              </>
            )}

            {isApartment && (
              <CheckRow
                flags={flags}
                onChange={setFlag}
                keys={["hasParking", "hasStorage", "hasElevator", "hasTerrace", "hasRenovated", "isNewBuild"]}
              />
            )}
            {isVillaLike && (
              <CheckRow
                flags={flags}
                onChange={setFlag}
                keys={["hasParking", "hasStorage", "hasRenovated", "isNewBuild"]}
              />
            )}
            {isCommercialLike && (
              <CheckRow
                flags={flags}
                onChange={setFlag}
                keys={["hasParking", "hasStorage", "hasRenovated"]}
              />
            )}
            <div className="md:col-span-2 flex items-center gap-2 pt-1 border-t border-[var(--line)] mt-1">
              <div className="flex items-center gap-2 text-[13px] cursor-pointer" onClick={() => upd("isAppraised", form.isAppraised === "true" ? "false" : "true")}>
                <Toggle
                  checked={form.isAppraised === "true"}
                  onChange={(v) => upd("isAppraised", v ? "true" : "false")}
                  label="فایل از قبل کارشناسی شده"
                />
                فایل از قبل کارشناسی شده (مشاور حضوری دیده)
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--line)] bg-white p-4">
          <h3 className="text-[13px] font-bold mb-1">دسترسی کامل مشاورهای دیگر</h3>
          <p className="text-[12px] text-[var(--ink-3)] mb-3">
            مشاورهایی که کلید دسترسی‌شان روشن است آدرس دقیق، نام و شماره مالک را می‌بینند. بقیه فقط اطلاعات جزئی فایل را می‌بینند.
          </p>
          <div className="mb-3 flex items-start gap-2 text-[13px] cursor-pointer" onClick={() => setIsOfficeFile((v) => !v)}>
            <Toggle checked={isOfficeFile} onChange={setIsOfficeFile} label="فایل دفتر" className="mt-0.5" />
            <span>
              <span className="font-bold">فایل دفتر</span>
              <span className="block text-[12px] text-[var(--ink-3)]">همه مشاورها به اطلاعات کامل فایل دسترسی دارند؛ نیازی به روشن کردن کلید تک‌تک مشاورها نیست.</span>
            </span>
          </div>
          {agents.length === 0 ? (
            <p className="text-[13px] text-[var(--ink-3)]">مشاور دیگری در سیستم نیست.</p>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-2">
              {agents.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 text-[13px] cursor-pointer" onClick={() => toggleAccess(a.id)}>
                  <Toggle checked={accessUserIds.includes(a.id)} onChange={() => toggleAccess(a.id)} label={a.name} />
                  <span className="min-w-0 flex-1 truncate" title={a.name}>{a.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[14px] border border-[var(--line)] bg-white p-4">
          <h3 className="text-[13px] font-bold mb-1">عکس‌های فایل</h3>
          <p className="text-[12px] text-[var(--ink-3)] mb-3">
            عکس‌ها بعد از ثبت فایل آپلود می‌شوند؛ هر عکس به حداکثر ۱۲۰۰ پیکسل کوچک و فشرده می‌شود.
          </p>
          <ImagePicker files={imageFiles} onChange={setImageFiles} maxFiles={MAX_PROPERTY_IMAGES} disabled={loading} />
        </div>

        <Button type="submit" disabled={loading}>{loading ? "در حال ثبت..." : "ثبت فایل"}</Button>
      </form>
    </div>
  );
}
