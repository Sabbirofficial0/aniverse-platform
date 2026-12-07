import { useState, type FormEvent, type ReactNode } from "react";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12 animate-fade-up">
      <div className="rounded-2xl bg-card p-6 shadow-glow ring-1 ring-border sm:p-8">
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export function Field(props: { label: string; name: string; type?: string; autoComplete?: string; defaultValue?: string; textarea?: boolean }) {
  const cls = "w-full rounded-lg border border-input bg-secondary px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/30";
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">{props.label}</span>
      {props.textarea ? (
        <textarea name={props.name} defaultValue={props.defaultValue} rows={3} className={cls} />
      ) : (
        <input name={props.name} type={props.type ?? "text"} autoComplete={props.autoComplete} defaultValue={props.defaultValue} className={cls} />
      )}
    </label>
  );
}

export function useFormSubmit(fn: (data: Record<string, string>) => Promise<unknown>) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await fn(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(false);
    }
  };
  return { error, pending, onSubmit };
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button disabled={pending} className="w-full rounded-full bg-gradient-primary px-6 py-3 text-sm font-bold text-primary-foreground shadow-glow transition disabled:opacity-60">
      {pending ? "Please wait…" : children}
    </button>
  );
}

export function FormError({ error }: { error: string | null }) {
  return error ? <p role="alert" className="rounded-lg bg-destructive/15 px-3 py-2 text-sm text-destructive">{error}</p> : null;
}
