const express = require("express");
const cors = require("cors");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const app = express();
const PORT = process.env.PORT || 5000;
const DB = path.join(__dirname, "etidhi.db");

app.use(cors());
app.use(express.json());

// Serve the React production build when deployed as a single Render service.
const distPath = path.join(__dirname, "..", "dist");
app.use(express.static(distPath));

const db = new sqlite3.Database(DB);

const STAGE_PROB = { Lead:10, Contacted:20, Qualified:40, Proposal:60, Negotiation:75, Won:100, Lost:0 };
const STAGES = Object.keys(STAGE_PROB);
const PARTNERS = ["KOGO","Contineu","Freshworks","Zoho","Other"];

function probability(c) {
  const p = Number(c.probability);
  return Number.isFinite(p) && p > 0 ? Math.max(0,Math.min(100,p)) : (STAGE_PROB[c.stage] ?? 20);
}
function score(c) {
  const amount=Number(c.signupAmount)||0, p=probability(c);
  let s=p*.4+(STAGE_PROB[c.stage]??20)*.3;
  s += amount>=1000000?20:amount>=500000?15:amount>=250000?10:5;
  if(c.lastContactDate){
    const days=(Date.now()-new Date(c.lastContactDate).getTime())/86400000;
    if(days<=7)s+=10; else if(days<=14)s+=5;
  }
  return Math.min(100,Math.round(s));
}
function followUpDue(c){
  if(!c.nextFollowUpDate || ["Won","Lost"].includes(c.stage)) return false;
  const d=new Date(c.nextFollowUpDate); d.setHours(0,0,0,0);
  const t=new Date(); t.setHours(0,0,0,0);
  return d<=t;
}
function atRisk(c){
  if(["Won","Lost"].includes(c.stage)) return false;
  let points=0;
  if(c.lastContactDate){
    const days=(Date.now()-new Date(c.lastContactDate).getTime())/86400000;
    if(days>=14) points+=2;
  }
  if(followUpDue(c)) points+=2;
  if(Number(c.signupAmount)>=500000 && probability(c)<40) points++;
  return points>=2;
}
function enrich(c){ return {...c, probability:probability(c), opportunityScore:score(c), followUpDue:followUpDue(c), atRisk:atRisk(c)}; }

const seed = [
["Meridian Freight Co.","Logistics","Hyderabad","KOGO","Negotiation",185000,"Sukumar","Priya Nair","Daniel Ruiz","d.ruiz@meridian.example","2026-09-15","2026-08-14","2026-09-02","High"],
["Harborline Retail Group","Retail","Mumbai","Contineu","Proposal",92000,"Priya","Anil Kumar","Sarah Whitfield","sarah@harborline.example","2026-09-30","2026-08-11","2026-09-01","High"],
["Norvale Manufacturing","Manufacturing","Bengaluru","KOGO","Qualified",310000,"Sukumar","Tomas Vidal","Lena Park","lena@norvale.example","2026-10-20","2026-08-13","2026-09-03","High"],
["Brightpath Clinics","Healthcare","Pune","Other","Contacted",47000,"Arjun","Meera Shah","Marcus Webb","marcus@brightpath.example","2026-11-01","2026-08-05","2026-09-04","Medium"],
["Aster Digital Labs","Technology","Hyderabad","Freshworks","Proposal",540000,"Rahul","Ananya","Nikhil Rao","nikhil@aster.example","2026-09-18","2026-08-24","2026-09-05","High"],
["BluePeak Education","Education","Chennai","Zoho","Lead",125000,"Ananya","Rahul","Kavya Menon","kavya@bluepeak.example","2026-11-15","2026-08-25","2026-09-08","Medium"],
["GreenGrid Energy","Energy","Delhi","Contineu","Negotiation",780000,"Priya","Arjun","Rohit Mehta","rohit@greengrid.example","2026-09-12","2026-08-09","2026-09-01","High"],
["UrbanNest Properties","Real Estate","Kochi","KOGO","Qualified",260000,"Rahul","Priya","Isha Nair","isha@urbannest.example","2026-10-05","2026-08-20","2026-09-06","Medium"],
["SilverOak Finance","Finance","Mumbai","Freshworks","Won",650000,"Sukumar","Ananya","Amit Shah","amit@silveroak.example","2026-08-10","2026-08-07","2026-08-12","High"],
["CloudMint Services","IT Services","Bengaluru","Zoho","Lost",210000,"Arjun","Rahul","Varun Rao","varun@cloudmint.example","2026-08-18","2026-08-02","2026-08-20","Low"]
];

