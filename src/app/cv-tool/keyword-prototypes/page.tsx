import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCvSession, localTestAdminEmail } from "@/lib/cv-tool/auth";
import { PROTOTYPE_TOPICS } from "@/lib/cv-tool/prototype-sample";

export default async function PrototypeIndexPage() {
  const session = await getCvSession();
  if (!session) {
    const host = (await headers()).get("host");
    if (localTestAdminEmail(host)) redirect("/api/cv-tool/local-signin?next=/cv-tool/keyword-prototypes");
    redirect("/cv-tool/login");
  }

  return (
    <div className="labs-shell min-h-screen">
      <header className="border-b border-paper-200 bg-paper-soft/70 px-4 py-3">
        <p className="eyebrow text-warm-500">Quiet Achiever · Labs</p>
        <h1 className="font-display text-2xl text-charcoal">Prototypes</h1>
        <p className="mt-1 max-w-2xl text-sm text-warm-700">
          Each tile opens one prototype topic. The working CV review stays at /cv-tool.
        </p>
        <Link href="/cv-tool" className="mt-2 inline-block text-sm font-semibold underline">
          Back to the CV tool
        </Link>
      </header>
      <main className="grid gap-3 p-3 md:grid-cols-2">
        {PROTOTYPE_TOPICS.map((topic) => (
          <Link
            key={topic.slug}
            href={`/cv-tool/keyword-prototypes/${topic.slug}`}
            className="labs-project border border-paper-200 bg-paper-soft/80 p-4 hover:border-ember"
          >
            <p className="eyebrow text-warm-500">Topic</p>
            <h2 className="mt-1 font-display text-xl text-charcoal">{topic.name}</h2>
            <p className="mt-2 text-sm text-warm-700">{topic.summary}</p>
          </Link>
        ))}
      </main>
    </div>
  );
}
