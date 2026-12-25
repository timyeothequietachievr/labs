import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { KeywordsPrototypePage } from "@/components/cv-tool/KeywordPrototypeView";
import { getCvSession, localTestAdminEmail } from "@/lib/cv-tool/auth";
import {
  KEYWORD_PROTOTYPES,
  PROTOTYPE_TOPICS,
  REMOVED_KEYWORD_LAYOUTS,
} from "@/lib/cv-tool/prototype-sample";

export default async function PrototypeTopicPage({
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

  if (
    KEYWORD_PROTOTYPES.some((prototype) => prototype.slug === slug) ||
    REMOVED_KEYWORD_LAYOUTS.some((layout) => layout === slug)
  ) {
    redirect("/cv-tool/keyword-prototypes/keywords");
  }
  if (!PROTOTYPE_TOPICS.some((topic) => topic.slug === slug)) notFound();
  if (slug === "keywords") return <KeywordsPrototypePage />;
  notFound();
}
