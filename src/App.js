import { useState, useEffect, useRef, useContext, createContext, useCallback } from "react";

// ─── Theme Context ───────────────────────────────────────────────────────────
const ThemeContext = createContext();
const THEMES = {
  dark:    { name:"Dark",    bg:"#0a0a0f", card:"#13131a", sidebar:"#0d0d14", accent:"#6c63ff", accent2:"#ff6584", text:"#e8e8f0", sub:"#888899", border:"#2a2a3a" },
  light:   { name:"Light",  bg:"#f4f4f8", card:"#ffffff", sidebar:"#ffffff", accent:"#6c63ff", accent2:"#ff6584", text:"#1a1a2e", sub:"#666680", border:"#e0e0ec" },
  ocean:   { name:"Ocean",  bg:"#05111f", card:"#0a1f35", sidebar:"#061828", accent:"#00d4ff", accent2:"#00ff9d", text:"#d0eeff", sub:"#7aaac0", border:"#0f2d45" },
  aurora:  { name:"Aurora", bg:"#080f1a", card:"#0f1f2e", sidebar:"#0b1824", accent:"#a8ff78", accent2:"#ff78a8", text:"#e0ffe8", sub:"#7ac090", border:"#1a2f3a" },
  sunset:  { name:"Sunset", bg:"#1a0a05", card:"#2a1209", sidebar:"#1f0d07", accent:"#ff7c4d", accent2:"#ffcc44", text:"#ffe8d0", sub:"#c09070", border:"#3a2010" },
  violet:  { name:"Violet", bg:"#0f0520", card:"#1a0a35", sidebar:"#120730", accent:"#c77dff", accent2:"#ff9de2", text:"#ead6ff", sub:"#9070c0", border:"#2d1050" },
  forest:  { name:"Forest", bg:"#05150a", card:"#0a2012", sidebar:"#07180d", accent:"#52d68a", accent2:"#d6c252", text:"#d0ffd8", sub:"#70b080", border:"#103020" },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const uid = () => Math.random().toString(36).slice(2,10);
const now = () => new Date().toISOString();
const fmtDate = d => d ? new Date(d).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}) : "—";
const fmtTime = d => d ? new Date(d).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"}) : "";
const priorityColor = (p,t) => p==="High"?t.accent2:p==="Medium"?"#f0b429":"#52d68a";
const tagColor = tag => ({Work:"#6c63ff",Personal:"#ff6584",Health:"#00d4ff",Study:"#a8ff78",Finance:"#ffcc44",Other:"#c77dff"}[tag]||"#888");

// ─── AI Service (Anthropic API) ───────────────────────────────────────────────
async function aiAnalyzeTask(title, description) {
  try {
    const prompt = `You are an AI task assistant. Analyze this task and respond ONLY with a valid JSON object (no markdown, no backticks).

Task Title: "${title}"
Task Description: "${description || 'none'}"

Return exactly this JSON structure:
{
  "priority": "High" or "Medium" or "Low",
  "category": one of ["Work","Personal","Health","Study","Finance","Other"],
  "enhancedDescription": "a helpful 1-sentence description of the task",
  "suggestion": "a short actionable tip for completing this task",
  "estimatedMinutes": a number between 15 and 480
}`;

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1000,
        messages: [{ role: "user", content: prompt }]
      })
    });
    const data = await res.json();
    const text = data.content?.find(c => c.type === "text")?.text || "";
    return JSON.parse(text.trim());
  } catch {
    return { priority:"Medium", category:"Work", enhancedDescription: description || title, suggestion:"Break it into smaller steps.", estimatedMinutes: 60 };
  }
}

async function aiGetSuggestions(tasks) {
  try {
    const pending = tasks.filter(t=>t.status!=="Done").slice(0,5).map(t=>`- ${t.title} (${t.priority}, due: ${t.dueDate||"no date"})`).join("\n");
    const prompt = `You are a productivity coach. Given these pending tasks:\n${pending}\n\nRespond ONLY with a JSON array of 3 short motivational suggestions (strings, max 12 words each). No markdown.`;
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model:"claude-sonnet-4-20250514", max_tokens:1000, messages:[{role:"user",content:prompt}] })
    });
    const data = await res.json();
    const text = data.content?.find(c=>c.type==="text")?.text||"[]";
    return JSON.parse(text.trim());
  } catch {
    return ["Focus on high priority tasks first","Break big tasks into smaller steps","Celebrate each completion!"];
  }
}

// ─── Mini Chart Components ────────────────────────────────────────────────────
function PieChart({ tasks, theme }) {
  const counts = { High:0, Medium:0, Low:0 };
  tasks.forEach(t => counts[t.priority] = (counts[t.priority]||0)+1);
  const total = Object.values(counts).reduce((a,b)=>a+b,0)||1;
  const colors = { High: theme.accent2, Medium:"#f0b429", Low:"#52d68a" };
  let cum = 0;
  const slices = Object.entries(counts).map(([k,v])=>{
    const pct = v/total; const start=cum; cum+=pct;
    return {label:k,pct,start,color:colors[k],count:v};
  });
  const polar = (pct,r) => { const a=pct*2*Math.PI-Math.PI/2; return [50+r*Math.cos(a),50+r*Math.sin(a)]; };
  return (
    <div style={{display:"flex",gap:16,alignItems:"center"}}>
      <svg viewBox="0 0 100 100" width={110} height={110}>
        {slices.map((s,i)=>{
          if(s.pct===0) return null;
          const [x1,y1]=polar(s.start,38); const [x2,y2]=polar(s.start+s.pct,38);
          const large=s.pct>0.5?1:0;
          return <path key={i} d={`M50,50 L${x1},${y1} A38,38,0,${large},1,${x2},${y2}Z`} fill={s.color} opacity={0.9}/>;
        })}
        <circle cx="50" cy="50" r="22" fill={theme.card}/>
        <text x="50" y="54" textAnchor="middle" fill={theme.text} fontSize="10" fontWeight="bold">{tasks.length}</text>
      </svg>
      <div style={{display:"flex",flexDirection:"column",gap:6}}>
        {slices.map(s=>(
          <div key={s.label} style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:theme.sub}}>
            <span style={{width:10,height:10,borderRadius:3,background:s.color,display:"inline-block"}}/>
            <span>{s.label}: <b style={{color:theme.text}}>{s.count}</b></span>
          </div>
        ))}
      </div>
    </div>
  );
}

function BarChart({ tasks, theme }) {
  const cats = {};
  tasks.forEach(t=>{cats[t.category]=(cats[t.category]||0)+1;});
  const entries = Object.entries(cats);
  const max = Math.max(...entries.map(([,v])=>v),1);
  return (
    <div style={{display:"flex",gap:8,alignItems:"flex-end",height:80,padding:"0 4px"}}>
      {entries.map(([cat,count],i)=>(
        <div key={cat} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4,flex:1}}>
          <span style={{fontSize:10,color:theme.sub,fontWeight:"bold"}}>{count}</span>
          <div style={{width:"100%",height:(count/max)*60,background:tagColor(cat),borderRadius:"4px 4px 0 0",transition:"height 0.6s ease",minHeight:4}}/>
          <span style={{fontSize:9,color:theme.sub,textAlign:"center",lineHeight:1.2}}>{cat}</span>
        </div>
      ))}
      {entries.length===0 && <span style={{color:theme.sub,fontSize:12}}>No data yet</span>}
    </div>
  );
}

