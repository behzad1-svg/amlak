"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronUp, Home, Plus } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
import { PROPERTY_TYPE_LABELS, PROPERTY_TYPE_CARD, PROPERTY_TYPE_BADGE, DEAL_TYPE_LABELS, PROPERTY_STATUS_LABELS, CUSTOMER_SOURCE_LABELS, CUSTOMER_SOURCE_OPTIONS } from "@/lib/constants";
import { useApiList } from "@/hooks/useApiList";
import { MoneyText } from "@/components/ui/MoneyText";
import { cardPerSqmToman } from "@/lib/pricePerSqm";
import { ListSkeleton, PageError } from "@/components/ui/LoadState";
import { EmptyState } from "@/components/ui/EmptyState";
import { apiJson, errorMessage } from "@/lib/api";
import { toFaDigits } from "@/lib/utils";

type Property = {
  id: string;
  code?: string | null;
  title: string;
  type: string;
  dealType: string;
  region: string;
  status: string;
  source?: string | null;
  visibility: string;
  salePriceToman: string | null;
  depositToman: string | null;
  monthlyRentToman: string | null;
  sizeSqm: number | null;
  landSizeSqm?: number | null;
  beds?: number | null;
  floor?: number | null;
  totalFloors?: number | null;
  unitsPerFloor?: number | null;
  unitCount?: number | null;
  buildingFloors?: number | null;
  passageWidth?: number | null;
  buildingFrontage?: number | null;
  hasParking?: boolean;
  hasStorage?: boolean;
  hasElevator?: boolean;
  hasTerrace?: boolean;
  hasRenovated?: boolean;
  isNewBuild?: boolean;
  isAppraised?: boolean;
  isOfficeFile?: boolean;
  appraisedBy?: { id: string; name: string } | null;
  appraisedAt?: string | null;
  listedBy?: { id: string; name: string } | null;
};

const emptyFilters = {
  search: "",
  type: "",
  dealType: "",
  status: "",
  priceMin: "",
  priceMax: "",
  rentMin: "",
  rentMax: "",
  sizeMin: "",
  sizeMax: "",
  bedsMin: "",
  bedsMax: "",
  landSizeMin: "",
  landSizeMax: "",
  listedById: "",
  source: "",
  sort: "newest",
  hasElevator: false,
  hasParking: false,
  hasStorage: false,
  hasTerrace: false,
  hasRenovated: false,
  isNewBuild: false,
  appraised: "", // "" | true | false
};

