export default function Privacy() {
  return (
    <div className="container-page max-w-3xl py-14 md:py-20">
      <p className="text-sm font-semibold uppercase tracking-wider text-royal">Legal</p>
      <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-primary">Privacy Policy</h1>
      <div className="card mt-8 space-y-4 p-7 leading-relaxed text-muted">
        <p>This platform collects only the data necessary to operate educational services. Data is stored securely and access is role-restricted.</p>
        <p>Account data is visible only to authorized staff. Passwords are stored as secure hashes and are never kept in plain text.</p>
        <p>Application data is used only to process admissions. You can request a correction or removal of your data by contacting the admissions team.</p>
      </div>
    </div>
  );
}
