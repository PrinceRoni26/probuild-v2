import type { Metadata } from "next";
import Image from "next/image";
import { LoginForm } from "@/features/auth/components/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  inactive: "This account is inactive. Contact your administrator.",
  profile: "Your account has no profile yet. Contact your administrator.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section
        className="relative flex flex-col items-center justify-center gap-6 overflow-hidden bg-gradient-to-br from-brand-deep via-[#135a60] to-primary px-6 py-12 text-center text-white lg:py-0"
        aria-label="Prodisenyo Builders Corp"
      >
        <Image src="/brand/mark-white.png" alt="" width={220} height={160} className="h-24 w-auto lg:h-36" priority />
        <div>
          <p className="font-heading text-2xl font-semibold lg:text-4xl">Prodisenyo Builders Corp</p>
          <p className="mt-3 text-xs tracking-[0.35em] text-white/80 uppercase lg:text-sm">Building dreams into reality</p>
        </div>
      </section>
      <section className="flex items-center justify-center bg-background px-4 py-10">
        <LoginForm next={next} initialError={error ? (ERRORS[error] ?? null) : null} />
      </section>
    </main>
  );
}
