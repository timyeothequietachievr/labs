import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  Field,
  JsButton,
  JsCard,
  JsContainer,
  JsEyebrow,
  inputClass,
} from "@/components/job-search/ui";
import { getCvSession, localTestAdminEmail } from "@/lib/cv-tool/auth";

export default async function CvToolLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await getCvSession();
  if (session) redirect("/cv-tool");
  const host = (await headers()).get("host");
  if (localTestAdminEmail(host)) redirect("/api/cv-tool/local-signin");
  const params = await searchParams;

  return (
    <div className="labs-shell min-h-screen">
      <JsContainer className="max-w-md py-16">
        <JsCard>
          <JsEyebrow>Admin access</JsEyebrow>
          <h1 className="display-headline mt-3 text-3xl text-charcoal">CV tool</h1>
          <p className="mt-3 font-reading text-sm leading-relaxed text-warm-700">
            Sign in with the CV tool admin account or an existing Labs coach session.
          </p>
          {params.error ? (
            <p className="mt-4 border border-ember-200 bg-ember-100 px-3 py-2 text-sm text-ember-deep">
              Invalid email or password.
            </p>
          ) : null}
          <form action="/api/cv-tool/login" method="post" className="mt-6 space-y-4">
            <Field label="Email">
              <input
                className={inputClass}
                type="email"
                name="email"
                required
                autoComplete="username"
              />
            </Field>
            <Field label="Password">
              <input
                className={inputClass}
                type="password"
                name="password"
                required
                autoComplete="current-password"
              />
            </Field>
            <JsButton type="submit" className="w-full">
              Sign in
            </JsButton>
          </form>
        </JsCard>
      </JsContainer>
    </div>
  );
}
