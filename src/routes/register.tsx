import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { register } from "@/lib/auth/auth.functions";
import { AuthCard, Field, FormError, SubmitButton, useFormSubmit } from "@/components/auth/auth-form";

export const Route = createFileRoute("/register")({
  head: () => ({ meta: [{ title: "Create account — AniVerse" }, { name: "description", content: "Create a free AniVerse account to save favorites and track what you watch." }, { property: "og:title", content: "Create account — AniVerse" }, { property: "og:description", content: "Join AniVerse for free." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: RegisterPage,
});

function RegisterPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const doRegister = useServerFn(register);
  const { error, pending, onSubmit } = useFormSubmit(async (d) => {
    await doRegister({ data: { email: d["email"] ?? "", username: d["username"] ?? "", password: d["password"] ?? "" } });
    qc.clear();
    await navigate({ to: "/profile", replace: true });
  });
  return (
    <AuthCard title="Create your account" subtitle="Save favorites and pick up where you left off.">
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Username" name="username" autoComplete="username" />
        <Field label="Password (8+ characters)" name="password" type="password" autoComplete="new-password" />
        <FormError error={error} />
        <SubmitButton pending={pending}>Create account</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">Already have an account? <Link to="/login" search={{ redirect: "/profile" }} className="font-semibold text-primary">Sign in</Link></p>
    </AuthCard>
  );
}
