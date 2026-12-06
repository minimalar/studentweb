var K="sm3",COL=["#7c5cff","#ff6b9a","#1fb6e8","#12b886","#ffa94d","#c77dff"],AL="abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789",
EMO=["😀","😂","😍","👍","🙏","🎉","🔥","📚","✏️","💡","😅","🤔","❤️","👏","😢","✅"];
const $=i=>document.getElementById(i);
const api=(u,b)=>fetch("/api/index",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.assign({action:u.split("/").pop()},b))}).then(r=>r.json()).catch(()=>({ok:false,error:"Could not reach the server. Try again."}));
const esc=x=>String(x==null?"":x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rid=(n,a)=>{let s="";for(let i=0;i<n;i++)s+=a[Math.floor(Math.random()*a.length)];return s};
function seed(){const d={teachers:[{id:"rao",name:"Prof. Rao",email:"rao@demo.edu",pw:"teach123"},{id:"kavya",name:"Ms. Kavya",email:"kavya@demo.edu",pw:"teach123"}],
 subjects:[{id:"s1",name:"Mathematics",owner:"rao",co:[]},{id:"s2",name:"Physics",owner:"rao",co:["kavya"]},{id:"s3",name:"Programming",owner:"kavya",co:[]}],
 students:[],reqs:[{id:"r1",from:"kavya",to:"rao",sub:"s3",st:"pending"}],notes:[],ann:[{id:"a1",title:"Welcome to the new term",text:"Notes, marks and chat are all here. Ask doubts in the 💬 chat.",by:"rao",ts:Date.now(),hot:true}],tt:{"0-0":"s1","0-1":"s2","0-2":"break","0-3":"s3","1-0":"s3","1-1":"s1","1-2":"break","2-0":"s2","2-1":"s3","3-0":"s1","4-1":"s2"},msgs:[],att:{},marks:[]};
 ["Vinay M","Vinay Kumar","Kaviraj","Yuvaraj Achari K"].forEach((n,i)=>d.students.push({id:"2604000"+(i+1),pw:"learn123",name:n,cls:"1st Sem C",email:"",phone:""}));
 d.subjects.forEach((s,j)=>{d.att[s.id]={};d.students.forEach((st,i)=>{d.att[s.id][st.id]={p:20-((i+j*2)%6),t:20};d.marks.push({sub:s.id,stu:st.id,title:"Unit test 1",score:14+((i*3+j*2)%6),max:20})})});return d}
function load(){try{const r=localStorage.getItem(K);if(r){const o=JSON.parse(r);o.ann=o.ann||seed().ann;o.tt=o.tt||seed().tt;return o}}catch(e){}return seed()}
function save(){try{localStorage.setItem(K,JSON.stringify(DB))}catch(e){toast("Storage is full. Remove some large files.")}}
let DB=load(),me=null,tab="home",auth={mode:"student",pend:null,err:""},ui={edit:null,sub:"",am:{},open:false,peer:null,emoji:false,draft:"",cred:null};
const toast=m=>{const t=$("toast");t.textContent=m;t.classList.add("on");clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove("on"),2600)};
const mySubs=()=>DB.subjects.filter(s=>s.owner===me.id||s.co.includes(me.id));
const ownSubs=()=>DB.subjects.filter(s=>s.owner===me.id);
const tn=id=>(DB.teachers.find(t=>t.id===id)||{name:id}).name;
const col=s=>COL[DB.subjects.indexOf(s)%6];
const chip=s=>`<span class="chip" style="--c:${col(s)}">${esc(s.name)}</span>`;
const av=n=>`<span class="av" style="background:${COL[(n.charCodeAt(0)+n.length)%6]}">${esc(n.trim()[0]||"?")}</span>`;
const pct=a=>a&&a.t?Math.round(a.p/a.t*100):0;
const bar=p=>`<div class="pb"><div class="${p<75?"lo":""}" style="width:${p}%"></div></div>`;
const opts=(a,v)=>a.map(s=>`<option value="${s.id}"${s.id===v?" selected":""}>${esc(s.name)}</option>`).join("");
const curSub=()=>{const a=mySubs();return a.find(s=>s.id===ui.sub)||a[0]};
const newSid=()=>{let x;do{x=String(Math.floor(1e7+Math.random()*9e7))}while(DB.students.some(s=>s.id===x));return x};
const rd=f=>new Promise(r=>{if(!f||!f.size)return r(null);if(f.size>600000){toast("File too large. Maximum is 600 KB.");return r(false)}const x=new FileReader();x.onload=()=>r({name:f.name,type:f.type,data:x.result});x.readAsDataURL(f)});
const fileHtml=f=>!f?"":f.type.indexOf("image")===0?`<img src="${f.data}" alt="${esc(f.name)}">`:`<div><a href="${f.data}" download="${esc(f.name)}">📎 ${esc(f.name)}</a></div>`;