function LineChart({ tasks, theme }) {
  const byDay = {};
  tasks.forEach(t=>{
    const d = t.createdAt?.slice(0,10); if(d) byDay[d]=(byDay[d]||0)+1;
  });
  const days = Object.keys(byDay).sort().slice(-7);
  const vals = days.map(d=>byDay[d]);
  const max = Math.max(...vals,1);
  const W=200,H=60,pad=10;
  const pts = days.map((d,i)=>[pad+(i/(Math.max(days.length-1,1)))*(W-2*pad), H-pad-(vals[i]/max)*(H-2*pad)]);
  const path = pts.map((p,i)=>(i===0?"M":"L")+p[0]+","+p[1]).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={70} style={{overflow:"visible"}}>
      {pts.length>1&&<path d={path} fill="none" stroke={theme.accent} strokeWidth="2" strokeLinecap="round"/>}
      {pts.map(([x,y],i)=>(
        <g key={i}>
          <circle cx={x} cy={y} r="4" fill={theme.accent} stroke={theme.card} strokeWidth="2"/>
          <text x={x} y={H-1} textAnchor="middle" fill={theme.sub} fontSize="7">{days[i]?.slice(5)}</text>
        </g>
      ))}
      {pts.length===0&&<text x={W/2} y={H/2} textAnchor="middle" fill={theme.sub} fontSize="10">No data yet</text>}
    </svg>
  );
}

// ─── Floating Orbs Background ─────────────────────────────────────────────────
function AnimatedBg({ theme }) {
  return (
    <div style={{position:"fixed",inset:0,overflow:"hidden",zIndex:0,pointerEvents:"none"}}>
      {[...Array(5)].map((_,i)=>(
        <div key={i} style={{
          position:"absolute",
          borderRadius:"50%",
          background:`radial-gradient(circle, ${i%2===0?theme.accent:theme.accent2}22 0%, transparent 70%)`,
          width: [400,300,500,250,350][i],
          height:[400,300,500,250,350][i],
          top:["-10%","60%","30%","80%","10%"][i],
          left:["-5%","70%","-10%","30%","60%"][i],
          animation:`orb${i} ${[18,22,16,20,24][i]}s ease-in-out infinite`,
          filter:"blur(40px)",
        }}/>
      ))}
      <style>{`
        @keyframes orb0{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(60px,-40px) scale(1.1)}}
        @keyframes orb1{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(-80px,50px) scale(0.9)}}
        @keyframes orb2{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(40px,60px) scale(1.05)}}
        @keyframes orb3{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(-50px,-30px) scale(1.15)}}
        @keyframes orb4{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(70px,30px) scale(0.95)}}
      `}</style>
    </div>
  );
}

