import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { NotificationList } from "@/components/notification-list";
import { WordMark } from "@/components/wordmark";
import { AccountNav } from "@/components/account-nav";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=%2Fnotifications");

  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <WordMark />
          {/* Attendees land here too, not only organisers: the usual links,
              with "Organiser mode" for people who run events. */}
          <AccountNav />
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-ink">Notifications</h1>
          <Link href="/profile/notifications" className="text-sm font-semibold text-purple">
            Settings
          </Link>
        </div>
        <NotificationList />
      </main>
    </div>
  );
}
