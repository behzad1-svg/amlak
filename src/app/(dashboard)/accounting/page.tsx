"use client";
import { useCallback, useEffect, useState } from "react";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/Button";
import { convertEventDigitsToFa, Label, NumberInput } from "@/components/ui/Input";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { Modal } from "@/components/ui/Modal";
import { PageError, PageSkeleton } from "@/components/ui/LoadState";
import { useRole } from "@/hooks/useRole";
import { ApiError, apiFetch, apiJson, errorMessage } from "@/lib/api";
import { formatToman, toEnDigits, toFaDigits } from "@/lib/utils";
import { isValidJalaliDate, jalaliToGregorian } from "@/lib/jalali";
import { DEFAULT_TAX_RATE_PCT } from "@/lib/constants";
import { DEFAULT_SALE_COMMISSION_PCT, splitRentSide, splitSaleSide } from "@/lib/commission";

import {
  Summary,
  ShareView,
  CommissionDeal,
  CashboxEntry,
  AgentsData,
  Tab,
  TABS,
  EditShare,
  equalSplit,
  dealHasIncome,
  sideLabels,
  DEAL_TYPE,
} from "@/components/accounting/accountingShared";
import { SummaryTab } from "@/components/accounting/SummaryTab";
import { AgentsTab } from "@/components/accounting/AgentsTab";
import { CashboxTab } from "@/components/accounting/CashboxTab";
import { CommissionPreviewModal } from "@/components/accounting/CommissionPreviewModal";
import { CommissionsTab } from "@/components/accounting/CommissionsTab";