// ─── Login / Signup ───────────────────────────────────────────────────────────
function AuthPage({ onLogin, theme }) {
  const [mode,setMode]=useState("login");
  const [form,setForm]=useState({name:"",email:"",password:""});
  const [err,setErr]=useState("");
  const [loading,setLoading]=useState(false);

  const handle = async () => {
    if(!form.email||!form.password){setErr("Please fill all fields");return;}
    if(mode==="signup"&&!form.name){setErr("Name is required");return;}
    setLoading(true);setErr("");
    await new Promise(r=>setTimeout(r,900));
    setLoading(false);
    onLogin({ id:uid(), name:form.name||form.email.split("@")[0], email:form.email });
  };

  return (
    <div style={{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",background:theme.bg,position:"relative"}}>
      <AnimatedBg theme={theme}/>
      <div style={{
        position:"relative",zIndex:1,
        background:theme.card,
        border:`1px solid ${theme.border}`,
        borderRadius:24,padding:"48px 40px",width:380,
        boxShadow:`0 40px 80px ${theme.accent}15`,
        animation:"slideUp 0.5s ease"
      }}>
        <div style={{textAlign:"center",marginBottom:32}}>
          <div style={{fontSize:36,fontWeight:900,letterSpacing:-1,background:`linear-gradient(135deg,${theme.accent},${theme.accent2})`,WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent"}}>
            TaskFlow AI
          </div>
          <div style={{color:theme.sub,fontSize:13,marginTop:6}}>Your intelligent task companion</div>
        </div>
        <div style={{display:"flex",background:theme.bg,borderRadius:12,padding:4,marginBottom:28}}>
          {["login","signup"].map(m=>(
            <button key={m} onClick={()=>setMode(m)} style={{
              flex:1,padding:"10px",borderRadius:10,border:"none",cursor:"pointer",
              background:mode===m?theme.accent:"transparent",
              color:mode===m?"#fff":theme.sub,fontWeight:700,fontSize:13,transition:"all 0.2s"
            }}>{m==="login"?"Sign In":"Sign Up"}</button>
          ))}
        </div>
        {mode==="signup"&&(
          <div style={{marginBottom:14}}>
            <label style={{color:theme.sub,fontSize:12,fontWeight:600,letterSpacing:1}}>FULL NAME</label>
            <input value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))}
              placeholder="Your name" style={inputStyle(theme)}/>
          </div>
        )}
        <div style={{marginBottom:14}}>
          <label style={{color:theme.sub,fontSize:12,fontWeight:600,letterSpacing:1}}>EMAIL</label>
          <input value={form.email} onChange={e=>setForm(f=>({...f,email:e.target.value}))}
            placeholder="you@example.com" type="email" style={inputStyle(theme)}/>
        </div>
        <div style={{marginBottom:20}}>
          <label style={{color:theme.sub,fontSize:12,fontWeight:600,letterSpacing:1}}>PASSWORD</label>
          <input value={form.password} onChange={e=>setForm(f=>({...f,password:e.target.value}))}
            placeholder="••••••••" type="password" style={inputStyle(theme)}
            onKeyDown={e=>e.key==="Enter"&&handle()}/>
        </div>
        {err&&<div style={{color:theme.accent2,fontSize:13,marginBottom:14,textAlign:"center"}}>{err}</div>}
        <button onClick={handle} disabled={loading} style={{
          width:"100%",padding:"14px",borderRadius:14,border:"none",
          background:`linear-gradient(135deg,${theme.accent},${theme.accent2})`,
          color:"#fff",fontWeight:800,fontSize:15,cursor:"pointer",
          opacity:loading?0.7:1,transition:"all 0.2s",letterSpacing:0.5,
          boxShadow:`0 8px 24px ${theme.accent}40`
        }}>
          {loading?"✨ Logging in...":(mode==="login"?"Sign In →":"Create Account →")}
        </button>
        <div style={{textAlign:"center",marginTop:18,color:theme.sub,fontSize:12}}>
          {mode==="login"?"Don't have an account? ":"Already have an account? "}
          <span onClick={()=>setMode(mode==="login"?"signup":"login")}
            style={{color:theme.accent,cursor:"pointer",fontWeight:700}}>
            {mode==="login"?"Sign up":"Sign in"}
          </span>
        </div>
      </div>
      <style>{`@keyframes slideUp{from{opacity:0;transform:translateY(30px)}to{opacity:1;transform:translateY(0)}}`}</style>
    </div>
  );
}
const inputStyle = t => ({
  width:"100%",padding:"12px 14px",borderRadius:12,border:`1.5px solid ${t.border}`,
  background:t.bg,color:t.text,fontSize:14,outline:"none",boxSizing:"border-box",
  marginTop:6,transition:"border-color 0.2s",fontFamily:"inherit"
});

// ─── Add Task Modal ───────────────────────────────────────────────────────────
function TaskModal({ theme, onClose, onSave, editTask }) {
  const [form,setForm]=useState(editTask||{title:"",description:"",dueDate:"",reminderMinutes:30,priority:"Medium",category:"Work",color:theme.accent,subtasks:[],tags:[]});
  const [loading,setLoading]=useState(false);
  const [aiResult,setAiResult]=useState(null);
  const [subtask,setSubtask]=useState("");

  const runAI = async () => {
    if(!form.title) return;
    setLoading(true);
    const r = await aiAnalyzeTask(form.title, form.description);
    setAiResult(r);
    setForm(f=>({...f,priority:r.priority,category:r.category,description:r.enhancedDescription||f.description}));
    setLoading(false);
  };

  const addSubtask = () => {
    if(!subtask.trim()) return;
    setForm(f=>({...f,subtasks:[...f.subtasks,{id:uid(),text:subtask,done:false}]}));
    setSubtask("");
  };

  const save = () => {
    if(!form.title.trim()) return;
    const reminderAt = form.dueDate ? new Date(new Date(form.dueDate).getTime() - form.reminderMinutes*60000).toISOString() : null;
    onSave({...form, id:editTask?.id||uid(), status:editTask?.status||"To Do", createdAt:editTask?.createdAt||now(), reminderAt});
    onClose();
  };

  const COLORS = [theme.accent,"#ff6584","#52d68a","#f0b429","#00d4ff","#c77dff","#ff7c4d","#ff78a8"];

  return (
    <div style={{position:"fixed",inset:0,background:"#00000088",zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center",backdropFilter:"blur(6px)"}}
      onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div style={{
        background:theme.card,borderRadius:24,padding:32,width:520,maxHeight:"88vh",overflowY:"auto",
        border:`1px solid ${theme.border}`,boxShadow:`0 40px 80px #00000060`,
        animation:"slideUp 0.3s ease"
      }}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:24}}>
          <h2 style={{margin:0,color:theme.text,fontSize:20,fontWeight:800}}>{editTask?"Edit Task":"New Task"}</h2>
          <button onClick={onClose} style={{background:"none",border:"none",color:theme.sub,fontSize:22,cursor:"pointer"}}>×</button>
        </div>

        {/* Title */}
        <FieldLabel label="Task Title *" theme={theme}/>
        <input value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))}
          placeholder="What needs to be done?" style={{...inputStyle(theme),marginBottom:14}}/>

        {/* Description */}
        <FieldLabel label="Description" theme={theme}/>
        <textarea value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))}
          placeholder="Add details..." rows={3}
          style={{...inputStyle(theme),marginBottom:14,resize:"vertical"}}/>

        {/* AI Button */}
        <button onClick={runAI} disabled={loading} style={{
          width:"100%",padding:"11px",borderRadius:12,border:`1.5px solid ${theme.accent}`,
          background:loading?`${theme.accent}22`:"transparent",color:theme.accent,fontWeight:700,
          cursor:"pointer",marginBottom:16,fontSize:13,transition:"all 0.2s"
        }}>
          {loading?"🤖 Analyzing with AI...":"🤖 Auto-Fill with AI"}
        </button>

        {aiResult&&(
          <div style={{background:`${theme.accent}15`,borderRadius:12,padding:14,marginBottom:16,border:`1px solid ${theme.accent}30`}}>
            <div style={{color:theme.accent,fontWeight:700,fontSize:12,marginBottom:8}}>✨ AI Insights</div>
            <div style={{color:theme.sub,fontSize:12}}>💡 {aiResult.suggestion}</div>
            <div style={{color:theme.sub,fontSize:12,marginTop:4}}>⏱ Estimated: ~{aiResult.estimatedMinutes} min</div>
          </div>
        )}

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:14}}>
          {/* Due Date */}
          <div>
            <FieldLabel label="Due Date" theme={theme}/>
            <input type="datetime-local" value={form.dueDate} onChange={e=>setForm(f=>({...f,dueDate:e.target.value}))}
              style={inputStyle(theme)}/>
          </div>
          {/* Reminder */}
          <div>
            <FieldLabel label={`Remind ${form.reminderMinutes} min before`} theme={theme}/>
            <input type="number" min={5} max={10080} value={form.reminderMinutes}
              onChange={e=>setForm(f=>({...f,reminderMinutes:+e.target.value}))}
              style={inputStyle(theme)}/>
          </div>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:14}}>
          {/* Priority */}
          <div>
            <FieldLabel label="Priority" theme={theme}/>
            <select value={form.priority} onChange={e=>setForm(f=>({...f,priority:e.target.value}))}
              style={{...inputStyle(theme),cursor:"pointer"}}>
              {["High","Medium","Low"].map(p=><option key={p}>{p}</option>)}
            </select>
          </div>
          {/* Category */}
          <div>
            <FieldLabel label="Category" theme={theme}/>
            <select value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value}))}
              style={{...inputStyle(theme),cursor:"pointer"}}>
              {["Work","Personal","Health","Study","Finance","Other"].map(c=><option key={c}>{c}</option>)}
            </select>
          </div>
        </div>

        {/* Color */}
        <FieldLabel label="Task Color" theme={theme}/>
        <div style={{display:"flex",gap:8,marginBottom:16,flexWrap:"wrap"}}>
          {COLORS.map(c=>(
            <div key={c} onClick={()=>setForm(f=>({...f,color:c}))} style={{
              width:28,height:28,borderRadius:8,background:c,cursor:"pointer",
              border:`3px solid ${form.color===c?"#fff":"transparent"}`,
              boxShadow:form.color===c?`0 0 12px ${c}88`:"none",transition:"all 0.2s"
            }}/>
          ))}
        </div>

        {/* Subtasks */}
        <FieldLabel label="Subtasks / Bullet Points" theme={theme}/>
        <div style={{display:"flex",gap:8,marginBottom:8}}>
          <input value={subtask} onChange={e=>setSubtask(e.target.value)} placeholder="Add subtask..."
            style={{...inputStyle(theme),margin:0,flex:1}} onKeyDown={e=>e.key==="Enter"&&addSubtask()}/>
          <button onClick={addSubtask} style={{padding:"12px 16px",borderRadius:12,border:"none",background:theme.accent,color:"#fff",cursor:"pointer",fontWeight:700}}>+</button>
        </div>
        {form.subtasks.map(s=>(
          <div key={s.id} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 0",color:theme.sub,fontSize:13}}>
            <span style={{color:theme.accent}}>•</span>{s.text}
            <button onClick={()=>setForm(f=>({...f,subtasks:f.subtasks.filter(x=>x.id!==s.id)}))}
              style={{background:"none",border:"none",color:theme.sub,cursor:"pointer",marginLeft:"auto"}}>×</button>
          </div>
        ))}

        <button onClick={save} style={{
          width:"100%",marginTop:20,padding:"14px",borderRadius:14,border:"none",
          background:`linear-gradient(135deg,${theme.accent},${theme.accent2})`,
          color:"#fff",fontWeight:800,fontSize:15,cursor:"pointer",
          boxShadow:`0 8px 24px ${theme.accent}40`
        }}>
          {editTask?"Update Task ✓":"Add Task ✨"}
        </button>
      </div>
    </div>
  );
}
const FieldLabel = ({label,theme}) => <label style={{color:theme.sub,fontSize:11,fontWeight:700,letterSpacing:1,display:"block",marginBottom:4}}>{label.toUpperCase()}</label>;