function authView(){const m=auth.mode;let f;
 if(m==="signup"){f=!auth.pend?`<form data-f="code"><label class="f">Full name<input name="name" required></label><label class="f">Unique username<input name="user" required pattern="[a-zA-Z0-9_]{3,16}" title="3 to 16 letters, numbers or underscores"></label><label class="f">Email<input name="email" type="email" required></label><label class="f">Password<input name="pw" type="password" minlength="6" required></label><button class="btn alt">Send verification code</button></form>`
 :`<div class="mail"><b>📧 Check your email</b><div>We sent a 6-digit code to ${esc(auth.pend.email)}. It expires in 10 minutes.</div><div class="muted">Not there? Check spam, or send a new code.</div></div><form data-f="verify"><label class="f">Enter the 6-digit code<input name="code" inputmode="numeric" maxlength="6" required></label><button class="btn alt">Verify and create account</button><button type="button" class="btn" data-act="resend">Send a new code</button></form>`}
 else f=`<form data-f="login"><label class="f">${m==="student"?"Student ID (8 digits)":"Teacher username"}<input name="id" required></label><label class="f">Password<input name="pw" type="password" required></label><button class="btn alt">Log in</button></form><div class="hint">${m==="student"?"Your teacher gives you the ID and password. Demo: <b>26040001</b> / <b>learn123</b>":"Demo teacher: <b>rao</b> / <b>teach123</b>. New here? Choose Teacher sign up."}</div>`;
 return `<div class="auth"><div><h1>School life, sorted.</h1><p class="muted" style="font-size:1.1rem;max-width:34ch">Notes, attendance, marks and a chat with your teacher, all in one place.</p><div class="stk"><span>📚</span><span>✅</span><span>💬</span><span>🎓</span></div></div>
 <div class="card"><div class="tabs">${[["student","Student login"],["teacher","Teacher login"],["signup","Teacher sign up"]].map(t=>`<button data-act="mode" data-v="${t[0]}" aria-pressed="${m===t[0]}">${t[1]}</button>`).join("")}</div><div class="err" role="alert">${esc(auth.err)}</div>${f}</div></div>`}

function shell(){const T=me.role==="teacher",rq=DB.reqs.filter(r=>r.to===me.id&&r.st==="pending").length;
 const tabs=T?[["home","🏠 Home"],["students","🧑‍🎓 Students"],["subjects","📘 Subjects"],["att","🗓️ Attendance"],["marks","📝 Marks"],["notes","📎 Notes"],["tt","🕒 Timetable"],["ann","📢 News"],["reqs","📨 Requests"+(rq?" ("+rq+")":"")]]:[["home","🏠 Home"],["att","🗓️ Attendance"],["marks","📝 Marks"],["notes","📎 Notes"],["tt","🕒 Timetable"],["ann","📢 News"]];
 const u=T?DB.teachers.find(t=>t.id===me.id):DB.students.find(s=>s.id===me.id);
 return `<div class="app"><aside class="side"><div class="brand"><i>SM</i><span>Student<br>Management</span></div><nav>${tabs.map(t=>{const p=t[1].split(" ");return `<button data-act="tab" data-v="${t[0]}" aria-current="${tab===t[0]}"><span class="ic">${p[0]}</span><span class="tx">${p.slice(1).join(" ")}</span></button>`}).join("")}<button data-act="logout"><span class="ic">🚪</span><span class="tx">Log out</span></button></nav><div class="me">${av(u.name)}<div><b>${esc(u.name)}</b><div class="muted">${T?"Teacher":"Student"}</div></div></div></aside><main>${V[(T?"t":"s")+tab]()}</main></div>`}
