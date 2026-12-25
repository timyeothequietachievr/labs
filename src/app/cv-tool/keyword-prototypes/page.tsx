import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCvSession, localTestAdminEmail } from "@/lib/cv-tool/auth";
import { KEYWORD_PROTOTYPES } from "@/lib/cv-tool/prototype-sample";

export default async function KeywordPrototypeIndexPage() {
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
        <h1 className="font-display text-2xl text-charcoal">Keyword layouts</h1>
        <p className="mt-1 max-w-2xl text-sm text-warm-700">
          Five layouts for the Keywords panel and the job description. The working CV review stays at /cv-tool.
        </p>
        <Link href="/cv-tool" className="mt-2 inline-block text-sm font-semibold underline">
          Back to the CV tool
        </Link>
      </header>
      <main className="grid gap-3 p-3 md:grid-cols-2">
        {KEYWORD_PROTOTYPES.map((prototype, index) => (
          <Link
            key={prototype.slug}
            href={`/cv-tool/keyword-prototypes/${prototype.slug}`}
            className="border border-paper-200 bg-paper-soft/80 p-4 hover:border-ember"
          >
            <p className="eyebrow text-warm-500">Layout {index + 1}</p>
            <h2 className="mt-1 font-display text-xl text-charcoal">{prototype.name}</h2>
            <p className="mt-2 text-sm text-warm-700">{prototype.summary}</p>
          </Link>
        ))}
      </main>
    </div>
  );
}
