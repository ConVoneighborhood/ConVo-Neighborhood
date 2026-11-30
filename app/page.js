export default function Home() {
  return (
    <>
      <section className="card" style={{ background: 'linear-gradient(135deg,#fff7e3,#ffe0b8)' }}>
        <p className="pill">ConVo is Conversation</p>
        <h1>Welcome to the Neighborhood.</h1>
        <p style={{ maxWidth: 640 }}>One portal for everyone who builds with ConVo Neighborhood. Residents train and work here, Neighbors follow their projects, and Kinfolks partner with us. Your position, your pace, your potential.</p>
        <p style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <a className="btn" href="/register">Create your account</a>
          <a className="btn ghost" href="/login">Log in</a>
        </p>
      </section>
      <div className="grid">
        <div className="card"><h3>Neighbors</h3><p className="muted">Clients, customers, prospects and job seekers.</p></div>
        <div className="card"><h3>Residents</h3><p className="muted">CVN contractors: onboarding, training and your workstation.</p></div>
        <div className="card"><h3>Kinfolks</h3><p className="muted">Partners, mentors and brand ambassadors.</p></div>
      </div>
    </>
  );
}
