import { useEffect, useMemo, useState } from "react";
import "./App.css";

const API = import.meta.env.VITE_API_URL || (window.location.hostname === "localhost" ? "http://localhost:5000" : window.location.origin);

const STAGES = ["Lead", "Contacted", "Qualified", "Proposal", "Negotiation", "Won", "Lost"];
const PARTNERS = ["KOGO", "Contineu", "Freshworks", "Zoho", "Other"];
const OWNERS = ["Sukumar", "Rahul", "Priya", "Arjun", "Ananya"];
const PRIORITIES = ["High", "Medium", "Low"];

const EMPTY = {
  companyName: "", industry: "", location: "", partner: "KOGO", stage: "Lead",
  signupAmount: "", accountOwner: "Rahul", teamMember: "", clientPOC: "",
  email: "", phone: "", probability: 20, priority: "Medium", status: "Active",
  expectedSignupDate: "", lastContactDate: "", nextFollowUpDate: "", notes: ""
};

const money = (v) => {
  const n = Number(v) || 0;
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  return `₹${n.toLocaleString("en-IN")}`;
};
const dateFmt = (v) => v ? new Date(v).toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" }) : "—";
const stageClass = (s) => String(s || "").toLowerCase().replace(/\s+/g, "-");

function DashboardApp({ onLogout, userEmail }) {
  const [page, setPage] = useState("dashboard");
  const [companies, setCompanies] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ partner:"All", stage:"All", owner:"All", priority:"All" });
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setLoading(true); setError("");
      const [a,b] = await Promise.all([fetch(`${API}/api/companies`), fetch(`${API}/api/analytics`)]);
      if (!a.ok || !b.ok) throw new Error("Backend unavailable");
      setCompanies(await a.json());
      setAnalytics(await b.json());
    } catch (e) {
      console.error(e);
      setError("Backend connect avvatledu. Run: node server/index.js");
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => companies.filter(c => {
    const q = search.toLowerCase().trim();
    const searchOk = !q || [c.companyName,c.industry,c.location,c.clientPOC,c.accountOwner,c.partner]
      .some(x => String(x || "").toLowerCase().includes(q));
    return searchOk &&
      (filters.partner === "All" || c.partner === filters.partner) &&
      (filters.stage === "All" || c.stage === filters.stage) &&
      (filters.owner === "All" || c.accountOwner === filters.owner) &&
      (filters.priority === "All" || c.priority === filters.priority);
  }), [companies, search, filters]);

  const dashboard = useMemo(() => {
    const active = filtered.filter(c => !["Won","Lost"].includes(c.stage));
    const won = filtered.filter(c => c.stage === "Won");
    const lost = filtered.filter(c => c.stage === "Lost");
    const pipeline = active.reduce((s,c)=>s+Number(c.signupAmount||0),0);
    const forecast = active.reduce((s,c)=>s+Number(c.signupAmount||0)*Number(c.probability||0)/100,0);
    const stageData = STAGES.map(stage => {
      const rows = filtered.filter(c=>c.stage===stage);
      return { stage, count:rows.length, value:rows.reduce((s,c)=>s+Number(c.signupAmount||0),0) };
    });
    const partnerData = PARTNERS.map(partner => {
      const rows = filtered.filter(c=>c.partner===partner);
      return { partner, count:rows.length, value:rows.reduce((s,c)=>s+Number(c.signupAmount||0),0) };
    });
    const ownerData = OWNERS.map(owner => {
      const rows = filtered.filter(c=>c.accountOwner===owner);
      const w = rows.filter(c=>c.stage==="Won").length;
      return { owner, count:rows.length, value:rows.reduce((s,c)=>s+Number(c.signupAmount||0),0), won:w,
        rate: rows.length ? (w/rows.length)*100 : 0 };
    });
    return {active,won,lost,pipeline,forecast,stageData,partnerData,ownerData};
  }, [filtered]);

  function openAdd() { setForm({...EMPTY}); setModal("form"); setSelected(null); }
  function openEdit(c) { setForm({...EMPTY,...c,signupAmount:String(c.signupAmount??"")}); setModal("form"); setSelected(null); }
  function update(name,value) { setForm(f=>({...f,[name]:value})); }

  async function save(e) {
    e.preventDefault();
    if (!form.companyName.trim()) return alert("Company name is required");
    try {
      setSaving(true);
      const id = form.id;
      const r = await fetch(`${API}/api/companies${id ? `/${id}` : ""}`, {
        method:id ? "PUT":"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...form, signupAmount:Number(form.signupAmount)||0, probability:Number(form.probability)||0})
      });
      if (!r.ok) { const x=await r.json().catch(()=>({})); throw new Error(x.error||"Save failed"); }
      setModal(null); setForm(EMPTY); await load();
    } catch(e) { alert(e.message); } finally { setSaving(false); }
  }

  async function remove(c) {
    if (!confirm(`Delete ${c.companyName}?`)) return;
    const r = await fetch(`${API}/api/companies/${c.id}`, {method:"DELETE"});
    if (!r.ok) return alert("Delete failed");
    setSelected(null); await load();
  }

  function exportCSV() {
    const headers=["Company","Industry","Location","Partner","Stage","Signup Amount","Probability","Owner","Team Member","Client POC","Priority","Expected Signup","Next Follow-up"];
    const rows=companies.map(c=>[c.companyName,c.industry,c.location,c.partner,c.stage,c.signupAmount,c.probability,c.accountOwner,c.teamMember,c.clientPOC,c.priority,c.expectedSignupDate,c.nextFollowUpDate]);
    const csv=[headers,...rows].map(r=>r.map(v=>`"${String(v??"").replaceAll('"','""')}"`).join(",")).join("\n");
    const blob=new Blob([csv],{type:"text/csv"}); const url=URL.createObjectURL(blob);
    const a=document.createElement("a"); a.href=url; a.download="etidhi-pipeline.csv"; a.click(); URL.revokeObjectURL(url);
  }

  if (loading) return <div className="loading"><div className="spinner"/><h2>Loading EtiDhi Intelligence…</h2><p>Connecting to the backend</p></div>;

  return <div className="app">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">E</div><div><b>EtiDhi</b><span>Pipeline Intelligence</span></div></div>
      <nav>
        <button className={page==="dashboard"?"nav active":"nav"} onClick={()=>setPage("dashboard")}>▦ <span>Dashboard</span></button>
        <button className={page==="companies"?"nav active":"nav"} onClick={()=>setPage("companies")}>☷ <span>Companies</span></button>
      </nav>
      <div className="sidebar-note"><b>More than a tracker</b><span>Turn pipeline data into decisions.</span></div>
    </aside>

    <main className="main">
      <header className="topbar">
        <div><div className="eyebrow">ETIDHI / BUSINESS DEVELOPMENT</div><h1>{page==="dashboard"?"Pipeline Intelligence":"Company Pipeline"}</h1></div>
        <div className="top-actions"><span className="user-chip">{userEmail.split("@")[0]}</span><span className="live"><i/> Live</span><button onClick={load} className="ghost">↻ Refresh</button><button onClick={openAdd} className="primary">+ Add Company</button><button onClick={onLogout} className="logout">Logout</button></div>
      </header>

      <div className="content">
        {error && <div className="error">{error}</div>}

        <section className="filters">
          <div className="search"><span>⌕</span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search company, industry, owner…"/></div>
          <select value={filters.partner} onChange={e=>setFilters(f=>({...f,partner:e.target.value}))}><option>All</option>{PARTNERS.map(x=><option key={x}>{x}</option>)}</select>
          <select value={filters.stage} onChange={e=>setFilters(f=>({...f,stage:e.target.value}))}><option>All</option>{STAGES.map(x=><option key={x}>{x}</option>)}</select>
          <select value={filters.owner} onChange={e=>setFilters(f=>({...f,owner:e.target.value}))}><option>All</option>{OWNERS.map(x=><option key={x}>{x}</option>)}</select>
          <select value={filters.priority} onChange={e=>setFilters(f=>({...f,priority:e.target.value}))}><option>All</option>{PRIORITIES.map(x=><option key={x}>{x}</option>)}</select>
          <button className="ghost" onClick={()=>{setSearch("");setFilters({partner:"All",stage:"All",owner:"All",priority:"All"})}}>Clear</button>
        </section>

        {page==="dashboard" ? <Dashboard data={dashboard} analytics={analytics} onCompany={setSelected}/> :
          <Companies data={filtered} onCompany={setSelected} onAdd={openAdd} onEdit={openEdit} onDelete={remove} onExport={exportCSV}/>}
      </div>
    </main>

    {modal==="form" && <FormModal form={form} update={update} save={save} saving={saving} close={()=>{setModal(null);setForm(EMPTY)}}/>}
    {selected && <Details c={selected} close={()=>setSelected(null)} edit={openEdit} remove={remove}/>}
  </div>;
}

