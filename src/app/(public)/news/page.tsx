import { Newspaper } from "@/components/icons";

export default function News() {
  return (
    <div>
      <section className="hero-glow border-b border-border/60">
        <div className="container-page py-14 md:py-20">
          <p className="text-sm font-semibold uppercase tracking-wider text-royal">Updates</p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-primary">News</h1>
          <p className="mt-3 max-w-xl text-muted">Announcements and updates from SMIT BOOTCAMP.</p>
        </div>
      </section>
      <section className="container-page py-12">
        <div className="card p-12 text-center"><Newspaper className="mx-auto h-8 w-8 text-royal" /><p className="mt-3 font-semibold text-primary">No news published yet.</p><p className="mt-1 text-sm text-muted">Updates will appear here when published.</p></div>
      </section>
    </div>
  );
}
