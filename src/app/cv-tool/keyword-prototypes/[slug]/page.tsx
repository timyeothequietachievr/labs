import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { KeywordPrototypeView } from "@/components/cv-tool/KeywordPrototypeView";
import { getCvSession, localTestAdminEmail } from "@/lib/cv-tool/auth";
import { KEYWORD_PROTOTYPES, type KeywordPrototypeSlug } from "@/lib/cv-tool/prototype-sample";

export default async function KeywordPrototypePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await getCvSession();
  if (!session) {
    const host = (await headers()).get("host");
    if (localTestAdminEmail(host)) {
      redirect(`/api/cv-tool/local-signin?next=/cv-tool/keyword-prototypes/${slug}`);
    }
    redirect("/cv-tool/login");
  }

  if (!KEYWORD_PROTOTYPES.some((prototype) => prototype.slug === slug)) notFound();
  return <KeywordPrototypeView slug={slug as KeywordPrototypeSlug} />;
}