function Dashboard({data,analytics,onCompany}) {
  const maxStage=Math.max(...data.stageData.map(x=>x.count),1);
  const maxPartner=Math.max(...data.partnerData.map(x=>x.value),1);
  const trend=analytics?.monthlyTrend||[];
  const maxTrend=Math.max(...trend.map(x=>x.value),1);
  const top=[...data.active].sort((a,b)=>(b.opportunityScore||0)-(a.opportunityScore||0)).slice(0,5);
  return <div>
    <div className="heading-row"><div><h2>Sales performance at a glance</h2><p>Live view of pipeline health, revenue potential and actions.</p></div></div>
    <div className="kpis">
      <Kpi label="Active Pipeline" value={money(data.pipeline)} hint="Open opportunities"/>
      <Kpi label="Weighted Forecast" value={money(data.forecast)} hint="Probability weighted"/>
      <Kpi label="Active Deals" value={data.active.length} hint="Currently in pipeline"/>
      <Kpi label="Win Rate" value={`${analytics?.conversionRate??0}%`} hint="Won / total"/>
      <Kpi label="Won Value" value={money(analytics?.wonValue||0)} hint={`${analytics?.wonDeals||0} closed deals`} good/>
      <Kpi label="Follow-ups Due" value={analytics?.followUpsDue||0} hint="Needs action" warn/>
      <Kpi label="At-Risk Deals" value={analytics?.atRiskDeals||0} hint="Potentially slipping" danger/>
    </div>

    <div className="alert-grid">
      <div className="alert warning"><b>⚠ {analytics?.followUpsDue||0} follow-ups due</b><span>Prioritise overdue prospects before they go cold.</span></div>
      <div className="alert danger"><b>● {analytics?.atRiskDeals||0} opportunities at risk</b><span>Detected using inactivity, overdue follow-up and deal probability.</span></div>
    </div>

    <div className="grid2">
      <Panel title="Pipeline by Stage" subtitle="Companies and potential value">
        <div className="bars">{data.stageData.map(x=><div className="bar-row" key={x.stage}><div><span>{x.stage}</span><b>{x.count}</b></div><div className="track"><i style={{width:`${x.count/maxStage*100}%`}}/></div><strong>{money(x.value)}</strong></div>)}</div>
      </Panel>
      <Panel title="Pipeline Value by Partner" subtitle="Potential business by partner">
        <div className="bars">{data.partnerData.map(x=><div className="bar-row partner" key={x.partner}><div><span>{x.partner}</span><b>{x.count}</b></div><div className="track"><i style={{width:`${x.value/maxPartner*100}%`}}/></div><strong>{money(x.value)}</strong></div>)}</div>
      </Panel>
    </div>

    <div className="grid2">
      <Panel title="Monthly Pipeline Trend" subtitle="Expected signup value">
        <div className="trend">{trend.length ? trend.map(x=><div className="trend-col" key={x.month}><small>{money(x.value)}</small><div className="trend-track"><i style={{height:`${Math.max(8,x.value/maxTrend*100)}%`}}/></div><b>{x.month}</b><span>{x.count} deals</span></div>) : <Empty text="No date data yet"/>}</div>
      </Panel>
      <Panel title="Conversion Overview" subtitle="Outcome mix">
        <div className="conversion"><div className="donut" style={{"--p":`${analytics?.conversionRate||0}%`}}><div><b>{analytics?.conversionRate||0}%</b><span>Win rate</span></div></div><div className="legend"><p><i className="dot won"/> Won <b>{analytics?.wonDeals||0}</b></p><p><i className="dot active"/> Active <b>{analytics?.activeDeals||0}</b></p><p><i className="dot lost"/> Lost <b>{analytics?.lostDeals||0}</b></p></div></div>
      </Panel>
    </div>

    <Panel title="Account Owner Performance" subtitle="Compare ownership and conversion">
      <div className="owner-grid">{data.ownerData.filter(x=>x.count).map(x=><div className="owner" key={x.owner}><div className="avatar">{x.owner[0]}</div><b>{x.owner}</b><span>{x.count} companies</span><strong>{money(x.value)}</strong><small>{x.won} won · {x.rate.toFixed(0)}% conversion</small></div>)}</div>
    </Panel>

    <Panel title="Top Opportunities" subtitle="Highest-scoring active prospects">
      <div className="opps">{top.map(c=><button className="opp" key={c.id} onClick={()=>onCompany(c)}><div className="score">{c.opportunityScore}</div><div><b>{c.companyName}</b><span>{c.stage} · {c.partner} · {c.accountOwner}</span></div><strong>{money(c.signupAmount)}<small>{c.atRisk?"At Risk":"Opportunity"}</small></strong></button>)}</div>
    </Panel>
  </div>;
}

