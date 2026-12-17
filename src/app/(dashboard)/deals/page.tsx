"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Handshake } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
import { MoneyText } from "@/components/ui/MoneyText";
import { PageError, PageSkeleton } from "@/components/ui/LoadState";
import { EmptyState } from "@/components/ui/EmptyState";
import { DEAL_STATUS_LABELS, DEAL_TYPE_LABELS, SESSION_CARD_OUTCOME_BADGE, SESSION_CARD_OUTCOME_LABELS, SESSION_CARD_STATUS_LABELS } from "@/lib/constants";
import { apiFetch, apiJson, errorMessage } from "@/lib/api";
import { formatJalaliShort, formatTomanCompact, toFaDigits } from "@/lib/utils";
import {
  filterSessionCardsByOutcome,
  visibleSessionCardsForDeals,
  type SessionCardListItem,
  type SessionCardOutcomeFilter,
} from "@/lib/sessionCards";
import {
  dealCommissionTotal,
  dealReceivedTotal,
  filterDeals,
  getCurrentJalaliMonthBounds,
  hasCommission,
  hasReceived,
  type AgentMonthSummary,
  type DealFilters,
  type DealListItem,
} from "@/lib/deals";

const STATUS_BADGE: Record<string, string> = {
  PENDING: "bg-[var(--paper-2)] text-[var(--ink-2)] border-[var(--line)]",
  COMPLETED: "bg-[var(--sea-soft)] text-[var(--sea)] border-[#C7E5E0]",
  CANCELED: "bg-[var(--pomegranate-soft)] text-[var(--pomegranate)] border-[var(--pomegranate-line)]",
};

const SESSION_STATUS_BADGE: Record<string, string> = {
  PENDING: "bg-[var(--paper-2)] text-[var(--ink-2)] border-[var(--line)]",
  CONFIRMED: "bg-[var(--sea-soft)] text-[var(--sea)] border-[#C7E5E0]",
  CANCELLED: "bg-[var(--pomegranate-soft)] text-[var(--pomegranate)] border-[var(--pomegranate-line)]",
};

const emptyFilters: DealFilters = { search: "", status: "", dealType: "", agentId: "" };

function priceCell(d: DealListItem) {
  if (d.property?.dealType === "RENT") {
    return (
      <div>
        <div className="text-[14px] font-extrabold">
          <MoneyText value={d.dealDepositToman} />
        </div>
        <div className="text-[11px] text-[var(--ink-3)]">
          ودیعه · اجاره <MoneyText value={d.dealMonthlyRentToman} />
        </div>
      </div>
    );
  }
  return (
    <div>
      <div className="text-[14px] font-extrabold">
        <MoneyText value={d.dealSalePriceToman} />
      </div>
      <div className="text-[11px] text-[var(--ink-3)]">فروش</div>
    </div>
  );
}