// ─── Task Card ────────────────────────────────────────────────────────────────
function TaskCard({ task, theme, onToggle, onDelete, onEdit, onComplete, compact }) {
  const [exp,setExp]=useState(false);
  const done = task.status==="Done";
  return (
    <div style={{
      background:theme.card,border:`1.5px solid ${done?task.color+"44":theme.border}`,
      borderRadius:16,padding:compact?"12px 14px":"14px 16px",marginBottom:10,
      borderLeft:`4px solid ${task.color||theme.accent}`,
      opacity:done?0.7:1,transition:"all 0.3s",
      boxShadow:done?"none":`0 2px 12px ${task.color||theme.accent}15`,
      animation:"fadeIn 0.3s ease"
    }}>
      <div style={{display:"flex",alignItems:"flex-start",gap:10}}>
        {/* Checkbox */}
        <div onClick={()=>onToggle(task.id)} style={{
          width:20,height:20,borderRadius:6,border:`2px solid ${task.color||theme.accent}`,
          background:done?task.color||theme.accent:"transparent",cursor:"pointer",
          display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,marginTop:2,transition:"all 0.2s"
        }}>
          {done&&<span style={{color:"#fff",fontSize:12,fontWeight:900}}>✓</span>}
        </div>

        <div style={{flex:1,minWidth:0}}>
          <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
            <span style={{
              fontWeight:700,fontSize:14,color:theme.text,
              textDecoration:done?"line-through":"none",opacity:done?0.6:1
            }}>{task.title}</span>
            <span style={{
              background:`${priorityColor(task.priority,theme)}22`,
              color:priorityColor(task.priority,theme),
              fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:20,letterSpacing:0.5
            }}>{task.priority}</span>
            <span style={{
              background:`${tagColor(task.category)}22`,color:tagColor(task.category),
              fontSize:10,fontWeight:700,padding:"2px 8px",borderRadius:20
            }}>{task.category}</span>
          </div>

          {task.description&&!compact&&(
            <div style={{color:theme.sub,fontSize:12,marginTop:4,lineHeight:1.5}}>{task.description}</div>
          )}

          <div style={{display:"flex",gap:12,marginTop:6,flexWrap:"wrap",alignItems:"center"}}>
            {task.dueDate&&<span style={{color:theme.sub,fontSize:11}}>📅 {fmtDate(task.dueDate)} {fmtTime(task.dueDate)}</span>}
            {task.reminderAt&&<span style={{color:theme.accent,fontSize:11}}>🔔 {fmtDate(task.reminderAt)}</span>}
            {task.subtasks?.length>0&&(
              <span onClick={()=>setExp(e=>!e)} style={{color:theme.accent,fontSize:11,cursor:"pointer"}}>
                📋 {task.subtasks.filter(s=>s.done).length}/{task.subtasks.length} subtasks {exp?"▲":"▼"}
              </span>
            )}
          </div>

          {exp&&task.subtasks?.length>0&&(
            <div style={{marginTop:8,paddingLeft:8,borderLeft:`2px solid ${theme.border}`}}>
              {task.subtasks.map(s=>(
                <div key={s.id} style={{color:theme.sub,fontSize:12,padding:"3px 0",display:"flex",alignItems:"center",gap:6}}>
                  <span style={{color:task.color||theme.accent}}>•</span>{s.text}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div style={{display:"flex",gap:6,flexShrink:0}}>
          <Btn icon="✏️" onClick={()=>onEdit(task)} color={theme.accent} theme={theme}/>
          {!done&&<Btn icon="✅" onClick={()=>onComplete(task.id)} color="#52d68a" theme={theme}/>}
          <Btn icon="🗑️" onClick={()=>onDelete(task.id)} color={theme.accent2} theme={theme}/>
        </div>
      </div>
    </div>
  );
}
const Btn=({icon,onClick,color,theme})=>(
  <button onClick={onClick} style={{background:`${color}20`,border:`1px solid ${color}40`,borderRadius:8,padding:"5px 8px",cursor:"pointer",fontSize:13,transition:"all 0.2s",color}}>
    {icon}
  </button>
);

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [themeName,setThemeName]=useState("dark");
  const theme = THEMES[themeName];
  const [user,setUser]=useState(null);
  const [tasks,setTasks]=useState([
    {id:uid(),title:"Build Landing Page",description:"Design and develop a responsive landing page",dueDate:"2026-04-05T17:00",reminderAt:"2026-04-05T16:00",reminderMinutes:60,priority:"High",category:"Work",status:"To Do",color:"#6c63ff",subtasks:[{id:uid(),text:"Wireframe",done:true},{id:uid(),text:"HTML/CSS",done:false}],createdAt:now()},
    {id:uid(),title:"Morning Jog",description:"30-minute run in the park",dueDate:"2026-03-30T07:00",reminderAt:"2026-03-30T06:45",reminderMinutes:15,priority:"Medium",category:"Health",status:"In Progress",color:"#52d68a",subtasks:[],createdAt:now()},
    {id:uid(),title:"Study Data Structures",description:"Review trees, graphs and dynamic programming",dueDate:"2026-04-02T20:00",reminderAt:"2026-04-02T19:00",reminderMinutes:60,priority:"High",category:"Study",status:"To Do",color:"#f0b429",subtasks:[{id:uid(),text:"Trees",done:false},{id:uid(),text:"Graphs",done:false},{id:uid(),text:"DP",done:false}],createdAt:now()},
    {id:uid(),title:"Pay Electricity Bill",description:"Pay monthly electricity bill before due date",dueDate:"2026-03-31T12:00",reminderAt:"2026-03-31T10:00",reminderMinutes:120,priority:"High",category:"Finance",status:"Done",color:"#ff6584",subtasks:[],createdAt:now(),completedAt:now()},
  ]);
  const [modal,setModal]=useState(false);
  const [editTask,setEditTask]=useState(null);
  const [activeNav,setActiveNav]=useState("dashboard");
  const [viewMode,setViewMode]=useState("list");
  const [chartType,setChartType]=useState("pie");
  const [filterStatus,setFilterStatus]=useState("All");
  const [filterPriority,setFilterPriority]=useState("All");
  const [search,setSearch]=useState("");
  const [aiSuggestions,setAiSuggestions]=useState([]);
  const [loadingSuggestions,setLoadingSuggestions]=useState(false);
  const [sidebarOpen,setSidebarOpen]=useState(true);
  const [history,setHistory]=useState([]);
  const [toast,setToast]=useState(null);

  const showToast = (msg,type="success") => {
    setToast({msg,type});
    setTimeout(()=>setToast(null),3000);
  };

  const saveTask = t => {
    setTasks(ts => editTask ? ts.map(x=>x.id===t.id?t:x) : [...ts,t]);
    showToast(editTask?"Task updated!":"Task added! 🎉");
    setEditTask(null);
  };

  const toggleTask = id => setTasks(ts=>ts.map(t=>t.id===id?{...t,status:t.status==="Done"?"To Do":"Done"}:t));

  const completeTask = id => {
    const t = tasks.find(x=>x.id===id);
    if(!t) return;
    const ct = {...t,status:"Done",completedAt:now()};
    setTasks(ts=>ts.map(x=>x.id===id?ct:x));
    setHistory(h=>[ct,...h]);
    showToast("Task completed! ✅");
  };

  const deleteTask = id => {
    setTasks(ts=>ts.filter(t=>t.id!==id));
    showToast("Task deleted","error");
  };

  const loadSuggestions = async () => {
    setLoadingSuggestions(true);
    const s = await aiGetSuggestions(tasks);
    setAiSuggestions(s);
    setLoadingSuggestions(false);
  };

  const filtered = tasks.filter(t=>{
    if(filterStatus!=="All"&&t.status!==filterStatus) return false;
    if(filterPriority!=="All"&&t.priority!==filterPriority) return false;
    if(search&&!t.title.toLowerCase().includes(search.toLowerCase())&&!t.description?.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const stats = {
    total:tasks.length,
    done:tasks.filter(t=>t.status==="Done").length,
    pending:tasks.filter(t=>t.status!=="Done").length,
    high:tasks.filter(t=>t.priority==="High"&&t.status!=="Done").length,
  };

  if(!user) return <AuthPage onLogin={setUser} theme={theme}/>;

  const NAV = [
    {id:"dashboard",icon:"📊",label:"Dashboard"},
    {id:"tasks",icon:"✅",label:"Tasks"},
    {id:"analytics",icon:"📈",label:"Analytics"},
    {id:"reminders",icon:"🔔",label:"Reminders"},
    {id:"history",icon:"📚",label:"History"},
    {id:"settings",icon:"⚙️",label:"Settings"},
  ];

  return (
    <div style={{display:"flex",minHeight:"100vh",background:theme.bg,color:theme.text,fontFamily:"'Segoe UI',system-ui,sans-serif",position:"relative"}}>
      <AnimatedBg theme={theme}/>
      <style>{`
        *{box-sizing:border-box;} ::-webkit-scrollbar{width:6px} ::-webkit-scrollbar-track{background:${theme.bg}} ::-webkit-scrollbar-thumb{background:${theme.border};border-radius:3px}
        @keyframes slideUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}
        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.5}}
        select,input,textarea{color-scheme:${themeName==="light"?"light":"dark"}}
      `}</style>

      {/* Sidebar */}
      <div style={{
        width:sidebarOpen?220:68,background:theme.sidebar,borderRight:`1px solid ${theme.border}`,
        display:"flex",flexDirection:"column",padding:"20px 0",transition:"width 0.3s ease",
        position:"relative",zIndex:10,flexShrink:0
      }}>
        <div style={{padding:"0 16px",marginBottom:28,display:"flex",alignItems:"center",gap:10,overflow:"hidden"}}>
          <div style={{
            width:36,height:36,borderRadius:10,background:`linear-gradient(135deg,${theme.accent},${theme.accent2})`,
            display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,flexShrink:0
          }}>⚡</div>
          {sidebarOpen&&<span style={{fontWeight:900,fontSize:16,background:`linear-gradient(135deg,${theme.accent},${theme.accent2})`,WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",whiteSpace:"nowrap"}}>TaskFlow AI</span>}
        </div>

        {NAV.map(n=>(
          <div key={n.id} onClick={()=>setActiveNav(n.id)} style={{
            display:"flex",alignItems:"center",gap:12,padding:"12px 16px",cursor:"pointer",
            background:activeNav===n.id?`${theme.accent}18`:"transparent",
            borderRight:activeNav===n.id?`3px solid ${theme.accent}`:"3px solid transparent",
            transition:"all 0.2s",marginBottom:2,overflow:"hidden"
          }}>
            <span style={{fontSize:18,flexShrink:0}}>{n.icon}</span>
            {sidebarOpen&&<span style={{fontWeight:activeNav===n.id?700:500,color:activeNav===n.id?theme.accent:theme.sub,fontSize:13,whiteSpace:"nowrap"}}>{n.label}</span>}
          </div>
        ))}

        <div style={{flex:1}}/>

        {/* User */}
        <div style={{padding:"12px 16px",borderTop:`1px solid ${theme.border}`,display:"flex",alignItems:"center",gap:10,overflow:"hidden"}}>
          <div style={{width:34,height:34,borderRadius:10,background:`linear-gradient(135deg,${theme.accent},${theme.accent2})`,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:900,fontSize:14,flexShrink:0,color:"#fff"}}>
            {user.name[0].toUpperCase()}
          </div>
          {sidebarOpen&&(
            <div style={{overflow:"hidden"}}>
              <div style={{fontSize:13,fontWeight:700,color:theme.text,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{user.name}</div>
              <div style={{fontSize:10,color:theme.sub,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{user.email}</div>
            </div>
          )}
        </div>
        <div onClick={()=>setUser(null)} style={{padding:"12px 16px",display:"flex",alignItems:"center",gap:12,cursor:"pointer",color:theme.accent2}}>
          <span style={{fontSize:18}}>🚪</span>
          {sidebarOpen&&<span style={{fontSize:13,fontWeight:600}}>Log Out</span>}
        </div>

        {/* Collapse btn */}
        <button onClick={()=>setSidebarOpen(o=>!o)} style={{
          position:"absolute",top:24,right:-14,width:28,height:28,borderRadius:"50%",
          background:theme.card,border:`1px solid ${theme.border}`,cursor:"pointer",
          color:theme.sub,fontSize:12,display:"flex",alignItems:"center",justifyContent:"center",zIndex:11
        }}>{sidebarOpen?"◀":"▶"}</button>
      </div>

      {/* Main */}
      <div style={{flex:1,overflow:"auto",position:"relative",zIndex:1}}>
        {/* Top Bar */}
        <div style={{
          display:"flex",alignItems:"center",justifyContent:"space-between",
          padding:"16px 28px",borderBottom:`1px solid ${theme.border}`,
          background:`${theme.sidebar}cc`,backdropFilter:"blur(12px)",position:"sticky",top:0,zIndex:9
        }}>
          <div style={{display:"flex",alignItems:"center",gap:12}}>
            <input value={search} onChange={e=>setSearch(e.target.value)}
              placeholder="🔍 Search tasks..."
              style={{...inputStyle(theme),margin:0,width:240,padding:"9px 14px",fontSize:13}}/>
          </div>
          <div style={{display:"flex",gap:10,alignItems:"center"}}>
            {/* Theme selector */}
            <div style={{display:"flex",gap:6}}>
              {Object.entries(THEMES).map(([k,t])=>(
                <div key={k} title={t.name} onClick={()=>setThemeName(k)} style={{
                  width:20,height:20,borderRadius:"50%",background:`linear-gradient(135deg,${t.accent},${t.accent2})`,
                  cursor:"pointer",border:`2px solid ${themeName===k?"#fff":"transparent"}`,transition:"all 0.2s"
                }}/>
              ))}
            </div>
            <button onClick={()=>{setEditTask(null);setModal(true);}} style={{
              display:"flex",alignItems:"center",gap:8,padding:"10px 18px",borderRadius:12,border:"none",
              background:`linear-gradient(135deg,${theme.accent},${theme.accent2})`,color:"#fff",
              fontWeight:700,cursor:"pointer",fontSize:13,boxShadow:`0 4px 16px ${theme.accent}40`
            }}>+ New Task</button>
          </div>
        </div>

        <div style={{padding:"28px"}}>

          {/* DASHBOARD */}
          {activeNav==="dashboard"&&(
            <div style={{animation:"slideUp 0.4s ease"}}>
              <h1 style={{margin:"0 0 6px",fontSize:26,fontWeight:900}}>
                Good {new Date().getHours()<12?"Morning":"Afternoon"}, {user.name.split(" ")[0]} 👋
              </h1>
              <p style={{color:theme.sub,margin:"0 0 28px",fontSize:14}}>Here's what's on your plate today</p>

              {/* Stats */}
              <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:16,marginBottom:28}}>
                {[
                  {label:"Total Tasks",value:stats.total,icon:"📋",color:theme.accent},
                  {label:"Completed",value:stats.done,icon:"✅",color:"#52d68a"},
                  {label:"Pending",value:stats.pending,icon:"⏳",color:"#f0b429"},
                  {label:"High Priority",value:stats.high,icon:"🔥",color:theme.accent2},
                ].map(s=>(
                  <div key={s.label} style={{background:theme.card,borderRadius:16,padding:"20px",border:`1px solid ${theme.border}`,boxShadow:`0 4px 16px ${s.color}15`}}>
                    <div style={{fontSize:28,marginBottom:8}}>{s.icon}</div>
                    <div style={{fontSize:32,fontWeight:900,color:s.color}}>{s.value}</div>
                    <div style={{color:theme.sub,fontSize:12,marginTop:4}}>{s.label}</div>
                  </div>
                ))}
              </div>

              {/* Progress bar */}
              <div style={{background:theme.card,borderRadius:16,padding:20,marginBottom:20,border:`1px solid ${theme.border}`}}>
                <div style={{display:"flex",justifyContent:"space-between",marginBottom:10}}>
                  <span style={{fontWeight:700}}>Overall Progress</span>
                  <span style={{color:theme.accent,fontWeight:700}}>{stats.total>0?Math.round(stats.done/stats.total*100):0}%</span>
                </div>
                <div style={{background:theme.bg,borderRadius:8,height:10,overflow:"hidden"}}>
                  <div style={{height:"100%",width:`${stats.total>0?stats.done/stats.total*100:0}%`,background:`linear-gradient(90deg,${theme.accent},${theme.accent2})`,borderRadius:8,transition:"width 0.8s ease"}}/>
                </div>
              </div>

              {/* Quick task list */}
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
                <div style={{background:theme.card,borderRadius:16,padding:20,border:`1px solid ${theme.border}`}}>
                  <h3 style={{margin:"0 0 16px",fontSize:15,fontWeight:800}}>🔥 High Priority</h3>
                  {tasks.filter(t=>t.priority==="High"&&t.status!=="Done").slice(0,3).map(t=>(
                    <TaskCard key={t.id} task={t} theme={theme} compact onToggle={toggleTask} onDelete={deleteTask} onEdit={t=>{setEditTask(t);setModal(true);}} onComplete={completeTask}/>
                  ))}
                  {tasks.filter(t=>t.priority==="High"&&t.status!=="Done").length===0&&<div style={{color:theme.sub,fontSize:13}}>No high priority tasks 🎉</div>}
                </div>
                <div style={{background:theme.card,borderRadius:16,padding:20,border:`1px solid ${theme.border}`}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
                    <h3 style={{margin:0,fontSize:15,fontWeight:800}}>🤖 AI Suggestions</h3>
                    <button onClick={loadSuggestions} style={{background:"none",border:`1px solid ${theme.accent}`,color:theme.accent,borderRadius:8,padding:"4px 10px",cursor:"pointer",fontSize:11,fontWeight:700}}>
                      {loadingSuggestions?"...":"Refresh"}
                    </button>
                  </div>
                  {aiSuggestions.length===0&&!loadingSuggestions&&(
                    <div style={{color:theme.sub,fontSize:13}}>Click Refresh to get AI suggestions ✨</div>
                  )}
                  {aiSuggestions.map((s,i)=>(
                    <div key={i} style={{display:"flex",gap:10,marginBottom:12,padding:"10px 12px",background:`${theme.accent}10`,borderRadius:10,border:`1px solid ${theme.accent}20`}}>
                      <span>💡</span>
                      <span style={{color:theme.sub,fontSize:13,lineHeight:1.5}}>{s}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TASKS */}
          {activeNav==="tasks"&&(
            <div style={{animation:"slideUp 0.4s ease"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
                <h2 style={{margin:0,fontSize:22,fontWeight:900}}>My Tasks</h2>
                <div style={{display:"flex",gap:10}}>
                  <select value={filterStatus} onChange={e=>setFilterStatus(e.target.value)}
                    style={{...inputStyle(theme),margin:0,padding:"8px 12px",fontSize:12,cursor:"pointer"}}>
                    {["All","To Do","In Progress","Done"].map(s=><option key={s}>{s}</option>)}
                  </select>
                  <select value={filterPriority} onChange={e=>setFilterPriority(e.target.value)}
                    style={{...inputStyle(theme),margin:0,padding:"8px 12px",fontSize:12,cursor:"pointer"}}>
                    {["All","High","Medium","Low"].map(p=><option key={p}>{p}</option>)}
                  </select>
                  <div style={{display:"flex",background:theme.card,borderRadius:10,border:`1px solid ${theme.border}`,overflow:"hidden"}}>
                    {["list","board"].map(v=>(
                      <button key={v} onClick={()=>setViewMode(v)} style={{
                        padding:"8px 14px",border:"none",background:viewMode===v?theme.accent:"transparent",
                        color:viewMode===v?"#fff":theme.sub,cursor:"pointer",fontWeight:700,fontSize:12,transition:"all 0.2s"
                      }}>{v==="list"?"☰ List":"⬛ Board"}</button>
                    ))}
                  </div>
                </div>
              </div>

              {viewMode==="list"&&(
                <div>
                  {["To Do","In Progress","Done"].map(status=>{
                    const group = filtered.filter(t=>t.status===status);
                    return (
                      <div key={status} style={{marginBottom:24}}>
                        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12}}>
                          <span style={{fontWeight:800,fontSize:15}}>{status==="To Do"?"📝":status==="In Progress"?"⚡":"✅"} {status}</span>
                          <span style={{background:`${theme.accent}22`,color:theme.accent,borderRadius:20,padding:"2px 10px",fontSize:11,fontWeight:700}}>{group.length}</span>
                        </div>
                        {group.map(t=>(
                          <TaskCard key={t.id} task={t} theme={theme} onToggle={toggleTask} onDelete={deleteTask}
                            onEdit={t=>{setEditTask(t);setModal(true);}} onComplete={completeTask}/>
                        ))}
                        {group.length===0&&<div style={{color:theme.sub,fontSize:13,padding:"12px 0"}}>No tasks here</div>}
                      </div>
                    );
                  })}
                </div>
              )}

              {viewMode==="board"&&(
                <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:16}}>
                  {["To Do","In Progress","Done"].map(status=>{
                    const group = filtered.filter(t=>t.status===status);
                    return (
                      <div key={status} style={{background:theme.card,borderRadius:16,padding:16,border:`1px solid ${theme.border}`,minHeight:200}}>
                        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
                          <span style={{fontWeight:800,fontSize:13}}>{status==="To Do"?"📝":status==="In Progress"?"⚡":"✅"} {status}</span>
                          <span style={{background:`${theme.accent}22`,color:theme.accent,borderRadius:20,padding:"2px 8px",fontSize:11,fontWeight:700}}>{group.length}</span>
                        </div>
                        {group.map(t=>(
                          <div key={t.id} style={{
                            background:theme.bg,borderRadius:12,padding:12,marginBottom:8,
                            borderLeft:`3px solid ${t.color||theme.accent}`,border:`1px solid ${theme.border}`,
                            borderLeftColor:t.color||theme.accent
                          }}>
                            <div style={{fontWeight:700,fontSize:13,marginBottom:6}}>{t.title}</div>
                            <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:8}}>
                              <span style={{background:`${priorityColor(t.priority,theme)}22`,color:priorityColor(t.priority,theme),fontSize:10,fontWeight:700,padding:"2px 7px",borderRadius:20}}>{t.priority}</span>
                              <span style={{background:`${tagColor(t.category)}22`,color:tagColor(t.category),fontSize:10,fontWeight:700,padding:"2px 7px",borderRadius:20}}>{t.category}</span>
                            </div>
                            {t.dueDate&&<div style={{color:theme.sub,fontSize:11}}>📅 {fmtDate(t.dueDate)}</div>}
                            {t.subtasks?.length>0&&(
                              <div style={{marginTop:6}}>
                                <div style={{background:theme.border,borderRadius:4,height:4,overflow:"hidden"}}>
                                  <div style={{width:`${t.subtasks.filter(s=>s.done).length/t.subtasks.length*100}%`,height:"100%",background:t.color||theme.accent,transition:"width 0.4s"}}/>
                                </div>
                                <div style={{color:theme.sub,fontSize:10,marginTop:3}}>{t.subtasks.filter(s=>s.done).length}/{t.subtasks.length} done</div>
                              </div>
                            )}
                            <div style={{display:"flex",gap:6,marginTop:8}}>
                              <Btn icon="✏️" onClick={()=>{setEditTask(t);setModal(true);}} color={theme.accent} theme={theme}/>
                              {t.status!=="Done"&&<Btn icon="✅" onClick={()=>completeTask(t.id)} color="#52d68a" theme={theme}/>}
                              <Btn icon="🗑️" onClick={()=>deleteTask(t.id)} color={theme.accent2} theme={theme}/>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ANALYTICS */}
          {activeNav==="analytics"&&(
            <div style={{animation:"slideUp 0.4s ease"}}>
              <h2 style={{margin:"0 0 24px",fontSize:22,fontWeight:900}}>📈 Analytics</h2>
              <div style={{display:"flex",gap:10,marginBottom:24}}>
                {["pie","bar","line"].map(c=>(
                  <button key={c} onClick={()=>setChartType(c)} style={{
                    padding:"10px 20px",borderRadius:10,border:`1.5px solid ${chartType===c?theme.accent:theme.border}`,
                    background:chartType===c?`${theme.accent}20`:"transparent",
                    color:chartType===c?theme.accent:theme.sub,cursor:"pointer",fontWeight:700,fontSize:13,transition:"all 0.2s"
                  }}>
                    {c==="pie"?"🥧 Pie":c==="bar"?"📊 Bar":"📈 Line"}
                  </button>
                ))}
              </div>

              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20,marginBottom:20}}>
                <div style={{background:theme.card,borderRadius:16,padding:24,border:`1px solid ${theme.border}`}}>
                  <h3 style={{margin:"0 0 16px",fontSize:14,fontWeight:800}}>Tasks by Priority</h3>
                  {chartType==="pie"&&<PieChart tasks={tasks} theme={theme}/>}
                  {chartType==="bar"&&(
                    <div>
                      {["High","Medium","Low"].map(p=>{
                        const c=tasks.filter(t=>t.priority===p).length;
                        const max=tasks.length||1;
                        return (
                          <div key={p} style={{marginBottom:12}}>
                            <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
                              <span style={{fontSize:12,color:theme.sub}}>{p}</span>
                              <span style={{fontSize:12,fontWeight:700,color:priorityColor(p,theme)}}>{c}</span>
                            </div>
                            <div style={{background:theme.bg,borderRadius:8,height:8}}>
                              <div style={{width:`${c/max*100}%`,height:"100%",background:priorityColor(p,theme),borderRadius:8,transition:"width 0.8s ease"}}/>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {chartType==="line"&&<LineChart tasks={tasks.filter(t=>t.priority==="High")} theme={theme}/>}
                </div>

                <div style={{background:theme.card,borderRadius:16,padding:24,border:`1px solid ${theme.border}`}}>
                  <h3 style={{margin:"0 0 16px",fontSize:14,fontWeight:800}}>Tasks by Category</h3>
                  {chartType==="bar"&&<BarChart tasks={tasks} theme={theme}/>}
                  {chartType==="pie"&&(
                    <div>
                      {["Work","Personal","Health","Study","Finance","Other"].map(cat=>{
                        const c=tasks.filter(t=>t.category===cat).length;
                        if(!c) return null;
                        return (
                          <div key={cat} style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
                            <div style={{width:10,height:10,borderRadius:3,background:tagColor(cat),flexShrink:0}}/>
                            <span style={{fontSize:12,color:theme.sub,flex:1}}>{cat}</span>
                            <div style={{background:theme.bg,borderRadius:4,height:6,flex:2}}>
                              <div style={{width:`${c/tasks.length*100}%`,height:"100%",background:tagColor(cat),borderRadius:4}}/>
                            </div>
                            <span style={{fontSize:12,fontWeight:700,color:theme.text}}>{c}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {chartType==="line"&&<LineChart tasks={tasks} theme={theme}/>}
                </div>
              </div>

              <div style={{background:theme.card,borderRadius:16,padding:24,border:`1px solid ${theme.border}`}}>
                <h3 style={{margin:"0 0 16px",fontSize:14,fontWeight:800}}>Completion Rate</h3>
                <div style={{display:"flex",gap:40,alignItems:"center"}}>
                  <div style={{textAlign:"center"}}>
                    <div style={{fontSize:48,fontWeight:900,color:theme.accent}}>{tasks.length>0?Math.round(stats.done/tasks.length*100):0}%</div>
                    <div style={{color:theme.sub,fontSize:12}}>Overall</div>
                  </div>
                  <div style={{flex:1}}>
                    {["To Do","In Progress","Done"].map(s=>{
                      const c=tasks.filter(t=>t.status===s).length;
                      return (
                        <div key={s} style={{marginBottom:12}}>
                          <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
                            <span style={{fontSize:12,color:theme.sub}}>{s}</span>
                            <span style={{fontSize:12,fontWeight:700}}>{c}</span>
                          </div>
                          <div style={{background:theme.bg,borderRadius:8,height:8}}>
                            <div style={{
                              width:`${tasks.length>0?c/tasks.length*100:0}%`,height:"100%",
                              background:s==="Done"?"#52d68a":s==="In Progress"?theme.accent:"#f0b429",
                              borderRadius:8,transition:"width 0.8s ease"
                            }}/>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* REMINDERS */}
          {activeNav==="reminders"&&(
            <div style={{animation:"slideUp 0.4s ease"}}>
              <h2 style={{margin:"0 0 24px",fontSize:22,fontWeight:900}}>🔔 Reminders</h2>
              {tasks.filter(t=>t.reminderAt&&t.status!=="Done").sort((a,b)=>new Date(a.reminderAt)-new Date(b.reminderAt)).map(t=>(
                <div key={t.id} style={{
                  background:theme.card,borderRadius:16,padding:18,marginBottom:12,
                  border:`1.5px solid ${new Date(t.reminderAt)<new Date()?theme.accent2:theme.border}`,
                  display:"flex",alignItems:"center",gap:16
                }}>
                  <div style={{fontSize:32}}>🔔</div>
                  <div style={{flex:1}}>
                    <div style={{fontWeight:700,fontSize:15}}>{t.title}</div>
                    <div style={{color:theme.sub,fontSize:12,marginTop:4}}>
                      Reminder: {fmtDate(t.reminderAt)} at {fmtTime(t.reminderAt)}
                    </div>
                    <div style={{color:theme.sub,fontSize:12}}>Due: {fmtDate(t.dueDate)} at {fmtTime(t.dueDate)}</div>
                  </div>
                  <span style={{
                    padding:"6px 12px",borderRadius:20,fontSize:11,fontWeight:700,
                    background:new Date(t.reminderAt)<new Date()?`${theme.accent2}22`:`${theme.accent}22`,
                    color:new Date(t.reminderAt)<new Date()?theme.accent2:theme.accent
                  }}>
                    {new Date(t.reminderAt)<new Date()?"⚠️ Overdue":"⏰ Upcoming"}
                  </span>
                </div>
              ))}
              {tasks.filter(t=>t.reminderAt&&t.status!=="Done").length===0&&(
                <div style={{color:theme.sub,fontSize:14,textAlign:"center",padding:40}}>No active reminders 🎉</div>
              )}
            </div>
          )}

          {/* HISTORY */}
          {activeNav==="history"&&(
            <div style={{animation:"slideUp 0.4s ease"}}>
              <h2 style={{margin:"0 0 24px",fontSize:22,fontWeight:900}}>📚 History</h2>
              {[...tasks.filter(t=>t.status==="Done"),...history].filter((t,i,a)=>a.findIndex(x=>x.id===t.id)===i).map(t=>(
                <div key={t.id} style={{
                  background:theme.card,borderRadius:14,padding:16,marginBottom:10,
                  border:`1px solid ${theme.border}`,opacity:0.8,
                  borderLeft:`4px solid #52d68a`
                }}>
                  <div style={{display:"flex",gap:12,alignItems:"center"}}>
                    <span style={{fontSize:24}}>✅</span>
                    <div style={{flex:1}}>
                      <div style={{fontWeight:700,textDecoration:"line-through",color:theme.sub}}>{t.title}</div>
                      <div style={{color:theme.sub,fontSize:12,marginTop:4}}>
                        Completed: {t.completedAt?fmtDate(t.completedAt):"—"}
                        {t.dueDate&&<span style={{marginLeft:12}}>Due was: {fmtDate(t.dueDate)}</span>}
                      </div>
                    </div>
                    <span style={{background:"#52d68a22",color:"#52d68a",padding:"4px 12px",borderRadius:20,fontSize:11,fontWeight:700}}>Done</span>
                  </div>
                </div>
              ))}
              {tasks.filter(t=>t.status==="Done").length===0&&history.length===0&&(
                <div style={{color:theme.sub,fontSize:14,textAlign:"center",padding:40}}>No completed tasks yet</div>
              )}
            </div>
          )}

          {/* SETTINGS */}
          {activeNav==="settings"&&(
            <div style={{animation:"slideUp 0.4s ease",maxWidth:500}}>
              <h2 style={{margin:"0 0 24px",fontSize:22,fontWeight:900}}>⚙️ Settings</h2>
              <div style={{background:theme.card,borderRadius:16,padding:24,border:`1px solid ${theme.border}`,marginBottom:16}}>
                <h3 style={{margin:"0 0 16px",fontSize:15,fontWeight:800}}>🎨 Theme</h3>
                <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10}}>
                  {Object.entries(THEMES).map(([k,t])=>(
                    <div key={k} onClick={()=>setThemeName(k)} style={{
                      borderRadius:12,padding:"12px 8px",textAlign:"center",cursor:"pointer",
                      background:`linear-gradient(135deg,${t.accent}22,${t.accent2}22)`,
                      border:`2px solid ${themeName===k?t.accent:theme.border}`,transition:"all 0.2s"
                    }}>
                      <div style={{width:32,height:32,borderRadius:"50%",background:`linear-gradient(135deg,${t.accent},${t.accent2})`,margin:"0 auto 8px"}}/>
                      <div style={{fontSize:11,fontWeight:700,color:theme.text}}>{t.name}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{background:theme.card,borderRadius:16,padding:24,border:`1px solid ${theme.border}`}}>
                <h3 style={{margin:"0 0 16px",fontSize:15,fontWeight:800}}>👤 Account</h3>
                <div style={{color:theme.sub,fontSize:13}}>Name: <b style={{color:theme.text}}>{user.name}</b></div>
                <div style={{color:theme.sub,fontSize:13,marginTop:8}}>Email: <b style={{color:theme.text}}>{user.email}</b></div>
                <button onClick={()=>setUser(null)} style={{
                  marginTop:16,padding:"10px 20px",borderRadius:10,border:`1px solid ${theme.accent2}`,
                  background:`${theme.accent2}18`,color:theme.accent2,cursor:"pointer",fontWeight:700,fontSize:13
                }}>Log Out</button>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Modal */}
      {modal&&<TaskModal theme={theme} onClose={()=>{setModal(false);setEditTask(null);}} onSave={saveTask} editTask={editTask}/>}

      {/* Toast */}
      {toast&&(
        <div style={{
          position:"fixed",bottom:28,right:28,zIndex:2000,
          background:toast.type==="error"?theme.accent2:theme.accent,
          color:"#fff",padding:"12px 20px",borderRadius:12,fontWeight:700,fontSize:13,
          boxShadow:`0 8px 24px #00000040`,animation:"slideUp 0.3s ease"
        }}>{toast.msg}</div>
      )}
    </div>
  );
}