const V={
 hero(t,s){return `<div class="hero"><div><h2>${t}</h2><p>${s}</p></div><div class="hdate">${new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"})}</div></div>`},
 thome(){const subs=mySubs(),rq=DB.reqs.filter(r=>r.to===me.id&&r.st==="pending").length;
  return V.hero("Hello, "+esc(tn(me.id))+" 👋","Here is what is happening across your classes.")+
  `<div class="stats">${[["🧑‍🎓",DB.students.length,"Students"],["📘",subs.length+"/3","Your subjects"],["📨",rq,"Pending requests"],["📢",DB.ann.length,"News posts"]].map(x=>`<div class="stat card"><span class="si">${x[0]}</span><div><div class="big">${x[1]}</div><div class="muted">${x[2]}</div></div></div>`).join("")}</div>
  <div class="grid"><div class="card"><h3>Quick actions</h3><div class="qa">${[["students","➕ Add student"],["att","🗓️ Mark attendance"],["marks","📝 Enter marks"],["notes","📎 Share notes"],["ann","📢 Post news"]].map(a=>`<button class="btn" data-act="tab" data-v="${a[0]}">${a[1]}</button>`).join("")}</div></div>
  <div class="card"><h3>Your subjects</h3><div style="margin-top:10px">${subs.map(chip).join("")||"<span class='muted'>No subjects yet.</span>"}</div></div>
  <div class="card"><h3>Latest news</h3>${DB.ann.slice(0,2).map(a=>`<div class="row"><span>${a.hot?"📌 ":""}${esc(a.title)}</span></div>`).join("")||"<span class='muted'>Nothing yet.</span>"}</div></div>`},
 shome(){const s=DB.students.find(x=>x.id===me.id);let p=0,t=0;DB.subjects.forEach(b=>{const a=(DB.att[b.id]||{})[me.id];if(a){p+=a.p;t+=a.t}});
  const at=t?Math.round(p/t*100):0,mk=DB.marks.filter(m=>m.stu===me.id),avg=mk.length?Math.round(mk.reduce((a,m)=>a+m.score/m.max*100,0)/mk.length):0;
  const dw=(new Date().getDay()+6)%7,today=dw<5?[0,1,2,3,4].map(j=>DB.tt[dw+"-"+j]).filter(Boolean):[];
  return V.hero("Hi, "+esc(s.name)+" 👋",esc(s.cls)+" · ID "+s.id)+
  `<div class="grid"><div class="card ringc"><div class="ring" style="--p:${at}"><span>${at}%</span></div><div><h3>Attendance</h3><div class="muted">${at<75?"Below 75%. Try not to miss classes.":"Great, you are on track."}</div></div></div>
  <div class="card ringc"><div class="ring" style="--p:${avg}"><span>${avg}%</span></div><div><h3>Average marks</h3><div class="muted">${mk.length} test${mk.length===1?"":"s"} so far</div></div></div>
  <div class="card"><h3>Have a doubt?</h3><p class="muted">Ask your teacher in chat.</p><button class="btn alt" data-act="chat">💬 Open chat</button></div></div>
  <div class="grid"><div class="card"><h3>Today’s classes</h3><div style="margin-top:10px">${today.map(v=>`<div class="row"><span>${V.ttc(v)}</span></div>`).join("")||"<span class='muted'>No classes scheduled today.</span>"}</div></div>
  <div class="card"><h3>Latest news</h3>${DB.ann.slice(0,3).map(a=>`<div class="row"><span>${a.hot?"📌 ":""}${esc(a.title)}</span></div>`).join("")||"<span class='muted'>Nothing yet.</span>"}</div></div>`},
 tstudents(){const e=ui.edit&&DB.students.find(s=>s.id===ui.edit),c=ui.cred;
  const fld=(s)=>`<label class="f">Name<input name="name" required value="${esc(s&&s.name)}"></label><label class="f">Class / section<input name="cls" required value="${esc(s&&s.cls)}"></label><label class="f">Email<input name="email" type="email" value="${esc(s&&s.email)}"></label><label class="f">Phone<input name="phone" value="${esc(s&&s.phone)}"></label>`;
  return `<h2>Students</h2><p class="muted">Only teachers can add or edit students. Each student gets a unique 8-digit ID and a password.</p>
  ${c?`<div class="card cred"><b>New login created</b><div>Name: ${esc(c.name)} · ID: <b>${c.id}</b> · Password: <b>${esc(c.pw)}</b></div></div>`:""}
  <div class="card" style="margin-top:14px"><h3>${e?"Edit student":"Add a student"}</h3><form class="f2" data-f="${e?"editstu":"addstu"}">${e?`<input type="hidden" name="id" value="${e.id}">`:""}${fld(e)}<button class="btn alt">${e?"Save changes":"Add student"}</button>${e?`<button type="button" class="btn" data-act="canceledit">Cancel</button>`:""}</form></div>
  <div style="display:flex;justify-content:space-between;align-items:center;margin:22px 0 8px"><h3>All student logins (${DB.students.length})</h3><button class="btn sm" data-act="copy">Copy all logins</button></div>
  <div class="card scroll"><table><tr><th>Name</th><th>User ID</th><th>Password</th><th>Class</th><th>Contact</th><th></th></tr>${DB.students.map(s=>`<tr><td>${av(s.name)}${esc(s.name)}</td><td><b>${s.id}</b></td><td>${esc(s.pw)}</td><td>${esc(s.cls)}</td><td>${esc(s.email||s.phone||"-")}</td><td><button class="btn sm" data-act="edit" data-v="${s.id}">Edit</button> <button class="btn sm" data-act="reset" data-v="${s.id}">New password</button> <button class="btn sm" data-act="delstu" data-v="${s.id}">Remove</button></td></tr>`).join("")||`<tr><td colspan="6">No students yet. Add the first one above.</td></tr>`}</table></div>`},
 tsubjects(){const os=ownSubs(),sent=DB.reqs.filter(r=>r.from===me.id);
  return `<h2>Subjects</h2><p class="muted">You can handle up to 3 subjects. Invite another teacher to share a subject. They can mark attendance and marks only after they accept.</p>
  <div class="grid"><div class="card"><h3>Add a subject</h3><form class="f2" data-f="addsub"><label class="f">Subject name<input name="name" required></label><button class="btn alt">Add subject</button></form></div>
  <div class="card"><h3>Invite a teacher</h3><form class="f2" data-f="invite"><label class="f">Subject<select name="sub">${opts(os)}</select></label><label class="f">Teacher username<input name="to" required></label><button class="btn alt">Send request</button></form></div></div>
  <h3>Your subjects</h3><div class="grid">${mySubs().map(s=>`<div class="card">${chip(s)}<div class="muted" style="margin-top:8px">Owner: ${esc(tn(s.owner))}</div><div class="muted">Co-teachers: ${s.co.map(tn).join(", ")||"none"}</div></div>`).join("")||`<div class="muted">No subjects yet.</div>`}</div>
  <h3>Requests you sent</h3>${sent.map(r=>`<div class="row"><span>${esc(DB.subjects.find(s=>s.id===r.sub).name)} → ${esc(tn(r.to))} (${esc(r.to)})</span><span class="chip" style="--c:${r.st==="accepted"?"#2f8f5b":r.st==="declined"?"#c2412d":"#f0a81c"}">${r.st}</span></div>`).join("")||`<div class="muted">None yet.</div>`}`},
 treqs(){const inc=DB.reqs.filter(r=>r.to===me.id&&r.st==="pending");
  return `<h2>Requests</h2><p class="muted">Accept to become a subject teacher and update that subject’s marks and attendance.</p>${inc.map(r=>`<div class="card row"><span><b>${esc(tn(r.from))}</b> wants you to teach ${chip(DB.subjects.find(s=>s.id===r.sub))}</span><span><button class="btn alt sm" data-act="acc" data-v="${r.id}">Accept</button> <button class="btn sm" data-act="dec" data-v="${r.id}">Decline</button></span></div>`).join("")||`<div class="card muted">No pending requests.</div>`}`},
 tatt(){const s=curSub();if(!s)return `<h2>Attendance</h2><div class="card">Add a subject first.</div>`;
  return `<h2>Attendance</h2><div class="card"><label class="f">Subject<select data-sel="sub">${opts(mySubs(),s.id)}</select></label><div style="margin-top:10px">${DB.students.map(st=>{const a=(DB.att[s.id]||{})[st.id],v=ui.am[st.id]!==false;return `<div class="row"><span>${av(st.name)}${esc(st.name)} <span class="muted">${pct(a)}%</span></span><span class="seg"><button class="p ${v?"on":""}" data-act="tg" data-s="${st.id}" data-v="1">Present</button><button class="a ${v?"":"on"}" data-act="tg" data-s="${st.id}" data-v="0">Absent</button></span></div>`}).join("")||"<div class='muted'>No students yet.</div>"}</div><button class="btn alt" style="margin-top:12px" data-act="saveatt">Save attendance for ${esc(s.name)}</button></div>`},
 tmarks(){const s=curSub();if(!s)return `<h2>Marks</h2><div class="card">Add a subject first.</div>`;const ms=DB.marks.filter(m=>m.sub===s.id),tests=[...new Set(ms.map(m=>m.title))];
  return `<h2>Marks</h2><div class="card"><form data-f="marks"><div class="f2"><label class="f">Subject<select name="sub" data-sel="sub">${opts(mySubs(),s.id)}</select></label><label class="f">Test name<input name="title" required placeholder="Unit test 2"></label><label class="f">Out of<input name="max" type="number" min="1" value="20" required></label></div>${DB.students.map(st=>`<div class="row"><span>${av(st.name)}${esc(st.name)}</span><input name="m_${st.id}" type="number" min="0" step="0.5" style="width:90px"></div>`).join("")}<button class="btn alt" style="margin-top:12px">Save marks</button></form></div>
  <h3 style="margin-top:20px">${esc(s.name)} results</h3><div class="card scroll"><table><tr><th>Student</th>${tests.map(t=>`<th>${esc(t)}</th>`).join("")}</tr>${DB.students.map(st=>`<tr><td>${esc(st.name)}</td>${tests.map(t=>{const m=ms.find(x=>x.stu===st.id&&x.title===t);return `<td>${m?m.score+"/"+m.max:"-"}</td>`}).join("")}</tr>`).join("")}</table></div>`},
 satt(){return `<h2>Attendance</h2><div class="grid">${DB.subjects.map(s=>{const a=(DB.att[s.id]||{})[me.id],p=pct(a);return `<div class="card">${chip(s)}<div class="big">${p}%</div>${bar(p)}<div class="muted">${a?a.p+" of "+a.t+" classes":"No classes yet"} · ${esc(tn(s.owner))}${p<75&&a?" · below 75%":""}</div></div>`}).join("")}</div>`},
 smarks(){return `<h2>Marks</h2><div class="grid">${DB.subjects.map(s=>{const m=DB.marks.filter(x=>x.sub===s.id&&x.stu===me.id);return `<div class="card">${chip(s)}${m.map(x=>`<div style="margin-top:8px"><b>${esc(x.title)}</b> ${x.score}/${x.max}${bar(Math.round(x.score/x.max*100))}</div>`).join("")||`<p class="muted">No marks yet.</p>`}</div>`}).join("")}</div>`},
 tnotes(){return `<h2>Notes</h2>${mySubs().length?`<div class="card"><form class="f2" data-f="note"><label class="f">Subject<select name="sub">${opts(mySubs())}</select></label><label class="f">Title<input name="title" required></label><label class="f">File or image (max 600 KB)<input name="file" type="file"></label><label class="f">Message<input name="text"></label><button class="btn alt">Share note</button></form></div>`:`<div class="card">Add a subject to share notes.</div>`}${V.list()}`},
 ttc(v){return v==="break"?"☕ Break":v?((DB.subjects.find(s=>s.id===v)||{}).name||"-"):"-"},
 ttab(ed){const D=["Mon","Tue","Wed","Thu","Fri"],S=["9:00","10:00","11:15","12:15","2:00"];return `<div class="card scroll"><table><tr><th>Day</th>${S.map(x=>`<th>${x}</th>`).join("")}</tr>${D.map((d,i)=>`<tr><th>${d}</th>${S.map((x,j)=>{const k=i+"-"+j,v=DB.tt[k]||"";return `<td>${ed?`<select data-tt="${k}"><option value="">Free</option><option value="break"${v==="break"?" selected":""}>Break</option>${opts(DB.subjects,v)}</select>`:V.ttc(v)}</td>`}).join("")}</tr>`).join("")}</table></div>`},
 ttt(){return `<h2>Timetable</h2><p class="muted">Pick a subject for each slot. Students see changes right away.</p>`+V.ttab(1)},
 stt(){return `<h2>Timetable</h2>`+V.ttab(0)},
 annl(){return DB.ann.map(a=>`<div class="card" style="margin:12px 0"><h3>${a.hot?"📌 ":""}${esc(a.title)}</h3><div class="muted">${esc(tn(a.by))} · ${new Date(a.ts).toLocaleDateString("en-IN")}</div><p>${esc(a.text)}</p>${me.role==="teacher"?`<button class="btn sm" data-act="delann" data-v="${a.id}">Delete</button>`:""}</div>`).join("")||`<div class="card muted">No news yet.</div>`},
 tann(){return `<h2>News</h2><div class="card"><form class="f2" data-f="ann"><label class="f">Headline<input name="title" required></label><label class="f">Message<input name="text" required></label><label class="f"><span><input type="checkbox" name="hot" style="width:auto"> Important</span></label><button class="btn alt">Post</button></form></div>`+V.annl()},
 sann(){return `<h2>News</h2>`+V.annl()},
 snotes(){return `<h2>Notes</h2>${V.list()}`},
 list(){return `<div class="grid">${DB.notes.map(n=>{const s=DB.subjects.find(x=>x.id===n.sub);return `<div class="card note">${s?chip(s):""}<h3 style="margin-top:8px">${esc(n.title)}</h3><div class="muted">${esc(tn(n.by))} · ${new Date(n.ts).toLocaleDateString("en-IN")}</div><p>${esc(n.text)}</p>${fileHtml(n.file)}${me.role==="teacher"&&canEdit(n.sub)?`<div style="margin-top:10px"><button class="btn sm" data-act="delnote" data-v="${n.id}">Delete note</button></div>`:""}</div>`}).join("")||`<div class="card muted">No notes yet.</div>`}</div>`}
};

function peers(){const L=me.role==="student"?DB.teachers.map(t=>({id:t.id,name:t.name})):DB.students.map(s=>({id:s.id,name:s.name}));
 const last=id=>DB.msgs.reduce((m,x)=>(x.from===id||x.to===id)&&(x.from===me.id||x.to===me.id)?Math.max(m,x.ts):m,0);return L.sort((a,b)=>last(b.id)-last(a.id))}
function chatView(){let h=`<button id="fab" data-act="chat" aria-label="Open chat">💬</button>`;if(!ui.open)return h;
 const P=peers();if(!ui.peer||!P.find(p=>p.id===ui.peer))ui.peer=P[0]&&P[0].id;
 const th=DB.msgs.filter(m=>(m.from===me.id&&m.to===ui.peer)||(m.from===ui.peer&&m.to===me.id));
 return h+`<aside id="dr" aria-label="Chat"><div class="hd"><h3>💬 Chat</h3><button class="btn sm" data-act="chat">Close</button></div>
 <div class="peers">${P.map(p=>`<button data-act="peer" data-v="${p.id}" aria-current="${p.id===ui.peer}">${av(p.name)}${esc(p.name)}</button>`).join("")||"<span class='muted'>No one to chat with yet.</span>"}</div>
 <div id="thr">${th.map(m=>`<div class="msg ${m.from===me.id?"me":""}">${esc(m.text)}${fileHtml(m.file)}<small>${new Date(m.ts).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})}</small></div>`).join("")||`<div class="muted" style="margin:auto;text-align:center">Say hello 👋<br>Ask a doubt or share a file.</div>`}</div>
 ${ui.emoji?`<div class="emo">${EMO.map(e=>`<button data-act="ins" data-v="${e}">${e}</button>`).join("")}</div>`:""}
 <form class="comp" data-f="send"><button type="button" data-act="emoji" aria-label="Emoji">😊</button><label aria-label="Attach file">📎<input id="cfile" type="file" hidden></label><input id="cin" type="text" placeholder="Type a message" autocomplete="off"><button class="btn alt">Send</button></form></aside>`}

