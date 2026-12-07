import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { login } from "@/lib/auth/auth.functions";
import { AuthCard, Field, FormError, SubmitButton, useFormSubmit } from "@/components/auth/auth-form";

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>) => ({ redirect: typeof s["redirect"] === "string" && s["redirect"].startsWith("/") ? s["redirect"] : "/profile" }),
  head: () => ({ meta: [{ title: "Sign in — AniVerse" }, { name: "description", content: "Sign in to AniVerse to sync favorites and watch history." }, { property: "og:title", content: "Sign in — AniVerse" }, { property: "og:description", content: "Sign in to AniVerse." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: LoginPage,
});

function LoginPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const doLogin = useServerFn(login);
  const { error, pending, onSubmit } = useFormSubmit(async (d) => {
    await doLogin({ data: { identifier: d["identifier"] ?? "", password: d["password"] ?? "" } });
    qc.clear();
    await navigate({ to: redirect, replace: true });
  });
  return (
    <AuthCard title="Welcome back" subtitle="Sign in to keep your favorites and history.">
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Email or username" name="identifier" autoComplete="username" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
        <FormError error={error} />
        <SubmitButton pending={pending}>Sign in</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">New here? <Link to="/register" className="font-semibold text-primary">Create an account</Link></p>
    </AuthCard>
  );
}