export default function AccountingPage() {
  const { isOwner, loading: roleLoading } = useRole();
  const [tab, setTab] = useState<Tab>("summary");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [commissions, setCommissions] = useState<CommissionDeal[]>([]);
  // تب «پیگیری دریافتی‌ها» فهرست خودش را دارد (paid=unpaid) و از فیلتر تب کمیسیون‌ها اثر نمی‌پذیرد
  const [unpaid, setUnpaid] = useState<CommissionDeal[]>([]);
  const [paidFilter, setPaidFilter] = useState<"all" | "paid" | "unpaid">("all");
  const [cashbox, setCashbox] = useState<{ entries: CashboxEntry[]; balance: string; total?: number; truncated?: boolean } | null>(null);
  const [cashboxPage, setCashboxPage] = useState(1);
  const [cashboxLoadingMore, setCashboxLoadingMore] = useState(false);
  const [agents, setAgents] = useState<AgentsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tabLoading, setTabLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [settlingId, setSettlingId] = useState<string | null>(null);

  // فرم ویرایش قیمت و کمیسیون (فقط مدیر، در تب کمیسیون‌ها)
  const [editingDeal, setEditingDeal] = useState<CommissionDeal | null>(null);
  // پیش‌نمایش جزئیات کمیسیون — فقط خواندنی، بدون ورود به حالت ویرایش
  const [previewDeal, setPreviewDeal] = useState<CommissionDeal | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [editDeposit, setEditDeposit] = useState("");
  const [editRent, setEditRent] = useState("");
  // کمیسیون و دریافتی دوطرفه — هر طرف جدا: فروشنده/خریدار (اجاره: مالک/مستاجر).
  // دریافتی هر طرف کمکی برای تقسیم خودکار همان طرف است و ذخیره هم می‌شود.
  const [editSellerPercent, setEditSellerPercent] = useState("");
  const [editSellerAmount, setEditSellerAmount] = useState("");
  const [editSellerReceived, setEditSellerReceived] = useState("");
  const [editSellerShirini, setEditSellerShirini] = useState("");
  const [editSellerDiscount, setEditSellerDiscount] = useState("");
  const [editBuyerPercent, setEditBuyerPercent] = useState("");
  const [editBuyerAmount, setEditBuyerAmount] = useState("");
  const [editBuyerReceived, setEditBuyerReceived] = useState("");
  const [editBuyerShirini, setEditBuyerShirini] = useState("");
  const [editBuyerDiscount, setEditBuyerDiscount] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const [editConflict, setEditConflict] = useState<Record<string, unknown> | null>(null);

  // سهم‌بندی در مودال ویرایش (فقط مدیر)
  const [editOfficePct, setEditOfficePct] = useState("50");
  const [editOfficeShiriniPct, setEditOfficeShiriniPct] = useState("50");
  const [editShares, setEditShares] = useState<EditShare[]>([]);
  const [users, setUsers] = useState<{ id: string; name: string; role: string; active: boolean }[]>([]);
  // لیست مشاورها موقع باز شدن صفحه لود می‌شود تا کشوی انتخاب مشاور هیچ‌وقت
  // خالی نماند؛ خطای لود پنهان نمی‌شود و دکمه تلاش دوباره دارد.
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [shareSettlingId, setShareSettlingId] = useState<string | null>(null);

  // فرم صندوق
  const [entryType, setEntryType] = useState<"IN" | "OUT">("IN");
  const [entryAmount, setEntryAmount] = useState("");
  const [entryTitle, setEntryTitle] = useState("");
  const [entryNote, setEntryNote] = useState("");
  const [entryDate, setEntryDate] = useState("");
  const [entryDateError, setEntryDateError] = useState("");
  const [savingEntry, setSavingEntry] = useState(false);

  const loadBase = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [s, c, u] = await Promise.all([
        apiJson<Summary>("/api/accounting/summary"),
        apiJson<CommissionDeal[]>(`/api/accounting/commissions?paid=${paidFilter}`),
        apiJson<CommissionDeal[]>("/api/accounting/commissions?paid=unpaid"),
      ]);
      setSummary(s);
      setCommissions(c);
      setUnpaid(u);
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [paidFilter]);

  const loadCashbox = useCallback(async () => {
    setTabLoading(true);
    setLoadError(null);
    try {
      setCashbox(await apiJson<{ entries: CashboxEntry[]; balance: string; total?: number; truncated?: boolean }>("/api/accounting/cashbox?page=1&limit=200"));
      setCashboxPage(1);
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setTabLoading(false);
    }
  }, []);

  const loadMoreCashbox = async () => {
    setCashboxLoadingMore(true);
    try {
      const next = await apiJson<{ entries: CashboxEntry[]; balance: string; total?: number; truncated?: boolean }>(
        `/api/accounting/cashbox?page=${cashboxPage + 1}&limit=200`,
      );
      setCashbox((prev) =>
        prev
          ? { ...next, entries: [...prev.entries, ...next.entries.filter((e) => !prev.entries.some((x) => x.id === e.id))] }
          : next,
      );
      setCashboxPage((p) => p + 1);
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setCashboxLoadingMore(false);
    }
  };

  const loadAgents = useCallback(async () => {
    setTabLoading(true);
    setLoadError(null);
    try {
      setAgents(await apiJson<AgentsData>("/api/accounting/agents"));
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setTabLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await loadBase();
    })();
  }, [loadBase]);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setUsersError(null);
    try {
      const u = await apiJson<{ id: string; name: string; role: string; active: boolean }[]>("/api/users");
      setUsers(u.filter((x) => x.active));
    } catch (e) {
      setUsersError(errorMessage(e));
    } finally {
      setUsersLoading(false);
    }
  }, []);

  // لیست مشاورها برای کشوی سهم‌ها، موقع باز شدن صفحه (فقط مدیر — کشو فقط در مودال مدیر است)
  useEffect(() => {
    if (isOwner) void (async () => { await loadUsers(); })();
  }, [isOwner, loadUsers]);

  useEffect(() => {
    void (async () => {
      if (tab === "cashbox" && !cashbox) await loadCashbox();
      if (tab === "agents" && !agents) await loadAgents();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function toggleSettle(deal: CommissionDeal) {
    setActionError(null);
    setSettlingId(deal.id);
    try {
      await apiFetch(`/api/accounting/commissions/${deal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commissionPaid: !deal.commissionPaid }),
      });
      await loadBase();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setSettlingId(null);
    }
  }

  async function toggleShareSettle(share: ShareView) {
    if (!share.id) return;
    setActionError(null);
    setShareSettlingId(share.id);
    try {
      await apiFetch(`/api/accounting/shares/${share.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settled: !share.settled }),
      });
      await loadBase();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setShareSettlingId(null);
    }
  }

  function openEdit(deal: CommissionDeal) {
    // معامله تسویه‌شده قفل است — دکمه ویرایش برایش نشان داده نمی‌شود؛ اینجا هم سد دوم است
    if (deal.commissionPaid) return;
    setEditingDeal(deal);
    setEditPrice(deal.dealSalePriceToman ?? "");
    setEditDeposit(deal.dealDepositToman ?? "");
    setEditRent(deal.dealMonthlyRentToman ?? "");
    // پیش‌فرض فروش ۰٫۲۵٪ فقط برای معامله‌ای است که هنوز هیچ درآمدی (کمیسیون یا شیرینی) ندارد؛
    // وگرنه باز کردن فرم برای ویرایش شیرینی، کمیسیونِ ازپیش‌پرشده را ناخواسته ذخیره می‌کرد.
    const hasIncome = dealHasIncome(deal);
    const isSale = deal.property.dealType === "SALE";
    // طرف فروشنده: فیلد طرفی اگر هست، وگرنه تک‌کمیسیون قدیمی همان طرف فروشنده است
    // (جمع کل عوض نمی‌شود)؛ معامله تازه در فروش هر دو طرف ۰٫۲۵٪ پیش‌فرض می‌گیرد.
    setEditSellerPercent(
      deal.sellerCommissionPercent != null
        ? String(deal.sellerCommissionPercent)
        : deal.commissionPercent != null
          ? String(deal.commissionPercent)
          : !hasIncome && isSale
            ? "0.25"
            : "",
    );
    setEditBuyerPercent(deal.buyerCommissionPercent != null ? String(deal.buyerCommissionPercent) : !hasIncome && isSale ? "0.25" : "");
    setEditSellerAmount(
      deal.sellerCommissionToman ??
        deal.commissionToman ??
        (!hasIncome && isSale && deal.dealSalePriceToman ? (calcCommissionAmount(deal.dealSalePriceToman, "0.25") ?? "") : ""),
    );
    setEditBuyerAmount(
      deal.buyerCommissionToman ??
        (!hasIncome && isSale && deal.dealSalePriceToman ? (calcCommissionAmount(deal.dealSalePriceToman, "0.25") ?? "") : ""),
    );
    setEditSellerReceived(deal.sellerReceivedToman ?? "");
    setEditBuyerReceived(deal.buyerReceivedToman ?? "");
    setEditSellerShirini(deal.sellerShiriniToman ?? "");
    setEditBuyerShirini(deal.buyerShiriniToman ?? "");
    setEditSellerDiscount(deal.sellerDiscountToman ?? deal.discountToman ?? "");
    setEditBuyerDiscount(deal.buyerDiscountToman ?? "");
    setEditError("");
    // سهم‌بندی: اگر سهم واقعی دارد همان را بیاور؛ وگرنه پیش‌فرض دفتر ۵۰٪ + مشاور معامله ۵۰٪ —
    // چه کمیسیون داشته باشد چه هنوز «تعیین نشده» باشد؛ وگرنه با محاسبه خودکار مبلغ از روی
    // قیمت × درصد، بخش سهم‌بندی با دفتر ۵۰٪ تنها و هشدار مجموع ۵۰٪ باز می‌شد.
    // هر سهم دو درصد جدا دارد (کمیسیون و شیرینی)؛ خالیِ ذخیره‌شده یعنی همان درصد کمیسیون.
    const realShares = deal.shares.filter((s) => !s.virtual);
    if (realShares.length > 0) {
      setEditOfficePct(deal.officePct != null ? String(deal.officePct) : "50");
      setEditOfficeShiriniPct(
        deal.officeShiriniPct != null ? String(deal.officeShiriniPct) : deal.officePct != null ? String(deal.officePct) : "50",
      );
      setEditShares(
        realShares.map((s, i) => ({
          key: `s-${s.id ?? i}`,
          userId: s.userId,
          name: s.name,
          pct: String(s.pct),
          shiriniPct: s.shiriniPct != null ? String(s.shiriniPct) : String(s.pct),
          isExternal: s.isExternal,
        }))
      );
    } else {
      setEditOfficePct("50");
      setEditOfficeShiriniPct("50");
      setEditShares([{ key: "s-new-0", userId: deal.agent.id, name: deal.agent.name, pct: "50", shiriniPct: "50", isExternal: false }]);
    }
    // لیست کاربران برای انتخاب مشاور در سهم‌ها — موقع باز شدن صفحه لود شده؛
    // اگر خالی است (لود نشده یا خطا خورده) اینجا دوباره تلاش می‌شود.
    if (users.length === 0 && !usersLoading) void loadUsers();
  }

  // تقسیم مساوی خودکار — فقط پیش‌فرض است؛ درصد دستی تا وقتی ترکیب عوض نشود می‌ماند.
  // با اضافه/حذف سهم یا عوض شدن سهم دفتر دوباره مساوی تقسیم می‌شود؛ تایپ دستی درصد، بقیه را عوض نمی‌کند.
  // هر دو مبنا جدا مساوی تقسیم می‌شوند: کمیسیون از (۱۰۰ − سهم دفتر از کمیسیون) و شیرینی از (۱۰۰ − سهم دفتر از شیرینی).
  function resplitShares(officePctStr: string, officeShiriniPctStr: string, shares: EditShare[]): EditShare[] {
    const office = Number(toEnDigits(officePctStr).replace(/[^0-9.]/g, "")) || 0;
    const officeShirini = Number(toEnDigits(officeShiriniPctStr).replace(/[^0-9.]/g, "")) || 0;
    const pcts = equalSplit(office, shares.length);
    const shiriniPcts = equalSplit(officeShirini, shares.length);
    return shares.map((s, i) => ({ ...s, pct: String(pcts[i] ?? 0), shiriniPct: String(shiriniPcts[i] ?? 0) }));
  }

  function onEditOfficePct(v: string) {
    const clean = toEnDigits(v).replace(/[^0-9.]/g, "");
    setEditOfficePct(clean);
    setEditShares((prev) => resplitShares(clean, editOfficeShiriniPct, prev));
  }

  function onEditOfficeShiriniPct(v: string) {
    const clean = toEnDigits(v).replace(/[^0-9.]/g, "");
    setEditOfficeShiriniPct(clean);
    setEditShares((prev) => resplitShares(editOfficePct, clean, prev));
  }

  function addShareRow(isExternal: boolean) {
    setEditShares((prev) => {
      const next: EditShare[] = [...prev];
      if (isExternal) {
        next.push({ key: `s-new-${Date.now()}`, userId: null, name: "", pct: "0", shiriniPct: "0", isExternal: true });
      } else {
        const used = new Set(prev.map((s) => s.userId));
        // پیش‌فرض: مشاور خود معامله، اگر هنوز سهمی ندارد؛ وگرنه اولین مشاور آزاد
        const dealAgent =
          editingDeal && !used.has(editingDeal.agent.id) ? users.find((u) => u.id === editingDeal.agent.id) : undefined;
        const firstFree = dealAgent ?? users.find((u) => !used.has(u.id));
        next.push({
          key: `s-new-${Date.now()}`,
          userId: firstFree?.id ?? "",
          name: firstFree?.name ?? "",
          pct: "0",
          shiriniPct: "0",
          isExternal: false,
        });
      }
      return resplitShares(editOfficePct, editOfficeShiriniPct, next);
    });
  }

  function removeShareRow(key: string) {
    setEditShares((prev) => resplitShares(editOfficePct, editOfficeShiriniPct, prev.filter((s) => s.key !== key)));
  }

  function onSharePct(key: string, v: string) {
    const clean = toEnDigits(v).replace(/[^0-9.]/g, "");
    setEditShares((prev) => prev.map((s) => (s.key === key ? { ...s, pct: clean } : s)));
  }

  function onShareShiriniPct(key: string, v: string) {
    const clean = toEnDigits(v).replace(/[^0-9.]/g, "");
    setEditShares((prev) => prev.map((s) => (s.key === key ? { ...s, shiriniPct: clean } : s)));
  }

  function onShareUser(key: string, userId: string) {
    setEditShares((prev) =>
      prev.map((s) => {
        if (s.key !== key) return s;
        const u = users.find((x) => x.id === userId);
        return { ...s, userId, name: u?.name ?? "" };
      })
    );
  }

  /** مجموع دو سهم‌بندی جدا: کمیسیون و شیرینی — هر دو باید دقیقاً ۱۰۰٪ شوند. */
  function sharesTotal(): { commission: number; shirini: number } {
    const office = Number(toEnDigits(editOfficePct).replace(/[^0-9.]/g, "")) || 0;
    const officeShirini = Number(toEnDigits(editOfficeShiriniPct).replace(/[^0-9.]/g, "")) || 0;
    return {
      commission: office + editShares.reduce((t, s) => t + (Number(toEnDigits(s.pct).replace(/[^0-9.]/g, "")) || 0), 0),
      shirini: officeShirini + editShares.reduce((t, s) => t + (Number(toEnDigits(s.shiriniPct).replace(/[^0-9.]/g, "")) || 0), 0),
    };
  }

  // بنر خطای مجموع، زنده با هر ویرایش به‌روز می‌شود: وقتی هر دو مجموع درست شد پاک می‌شود،
  // و تا وقتی غلط است عدد تازه را نشان می‌دهد — نه عدد لحظه ذخیره.
  useEffect(() => {
    void (async () => {
      if (!editError.startsWith("مجموع سهم دفتر")) return;
      const total = sharesTotal();
      if (Math.abs(total.commission - 100) < 0.01 && Math.abs(total.shirini - 100) < 0.01) {
        setEditError("");
      } else {
        setEditError(
          `مجموع سهم دفتر و سهم‌ها باید دقیقاً ۱۰۰٪ شود (کمیسیون الان ${toFaDigits(String(Math.round(total.commission * 100) / 100))}٪، شیرینی ${toFaDigits(String(Math.round(total.shirini * 100) / 100))}٪ است)`,
        );
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editOfficePct, editOfficeShiriniPct, editShares]);

  // وقتی برای اولین بار مبلغ یا شیرینی یک طرف وارد می‌شود، سهم‌بندی با پیش‌فرض دفتر ۵۰٪ + مشاور معامله ۵۰٪ پر می‌شود
  function ensureSharesDefault() {
    if (editShares.length === 0 && editingDeal && !editingDeal.shares.some((s) => !s.virtual)) {
      setEditShares([{ key: "s-new-0", userId: editingDeal.agent.id, name: editingDeal.agent.name, pct: "50", shiriniPct: "50", isExternal: false }]);
    }
  }

  function onEditSideAmount(side: "seller" | "buyer", v: string) {
    const clean = toEnDigits(v).replace(/[^0-9]/g, "");
    if (side === "seller") setEditSellerAmount(clean);
    else setEditBuyerAmount(clean);
    if (clean !== "") ensureSharesDefault();
  }

  // شیرینی‌ها مثل مبلغ کمیسیون‌اند: عدد فارسی تمیز می‌شود؛ با اولین ورود، سهم‌بندی پیش‌فرض پر می‌شود
  function onEditSellerShirini(v: string) {
    const clean = toEnDigits(v).replace(/[^0-9]/g, "");
    setEditSellerShirini(clean);
    if (clean !== "" && editShares.length === 0 && editingDeal && !editingDeal.shares.some((s) => !s.virtual)) {
      setEditShares([{ key: "s-new-0", userId: editingDeal.agent.id, name: editingDeal.agent.name, pct: "50", shiriniPct: "50", isExternal: false }]);
    }
  }

  function onEditBuyerShirini(v: string) {
    const clean = toEnDigits(v).replace(/[^0-9]/g, "");
    setEditBuyerShirini(clean);
    if (clean !== "" && editShares.length === 0 && editingDeal && !editingDeal.shares.some((s) => !s.virtual)) {
      setEditShares([{ key: "s-new-0", userId: editingDeal.agent.id, name: editingDeal.agent.name, pct: "50", shiriniPct: "50", isExternal: false }]);
    }
  }

  // تخفیف هر طرف مثل شیرینی عدد تمیز می‌شود؛ از مبنای تقسیم کم می‌شود ولی از مالیات همان طرف کم نمی‌شود
  function onEditSideDiscount(side: "seller" | "buyer", v: string) {
    const clean = toEnDigits(v).replace(/[^0-9]/g, "");
    if (side === "seller") setEditSellerDiscount(clean);
    else setEditBuyerDiscount(clean);
  }

  // تقسیم خودکار دریافتی یک طرف: کمیسیون همان طرف (فروش: درصد همان طرف × قیمت
  // فروش — درصدِ تایپ‌شدهٔ همان طرف، نه پیش‌فرض؛ اجاره: فرمول رهن و اجاره) و
  // مالیات ۱۰٪ فقط روی همان کمیسیون؛ بقیهٔ دریافتی شیرینی همان طرف است و اگر
  // دریافتی کمتر از کمیسیون + مالیات باشد، کمبودش تخفیف همان طرف می‌شود
  // (مالیات همیشه روی کمیسیون کامل حساب می‌شود، تخفیف از مالیات کم نمی‌کند).
  // وارد کردن دریافتی هرگز درصد همان طرف را عوض نمی‌کند.
  // price/deposit/rent/percent تازه‌تایپ‌شده را می‌توان به‌عنوان override داد چون state هنوز به‌روز نشده است
  function applySideReceived(
    side: "seller" | "buyer",
    receivedStr: string,
    override?: { price?: string; deposit?: string; rent?: string; percent?: string },
  ) {
    if (!editingDeal) return;
    const received = Number(receivedStr);
    if (!Number.isFinite(received) || received <= 0) return;
    const isSale = editingDeal.property.dealType === "SALE";
    let split: { commission: number; vat: number; shirini: number; discount: number } | null = null;
    if (isSale) {
      const price = Number(override?.price ?? editPrice);
      if (!Number.isFinite(price) || price <= 0) return;
      const pctRaw = override?.percent ?? (side === "seller" ? editSellerPercent : editBuyerPercent);
      const pctNum = Number(pctRaw);
      const usePct =
        pctRaw !== "" && Number.isFinite(pctNum) && pctNum >= 0 && pctNum <= 100 ? pctNum : DEFAULT_SALE_COMMISSION_PCT;
      split = splitSaleSide(price, received, usePct);
      if (split.commission <= 0) return;
    } else {
      const dep = Number(override?.deposit ?? editDeposit);
      const rent = Number(override?.rent ?? editRent);
      if (!Number.isFinite(dep) || !Number.isFinite(rent)) return;
      split = splitRentSide(dep, rent, received);
      if (split.commission <= 0) return;
    }
    if (side === "seller") {
      setEditSellerAmount(String(split.commission));
      setEditSellerShirini(String(split.shirini));
      setEditSellerDiscount(String(split.discount));
    } else {
      setEditBuyerAmount(String(split.commission));
      setEditBuyerShirini(String(split.shirini));
      setEditBuyerDiscount(String(split.discount));
    }
    ensureSharesDefault();
  }

  function onEditSideReceived(side: "seller" | "buyer", v: string) {
    const clean = toEnDigits(v).replace(/[^0-9]/g, "");
    if (side === "seller") setEditSellerReceived(clean);
    else setEditBuyerReceived(clean);
    if (clean !== "") applySideReceived(side, clean);
  }

  // محاسبه خودکار مبلغ کمیسیون از درصد × قیمت فروش (فقط فروش؛ اجاره دستی است).
  // فقط موقع تایپ قیمت یا درصد حساب می‌شود، پس مبلغ دستیِ ذخیره‌شده با باز شدن فرم عوض نمی‌شود.
  function calcCommissionAmount(price: string, percent: string): string | null {
    if (price === "" || percent === "") return null;
    const p = Number(price);
    const pc = Number(percent);
    if (!Number.isFinite(p) || !Number.isFinite(pc) || pc < 0 || pc > 100 || p <= 0) return null;
    return String(Math.round((p * pc) / 100));
  }

  function onEditPrice(v: string) {
    const clean = toEnDigits(v).replace(/[^0-9]/g, "");
    setEditPrice(clean);
    if (editingDeal?.property.dealType === "SALE") {
      // اگر دریافتی یک طرف وارد شده، تقسیم همان طرف با درصد خودش دوباره حساب می‌شود؛
      // وگرنه مثل قبل درصد × قیمت برای هر طرف
      for (const side of ["seller", "buyer"] as const) {
        const received = side === "seller" ? editSellerReceived : editBuyerReceived;
        if (received !== "") {
          applySideReceived(side, received, { price: clean });
        } else {
          const pct = side === "seller" ? editSellerPercent : editBuyerPercent;
          const next = calcCommissionAmount(clean, pct);
          if (next !== null) {
            if (side === "seller") setEditSellerAmount(next);
            else setEditBuyerAmount(next);
          }
        }
      }
    }
  }

  // ودیعه/اجاره عوض شود، تقسیم دریافتی طرف‌هایی که دریافتی دارند دوباره حساب می‌شود
  function onEditDepositRent(v: string, which: "deposit" | "rent") {
    const clean = toEnDigits(v).replace(/[^0-9]/g, "");
    if (which === "deposit") setEditDeposit(clean);
    else setEditRent(clean);
    if (editingDeal?.property.dealType === "RENT") {
      for (const side of ["seller", "buyer"] as const) {
        const received = side === "seller" ? editSellerReceived : editBuyerReceived;
        if (received !== "") applySideReceived(side, received, which === "deposit" ? { deposit: clean } : { rent: clean });
      }
    }
  }

  function onEditSidePercent(side: "seller" | "buyer", v: string) {
    // اعشار قبول می‌کند (۰٫۲۵)؛ ممیز فارسی ٫ هم به نقطه تبدیل می‌شود؛ حداکثر ۲ رقم اعشار
    let clean = toEnDigits(v).replace(/٫/g, ".").replace(/[^0-9.]/g, "");
    const dot = clean.indexOf(".");
    if (dot !== -1) clean = clean.slice(0, dot + 1) + clean.slice(dot + 1).replace(/\./g, "").slice(0, 2);
    if (side === "seller") setEditSellerPercent(clean);
    else setEditBuyerPercent(clean);
    if (editingDeal?.property.dealType === "SALE") {
      const next = calcCommissionAmount(editPrice, clean);
      if (next !== null) {
        if (side === "seller") setEditSellerAmount(next);
        else setEditBuyerAmount(next);
      }
      // اگر دریافتی همان طرف وارد شده، با درصد تازه شیرینی/تخفیف هم دوباره حساب می‌شود
      const received = side === "seller" ? editSellerReceived : editBuyerReceived;
      if (received !== "") applySideReceived(side, received, { percent: clean });
    }
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDeal) return;
    setEditError("");
    const isSaleForEdit = editingDeal.property.dealType === "SALE";
    if (isSaleForEdit) {
      for (const [label, v] of [
        [sideLabels("SALE").seller, editSellerPercent],
        [sideLabels("SALE").buyer, editBuyerPercent],
      ] as const) {
        if (v !== "") {
          const pct = Number(v);
          if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
            setEditError(`درصد کمیسیون ${label} باید بین ۰ تا ۱۰۰ باشد`);
            return;
          }
        }
      }
    }
    // سهم‌بندی: هر درصد دستی قابل تغییر است؛ فقط هر دو مجموع باید دقیقاً ۱۰۰٪ شود
    const hasRealShares = editingDeal.shares.some((s) => !s.virtual);
    const sharesLocked = editingDeal.shares.some((s) => !s.virtual && s.settled);
    // درآمد قابل‌تقسیم (خالص) = کمیسیون دو طرف + هر دو شیرینی منهای تخفیف دو طرف؛ خالی یعنی صفر
    const editSellerAmountNum = Number(editSellerAmount) || 0;
    const editBuyerAmountNum = Number(editBuyerAmount) || 0;
    const editSellerDiscountNum = Number(editSellerDiscount) || 0;
    const editBuyerDiscountNum = Number(editBuyerDiscount) || 0;
    const editHasIncome =
      editSellerAmount !== "" || editBuyerAmount !== "" || editSellerShirini !== "" || editBuyerShirini !== "";
    const editTotal =
      editSellerAmountNum + editBuyerAmountNum + (Number(editSellerShirini) || 0) + (Number(editBuyerShirini) || 0);
    const editDiscountNum = editSellerDiscountNum + editBuyerDiscountNum;
    // تخفیف هر طرف نمی‌تواند بیشتر از کمیسیون همان طرف باشد (مالیات همیشه روی کمیسیون کامل است)
    if (editSellerDiscountNum > editSellerAmountNum) {
      setEditError("تخفیف فروشنده نمی‌تواند بیشتر از کمیسیون فروشنده باشد");
      return;
    }
    if (editBuyerDiscountNum > editBuyerAmountNum) {
      setEditError("تخفیف خریدار نمی‌تواند بیشتر از کمیسیون خریدار باشد");
      return;
    }
    // تخفیف نمی‌تواند بیشتر از جمع ناخالص (کمیسیون + شیرینی‌ها) باشد — خالص منفی نشود
    if (editDiscountNum > editTotal) {
      setEditError("تخفیف نمی‌تواند بیشتر از جمع کمیسیون و شیرینی باشد");
      return;
    }
    const editNet = editTotal - editDiscountNum;
    let shareBody: Record<string, unknown> = {};
    if (!editHasIncome && hasRealShares) {
      // خالی کردن کمیسیون و شیرینی، سهم‌بندی را هم پاک می‌کند (مگر سهمی تسویه شده باشد)
      if (sharesLocked) {
        setEditError("سهمی تسویه شده است؛ برای تغییر اول تسویه را برگردانید");
        return;
      }
      shareBody = { officePct: 100, officeShiriniPct: 100, shares: [] };
    } else if (editHasIncome && !sharesLocked) {
      if (editNet <= 0) {
        setEditError("جمع خالص (کمیسیون و شیرینی منهای تخفیف) باید بیشتر از صفر باشد");
        return;
      }
      const office = Number(toEnDigits(editOfficePct).replace(/[^0-9.]/g, ""));
      if (!Number.isFinite(office) || office < 0 || office > 100) {
        setEditError("سهم دفتر از کمیسیون باید بین ۰ تا ۱۰۰ باشد");
        return;
      }
      const officeShirini = Number(toEnDigits(editOfficeShiriniPct).replace(/[^0-9.]/g, ""));
      if (!Number.isFinite(officeShirini) || officeShirini < 0 || officeShirini > 100) {
        setEditError("سهم دفتر از شیرینی باید بین ۰ تا ۱۰۰ باشد");
        return;
      }
      if (editShares.length === 0 && (office < 100 || officeShirini < 100)) {
        setEditError("مجموع سهم دفتر و سهم‌ها باید دقیقاً ۱۰۰٪ شود");
        return;
      }
      const total = sharesTotal();
      if (Math.abs(total.commission - 100) >= 0.01 || Math.abs(total.shirini - 100) >= 0.01) {
        setEditError(
          `مجموع سهم دفتر و سهم‌ها باید دقیقاً ۱۰۰٪ شود (کمیسیون الان ${toFaDigits(String(Math.round(total.commission * 100) / 100))}٪، شیرینی ${toFaDigits(String(Math.round(total.shirini * 100) / 100))}٪ است)`,
        );
        return;
      }
      const seen = new Set<string>();
      for (const s of editShares) {
        const pct = Number(toEnDigits(s.pct).replace(/[^0-9.]/g, ""));
        if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
          setEditError("درصد سهم هر مشاور باید بیشتر از صفر و حداکثر ۱۰۰ باشد");
          return;
        }
        const shiriniPct = Number(toEnDigits(s.shiriniPct).replace(/[^0-9.]/g, ""));
        if (!Number.isFinite(shiriniPct) || shiriniPct < 0 || shiriniPct > 100) {
          setEditError("درصد شیرینی هر سهم باید بین ۰ تا ۱۰۰ باشد");
          return;
        }
        if (s.isExternal) {
          if (!s.name.trim()) {
            setEditError("نام همکار بیرونی را وارد کنید");
            return;
          }
        } else {
          if (!s.userId) {
            setEditError("برای همه ردیف‌های سهم، مشاور انتخاب کنید");
            return;
          }
          if (seen.has(s.userId)) {
            setEditError("یک مشاور نمی‌تواند دو سهم در یک معامله داشته باشد");
            return;
          }
          seen.add(s.userId);
        }
      }
      shareBody = {
        officePct: office,
        officeShiriniPct: officeShirini,
        shares: editShares.map((s) =>
          s.isExternal
            ? {
                name: s.name.trim(),
                pct: Number(toEnDigits(s.pct).replace(/[^0-9.]/g, "")),
                shiriniPct: Number(toEnDigits(s.shiriniPct).replace(/[^0-9.]/g, "")),
              }
            : {
                userId: s.userId,
                pct: Number(toEnDigits(s.pct).replace(/[^0-9.]/g, "")),
                shiriniPct: Number(toEnDigits(s.shiriniPct).replace(/[^0-9.]/g, "")),
              }
        ),
      };
    }
    setEditSaving(true);
    try {
      const isSale = editingDeal.property.dealType === "SALE";
      const money = (v: string): string | null => (v === "" ? null : toEnDigits(v).replace(/[^0-9]/g, ""));
      const body: Record<string, unknown> = {
        sellerCommissionToman: money(editSellerAmount),
        sellerCommissionPercent: !isSale || editSellerPercent === "" ? null : Number(editSellerPercent),
        buyerCommissionToman: money(editBuyerAmount),
        buyerCommissionPercent: !isSale || editBuyerPercent === "" ? null : Number(editBuyerPercent),
        sellerReceivedToman: money(editSellerReceived),
        buyerReceivedToman: money(editBuyerReceived),
        sellerShiriniToman: money(editSellerShirini),
        buyerShiriniToman: money(editBuyerShirini),
        // بدون درآمد، تخفیف هم معنا ندارد و پاک می‌شود (مثل سهم‌بندی)
        sellerDiscountToman: !editHasIncome ? null : money(editSellerDiscount),
        buyerDiscountToman: !editHasIncome ? null : money(editBuyerDiscount),
        ...shareBody,
      };
      if (isSale) body.dealSalePriceToman = editPrice === "" ? null : toEnDigits(editPrice).replace(/[^0-9]/g, "");
      else {
        body.dealDepositToman = editDeposit === "" ? null : toEnDigits(editDeposit).replace(/[^0-9]/g, "");
        body.dealMonthlyRentToman = editRent === "" ? null : toEnDigits(editRent).replace(/[^0-9]/g, "");
      }
      if (editingDeal.updatedAt) body.expectedUpdatedAt = editingDeal.updatedAt;
      await apiFetch(`/api/deals/${editingDeal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setEditingDeal(null);
      setEditConflict(null);
      await loadBase();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.data?.code === "CONFLICT" && err.data.current) {
        setEditConflict(err.data.current as Record<string, unknown>);
      }
      setEditError(errorMessage(err));
    } finally {
      setEditSaving(false);
    }
  }

  async function submitEntry(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setEntryDateError("");
    // تاریخ شمسی «۱۴۰۵/۰۸/۲۵»؛ خالی یعنی امروز (مثل قبل)
    let occurredAt: string | null = null;
    const rawDate = toEnDigits(entryDate).trim();
    if (rawDate !== "") {
      const m = rawDate.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
      if (!m || !isValidJalaliDate(Number(m[1]), Number(m[2]), Number(m[3]))) {
        setEntryDateError("تاریخ شمسی معتبر نیست؛ مثل ۱۴۰۵/۰۸/۲۵ بنویسید");
        return;
      }
      occurredAt = jalaliToGregorian(Number(m[1]), Number(m[2]), Number(m[3])).toISOString();
    }
    setSavingEntry(true);
    try {
      await apiFetch("/api/accounting/cashbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: entryType,
          amount: toEnDigits(entryAmount).replace(/[^0-9]/g, ""),
          title: entryTitle,
          note: entryNote || null,
          occurredAt,
        }),
      });
      setEntryAmount("");
      setEntryTitle("");
      setEntryNote("");
      setEntryDate("");
      setEntryDateError("");
      await loadCashbox();
      await loadBase();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setSavingEntry(false);
    }
  }

  // نرخ مالیات ارزش افزوده از خلاصه می‌آید؛ تا پیش از بارگذاری، پیش‌فرض
  const taxRate = summary?.taxRatePct ?? DEFAULT_TAX_RATE_PCT;
  // نرخ معاملهٔ در حال ویرایش — مهرشده، وگرنه نرخ جاری (m-16): اگر مدیر
  // نرخ را عوض کرده باشد، همین معامله مالیاتِ زمان ثبتش را نشان می‌دهد.
  const editTaxRate = editingDeal?.taxRatePct ?? taxRate;

  // مبلغ‌های فرم ویرایش — هر طرف جدا (خالی یعنی صفر)
  const editSellerAmountNum = Number(editSellerAmount) || 0;
  const editBuyerAmountNum = Number(editBuyerAmount) || 0;
  const editCommissionTotal = editSellerAmountNum + editBuyerAmountNum;
  const editShiriniTotal = (Number(editSellerShirini) || 0) + (Number(editBuyerShirini) || 0);
  const editDiscountTotal = (Number(editSellerDiscount) || 0) + (Number(editBuyerDiscount) || 0);
  const editSellerVat = Math.round((editSellerAmountNum * editTaxRate) / 100);
  const editBuyerVat = Math.round((editBuyerAmountNum * editTaxRate) / 100);

  // مبنای پیش‌نمایش سهم‌بندی در فرم ویرایش: کمیسیون دو طرف + هر دو شیرینی منهای تخفیف دو طرف
  const editSplitBase = editCommissionTotal + editShiriniTotal - editDiscountTotal;
  // دو مبنای مستقل تقسیم در پیش‌نمایش — مثل سرور: تخفیف اول از کمیسیون کم می‌شود،
  // اضافه‌اش از شیرینی؛ جمعشان دقیقاً مبنای تقسیم است.
  const editCommissionPool = Math.max(0, editCommissionTotal - editDiscountTotal);
  const editShiriniPool = Math.max(0, editShiriniTotal - Math.max(0, editDiscountTotal - editCommissionTotal));

  // جمع ناخالص (کمیسیون + هر دو شیرینی) و خطاهای زنده تخفیف: تخفیف بیشتر از جمع ناخالص
  // همان خطای سرور است، ولی همان‌جا در فرم نشان داده می‌شود و ذخیره قفل می‌شود؛
  // چون از state مشتق شده، با برگشتن تخفیف به حد مجاز خودش پاک می‌شود.
  const editGross = editCommissionTotal + editShiriniTotal;
  const editDiscountOverGross = editDiscountTotal > editGross;
  const editSellerDiscountOver = (Number(editSellerDiscount) || 0) > editSellerAmountNum;
  const editBuyerDiscountOver = (Number(editBuyerDiscount) || 0) > editBuyerAmountNum;


  /** مالیات فرم ویرایش روی کمیسیون کل فعلی حساب می‌شود (نه روی مبنای خالص). */
  const editTax = editSellerVat + editBuyerVat;

  /** تفکیک سهم به کمیسیون و شیرینی در پیش‌نمایش فرم ویرایش — مثل سرور: دو درصد
   *  جدا روی دو مبنای مستقل؛ وقتی درصد شیرینی برابر درصد کمیسیون است، مبلغ
   *  دقیقاً مثل قبل روی مبنای کل حساب می‌شود. */
  function editShareParts(pct: number, shiriniPct: number): { amount: number; commission: number; shirini: number } {
    const commission = Math.round((editCommissionPool * pct) / 100);
    if (shiriniPct === pct) {
      const amount = editSplitBase <= 0 ? 0 : Math.round((editSplitBase * pct) / 100);
      return { amount, commission, shirini: amount - commission };
    }
    const shirini = Math.round((editShiriniPool * shiriniPct) / 100);
    return { amount: commission + shirini, commission, shirini };
  }

  const editOfficePctNum = Number(toEnDigits(editOfficePct).replace(/[^0-9.]/g, "")) || 0;
  const editOfficeShiriniPctNum = Number(toEnDigits(editOfficeShiriniPct).replace(/[^0-9.]/g, "")) || 0;
  const editOfficeParts = editShareParts(editOfficePctNum, editOfficeShiriniPctNum);

  /** فرم یک طرف معامله در مودال ویرایش: دریافتی، درصد و مبلغ کمیسیون، شیرینی و تخفیف همان طرف. */
  function renderSideForm(side: "seller" | "buyer") {
    const labels = editingDeal ? sideLabels(editingDeal.property.dealType) : { seller: "فروشنده", buyer: "خریدار" };
    const label = side === "seller" ? labels.seller : labels.buyer;
    const isSale = editingDeal?.property.dealType === "SALE";
    const received = side === "seller" ? editSellerReceived : editBuyerReceived;
    const percent = side === "seller" ? editSellerPercent : editBuyerPercent;
    const amount = side === "seller" ? editSellerAmount : editBuyerAmount;
    const shirini = side === "seller" ? editSellerShirini : editBuyerShirini;
    const discount = side === "seller" ? editSellerDiscount : editBuyerDiscount;
    const split = sideReceivedSplit(side);
    const discountOver = side === "seller" ? editSellerDiscountOver : editBuyerDiscountOver;
    const amountNum = side === "seller" ? editSellerAmountNum : editBuyerAmountNum;
    const vat = side === "seller" ? editSellerVat : editBuyerVat;
    return (
      <div className="rounded-[12px] border border-[var(--line)] bg-[#fafcfe] p-3 space-y-3">
        <b className="text-[13px]">طرف {label}</b>
        <MoneyInput
          label={`دریافتی از ${label} (تومان)`}
          value={received}
          onChange={(v) => onEditSideReceived(side, v)}
          placeholder="مثلا ۵۰۰۰۰۰۰۰"
          hint={`مبلغ دریافتی از ${label} را بزنید؛ کمیسیون، مالیات و شیرینی ${label} خودکار پر می‌شود`}
        />
        {split && split.commission > 0 && (
          <div className="rounded-[12px] border border-[var(--line)] bg-[var(--paper-2)] p-3 text-[13px] space-y-1">
            <div>دریافتی: {formatToman(received)}</div>
            <div>
              کمیسیون
              {isSale ? ` (${toFaDigits(percent !== "" ? percent : String(DEFAULT_SALE_COMMISSION_PCT))}٪ قیمت فروش)` : ""}:{" "}
              {formatToman(split.commission)}
            </div>
            <div>مالیات ارزش افزوده ({toFaDigits(String(editTaxRate))}٪ کمیسیون): {formatToman(split.vat)}</div>
            <div>شیرینی (بقیه دریافتی): {formatToman(split.shirini)}</div>
            {split.discount > 0 && <div>تخفیف (کمبود دریافتی نسبت به کمیسیون + مالیات): {formatToman(split.discount)}</div>}
          </div>
        )}
        {isSale && (
          <div>
            <Label htmlFor={`f-editPercent-${side}`}>درصد کمیسیون {label} (۰ تا ۱۰۰)</Label>
            <NumberInput
              id={`f-editPercent-${side}`}
              className="mt-1"
              value={percent}
              onChange={(e) => onEditSidePercent(side, e.target.value)}
              placeholder="مثلا ۰٫۲۵"
              allowDecimal
            />
          </div>
        )}
        <MoneyInput
          label={`مبلغ کمیسیون ${label} (تومان)`}
          value={amount}
          onChange={(v) => onEditSideAmount(side, v)}
          placeholder="مثلا ۲۸۷۵۰۰۰۰"
          hint="خالی بماند یعنی بدون کمیسیون"
        />
        <MoneyInput
          label={`شیرینی ${label} (تومان)`}
          value={shirini}
          onChange={(v) => (side === "seller" ? onEditSellerShirini(v) : onEditBuyerShirini(v))}
          placeholder="مثلا ۱۰۰۰۰۰۰۰"
          hint="اختیاری — خالی یعنی صفر"
        />
        <MoneyInput
          label={`تخفیف ${label} (تومان)`}
          value={discount}
          onChange={(v) => onEditSideDiscount(side, v)}
          placeholder="مثلا ۲۰۰۰۰۰۰"
          hint="اختیاری — خالی یعنی صفر؛ از کمیسیون همان طرف کم می‌شود ولی از مالیات آن کم نمی‌شود"
        />
        {discountOver && <p className="text-[12px] text-red-700">تخفیف {label} نمی‌تواند بیشتر از کمیسیون {label} باشد</p>}
        {amountNum > 0 && (
          <p className="text-[11px] text-[var(--ink-3)]">
            مالیات {label} ({toFaDigits(String(editTaxRate))}٪ روی کمیسیون): {formatToman(vat)}
          </p>
        )}
      </div>
    );
  }

  /** تقسیم زندهٔ دریافتی یک طرف در فرم ویرایش — وقتی قیمت/ودیعه و دریافتی همان طرف وارد شده‌اند. */
  function sideReceivedSplit(side: "seller" | "buyer"): { commission: number; vat: number; shirini: number; discount: number } | null {
    if (!editingDeal) return null;
    const received = Number(side === "seller" ? editSellerReceived : editBuyerReceived);
    if (!Number.isFinite(received) || received <= 0) return null;
    if (editingDeal.property.dealType === "SALE") {
      const price = Number(editPrice);
      if (!Number.isFinite(price) || price <= 0) return null;
      const pctRaw = side === "seller" ? editSellerPercent : editBuyerPercent;
      const pctNum = Number(pctRaw);
      const usePct =
        pctRaw !== "" && Number.isFinite(pctNum) && pctNum >= 0 && pctNum <= 100 ? pctNum : DEFAULT_SALE_COMMISSION_PCT;
      return splitSaleSide(price, received, usePct, editTaxRate);
    }
    const dep = Number(editDeposit);
    const rent = Number(editRent);
    if (!Number.isFinite(dep) || !Number.isFinite(rent)) return null;
    return splitRentSide(dep, rent, received, editTaxRate);
  }


  if (roleLoading) return <PageSkeleton rows={4} />;
  if (loading) return <PageSkeleton rows={4} />;
  if (loadError && !summary) return <PageError message={loadError} onRetry={loadBase} />;

  const visibleTabs = TABS.filter((t) => !t.ownerOnly || isOwner);

  return (
    <div>
      <Header
        title="حسابداری"
        subtitle="کمیسیون معامله‌ها، پیگیری دریافتی‌ها و صندوق دفتر — مشتری، مالک و مشاور همان‌هایی هستند که در CRM ثبت شده‌اند"
      />
      <div className="p-4 sm:p-6 space-y-6 max-w-[1200px]">
        {actionError && (
          <div className="rounded-[12px] border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">{actionError}</div>
        )}

        <div className="flex flex-wrap gap-2">
          {visibleTabs.map((t) => (
            <Button key={t.key} size="sm" variant={tab === t.key ? "primary" : "outline"} onClick={() => setTab(t.key)}>
              {t.label}
            </Button>
          ))}
        </div>

        {tab === "summary" && summary && <SummaryTab summary={summary} isOwner={isOwner} />}
        {(tab === "commissions" || tab === "followups") && (
          <CommissionsTab
            tab={tab}
            commissions={commissions}
            unpaid={unpaid}
            isOwner={isOwner}
            paidFilter={paidFilter}
            setPaidFilter={setPaidFilter}
            settlingId={settlingId}
            toggleSettle={toggleSettle}
            openEdit={openEdit}
            setPreviewDeal={setPreviewDeal}
            taxRate={taxRate}
            shareSettlingId={shareSettlingId}
            toggleShareSettle={toggleShareSettle}
          />
        )}

        {tab === "cashbox" && isOwner && (
          <CashboxTab
            cashbox={cashbox}
            tabLoading={tabLoading}
            entryType={entryType}
            setEntryType={setEntryType}
            entryAmount={entryAmount}
            setEntryAmount={setEntryAmount}
            entryTitle={entryTitle}
            setEntryTitle={setEntryTitle}
            entryDate={entryDate}
            setEntryDate={setEntryDate}
            entryDateError={entryDateError}
            setEntryDateError={setEntryDateError}
            entryNote={entryNote}
            setEntryNote={setEntryNote}
            savingEntry={savingEntry}
            submitEntry={submitEntry}
            loadMoreCashbox={loadMoreCashbox}
            cashboxLoadingMore={cashboxLoadingMore}
          />
        )}

        {tab === "agents" && isOwner && <AgentsTab agents={agents} tabLoading={tabLoading} />}

        {editingDeal && (
          <Modal
            onClose={() => setEditingDeal(null)}
            ariaLabel={!dealHasIncome(editingDeal) ? "تعیین کمیسیون" : "ویرایش قیمت و کمیسیون"}
          >
              <h3 className="text-[15px] font-extrabold">
                {!dealHasIncome(editingDeal) ? "تعیین کمیسیون" : "ویرایش قیمت و کمیسیون"}
              </h3>
              <p className="mt-1 text-[12px] text-[var(--ink-3)]">
                {editingDeal.property.title} · {editingDeal.customer.name} · {DEAL_TYPE[editingDeal.property.dealType] ?? editingDeal.property.dealType}
              </p>
              <form onSubmit={saveEdit} className="mt-4 space-y-3">
                {editingDeal.property.dealType === "SALE" ? (
                  <>
                    <MoneyInput
                      label="قیمت فروش معامله (تومان)"
                      value={editPrice}
                      onChange={onEditPrice}
                      placeholder="مثلا ۱۰۰۰۰۰۰۰۰۰۰"
                    />
                    {editingDeal.property.salePriceToman ? (
                      <p className="mt-1 text-[11px] text-[var(--ink-3)]">قیمت فایل: {formatToman(editingDeal.property.salePriceToman)}</p>
                    ) : null}
                  </>
                ) : (
                  <>
                    <MoneyInput
                      label="ودیعه معامله (تومان)"
                      value={editDeposit}
                      onChange={(v) => onEditDepositRent(v, "deposit")}
                      placeholder="مثلا ۵۰۰۰۰۰۰۰۰"
                    />
                    {editingDeal.property.depositToman ? (
                      <p className="mt-1 text-[11px] text-[var(--ink-3)]">ودیعه فایل: {formatToman(editingDeal.property.depositToman)}</p>
                    ) : null}
                    <MoneyInput
                      label="اجاره ماهانه (تومان)"
                      value={editRent}
                      onChange={(v) => onEditDepositRent(v, "rent")}
                      placeholder="مثلا ۲۰۰۰۰۰۰۰"
                    />
                    {editingDeal.property.monthlyRentToman ? (
                      <p className="mt-1 text-[11px] text-[var(--ink-3)]">اجاره ماهانه فایل: {formatToman(editingDeal.property.monthlyRentToman)}</p>
                    ) : null}
                  </>
                )}
                {renderSideForm("seller")}
                {renderSideForm("buyer")}
                {editDiscountOverGross && (
                  <p className="text-[12px] text-red-700">تخفیف نمی‌تواند بیشتر از جمع کمیسیون و شیرینی باشد</p>
                )}
                <p className="text-[11px] text-[var(--ink-3)]">
                  {editingDeal.property.dealType === "SALE"
                    ? "مبلغ هر طرف از روی درصد همان طرف × قیمت فروش حساب می‌شود؛ می‌توانید دستی هم عوضش کنید."
                    : "برای اجاره مبلغ کمیسیون هر طرف از فرمول (ودیعه × ۳٪ + اجاره) ÷ ۴ حساب می‌شود؛ می‌توانید دستی هم عوضش کنید."}
                </p>
                <p className="text-[11px] text-[var(--ink-3)]">
                  کمیسیون و مالیات از هر دو طرف گرفته می‌شود و هر طرف جدا ثبت می‌شود؛ شیرینی با کمیسیون جمع می‌شود و با همان سهم‌بندی تقسیم می‌شود.
                </p>
                {(editSplitBase > 0 || editTax > 0) && !editDiscountOverGross && !editSellerDiscountOver && !editBuyerDiscountOver && (
                  <div className="rounded-[12px] border border-[var(--line)] bg-[var(--paper-2)] p-3 text-[13px] space-y-1">
                    <div>
                      کمیسیون {sideLabels(editingDeal.property.dealType).seller}: {formatToman(editSellerAmountNum)}
                      {editSellerVat > 0 && ` · مالیات: ${formatToman(editSellerVat)}`}
                      {(Number(editSellerShirini) || 0) > 0 && ` · شیرینی: ${formatToman(editSellerShirini)}`}
                      {(Number(editSellerDiscount) || 0) > 0 && ` · تخفیف: ${formatToman(editSellerDiscount)}`}
                    </div>
                    <div>
                      کمیسیون {sideLabels(editingDeal.property.dealType).buyer}: {formatToman(editBuyerAmountNum)}
                      {editBuyerVat > 0 && ` · مالیات: ${formatToman(editBuyerVat)}`}
                      {(Number(editBuyerShirini) || 0) > 0 && ` · شیرینی: ${formatToman(editBuyerShirini)}`}
                      {(Number(editBuyerDiscount) || 0) > 0 && ` · تخفیف: ${formatToman(editBuyerDiscount)}`}
                    </div>
                    <div>بدون مالیات (کمیسیون + شیرینی − تخفیف): {formatToman(editSplitBase)}</div>
                    <div>مالیات ارزش افزوده ({toFaDigits(String(editTaxRate))}٪ روی کمیسیون): {formatToman(editTax)}</div>
                    <div className="font-bold">با مالیات — جمع دریافتی از مشتری: {formatToman(editSplitBase + editTax)}</div>
                    <div className="text-[11px] text-[var(--ink-3)]">مالیات فقط روی کمیسیون حساب می‌شود و جزو تقسیم درآمد نیست؛ از کمیسیون کم نمی‌شود، به مبلغ دریافتی از مشتری اضافه می‌شود.</div>
                  </div>
                )}
                {/* سهم‌بندی — فقط وقتی کمیسیون یا شیرینی تعیین شده باشد؛ هر درصد دستی قابل تغییر است */}
                {editSplitBase <= 0 ? (
                  editingDeal.shares.some((s) => !s.virtual) ? (
                    <p className="text-[12px] text-amber-700">با خالی کردن مبلغ کمیسیون و شیرینی، سهم‌بندی این معامله هم پاک می‌شود.</p>
                  ) : (
                    <p className="text-[12px] text-[var(--ink-3)]">برای سهم‌بندی اول مبلغ کمیسیون یا شیرینی را وارد کنید.</p>
                  )
                ) : editingDeal.shares.some((s) => !s.virtual && s.settled) ? (
                  <div className="rounded-[12px] border border-[var(--line)] bg-[var(--paper-2)] p-3">
                    <b className="text-[13px]">سهم‌بندی</b>
                    <p className="mt-1 text-[12px] text-[var(--ink-3)]">سهمی تسویه شده است؛ برای تغییر اول تسویه را برگردانید.</p>
                    <div className="mt-2 space-y-1 text-[12px]">
                      <div>
                        دفتر {toFaDigits(String(editingDeal.officePct ?? 0))}٪ کمیسیون ·{" "}
                        {toFaDigits(String(editingDeal.officeShiriniPct ?? editingDeal.officePct ?? 0))}٪ شیرینی
                      </div>
                      {editingDeal.shares
                        .filter((s) => !s.virtual)
                        .map((s) => (
                          <div key={s.id ?? s.name}>
                            {s.isExternal ? `تعاون: ${s.name}` : s.name} {toFaDigits(String(s.pct))}٪ کمیسیون · {toFaDigits(String(s.shiriniPct))}٪ شیرینی
                            {s.settled ? " · تسویه شد" : ""}
                          </div>
                        ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[12px] border border-[var(--line)] bg-[#fafcfe] p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <b className="text-[13px]">👥 سهم‌بندی کمیسیون و شیرینی</b>
                      {(() => {
                        const t = sharesTotal();
                        const okC = Math.abs(t.commission - 100) < 0.01;
                        const okS = Math.abs(t.shirini - 100) < 0.01;
                        return (
                          <span className={okC && okS ? "text-[12px] text-emerald-600 font-bold" : "text-[12px] text-red-600 font-bold"}>
                            {okC && okS
                              ? "✓ هر دو مجموع ۱۰۰٪ است"
                              : `⚠ مجموع کمیسیون ${toFaDigits(String(Math.round(t.commission * 100) / 100))}٪ · شیرینی ${toFaDigits(String(Math.round(t.shirini * 100) / 100))}٪ — هر دو باید ۱۰۰٪ شوند`}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block text-[13px]">
                        سهم دفتر از کمیسیون ٪
                        <NumberInput
                          allowDecimal
                          className="mt-1 w-full rounded-[10px] border border-[var(--line)] px-3 py-2 text-[14px]"
                          value={editOfficePct}
                          onChange={(e) => onEditOfficePct(e.target.value)}
                        />
                      </label>
                      <label className="block text-[13px]">
                        سهم دفتر از شیرینی ٪
                        <NumberInput
                          allowDecimal
                          className="mt-1 w-full rounded-[10px] border border-[var(--line)] px-3 py-2 text-[14px]"
                          value={editOfficeShiriniPct}
                          onChange={(e) => onEditOfficeShiriniPct(e.target.value)}
                        />
                      </label>
                      <div className="col-span-2 text-[13px]">
                        مبلغ سهم دفتر
                        <div className="mt-1 rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-[14px]">
                          {formatToman(editSplitBase <= 0 ? null : String(editOfficeParts.amount))}
                        </div>
                        {editSplitBase > 0 && (
                          <div className="mt-1 text-[11px] text-[var(--ink-3)]">
                            کمیسیون {formatToman(editOfficeParts.commission)} · شیرینی {formatToman(editOfficeParts.shirini)}
                          </div>
                        )}
                      </div>
                    </div>
                    {usersError && (
                      <div className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
                        لیست مشاورها بارگذاری نشد ({usersError}){" "}
                        <button type="button" className="font-bold underline" onClick={() => void loadUsers()}>
                          تلاش دوباره
                        </button>
                      </div>
                    )}
                    <div className="space-y-2">
                      {editShares.map((s) => {
                        const parts = editShareParts(
                          Number(toEnDigits(s.pct).replace(/[^0-9.]/g, "")) || 0,
                          Number(toEnDigits(s.shiriniPct).replace(/[^0-9.]/g, "")) || 0,
                        );
                        return (
                        <div key={s.key} className="flex flex-wrap items-end gap-2">
                          {s.isExternal ? (
                            <label className="block flex-1 min-w-[140px] text-[13px]">
                              همکار بیرونی (تعاون)
                              <input
                                className="mt-1 w-full rounded-[10px] border border-[var(--line)] px-3 py-2 text-[14px]"
                                value={s.name}
                                onChange={(e) =>
                                  setEditShares((prev) => prev.map((x) => (x.key === s.key ? { ...x, name: convertEventDigitsToFa(e.target) } : x)))
                                }
                                placeholder="نام دفتر یا شخص"
                              />
                            </label>
                          ) : (
                            <label className="block flex-1 min-w-[140px] text-[13px]">
                              مشاور
                              <select
                                className="mt-1 w-full rounded-[10px] border border-[var(--line)] px-3 py-2 text-[14px]"
                                value={s.userId ?? ""}
                                onChange={(e) => onShareUser(s.key, e.target.value)}
                              >
                                <option value="">— انتخاب مشاور —</option>
                                {usersLoading && <option value="" disabled>در حال بارگذاری…</option>}
                                {users.map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                          <label className="block w-[90px] text-[13px]">
                            سهم از کمیسیون ٪
                            <NumberInput
                              allowDecimal
                              className="mt-1 w-full rounded-[10px] border border-[var(--line)] px-3 py-2 text-[14px]"
                              value={s.pct}
                              onChange={(e) => onSharePct(s.key, e.target.value)}
                            />
                          </label>
                          <label className="block w-[90px] text-[13px]">
                            سهم از شیرینی ٪
                            <NumberInput
                              allowDecimal
                              className="mt-1 w-full rounded-[10px] border border-[var(--line)] px-3 py-2 text-[14px]"
                              value={s.shiriniPct}
                              onChange={(e) => onShareShiriniPct(s.key, e.target.value)}
                            />
                          </label>
                          <span className="pb-2 text-[12px] text-[var(--ink-3)]">
                            {formatToman(editSplitBase <= 0 ? null : String(parts.amount))}
                            <span className="block text-[11px]">
                              کمیسیون {formatToman(parts.commission)} · شیرینی {formatToman(parts.shirini)}
                            </span>
                          </span>
                          <Button type="button" size="sm" variant="ghost" onClick={() => removeShareRow(s.key)} aria-label="حذف سهم">
                            ✕
                          </Button>
                        </div>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => addShareRow(false)} disabled={usersLoading}>
                        {usersLoading ? "در حال بارگذاری…" : "＋ افزودن مشاور"}
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => addShareRow(true)}>
                        ＋ افزودن همکار بیرونی (تعاون)
                      </Button>
                    </div>
                    <p className="text-[11px] text-[var(--ink-3)]">
                      کمیسیون و شیرینی دو مبنای جدا دارند و هر کدام باید جدا به ۱۰۰٪ برسد؛ با اضافه یا حذف سهم، یا با عوض شدن سهم دفتر، هر دو سهم خودکار
                      مساوی تقسیم می‌شوند؛ هر درصد را می‌توانید دستی هم عوض کنید و تا وقتی ترکیب عوض نشود می‌ماند.
                    </p>
                  </div>
                )}
                {editError && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{editError}</div>}
                {editConflict && (
                  <div className="rounded-lg border border-[var(--amber-line)] bg-[var(--amber-soft)] px-3 py-2 text-sm text-[var(--amber)]" role="alert">
                    <p className="font-bold">مقدار تازه معامله:</p>
                    <p>
                      وضعیت: {String(editConflict.status ?? "—")}
                      {editConflict.dealSalePriceToman ? <> — قیمت فروش: {formatToman(String(editConflict.dealSalePriceToman))}</> : null}
                      {editConflict.commissionToman ? <> — کمیسیون: {formatToman(String(editConflict.commissionToman))}</> : null}
                    </p>
                    <p>ویرایش‌های شما در فرم مانده است؛ مقدار تازه را ببینید، فرم را اصلاح کنید و دوباره ذخیره کنید.</p>
                    <button type="button" className="font-bold underline" onClick={() => {
                      setEditingDeal((prev) => prev ? { ...prev, updatedAt: String(editConflict.updatedAt ?? prev.updatedAt) } : prev);
                      setEditConflict(null); setEditError("");
                    }}>
                      مبنای ذخیره را مقدار تازه بگذار
                    </button>
                  </div>
                )}
                <div className="flex gap-2 pt-1">
                  <Button type="submit" disabled={editSaving || editDiscountOverGross || editSellerDiscountOver || editBuyerDiscountOver}>
                    {editSaving ? "در حال ذخیره..." : "ذخیره"}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setEditingDeal(null)} disabled={editSaving}>
                    انصراف
                  </Button>
                </div>
              </form>
          </Modal>
        )}

        {previewDeal && (
          <CommissionPreviewModal previewDeal={previewDeal} taxRate={taxRate} onClose={() => setPreviewDeal(null)} />
        )}
      </div>
    </div>
  );
}