function render(){$("app").innerHTML=me?shell():authView();$("chat").innerHTML=me?chatView():"";const t=$("thr");if(t)t.scrollTop=t.scrollHeight;const c=$("cin");if(c)c.value=ui.draft}
function sendMsg(text,file){if(!ui.peer||(!text&&!file))return;DB.msgs.push({id:Date.now()+rid(3,AL),from:me.id,to:ui.peer,text:text||"",file:file||null,ts:Date.now()});ui.draft="";save();render()}
function canEdit(sid){return mySubs().some(s=>s.id===sid)}

document.addEventListener("input",e=>{if(e.target.id==="cin")ui.draft=e.target.value});
document.addEventListener("change",e=>{const t=e.target;
 if(t.id==="cfile"){rd(t.files[0]).then(f=>{if(f)sendMsg(ui.draft,f)})}
 else if(t.dataset.sel){ui.sub=t.value;ui.am={};render()}
 else if(t.dataset.tt){DB.tt[t.dataset.tt]=t.value;save();toast("Timetable updated")}});
document.addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(!b)return;const a=b.dataset.act,v=b.dataset.v;
 if(a==="mode"){auth={mode:v,pend:null,err:""}}
 else if(a==="tab"){tab=v;ui.edit=null;ui.am={}}
 else if(a==="logout"){me=null;ui.open=false;ui.cred=null;auth={mode:"student",pend:null,err:""}}
 else if(a==="resend"){api("/api/send-code",{email:auth.pend.email,name:auth.pend.name,user:auth.pend.id}).then(r=>{if(r.ok){auth.pend.token=r.token;toast("A new code was sent")}else auth.err=r.error;render()});return}
 else if(a==="chat"){ui.open=!ui.open}
 else if(a==="peer"){ui.peer=v}
 else if(a==="emoji"){ui.emoji=!ui.emoji}
 else if(a==="ins"){ui.draft+=v}
 else if(a==="edit"){ui.edit=v;ui.cred=null}
 else if(a==="canceledit"){ui.edit=null}
 else if(a==="reset"){const s=DB.students.find(x=>x.id===v);s.pw=rid(8,AL);ui.cred=s;save()}
 else if(a==="copy"){const txt=DB.students.map(s=>s.name+"\t"+s.id+"\t"+s.pw).join("\n");try{navigator.clipboard.writeText(txt).then(()=>toast("Logins copied"),()=>toast("Select the table and copy it"))}catch(x){toast("Select the table and copy it")}return}
 else if(a==="tg"){ui.am[b.dataset.s]=v==="1"}
 else if(a==="saveatt"){const s=curSub();if(!s||!canEdit(s.id))return;DB.att[s.id]=DB.att[s.id]||{};DB.students.forEach(st=>{const x=DB.att[s.id][st.id]=DB.att[s.id][st.id]||{p:0,t:0};x.t++;if(ui.am[st.id]!==false)x.p++});ui.am={};save();toast("Attendance saved for "+s.name)}
 else if(a==="delstu"){DB.students=DB.students.filter(s=>s.id!==v);DB.marks=DB.marks.filter(m=>m.stu!==v);Object.values(DB.att).forEach(o=>delete o[v]);DB.msgs=DB.msgs.filter(m=>m.from!==v&&m.to!==v);save();toast("Student removed")}
 else if(a==="delann"){DB.ann=DB.ann.filter(x=>x.id!==v);save()}
 else if(a==="delnote"){const n=DB.notes.find(x=>x.id===v);if(n&&canEdit(n.sub)){DB.notes=DB.notes.filter(x=>x.id!==v);save()}}
 else if(a==="acc"||a==="dec"){const r=DB.reqs.find(x=>x.id===v);if(a==="acc"){if(mySubs().length>=3){toast("You already handle 3 subjects");return}DB.subjects.find(s=>s.id===r.sub).co.push(me.id);r.st="accepted";toast("You now teach this subject")}else{r.st="declined"}save()}
 render()});