function ensureDb(){
  db.serialize(()=>{
    db.run(`CREATE TABLE IF NOT EXISTS companies(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      companyName TEXT NOT NULL,
      industry TEXT, location TEXT, partner TEXT, stage TEXT,
      signupAmount REAL DEFAULT 0, accountOwner TEXT, teamMember TEXT,
      clientPOC TEXT, email TEXT, phone TEXT, probability REAL DEFAULT 0,
      priority TEXT DEFAULT 'Medium', status TEXT DEFAULT 'Active',
      expectedSignupDate TEXT, lastContactDate TEXT, nextFollowUpDate TEXT,
      notes TEXT, createdAt TEXT, updatedAt TEXT
    )`,()=>{
      db.get("SELECT COUNT(*) AS count FROM companies",(e,row)=>{
        if(e) return console.error(e);
        if(row.count===0){
          const stmt=db.prepare(`INSERT INTO companies
          (companyName,industry,location,partner,stage,signupAmount,accountOwner,teamMember,clientPOC,email,probability,priority,status,expectedSignupDate,lastContactDate,nextFollowUpDate,notes,createdAt,updatedAt)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
          seed.forEach((x,i)=>{
            const [name,industry,location,partner,stage,amount,owner,team,poc,email,expected,lastContact,next,priority]=x;
            stmt.run(name,industry,location,partner,stage,amount,owner,team,poc,email,0,priority,stage==="Won"?"Won":stage==="Lost"?"Lost":"Active",expected,lastContact,next,`Dummy demo record ${i+1}. Review and update with real pipeline information.`,new Date().toISOString(),new Date().toISOString());
          });
          stmt.finalize(()=>console.log("Seeded 10 demo companies."));
          // Add generated records to make the dashboard comprehensive.
          const moreNames=["Axis Retail","Nova Mobility","Prime Foods","Orbit Systems","Cedar Hotels","Vertex Pharma","Sunrise Textiles","Metro Logistics","Echo Media","Pioneer Motors","NextWave AI","Lakeview Resorts","Crown Apparel","Delta Infra","Omni Healthcare","Spark Finance","BlueStone Tech","Evergreen Agro","Summit Consulting","RapidCart","Zenith Labs","CloudBridge","TrueNorth Services","Vista Telecom","Apex Engineering","MangoTree Foods","RiverBank","BrightWorks","CoreLink","Skyline Travel","Fusion Auto","WellSpring","DataForge","UrbanMart","GreenLeaf Organics","Oakwood Hotels","Pulse Diagnostics","Titan Security","MindSpark","InnoBuild","Starline Exports","QuickServe","Atlas Energy","Moonlight Studios","Vivid Learning","Nexa Solutions","Royal Furnishings","ClearPath","Elevate HR","GlobalEdge"];
          const stmt2=db.prepare(`INSERT INTO companies
          (companyName,industry,location,partner,stage,signupAmount,accountOwner,teamMember,clientPOC,email,probability,priority,status,expectedSignupDate,lastContactDate,nextFollowUpDate,notes,createdAt,updatedAt)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
          const industries=["Technology","Retail","Healthcare","Finance","Logistics","Manufacturing","Education","Real Estate","Energy","Travel"];
          const cities=["Hyderabad","Mumbai","Bengaluru","Chennai","Pune","Delhi","Kolkata","Kochi"];
          const owners=["Sukumar","Rahul","Priya","Arjun","Ananya"];
          const stages=["Lead","Contacted","Qualified","Proposal","Negotiation","Won","Lost"];
          const partners=["KOGO","Contineu","Freshworks","Zoho","Other"];
          const priorities=["High","Medium","Low"];
          for(let i=0;i<50;i++){
            const stage=stages[i%stages.length], amount=50000+(i*37000)%950000;
            const d=new Date(); d.setDate(d.getDate()+(i%6)*12);
            const last=new Date(); last.setDate(last.getDate()-(i%25));
            const next=new Date(); next.setDate(next.getDate()-(i%9===0?3:-(i%12+1)));
            stmt2.run(moreNames[i],industries[i%industries.length],cities[i%cities.length],partners[i%partners.length],stage,amount,owners[i%owners.length],"Team "+((i%5)+1),`POC ${i+1}`,`poc${i+1}@example.com`,STAGE_PROB[stage],priorities[i%3],stage==="Won"?"Won":stage==="Lost"?"Lost":"Active",d.toISOString().slice(0,10),last.toISOString().slice(0,10),next.toISOString().slice(0,10),`Demo pipeline record ${i+11}. Next action: review opportunity and update notes.`,new Date().toISOString(),new Date().toISOString());
          }
          stmt2.finalize(()=>console.log("Seeded 50 additional demo companies."));
        }
      });
    });
  });
}
ensureDb();

app.get("/",(req,res)=>res.json({service:"EtiDhi Pipeline API",status:"running"}));

app.get("/api/companies",(req,res)=>{
  db.all("SELECT * FROM companies ORDER BY id DESC",(e,rows)=>{
    if(e)return res.status(500).json({error:e.message});
    res.json(rows.map(enrich));
  });
});

app.get("/api/companies/:id",(req,res)=>{
  db.get("SELECT * FROM companies WHERE id=?",[req.params.id],(e,row)=>{
    if(e)return res.status(500).json({error:e.message});
    if(!row)return res.status(404).json({error:"Company not found"});
    res.json(enrich(row));
  });
});

app.post("/api/companies",(req,res)=>{
  const c=req.body, now=new Date().toISOString();
  const sql=`INSERT INTO companies(companyName,industry,location,partner,stage,signupAmount,accountOwner,teamMember,clientPOC,email,phone,probability,priority,status,expectedSignupDate,lastContactDate,nextFollowUpDate,notes,createdAt,updatedAt)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;
  const vals=[c.companyName,c.industry||"",c.location||"",c.partner||"KOGO",c.stage||"Lead",Number(c.signupAmount)||0,c.accountOwner||"",c.teamMember||"",c.clientPOC||"",c.email||"",c.phone||"",Number(c.probability)||0,c.priority||"Medium",c.status||"Active",c.expectedSignupDate||"",c.lastContactDate||"",c.nextFollowUpDate||"",c.notes||"",now,now];
  if(!c.companyName?.trim())return res.status(400).json({error:"Company name is required"});
  db.run(sql,vals,function(e){ if(e)return res.status(500).json({error:e.message}); db.get("SELECT * FROM companies WHERE id=?",[this.lastID],(_,row)=>res.status(201).json(enrich(row))); });
});

app.put("/api/companies/:id",(req,res)=>{
  db.get("SELECT * FROM companies WHERE id=?",[req.params.id],(e,old)=>{
    if(e)return res.status(500).json({error:e.message});
    if(!old)return res.status(404).json({error:"Company not found"});
    const c={...old,...req.body,updatedAt:new Date().toISOString()};
    const sql=`UPDATE companies SET companyName=?,industry=?,location=?,partner=?,stage=?,signupAmount=?,accountOwner=?,teamMember=?,clientPOC=?,email=?,phone=?,probability=?,priority=?,status=?,expectedSignupDate=?,lastContactDate=?,nextFollowUpDate=?,notes=?,updatedAt=? WHERE id=?`;
    const vals=[c.companyName,c.industry,c.location,c.partner,c.stage,Number(c.signupAmount)||0,c.accountOwner,c.teamMember,c.clientPOC,c.email,c.phone,Number(c.probability)||0,c.priority,c.status,c.expectedSignupDate,c.lastContactDate,c.nextFollowUpDate,c.notes,c.updatedAt,req.params.id];
    db.run(sql,vals,e2=>{if(e2)return res.status(500).json({error:e2.message});db.get("SELECT * FROM companies WHERE id=?",[req.params.id],(_,row)=>res.json(enrich(row)));});
  });
});

app.delete("/api/companies/:id",(req,res)=>{
  db.run("DELETE FROM companies WHERE id=?",[req.params.id],function(e){
    if(e)return res.status(500).json({error:e.message});
    if(!this.changes)return res.status(404).json({error:"Company not found"});
    res.json({message:"Company deleted successfully"});
  });
});

app.get("/api/analytics",(req,res)=>{
  db.all("SELECT * FROM companies",(e,rows)=>{
    if(e)return res.status(500).json({error:e.message});
    const active=rows.filter(c=>!["Won","Lost"].includes(c.stage));
    const won=rows.filter(c=>c.stage==="Won"), lost=rows.filter(c=>c.stage==="Lost");
    const activeValue=active.reduce((s,c)=>s+Number(c.signupAmount||0),0);
    const wonValue=won.reduce((s,c)=>s+Number(c.signupAmount||0),0);
    const forecast=active.reduce((s,c)=>s+Number(c.signupAmount||0)*probability(c)/100,0);
    const follow=rows.filter(followUpDue), risk=rows.filter(atRisk);
    const byStage=STAGES.map(stage=>{const a=rows.filter(c=>c.stage===stage);return {stage,count:a.length,value:a.reduce((s,c)=>s+Number(c.signupAmount||0),0)}});
    const byPartner=PARTNERS.map(partner=>{const a=rows.filter(c=>c.partner===partner);return {partner,count:a.length,value:a.reduce((s,c)=>s+Number(c.signupAmount||0),0)}});
    const byOwner=[...new Set(rows.map(c=>c.accountOwner).filter(Boolean))].map(owner=>{const a=rows.filter(c=>c.accountOwner===owner),w=a.filter(c=>c.stage==="Won").length;return {owner,count:a.length,value:a.reduce((s,c)=>s+Number(c.signupAmount||0),0),won:w,rate:a.length?w/a.length*100:0}});
    const months={};
    rows.forEach(c=>{if(!c.expectedSignupDate)return;const m=c.expectedSignupDate.slice(0,7);if(!months[m])months[m]={month:m,value:0,count:0};months[m].value+=Number(c.signupAmount||0);months[m].count++});
    const top=active.map(enrich).sort((a,b)=>b.opportunityScore-a.opportunityScore).slice(0,5);
    res.json({totalCompanies:rows.length,activeDeals:active.length,wonDeals:won.length,lostDeals:lost.length,activePipelineValue:activeValue,wonValue,expectedRevenue:forecast,conversionRate:rows.length?Number((won.length/rows.length*100).toFixed(1)):0,followUpsDue:follow.length,atRiskDeals:risk.length,pipelineByStage:byStage,pipelineByPartner:byPartner,pipelineByOwner:byOwner,monthlyTrend:Object.values(months).sort((a,b)=>a.month.localeCompare(b.month)),topOpportunities:top,followUpCompanies:follow.map(enrich),atRiskCompanies:risk.map(enrich)});
  });
});

app.get(/^(?!\/api\/).*/, (req,res,next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(distPath, "index.html"));
});

app.listen(PORT,()=>console.log(`EtiDhi Pipeline API running on port ${PORT}`));
