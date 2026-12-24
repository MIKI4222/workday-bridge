import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowRight, ArrowUpRight, CalendarDays, Check, Download, Layers3 } from "lucide-react";
import "@fontsource-variable/manrope";
import { connectWallet, describeError, estimate, getReceipt, makeWriter, plan, quoteText, refresh, revision, send } from "./chain.js";
import { CONTRACT, EXPLORER, FEED, SAMPLE_TX, SOURCE, download, examples, plannerLink, readHistory, regions, reportLabel, txLink, validate, weekdayOnly } from "./domain.js";
import "./style.css";

const routes = [["/", "Overview"], ["/planner", "Planner"], ["/batch", "Batch review"], ["/calendars", "Calendars"], ["/guide", "Guide"]];
const route = location.pathname.replace(/\/$/, "") || "/";
const defaultRegions = Object.keys(regions).slice(0, 2);
const exampleDate = examples[0].start;
const external = (url, label) => <a className="external" href={url} target="_blank" rel="noreferrer">{label}<ArrowUpRight size={14}/></a>;
const status = entry => entry.finalized ? entry.success ? "Finalized · success" : "Finalized · failed" : entry.canceled ? "Canceled" : entry.status || "Submitted";

function Intro({ title, children }) {
  return <header className="intro"><h1>{title}</h1><p>{children}</p></header>;
}

function Home() {
  const [result, setResult] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { plan(exampleDate, defaultRegions, 3).then(setResult).catch(() => setFailed(true)); }, []);
  return <>
    <section className="hero"><div>
      <p className="eyebrow">UK REGIONAL SCHEDULING</p>
      <h1>Find a day<br/>that <em>works across<br/>regions.</em></h1>
      <p>Plan a handover or maintenance window using a shared, verifiable bank holiday calendar.</p>
      <div className="actions"><a className="button primary" href={plannerLink(exampleDate)}>Plan a shared date <ArrowRight size={17}/></a><a className="button" href="/batch">Review a batch</a></div>
    </div><aside className="board">
      <header><CalendarDays size={18}/> LIVE EXAMPLE <span>Finalized state</span></header>
      <div className="board-inner"><small>ENGLAND & WALES + SCOTLAND</small>
        <div className="date-strip">
          <div><span>MON · DEC</span><strong>28</strong><small>{result?.skipped.length ? "Boxing Day" : "Requested"}</small></div>
          <ArrowRight size={23}/>
          <div className="selected"><span>{result?.date ? "TUE · DEC" : "RESULT"}</span><strong>{result?.date?.slice(-2) || "—"}</strong><small>{result?.date ? "Shared day" : failed ? "Read unavailable" : result ? "Review needed" : "Reading"}</small></div>
        </div>
      </div><footer>{external(FEED, "GOV.UK holiday calendar")}</footer>
    </aside></section>
    <section className="examples" aria-label="Examples">{examples.map(item => <a className="panel" key={item.start} href={plannerLink(item.start)}><span className="mono">{item.start}</span><h2>{item.title}</h2><p>{item.description}</p><ArrowRight size={18}/></a>)}</section>
  </>;
}

function RegionPicker({ selected, setSelected }) {
  return <fieldset className="regions"><legend>Include these regions</legend>{Object.entries(regions).map(([key, name]) =>
    <label key={key}><input type="checkbox" checked={selected.includes(key)} onChange={e => setSelected(e.target.checked ? [...selected, key] : selected.filter(item => item !== key))}/>{name}</label>)}</fieldset>;
}

function Result({ result, start, days }) {
  return <section className="panel result" aria-live="polite">
    <span className={"chip " + (result.date ? "good" : "warn")}>{reportLabel[result.status] || result.status}</span>
    <div className="comparison"><div><small>WEEKDAY ONLY</small><strong>{weekdayOnly(start, days) || "—"}</strong></div><div><small>FINALIZED CONTRACT</small><strong>{result.date || "—"}</strong></div></div>
    {Object.keys(result.revisions).length > 0 && <p className="mono">{Object.entries(result.revisions).map(([year, rev]) => `${year} · revision ${rev}`).join(" / ")}</p>}
    {result.missing_year && <p>Coverage ends on {result.blocked_date}. <a href={"/calendars?year=" + result.missing_year}>Review calendar for {result.missing_year} <ArrowRight size={14}/></a></p>}
    <h2>Skipped dates</h2>
    {!result.skipped.length ? <p>No earlier dates were skipped.</p> :
      <ul className="list">{result.skipped.map(item => <li key={item.date}><strong>{item.date}</strong><span>{item.weekend ? "Weekend" : Object.entries(item.holidays).map(([key, names]) => regions[key] + " · " + names.join(", ")).join(" / ")}</span></li>)}</ul>}
  </section>;
}

