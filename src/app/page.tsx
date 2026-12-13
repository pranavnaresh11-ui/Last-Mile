import { COPY } from "@/contracts";

export default function Home() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">{COPY.productName}</h1>
      <p className="text-lg text-muted-foreground">{COPY.tagline}</p>
      <p className="text-sm text-muted-foreground">{COPY.neverSends}</p>
    </div>
  );
}