export default function PropertiesPage() {
  const [regions, setRegions] = useState<string[]>([]);
  const [types, setTypes] = useState<{ value: string; label: string }[]>([]);
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const [filters, setFilters] = useState({ ...emptyFilters });
  const [showFlags, setShowFlags] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([]);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  // نقد ۱ و ۳ — بارگذاری با هوک مرکزی useApiList؛ ۱۰۰ ردیف در هر صفحه
  // هوک پاسخ کهنه را کنار خواهد گذاشت
  const hasTextFilter =
    filters.search || filters.priceMin || filters.priceMax || filters.rentMin || filters.rentMax ||
    filters.sizeMin || filters.sizeMax || filters.landSizeMin || filters.landSizeMax;
  const fetcher = useCallback(async (pageNum: number) => {
    const params = new URLSearchParams();
    if (filters.search.trim()) params.set("search", filters.search.trim());
    selectedRegions.forEach((r) => params.append("regions", r));
    if (filters.type) params.set("type", filters.type);
    if (filters.dealType) params.set("dealType", filters.dealType);
    if (filters.status) params.set("status", filters.status);
    if (filters.priceMin) params.set("priceMin", filters.priceMin);
    if (filters.priceMax) params.set("priceMax", filters.priceMax);
    if (filters.rentMin) params.set("rentMin", filters.rentMin);
    if (filters.rentMax) params.set("rentMax", filters.rentMax);
    if (filters.sizeMin) params.set("sizeMin", filters.sizeMin);
    if (filters.sizeMax) params.set("sizeMax", filters.sizeMax);
    if (filters.bedsMin) params.set("bedsMin", filters.bedsMin);
    if (filters.bedsMax) params.set("bedsMax", filters.bedsMax);
    if (filters.landSizeMin) params.set("landSizeMin", filters.landSizeMin);
    if (filters.landSizeMax) params.set("landSizeMax", filters.landSizeMax);
    if (filters.listedById) params.set("listedById", filters.listedById);
    if (filters.source) params.set("source", filters.source);
    if (filters.sort && filters.sort !== "newest") params.set("sort", filters.sort);
    if (filters.hasElevator) params.set("hasElevator", "true");
    if (filters.hasParking) params.set("hasParking", "true");
    if (filters.hasStorage) params.set("hasStorage", "true");
    if (filters.hasTerrace) params.set("hasTerrace", "true");
    if (filters.hasRenovated) params.set("hasRenovated", "true");
    if (filters.isNewBuild) params.set("isNewBuild", "true");
    if (filters.appraised) params.set("appraised", filters.appraised);
    params.set("limit", "100");
    params.set("page", String(pageNum));
    const d = await apiJson<{ properties?: Property[]; total?: number } | Property[]>(`/api/properties?${params.toString()}`);
    const items = Array.isArray(d) ? d : d.properties ?? [];
    return { items, total: Array.isArray(d) ? d.length : d.total ?? items.length };
  }, [filters, selectedRegions]);

  // بارگذاری خودکار با تاخیر بر عهده هوک است (فیلتر متنی ۲۸۰ms، بقیه بدون تاخیر)
  const {
    items: list,
    total,
    loading,
    loadingMore,
    error: loadError,
    appendError,
    hasMore,
    loadMore,
    retry,
  } = useApiList<Property>({
    fetcher,
    debounceMs: hasTextFilter ? 280 : 0,
    deps: [filters, selectedRegions, hasTextFilter],
  });

  // واکشی فهرست انتخاب (مناطق، نوع ملک، کاربران) — خطا ساکت رد نخواهد شد؛
  // بنر بالای فهرست با دکمه «تلاش دوباره» نشان داده خواهد شد
  const loadOptions = useCallback(async () => {
    const settingsP = apiJson<{ regions?: string[]; propertyTypes?: { value: string; label: string }[] }>("/api/settings");
    const usersP = apiJson<{ id: string; name: string }[]>("/api/users");
    let err: unknown = null;
    try {
      const d = await settingsP;
      if (d.regions) setRegions(d.regions);
      if (d.propertyTypes) setTypes(d.propertyTypes);
    } catch (e) {
      err = e;
    }
    try {
      const d = await usersP;
      if (Array.isArray(d)) setAgents(d.map((u) => ({ id: u.id, name: u.name })));
    } catch (e) {
      if (!err) err = e;
    }
    setOptionsError(err ? errorMessage(err) : null);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void loadOptions(); }, 0);
    return () => clearTimeout(t);
  }, [loadOptions]);

  const isSale = filters.dealType === "SALE";
  const isRent = filters.dealType === "RENT";
  // اسکلت و خطا inline هستند؛ هدر و فیلتر همیشه دیده خواهند شد
  const showSkeleton = loading && list.length === 0 && !loadError;
  const showEmpty = list.length === 0 && !loading && !loadError;
  // فیلتری فعال است؟ — برای لحن حالت خالی (با فیلتر / بدون فیلتر).
  const hasActiveFilters =
    selectedRegions.length > 0 ||
    (Object.keys(emptyFilters) as (keyof typeof emptyFilters)[]).some((k) => filters[k] !== emptyFilters[k]);

  const advancedCount =
    selectedRegions.length +
    (filters.priceMin || filters.priceMax ? 1 : 0) +
    (filters.rentMin || filters.rentMax ? 1 : 0) +
    (filters.sizeMin || filters.sizeMax ? 1 : 0) +
    (filters.landSizeMin || filters.landSizeMax ? 1 : 0) +
    (filters.bedsMin || filters.bedsMax ? 1 : 0) +
    (filters.appraised ? 1 : 0) +
    (filters.listedById ? 1 : 0) +
    (filters.source ? 1 : 0) +
    (filters.sort !== "newest" ? 1 : 0) +
    (filters.hasElevator || filters.hasParking || filters.hasStorage || filters.hasTerrace || filters.hasRenovated || filters.isNewBuild ? 1 : 0);

  function toggleRegion(r: string) {
    setSelectedRegions((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));
  }

  function clearFilters() {
    setFilters({ ...emptyFilters });
    setSelectedRegions([]);
  }

  function cardChips(p: Property) {
    const chips: string[] = [];
    if (p.beds != null && p.type !== "LAND") chips.push(`${toFaDigits(String(p.beds))} خواب`);
    if (p.sizeSqm != null) chips.push(`${toFaDigits(String(p.sizeSqm))} متر`);
    if (p.landSizeSqm != null && (p.type === "VILLA" || p.type === "KOLANGI" || p.type === "LAND")) {
      chips.push(`زمین ${toFaDigits(String(p.landSizeSqm))}`);
    }
    if (p.type === "APARTMENT") {
      if (p.unitsPerFloor != null) chips.push(`${toFaDigits(String(p.unitsPerFloor))}واحدی/طبقه`);
      if (p.unitCount != null) chips.push(`${toFaDigits(String(p.unitCount))} واحد`);
      if (p.floor != null) chips.push(`طبقه ${toFaDigits(String(p.floor))}`);
    }
    if (p.buildingFrontage != null) chips.push(`بر ${toFaDigits(String(p.buildingFrontage))}`);
    if (p.passageWidth != null) chips.push(`گذر ${toFaDigits(String(p.passageWidth))}`);
    return chips;
  }

  function featureBadges(p: Property) {
    const items: { key: string; label: string }[] = [];
    if (p.hasElevator) items.push({ key: "el", label: "آسانسور" });
    if (p.hasParking) items.push({ key: "pk", label: "پارکینگ" });
    if (p.hasStorage) items.push({ key: "st", label: "انباری" });
    if (p.hasTerrace) items.push({ key: "tr", label: "تراس" });
    if (p.hasRenovated) items.push({ key: "rn", label: "بازسازی" });
    if (p.isNewBuild) items.push({ key: "nb", label: "نوساز" });
    return items;
  }


  return (
    <div>
      <Header
        title="فایل‌ها"
        subtitle={total != null ? `نمایش ${toFaDigits(String(list.length))} از ${toFaDigits(String(total))} فایل` : "جستجوی فایل"}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={clearFilters} size="sm">پاک کردن فیلتر</Button>
            <Link href="/properties/new"><Button><Plus className="size-4" aria-hidden /> فایل جدید</Button></Link>
          </div>
        }
      />
      {optionsError && (
        <div className="mx-4 sm:mx-6 mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-[var(--pomegranate-soft)] px-3 py-2 text-sm text-[var(--pomegranate)]" role="alert">
          <span>بارگذاری مناطق و کاربران ناموفق بود: {optionsError}</span>
          <Button variant="outline" size="sm" onClick={() => void loadOptions()}>تلاش دوباره</Button>
        </div>
      )}
      {appendError && <div className="mx-4 sm:mx-6 mt-3 rounded-lg bg-[var(--pomegranate-soft)] px-3 py-2 text-sm text-[var(--pomegranate)]" role="alert">{appendError}</div>}
      <div className="p-4 sm:p-6 space-y-4 max-w-[1200px]">
        <Card className="p-3 sm:p-4">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              placeholder="کد، عنوان، منطقه یا آدرس..."
              aria-label="جستجوی کد، عنوان، منطقه یا آدرس"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
            <Select value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
              <option value="">همه انواع</option>
              {types.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Select>
            <Select value={filters.dealType} onChange={(e) => setFilters({ ...filters, dealType: e.target.value })}>
              <option value="">همه معاملات</option>
              <option value="SALE">فروش</option>
              <option value="RENT">رهن و اجاره</option>
            </Select>
            <Select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">همه به‌جز بایگانی‌شده</option>
              <option value="ACTIVE">فعال</option>
              <option value="SOLD">فروخته‌شده</option>
              <option value="RENTED">اجاره‌رفته</option>
              <option value="ARCHIVED">بایگانی‌شده</option>
            </Select>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowAdvanced((v) => !v)}>
              {showAdvanced ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />} جستجوی پیشرفته
              {advancedCount > 0 ? ` (${toFaDigits(String(advancedCount))})` : ""}
            </Button>
            {advancedCount > 0 && (
              <span className="text-[12px] text-[var(--ink-3)]">{toFaDigits(String(advancedCount))} فیلتر فعال است</span>
            )}
          </div>
          {showAdvanced && (
            <>

          {/* مناطق چندتایی */}
          <div className="mt-3">
            <div className="text-[12px] font-bold text-[var(--ink-2)] mb-1.5">
              منطقه {selectedRegions.length === 0 ? "— همه" : `— ${toFaDigits(String(selectedRegions.length))} انتخاب`}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedRegions([])}
                className={`rounded-full border px-2.5 py-1 text-[12px] ${
                  selectedRegions.length === 0
                    ? "border-[var(--ink)] bg-[var(--ink)] text-white"
                    : "border-[var(--line)] bg-white text-[var(--ink-2)]"
                }`}
              >
                همه مناطق
              </button>
              {regions.map((r) => {
                const on = selectedRegions.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => toggleRegion(r)}
                    className={`rounded-full border px-2.5 py-1 text-[12px] ${
                      on
                        ? "border-[var(--sea)] bg-[var(--sea-soft)] text-[var(--sea)] font-bold"
                        : "border-[var(--line)] bg-white text-[var(--ink-2)] hover:bg-[var(--paper-2)]"
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
          </div>

          {/* قیمت و متراژ */}
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {!isRent ? (
              <div className="flex items-center gap-1.5">
                <Input
                  inputMode="numeric"
                  dir="ltr"
                  placeholder={isSale ? "قیمت از" : "قیمت/ودیعه از"}
                  value={filters.priceMin}
                  onChange={(e) => setFilters({ ...filters, priceMin: e.target.value.replace(/[^0-9]/g, "") })}
                />
                <span className="text-[var(--ink-3)]">تا</span>
                <Input
                  inputMode="numeric"
                  dir="ltr"
                  placeholder={isSale ? "قیمت تا" : "قیمت/ودیعه تا"}
                  value={filters.priceMax}
                  onChange={(e) => setFilters({ ...filters, priceMax: e.target.value.replace(/[^0-9]/g, "") })}
                />
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Input
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="ودیعه از"
                  value={filters.priceMin}
                  onChange={(e) => setFilters({ ...filters, priceMin: e.target.value.replace(/[^0-9]/g, "") })}
                />
                <span className="text-[var(--ink-3)]">تا</span>
                <Input
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="ودیعه تا"
                  value={filters.priceMax}
                  onChange={(e) => setFilters({ ...filters, priceMax: e.target.value.replace(/[^0-9]/g, "") })}
                />
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <Input
                inputMode="numeric"
                dir="ltr"
                placeholder="اجاره ماه از"
                value={filters.rentMin}
                onChange={(e) => setFilters({ ...filters, rentMin: e.target.value.replace(/[^0-9]/g, "") })}
              />
              <span className="text-[var(--ink-3)]">تا</span>
              <Input
                inputMode="numeric"
                dir="ltr"
                placeholder="اجاره ماه تا"
                value={filters.rentMax}
                onChange={(e) => setFilters({ ...filters, rentMax: e.target.value.replace(/[^0-9]/g, "") })}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <Input
                inputMode="numeric"
                dir="ltr"
                placeholder="متراژ از"
                value={filters.sizeMin}
                onChange={(e) => setFilters({ ...filters, sizeMin: e.target.value.replace(/[^0-9]/g, "") })}
              />
              <span className="text-[var(--ink-3)]">تا</span>
              <Input
                inputMode="numeric"
                dir="ltr"
                placeholder="متراژ تا"
                value={filters.sizeMax}
                onChange={(e) => setFilters({ ...filters, sizeMax: e.target.value.replace(/[^0-9]/g, "") })}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <Input
                inputMode="numeric"
                dir="ltr"
                placeholder="زمین از"
                value={filters.landSizeMin}
                onChange={(e) => setFilters({ ...filters, landSizeMin: e.target.value.replace(/[^0-9]/g, "") })}
              />
              <span className="text-[var(--ink-3)]">تا</span>
              <Input
                inputMode="numeric"
                dir="ltr"
                placeholder="زمین تا"
                value={filters.landSizeMax}
                onChange={(e) => setFilters({ ...filters, landSizeMax: e.target.value.replace(/[^0-9]/g, "") })}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <Input
                inputMode="numeric"
                dir="ltr"
                placeholder="خواب از"
                value={filters.bedsMin}
                onChange={(e) => setFilters({ ...filters, bedsMin: e.target.value.replace(/[^0-9]/g, "") })}
              />
              <span className="text-[var(--ink-3)]">تا</span>
              <Input
                inputMode="numeric"
                dir="ltr"
                placeholder="خواب تا"
                value={filters.bedsMax}
                onChange={(e) => setFilters({ ...filters, bedsMax: e.target.value.replace(/[^0-9]/g, "") })}
              />
            </div>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <Select value={filters.appraised} onChange={(e) => setFilters({ ...filters, appraised: e.target.value })}>
              <option value="">کارشناسی (همه)</option>
              <option value="true">کارشناسی‌شده</option>
              <option value="false">کارشناسی نشده</option>
            </Select>
            <Select value={filters.listedById} onChange={(e) => setFilters({ ...filters, listedById: e.target.value })}>
              <option value="">همه مشاورها</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
            <Select value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value })}>
              <option value="">شیوه آشنایی (همه)</option>
              {CUSTOMER_SOURCE_OPTIONS.map((s) => <option key={s} value={s}>{CUSTOMER_SOURCE_LABELS[s] ?? s}</option>)}
            </Select>
            <Select value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
              <option value="newest">جدیدترین</option>
              <option value="priceAsc">ارزان‌ترین</option>
              <option value="priceDesc">گران‌ترین</option>
              <option value="sizeDesc">بزرگ‌ترین</option>
            </Select>
          </div>

          <div className="mt-2">
            <button
              type="button"
              onClick={() => setShowFlags((v) => !v)}
              className="text-[12px] font-medium text-[var(--ink-2)] hover:underline"
            >
              {showFlags ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />} فیلترهای امکانات
            </button>
            {showFlags && (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                {([
                  ["hasElevator", "آسانسور"],
                  ["hasParking", "پارکینگ"],
                  ["hasStorage", "انباری"],
                  ["hasTerrace", "تراس"],
                  ["hasRenovated", "بازسازی‌شده"],
                  ["isNewBuild", "نوساز"],
                ] as const).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-1.5 text-[13px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={filters[k]}
                      onChange={(e) => setFilters({ ...filters, [k]: e.target.checked })}
                    />
                    {label}
                  </label>
                ))}
              </div>
            )}
          </div>
            </>
          )}
        </Card>

        {loadError && <PageError message={loadError} onRetry={retry} />}
        {showSkeleton ? (
          <ListSkeleton rows={5} />
        ) : showEmpty ? (
          <EmptyState className="max-w-[560px] rounded-[16px] border border-dashed border-[var(--line-2)] bg-white px-6 py-10 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--paper-2)] border border-[var(--line)]"><Home className="size-5 text-[var(--ink-2)]" aria-hidden /></div>
            <div className="mt-3 text-[14px] font-bold">{hasActiveFilters ? "فایلی با این فیلترها یافت نشد" : "هنوز فایلی ثبت نشده است"}</div>
            <div className="mt-1 text-[13px] leading-6 text-[var(--ink-3)]">
              {hasActiveFilters ? "بازه قیمت/متراژ را باز کنید یا «همه مناطق» را بزنید." : "با دکمهٔ «ساخت فایل» اولین فایل را ثبت کنید."}
            </div>
            <div className="mt-3 flex justify-center gap-2">
              {hasActiveFilters && (
                <Button variant="outline" onClick={clearFilters}>پاک کردن فیلترها</Button>
              )}
              <Link href="/properties/new"><Button>ساخت فایل</Button></Link>
            </div>
          </EmptyState>
        ) : list.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((p) => {
              const chips = cardChips(p);
              const feats = featureBadges(p);
              const perSqm = cardPerSqmToman(p);
              return (
                <Link key={p.id} href={`/properties/${p.id}`} className="group">
                  <Card className={`h-full p-0 overflow-hidden hover:shadow-[0_8px_24px_rgba(22,26,36,0.08)] transition-shadow ${PROPERTY_TYPE_CARD[p.type] ?? ""}`}>
                    <div
                      className={`h-1.5 w-full ${p.dealType === "SALE" ? "bg-[var(--pomegranate)]" : "bg-[var(--sea)]"}`}
                    />
                    <div className="p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          {p.code && (
                            <span className="text-[12px] font-bold text-[var(--ink-2)]" dir="ltr">{p.code}</span>
                          )}
                          <Badge className={`text-[11px] ${PROPERTY_TYPE_BADGE[p.type] ?? ""}`}>{PROPERTY_TYPE_LABELS[p.type] ?? p.type}</Badge>
                          {p.isAppraised ? (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--sea-soft)] border border-[#C7E5E0] px-1.5 py-0.5 text-[11px] text-[var(--sea)] font-bold">
                              <Check className="size-3" aria-hidden /> کارشناسی
                            </span>
                          ) : (
                            <span className="rounded-full bg-[var(--paper-2)] border border-[var(--line)] px-1.5 py-0.5 text-[11px] text-[var(--ink-2)]">
                              بدون کارشناسی
                            </span>
                          )}
                          {p.isOfficeFile && (
                            <span className="rounded-full bg-[var(--pomegranate-soft)] border border-[var(--pomegranate-line)] px-1.5 py-0.5 text-[11px] text-[var(--pomegranate)] font-bold">
                              فایل دفتر
                            </span>
                          )}
                        </div>
                        <Badge
                          className={`text-[11px] ${
                            p.visibility === "RESTRICTED"
                              ? "bg-[var(--pomegranate-soft)] text-[var(--pomegranate)] border-[var(--pomegranate-line)]"
                              : "bg-[var(--sea-soft)] text-[var(--sea)] border-[#C7E5E0]"
                          }`}
                        >
                          {DEAL_TYPE_LABELS[p.dealType] ?? p.dealType}
                        </Badge>
                      </div>

                      <h3 className="mt-2 text-[14px] font-bold leading-5 line-clamp-2 group-hover:text-[var(--pomegranate)]">
                        {p.title}
                      </h3>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--ink-3)]">
                        <span className="rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-2 py-0.5">{p.region}</span>
                        {chips.map((c) => (
                          <span key={c} className="rounded-full border border-[var(--line)] bg-white px-2 py-0.5">{c}</span>
                        ))}
                      </div>

                      {feats.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {feats.map((f) => (
                            <span
                              key={f.key}
                              className="rounded-full bg-[var(--paper-2)] border border-[var(--line)] px-1.5 py-0.5 text-[11px] text-[var(--ink-2)]"
                            >
                              {f.label}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-3 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[14px] font-extrabold break-words">
                            {p.dealType === "SALE" ? (
                              <MoneyText value={p.salePriceToman} />
                            ) : (
                              <MoneyText value={p.depositToman} />
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--ink-3)] break-words">
                            {p.dealType === "SALE" ? "فروش" : "رهن"}
                            {p.dealType === "SALE" && perSqm != null ? (
                              <> · متری <MoneyText value={perSqm} /></>
                            ) : null}
                            {p.dealType === "RENT" && p.monthlyRentToman ? (
                              <> · اجاره <MoneyText value={p.monthlyRentToman} /></>
                            ) : ""}
                          </div>
                        </div>
                        <span className="shrink-0 whitespace-nowrap rounded-full border border-[var(--line)] bg-white px-2 py-0.5 text-[11px] text-[var(--ink-3)]">
                          {PROPERTY_STATUS_LABELS[p.status] ?? p.status}
                        </span>
                      </div>
                      {p.listedBy?.name && (
                        <div className="mt-2 text-[11px] text-[var(--ink-3)]">مشاور: {p.listedBy.name}</div>
                      )}
                      {p.source && (
                        <div className="mt-1 text-[11px] text-[var(--ink-3)]">منبع: {CUSTOMER_SOURCE_LABELS[p.source] ?? p.source}</div>
                      )}
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        ) : null}
        {hasMore && (
          <div className="text-center">
            <Button variant="outline" onClick={() => void loadMore()} disabled={loadingMore}>
              {loadingMore ? "در حال بارگذاری..." : `بارگذاری بیشتر (نمایش ${toFaDigits(String(list.length))} از ${toFaDigits(String(total))})`}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