function Planner() {
  const query = new URLSearchParams(location.search);
  const [start, setStart] = useState(query.get("start") ?? exampleDate);
  const [selected, setSelected] = useState(query.has("regions") ? [...new Set(query.get("regions").split(","))] : defaultRegions);
  const [days, setDays] = useState(query.get("days") ?? "7");
  const [view, setView] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(event) {
    event?.preventDefault();
    setBusy(true); setView(null); setError("");
    try { validate(start, selected, days); setView({ result: await plan(start, selected, days), start, days, selected }); }
    catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  useEffect(() => { run(); }, []);
  const change = (setter, value) => { setter(value); setView(null); setError(""); };
  return <><Intro title="Shared day planner">Compare a weekday-only schedule with the regional holiday decisions returned by GenLayer.</Intro>
    <form className="panel form" onSubmit={run}><fieldset disabled={busy}>
      <div className="fields"><label>Start date<input type="date" required value={start} onChange={event => change(setStart, event.target.value)}/></label>
        <label>Window in days<input type="number" min="1" max="31" required value={days} onChange={event => change(setDays, event.target.value)}/></label></div>
      <RegionPicker selected={selected} setSelected={value => change(setSelected, value)}/>
      <button className="button primary">{busy ? "Reading finalized state…" : "Find shared day"} <ArrowRight size={16}/></button>
    </fieldset></form>
    {error && <p className="error" role="alert">{error}</p>}
    {view && <><Result {...view}/><div className="actions"><a className="button" href={plannerLink(view.start, view.selected, view.days)}>Shareable result link</a>{external(FEED, "Official holiday calendar")}</div></>}
  </>;
}

function Batch() {
  const [dates, setDates] = useState("2026-12-28\n2026-01-02");
  const [selected, setSelected] = useState(defaultRegions);
  const [days, setDays] = useState("7");
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(event) {
    event.preventDefault();
    setBusy(true); setReport(null); setError("");
    try {
      const inputs = [...new Set(dates.split(/[\s,]+/).filter(Boolean))];
      if (!inputs.length || inputs.length > 20) throw new Error("Enter between 1 and 20 distinct dates.");
      inputs.forEach(start => validate(start, selected, days));
      const rows = [];
      for (let index = 0; index < inputs.length; index += 4) {
        rows.push(...await Promise.all(inputs.slice(index, index + 4).map(async start => {
          try { return { start, baseline: weekdayOnly(start, days), result: await plan(start, selected, days) }; }
          catch (failure) { return { start, error: describeError(failure) }; }
        })));
      }
      setReport({ contract: CONTRACT, chainId: 61997, regions: selected, days: Number(days), generatedAt: new Date().toISOString(), rows });
    } catch (failure) { setError(describeError(failure)); }
    finally { setBusy(false); }
  }
  return <><Intro title="Batch review">Compare up to 20 proposed dates across the same regions and export the evidence.</Intro>
    <form className="panel form" onSubmit={run}><fieldset disabled={busy}>
      <label>Start dates<textarea rows={4} value={dates} onChange={e => setDates(e.target.value)} required/></label>
      <label>Window in days<input type="number" min="1" max="31" required value={days} onChange={e => setDays(e.target.value)}/></label>
      <RegionPicker selected={selected} setSelected={setSelected}/><button className="button primary">{busy ? "Checking dates…" : "Check dates"}</button>
    </fieldset></form>
    {error && <p className="error" role="alert">{error}</p>}
    {report && <section className="panel"><div className="actions"><h2>{report.rows.filter(row => row.result?.status === "found").length} of {report.rows.length} dates resolved</h2>
      <button className="button" onClick={() => download("workday-bridge.json", JSON.stringify(report, null, 2), "application/json")}><Download size={16}/> Export JSON</button></div>
      <ul className="list">{report.rows.map(row => <li key={row.start}><a href={plannerLink(row.start, report.regions, report.days)}>{row.start}</a><span>{row.result?.date || (row.error ? "Read failed" : reportLabel[row.result?.status])}</span></li>)}</ul></section>}
  </>;
}

function walletOptions() {
  const candidates = [
    ["OKX Wallet", window.okxwallet?.ethereum ?? window.okxwallet],
    ...(window.ethereum?.providers ?? [window.ethereum]).map(provider => [provider?.isMetaMask ? "MetaMask" : "Browser wallet", provider]),
  ];
  return candidates.filter(([, provider], i) => provider?.request && candidates.findIndex(([, other]) => other === provider) === i);
}

function Receipt({ entry }) {
  return <li><strong>{entry.year || "Calendar refresh"}</strong><span>{status(entry)}{entry.warning ? " · retrying receipt" : ""}</span>{external(txLink(entry.hash), "Explorer")}</li>;
}

function Calendars({ history, record }) {
  const [year, setYear] = useState(new URLSearchParams(location.search).get("year") ?? "2026");
  const [snapshot, setSnapshot] = useState(null);
  const [quote, setQuote] = useState(null);
  const [hash, setHash] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [phase, setPhase] = useState("");
  const [error, setError] = useState("");
  function validYear() {
    if (!/^20\d\d$/.test(year)) throw new Error("Enter a year from 2000 through 2099.");
    return Number(year);
  }
  async function action(label, task) {
    setPhase(label); setError("");
    try { await task(); }
    catch (failure) { setError(describeError(failure)); }
    finally { setPhase(""); }
  }
  function prepare(provider) {
    setQuote(null);
    return action("Connecting and estimating…", async () => {
      const chosen = validYear();
      const account = await connectWallet(provider);
      const current = await revision(chosen);
      const call = refresh(chosen, current);
      const writer = makeWriter(account, provider, tx => record(tx, { year: chosen, account }));
      setQuote({ writer, call, fees: await estimate(writer, call), account, current, chosen });
    });
  }
  function sign() {
    return action("Waiting for signature…", async () => {
      if (await revision(quote.chosen) !== quote.current) {
        setQuote(null);
        throw new Error("Calendar revision changed. Prepare a new quote.");
      }
      const tx = await send(quote.writer, quote.call, quote.fees);
      record(tx, { year: quote.chosen, account: quote.account });
      setQuote(null);
    });
  }
  const options = walletOptions();
  return <><Intro title="Calendars and receipts">Inspect a finalized calendar revision, request a GOV.UK refresh, or verify a transaction.</Intro>
    <section className="panel form"><label>Calendar year<input type="number" min="2000" max="2099" value={year} disabled={!!phase} onChange={e => { setYear(e.target.value); setQuote(null); setSnapshot(null); }}/></label>
      <div className="actions"><button className="button" disabled={!!phase} onClick={() => action("Reading revision…", async () => {
        const chosen = validYear(); setSnapshot({ chosen, version: String(await revision(chosen)) });
      })}>Check revision</button>{options.map(([name, provider], i) => <button key={i} className="button" disabled={!!phase} onClick={() => prepare(provider)}>Prepare with {name}</button>)}</div>
      {snapshot && <p role="status">{snapshot.chosen} · {snapshot.version === "0" ? "Calendar missing" : "Finalized revision " + snapshot.version}</p>}
      {!options.length && <p>A browser wallet is required to prepare a calendar refresh.</p>}
      {quote && <div><p className="mono">Sender {quote.account}</p><p>Expected revision {String(quote.current)} · estimated fee {quoteText(quote.fees)}</p><button className="button primary" disabled={!!phase} onClick={sign}>Review and sign <ArrowUpRight size={15}/></button></div>}
    </section>
    <form className="panel form" onSubmit={event => { event.preventDefault(); setReceipt(null); action("Reading receipt…", async () => {
      const value = hash.trim(); const tx = await getReceipt(value);
      if (tx.recipient.toLowerCase() !== CONTRACT.toLowerCase()) throw new Error("This transaction targets another contract.");
      setReceipt({ hash: value, ...tx });
    }); }}><label>Transaction hash<input required value={hash} onChange={e => setHash(e.target.value)} placeholder="0x…"/></label>
      <div className="actions"><button className="button primary" disabled={!!phase}>Look up receipt</button><button type="button" className="button" onClick={() => setHash(SAMPLE_TX)}>Use finalized example</button></div>
      {receipt && <ul className="list"><Receipt entry={receipt}/></ul>}
    </form>
    {phase && <p role="status">{phase}</p>}{error && <p className="error" role="alert">{error}</p>}
    <section className="panel"><h2>Submitted from this browser</h2>{history.length ? <ul className="list">{history.map(entry => <Receipt key={entry.hash} entry={entry}/>)}</ul> : <p>Refresh requests appear here after your wallet returns a transaction hash.</p>}</section>
  </>;
}

function Guide() {
  return <><Intro title="Planning guide">Use a published holiday calendar for coordination across UK divisions.</Intro>
    <div className="examples">
      <section className="panel"><CalendarDays/><h2>Choose the regions</h2><p>A date is blocked if it is a weekend or any selected region lists a bank holiday. Dates are interpreted as UK calendar dates.</p></section>
      <section className="panel"><Layers3/><h2>Check coverage</h2><p>A missing year stops the search at the first uncovered weekday. Refresh from the Calendars page and wait for a successful finalized receipt.</p></section>
      <section className="panel"><Check/><h2>Review the evidence</h2><p>Each validator reconstructs the GOV.UK calendar for the requested year. Planner results show the recorded revision. Confirm local closures and opening hours separately.</p>{external(FEED, "GOV.UK sources")}</section>
    </div></>;
}

function App() {
  const [history, setHistory] = useState(readHistory);
  const current = useRef(history);
  const [storageError, setStorageError] = useState(false);
  function record(hash, changes) {
    const next = current.current.some(entry => entry.hash === hash)
      ? current.current.map(entry => entry.hash === hash ? { ...entry, ...changes } : entry)
      : [{ hash, ...changes }, ...current.current];
    current.current = next; setHistory(next);
    try { localStorage.setItem("workday-bridge:updates", JSON.stringify(next)); }
    catch { setStorageError(true); }
  }
  useEffect(() => {
    let stopped = false; let timer;
    async function poll() {
      await Promise.all(current.current.filter(entry => !entry.finalized && !entry.canceled).map(async entry => {
        try { const updated = await getReceipt(entry.hash); if (!stopped) record(entry.hash, { ...updated, warning: false }); }
        catch { if (!stopped && !entry.warning) record(entry.hash, { warning: true }); }
      }));
      if (!stopped) timer = setTimeout(poll, 5000);
    }
    poll(); return () => { stopped = true; clearTimeout(timer); };
  }, []);
  const pages = { "/": <Home/>, "/planner": <Planner/>, "/batch": <Batch/>, "/calendars": <Calendars history={history} record={record}/>, "/guide": <Guide/> };
  return <><a className="skip" href="#main">Skip to content</a><header className="top"><div className="wrap top-inner">
    <a href="/" className="brand"><CalendarDays size={23}/> Workday Bridge</a>
    <nav aria-label="Main navigation">{routes.map(([url, label]) => <a href={url} key={url} aria-current={route === url ? "page" : undefined}>{label}</a>)}</nav><span className="network">Studio Dev</span>
  </div></header><main id="main" className="wrap">{storageError && <p className="error" role="alert">Browser storage unavailable. Copy the receipt link before leaving.</p>}{pages[route] || <Intro title="Page not found"><a href="/">Back to overview</a></Intro>}</main>
  <footer className="bottom"><div className="wrap"><strong>Workday Bridge</strong><div className="actions">{external(EXPLORER + "/address/" + CONTRACT, "Contract")}{external(SOURCE, "Source")}</div></div></footer></>;
}

createRoot(document.getElementById("root")).render(<App/>);