document.addEventListener("submit",e=>{e.preventDefault();const f=e.target,k=f.dataset.f,d=new FormData(f);
 if(k==="send"){sendMsg(ui.draft.trim());return}
 if(k==="login"){const id=d.get("id").trim().toLowerCase(),pw=d.get("pw");
  if(auth.mode==="student"){const s=DB.students.find(x=>x.id===id&&x.pw===pw);if(s)me={role:"student",id:s.id}}
  else{const t=DB.teachers.find(x=>x.id===id&&x.pw&&x.pw===pw);if(t)me={role:"teacher",id:t.id};else{api("/api/login",{id,pw}).then(r=>{if(r.ok){if(!DB.teachers.some(x=>x.id===r.id))DB.teachers.push({id:r.id,name:r.name,email:r.email,pw:""});save();me={role:"teacher",id:r.id};tab="home";ui.peer=null}else auth.err="ID or password is incorrect. Check the details and try again.";render()});return}}
  if(me){tab="home";ui.peer=null}else auth.err="ID or password is incorrect. Check the details and try again."}
 else if(k==="code"){const u=d.get("user").trim().toLowerCase();
  if(!/[a-z]/.test(u))auth.err="Username needs at least one letter.";
  else if(DB.teachers.some(t=>t.id===u))auth.err="That username is taken. Choose another.";
  else{auth.err="";const p={name:d.get("name").trim(),id:u,email:d.get("email").trim(),pw:d.get("pw")};api("/api/send-code",{email:p.email,name:p.name,user:u}).then(r=>{if(r.ok){p.token=r.token;auth.pend=p;toast("Code sent to "+p.email)}else auth.err=r.error;render()});return}}
 else if(k==="verify"){const p=auth.pend;api("/api/verify-code",{email:p.email,code:d.get("code").trim(),token:p.token,name:p.name,user:p.id,pw:p.pw}).then(r=>{if(r.ok){DB.teachers.push({id:p.id,name:p.name,email:p.email,pw:""});save();me={role:"teacher",id:p.id};tab="home";auth={mode:"student",pend:null,err:""};toast("Email verified. Welcome!")}else auth.err=r.error||"That code is not correct.";render()});return}
 else if(k==="addstu"){const s={id:newSid(),pw:rid(8,AL),name:d.get("name").trim(),cls:d.get("cls").trim(),email:d.get("email"),phone:d.get("phone")};DB.students.push(s);ui.cred=s;save()}
 else if(k==="editstu"){const s=DB.students.find(x=>x.id===d.get("id"));["name","cls","email","phone"].forEach(n=>s[n]=d.get(n));ui.edit=null;ui.cred=null;save();toast("Student updated")}
 else if(k==="addsub"){if(mySubs().length>=3){toast("You can handle up to 3 subjects");return}DB.subjects.push({id:"s"+Date.now(),name:d.get("name").trim(),owner:me.id,co:[]});save();toast("Subject added")}
 else if(k==="invite"){const to=d.get("to").trim().toLowerCase(),sub=d.get("sub");
  if(!sub)toast("Add a subject first");else if(to===me.id||!DB.teachers.some(t=>t.id===to))toast("No other teacher has that username");
  else if(DB.subjects.find(s=>s.id===sub).co.includes(to)||DB.reqs.some(r=>r.sub===sub&&r.to===to&&r.st==="pending"))toast("Already invited or teaching");
  else{DB.reqs.push({id:"r"+Date.now(),from:me.id,to,sub,st:"pending"});save();toast("Request sent to "+tn(to))}}
 else if(k==="marks"){const sub=d.get("sub");if(!canEdit(sub)){toast("You do not teach this subject");return}let n=0;DB.students.forEach(s=>{const v=d.get("m_"+s.id);if(v!==""&&v!==null){DB.marks.push({sub,stu:s.id,title:d.get("title").trim(),score:+v,max:+d.get("max")});n++}});save();toast(n+" marks saved")}
 else if(k==="ann"){DB.ann.unshift({id:"a"+Date.now(),title:d.get("title").trim(),text:d.get("text"),by:me.id,ts:Date.now(),hot:!!d.get("hot")});save();toast("Posted")}
 else if(k==="note"){const sub=d.get("sub");if(!canEdit(sub))return;rd(d.get("file")).then(fl=>{if(fl===false)return;DB.notes.unshift({id:"n"+Date.now(),sub,title:d.get("title").trim(),text:d.get("text"),file:fl,by:me.id,ts:Date.now()});save();toast("Note shared");render()});return}
 render()});
render();