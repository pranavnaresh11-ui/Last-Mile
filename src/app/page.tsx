import { COPY } from "@/contracts";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">{COPY.productName}</h1>
      <p className="text-base text-muted-foreground">{COPY.tagline}</p>
      <p className="text-sm text-muted-foreground">{COPY.neverSends}</p>
    </main>
  );
}
