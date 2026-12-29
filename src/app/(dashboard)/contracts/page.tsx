"use client";

import { useEffect, useRef, useState } from "react";
import { HoldToConfirm } from "@/components/ui/HoldToConfirm";
import { convertEventDigitsToFa } from "@/components/ui/Input";
import { normalizeDigitsForSearch, toFaDigitsInText } from "@/lib/utils";

/**
 * پیش‌نمایش قرارداد مبایعه‌نامه — بازسازی فرم «سیستم ثبت معاملات املاک و
 * مستغلات کشور» (هر سه صفحه).
 * همه جاهای خالی فرم ورودی قابل پر کردن‌اند و خروجی با دکمه چاپ، فقط خود
 * فرم را روی A4 چاپ می‌کند. قرارداد پرشده ذخیره می‌شود (مقادیر ورودی‌ها
 * به ترتیب) و از لیست دوباره باز، ویرایش و چاپ می‌شود؛ طرفین و ملک را
 * می‌شود از مشتری‌ها و فایل‌های CRM انتخاب کرد.
 */

function widthClass(w: string) { return "cfw-" + w.replace("rem", "").replace(".", "").replace("%", "p"); }
function F({ w = "7rem", ph = "", dv = "" }: { w?: string; ph?: string; dv?: string }) {
  return (
    <input
      placeholder={ph}
      defaultValue={toFaDigitsInText(dv)}
      className={widthClass(w) + " contract-field mx-1 inline-block border-0 border-b border-dotted border-neutral-500 bg-transparent px-1 text-center text-[12px] font-semibold leading-6 outline-none focus:border-solid focus:border-neutral-900 print:border-neutral-400"}
    />
  );
}

// --- مبلغ: کاماگذاری، تبدیل به حروف و تومان خودکار ---
const FA_D = "۰۱۲۳۴۵۶۷۸۹";
function faDigits(s: string) { return s.replace(/\d/g, (d) => FA_D[Number(d)]); }
function onlyDigits(s: string) {
  return s.replace(/[۰-۹]/g, (d) => String(FA_D.indexOf(d))).replace(/[^0-9]/g, "");
}
function withCommas(digits: string) {
  if (!digits) return "";
  return faDigits(digits.replace(/\B(?=(\d{3})+(?!\d))/g, "٬"));
}
const ONES = ["", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه", "ده", "یازده", "دوازده", "سیزده", "چهارده", "پانزده", "شانزده", "هفده", "هجده", "نوزده"];
const TENS = ["", "", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود"];
const HUNDREDS = ["", "یکصد", "دویست", "سیصد", "چهارصد", "پانصد", "ششصد", "هفتصد", "هشتصد", "نهصد"];
const SCALES = ["", "هزار", "میلیون", "میلیارد", "هزار میلیارد", "میلیون میلیارد"];
function threeWords(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100), r = n % 100;
  if (h) parts.push(HUNDREDS[h]);
  if (r >= 20) { parts.push(TENS[Math.floor(r / 10)]); if (r % 10) parts.push(ONES[r % 10]); }
  else if (r) parts.push(ONES[r]);
  return parts.join(" و ");
}
function numberWords(digits: string): string {
  if (!digits || /^0+$/.test(digits)) return "";
  const groups: number[] = [];
  let rest = digits;
  while (rest.length > 3) { groups.push(Number(rest.slice(-3))); rest = rest.slice(0, -3); }
  groups.push(Number(rest));
  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    if (!groups[i]) continue;
    parts.push(threeWords(groups[i]) + (SCALES[i] ? " " + SCALES[i] : ""));
  }
  return parts.join(" و ");
}
/** ورودی مبلغ ریالی با کاما؛ حروف و معادل تومان را خودش نشان می‌دهد. */
function MoneyField({ w = "11rem" }: { w?: string }) {
  const [digits, setDigits] = useState("");
  const toman = digits ? String(Math.floor(Number(digits) / 10)) : "";
  return (
    <>
      <input
        inputMode="numeric"
        value={withCommas(digits)}
        onChange={(e) => setDigits(onlyDigits(e.target.value).slice(0, 18))}
        className={widthClass(w) + " contract-field mx-1 inline-block border-0 border-b border-dotted border-neutral-500 bg-transparent px-1 text-center text-[12px] font-bold leading-6 outline-none focus:border-solid focus:border-neutral-900"}
      />
      <span className="font-semibold"> ریال</span>
      {digits && (
        <span className="font-semibold"> (به حروف: {numberWords(digits)} ریال، معادل {withCommas(toman)} تومان)</span>
      )}
    </>
  );
}

/** تاریخ تفکیکی: روز / ماه / سال جدا جدا */
function DateField({ dv = "", compact = false }: { dv?: string; compact?: boolean }) {
  const parts = dv.split("/");
  const cls = "contract-field mx-0.5 inline-block min-w-0 border-0 border-b border-dotted border-neutral-500 bg-transparent px-0.5 text-center text-[12px] font-semibold leading-6 outline-none focus:border-solid focus:border-neutral-900";
  const w = compact ? ["date-d", "date-d", "date-y"] : [widthClass("2.4rem"), widthClass("2.4rem"), widthClass("3.2rem")];
  return (
    <span className="inline-flex max-w-full items-center whitespace-nowrap" dir="rtl">
      <input placeholder={compact ? "" : "روز"} defaultValue={toFaDigitsInText(parts[2] ?? "")} className={w[0] + " " + cls} />/
      <input placeholder={compact ? "" : "ماه"} defaultValue={toFaDigitsInText(parts[1] ?? "")} className={w[1] + " " + cls} />/
      <input placeholder={compact ? "" : "سال"} defaultValue={toFaDigitsInText(parts[0] ?? "")} className={w[2] + " " + cls} />
    </span>
  );
}

