import { Trophy } from "@/components/icons";

export default function Achievements() {
  return (
    <div>
      <section className="hero-glow border-b border-border/60">
        <div className="container-page py-14 md:py-20">
          <p className="text-sm font-semibold uppercase tracking-wider text-royal">Milestones</p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-primary">Achievements</h1>
          <p className="mt-3 max-w-xl text-muted">Verified institutional achievements will be published here.</p>
        </div>
      </section>
      <section className="container-page py-12">
        <div className="card p-12 text-center"><Trophy className="mx-auto h-8 w-8 text-royal" /><p className="mt-3 font-semibold text-primary">No achievements published yet.</p><p className="mt-1 text-sm text-muted">Only verified results are added by the HR team.</p></div>
      </section>
    </div>
  );
}