function Kpi({label,value,hint,good,warn,danger}) { return <div className={`kpi ${good?"good":warn?"warn":danger?"danger":""}`}><span>{label}</span><b>{value}</b><small>{hint}</small></div>; }
function Panel({title,subtitle,children}) { return <section className="panel"><div className="panel-head"><div><h3>{title}</h3><p>{subtitle}</p></div></div>{children}</section>; }
function Empty({text}) { return <div className="empty">{text}</div>; }

function Companies({data,onCompany,onAdd,onEdit,onDelete,onExport}) {
  return <div><div className="heading-row"><div><h2>Company Pipeline</h2><p>{data.length} companies match your filters.</p></div><div className="actions"><button className="ghost" onClick={onExport}>⇩ Export CSV</button><button className="primary" onClick={onAdd}>+ Add Company</button></div></div>
    <div className="table-wrap"><table><thead><tr><th>Company</th><th>Stage</th><th>Partner</th><th>Signup</th><th>Prob.</th><th>Owner</th><th>Follow-up</th><th>Priority</th></tr></thead><tbody>
      {data.map(c=><tr key={c.id} onClick={()=>onCompany(c)}><td><b>{c.companyName}</b><small>{c.industry} · {c.location}</small></td><td><em className={`stage ${stageClass(c.stage)}`}>{c.stage}</em></td><td>{c.partner}</td><td><b>{money(c.signupAmount)}</b></td><td>{c.probability}%</td><td>{c.accountOwner}</td><td className={c.followUpDue?"due":""}>{dateFmt(c.nextFollowUpDate)}</td><td><em className={`priority ${String(c.priority).toLowerCase()}`}>{c.priority}</em></td></tr>)}
    </tbody></table>{!data.length&&<Empty text="No companies match your filters."/>}</div></div>;
}

