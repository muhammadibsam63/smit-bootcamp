import { HelpCircle } from "@/components/icons";

export default function Faq() {
  const faqs = [
    { q: "How do I apply?", a: "Use the Apply Now page to submit your application. You will receive a reference number to track it." },
    { q: "Is there a fee?", a: "Fee details are provided during admissions. There is no fee to submit an application." },
    { q: "Do I get a certificate?", a: "Yes. Certificates are issued upon successful completion and can be verified online with the certificate ID." },
    { q: "How does attendance work?", a: "Students check in and check out from the Attendance page in their portal. Mentors can also mark attendance for a batch." },
    { q: "How do I get a portal account?", a: "Accounts are created by HR only. Public sign-up is not available." },
    { q: "I forgot my password. What should I do?", a: "Use the Forgot Password link on the login page to request a reset link." },
  ];
  return (
    <div>
      <section className="hero-glow border-b border-border/60">
        <div className="container-page py-14 md:py-20">
          <p className="text-sm font-semibold uppercase tracking-wider text-royal">Help center</p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-primary">Frequently Asked Questions</h1>
          <p className="mt-3 max-w-xl text-muted">Quick answers about admissions, attendance, certificates and accounts.</p>
        </div>
      </section>
      <section className="container-page max-w-3xl py-12">
        <div className="space-y-4">
          {faqs.map((f) => (
            <details key={f.q} className="card group p-5 open:shadow-lg">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-primary">
                <span className="flex items-center gap-3"><HelpCircle className="h-4 w-4 shrink-0 text-royal" />{f.q}</span>
                <span className="text-xl leading-none text-muted transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 pl-7 text-sm leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
