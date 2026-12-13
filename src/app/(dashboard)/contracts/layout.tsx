import { redirect } from "next/navigation";
import { getSessionFromCookies } from "@/lib/auth";

// بخش قراردادها فقط برای مدیر (OWNER) و مدیر قرارداد است؛
// بقیه حتی با لینک مستقیم هم به داشبورد برگردانده می‌شوند.
export default async function ContractsLayout({ children }: { children: React.ReactNode }) {
  const session = await getSessionFromCookies();
  if (!session) redirect("/login?next=%2Fcontracts");
  if (session.user.role !== "OWNER" && !session.user.isContractManager) {
    redirect("/dashboard");
  }
  return <>{children}</>;
}
