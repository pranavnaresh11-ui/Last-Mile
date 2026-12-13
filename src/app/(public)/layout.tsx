/**
 * Pages handed to people outside the operator team (native-reader comprehension forms, printable sheets,
 * acknowledgement links). They render without the operator shell: no sidebar, no sample people, no search.
 */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="mx-auto min-h-full w-full max-w-7xl px-4 py-8 print:p-0">
      {children}
    </main>
  );
}