export default function DealsPage() {
  const [deals, setDeals] = useState<DealListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filters, setFilters] = useState<DealFilters>({ ...emptyFilters });
  const [isOwner, setIsOwner] = useState(false);
  const [myId, setMyId] = useState("");
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([]);
  const [sessionCards, setSessionCards] = useState<SessionCardListItem[]>([]);
  const [outcomeFilter, setOutcomeFilter] = useState<SessionCardOutcomeFilter>("all");
  const [dealsTotal, setDealsTotal] = useState(0);
  const [dealsPage, setDealsPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [listRes, me] = await Promise.all([
        apiFetch("/api/deals?page=1&limit=200"),
        apiJson<{ user: { id: string; role: string } | null }>("/api/auth/me").catch(() => ({ user: null })),
      ]);
      const list = (await listRes.json()) as DealListItem[];
      setDeals(Array.isArray(list) ? list : []);
      setDealsTotal(Number(listRes.headers.get("X-Total-Count") ?? (Array.isArray(list) ? list.length : 0)));
      setDealsPage(1);
      const owner = me.user?.role === "OWNER";
      setIsOwner(owner);
      setMyId(me.user?.id ?? "");
      if (owner) {
        try {
          const users = await apiJson<{ id: string; name: string }[]>("/api/users");
          if (Array.isArray(users)) setAgents(users.map((u) => ({ id: u.id, name: u.name })));
        } catch {
          // فهرست مشاورها اختیاری است؛ نبودنش فیلتر را خراب نمی‌کند
        }
      }
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // بارگذاری اولیه با تأخیر صفر است تا setState همگام در افکت نباشد (react-hooks/set-state-in-effect)
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // کارت‌های جلسه — جدا از لیست معامله‌ها می‌آیند؛ خطایش صفحه را خراب نمی‌کند
  useEffect(() => {
    apiJson<SessionCardListItem[]>("/api/session-cards?limit=200")
      .then((d) => setSessionCards(Array.isArray(d) ? d : []))
      .catch(() => setSessionCards([]));
  }, []);

  const bounds = useMemo(() => getCurrentJalaliMonthBounds(), []);
  // خلاصه ماه سمت سرور حساب می‌شود تا مستقل از صفحه‌بندی لیست باشد
  const [summary, setSummary] = useState({ count: 0, contractTotal: "0", commissionTotal: "0" });
  const [perAgentRows, setPerAgentRows] = useState<AgentMonthSummary[]>([]);
  useEffect(() => {
    const q = new URLSearchParams();
    if (filters.search) q.set("search", filters.search);
    if (filters.status) q.set("status", filters.status);
    if (filters.dealType) q.set("dealType", filters.dealType);
    if (filters.agentId) q.set("agentId", filters.agentId);
    const t = setTimeout(() => {
      apiJson<{
        count: number;
        contractTotal: string;
        commissionTotal: string;
        perAgent: AgentMonthSummary[];
      }>(`/api/deals/month-summary?${q.toString()}`)
        .then((d) => {
          setSummary({ count: d.count, contractTotal: d.contractTotal, commissionTotal: d.commissionTotal });
          setPerAgentRows(Array.isArray(d.perAgent) ? d.perAgent : []);
        })
        .catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [filters]);
  const perAgent = useMemo(
    // مشاور فقط ردیف خودش را می‌بیند؛ مدیر همه ردیف‌ها را
    () => (isOwner ? perAgentRows : perAgentRows.filter((r) => r.agentId === myId)),
    [perAgentRows, isOwner, myId]
  );
  const filtered = useMemo(() => filterDeals(deals, filters), [deals, filters]);
  // کارت‌های جلسه در این صفحه: مدیر همه را می‌بیند؛ مشاور فقط کارت‌های خودش را
  const visibleCards = useMemo(
    () => visibleSessionCardsForDeals(sessionCards, isOwner, myId),
    [sessionCards, isOwner, myId]
  );
  const filteredCards = useMemo(
    () => filterSessionCardsByOutcome(visibleCards, outcomeFilter),
    [visibleCards, outcomeFilter]
  );

  const showSkeleton = loading && deals.length === 0 && !loadError;
  const showEmpty = !loading && !loadError && filtered.length === 0;
  // حالت خالی: با فیلتر فعال «یافت نشد»، بدون فیلتر «هنوز ثبت نشده است»
  const hasActiveFilters = !!(filters.search || filters.status || filters.dealType || filters.agentId);

  async function loadMoreDeals() {
    setLoadingMore(true);
    try {
      const res = await apiFetch(`/api/deals?page=${dealsPage + 1}&limit=200`);
      const list = (await res.json()) as DealListItem[];
      if (Array.isArray(list)) {
        setDeals((prev) => [...prev, ...list.filter((d) => !prev.some((x) => x.id === d.id))]);
        setDealsPage((p) => p + 1);
        setDealsTotal(Number(res.headers.get("X-Total-Count") ?? dealsTotal));
      }
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  }

  function clearFilters() {
    setFilters({ ...emptyFilters });
  }

  return (
    <div>
      <Header
        title="معاملات"
        subtitle={
          loading
            ? "در حال بارگذاری..."
            : `نمایش ${toFaDigits(String(filtered.length))} از ${toFaDigits(String(dealsTotal || deals.length))} معامله`
        }
      />
      <div className="p-4 sm:p-6 space-y-4 max-w-[1200px]">
        {/* خلاصه ماه جاری — فقط قرارداد شده‌های همین ماه شمسی */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Card className="p-4">
            <div className="text-[12px] text-[var(--ink-3)]">جمع قراردادهای {bounds.label}</div>
            <div className="mt-1 text-[18px] font-extrabold tabular-nums">
              {formatTomanCompact(summary.contractTotal)}
            </div>
            <div className="mt-0.5 text-[12px] text-[var(--ink-3)]">
              {toFaDigits(String(summary.count))} معامله قرارداد شده
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-[12px] text-[var(--ink-3)]">جمع کمیسیون {bounds.label}</div>
            <div className="mt-1 text-[18px] font-extrabold tabular-nums">
              {formatTomanCompact(summary.commissionTotal)}
            </div>
            <div className="mt-0.5 text-[12px] text-[var(--ink-3)]">
              کمیسیون معامله‌های قرارداد شده همین ماه
            </div>
          </Card>
        </div>

        {/* به تفکیک مشاور — جمع قرارداد و کمیسیون همین ماه؛ مشاور فقط ردیف خودش را می‌بیند */}
        {perAgent.length > 0 && (
          <Card className="p-4">
            <div className="text-[13px] font-bold">به تفکیک مشاور</div>
            <div className="mt-0.5 text-[12px] text-[var(--ink-3)]">
              جمع قرارداد و کمیسیون {bounds.label} — فقط معامله‌های قرارداد شده
            </div>
            <div className="mt-1">
              {perAgent.map((r: AgentMonthSummary) => (
                <div
                  key={r.agentId || "unknown"}
                  className="flex flex-col gap-1.5 border-b border-[var(--line)] py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-baseline gap-2">
                    <span className="text-[14px] font-bold">{r.agentName}</span>
                    <span className="text-[12px] text-[var(--ink-3)] tabular-nums">
                      {toFaDigits(String(r.count))} معامله
                    </span>
                  </div>
                  <div className="flex gap-6">
                    <div>
                      <div className="text-[11px] text-[var(--ink-3)]">جمع قرارداد</div>
                      <div className="text-[14px] font-extrabold tabular-nums">
                        {formatTomanCompact(r.contractTotal)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--ink-3)]">جمع کمیسیون</div>
                      <div className="text-[14px] tabular-nums">
                        {formatTomanCompact(r.commissionTotal)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        <Card className="p-3 sm:p-4">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              placeholder="کد فایل یا نام مشتری..."
              aria-label="جستجوی کد فایل یا نام مشتری"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
            <Select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              aria-label="فیلتر وضعیت"
            >
              <option value="">همه وضعیت‌ها</option>
              <option value="PENDING">در انتظار</option>
              <option value="COMPLETED">قرارداد شده</option>
              <option value="CANCELED">لغو شده</option>
            </Select>
            <Select
              value={filters.dealType}
              onChange={(e) => setFilters({ ...filters, dealType: e.target.value })}
              aria-label="فیلتر فروش یا اجاره"
            >
              <option value="">فروش و اجاره</option>
              <option value="SALE">فروش</option>
              <option value="RENT">رهن و اجاره</option>
            </Select>
            {isOwner ? (
              <Select
                value={filters.agentId}
                onChange={(e) => setFilters({ ...filters, agentId: e.target.value })}
                aria-label="فیلتر مشاور"
              >
                <option value="">همه مشاورها</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            ) : (
              <div className="flex items-center text-[12px] text-[var(--ink-3)]">
                فقط معامله‌های خودتان نمایش داده می‌شود
              </div>
            )}
          </div>
          {(filters.search || filters.status || filters.dealType || filters.agentId) && (
            <div className="mt-2">
              <Button variant="outline" size="sm" onClick={clearFilters}>
                پاک کردن فیلترها
              </Button>
            </div>
          )}
        </Card>

        {loadError && <PageError message={loadError} onRetry={() => void load()} />}
        {showSkeleton ? (
          <PageSkeleton rows={4} />
        ) : showEmpty ? (
          <EmptyState className="max-w-[560px] rounded-[16px] border border-dashed border-[var(--line-2)] bg-white px-6 py-10 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--paper-2)] border border-[var(--line)]">
              <Handshake className="size-5 text-[var(--ink-2)]" aria-hidden />
            </div>
            <div className="mt-3 text-[14px] font-bold">
              {hasActiveFilters ? "معامله‌ای با این فیلترها یافت نشد" : "هنوز معامله‌ای ثبت نشده است"}
            </div>
            <div className="mt-1 text-[13px] leading-6 text-[var(--ink-3)]">
              معامله از پرونده مشتری ثبت می‌شود؛ قیمت و کمیسیون در صفحه حسابداری ویرایش می‌شود.
            </div>
            {hasActiveFilters && (
              <div className="mt-3 flex justify-center">
                <Button variant="outline" onClick={clearFilters}>
                  پاک کردن فیلترها
                </Button>
              </div>
            )}
          </EmptyState>
        ) : filtered.length > 0 ? (
          <>
            {/* جدول دسکتاپ */}
            <Card className="hidden md:block p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-start text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--line)] text-[12px] text-[var(--ink-3)]">
                      <th className="px-3 py-2.5 text-start font-bold">کد فایل</th>
                      <th className="px-3 py-2.5 text-start font-bold">ملک</th>
                      <th className="px-3 py-2.5 text-start font-bold">مشتری</th>
                      <th className="px-3 py-2.5 text-start font-bold">مشاور</th>
                      <th className="px-3 py-2.5 text-start font-bold">وضعیت</th>
                      <th className="px-3 py-2.5 text-start font-bold">قیمت</th>
                      <th className="px-3 py-2.5 text-start font-bold">کمیسیون</th>
                      <th className="px-3 py-2.5 text-start font-bold">دریافتی</th>
                      <th className="px-3 py-2.5 text-start font-bold">تاریخ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((d) => (
                      <tr key={d.id} className="border-b border-[var(--line)] last:border-0">
                        <td className="px-3 py-2.5 font-bold whitespace-nowrap" dir="ltr">
                          {d.property?.code ? toFaDigits(d.property.code) : "—"}
                        </td>
                        <td className="px-3 py-2.5">
                          {d.property ? (
                            <Link
                              href={`/properties/${d.property.id}`}
                              className="font-bold hover:text-[var(--pomegranate)]"
                            >
                              {d.property.title}
                            </Link>
                          ) : (
                            "—"
                          )}
                          <div className="text-[11px] text-[var(--ink-3)]">
                            {DEAL_TYPE_LABELS[d.property?.dealType ?? ""] ?? d.property?.dealType ?? ""}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          {d.customer ? (
                            <Link
                              href={`/customers/${d.customer.id}`}
                              className="hover:text-[var(--pomegranate)]"
                            >
                              {d.customer.name}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{d.agent?.name ?? "—"}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <Badge className={`text-[11px] ${STATUS_BADGE[d.status] ?? ""}`}>
                            {DEAL_STATUS_LABELS[d.status] ?? d.status}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{priceCell(d)}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                          {hasCommission(d) ? (
                            <MoneyText value={dealCommissionTotal(d).toString()} />
                          ) : (
                            <span className="text-[var(--ink-3)]">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                          {hasReceived(d) ? (
                            <MoneyText value={dealReceivedTotal(d).toString()} />
                          ) : (
                            <span className="text-[var(--ink-3)]">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                          {formatJalaliShort(d.contractAt ?? d.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* کارت‌های موبایل */}
            <div className="grid gap-3 md:hidden">
              {filtered.map((d) => (
                <Card key={d.id} className="p-3.5">
                  <div
                    className={`h-1.5 w-full rounded-full ${
                      d.property?.dealType === "RENT" ? "bg-[var(--sea)]" : "bg-[var(--pomegranate)]"
                    }`}
                  />
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      {d.property?.code && (
                        <span className="text-[12px] font-bold text-[var(--ink-2)]" dir="ltr">
                          {d.property.code ? toFaDigits(d.property.code) : d.property.code}
                        </span>
                      )}
                      <Badge className={`text-[11px] ${STATUS_BADGE[d.status] ?? ""}`}>
                        {DEAL_STATUS_LABELS[d.status] ?? d.status}
                      </Badge>
                    </div>
                    <span className="shrink-0 text-[11px] text-[var(--ink-3)]">
                      {DEAL_TYPE_LABELS[d.property?.dealType ?? ""] ?? ""}
                    </span>
                  </div>
                  <div className="mt-2 text-[14px] font-bold leading-5">
                    {d.property ? (
                      <Link href={`/properties/${d.property.id}`} className="hover:text-[var(--pomegranate)]">
                        {d.property.title}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-[var(--ink-3)]">
                    <span>
                      مشتری:{" "}
                      {d.customer ? (
                        <Link href={`/customers/${d.customer.id}`} className="text-[var(--ink-2)]">
                          {d.customer.name}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </span>
                    <span>مشاور: {d.agent?.name ?? "—"}</span>
                    <span className="tabular-nums">{formatJalaliShort(d.contractAt ?? d.createdAt)}</span>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-2 border-t border-[var(--line)] pt-3">
                    <div className="min-w-0">{priceCell(d)}</div>
                    <div className="shrink-0 text-end text-[12px] tabular-nums">
                      <div>
                        کمیسیون:{" "}
                        {hasCommission(d) ? (
                          <MoneyText value={dealCommissionTotal(d).toString()} />
                        ) : (
                          <span className="text-[var(--ink-3)]">—</span>
                        )}
                      </div>
                      <div className="mt-0.5">
                        دریافتی:{" "}
                        {hasReceived(d) ? (
                          <MoneyText value={dealReceivedTotal(d).toString()} />
                        ) : (
                          <span className="text-[var(--ink-3)]">—</span>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
            {deals.length < dealsTotal && (
              <div className="flex justify-center">
                <Button variant="outline" onClick={() => void loadMoreDeals()} disabled={loadingMore}>
                  {loadingMore ? "در حال بارگذاری…" : `نمایش بیشتر (${toFaDigits(String(deals.length))} از ${toFaDigits(String(dealsTotal))})`}
                </Button>
              </div>
            )}
          </>
        ) : null}

        {/* کارت‌های جلسه — همه کارت‌ها؛ قراردادها بالاتر می‌مانند؛ مشتری‌ها اینجا نمی‌آیند */}
        <Card className="p-4">
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-[13px] font-bold">کارت‌های جلسه</div>
            <span className="text-[12px] text-[var(--ink-3)] tabular-nums">
              {toFaDigits(String(filteredCards.length))} کارت
            </span>
          </div>
          <div className="mt-0.5 text-[12px] text-[var(--ink-3)]">
            همه کارت‌ها — پرشده و نشده، موفق و ناموفق
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["all", "SUCCESSFUL", "UNSUCCESSFUL", "none"] as const).map((k) => (
              <Button
                key={k}
                size="sm"
                variant={outcomeFilter === k ? "primary" : "outline"}
                onClick={() => setOutcomeFilter(k)}
              >
                {k === "all"
                  ? "همه"
                  : k === "none"
                    ? "بدون نتیجه"
                    : SESSION_CARD_OUTCOME_LABELS[k]}
                {` (${toFaDigits(String(filterSessionCardsByOutcome(visibleCards, k).length))})`}
              </Button>
            ))}
          </div>
          {filteredCards.length === 0 ? (
            <p className="mt-3 text-[13px] text-[var(--ink-3)]">
              {visibleCards.length === 0 ? "کارت جلسه‌ای نیست" : "در این دسته کارتی نیست"}
            </p>
          ) : (
            <div className="mt-1">
              {filteredCards.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-col gap-1.5 border-b border-[var(--line)] py-3 last:border-0"
                >
                  <div className="flex flex-wrap gap-2">
                    <Badge className={`text-[11px] ${SESSION_STATUS_BADGE[c.status] ?? ""}`}>
                      {SESSION_CARD_STATUS_LABELS[c.status] ?? c.status}
                    </Badge>
                    {c.outcome && (
                      <Badge className={`text-[11px] ${SESSION_CARD_OUTCOME_BADGE[c.outcome] ?? ""}`}>
                        {SESSION_CARD_OUTCOME_LABELS[c.outcome] ?? c.outcome}
                      </Badge>
                    )}
                  </div>
                  <div className="text-[14px] font-bold">
                    {c.customer?.name ?? "—"}
                    {c.property ? (
                      <span className="font-normal text-[var(--ink-2)]">
                        {" · "}
                        {c.property.code ? `${toFaDigits(c.property.code)} — ` : ""}
                        {c.property.title}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[12px] text-[var(--ink-3)]">
                    مشاور: {c.advisor?.name ?? "—"}
                    {" · "}جلسه:{" "}
                    <span className="tabular-nums">{formatJalaliShort(c.scheduledAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <p className="text-[12px] text-[var(--ink-3)]">
          این صفحه فقط نمایش است؛ ویرایش قیمت و کمیسیون در صفحه حسابداری انجام می‌شود.
        </p>
      </div>
    </div>
  );
}
