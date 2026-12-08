import { useEffect, useMemo, useState } from "react";

const api = async (path, options = {}) => {
  const response = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || "Something went wrong. Please try again.");
  }
  return response;
};

function Icon({ name, size = 20 }) {
  const paths = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    arrow: <><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" /><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z" /></>,
    chart: <><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-5 5" /></>,
    clock: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

function Feedback({ targetType, targetId }) {
  const [rating, setRating] = useState("");
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function submit() {
    if (!rating) return;
    setError("");
    try {
      await api("/feedback", {
        method: "POST",
        body: JSON.stringify({ target_type: targetType, target_id: targetId, rating, comment }),
      });
      setStatus("Thank you — your feedback helps us improve these steps.");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <section className="feedback-panel" aria-label="Rate this help">
      <div>
        <p className="feedback-title">Did this solve your issue?</p>
        <p className="muted small">A quick answer helps us keep this guide useful.</p>
      </div>
      {status ? <p className="success-text"><Icon name="check" size={17} />{status}</p> : (
        <div className="feedback-form">
          <div className="feedback-actions">
            <button className={`choice-button ${rating === "yes" ? "selected" : ""}`} onClick={() => setRating("yes")}>Yes, all set</button>
            <button className={`choice-button ${rating === "no" ? "selected" : ""}`} onClick={() => setRating("no")}>Not yet</button>
          </div>
          <label className="sr-only" htmlFor={`comment-${targetType}-${targetId}`}>Optional comment</label>
          <input id={`comment-${targetType}-${targetId}`} className="comment-input" maxLength="500"
            value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Anything we should know? (optional)" />
          <button className="button button-dark button-small" disabled={!rating} onClick={submit}>Send feedback</button>
        </div>
      )}
      {error && <p className="error-text">{error}</p>}
    </section>
  );
}

function GuideCard({ guide, onOpen }) {
  return (
    <article className="guide-card">
      <div className="card-icon"><Icon name="book" /></div>
      <div className="tag-row">{guide.tags?.slice(0, 2).map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div>
      <h3>{guide.title}</h3>
      <p className="muted card-summary">{guide.summary}</p>
      <div className="card-footer">
        <span className="time-label"><Icon name="clock" size={15} />{guide.fix_time_minutes} min fix</span>
        <button className="text-button" onClick={() => onOpen(guide.slug)}>Read guide <Icon name="arrow" size={16} /></button>
      </div>
    </article>
  );
}

function GuideDetail({ guide, onBack }) {
  return (
    <main className="content-wrap detail-page">
      <button className="back-button" onClick={onBack}>← All help guides</button>
      <div className="detail-heading">
        <span className="eyebrow">STEP-BY-STEP GUIDE</span>
        <h1>{guide.title}</h1>
        <p className="lead">{guide.summary}</p>
        <div className="meta-row">
          <span><Icon name="clock" size={16} />{guide.read_time_minutes} min read</span>
          <span><Icon name="check" size={16} />About {guide.fix_time_minutes} min to try</span>
        </div>
      </div>
      <section className="steps-list" aria-label="Guide steps">
        {guide.steps.map((step, index) => (
          <article className="step-card" key={step.title}>
            <span className="step-number">{String(index + 1).padStart(2, "0")}</span>
            <div><h2>{step.title}</h2><p>{step.details}</p></div>
          </article>
        ))}
      </section>
      <div className="support-note"><Icon name="shield" /><p><strong>Still stuck?</strong> You can ask your IT team for help. They will never need you to share your password.</p></div>
      <Feedback targetType="guide" targetId={guide.slug} />
    </main>
  );
}

function Troubleshooter({ flows, onOpenGuide }) {
  const [flow, setFlow] = useState(null);
  const [node, setNode] = useState(null);
  const [nodeId, setNodeId] = useState("");
  const [trail, setTrail] = useState([]);
  const [summary, setSummary] = useState("");
  const [escalation, setEscalation] = useState("");
  const [error, setError] = useState("");

  function startFlow(nextFlow) {
    setFlow(nextFlow);
    setNodeId(nextFlow ? nextFlow.start : "");
    setNode(nextFlow ? nextFlow.nodes[nextFlow.start] : null);
    setTrail([]);
    setSummary("");
    setEscalation("");
    setError("");
  }

  async function answer(value) {
    if (!flow || !node) return;
    setError("");
    try {
      const response = await api(`/flows/${flow.id}/answer`, {
        method: "POST",
        body: JSON.stringify({ node_id: nodeId, answer: value }),
      });
      const nextNode = await response.json();
      setTrail((items) => [...items, { question: node.prompt, answer: value }]);
      setNodeId(nextNode.id);
      setNode(nextNode);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function createEscalation() {
    if (!flow || !node) return;
    const text = [
      `Help needed: ${flow.title}`,
      ...trail.map((item) => `${item.question} — ${item.answer === "yes" ? "Yes" : "No"}`),
      `What I tried: ${node.message || `${node.title}: ${(node.steps || []).join(" ")}`}`,
      "Please contact me using my work account.",
    ].join("\n");
    setSummary(text);
    try {
      await api("/escalations", {
        method: "POST",
        body: JSON.stringify({ flow_id: flow.id, summary: text }),
      });
      setEscalation("Your help request summary is ready to share with IT.");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const reachedEnd = node && node.kind !== "question";
  return (
    <main className="content-wrap">
      <div className="page-heading">
        <span className="eyebrow">LET’S FIGURE IT OUT</span>
        <h1>What’s getting in your way?</h1>
        <p className="lead">Pick a problem and we’ll walk through a few simple checks together.</p>
      </div>
      {!flow ? (
        <div className="flow-grid">
          {flows.map((item, index) => (
            <button key={item.id} className="flow-card" onClick={() => startFlow(item)}>
              <span className="flow-index">0{index + 1}</span><span className="flow-card-copy"><strong>{item.title}</strong><small>{item.summary}</small></span><Icon name="arrow" />
            </button>
          ))}
        </div>
      ) : (
        <section className="flow-panel">
          <button className="back-button" onClick={() => startFlow(null)}>← Choose another issue</button>
          <span className="eyebrow">GUIDED CHECK · {flow.title}</span>
          <div className="progress-track"><span style={{ width: `${Math.min(100, Math.max(12, trail.length * 28 + (reachedEnd ? 25 : 0)))}%` }} /></div>
          {node?.kind === "question" && (
            <div className="question-card">
              <h2>{node.prompt}</h2>
              <p className="muted">Choose the answer that fits best. You can ask IT for help at any point.</p>
              <div className="answer-actions">
                <button className="button button-dark" onClick={() => answer("yes")}>Yes <span aria-hidden="true">→</span></button>
                <button className="button button-outline" onClick={() => answer("no")}>No <span aria-hidden="true">→</span></button>
              </div>
            </div>
          )}
          {node?.kind === "fix" && (
            <div className="outcome-card">
              <span className="outcome-mark"><Icon name="check" size={24} /></span>
              <h2>{node.title}</h2>
              <ol>{node.steps.map((step) => <li key={step}>{step}</li>)}</ol>
              {flow.related_guide && <button className="text-button" onClick={() => onOpenGuide(flow.related_guide)}>Browse related guides <Icon name="arrow" size={16} /></button>}
              <div className="fix-escalation">
                <button className="button button-outline" onClick={createEscalation}>Still stuck? Prepare a help request</button>
                {summary && <label className="summary-label">Copy this summary into your company’s help request
                  <textarea className="summary-box" value={summary} onChange={(event) => setSummary(event.target.value)} rows="5" />
                </label>}
                {escalation && <p className="success-text"><Icon name="check" size={17} />{escalation}</p>}
              </div>
            </div>
          )}
          {node?.kind === "escalate" && (
            <div className="outcome-card">
              <span className="outcome-mark warm"><Icon name="shield" size={24} /></span>
              <h2>{node.title}</h2>
              <p>{node.message}</p>
              <button className="button button-dark" onClick={createEscalation}>Prepare a help request <Icon name="arrow" size={17} /></button>
              {summary && <label className="summary-label">Copy this summary into your company’s help request
                <textarea className="summary-box" value={summary} onChange={(event) => setSummary(event.target.value)} rows="5" />
              </label>}
              {escalation && <p className="success-text"><Icon name="check" size={17} />{escalation}</p>}
            </div>
          )}
          {error && <p className="error-text">{error}</p>}
          {reachedEnd && <Feedback key={flow.id} targetType="flow" targetId={flow.id} />}
        </section>
      )}
    </main>
  );
}

function AskBox({ onOpenGuide }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function ask(event) {
    event.preventDefault();
    if (!question.trim()) return;
    setLoading(true);
    setError("");
    try {
      const response = await api("/ask", { method: "POST", body: JSON.stringify({ question }) });
      setAnswer(await response.json());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="ask-card">
      <div className="ask-heading"><span className="ask-icon"><Icon name="spark" /></span><div><h2>Ask in your own words</h2><p className="muted">Get a quick answer grounded in our help guides.</p></div></div>
      <form className="ask-form" onSubmit={ask}>
        <label className="sr-only" htmlFor="question">Ask an IT question</label>
        <input id="question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="e.g. Why can’t I connect to the office from home?" />
        <button className="button button-dark" disabled={loading}>{loading ? "Looking…" : "Ask"}</button>
      </form>
      {error && <p className="error-text">{error}</p>}
      {answer && <div className="answer-box"><p>{answer.answer}</p>{answer.sources.map((source) => <button key={source.slug} className="text-button" onClick={() => onOpenGuide(source.slug)}>Read: {source.title} <Icon name="arrow" size={15} /></button>)}</div>}
      <p className="tiny-note">Answers only use this portal’s guides. Don’t include passwords or private customer details.</p>
    </section>
  );
}

function Analytics({ onError }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api("/analytics").then((response) => response.json()).then(setReport)
      .catch((error) => onError(error.message)).finally(() => setLoading(false));
  }, [onError]);

  async function download(format) {
    try {
      const response = await api(`/analytics/export?format=${format}`);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `quarterly-adoption-summary.${format === "csv" ? "csv" : "md"}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      onError(error.message);
    }
  }

  if (loading) return <main className="content-wrap"><p className="muted">Loading adoption insights…</p></main>;
  if (!report) return <main className="content-wrap"><p className="muted">Analytics are not available right now.</p></main>;

  return (
    <main className="content-wrap analytics-page">
      <div className="analytics-title-row">
        <div className="page-heading"><span className="eyebrow">FOR YOUR TEAM</span><h1>Adoption &amp; impact</h1><p className="lead">A simple view of where people find help — and where they still need us.</p></div>
        <div className="export-actions"><button className="button button-dark" onClick={() => download("markdown")}>Export Quarterly Adoption Summary <Icon name="arrow" size={16} /></button><button className="csv-button" onClick={() => download("csv")}>Download CSV</button></div>
      </div>
      <div className="metric-grid">
        <article className="metric-card"><span className="metric-icon green"><Icon name="check" /></span><span className="metric-value">{report.self_service_resolutions}</span><span className="metric-label">Self-service resolutions</span></article>
        <article className="metric-card"><span className="metric-icon amber"><Icon name="shield" /></span><span className="metric-value">{report.escalations}</span><span className="metric-label">Help requests prepared</span></article>
        <article className="metric-card"><span className="metric-icon blue"><Icon name="chart" /></span><span className="metric-value">{Math.round(report.deflection_rate * 100)}%</span><span className="metric-label">Estimated ticket deflection</span></article>
        <article className="metric-card"><span className="metric-icon lilac"><Icon name="book" /></span><span className="metric-value">{report.total_views}</span><span className="metric-label">Guide views</span></article>
      </div>
      <div className="analytics-grid">
        <section className="report-card"><div className="report-heading"><h2>Most-viewed guides</h2><span className="muted small">What people are reading</span></div>
          {report.top_guides.length ? report.top_guides.map((item, index) => <div className="rank-row" key={item.slug}><span className="rank-number">0{index + 1}</span><span className="rank-name">{item.title}</span><span className="rank-count">{item.views} views</span></div>) : <p className="empty-note">Guide views will appear here as people open a guide.</p>}
        </section>
        <section className="report-card"><div className="report-heading"><h2>Guides to review</h2><span className="muted small">Lowest helpful ratings</span></div>
          {report.lowest_rated_guides.length ? report.lowest_rated_guides.map((item) => <div className="rank-row" key={item.slug}><span className="rank-name">{item.title}</span><span className="rank-count">{Math.round(item.helpful_rate * 100)}% helpful · {item.ratings} ratings</span></div>) : <p className="empty-note">Feedback will highlight guides that need a clearer explanation.</p>}
        </section>
        <section className="report-card full-span"><div className="report-heading"><h2>Searches with no match</h2><span className="muted small">Good candidates for a new guide</span></div>
          {report.unanswered_searches.length ? report.unanswered_searches.map((item) => <div className="rank-row" key={item.query}><span className="search-query">“{item.query}”</span><span className="rank-count">{item.count} {item.count === 1 ? "search" : "searches"}</span></div>) : <p className="empty-note">No unanswered searches yet. Search queries with no results will show here.</p>}
        </section>
      </div>
      <p className="tiny-note">Deflection is an estimate: successful “Yes” feedback divided by successful feedback plus help requests prepared.</p>
    </main>
  );
}

function App() {
  const [guides, setGuides] = useState([]);
  const [flows, setFlows] = useState([]);
  const [section, setSection] = useState("home");
  const [selectedGuide, setSelectedGuide] = useState(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api("/guides"), api("/flows")])
      .then(async ([guideResponse, flowResponse]) => {
        setGuides(await guideResponse.json());
        setFlows(await flowResponse.json());
      })
      .catch((requestError) => setError(requestError.message));
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      api(`/search?q=${encodeURIComponent(trimmed)}`)
        .then((response) => response.json())
        .then((data) => { if (active) setResults(data.results); })
        .catch((requestError) => { if (active) setError(requestError.message); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);

  async function openGuide(slug) {
    setError("");
    try {
      const response = await api(`/guides/${slug}`);
      setSelectedGuide(await response.json());
      setSection("guides");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const visibleGuides = useMemo(() => results ?? guides, [results, guides]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => { setSection("home"); setSelectedGuide(null); }} aria-label="GoodDay IT home">
          <span className="brand-mark"><Icon name="spark" size={20} /></span><span>goodday<span className="brand-it">IT</span></span>
        </button>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={section === "home" ? "nav-link active" : "nav-link"} onClick={() => { setSection("home"); setSelectedGuide(null); }}>Home</button>
          <button className={section === "guides" ? "nav-link active" : "nav-link"} onClick={() => { setSection("guides"); setSelectedGuide(null); }}>Help guides</button>
          <button className={section === "troubleshoot" ? "nav-link active" : "nav-link"} onClick={() => { setSection("troubleshoot"); setSelectedGuide(null); }}>Troubleshooter</button>
          <button className={section === "analytics" ? "nav-link active" : "nav-link"} onClick={() => { setSection("analytics"); setSelectedGuide(null); }}>Team insights</button>
        </nav>
        <span className="header-note"><span className="status-dot" />Here to help</span>
      </header>

      {error && <div className="global-error" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><Icon name="close" size={16} /></button></div>}

      {section === "home" && !selectedGuide && (
        <>
          <section className="hero">
            <div className="hero-content">
              <span className="eyebrow"><span className="eyebrow-dot" />YOUR WORK TECH, MADE SIMPLER</span>
              <h1>Tech hiccup?<br /><em>We’ve got you.</em></h1>
              <p>Friendly, step-by-step help for the little things that slow down your day.</p>
              <label className="search-box">
                <Icon name="search" size={21} />
                <span className="sr-only">Search help guides</span>
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="What can we help with today?" />
                <kbd>Search</kbd>
              </label>
              <div className="popular-searches"><span>Try:</span>{["sign in", "Wi-Fi", "printer"].map((item) => <button key={item} onClick={() => setQuery(item)}>{item}</button>)}</div>
            </div>
            <div className="hero-illustration" aria-hidden="true">
              <div className="illustration-sun" /><div className="illustration-blob" />
              <div className="illustration-card"><div className="illus-check"><Icon name="check" size={22} /></div><div><strong>One step at a time</strong><small>Clear help, right when you need it.</small></div><span className="illus-arrow">↗</span></div>
              <div className="illus-leaf leaf-one" /><div className="illus-leaf leaf-two" />
              <span className="illus-spark">✳</span><span className="illus-orbit">●</span>
            </div>
          </section>

          <main className="content-wrap home-content">
            {query ? (
              <section className="guide-section">
                <div className="section-heading"><div><span className="eyebrow">SEARCH RESULTS</span><h2>{results ? `${results.length} helpful ${results.length === 1 ? "guide" : "guides"}` : "Searching guides…"}</h2></div><button className="text-button" onClick={() => setQuery("")}>Clear search <Icon name="close" size={16} /></button></div>
                {results?.length ? <div className="guide-grid">{visibleGuides.map((guide) => <GuideCard key={guide.slug} guide={guide} onOpen={openGuide} />)}</div> : results && <p className="empty-note search-empty">No exact match yet. Try another word, or ask your IT team to help us add a guide.</p>}
              </section>
            ) : (
              <>
                <section className="guide-section">
                  <div className="section-heading"><div><span className="eyebrow">A GOOD PLACE TO START</span><h2>What do you need help with?</h2></div><button className="text-button" onClick={() => setSection("guides")}>All help guides <Icon name="arrow" size={16} /></button></div>
                  <div className="guide-grid">{guides.slice(0, 6).map((guide) => <GuideCard key={guide.slug} guide={guide} onOpen={openGuide} />)}</div>
                </section>
                <AskBox onOpenGuide={openGuide} />
                <section className="nudge-banner"><span className="nudge-icon"><Icon name="spark" /></span><div><strong>Prefer someone to walk you through it?</strong><p>Our guided troubleshooter asks simple yes-or-no questions.</p></div><button className="button button-dark" onClick={() => setSection("troubleshoot")}>Start troubleshooting <Icon name="arrow" size={16} /></button></section>
              </>
            )}
          </main>
        </>
      )}

      {section === "guides" && (selectedGuide ? <GuideDetail guide={selectedGuide} onBack={() => setSelectedGuide(null)} /> : (
        <main className="content-wrap guide-library">
          <div className="page-heading"><span className="eyebrow">THE HELP LIBRARY</span><h1>Small fixes, made simple.</h1><p className="lead">Clear answers for the everyday work-tech questions.</p></div>
          <label className="library-search"><Icon name="search" size={19} /><span className="sr-only">Search all guides</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search guides, symptoms, or keywords" /></label>
          <div className="guide-grid">{visibleGuides.map((guide) => <GuideCard key={guide.slug} guide={guide} onOpen={openGuide} />)}</div>
          {query && results && !results.length && <p className="empty-note">No match found. Try a different phrase.</p>}
        </main>
      ))}

      {section === "troubleshoot" && <Troubleshooter flows={flows} onOpenGuide={openGuide} />}
      {section === "analytics" && <Analytics onError={setError} />}

      <footer className="footer"><div className="footer-brand"><span className="brand-mark"><Icon name="spark" size={17} /></span>goodday<span className="brand-it">IT</span></div><p>People first. Clear answers. Less tech stress.</p><span>Built for better workdays <span className="footer-heart">♥</span></span></footer>
    </div>
  );
}

export default App;