function PartyTable({ title, rent = false, onAdd, addLabel, onRemove, removeLabel, initialBeMojeb = false }: { title: string; rent?: boolean; onAdd?: () => void; addLabel?: string; onRemove?: () => void; removeLabel?: string; initialBeMojeb?: boolean }) {
  const [beMojeb, setBeMojeb] = useState(initialBeMojeb);
  const cols = rent ? ["نام", "نام خانوادگی", "نام پدر", "ش.شناسنامه/ش.کارت اقامت", "محل صدور", "کد ملی/ش.گذرنامه", "متولد", "تلفن", "آدرس"] : ["نام", "نام خانوادگی", "نام پدر", "ش.شناسنامه", "محل صدور", "کد ملی", "متولد", "تلفن", "آدرس"];
  return (
    <div className="mt-1" data-party-table="1">
      <div className="flex items-center gap-2 text-[11.5px] font-bold leading-4">{title}{onAdd && <button type="button" onClick={onAdd} className="rounded-md bg-[var(--steel-soft)] border border-[var(--steel-line)] text-[var(--steel)] px-2 py-0.5 text-[11px] font-bold print:hidden">+ {addLabel}</button>}{onRemove && <button type="button" onClick={onRemove} className="rounded-md border border-red-300 px-2 py-0.5 text-[11px] font-bold text-red-600 print:hidden">− {removeLabel}</button>}{!beMojeb && <button type="button" onClick={() => setBeMojeb(true)} className="rounded-md bg-[var(--steel-soft)] border border-[var(--steel-line)] text-[var(--steel)] px-2 py-0.5 text-[11px] font-bold print:hidden">+ به موجب</button>}</div>
      <table className="mt-1 w-full table-fixed border-collapse text-[11px]">
        <colgroup>
          {["w-[8%]", "w-[9%]", "w-[8%]", "w-[13%]", "w-[8%]", "w-[12%]", "w-[17%]", "w-[12%]", "w-[12%]"].map((c, i) => <col key={i} className={c} />)}
        </colgroup>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c} className="border border-neutral-700 px-0.5 py-1 text-[11px] font-semibold leading-4">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {cols.map((c) => (
              <td key={c} className="border border-neutral-700 p-0.5 text-center">
                {c === "متولد" ? <DateField compact /> : (
                  <input type="text" className="contract-field relative z-10 h-6 w-full min-w-0 cursor-text bg-transparent px-0.5 py-0.5 text-center text-[11px] font-semibold outline-none" />
                )}
              </td>
            ))}
          </tr>
          {beMojeb && (
          <tr data-be-mojeb="1">
            <td colSpan={9} className="whitespace-nowrap border border-neutral-700 px-2 py-0.5 text-[11.5px]">
              به موجب: نام:<F w="3.8rem" /> نام خانوادگی:<F w="3.8rem" /> فرزند:<F w="2.8rem" /> ش.ش:<F w="2.8rem" /> سریال شناسنامه:<F w="3.8rem" /> متولد:<DateField compact />
            </td>
          </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function todayJalali() {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-nu-latn", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" })
      .format(new Date()).replace(/\d/g, (d) => FA_D[Number(d)]);
  } catch { return ""; }
}
function Header({ title = "مبایعه نامه", rent = false }: { title?: string; rent?: boolean }) {
  return (
    <table className="w-full table-fixed border-collapse text-[13px]">
      <colgroup><col className="w-[16%]" /><col className="w-[30%]" /><col className="w-[54%]" /></colgroup>
      <tbody>
        <tr>
          <td className="border border-neutral-700 px-2 py-1 text-center align-middle">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/saj-logo.png" alt="املاک ساج" className="mx-auto h-7 w-auto object-contain" />
          </td>
          <td className="border border-neutral-700 px-2 py-1 text-center align-middle">
            <div className="text-[13px] font-bold leading-5">ثبت معاملات املاک و مستغلات کشور</div>
            <div className="text-[12px] font-bold leading-5">{title}</div>
          </td>
          <td className="border border-neutral-700 px-2 py-1 align-middle">
            {rent ? (<>
              <div className="whitespace-nowrap text-[12px]">تاریخ ثبت قرارداد:<DateField dv={todayJalali()} /></div>
              <div className="mt-1 whitespace-nowrap text-[12px]">شماره ثبت قرارداد:<F w="6.5rem" /></div>
              <div className="mt-1 whitespace-nowrap text-[12px]">شناسه صنفی مشاور املاک:<F w="7rem" dv="۱۴۰۲۰۰۶۸۶۳" /></div>
              <div className="mt-1 whitespace-nowrap text-[12px]">شماره سریال هولوگرام:<F w="6.5rem" /></div>
            </>) : (<>
              <div className="whitespace-nowrap text-[12px]">تاریخ قرارداد:<DateField dv={todayJalali()} /></div>
              <div className="mt-1 whitespace-nowrap text-[12px]">شماره سریال هولوگرام:<F w="6.5rem" /></div>
              <div className="mt-2 whitespace-nowrap text-[12px]">شناسه صنفی مشاور املاک:<F w="7rem" dv="۱۴۰۲۰۰۶۸۶۳" /></div>
            </>)}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function Signatures({ a = "فروشنده / فروشندگان", b = "خریدار / خریداران", aCount = 1, bCount = 1 }: { a?: string; b?: string; aCount?: number; bCount?: number }) {
  return (
    <div className="mt-6 border border-neutral-700 px-3 py-2 text-[12px]">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-[12px] font-bold leading-5">
        <span>{a}:{Array.from({ length: aCount }).map((_, i) => <span key={i} className="block"><F w="9rem" /></span>)}</span>
        <span>{b}:{Array.from({ length: bCount }).map((_, i) => <span key={i} className="block"><F w="9rem" /></span>)}</span>
      </div>
      <div className="mt-8 border-t border-neutral-700 pt-2">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <span>نام و نام خانوادگی شهود:</span>
          <span>شاهد ۱:<F w="7rem" /><span className="mt-6 block text-[11px]">امضاء:</span></span>
          <span>شاهد ۲:<F w="7rem" /><span className="mt-6 block text-[11px]">امضاء:</span></span>
          <span>کارشناس حقوقی:<F w="7rem" /><span className="mt-6 block text-[11px]">امضاء:</span></span>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 text-[11px] leading-5">
          <span>با احراز هویت طرفین قرارداد و مدارک و اسناد مورد معامله تمام مراتب مندرج در این قرارداد به تأیید و گواهی اینجانب رسید.</span>
          <span className="whitespace-nowrap font-bold">مهر و امضاء مشاور املاک</span>
        </div>
      </div>
    </div>
  );
}

function PageShell({ children, page, rent = false }: { children: React.ReactNode; page: string; rent?: boolean }) {
  return (
    <section className="contract-page mx-auto mb-6 flex min-h-[297mm] w-full max-w-[210mm] flex-col bg-white p-[7mm] text-neutral-900 shadow-sm ring-1 ring-neutral-200 print:mb-0 print:shadow-none print:ring-0">
      {/* واترمارک لوگو — مطلق و زیر متن، چیدمان برگه را جابه‌جا نمی‌کند */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/saj-logo.png" alt="" aria-hidden="true" draggable={false} className="contract-watermark" />
      <div className="relative z-10 flex flex-1 flex-col border-2 border-neutral-800 p-[2mm]">
        <Header title={rent ? "اجاره نامه" : "مبایعه نامه"} rent={rent} />
        {children}
        <div className="mt-auto pt-2 text-left text-[11px]">{page}</div>
      </div>
    </section>
  );
}

const P = "mt-0.5 text-justify text-[11.5px] leading-[20px]";
const H = "mt-1.5 border border-neutral-700 bg-neutral-50 px-2 py-0.5 text-[12px] font-bold print:bg-transparent";

/** چک‌باکس فرم اجاره‌نامه — بیرون از فرم تعریف شده تا با هر رندر از نو ساخته نشود و تیکش نپرد. */
function C() { return <input type="checkbox" className="mx-1 align-middle" />; }
/** تاریخ فرم اجاره‌نامه — بیرون از فرم تا مقدار تایپ‌شده با تغییر تعداد طرفین پاک نشود. */
function D() { return <DateField />; }

function RentForm({ initialLandlords = 1, initialTenants = 1, initialBeMojeb = [], onCountsChange }: { initialLandlords?: number; initialTenants?: number; initialBeMojeb?: boolean[]; onCountsChange?: (landlords: number, tenants: number) => void }) {
  const [landlords, setLandlords] = useState(initialLandlords);
  const [tenants, setTenants] = useState(initialTenants);
  return (
    <div className="contract-print">
      <PageShell page="۱ از ۳" rent>
        <div className={H}>ماده ۱ : طرفین قرارداد</div>
        {Array.from({ length: landlords }).map((_, i) => (
          <PartyTable key={"l" + i} title="موجر/موجرین" rent initialBeMojeb={!!initialBeMojeb[i]} onAdd={() => { setLandlords(landlords + 1); onCountsChange?.(landlords + 1, tenants); }} addLabel="افزودن موجر" onRemove={landlords > 1 && i === landlords - 1 ? () => { setLandlords(landlords - 1); onCountsChange?.(landlords - 1, tenants); } : undefined} removeLabel="حذف موجر" />
        ))}
        {Array.from({ length: tenants }).map((_, i) => (
          <PartyTable key={"t" + i} title="مستاجر/مستاجرین" rent initialBeMojeb={!!initialBeMojeb[landlords + i]} onAdd={() => { setTenants(tenants + 1); onCountsChange?.(landlords, tenants + 1); }} addLabel="افزودن مستاجر" onRemove={tenants > 1 && i === tenants - 1 ? () => { setTenants(tenants - 1); onCountsChange?.(landlords, tenants - 1); } : undefined} removeLabel="حذف مستاجر" />
        ))}

        <div className={H}>ماده ۲ : موضوع قرارداد و مشخصات مورد اجاره</div>
        <p className={P}>
          عبارت است از تملیک منافع <F w="5rem" ph="سهم" /> (سهم) دانگ از یک <F w="7rem" /> واقع در <F w="8rem" /> پلاک <F w="6rem" /> طبقه <F w="5rem" /> واحد <F w="5rem" /> کد پستی <F w="7rem" /> دارای پلاک ثبتی به شماره <F w="7rem" /> فرعی از پلاک ثبتی به شماره <F w="7rem" /> اصلی واقع در بخش ثبتی <F w="6rem" /> سمت <F w="6rem" /> به مساحت <F w="6rem" /> مترمربع دارای سند مالکیت به شماره سریال <F w="7rem" /> صفحه <F w="5rem" /> دفتر <F w="5rem" /> شماره ثبت ملک <F w="7rem" /> مفروز و مجزی از <F w="7rem" /> مشتمل بر <F w="7rem" /> اتاق خواب با حق استفاده آب اشتراکی <C /> اختصاصی <C /> برق اشتراکی <C /> اختصاصی <C /> گاز اشتراکی <C /> اختصاصی <C /> به انضمام قطعه پارکینگ به شماره <F w="6rem" /> و قطعه انباری به شماره <F w="6rem" /> و متراژ <F w="6rem" /> مترمربع تعداد خط تلفن دایر به شماره <F w="8rem" /> و سایر منصوبات و مشاعات مربوطه که جهت سکونت، محل کار، به رویت مستاجر رسیده است.
        </p>

        <div className={H}>ماده ۳ : مدت اجاره</div>
        <p className={P}>۳-۱ مدت اجاره روز / ماه / سال شمسی از تاریخ <D /> الی <D /> می‌باشد.</p>
        <p className={P}>۳-۲ تاریخ عقد قرارداد <D /> و تاریخ تحویل ملک <D /> می‌باشد.</p>

        <div className={H}>ماده ۴: اجاره بها و نحوه پرداخت</div>
        <p className={P}>
          ۴-۱- میزان اجاره بها از قرار ماهیانه مبلغ <MoneyField /> که جمعاً <MoneyField /> در اول/آخر هر ماه نقداً با اخذ رسید <C /> طی چک‌های <C /> شماره <F w="7rem" /> الی <F w="7rem" /> به تاریخ <D /> الی <D /> بانک <F w="7rem" /> شعبه <F w="7rem" /> تحویل موجر گردید.
        </p>
        <p className={P}>
          ۴-۲ مبلغ <MoneyField /> از طرف مستاجر/مستاجرین به عنوان قرض الحسنه نقداً <C /> طی چک به شماره <F w="7rem" /> بانک <F w="7rem" /> شعبه <F w="7rem" /> به تاریخ <D /> به موجر پرداخت خواهد شد. معادل مبلغ پرداختی (قرض الحسنه) با انقضاء مدت اجاره و یا فسخ آن همزمان با تخلیه عین مستاجره به مستاجر مسترد خواهد شد.
        </p>
        <p className={P}>توضیحات: <input type="text" className="contract-field inline-block w-[88%] border-0 border-b border-dotted border-neutral-500 bg-transparent px-1 text-[11.5px] font-semibold leading-6 outline-none focus:border-solid focus:border-neutral-900" /></p>
        <Signatures a="موجر/موجرین" b="مستاجر/مستاجرین" aCount={landlords} bCount={tenants} />
      </PageShell>

      <PageShell page="۲ از ۳" rent>
        <div className={H}>ماده ۵ : شرایط تسلیم عین مستاجره</div>
        <p className={P}>۵-۱ موجر مکلف است در تاریخ <D /> مورد اجاره را با تمام توابع و ملحقات آن جهت استیفا به مستاجر تسلیم کند.</p>
        <p className={P}>۵-۲ عین مستاجره جهت انتفاع (مسکونی <C /> اداری <C /> تجاری <C /> کارگاهی <C />) به <F w="8rem" /> نفر اجاره داده شده است.</p>

        <div className={H}>ماده ۶ : آثار قرارداد</div>
        <p className={P}>۶-۱ مستاجر نمی‌تواند از مورد اجاره بر خلاف جهت انتفاعی مصرح در قسمت ۵-۲ استفاده نماید و یا بر خلاف متعارف از مورد معامله بهره‌برداری نماید.</p>
        <p className={P}>۶-۲ مستاجر حق استفاده از مورد اجاره را به نحو مباشرت دارد (حق انتقال به غیر را ندارد) و در صورت تخلف موجر حق فسخ قرارداد را دارد.</p>
        <p className={P}>۶-۳ پرداخت هزینه‌های مصرفی آب <C /> برق <C /> گاز <C /> تلفن <C /> شارژ <C /> هزینه‌های نگهداری ساختمان فاضلاب شهری و غیره بر عهده مستاجر است و باید در موعد تخلیه، فسخ و یا اقاله قبوض پرداختی را به موجر ارائه نماید.</p>
        <p className={P}>۶-۴ پرداخت هزینه تعمیرات و هزینه‌های کلی از قبیل نصب و راه‌اندازی به منظور بهره‌برداری از دستگاه تهویه <C /> شوفاژ <C /> کولر <C /> آسانسور <C /> شبکه آب <C /> برق <C /> و گاز <C /> به عهده مالک است و هزینه‌های جزئی مربوط به استفاده از مورد اجاره و انجام تعمیرات جزئی به عهده مستاجر است و نوع هزینه‌ها و میزان آن را عرف تعیین می‌کند.</p>
        <p className={P}>۶-۵ مالیات مستغلات <C /> تعمیرات اساسی <C /> عوارض شهرداری <C /> و مالیات بر مستغلات اجاره <C /> بر عهده موجر است. عوارض کسب و پیشه شهرداری <C /> مالیات بر درآمد (تجاری و اداری) اداره دارایی <C /> حق بیمه کارگران تامین اجتماعی <C /> بر عهده مستاجر است.</p>
        <p className={P}>۶-۶ در مورد اماکن تجاری-اداری مبلغ قرض الحسنه پرداختی توسط مستاجر، هیچگونه حقی به عنوان سرقفلی یا حق کسب و پیشه برای مستاجر ایجاد نمی‌کند و مستاجر حق هیچگونه ادعایی نسبت به سرقفلی و حق کسب و پیشه نداشته و متعهد به تخلیه بی‌قید و شرط مورد اجاره در پایان قرارداد می‌باشد.</p>
        <p className={P}>۶-۷ مستاجر مکلف است در زمان تخلیه، مورد اجاره را به همان وضعی که تحویل گرفته به موجر تحویل داده و رسید دریافت نماید و در صورت حدوث خسارت نسبت به مورد اجاره، مستاجر متعهد به جبران خسارات وارده بوده و تهاتر مبلغ خسارات با مبلغ قرض الحسنه توسط موجر بلااشکال است.</p>
        <p className={P}>۶-۸ چنانچه مستاجر مورد اجاره را رأس تاریخ انقضاء این قرارداد تخلیه کامل ننماید و یا به هر دلیل از تسلیم آن خودداری نماید موظف است روزانه مبلغ <MoneyField w="9rem" /> بعنوان اجرت المثل ایام تصرف بعد از انقضاء مدت اجاره به موجر بپردازد و تهاتر این مبلغ با مبلغ قرض الحسنه توسط موجر بلااشکال است. در هر حال پرداخت این مبلغ دلیل و مانعی برای پیگیری قضایی جهت تخلیه مورد اجاره از طرف موجر نمی‌باشد.</p>
        <p className={P}>۶-۹ موجر مکلف است به محض اتمام مدت اجاره یا فسخ و اقاله عین مورد اجاره را تحویل گرفته و کل مبلغ قرض الحسنه را به مستاجر پرداخت نماید در غیر اینصورت به ازای هر روز تأخیر در پرداخت مبلغ مذکور موظف است روزانه مبلغ <MoneyField w="9rem" /> به عنوان خسارت به مستاجر پرداخت کند ضمناً پرداخت این مبلغ خسارت مانع از اقامه دعوا از سوی مستاجر جهت مطالبه مبلغ کامل قرض الحسنه نمی‌باشد.</p>
        <p className={P}>۶-۱۰ کلیه خیارات قانونی ولو خیار غبن از طرفین ساقط گردید. خیار تدلیس و سایر خیارات مصرح در قرارداد از شمول این بند استثنا می‌باشد.</p>
        <Signatures a="موجر/موجرین" b="مستاجر/مستاجرین" aCount={landlords} bCount={tenants} />
      </PageShell>

      <PageShell page="۳ از ۳" rent>
        <p className={P}>۶-۱۱ در موارد سکوت این قرارداد، مقررات قانونی مدنی و قانون روابط موجر و مستاجر ۱۳۷۶ حاکم بر روابط طرفین خواهد بود.</p>
        <p className={P}>۶-۱۲ این قرارداد در صورت فقدان مهر و امضاء مشاور املاک فاقد اعتبار است.</p>
        <p className={P}>۶-۱۳ مستاجر در تمام مدت اجاره ملزم به رعایت شئونات اخلاقی و اسلامی بوده و حق استفاده از مورد اجاره جهت امور غیر قانونی از جمله دایر کردن شرکت‌های هرمی را ندارد.</p>
        <p className={P}>۶-۱۴ قرارداد اجاره از عقود لازم محسوب می‌شود لذا موجر و مستاجر تا پایان مدت قرارداد ملزم به اجرای تعهدات ناشی از قرارداد بوده و به صورت یکجانبه حق بر هم زدن توافق را ندارند مگر در مواردی که قرارداد پیش از اتمام مدت با توافق طرفین اقاله شده و یا به موجب مقررات مصرح در این قرارداد یا موازین قانونی، از سوی هر یک از طرفین قرارداد فسخ گردد. در این فرض ابطال کد رهگیری با اخذ اقرارنامه متعاملین یا اقاله و انحلال قرارداد صورت خواهد گرفت.</p>
        <p className={P}>۶-۱۵ طرفین پس از احراز هویت یکدیگر، اصل سند و کلیه اوراق مربوطه به رویت و قبولی طرفین قرارداد رسیده و با امضا رونوشت (فتوکپی) اوراق مزبور به این امر اقرار نموده‌اند.</p>
        <p className={P}>۶-۱۶ شماره شبای موجر: <F w="14rem" /> شماره کارت موجر: <F w="12rem" /></p>
        <p className={P}>۶-۱۷ شماره شبای مستاجر: <F w="14rem" /> شماره کارت مستاجر: <F w="12rem" /></p>
        <p className={P}>۶-۱۸ هرگونه توافق فی ما بین طرفین قرارداد که در فوق ذکر نگردیده است باید در قسمت توضیحات با ذکر مورد توافق مکتوب شده و به امضای طرفین و شهود و مشاور املاک برسد.</p>

        <div className={H}>ماده ۷: فایل متعاملین</div>
        <p className={P}>۷-۱ حق الزحمه مشاور املاک طبق تعرفه کمیسیون نظارت بر شهرستان مربوطه <F w="8rem" /> مبلغ <MoneyField /> است که هر یک از موجر و مستاجر همزمان با امضای قرارداد ملزم به پرداخت آن هستند.</p>
        <p className={P}>۷-۲ مالیات بر ارزش افزوده مطابق قانون و به میزان <F w="5rem" /> درصد از طرفین اخذ خواهد شد.</p>
        <p className={P}>۷-۳ مشاور املاک ملزم به اخذ کد رهگیری همزمان با انعقاد قرارداد می‌باشد و در صورت عدم امکان این امر به دلایل غیر قابل پیش‌بینی همچون اختلال در سیستم یا شبکه اینترنت نهایتاً تا ۲۴ ساعت بعد از انعقاد قرارداد کد رهگیری را اخذ و در قرارداد درج نماید و بلافاصله پس از تنظیم قرارداد به هر یک از متعاملین یک نسخه تائید شده را تحویل نماید. وارد نمودن شماره تلفن همراه صحیح متعاملین و تمام اطلاعات مربوط به قرارداد و تغییرات احتمالی پس از آن از طریق شماره تلفن همراه وارد شده اطلاع‌رسانی خواهد شد.</p>
        <p className={P}>۷-۴ نحوه ثبت نام در سرویس پیامکی سامانه ارسال عدد ۱ به شماره ۱۱۰۲۰۳۰۰۰ می‌باشد.</p>
        <p className={P}>۷-۵ نحوه استعلام کد رهگیری: ارسال کد ملی و کد رهگیری قرارداد در قالب (کد ملی طرف قرارداد*کد رهگیری قرارداد) به شماره ۱۱۰۲۰۳۰۰۱ می‌باشد. (توجه شود که حتماً عدد اول کد ملی و عدد دوم کد رهگیری قرارداد باشد)</p>

        <div className={H}>توضیحات:</div>
        <textarea rows={8} className="contract-field mt-2 w-full resize-none border border-neutral-700 bg-transparent px-3 py-2 text-[11px] font-semibold leading-6 outline-none" />
        <Signatures a="موجر/موجرین" b="مستاجر/مستاجرین" aCount={landlords} bCount={tenants} />
      </PageShell>
    </div>
  );
}


// --- ذخیره‌سازی و اتصال به CRM ---
type SavedContract = {
  id: string; kind: "SALE" | "RENT";
  data: { values?: { v: string; c?: boolean }[]; countA?: number; countB?: number; beMojeb?: boolean[] };
  partyAName: string | null; partyBName: string | null;
  customerAId: string | null; customerBId: string | null; propertyId: string | null;
  customerA: { id: string; name: string; phone: string } | null;
  customerB: { id: string; name: string; phone: string } | null;
  property: { id: string; code: string | null; title: string; region: string; address: string | null } | null;
  rentEndAt: string | null; archivedAt: string | null; createdAt: string; updatedAt: string;
};
type PickedCustomer = { id: string; name: string; phone: string };
type PickedProperty = { id: string; code: string | null; title: string; region: string; address: string | null };

/** مقدار ورودی را طوری ست می‌کند که React (MoneyField) هم متوجه شود. */
function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) setter.call(el, value); else el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function faDateShort(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("fa-IR-u-nu-latn", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" })
      .format(new Date(iso)).replace(/\d/g, (d) => FA_D[Number(d)]);
  } catch { return "—"; }
}

/** جستجو و انتخاب مشتری/ملک از CRM. */
function SearchPicker<T extends { id: string }>({ label, endpoint, pickKey, render, onPick }: {
  label: string; endpoint: string; pickKey: string;
  render: (item: T) => string; onPick: (item: T) => void;
}) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<T[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function search(value: string) {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    if (value.trim().length < 2) { setItems([]); setOpen(false); return; }
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(`${endpoint}${endpoint.includes("?") ? "&" : "?"}search=${encodeURIComponent(value.trim())}&limit=10`);
        const j = await r.json().catch(() => null);
        const list = (j?.[pickKey] ?? []) as T[];
        setItems(list); setOpen(true);
      } catch { setItems([]); }
    }, 350);
  }
  return (
    <div className="relative">
      <input
        value={q} onChange={(e) => search(convertEventDigitsToFa(e.target))} placeholder={label}
        className="w-52 rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-[13px] text-[var(--ink)] outline-none"
      />
      {open && items.length > 0 && (
        <div className="absolute right-0 top-full z-30 mt-1 max-h-64 w-72 max-w-[calc(100vw-2rem)] overflow-auto rounded-xl border border-[var(--line)] bg-white shadow-lg">
          {items.map((it) => (
            <button key={it.id} type="button"
              onClick={() => { onPick(it); setQ(""); setOpen(false); }}
              className="block w-full px-3 py-2 text-right text-[13px] text-[var(--ink)] hover:bg-[var(--paper-2)]">
              {render(it)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ContractsPreviewPage() {
  const [tab, setTab] = useState<"sale" | "rent">("sale");
  const [sellers, setSellers] = useState(1);
  const [buyers, setBuyers] = useState(1);
  const [rentCounts, setRentCounts] = useState({ landlords: 1, tenants: 1 });
  const [initialBeMojeb, setInitialBeMojeb] = useState<boolean[]>([]);
  const [formKey, setFormKey] = useState(0);
  const [saved, setSaved] = useState<SavedContract[]>([]);
  const [archived, setArchived] = useState<SavedContract[]>([]);
  const [savedTotal, setSavedTotal] = useState(0);
  const [archivedTotal, setArchivedTotal] = useState(0);
  const [savedApiPage, setSavedApiPage] = useState(1);
  const [archivedApiPage, setArchivedApiPage] = useState(1);
  const [canDelete, setCanDelete] = useState(false);
  const [savedQuery, setSavedQuery] = useState("");
  const [savedPage, setSavedPage] = useState(1);
  const [view, setView] = useState<"form" | "list" | "archive">("form");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [customerA, setCustomerA] = useState<PickedCustomer | null>(null);
  const [customerB, setCustomerB] = useState<PickedCustomer | null>(null);
  const [property, setProperty] = useState<PickedProperty | null>(null);
  const [rentEnd, setRentEnd] = useState({ d: "", m: "", y: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const pendingRestore = useRef<{ v: string; c?: boolean }[] | null>(null);

  const countA = tab === "rent" ? rentCounts.landlords : sellers;
  const labelA = tab === "rent" ? "موجر" : "فروشنده";
  const labelB = tab === "rent" ? "مستاجر" : "خریدار";

  async function fetchContracts(archivedList: boolean, page = 1): Promise<{ contracts: SavedContract[]; canDelete: boolean; total: number } | null> {
    try {
      const r = await fetch(`/api/contracts?${archivedList ? "archived=1&" : ""}page=${page}&limit=200`);
      const j = await r.json().catch(() => null);
      return r.ok && Array.isArray(j?.contracts)
        ? { contracts: j.contracts, canDelete: Boolean(j.canDelete), total: Number(j.total ?? j.contracts.length) }
        : null;
    } catch { return null; /* لیست خالی می‌ماند */ }
  }
  async function loadSaved() {
    const [active, arch] = await Promise.all([fetchContracts(false), fetchContracts(true)]);
    if (active) { setSaved(active.contracts); setSavedTotal(active.total); setSavedApiPage(1); setCanDelete(active.canDelete); }
    if (arch) { setArchived(arch.contracts); setArchivedTotal(arch.total); setArchivedApiPage(1); }
  }
  async function loadMoreContracts() {
    const archivedList = view === "archive";
    const nextPage = (archivedList ? archivedApiPage : savedApiPage) + 1;
    const res = await fetchContracts(archivedList, nextPage);
    if (!res) return;
    if (archivedList) {
      setArchived((prev) => [...prev, ...res.contracts.filter((c) => !prev.some((x) => x.id === c.id))]);
      setArchivedTotal(res.total);
      setArchivedApiPage(nextPage);
    } else {
      setSaved((prev) => [...prev, ...res.contracts.filter((c) => !prev.some((x) => x.id === c.id))]);
      setSavedTotal(res.total);
      setSavedApiPage(nextPage);
    }
  }
  useEffect(() => {
    let cancelled = false;
    fetchContracts(false).then((res) => { if (!cancelled && res) { setSaved(res.contracts); setSavedTotal(res.total); setCanDelete(res.canDelete); } });
    return () => { cancelled = true; };
  }, []);

  // اعداد تایپ‌شده در فرم قرارداد فارسی شوند
  useEffect(() => {
    const onInput = (e: Event) => {
      const el = e.target as HTMLInputElement | HTMLTextAreaElement;
      if (!el.classList?.contains("contract-field")) return;
      if (/[0-9٠-٩]/.test(el.value)) {
        const start = el.selectionStart;
        const end = el.selectionEnd;
        el.value = toFaDigitsInText(el.value);
        if (start !== null && end !== null) { try { el.setSelectionRange(start, end); } catch { /* ignore */ } }
      }
    };
    document.addEventListener("input", onInput);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      const el = e.target as HTMLElement;
      if (el.tagName === "TEXTAREA" || !el.classList?.contains("contract-field")) return;
      e.preventDefault();
      const els = Array.from(document.querySelectorAll<HTMLInputElement>(".contract-print input.contract-field, .contract-print input[type=checkbox]")).filter((x) => x.offsetParent !== null);
      const i = els.indexOf(el as HTMLInputElement);
      if (i >= 0 && els[i + 1]) { els[i + 1].focus(); els[i + 1].select?.(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("input", onInput); document.removeEventListener("keydown", onKey); };
  }, []);

  // بعد از remount فرم (باز کردن قرارداد ذخیره‌شده) مقادیر برگردانده می‌شوند
  useEffect(() => {
    if (!pendingRestore.current) return;
    const values = pendingRestore.current;
    pendingRestore.current = null;
    const t = setTimeout(() => {
      const els = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(".contract-print input, .contract-print textarea");
      els.forEach((el, i) => {
        const item = values[i];
        if (!item) return;
        if (el instanceof HTMLInputElement && el.type === "checkbox") el.checked = !!item.c;
        else setInputValue(el, toFaDigitsInText(item.v ?? ""));
      });
    }, 60);
    return () => clearTimeout(t);
  }, [formKey]);

  // پیش‌نویس خودکار: هر تایپ در مرورگر ذخیره می‌شود تا با رفرش/بستن پاک نشود
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const onInput = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        try {
          const els = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(".contract-print input, .contract-print textarea");
          const values = [...els].map((el) => el instanceof HTMLInputElement && el.type === "checkbox" ? { v: "", c: el.checked } : { v: el.value });
          const tables = [...document.querySelectorAll<HTMLElement>(".contract-print [data-party-table]")];
          const beMojeb = tables.map((x) => !!x.querySelector("[data-be-mojeb]"));
          const cA = tab === "sale" ? sellers : rentCounts.landlords;
          localStorage.setItem("saj-contract-draft-" + tab, JSON.stringify({ values, beMojeb, countA: cA, countB: Math.max(1, tables.length - cA), rentEnd }));
        } catch { /* ignore */ }
      }, 400);
    };
    document.addEventListener("input", onInput);
    document.addEventListener("change", onInput);
    return () => { document.removeEventListener("input", onInput); document.removeEventListener("change", onInput); clearTimeout(t); };
  }, [tab, sellers, buyers, rentCounts, rentEnd]);

  const draftLoaded = useRef<string>("");
  useEffect(() => {
    if (draftLoaded.current === tab) return;
    draftLoaded.current = tab;
    try {
      const raw = localStorage.getItem("saj-contract-draft-" + tab);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d?.values?.some((x: { v?: string; c?: boolean }) => x.v || x.c)) return;
      // پیش‌نویس از localStorage خوانده می‌شود (سیستم بیرونی) و فقط بعد از
      // hydration در دسترس است؛ ست‌کردن state همین‌جا لازم است تا فرم با
      // تعداد طرفین و مقادیر درست remount شود.
      /* eslint-disable react-hooks/set-state-in-effect */
      if (tab === "rent") setRentCounts({ landlords: Math.max(1, d.countA ?? 1), tenants: Math.max(1, d.countB ?? 1) });
      else { setSellers(Math.max(1, d.countA ?? 1)); setBuyers(Math.max(1, d.countB ?? 1)); }
      setInitialBeMojeb(d.beMojeb ?? []);
      if (d.rentEnd) setRentEnd(d.rentEnd);
      pendingRestore.current = d.values;
      setFormKey((k) => k + 1);
      setMsg("پیش‌نویس قبلی برگشت؛ هر چی نوشته بودی سر جاشه.");
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch { /* ignore */ }
  }, [tab]);

  function partyTables() {
    return [...document.querySelectorAll<HTMLElement>(".contract-print [data-party-table]")];
  }
  function partyName(index: number): string {
    const table = partyTables()[index];
    if (!table) return "";
    const cells = table.querySelectorAll("tbody tr:first-child td");
    const first = cells[0]?.querySelector("input")?.value ?? "";
    const last = cells[1]?.querySelector("input")?.value ?? "";
    return `${first} ${last}`.trim();
  }
  function serialize() {
    const els = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(".contract-print input, .contract-print textarea");
    const values = [...els].map((el) =>
      el instanceof HTMLInputElement && el.type === "checkbox"
        ? { v: "", c: el.checked }
        : { v: el.value }
    );
    const beMojeb = partyTables().map((t) => !!t.querySelector("[data-be-mojeb]"));
    // تعداد طرفین از خود فرم خوانده می‌شود (اجاره‌نامه تعداد را داخلی نگه می‌دارد)
    const total = partyTables().length;
    const cA = tab === "sale" ? sellers : rentCounts.landlords;
    return { values, beMojeb, countA: cA, countB: Math.max(1, total - cA) };
  }

  async function saveContract() {
    setBusy(true); setMsg("");
    try {
      const data = serialize();
      const rentEndJalali = tab === "rent" && rentEnd.y && rentEnd.m && rentEnd.d
        ? { jy: Number(onlyDigits(rentEnd.y)), jm: Number(onlyDigits(rentEnd.m)), jd: Number(onlyDigits(rentEnd.d)) }
        : null;
      const body = {
        kind: tab === "rent" ? "RENT" : "SALE",
        data,
        partyAName: partyName(0) || customerA?.name || null,
        partyBName: partyName(data.countA) || customerB?.name || null,
        customerAId: customerA?.id ?? null,
        customerBId: customerB?.id ?? null,
        propertyId: property?.id ?? null,
        rentEndJalali,
      };
      const r = await fetch(currentId ? `/api/contracts/${currentId}` : "/api/contracts", {
        method: currentId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) { setMsg(j?.error ?? "ذخیره نشد؛ دوباره تلاش کن."); return; }
      setCurrentId(j.contract.id);
      setMsg(tab === "rent" && rentEndJalali
        ? "ذخیره شد. اعلان تمدید دو ماه و یک ماه قبل از پایان اجاره برای مدیرها می‌رود."
        : "قرارداد ذخیره شد.");
      loadSaved();
    } catch { setMsg("ذخیره نشد؛ ارتباط با سرور برقرار نشد."); }
    finally { setBusy(false); }
  }

  function openContract(c: SavedContract) {
    setTab(c.kind === "RENT" ? "rent" : "sale");
    const cA = Math.max(1, c.data?.countA ?? 1);
    const cB = Math.max(1, c.data?.countB ?? 1);
    if (c.kind === "RENT") setRentCounts({ landlords: cA, tenants: cB });
    else { setSellers(cA); setBuyers(cB); }
    setInitialBeMojeb(c.data?.beMojeb ?? []);
    setCustomerA(c.customerA); setCustomerB(c.customerB); setProperty(c.property);
    if (c.rentEndAt) {
      const parts = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", { timeZone: "Asia/Tehran", year: "numeric", month: "numeric", day: "numeric" })
        .formatToParts(new Date(c.rentEndAt));
      const get = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
      setRentEnd({ d: get("day"), m: get("month"), y: get("year") });
    } else setRentEnd({ d: "", m: "", y: "" });
    setCurrentId(c.id);
    pendingRestore.current = c.data?.values ?? [];
    setFormKey((k) => k + 1);
    setMsg("قرارداد ذخیره‌شده باز شد؛ ویرایش کن و دوباره ذخیره بزن.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // حذف قرارداد ذخیره‌شده با نگه‌داشتن دکمه تأیید می‌شود (HoldToConfirm)؛
  // کلیک ساده حذف نمی‌کند و window.confirm دیگر نیست (specs/microinteractions).
  async function deleteContract(c: SavedContract) {
    const r = await fetch(`/api/contracts/${c.id}`, { method: "DELETE" });
    if (r.ok) {
      if (currentId === c.id) setCurrentId(null);
      setMsg("حذف شد.");
      loadSaved();
    } else {
      const j = await r.json().catch(() => null);
      setMsg(j?.error ?? "حذف نشد؛ دوباره تلاش کن.");
    }
  }

  // بایگانی و برگرداندن: قرارداد بایگانی‌شده از فهرست اصلی بیرون می‌رود،
  // در بخش بایگانی دیده می‌شود و یادآوری پایان اجاره‌اش متوقف است.
  async function archiveContract(c: SavedContract, action: "archive" | "restore") {
    const r = await fetch(`/api/contracts/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (r.ok) {
      if (action === "archive" && currentId === c.id) setCurrentId(null);
      setMsg(action === "archive" ? "قرارداد بایگانی شد." : "قرارداد از بایگانی برگشت.");
      loadSaved();
    } else setMsg(action === "archive" ? "بایگانی نشد؛ دوباره تلاش کن." : "برگرداندن نشد؛ دوباره تلاش کن.");
  }

  function newContract() {
    setCurrentId(null); setCustomerA(null); setCustomerB(null); setProperty(null);
    setRentEnd({ d: "", m: "", y: "" });
    setSellers(1); setBuyers(1); setRentCounts({ landlords: 1, tenants: 1 });
    setInitialBeMojeb([]);
    pendingRestore.current = null;
    setFormKey((k) => k + 1);
    setMsg("");
  }

  /** مشتری انتخاب‌شده از CRM: اسم و تلفن در جدول طرفین می‌نشیند. */
  function fillParty(index: number, customer: PickedCustomer) {
    const table = partyTables()[index];
    if (!table) return;
    const cells = table.querySelectorAll("tbody tr:first-child td");
    const parts = customer.name.trim().split(/\s+/);
    const first = cells[0]?.querySelector("input");
    const last = cells[1]?.querySelector("input");
    const phone = cells[7]?.querySelector("input");
    if (first) setInputValue(first, toFaDigitsInText(parts[0] ?? ""));
    if (last) setInputValue(last, toFaDigitsInText(parts.slice(1).join(" ")));
    if (phone) setInputValue(phone, faDigits(customer.phone ?? ""));
  }
  function pickCustomer(side: "A" | "B", customer: PickedCustomer) {
    if (side === "A") { setCustomerA(customer); fillParty(0, customer); }
    else { setCustomerB(customer); fillParty(countA, customer); }
  }
  function pickProperty(p: PickedProperty) {
    setProperty(p);
    // مبایعه‌نامه: نشانی ملک در ماده ۲ (تنها فیلد ۱۶ رمی) اگر خالی است پر می‌شود
    if (tab === "sale" && (p.address || p.region)) {
      const addr = document.querySelector<HTMLInputElement>(".contract-print .cfw-16");
      if (addr && !addr.value) setInputValue(addr, toFaDigitsInText(p.address ?? p.region));
    }
  }
  function printContract() { window.print(); }

  return (
    <main className="mx-auto w-full max-w-5xl overflow-x-clip px-3 py-5 sm:px-5 print:max-w-none print:overflow-visible print:p-0">

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-lg font-bold text-[var(--ink)]">قراردادها — {tab === "sale" ? "مبایعه‌نامه" : "اجاره‌نامه"}</h1>
          <p className="mt-1 text-[13px] text-[var(--ink-3)]">
            جاهای خالی را پر کن و چاپ بگیر. هر فرم سه صفحه A4 است.
          </p>
        </div>
        <button
          onClick={printContract}
          className="rounded-xl bg-[var(--ink)] px-5 py-2.5 text-[14px] font-bold text-white pressable"
        >
          چاپ قرارداد
        </button>
      </div>


      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <button type="button" onClick={() => setView("form")} className={"rounded-xl px-5 py-2.5 text-[14px] font-bold pressable " + (view === "form" ? "bg-[var(--ink)] text-white" : "border border-[var(--line)] bg-white text-[var(--ink-2)]")}>نوشتن قرارداد</button>
        <button type="button" onClick={() => { setView("list"); loadSaved(); }} className={"rounded-xl px-5 py-2.5 text-[14px] font-bold pressable " + (view === "list" ? "bg-[var(--ink)] text-white" : "border border-[var(--line)] bg-white text-[var(--ink-2)]")}>قراردادهای ذخیره‌شده</button>
        <button type="button" onClick={() => { setView("archive"); loadSaved(); }} className={"rounded-xl px-5 py-2.5 text-[14px] font-bold pressable " + (view === "archive" ? "bg-[var(--ink)] text-white" : "border border-[var(--line)] bg-white text-[var(--ink-2)]")}>بایگانی</button>
      </div>

      {view === "form" && (<>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <button type="button" onClick={saveContract} disabled={busy}
          className="rounded-xl bg-emerald-700 px-5 py-2.5 text-[14px] font-bold text-white pressable disabled:opacity-50">
          {busy ? "در حال ذخیره…" : currentId ? "ذخیره تغییرات" : "ذخیره قرارداد"}
        </button>
        <button type="button" onClick={newContract}
          className="rounded-xl bg-[var(--steel-soft)] border border-[var(--steel-line)] text-[var(--steel)] font-semibold hover:bg-[var(--steel-line)] px-4 py-2.5 text-[13px] pressable">
          قرارداد جدید
        </button>
        <SearchPicker<PickedCustomer> label={`انتخاب ${labelA} از مالک‌ها…`} endpoint="/api/customers?category=owners" pickKey="customers"
          render={(c) => `${c.name} — ${faDigits(c.phone)}`} onPick={(c) => pickCustomer("A", c)} />
        <SearchPicker<PickedCustomer> label={`انتخاب ${labelB} از مشتری‌ها…`} endpoint="/api/customers?category=customers" pickKey="customers"
          render={(c) => `${c.name} — ${faDigits(c.phone)}`} onPick={(c) => pickCustomer("B", c)} />
        <SearchPicker<PickedProperty> label="انتخاب ملک از فایل‌ها…" endpoint="/api/properties" pickKey="properties"
          render={(pr) => `${faDigits(pr.code ?? "")} ${pr.title} — ${pr.region}`} onPick={pickProperty} />
      </div>
      {(customerA || customerB || property) && (
        <div className="mb-4 flex flex-wrap gap-2 text-[12px] print:hidden">
          {customerA && <span className="rounded-full bg-emerald-50 px-3 py-1 font-bold text-emerald-800">{labelA}: {customerA.name} ({faDigits(customerA.phone)})<button type="button" onClick={() => setCustomerA(null)} className="mr-2 text-emerald-600">✕</button></span>}
          {customerB && <span className="rounded-full bg-emerald-50 px-3 py-1 font-bold text-emerald-800">{labelB}: {customerB.name} ({faDigits(customerB.phone)})<button type="button" onClick={() => setCustomerB(null)} className="mr-2 text-emerald-600">✕</button></span>}
          {property && <span className="rounded-full bg-[var(--steel-soft)] px-3 py-1 font-bold text-[var(--steel)]">ملک: {faDigits(property.code ?? "")} {property.title} — {property.region}<button type="button" onClick={() => setProperty(null)} className="mr-2 text-[var(--steel)]">✕</button></span>}
        </div>
      )}
      {tab === "rent" && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] print:hidden">
          <span className="font-bold text-[var(--amber)]">تاریخ پایان اجاره (برای اعلان تمدید):</span>
          <input value={faDigits(rentEnd.d)} onChange={(e) => setRentEnd({ ...rentEnd, d: onlyDigits(e.target.value) })} placeholder="روز" inputMode="numeric" className="w-16 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-center outline-none" />/
          <input value={faDigits(rentEnd.m)} onChange={(e) => setRentEnd({ ...rentEnd, m: onlyDigits(e.target.value) })} placeholder="ماه" inputMode="numeric" className="w-16 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-center outline-none" />/
          <input value={faDigits(rentEnd.y)} onChange={(e) => setRentEnd({ ...rentEnd, y: onlyDigits(e.target.value) })} placeholder="سال" inputMode="numeric" className="w-20 rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-center outline-none" />
          <span className="text-amber-800">دو ماه و یک ماه قبل از پایان، برای مدیرها اعلان تمدید می‌رود.</span>
        </div>
      )}
      {msg && <div className="mb-4 rounded-xl border border-[var(--line)] bg-white px-4 py-2.5 text-[13px] font-semibold text-[var(--ink)] print:hidden">{msg}</div>}
      </>)}
      {(view === "list" || view === "archive") && (
        <div className="mb-5 rounded-2xl border border-[var(--line)] bg-white p-4 print:hidden">
          {msg && <div className="mb-3 rounded-xl border border-[var(--line)] bg-[var(--paper-2)] px-4 py-2.5 text-[13px] font-semibold text-[var(--ink)]">{msg}</div>}
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-bold text-[var(--ink)]">{view === "archive" ? "بایگانی قراردادها" : "قراردادهای ذخیره‌شده"} ({(view === "archive" ? archivedTotal || archived.length : savedTotal || saved.length).toLocaleString("fa-IR")})</span>
            <input value={savedQuery} onChange={(e) => { setSavedQuery(convertEventDigitsToFa(e.target)); setSavedPage(1); }} placeholder="جستجو با اسم طرفین یا ملک…" className="w-56 rounded-lg border border-[var(--line)] px-3 py-1.5 text-[13px] outline-none" />
            <span className="flex items-center gap-1 text-[13px]">از تاریخ <input value={dateFrom} onChange={(e) => { setDateFrom(convertEventDigitsToFa(e.target)); setSavedPage(1); }} placeholder="۱۴۰۵/۰۹/۰۱" className="w-28 rounded-lg border border-[var(--line)] px-2 py-1.5 text-center text-[13px] outline-none" /></span>
            <span className="flex items-center gap-1 text-[13px]">تا تاریخ <input value={dateTo} onChange={(e) => { setDateTo(convertEventDigitsToFa(e.target)); setSavedPage(1); }} placeholder="۱۴۰۵/۰۹/۳۰" className="w-28 rounded-lg border border-[var(--line)] px-2 py-1.5 text-center text-[13px] outline-none" /></span>
          </div>
          {(() => {
            const q = savedQuery.trim();
            const toNum = (x: string) => Number(x.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/\D/g, ""));
            const fromN = dateFrom ? toNum(dateFrom) : 0;
            const toN = dateTo ? toNum(dateTo) : 99999999;
            const jalaliNum = (iso: string) => { const parts = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso)); const g = (t: string) => parts.find((x) => x.type === t)?.value ?? "0"; return Number(g("year")) * 10000 + Number(g("month")) * 100 + Number(g("day")); };
            const qNorm = normalizeDigitsForSearch(q);
            const filtered = (view === "archive" ? archived : saved).filter((c) => (!q || [c.partyAName, c.partyBName, c.property?.title, c.property?.code].some((x) => x != null && normalizeDigitsForSearch(x).includes(qNorm))) && jalaliNum(c.updatedAt) >= fromN && jalaliNum(c.updatedAt) <= toN);
            const perPage = 10;
            const pages = Math.max(1, Math.ceil(filtered.length / perPage));
            const page = Math.min(savedPage, pages);
            const rows = filtered.slice((page - 1) * perPage, page * perPage);
            return (<>
          <div className="divide-y divide-[var(--line)]">
            {rows.length === 0 && <div className="py-3 text-[13px] text-[var(--ink-3)]">{view === "archive" ? "قرارداد بایگانی‌شده‌ای با این جستجو پیدا نشد." : "قراردادی با این جستجو پیدا نشد."}</div>}
            {rows.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center gap-2 py-2 text-[13px]">
                <span className="rounded-full bg-[var(--paper-3)] px-2.5 text-[var(--ink)] py-0.5 font-bold">{c.kind === "RENT" ? "اجاره‌نامه" : "مبایعه‌نامه"}</span>
                <span className="font-semibold text-[var(--ink)]">{c.partyAName ?? "—"} ← {c.partyBName ?? "—"}</span>
                {c.property && <span className="text-[var(--ink-3)]">ملک: {faDigits(c.property.code ?? "")} {c.property.title}</span>}
                {c.kind === "RENT" && c.rentEndAt && <span className="text-amber-700">پایان اجاره: {faDateShort(c.rentEndAt)}</span>}
                <span className="text-[var(--ink-3)]">{faDateShort(c.updatedAt)}</span>
                {view === "archive" && c.archivedAt && <span className="text-[var(--ink-3)]">بایگانی: {faDateShort(c.archivedAt)}</span>}
                <span className="mr-auto flex flex-wrap gap-2">
                  {view === "list" && <button type="button" onClick={() => { openContract(c); setView("form"); }} className="rounded-lg border border-[var(--line)] px-3 py-1 font-bold text-[var(--ink-2)]">باز کردن</button>}
                  {view === "list"
                    ? <button type="button" onClick={() => archiveContract(c, "archive")} className="rounded-lg border border-[var(--line)] px-3 py-1 font-bold text-[var(--ink-2)]">بایگانی</button>
                    : <button type="button" onClick={() => archiveContract(c, "restore")} className="rounded-lg border border-emerald-200 px-3 py-1 font-bold text-emerald-700">برگرداندن</button>}
                  {canDelete && <HoldToConfirm label="حذف" onConfirm={() => deleteContract(c)} ariaLabel={`حذف قرارداد ${c.partyAName ?? ""} — برای تأیید نگه دارید`} className="rounded-lg border border-red-200 px-3 py-1 font-bold text-red-600" />}
                </span>
              </div>
            ))}
          </div>
          {(view === "archive" ? archived.length < archivedTotal : saved.length < savedTotal) && (
            <div className="mt-3 flex justify-center">
              <button type="button" onClick={() => void loadMoreContracts()} className="rounded-lg border border-[var(--line)] px-3 py-1 text-[13px] font-bold">
                نمایش بیشتر ({(view === "archive" ? archived.length : saved.length).toLocaleString("fa-IR")} از {(view === "archive" ? archivedTotal : savedTotal).toLocaleString("fa-IR")})
              </button>
            </div>
          )}
          {pages > 1 && (
            <div className="mt-3 flex items-center justify-center gap-2 text-[13px] font-bold">
              <button type="button" disabled={page <= 1} onClick={() => setSavedPage(page - 1)} className="rounded-lg border border-[var(--line)] px-3 py-1 disabled:opacity-40">قبلی</button>
              <span>صفحه {page.toLocaleString("fa-IR")} از {pages.toLocaleString("fa-IR")}</span>
              <button type="button" disabled={page >= pages} onClick={() => setSavedPage(page + 1)} className="rounded-lg border border-[var(--line)] px-3 py-1 disabled:opacity-40">بعدی</button>
            </div>
          )}
            </>);
          })()}
        </div>
      )}

      {view === "form" && (<>
      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <button type="button" onClick={() => setTab("sale")} className={"rounded-xl px-5 py-2.5 text-[14px] font-bold pressable " + (tab === "sale" ? "bg-[var(--ink)] text-white" : "border border-[var(--line)] bg-white text-[var(--ink-2)]")}>مبایعه‌نامه</button>
        <button type="button" onClick={() => setTab("rent")} className={"rounded-xl px-5 py-2.5 text-[14px] font-bold pressable " + (tab === "rent" ? "bg-[var(--ink)] text-white" : "border border-[var(--line)] bg-white text-[var(--ink-2)]")}>اجاره‌نامه</button>
        <button type="button" onClick={() => { if (window.confirm("همه نوشته‌های فرم پاک شود؟")) { setSellers(1); setBuyers(1); setRentCounts({ landlords: 1, tenants: 1 }); setInitialBeMojeb([]); setCurrentId(null); setCustomerA(null); setCustomerB(null); setProperty(null); setRentEnd({ d: "", m: "", y: "" }); setMsg(""); pendingRestore.current = null; try { localStorage.removeItem("saj-contract-draft-" + tab); } catch { /* ignore */ } setFormKey((k) => k + 1); } }} className="rounded-xl border border-red-300 bg-white px-5 py-2.5 text-[14px] font-bold text-red-600 pressable">🧹 پاک کردن فرم</button>
      </div>

      {tab === "rent" ? <RentForm key={formKey} initialLandlords={rentCounts.landlords} initialTenants={rentCounts.tenants} initialBeMojeb={initialBeMojeb} onCountsChange={(l, t) => setRentCounts({ landlords: l, tenants: t })} /> : (
      <div className="contract-print" key={formKey}>
        {/* صفحه ۱ */}
        <PageShell page="۱ از ۳">
          <div className={H}>ماده ۱: طرفین قرارداد</div>
          {Array.from({ length: sellers }).map((_, i) => (
            <PartyTable key={"s" + i} title="فروشنده / فروشندگان" initialBeMojeb={!!initialBeMojeb[i]} onAdd={() => setSellers(sellers + 1)} addLabel="افزودن فروشنده" onRemove={sellers > 1 && i === sellers - 1 ? () => setSellers(sellers - 1) : undefined} removeLabel="حذف فروشنده" />
          ))}
          {Array.from({ length: buyers }).map((_, i) => (
            <PartyTable key={"b" + i} title="خریدار / خریداران" initialBeMojeb={!!initialBeMojeb[sellers + i]} onAdd={() => setBuyers(buyers + 1)} addLabel="افزودن خریدار" onRemove={buyers > 1 && i === buyers - 1 ? () => setBuyers(buyers - 1) : undefined} removeLabel="حذف خریدار" />
          ))}

          <div className={H}>ماده ۲- موضوع و مشخصات مورد معامله</div>
          <p className={P}>
            ۲-۱- <F w="5rem" ph="سهم" /> (سهم) دانگ یک <F w="8rem" /> دارای پلاک ثبتی به شماره <F w="8rem" /> فرعی از پلاک ثبتی به شماره <F w="8rem" /> اصلی واقع در بخش ثبتی <F w="6rem" /> حوزه ثبتی <F w="6rem" /> سمت <F w="6rem" /> به مساحت <F w="6rem" /> مترمربع به انضمام قطعه پارکینگ به شماره <F w="6rem" /> و قطعه انباری به شماره <F w="6rem" /> و به متراژ <F w="6rem" /> ثبتی سند مالکیت به شماره سریال <F w="8rem" /> صفحه <F w="5rem" /> دفتر <F w="5rem" /> شماره ثبت ملک <F w="7rem" /> مفروز و مجزی از <F w="8rem" /> دارای حق اشتراک آب اشتراکی <input type="checkbox" className="mx-1 align-middle" /> اختصاصی <input type="checkbox" className="mx-1 align-middle" /> برق اشتراکی <input type="checkbox" className="mx-1 align-middle" /> اختصاصی <input type="checkbox" className="mx-1 align-middle" /> گاز اشتراکی <input type="checkbox" className="mx-1 align-middle" /> اختصاصی <input type="checkbox" className="mx-1 align-middle" /> به نشانی <F w="16rem" /> تعداد خط <F w="5rem" /> شماره تلفن <F w="8rem" /> کد پستی <F w="8rem" />
          </p>

          <div className={H}>ماده ۳- ثمن مورد معامله</div>
          <p className={P}>
            ۳-۱ ثمن معامله بطور مقطوع <MoneyField /> تعیین گردید که به شرح ذیل پرداخت خواهد شد. مبلغ <MoneyField /> به صورت نقدی / چک:
          </p>
          <p className={P}>الباقی به صورت:</p>
          <p className={P + " mt-4"}>الف: <F w="90%" /></p>
          <p className={P + " mt-4"}>ب: <F w="90%" /></p>

          <Signatures aCount={sellers} bCount={buyers} />
        </PageShell>

        {/* صفحه ۲ */}
        <PageShell page="۲ از ۳">
          <div className={H}>ماده ۴- شرایط مربوط به تنظیم سند</div>
          <p className={P}>
            ۴-۱ طرفین متعهد شدند در تاریخ <DateField /> در دفتر خانه اسناد رسمی شماره <F w="7rem" /> واقع در شهر <F w="8rem" /> و یا دفترخانه‌ای که بانک پیشنهاد می‌نماید، ضمن انجام کلیه تعهدات و شرایط مندرج در این قرارداد نسبت به تنظیم سند رسمی مورد معامله به نام خریدار اقدام نمایند.
          </p>
          <p className={P}>
            ۴-۲ چنانچه مورد معامله دارای وام مسکن باشد فروشنده قبل از تنظیم سند متعهد و ملزم به فک رهن می‌باشد در ضمن اگر صلح حقوق در سند ذکر شده باشد قبل از تنظیم هرگونه قرارداد از بانک استعلام شود.
          </p>
          <p className={P}>
            ۴-۳ در صورت عدم حضور هریک از طرفین در دفترخانه اسناد رسمی برای تنظیم سند، گواهی سردفتر مثبت تخلف نامبرده می‌باشد.
          </p>
          <p className={P}>
            ۴-۴ عدم ارائه مستندات و مدارک لازم جهت تنظیم سند از طرف فروشنده و عدم پرداخت ثمن توسط خریدار در حکم عدم حضور است و سردفتر در موارد مذکور مجاز به صدور گواهی عدم حضور می‌باشد.
          </p>

          <div className={H}>ماده ۵: شرایط تسلیم مورد معامله</div>
          <p className={P}>
            ۵-۱ فروشنده موظف است مورد معامله را در تاریخ <DateField /> با تمامی توابع و منضمات آن تسلیم خریدار کند و هر گونه موانع در استیفا و بهره‌برداری کامل از مورد معامله را برطرف نماید. کلیه هزینه‌های ناشی از تسلیم بر عهده فروشنده خواهد بود.
          </p>
          <p className={P}>
            ۵-۲ در صورتیکه معلوم گردد که مورد معامله به علتی غیر از عامل قوه قاهره مانند رهن، مصادره، عملیات اجرائی دادگستری یا اجرای اسناد رسمی، مستحق للغیر و غصبی بوده و قانوناً قابل انتقال به خریدار نمی‌باشد و یا بعد از استعلام شهرداری ملک مورد معامله در مسیر بلوار یا طرح‌های مختلف آموزشی، بهداشتی و … قرار داشته باشد، فروشنده موظف است علاوه بر استرداد معامله مبلغ <MoneyField /> بابت خسارات وارده به خریدار پرداخت نماید.
          </p>

          <div className={H}>ماده ۶- آثار قرارداد</div>
          <p className={P}>
            ۶-۱ فروشنده متعهد است حداکثر تا زمان مقرر برای تنظیم سند رسمی کلیه مجوزهای لازم را در خصوص مورد معامله از مراجع مختلف از قبیل مفاصاحساب شهرداری، اداره اوقاف، دارایی، شهرسازی، اداره آب و فاضلاب، تامین اجتماعی، برق، گاز و مخابرات و غیره را اخذ نماید و کلیه بدهی‌های احتمالی در خصوص توابع، اعیان، مستحدثات و امکانات موجود در مورد معامله را تسویه نماید.
          </p>
          <p className={P}>
            ۶-۲ هزینه‌های نقل و انتقال اعم از دارایی، شهرداری اوقاف به عهده فروشنده است و هزینه‌های حق الثبت و حق التحریر به عهده خریدار می‌باشد.
          </p>
          <p className={P}>
            ۶-۳ قیمت مورد معامله در بند ۱ ماده ۳ این قرارداد به هیچ عنوان و به جهت نوسان قیمت‌ها و یا تورم قابل تغییر نیست و از این حیث حق و ادعایی برای طرفین قرارداد متصور نمی‌باشد.
          </p>
          <p className={P}>
            ۶-۴ کلیه خیارات از جمله خیار غبن به استثنای خیار تدلیس با اقرار طرفین اسقاط گردید.
          </p>

          <Signatures aCount={sellers} bCount={buyers} />
        </PageShell>

        {/* صفحه ۳ */}
        <PageShell page="۳ از ۳">
          <p className={P}>
            ۶-۵ در صورت عدم اجرای هریک از تعهدات فروشنده که در این قرارداد مقرر شده است وی مکلف است به ازای هر روز تأخیر مبلغ <MoneyField w="9rem" /> به عنوان خسارت تأخیر اجرای تعهد در وجه طرف مقابل پرداخت نماید و در صورتیکه ممتنع از انجام تعهدات مندرج در این قرارداد خریدار باشد وی مکلف است به ازا هر روز تأخیر مبلغ <MoneyField w="9rem" /> به عنوان خسارت تأخیر اجرای تعهد در وجه طرف مقابل پرداخت نماید. خسارت فوق علاوه بر انجام تعهد اصلی بوده و با آن قابل جمع است.
          </p>
          <p className={P}>
            ۶-۶ این قرارداد در صورت فقدان مهر و امضاء مشاور املاک فاقد اعتبار می‌باشد.
          </p>
          <p className={P}>
            ۶-۷ طرفین پس از احراز هویت یکدیگر، اصل و سند و کلیه اوراق مربوطه به رویت و قبولی طرفین قرارداد رسیده و با امضا رونوشت (کپی) اوراق مزبور به این امر اقرار نموده‌اند.
          </p>
          <p className={P}>
            ۶-۸ شماره شبای فروشنده: <F w="14rem" /> شماره کارت فروشنده: <F w="12rem" />
          </p>
          <p className={P}>
            ۶-۹ شماره شبای خریدار: <F w="14rem" /> شماره کارت خریدار: <F w="12rem" />
          </p>

          <div className={H}>ماده ۷: فایل متعاملین</div>
          <p className={P}>
            ۷-۱ کلیه اشخاص حقیقی و حقوقی ملزم بوده حق الزحمه مشاور املاک را طبق تعرفه کمیسیون نظارت شهرستان <F w="10rem" /> به طور جداگانه برعهده بگیرند و همزمان با امضای قرارداد مبلغ تعرفه را پرداخت کنند و پس از آن اقدام به اخذ کد رهگیری شود.
          </p>
          <p className={P}>
            ۷-۲ این مبایعه نامه به استناد ماده ۳۴۳ و ۳۵۲ قانون تجارت تنظیم گردیده است و فسخ یا اقاله قرارداد تاثیری در میزان حق الزحمه نخواهد داشت.
          </p>
          <p className={P}>
            ۷-۳ ضمناً مالیات بر ارزش افزوده ۹٪ از طرفین خواهد شد.
          </p>

          <div className={H}>توضیحات:</div>
          <textarea
            rows={10}
            className="contract-field mt-2 w-full resize-none border border-neutral-700 bg-transparent px-3 py-2 text-[11px] font-semibold leading-6 outline-none"
          />

          <Signatures aCount={sellers} bCount={buyers} />
        </PageShell>
      </div>
      )}
      </>)}
    </main>
  );
}