function FormModal({form,update,save,saving,close}) {
  const field=(name,label,opts={})=><label>{label}{opts.select ? <select value={form[name]} onChange={e=>update(name,e.target.value)}>{opts.values.map(v=><option key={v}>{v}</option>)}</select> : <input type={opts.type||"text"} value={form[name]??""} onChange={e=>update(name,e.target.value)} min={opts.min} max={opts.max}/>}</label>;
  return <div className="overlay"><div className="modal form-modal"><div className="modal-head"><div><span>PIPELINE RECORD</span><h2>{form.id?"Edit Company":"Add Company"}</h2></div><button onClick={close}>×</button></div><form onSubmit={save}><div className="form-grid">
    {field("companyName","Company Name *")}{field("industry","Industry")}{field("location","Location")}
    {field("partner","Partner",{select:true,values:PARTNERS})}{field("stage","Stage",{select:true,values:STAGES})}{field("signupAmount","Signup Amount",{type:"number",min:0})}
    {field("probability","Probability %",{type:"number",min:0,max:100})}{field("accountOwner","Account Owner",{select:true,values:OWNERS})}{field("teamMember","Team Member")}
    {field("clientPOC","Client POC")}{field("priority","Priority",{select:true,values:PRIORITIES})}{field("status","Status",{select:true,values:["Active","Won","Lost","On Hold"]})}
    {field("expectedSignupDate","Expected Signup",{type:"date"})}{field("lastContactDate","Last Contact",{type:"date"})}{field("nextFollowUpDate","Next Follow-up",{type:"date"})}
    {field("email","Email",{type:"email"})}{field("phone","Phone")}
    <label className="full">Notes<textarea rows="4" value={form.notes||""} onChange={e=>update("notes",e.target.value)}/></label>
  </div><div className="modal-actions"><button type="button" className="ghost" onClick={close}>Cancel</button><button className="primary" disabled={saving}>{saving?"Saving…":form.id?"Save Changes":"Add Company"}</button></div></form></div></div>;
}

function Details({c,close,edit,remove}) {
  return <div className="overlay"><div className="modal detail-modal"><div className="modal-head"><div><span>COMPANY DETAILS</span><h2>{c.companyName}</h2><p>{c.industry} · {c.location}</p></div><button onClick={close}>×</button></div>
    <div className="detail-kpis"><div><span>Stage</span><b>{c.stage}</b></div><div><span>Signup</span><b>{money(c.signupAmount)}</b></div><div><span>Probability</span><b>{c.probability}%</b></div><div><span>Opportunity Score</span><b>{c.opportunityScore}/100</b></div></div>
    <div className="details-grid"><div><h4>Account</h4><p><span>Partner</span><b>{c.partner}</b></p><p><span>Owner</span><b>{c.accountOwner}</b></p><p><span>Team</span><b>{c.teamMember||"—"}</b></p><p><span>Client POC</span><b>{c.clientPOC||"—"}</b></p><p><span>Email</span><b>{c.email||"—"}</b></p></div><div><h4>Dates & Risk</h4><p><span>Expected Signup</span><b>{dateFmt(c.expectedSignupDate)}</b></p><p><span>Last Contact</span><b>{dateFmt(c.lastContactDate)}</b></p><p><span>Next Follow-up</span><b className={c.followUpDue?"due":""}>{dateFmt(c.nextFollowUpDate)}</b></p><p><span>Priority</span><b>{c.priority}</b></p><p><span>Risk</span><b>{c.atRisk?"⚠ At Risk":"✓ Healthy"}</b></p></div></div>
    <div className="notes"><h4>Notes</h4><p>{c.notes||"No notes available."}</p></div><div className="modal-actions"><button className="ghost" onClick={()=>edit(c)}>Edit</button><button className="danger-btn" onClick={()=>remove(c)}>Delete</button></div>
  </div></div>;
}
function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const submit = (e) => {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(value)) {
      setError("Please enter a valid work email address.");
      return;
    }
    localStorage.setItem("etidhi_user_email", value);
    onLogin(value);
  };
  return <div className="login-page">
    <div className="login-orb orb-one"/><div className="login-orb orb-two"/>
    <div className="login-card">
      <div className="login-brand"><div className="login-mark">E</div><div><b>EtiDhi</b><span>Pipeline Intelligence</span></div></div>
      <div className="login-copy"><span>BUSINESS DEVELOPMENT</span><h1>Turn pipeline data<br/>into decisions.</h1><p>Track opportunities, understand revenue potential and focus your team on the deals that matter.</p></div>
      <form onSubmit={submit} className="login-form">
        <label>Work email<input autoFocus type="email" value={email} onChange={e=>{setEmail(e.target.value);setError("")}} placeholder="you@company.com"/></label>
        {error && <div className="login-error">{error}</div>}
        <button className="login-submit">Continue to Dashboard <span>→</span></button>
      </form>
      <div className="login-foot"><span>● Secure workspace</span><span>Prototype access</span></div>
    </div>
  </div>;
}

function App() {
  const [userEmail, setUserEmail] = useState(() => localStorage.getItem("etidhi_user_email") || "");
  if (!userEmail) return <Login onLogin={setUserEmail}/>;
  return <DashboardApp userEmail={userEmail} onLogout={() => { localStorage.removeItem("etidhi_user_email"); setUserEmail(""); }}/>;
}

export default App;
