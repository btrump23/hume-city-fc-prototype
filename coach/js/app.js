/* Coach dashboard UI — prototype only, works from file:// */
(function () {
  var db = HCFC.load();
  var state = { tab: "roster", q: "", tracking: "all", medFlagged: false, toast: "", modal: null, taskSetId: null, assessView: "grid", assessPeriodId: null, assessPlayerId: null };
  var TABS = [["roster","Player List"],["tracking","Tracking"],["duties","Parents Roles"],["campaign","Season Campaign"],["training","Training Plan"],["assessment","Assessment"],["fitness","Fitness"],["tasks","Tasks"],["medical","Medical"],["fees","Fees & Uniform"],["matches","Matches"],["fixtures","Fixtures"],["sessions","Sessions"],["equipment","Equipment"],["comms","Comms"],["reports","Reports"],["settings","Settings"]];

  function crestSrc(){ return window.HCFC_CREST || "../assets/crest.svg"; }
  function tteSrc(){ return window.HCFC_TTE_LOGO || "../assets/tte-mark.png"; }
  function builtBy(mod){
    return '<a class="built-by'+(mod?" "+mod:"")+'" href="https://trump.tech" target="_blank" rel="noopener" title="Trump Technology &amp; Engineering, trump.tech"><img src="'+tteSrc()+'" width="36" height="20" alt="Trump Technology &amp; Engineering mark"><span><span class="built-by-label">Built by</span><span class="built-by-name">Trump Technology &amp; Engineering</span></span></a>';
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }
  function persist(){ HCFC.save(db); }
  function teamId(){ return db.currentTeamId || (db.teams[0] && db.teams[0].id); }
  function team(){ return db.teams.filter(function(t){ return t.id === teamId(); })[0] || db.teams[0]; }
  function teamPlayers(){ return db.players.filter(function(p){ return p.teamId === teamId(); }); }
  function playerById(id){ return db.players.filter(function(p){ return p.id === id; })[0]; }
  function todayISO(){ var d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
  function fmtDate(iso){ if(!iso) return "—"; var p=String(iso).split("-"); return p.length===3 ? p[2]+"/"+p[1]+"/"+p[0] : esc(iso); }
  function daysBetween(iso){ if(!iso) return null; var a=new Date(iso+"T00:00:00"); var b=new Date(); b=new Date(b.getFullYear(),b.getMonth(),b.getDate()); return Math.round((b-a)/86400000); }
  function toast(msg){ state.toast=msg; render(); setTimeout(function(){ if(state.toast===msg){ state.toast=""; render(); } }, 2800); }
  function closeModal(){ state.modal=null; render(); }

  function td(){
    return (db.settings && db.settings.technicalDirector) || { name:"Ozzi", role:"Technical Director", email:"td@humecityfc.com" };
  }
  function tdLabel(){ var x=td(); return x.name+" ("+x.role+")"; }
  function coachAvatar(id,size){ var m={"coach-ozzi":"ozzi","coach-selena":"selena","coach-david":"david"}[id]; size=size||32; return m?'<img class="coach-avatar" src="../assets/coaches/'+m+'.jpg" width="'+size+'" height="'+size+'" alt="">':""; }
  function clubCoaches(){ return (db.settings && db.settings.coaches) || []; }
  function policiesNote(){ return (db.settings && db.settings.policiesNote) || "Club policies are on the club’s Team App, under the Documents tab."; }
  function clubBar(){
    return '<div class="note club-bar">Concerns or feedback: <a href="mailto:'+esc(td().email)+'">'+esc(tdLabel())+'</a> · '+esc(td().email)+' · '+esc(policiesNote())+'</div>';
  }
  function pageHead(title, sub, actions){ return '<div class="page-head"><div><p class="kicker">'+esc(team().name)+'</p><h1>'+title+'</h1><p class="help">'+(sub||"")+'</p></div><div class="toolbar">'+(actions||"")+'</div></div>'; }
  function stat(v,l){ return '<div class="stat"><b>'+esc(v)+'</b><span>'+esc(l)+'</span></div>'; }
  function opt(v,l,cur){ return '<option value="'+v+'"'+(cur===v?" selected":"")+'>'+l+'</option>'; }

  function attendanceFor(playerId){
    var pidTeam=(playerById(playerId)||{}).teamId;
    var sessions=db.sessions.filter(function(s){ return s.teamId===pidTeam; });
    var present=0,total=0;
    sessions.forEach(function(s){
      var row=db.attendance.filter(function(a){ return a.sessionId===s.id && a.playerId===playerId; })[0];
      if(row){ total++; if(row.present) present++; }
    });
    return { present:present, total:total, pct: total? Math.round(present/total*100):0 };
  }
  function lastContact(playerId){
    var rows=db.comms.filter(function(c){ return c.playerId===playerId; }).sort(function(a,b){ return a.date<b.date?1:-1; });
    return rows[0]||null;
  }
  function assessment(playerId, periodId, metricId){
    return db.assessments.filter(function(a){ return a.playerId===playerId && a.periodId===periodId && a.metricId===metricId; })[0];
  }
  function changeInfo(prev, curr, lowerIsBetter){
    if(prev==null||curr==null||prev===""||curr===""||Number(prev)===0) return null;
    if(isNaN(Number(prev))||isNaN(Number(curr))) return null;
    var p=Number(prev), c=Number(curr);
    var pct=((c-p)/Math.abs(p))*100;
    var improved=lowerIsBetter ? c<p : c>p;
    return { pct:Math.round(pct*10)/10, improved:improved, same:c===p };
  }
  function sparkline(playerId, metric){
    var vals=db.periods.map(function(p){ var a=assessment(playerId,p.id,metric.id); return a&&a.value!==""&&a.value!=null?Number(a.value):null; });
    var nums=vals.filter(function(v){ return v!=null && !isNaN(v); });
    if(nums.length<2) return '<span class="help">Not enough data</span>';
    var min=Math.min.apply(null,nums), max=Math.max.apply(null,nums), w=120, h=32, pad=3, pts=[];
    vals.forEach(function(v,i){
      if(v==null||isNaN(v)) return;
      var x=pad+(i/Math.max(vals.length-1,1))*(w-pad*2);
      var y=max===min?h/2:pad+(1-(v-min)/(max-min))*(h-pad*2);
      pts.push(x.toFixed(1)+","+y.toFixed(1));
    });
    var last=changeInfo(nums[0], nums[nums.length-1], metric.lowerIsBetter);
    var color=!last||last.same?"#5A5052":(last.improved?"#0F7B3A":"#B42318");
    return '<svg class="spark" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" aria-hidden="true"><polyline fill="none" stroke="'+color+'" stroke-width="2" points="'+pts.join(" ")+'"/></svg>';
  }
  function download(filename, text, mime){
    var blob=new Blob([text],{type:mime||"text/plain"});
    var a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=filename;
    document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },400);
  }
  function parseCSV(text){
    var rows=[], row=[], cur="", i, inQ=false;
    text=text.replace(/\r\n/g,"\n").replace(/\r/g,"\n");
    for(i=0;i<text.length;i++){
      var ch=text[i];
      if(inQ){ if(ch==='"'){ if(text[i+1]==='"'){ cur+='"'; i++; } else inQ=false; } else cur+=ch; }
      else if(ch==='"') inQ=true;
      else if(ch===","){ row.push(cur); cur=""; }
      else if(ch==="\n"){ row.push(cur); rows.push(row); row=[]; cur=""; }
      else cur+=ch;
    }
    if(cur.length||row.length){ row.push(cur); rows.push(row); }
    return rows.filter(function(r){ return r.some(function(c){ return String(c).trim()!==""; }); });
  }
  function toCSV(rows){
    return rows.map(function(r){ return r.map(function(c){ c=String(c==null?"":c); return /[",\n]/.test(c)?'"'+c.replace(/"/g,'""')+'"':c; }).join(","); }).join("\n");
  }

  function shell(inner){
    applyCoachScope();
    var t=team();
    var follow=db.medical.filter(function(m){ var p=playerById(m.playerId); return p&&p.teamId===teamId()&&m.needsFollowUp&&m.status!=="Cleared"; }).length;
    var coach=currentCoach();
    var teamLocked=coach && !coach.canViewAll && !!coach.teamId;
    var coachOpts=clubCoaches().map(function(c){ return '<option value="'+esc(c.id)+'"'+(c.id===coach.id?" selected":"")+'>'+esc(c.name)+(c.role?" — "+esc(c.role):"")+"</option>"; }).join("");
    var opts=db.teams.map(function(x){ return '<option value="'+esc(x.id)+'"'+(x.id===teamId()?" selected":"")+'>'+esc(x.name)+'</option>'; }).join("");
    var tabs=tabList().map(function(pair){
      var extra=pair[0]==="medical"&&follow?' <span class="badge badge-bad">'+follow+'</span>':"";
      return '<button type="button" data-act="tab" data-tab="'+pair[0]+'"'+(state.tab===pair[0]?' class="is-active" aria-current="page"':"")+'>'+pair[1]+extra+'</button>'+(pair[0]==="fees"?'<span class="tab-break" aria-hidden="true"></span>':"");
    }).join("");
    return '<div class="app-shell">'+
      '<div class="draft-banner"><strong>Temporary prototype — sample data.</strong> Do not enter real player or medical details. No sign-in is required. <a href="../index.html">Prototype hub</a>'+(HCFC.storageAvailable&&HCFC.storageAvailable()?'':' <strong>This browser could not save data, so the sample set is in memory only for this session.</strong>')+'</div>'+
      '<header class="coach-top"><div class="wrap-wide"><div class="coach-top-inner">'+
      '<a class="brand" href="../index.html"><img src="'+crestSrc()+'" width="36" height="44" alt="Placeholder crest"><span><span class="brand-name">Coach Dashboard</span><span class="brand-tag">Placeholder crest · '+esc(t.name)+'</span></span></a>'+
      '<div class="header-switches">'+'<a class="btn btn-small home-link" href="../index.html">&larr; Back to Home</a>'+
      coachAvatar(coach.id,40)+'<label class="team-switch">Signed in as coach <select id="coach-switch">'+coachOpts+'</select></label>'+
      '<label class="team-switch">Team <select id="team-switch"'+(teamLocked?" disabled":"")+'>'+opts+'</select></label>'+
      (daveUnlocked()&&isDaveArea()?'<button type="button" class="btn btn-outline btn-small" data-act="dave-logout">Log out</button>':'')+
      builtBy("built-by--header")+
      '</div>'+
      '</div><p class="help scope-note">Prototype scoping only — this is not a real login. A named coach sees only their own team. Ozzi (Technical Director) can view every team.</p>'+
      '<nav class="tabbar" aria-label="Coach sections">'+tabs+'</nav></div></header>'+
      '<main class="coach-main" id="main"><div class="wrap-wide">'+clubBar()+todoPanel()+inner+'</div></main>'+
      '<footer class="coach-foot"><div class="wrap-wide">'+builtBy("")+'</div></footer>'+
      (state.toast?'<div class="draft-banner" role="status">'+esc(state.toast)+'</div>':"")+
      (state.modal?'<div class="modal-back" data-act="backdrop"><div class="modal" role="dialog" aria-modal="true">'+state.modal+'</div></div>':"")+
      '</div>';
  }


  var DAVE_SESS = "hcfc-dave-vault-v1";
  var DAVE_TEAM = "t-u14g";
  var DAVE_COACH = "coach-david";

  function isDaveArea(){
    var c=currentCoach();
    return teamId()===DAVE_TEAM || (c && c.id===DAVE_COACH);
  }
  function daveUnlocked(){ return !!(window.HCFC_DAVE_U12 && window.HCFC_DAVE_U12.players); }
  function daveData(){ return daveUnlocked() ? window.HCFC_DAVE_U12 : null; }
  function isDaveTeam(){ return teamId()===DAVE_TEAM && daveUnlocked(); }

  function b64ToBytes(b64){
    var bin=atob(b64), out=new Uint8Array(bin.length), i;
    for(i=0;i<bin.length;i++) out[i]=bin.charCodeAt(i);
    return out;
  }
  function sha256hex(str){
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(str)).then(function(buf){
      return Array.from(new Uint8Array(buf)).map(function(b){ return b.toString(16).padStart(2,"0"); }).join("");
    });
  }
  function decryptDaveVault(user, pass){
    var v=window.HCFC_DAVE_VAULT;
    if(!v) return Promise.reject(new Error("missing-vault"));
    if(!window.crypto || !crypto.subtle) return Promise.reject(new Error("secure-context"));
    var enc=new TextEncoder();
    return sha256hex(user).then(function(uh){
      if(v.userHash && uh!==v.userHash) return Promise.reject(new Error("bad"));
      return crypto.subtle.importKey("raw", enc.encode(user+"\n"+pass), "PBKDF2", false, ["deriveKey"]);
    }).then(function(material){
      return crypto.subtle.deriveKey(
        {name:"PBKDF2", salt:b64ToBytes(v.salt), iterations:v.iter, hash:"SHA-256"},
        material, {name:"AES-GCM", length:256}, false, ["decrypt"]
      );
    }).then(function(key){
      return crypto.subtle.decrypt({name:"AES-GCM", iv:b64ToBytes(v.iv)}, key, b64ToBytes(v.ct));
    }).then(function(pt){
      return JSON.parse(new TextDecoder().decode(pt));
    });
  }
  /* Fingerprint of the encrypted vault file that is live right now. A saved login copy in
     sessionStorage is only reused if it was made from this exact vault, so any vault update
     makes older saved copies be dropped and the user logs in again to decrypt the latest data. */
  function vaultFingerprint(){
    var v=window.HCFC_DAVE_VAULT, s=v&&v.ct?String(v.ct):"";
    var h1=0x811c9dc5, h2=0x01000193 ^ s.length;
    for(var i=0;i<s.length;i++){
      var c=s.charCodeAt(i);
      h1=Math.imul(h1 ^ c, 0x01000193)>>>0;
      h2=Math.imul(h2 ^ c, 0x5bd1e995)>>>0;
    }
    return "vf1-"+h1.toString(16)+"-"+h2.toString(16)+"-"+s.length;
  }
  function applyUnlockedDave(payload){
    try{ var saved=Object.assign({}, payload, {vaultFp: vaultFingerprint()}); sessionStorage.setItem(DAVE_SESS, JSON.stringify(saved)); }catch(e){}
    applyDaveEdits(payload);
    window.HCFC_DAVE_U12 = payload;
    if(typeof HCFC.applyDaveU12==="function") HCFC.applyDaveU12(db);
    state.daveError="";
  }
  function lockDave(){
    window.HCFC_DAVE_U12 = null;
    try{ sessionStorage.removeItem(DAVE_SESS); }catch(e){}
    if(typeof HCFC.stripDaveU12==="function"){
      var stripped=HCFC.stripDaveU12(db);
      Object.keys(stripped).forEach(function(k){ db[k]=stripped[k]; });
    } else {
      db.players=(db.players||[]).filter(function(p){ return p.teamId!==DAVE_TEAM; });
    }
    persist();
  }
  function restoreDaveSession(){
    try{
      var raw=sessionStorage.getItem(DAVE_SESS);
      if(!raw) return;
      var payload=JSON.parse(HCFC.migrateRaw(raw));
      if(payload && payload.vaultFp!==vaultFingerprint()){
        sessionStorage.removeItem(DAVE_SESS);
        return;
      }
      if(payload && payload.players) applyUnlockedDave(payload);
    }catch(e){}
  }
  function viewDaveLogin(){
    var coach=currentCoach();
    var teamLocked=coach && !coach.canViewAll && !!coach.teamId;
    var coachOpts=clubCoaches().map(function(c){ return '<option value="'+esc(c.id)+'"'+(c.id===((coach&&coach.id)||"")?" selected":"")+'>'+esc(c.name)+(c.role?" — "+esc(c.role):"")+"</option>"; }).join("");
    var opts=db.teams.map(function(x){ return '<option value="'+esc(x.id)+'"'+(x.id===teamId()?" selected":"")+'>'+esc(x.name)+'</option>'; }).join("");
    var err=state.daveError?'<p class="gate-error" role="alert">'+esc(state.daveError)+"</p>":"";
    var noCrypto=(!window.crypto||!crypto.subtle)?'<p class="gate-error" role="alert">Open this dashboard over http or https to unlock this area.</p>':"";
    return '<div class="app-shell dave-login">'+
      '<div class="draft-banner"><strong>Temporary prototype — protected area.</strong> <a href="../index.html">Prototype hub</a></div>'+
      '<header class="coach-top"><div class="wrap-wide"><div class="coach-top-inner">'+
      '<a class="brand" href="../index.html"><img src="'+crestSrc()+'" width="36" height="44" alt="Placeholder crest"><span><span class="brand-name">Coach Dashboard</span><span class="brand-tag">Under 14 Girls — locked</span></span></a>'+
      '<div class="header-switches">'+'<a class="btn btn-small home-link" href="../index.html">&larr; Back to Home</a>'+
      (coach?coachAvatar(coach.id,40):"")+'<label class="team-switch">Signed in as coach <select id="coach-switch">'+coachOpts+'</select></label>'+
      '<label class="team-switch">Team <select id="team-switch"'+(teamLocked?" disabled":"")+'>'+opts+'</select></label>'+
      builtBy("built-by--header")+
      '</div></div></div></header>'+
      '<main class="gate" id="main"><div class="gate-card">'+
      '<img class="gate-crest" src="'+crestSrc()+'" width="56" height="68" alt="Placeholder crest">'+
      '<p class="kicker">David Crisp</p>'+
      "<h1>Under 14 Girls</h1>"+
      '<p class="help">This coach area is locked. Enter the username and password to open the team book.</p>'+
      '<form id="dave-login-form" class="form gate-form" autocomplete="off">'+
      '<div class="field"><label for="dave-user">Username</label><input id="dave-user" name="user" type="text" required autofocus autocapitalize="none" autocorrect="off" spellcheck="false"></div>'+
      '<div class="field"><label for="dave-pass">Password</label><input id="dave-pass" name="pass" type="password" required></div>'+
      err+noCrypto+
      '<div class="toolbar"><button class="btn" type="submit">Log in</button></div>'+
      "</form>"+
      '<p class="help gate-note">The team book is stored encrypted in this demo and can only be read after a correct login. This is not a substitute for a real hosted login in production.</p>'+
      "</div></main>"+
      '<footer class="coach-foot"><div class="wrap-wide">'+builtBy("")+"</div></footer></div>";
  }
  function bindDaveLogin(){
    var form=document.getElementById("dave-login-form");
    if(!form) return;
    form.addEventListener("submit", function(e){
      e.preventDefault();
      var user=(document.getElementById("dave-user")||{}).value||"";
      var pass=(document.getElementById("dave-pass")||{}).value||"";
      var btn=form.querySelector('button[type="submit"]');
      if(btn){ btn.disabled=true; btn.textContent="Checking…"; }
      decryptDaveVault(user, pass).then(function(payload){
        applyUnlockedDave(payload);
        render();
      }).catch(function(err){
        state.daveError = (err && err.message==="secure-context")
          ? "Open this dashboard over http or https to unlock this area."
          : "That username or password is not right.";
        render();
      });
    });
  }


    function viewRoster(){
    if(isDaveTeam()) return viewDaveRosterExtra();
    var q=state.q.toLowerCase();
    var rows=teamPlayers().filter(function(p){
      return [p.name,p.email,p.guardian1.email,p.guardian1.name,(p.guardian2||{}).email].join(" ").toLowerCase().indexOf(q)!==-1;
    }).map(function(p){
      var lc=lastContact(p.id); var days=lc?daysBetween(lc.date):999; var stale=days>=30;
      var last=lc?fmtDate(lc.date)+" ("+days+"d)":"Never";
      return '<tr class="'+(stale?"stale":"")+'"><td><strong>'+esc(p.name)+'</strong><br><span class="help">'+esc(p.email)+'</span></td>'+
        '<td>'+esc(p.guardian1.name)+' · '+esc(p.guardian1.relationship)+'<br><span class="help">'+esc(p.guardian1.email)+' · '+esc(p.guardian1.phone)+'</span>'+
        (p.guardian2&&p.guardian2.name?'<br><span class="help">2nd: '+esc(p.guardian2.name)+' · '+esc(p.guardian2.email)+' · '+esc(p.guardian2.phone)+'</span>':'')+'</td>'+
        '<td>'+last+(stale?' <span class="badge badge-warn">30+ days</span>':'')+'</td>'+
        '<td><button class="btn btn-ghost btn-small" data-act="edit-player" data-id="'+p.id+'">Edit</button> '+
        '<button class="btn btn-ghost btn-small" data-act="delete-player" data-id="'+p.id+'">Delete</button></td></tr>';
    }).join("");
    return pageHead("Player List", teamPlayers().length+" sample players",
      '<button class="btn btn-small" data-act="add-player">Add player</button>'+
      '<button class="btn btn-outline btn-small" data-act="export-roster">Export CSV</button>'+
      '<label class="btn btn-outline btn-small">Import CSV<input type="file" accept=".csv,text/csv" hidden id="import-roster"></label>')+
      '<div class="filters"><input id="search" placeholder="Search name or email" value="'+esc(state.q)+'"></div>'+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Player &amp; email</th><th>Parent / guardian contacts</th><th>Last contacted</th><th></th></tr></thead><tbody>'+
      (rows||'<tr><td colspan="4">No players yet.</td></tr>')+'</tbody></table></div>'+
      '<p class="help">Families not contacted in 30+ days are highlighted. All names here are sample data.</p>'+
      (teamId()==="t-u14g"?'<p class="note">This roster stands in for David Crisp’s shared <strong>2026 Under 14 Girls</strong> spreadsheet. Every player and family name is invented. Names are invented; kit sizes and role counts follow the shared workbook.</p>':'');
  }

  function playerForm(p){
    p=p||{name:"",email:"",guardian1:{name:"",relationship:"Parent",email:"",phone:""},guardian2:{name:"",relationship:"",email:"",phone:""},feeStatus:"Unpaid",feeAmount:0,feeDate:"",uniformOrder:"Not ordered",uniformCollection:"Not collected",uniformSize:db.settings.uniformSizes[0]};
    var sizes=db.settings.uniformSizes.map(function(s){ return '<option'+(p.uniformSize===s?" selected":"")+'>'+esc(s)+'</option>'; }).join("");
    state.modal='<h2>'+(p.id?"Edit player":"Add player")+'</h2><form id="player-form" class="form" data-id="'+esc(p.id||"")+'"><div class="grid-2">'+
      '<div class="field"><label>Player name</label><input name="name" required value="'+esc(p.name)+'"></div>'+
      '<div class="field"><label>Player email</label><input name="email" type="email" required value="'+esc(p.email)+'"></div>'+
      '<div class="field"><label>Guardian 1 name</label><input name="g1name" value="'+esc(p.guardian1.name)+'"></div>'+
      '<div class="field"><label>Relationship</label><input name="g1rel" value="'+esc(p.guardian1.relationship)+'"></div>'+
      '<div class="field"><label>Guardian 1 email</label><input name="g1email" type="email" value="'+esc(p.guardian1.email)+'"></div>'+
      '<div class="field"><label>Guardian 1 phone</label><input name="g1phone" placeholder="0400 000 000" value="'+esc(p.guardian1.phone)+'"></div>'+
      '<div class="field"><label>Guardian 2 name</label><input name="g2name" value="'+esc((p.guardian2||{}).name||"")+'"></div>'+
      '<div class="field"><label>Guardian 2 relationship</label><input name="g2rel" value="'+esc((p.guardian2||{}).relationship||"")+'"></div>'+
      '<div class="field"><label>Guardian 2 email</label><input name="g2email" type="email" value="'+esc((p.guardian2||{}).email||"")+'"></div>'+
      '<div class="field"><label>Guardian 2 phone</label><input name="g2phone" value="'+esc((p.guardian2||{}).phone||"")+'"></div>'+
      '<div class="field"><label>Fee status</label><select name="feeStatus"><option>Unpaid</option><option>Part paid</option><option>Paid</option></select></div>'+
      '<div class="field"><label>Amount owing (A$)</label><input name="feeAmount" type="number" min="0" step="0.01" value="'+esc(p.feeAmount)+'"></div>'+
      '<div class="field"><label>Fee date</label><input name="feeDate" type="date" value="'+esc(p.feeDate)+'"></div>'+
      '<div class="field"><label>Uniform order</label><select name="uniformOrder"><option>Not ordered</option><option>Ordered</option><option>Arrived</option></select></div>'+
      '<div class="field"><label>Uniform collection</label><select name="uniformCollection"><option>Not collected</option><option>Collected</option></select></div>'+
      '<div class="field"><label>Uniform size</label><select name="uniformSize">'+sizes+'</select></div></div>'+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    var f=document.getElementById("player-form");
    f.feeStatus.value=p.feeStatus; f.uniformOrder.value=p.uniformOrder; f.uniformCollection.value=p.uniformCollection;
    f.addEventListener("submit", function(e){
      e.preventDefault();
      var d={ name:f.name.value,email:f.email.value,
        guardian1:{name:f.g1name.value,relationship:f.g1rel.value,email:f.g1email.value,phone:f.g1phone.value},
        guardian2:{name:f.g2name.value,relationship:f.g2rel.value,email:f.g2email.value,phone:f.g2phone.value},
        feeStatus:f.feeStatus.value,feeAmount:Number(f.feeAmount.value||0),feeDate:f.feeDate.value,
        uniformOrder:f.uniformOrder.value,uniformCollection:f.uniformCollection.value,uniformSize:f.uniformSize.value,teamId:teamId() };
      if(p.id){ var cur=playerById(p.id); Object.keys(d).forEach(function(k){ cur[k]=d[k]; }); }
      else { d.id=HCFC.uid("pl"); db.players.push(d); }
      persist(); closeModal(); toast("Player saved (sample / local only).");
    });
  }

  function viewTracking(){
    if(isDaveTeam()) return viewDaveTracking();
    var list=teamPlayers();
    var paid=list.filter(function(p){ return p.feeStatus==="Paid"; }).length;
    var awaitU=list.filter(function(p){ return p.uniformOrder==="Arrived" && p.uniformCollection!=="Collected"; }).length;
    var unpaid=list.filter(function(p){ return p.feeStatus==="Unpaid"; }).length;
    var part=list.filter(function(p){ return p.feeStatus==="Part paid"; }).length;
    var filtered=list.filter(function(p){
      if(state.tracking==="unpaid") return p.feeStatus!=="Paid";
      if(state.tracking==="uniform") return p.uniformCollection!=="Collected";
      if(state.tracking==="absent") return attendanceFor(p.id).pct<80;
      return true;
    });
    var sessions=db.sessions.filter(function(s){ return s.teamId===teamId(); }).sort(function(a,b){ return a.date<b.date?1:-1; });
    var sessHead=sessions.map(function(s){ return "<th>"+s.type.charAt(0)+" "+fmtDate(s.date)+"</th>"; }).join("");
    var rows=filtered.map(function(p){
      var att=attendanceFor(p.id);
      var marks=sessions.map(function(s){
        var row=db.attendance.filter(function(a){ return a.sessionId===s.id && a.playerId===p.id; })[0];
        var val=row&&row.present?"P":(row?"A":"");
        return '<td><select data-act="att" data-sid="'+s.id+'" data-pid="'+p.id+'">'+
          '<option value=""'+(val===""?" selected":"")+">—</option>"+
          '<option value="P"'+(val==="P"?" selected":"")+">P</option>"+
          '<option value="A"'+(val==="A"?" selected":"")+">A</option></select></td>";
      }).join("");
      return "<tr><td><strong>"+esc(p.name)+"</strong><br>"+att.present+"/"+att.total+" ("+att.pct+"%)</td>"+marks+
        '<td><select data-act="field" data-id="'+p.id+'" data-k="feeStatus"><option>Unpaid</option><option'+(p.feeStatus==="Part paid"?" selected":"")+">Part paid</option><option"+(p.feeStatus==="Paid"?" selected":"")+">Paid</option></select><br>"+
        '<input data-act="field" data-id="'+p.id+'" data-k="feeAmount" type="number" style="width:5.5rem" value="'+esc(p.feeAmount)+'"> <input data-act="field" data-id="'+p.id+'" data-k="feeDate" type="date" value="'+esc(p.feeDate)+'"></td>'+
        '<td><select data-act="field" data-id="'+p.id+'" data-k="uniformOrder"><option>Not ordered</option><option'+(p.uniformOrder==="Ordered"?" selected":"")+">Ordered</option><option"+(p.uniformOrder==="Arrived"?" selected":"")+">Arrived</option></select></td>"+
        '<td><select data-act="field" data-id="'+p.id+'" data-k="uniformCollection"><option>Not collected</option><option'+(p.uniformCollection==="Collected"?" selected":"")+">Collected</option></select></td>"+
        "<td><select data-act=\"field\" data-id=\""+p.id+"\" data-k=\"uniformSize\">"+
        db.settings.uniformSizes.map(function(s){ return "<option"+(p.uniformSize===s?" selected":"")+">"+esc(s)+"</option>"; }).join("")+
        "</select></td></tr>";
    }).join("");
    return pageHead("Tracking","Attendance, fees and uniforms")+
      '<div class="stats">'+stat(paid+"/"+list.length,"Fees paid")+stat(part,"Part paid")+stat(unpaid,"Unpaid")+stat(awaitU,"Uniforms awaiting collection")+"</div>"+
      '<div class="filters"><label>Filter <select id="track-filter">'+
      opt("all","All players",state.tracking)+opt("unpaid","Fees outstanding",state.tracking)+
      opt("uniform","Uniform not collected",state.tracking)+opt("absent","Attendance under 80%",state.tracking)+
      "</select></label>"+
      '<button class="btn btn-outline btn-small" data-act="add-session">Add session</button></div>'+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Player / attendance</th>'+sessHead+"<th>Fees</th><th>Order</th><th>Collection</th><th>Size</th></tr></thead><tbody>"+
      (rows||"<tr><td>No players.</td></tr>")+"</tbody></table></div>"+
      '<p class="help">P = present, A = absent. Session types are Training or Match. Size list is configurable in Settings.</p>';
  }

  function viewFeesUniform(){
    var list=teamPlayers();
    var fstate=state.feesFilter||"all";
    var paid=list.filter(function(p){ return p.feeStatus==="Paid"; }).length;
    var unpaid=list.filter(function(p){ return p.feeStatus==="Unpaid"; }).length;
    var part=list.filter(function(p){ return p.feeStatus==="Part paid"; }).length;
    var ordered=list.filter(function(p){ return p.uniformOrder!=="Not ordered"; }).length;
    var awaitU=list.filter(function(p){ return p.uniformOrder==="Arrived" && p.uniformCollection!=="Collected"; }).length;
    var collected=list.filter(function(p){ return p.uniformCollection==="Collected"; }).length;
    var filtered=list.filter(function(p){
      if(fstate==="unpaid") return p.feeStatus==="Unpaid";
      if(fstate==="part") return p.feeStatus==="Part paid";
      if(fstate==="paid") return p.feeStatus==="Paid";
      if(fstate==="outstanding") return p.feeStatus!=="Paid";
      if(fstate==="uniform") return p.uniformCollection!=="Collected";
      return true;
    });
    var rows=filtered.map(function(p){
      return "<tr><td><strong>"+esc(p.name)+"</strong></td>"+
        '<td><select data-act="field" data-id="'+p.id+'" data-k="feeStatus"><option>Unpaid</option><option'+(p.feeStatus==="Part paid"?" selected":"")+">Part paid</option><option"+(p.feeStatus==="Paid"?" selected":"")+">Paid</option></select></td>"+
        '<td><input data-act="field" data-id="'+p.id+'" data-k="feeAmount" type="number" style="width:6rem" value="'+esc(p.feeAmount)+'"></td>'+
        '<td><input data-act="field" data-id="'+p.id+'" data-k="feeDate" type="date" value="'+esc(p.feeDate)+'"></td>'+
        '<td><select data-act="field" data-id="'+p.id+'" data-k="uniformOrder"><option>Not ordered</option><option'+(p.uniformOrder==="Ordered"?" selected":"")+">Ordered</option><option"+(p.uniformOrder==="Arrived"?" selected":"")+">Arrived</option></select></td>"+
        "<td><select data-act=\"field\" data-id=\""+p.id+"\" data-k=\"uniformSize\">"+
        db.settings.uniformSizes.map(function(s){ return "<option"+(p.uniformSize===s?" selected":"")+">"+esc(s)+"</option>"; }).join("")+"</select></td>"+
        '<td><select data-act="field" data-id="'+p.id+'" data-k="uniformCollection"><option>Not collected</option><option'+(p.uniformCollection==="Collected"?" selected":"")+">Collected</option></select></td></tr>";
    }).join("");
    return pageHead("Fees & Uniform","Membership fees and uniform orders for this team. Sample data only.")+
      '<div class="stats">'+stat(paid+"/"+list.length,"Fees paid")+stat(part,"Part paid")+stat(unpaid,"Unpaid")+stat(ordered,"Uniforms ordered")+stat(awaitU,"Awaiting collection")+stat(collected,"Collected")+"</div>"+
      '<div class="filters"><label>Filter <select id="fees-filter">'+
      opt("all","All players",fstate)+opt("outstanding","Fees outstanding (unpaid or part paid)",fstate)+opt("unpaid","Unpaid",fstate)+opt("part","Part paid",fstate)+opt("paid","Paid",fstate)+
      opt("uniform","Uniform not collected",fstate)+"</select></label></div>"+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Player</th><th>Fee status</th><th>Amount ($)</th><th>Date paid</th><th>Uniform order</th><th>Size</th><th>Collection</th></tr></thead><tbody>'+
      (rows||"<tr><td colspan='7'>No players match this filter.</td></tr>")+"</tbody></table></div>"+
      '<p class="help">Changes here also show in the Tracking tab, as both use the same player records. Size list is configurable in Settings.</p>';
  }

  function dutyWeeks(){
    var dates={}, tid=teamId();
    function add(iso){ if(iso) dates[String(iso).slice(0,10)]=true; }
    (db.fixtures||[]).forEach(function(f){ if(f.teamId===tid) add(f.date); });
    (db.matches||[]).forEach(function(m){ if(m.teamId===tid) add(m.date); });
    (db.sessions||[]).forEach(function(s){ if(s.teamId===tid && s.type==="Match") add(s.date); });
    (db.duties||[]).forEach(function(d){ if(d.teamId===tid) add(d.week); });
    var out=Object.keys(dates).filter(function(d){ return /^\d{4}-\d{2}-\d{2}$/.test(d); }).sort();
    if(out.length) return out;
    var d=new Date(); d=new Date(d.getFullYear(),d.getMonth(),d.getDate());
    d.setDate(d.getDate()+((6-d.getDay()+7)%7));
    out=[]; for(var i=0;i<8;i++){ var x=new Date(d); x.setDate(d.getDate()+7*i); out.push(x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+String(x.getDate()).padStart(2,"0")); }
    return out;
  }
  function dutyFor(week){
    db.duties=db.duties||[];
    return db.duties.filter(function(x){ return x.teamId===teamId() && x.week===week; })[0];
  }
  function fixtureForWeek(week){
    return (db.fixtures||[]).filter(function(f){ return f.teamId===teamId() && String(f.date).slice(0,10)===week; })[0]
      || (db.matches||[]).filter(function(m){ return m.teamId===teamId() && String(m.date).slice(0,10)===week; })[0];
  }
  function familyLabel(player){
    if(!player) return "—";
    var last=String(player.name||"").split(" ").slice(1).join(" ");
    if(player.guardian1 && player.guardian1.name) return player.guardian1.name+" family";
    return last ? last+" family" : player.name;
  }
  function dutyAutofill(onlyEmpty){
    var players=teamPlayers(); if(!players.length) return;
    db.duties=db.duties||[];
    var n=players.length;
    dutyWeeks().forEach(function(w,i){
      var rec=dutyFor(w);
      var fx=fixtureForWeek(w);
      if(!rec){ rec={teamId:teamId(),week:w,captainId:"",fruitId:"",foodId:"",refId:"",potmId:"",opponent:"",homeAway:"",venue:"",notes:""}; db.duties.push(rec); }
      if(fx){
        if(!onlyEmpty||!rec.opponent) rec.opponent=rec.opponent||fx.opponent||fx.awayTeam||fx.homeTeam||"";
        if(!onlyEmpty||!rec.homeAway) rec.homeAway=rec.homeAway||fx.homeAway||"";
        if(!onlyEmpty||!rec.venue) rec.venue=rec.venue||fx.venue||"";
      }
      if(!onlyEmpty||!rec.captainId) rec.captainId=players[i%n].id;
      if(!onlyEmpty||!rec.fruitId) rec.fruitId=players[(i+1)%n].id;
      if(!onlyEmpty||!rec.foodId) rec.foodId=players[(i+1)%n].id;
      if(!onlyEmpty||!rec.refId) rec.refId=players[(i+Math.ceil(n/2))%n].id;
      if(!onlyEmpty||!rec.potmId) rec.potmId=players[(i+3)%n].id;
    });
    persist();
  }
  var TRAINING_PLAN = [
    { w:1, focus:"Ball mastery & first touch", goal:"Comfort on the ball with both feet.",
      u9:["Warm-up: 'Traffic lights' dribbling: green go, amber slow, red stop the ball with the sole","Every player with a ball in a grid: inside/outside taps, sole rolls, toe taps (30 s on / 30 s off)","Game: 'Sharks and minnows' 1–2 sharks try to knock balls out","Finish with 3v3 mini games, no goalkeepers"],
      u14:["Rondo warm-up 4v1 to two touches","Receiving across the body: open hips, first touch out of feet into space","Pattern: pass, receive on back foot, turn and play forward through gates","Conditioned 5v5: a goal counts double if the scorer’s first touch was forward"],
      tips:["Lots of touches per player, keep queues short","Praise brave touches, not just clean ones","Coach: 'Look before it arrives'"] },
    { w:2, focus:"Dribbling & running with the ball", goal:"Beat a player and travel into space at speed.",
      u9:["Tag game with a ball at feet","Hero moves: teach one simple move (drag-back or step-over) and give it a fun name","1v1 to end-line gates","3v3 with 'dribble-in' goals (stop the ball on the line to score)"],
      u14:["Speed dribble: big touches into space vs small touches in traffic","1v1 channels, attacker must commit the defender before the move","2v1 overloads: dribble or release?","6v6 with wide channels, 1v1 out wide is protected"],
      tips:["Encourage risk-taking in the attacking third","Use the outside of the foot to change direction","Head up between touches"] },
    { w:3, focus:"Passing: short & accurate", goal:"Pass with the inside of the foot, weight and direction.",
      u9:["Partner passing through cone gates (score a point per gate)","'Pass and follow' in a square","Bowling: pass to knock over cones","4v4: must make 2 passes before scoring"],
      u14:["Triangle passing with third-man run","Passing on the half-turn, play to the back foot","Possession 5v3 in a box, two-touch limit","7v7 with a scoring bonus after 5 consecutive passes"],
      tips:["Lock the ankle, strike through the middle of the ball","Pass to the foot away from pressure","Talk: call names before passing"] },
    { w:4, focus:"Shooting & finishing", goal:"Hit the target and finish from different angles.",
      u9:["Target practice: shoot at cones/flags inside the goal","Dribble-and-shoot relay","1v1 to goal with a keeper","3v3 with small goals, lots of shots"],
      u14:["Finishing from cut-backs and through balls","Laces technique: plant foot beside ball, body over it","2v1 to goal plus a recovering defender","Small-sided game on a short pitch (shots allowed from anywhere)"],
      tips:["Accuracy before power","Follow in for rebounds","Celebrate every attempt, not just goals"] },
    { w:5, focus:"Defending 1v1", goal:"Stay patient, stay on your feet, steer the attacker.",
      u9:["'Shadow' game: follow a partner without the ball","Defend the line: stop the dribbler crossing the end line","1v1 in small channels","3v3 where a tackle-win = 1 point"],
      u14:["Approach: close quickly, slow down, side-on stance","Show the attacker onto their weaker foot / down the line","1v1 to 1v2 recover-and-cover drill","6v6, defending team scores by winning the ball and dribbling over halfway"],
      tips:["'Don’t dive in'","Low centre of gravity, bent knees","Win the ball when it’s away from the attacker’s foot"] },
    { w:6, focus:"Fitness through football", goal:"Build speed, agility and endurance with the ball.",
      u9:["Agility ladder or cone zig-zags into a shot","Relay races with a ball","Freeze tag with a ball","3v3 continuous games with quick rotations"],
      u14:["Dynamic warm-up and injury-prevention routine (e.g. FIFA 11+ style)","Repeated sprint relays with the ball","Box-to-box transition game 4v4 + 4","Short recovery-pace possession game"],
      tips:["Keep the ball involved, no laps for punishment","Watch for fatigue and hydration in heat","Record a simple baseline (e.g. 20 m sprint) in the Fitness tab"] },
    { w:7, focus:"Small-sided games & decision making", goal:"Read the game: when to pass, dribble or shoot.",
      u9:["4v4 with 4 small goals","'Coach freeze' moments: ask 'where’s the space?'","1v1, 2v2, 3v3 rotations","Free play to finish"],
      u14:["5v5 + 2 neutral players","Game with directional and side goals to encourage switching play","Guided discovery questions at stoppages","Match-day style 8v8"],
      tips:["Ask questions rather than give answers","Let the game be the teacher","Limit stoppages to 2–3 per game"] },
    { w:8, focus:"Positioning & width/depth", goal:"Understand where to stand to help a team-mate.",
      u9:["'Make a triangle' passing game","Ball in each half: find a free player","4v4 with end-zones (score by receiving in the zone)","Introduce simple positions: back, middle, front"],
      u14:["Shape walk-through (e.g. 2-3-1 or 3-2-1 for small-sided formats)","Attack: create width and depth; defend: compact and narrow","Shadow play 7v0 then 7v4","Conditioned game: width channels for full-backs/wingers"],
      tips:["Use cones or bibs to show shape","Keep it simple and visual","Rotate positions across the season"] },
    { w:9, focus:"Heading & aerial control (age-appropriate)", goal:"Control a bouncing/aerial ball with feet, thigh and chest.",
      u9:["NO heading at U9: focus on controlling high balls with feet and thigh","Throw-and-trap partner game","Juggling challenge (personal bests)","3v3 with throw-in restarts"],
      u14:["Chest and thigh control drills","Light, limited heading technique only within current club/FA heading guidance","Volley and half-volley finishing","Small-sided game with cross-and-finish bonus"],
      tips:["Follow Football Australia heading guidelines for each age group","Quality over quantity","Light, soft balls for technique work"] },
    { w:10, focus:"Set pieces", goal:"Simple, rehearsed restarts.",
      u9:["Kick-in / throw-in basics (feet behind line, two hands)","Goal kicks: play short to a team-mate","Fun corners: everyone attacks the ball","3v3 with restarts"],
      u14:["Two corner routines (near post and back post)","Free kicks: wall drills and one simple routine","Defending set pieces: zonal or player marking roles","8v8 with set-piece scenarios"],
      tips:["Keep routines to two or three max","Give every player a job","Rehearse at walking pace first"] },
    { w:11, focus:"Transition: attack ↔ defence", goal:"React fast when the ball is won or lost.",
      u9:["'Switch!' game: on the whistle, attackers become defenders","Win the ball, score in a mini goal","3v3 with a ball always ready on the side","Free game"],
      u14:["5-second rule: counter-press immediately when you lose it","Counter-attack 3v2 after a turnover","Transition game 6v6 with counter goals","Reflect: what happened in the 5 seconds after we lost it?"],
      tips:["First reaction matters most","Reward the player who wins it back","Talk: 'Turn!' / 'Press!'"] },
    { w:12, focus:"Match tactics & team play", goal:"Put it together in a game plan.",
      u9:["Fun pre-match routine practice","Scrimmage with everyone trying every position","Simple team talk: one thing to try","Skills showcase"],
      u14:["Opposition-style game (press high vs sit deep)","Building from the back vs playing direct","Coach-led tactical scrimmage with stoppages","Player-led debrief"],
      tips:["One or two messages only","Let captains lead part of the warm-up","Link back to the Matches tab notes"] },
    { w:13, focus:"Review, assessment & fun festival", goal:"Celebrate progress and reassess.",
      u9:["Skills circuit 'passport' with stamps","Mini tournament with mixed teams","Awards: everyone gets a positive mention","Parents' game (optional)"],
      u14:["Re-test fitness and ball-skill tests (Assessment / Fitness tabs)","Player self-reflection: 2 strengths, 1 goal","Internal tournament","Plan goals for next block"],
      tips:["Compare against each player’s own baseline, not team-mates","Share progress via reports (never auto-sent)","Finish on fun"] }
  ];
  var PLAN_QUARTERS=[{q:1,from:1,to:4},{q:2,from:5,to:8},{q:3,from:9,to:13}];
  var PLAN_RATES=[["","Rate (optional)"],["improved","Clear improvement"],["some","Some improvement"],["none","No noticeable change"],["unsure","Too early to tell"]];
  function planReview(){ db.trainingReview=db.trainingReview||{}; var k=teamId(); var r=db.trainingReview[k]=db.trainingReview[k]||{}; r.quarters=r.quarters||{}; return r; }
  function planRateOpts(sel){ return PLAN_RATES.map(function(o){ return '<option value="'+o[0]+'"'+(o[0]===(sel||"")?" selected":"")+">"+o[1]+"</option>"; }).join(""); }
  function planQuarterCard(qd,rv,done){
    var qr=rv.quarters[qd.q]||{focus:{},overall:"",note:""}; qr.focus=qr.focus||{};
    var weeks=TRAINING_PLAN.filter(function(x){ return x.w>=qd.from&&x.w<=qd.to; });
    var nDone=weeks.filter(function(x){ return done[x.w]; }).length;
    var rows=weeks.map(function(x){ return '<tr><td>Week '+x.w+'</td><td>'+esc(x.focus)+'</td><td><select class="plan-qrate" data-q="'+qd.q+'" data-week="'+x.w+'" aria-label="Improvement in '+esc(x.focus)+'">'+planRateOpts(qr.focus[x.w])+'</select></td></tr>'; }).join("");
    var ov=[["","Choose (optional)"],["yes","Yes, it worked"],["partly","Partly worked"],["no","No, change the plan"]].map(function(o){ return '<option value="'+o[0]+'"'+(o[0]===(qr.overall||"")?" selected":"")+">"+o[1]+"</option>"; }).join("");
    return '<article class="card plan-review-card"><h3>Quarter '+qd.q+' review: Weeks '+qd.from+'–'+qd.to+' ('+esc(team().name)+')</h3>'+
      '<p class="help">Optional. At the end of this quarter, rate whether players improved in each skill focus, then give an overall verdict. '+nDone+' of '+weeks.length+' weeks ticked done.'+(nDone<weeks.length?' You can fill this in once the quarter is finished.':'')+'</p>'+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Week</th><th>Skill focus</th><th>Did players improve?</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
      '<div class="plan-review-overall"><label>Did this quarter work? <select class="plan-qoverall" data-q="'+qd.q+'">'+ov+'</select></label>'+
      '<input class="plan-qnote" data-q="'+qd.q+'" value="'+esc(qr.note||"")+'" placeholder="What would you keep or change next quarter?" aria-label="Quarter '+qd.q+' note"></div></article>';
  }
  function planAgeDefault(){ var id=teamId(); if(id==="t-u9") return "u9"; if(id==="t-u14g") return "u14"; var n=(team().name||""); if(/9/.test(n)) return "u9"; if(/14/.test(n)) return "u14"; return "both"; }
  function viewTraining(){
    db.trainingDone=db.trainingDone||{}; var done=db.trainingDone[teamId()]||{};
    var age=state.planAge||planAgeDefault();
    var rv=planReview();
    var n=TRAINING_PLAN.filter(function(x){ return done[x.w]; }).length;
    var sel='<label class="help">Show drills for <select id="plan-age">'+[["both","U9 & Under 14 Girls"],["u9","U9 girls"],["u14","Under 14 Girls"]].map(function(o){ return '<option value="'+o[0]+'"'+(o[0]===age?" selected":"")+">"+o[1]+"</option>"; }).join("")+"</select></label>";
    var rows=TRAINING_PLAN.map(function(x){
      function list(a){ return "<ul>"+a.map(function(i){ return "<li>"+esc(i)+"</li>"; }).join("")+"</ul>"; }
      var drills="";
      if(age==="both"||age==="u9") drills+='<div class="plan-col"><h4>U9 girls</h4>'+list(x.u9)+"</div>";
      if(age==="both"||age==="u14") drills+='<div class="plan-col"><h4>Under 14 Girls</h4>'+list(x.u14)+"</div>";
      return '<article class="card plan-week'+(done[x.w]?" is-done":"")+'"><div class="plan-head"><span class="plan-wk">Week '+x.w+'</span><h3>'+esc(x.focus)+'</h3><label class="plan-check"><input type="checkbox" class="plan-done" data-week="'+x.w+'"'+(done[x.w]?" checked":"")+"> Done</label></div>"+
        '<p class="help"><strong>Goal:</strong> '+esc(x.goal)+'</p><div class="plan-cols">'+drills+'<div class="plan-col"><h4>Coaching tips</h4>'+list(x.tips)+"</div></div></article>"+(PLAN_QUARTERS.filter(function(q){ return q.to===x.w; }).map(function(q){ return planQuarterCard(q,rv,done); }).join(""));
    }).join("");
    return pageHead("Training Plan","A 13-week skills block for youth football. Suggested sessions of 60–75 minutes: warm-up, skill, game, cool-down. Sample content. Adapt it to your squad and club guidelines.",sel)+
      '<div class="stats">'+stat(n+" / 13","Weeks completed ("+team().name+")")+stat("60–75 min","Suggested session")+stat("4 parts","Warm-up · skill · game · cool-down")+"</div>"+
      '<div class="plan-grid">'+rows+"</div>";
  }
  function isTD(){ var c=currentCoach()||{}; return !!c.canViewAll; }
  function coachName(id){ var c=clubCoaches().filter(function(x){ return x.id===id; })[0]; return c?c.name:"Unassigned"; }
  function todoPanel(){
    if(!db.coachTodos){ db.coachTodos=[{id:"todo-s1",text:"Upload Week 1 attendance (sample task)",assigneeId:"coach-selena",done:false,doneAt:"",seenByTD:true},{id:"todo-s2",text:"Confirm Under 14 Girls food, ref and POTM roster for the next 4 weeks (sample task)",assigneeId:"coach-david",done:false,doneAt:"",seenByTD:true}]; persist(); }
    var me=currentCoach()||{}, td=isTD();
    var items=td?db.coachTodos:db.coachTodos.filter(function(t){ return t.assigneeId===me.id; });
    var open=items.filter(function(t){ return !t.done; }).length;
    var alerts=td?db.coachTodos.filter(function(t){ return t.done && !t.seenByTD; }):[];
    var others=clubCoaches().filter(function(c){ return !c.canViewAll; });
    function whoOpts(sel){ return others.map(function(c){ return '<option value="'+esc(c.id)+'"'+(c.id===sel?" selected":"")+">"+esc(c.name)+"</option>"; }).join(""); }
    var rows=items.map(function(t){
      var canTick=td||t.assigneeId===me.id;
      return '<li class="todo-item'+(t.done?" is-done":"")+'">'+
        '<input type="checkbox" class="todo-done" data-id="'+t.id+'"'+(t.done?" checked":"")+(canTick?"":" disabled")+' aria-label="Mark done">'+
        (td?'<input class="todo-text" data-id="'+t.id+'" value="'+esc(t.text)+'" aria-label="Task">'+
            '<select class="todo-who" data-id="'+t.id+'" aria-label="Assigned to">'+whoOpts(t.assigneeId)+'</select>'+
            '<button type="button" class="btn btn-ghost btn-small" data-act="todo-del" data-id="'+t.id+'" aria-label="Delete task">✕</button>'
          :'<span class="todo-label">'+esc(t.text)+'</span><span class="help">from Ozzi</span>')+
        (t.done&&t.doneAt?'<span class="help todo-when">done '+esc(fmtDate(t.doneAt))+'</span>':"")+
        "</li>";
    }).join("")||'<li class="help">No to-dos yet.</li>';
    var alertHtml=alerts.length?'<div class="todo-alert" role="status">🔔 '+alerts.map(function(t){ return "<strong>"+esc(coachName(t.assigneeId))+"</strong> completed “"+esc(t.text)+"”"; }).join(" · ")+' <button type="button" class="btn btn-small" data-act="todo-dismiss">Got it</button></div>':"";
    var add=td?'<div class="todo-add"><input id="todo-new-text" placeholder="New task for a coach…" aria-label="New task"><select id="todo-new-who" aria-label="Assign to">'+whoOpts("")+'</select><button type="button" class="btn btn-small" data-act="todo-add">Add</button></div>':"";
    return '<details class="todo-panel"'+(state.todoOpen||alerts.length?" open":"")+'><summary>'+(td?"Coach to-dos":"My to-dos from Ozzi")+' <span class="badge">'+open+' open</span>'+(alerts.length?' <span class="badge badge-bad">'+alerts.length+' new done</span>':"")+'</summary>'+
      alertHtml+'<ul class="todo-list">'+rows+"</ul>"+add+"</details>";
  }
  function viewDuties(){
    if(isDaveTeam()) return viewDaveDuties();
    var players=teamPlayers();
    db.duties=db.duties||[]; db.teamCaptains=db.teamCaptains||{}; db.potmMonths=db.potmMonths||[];
    var weeks=dutyWeeks();
    if(players.length && !db.duties.some(function(x){ return x.teamId===teamId(); })) dutyAutofill(false);
    var tc=db.teamCaptains[teamId()]||{captainId:"",viceId:""};
    function pOpts(sel){ return '<option value="">—</option>'+players.map(function(p){ return '<option value="'+p.id+'"'+(p.id===sel?" selected":"")+">"+esc(p.name)+"</option>"; }).join(""); }
    var counts={}; players.forEach(function(p){ counts[p.id]={c:0,f:0,food:0,ref:0,potm:0}; });
    var rows=weeks.map(function(w){
      var fx=fixtureForWeek(w);
      var r=dutyFor(w)||{captainId:"",fruitId:"",foodId:"",refId:"",potmId:"",opponent:"",homeAway:"",venue:"",notes:""};
      if(!r.opponent && fx) r.opponent=fx.opponent||"";
      if(!r.homeAway && fx) r.homeAway=fx.homeAway||"";
      if(!r.venue && fx) r.venue=fx.venue||"";
      if(counts[r.captainId]) counts[r.captainId].c++;
      if(counts[r.fruitId]) counts[r.fruitId].f++;
      if(counts[r.foodId]) counts[r.foodId].food++;
      if(counts[r.refId]) counts[r.refId].ref++;
      if(counts[r.potmId]) counts[r.potmId].potm++;
      return "<tr><td>"+fmtDate(w)+"</td>"+
        '<td><input data-act="duty" data-week="'+w+'" data-k="opponent" value="'+esc(r.opponent||"")+'" placeholder="Sample opponent"></td>'+
        '<td><select data-act="duty" data-week="'+w+'" data-k="homeAway"><option value=""></option><option value="Home"'+(r.homeAway==="Home"?" selected":"")+">Home</option><option value=\"Away\""+(r.homeAway==="Away"?" selected":"")+">Away</option></select></td>"+
        '<td><select data-act="duty" data-week="'+w+'" data-k="captainId">'+pOpts(r.captainId)+"</select></td>"+
        '<td><select data-act="duty" data-week="'+w+'" data-k="foodId">'+pOpts(r.foodId||r.fruitId)+"</select></td>"+
        '<td><select data-act="duty" data-week="'+w+'" data-k="refId">'+pOpts(r.refId)+"</select></td>"+
        '<td><select data-act="duty" data-week="'+w+'" data-k="potmId">'+pOpts(r.potmId)+"</select></td>"+
        '<td><input data-act="duty" data-week="'+w+'" data-k="notes" value="'+esc(r.notes||"")+'" placeholder="e.g. fruit, arrive early"></td></tr>';
    }).join("");
    var share=players.map(function(p){ var c=counts[p.id]; return "<tr><td>"+esc(p.name)+"</td><td>"+esc(familyLabel(p))+"</td><td>"+c.c+"</td><td>"+c.food+"</td><td>"+c.ref+"</td><td>"+c.potm+"</td></tr>"; }).join("");
    var months=(db.potmMonths||[]).filter(function(x){ return x.teamId===teamId(); }).sort(function(a,b){ return String(a.month).localeCompare(String(b.month)); });
    var monthRows=months.map(function(m){
      var pl=playerById(m.playerId);
      return "<tr><td>"+esc(m.month)+"</td><td>"+esc(pl?pl.name:"—")+"</td><td>"+esc(m.note||"")+"</td></tr>";
    }).join("");
    var daveNote = teamId()==="t-u14g" ? '<p class="note">This tab follows the way David Crisp organises match days in his <strong>Food, Ref, POTM and Parents Roles</strong> spreadsheet. The Under 14 Girls duty grid is in the password-protected team book.</p>' : '<p class="note">Showing the parent-role roster for <strong>'+esc(team().name)+'</strong>. Food, referee, Player of the Match (POTM) and captain rotate through the sample families.</p>';
    return pageHead("Food, Ref, POTM &amp; Parent Roles","Match-day parent duties: food, referee, Player of the Match, and captains. Sample names only.",
      '<button class="btn btn-small" data-act="duty-autofill">Auto-fill rotation</button>'+
      '<button class="btn btn-outline btn-small" data-act="duty-clear">Clear roster</button>')+
      daveNote+
      (function(){ var c=currentCoach()||{}; return '<p class="help">Managed by <strong>'+esc(c.name||"")+'</strong>'+(c.role?" ("+esc(c.role)+")":"")+'. Each coach has a separate roster for their own team.'+(c.canViewAll?" As Technical Director, Ozzi can switch teams with the Team picker.":"")+"</p>"; })()+
      (players.length?"":"<p>No players in this team. Add players on the Player List tab first.</p>")+
      '<div class="card" style="margin-bottom:1rem"><h2>Team captain</h2><div class="grid-2">'+
      '<div class="field"><label>Season captain</label><select data-act="team-captain" data-k="captainId">'+pOpts(tc.captainId)+"</select></div>"+
      '<div class="field"><label>Vice-captain</label><select data-act="team-captain" data-k="viceId">'+pOpts(tc.viceId)+"</select></div></div></div>"+
      '<h2>Weekly match-day roster</h2>'+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Date</th><th>Opponent</th><th>H/A</th><th>Match captain</th><th>Food</th><th>Referee</th><th>POTM</th><th>Notes</th></tr></thead><tbody>'+rows+"</tbody></table></div>"+
      '<h2 style="margin-top:1.25rem">Monthly POTM</h2>'+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Month</th><th>Player of the Month</th><th>Note</th></tr></thead><tbody>'+
      (monthRows||"<tr><td colspan='3'>No monthly awards recorded yet. Weekly POTM is in the roster above.</td></tr>")+"</tbody></table></div>"+
      '<h2 style="margin-top:1.25rem">Fair share</h2><div class="table-wrap"><table class="data"><thead><tr><th>Player</th><th>Family</th><th>Captain</th><th>Food</th><th>Ref</th><th>POTM</th></tr></thead><tbody>'+
      (share||"<tr><td colspan='6'>No players.</td></tr>")+"</tbody></table></div>"+
      '<p class="help">Auto-fill rotates food, referee, POTM and captain through the squad. Change any week by hand. Prototype only, nothing is sent to families.</p>';
  }

  function viewCampaign(){
    if(isDaveTeam()) return viewDaveCampaign();
    db.campaigns=db.campaigns||[];
    var rec=(db.campaigns||[]).filter(function(c){ return c.teamId===teamId(); })[0];
    var sampleNote='<p class="note">This view is modelled on David Crisp’s document <strong>Copy of 2026 Season by League Campaign</strong>. When his campaign file is loaded, the League Campaign tab shows the real match-by-match diary with invented names.</p>';
    if(!rec){
      return pageHead("Season Campaign","Season plan by league")+
        (teamId()==="t-u14g"?sampleNote:'<p class="help">No campaign plan has been added for this team yet.</p>')+
        '<p>When a league campaign is added, it will show the season in phases: pre-season, opening rounds, mid-season and a closing or finals block.</p>';
    }
    var phases=(rec.phases||[]).map(function(ph){
      return '<article class="card" style="margin-bottom:1rem"><h3>'+esc(ph.name)+'</h3>'+
        '<p class="help">'+esc(ph.dates||"")+'</p>'+
        '<p><strong>Focus:</strong> '+esc(ph.focus||"")+'</p>'+
        '<p><strong>Sessions:</strong> '+esc(ph.sessions||"")+'</p>'+
        (ph.notes?'<p>'+esc(ph.notes)+'</p>':'')+
        "</article>";
    }).join("");
    return pageHead("Season Campaign", esc(rec.league||"League campaign"))+
      (teamId()==="t-u14g"?sampleNote:"")+
      '<div class="card" style="margin-bottom:1rem"><h2>'+esc(rec.title)+'</h2>'+
      '<p class="help">Coach: '+esc(rec.coach||currentCoach().name||"")+" · "+esc(team().name)+"</p>"+
      "<p>"+esc(rec.overview||"")+"</p></div>"+
      "<h2>Campaign phases</h2>"+phases+
      '<p class="help">Sample content only. Replace this with the club’s agreed season plan when the original document can be opened.</p>';
  }

  function currentCoach(){
    var list=clubCoaches();
    var id=db.currentCoachId;
    var found=list.filter(function(c){ return c.id===id; })[0];
    return found || list[0] || { id:"", name:"Coach", role:"", canViewAll:true, teamId:"" };
  }
  function applyCoachScope(){
    var c=currentCoach();
    if(c && !c.canViewAll && c.teamId) db.currentTeamId=c.teamId;
  }
  function periodList(){
    return (db.periods||[]).slice().sort(function(a,b){ return String(a.start).localeCompare(String(b.start)); });
  }
  function periodById(id){ return (db.periods||[]).filter(function(p){ return p.id===id; })[0]; }
  function testsList(){
    var all=db.tests||[], tid=teamId();
    var own=all.filter(function(t){ return t.teamId===tid; });
    return own.length?own:all.filter(function(t){ return !t.teamId; });
  }
  function testById(id){ return testsList().filter(function(t){ return t.id===id; })[0]; }
  function testResult(playerId, periodId, testId){
    return (db.testResults||[]).filter(function(r){ return r.playerId===playerId && r.periodId===periodId && r.testId===testId; })[0];
  }
  function upsertTestResult(playerId, periodId, testId, fields){
    if(!db.testResults) db.testResults=[];
    var cur=testResult(playerId, periodId, testId);
    if(!cur){ cur={ playerId:playerId, periodId:periodId, testId:testId, value:"", carriedForward:false }; db.testResults.push(cur); }
    if(Object.prototype.hasOwnProperty.call(fields,"value") && String(fields.value)!==String(cur.value)){
      delete cur.rank;
      var tt=testById(testId), cardX=reportCardRec(playerId, periodId);
      if(tt && cardX && cardX.criteria){ var gk=tt.group==="ball"?"ballSkills":"fitness"; if(cardX.criteria[gk]) delete cardX.criteria[gk].rank; }
    }
    delete cur.vault;
    Object.keys(fields).forEach(function(k){ cur[k]=fields[k]; });
    return cur;
  }
  function previousPeriod(periodId){
    var list=periodList(), i;
    for(i=0;i<list.length;i++) if(list[i].id===periodId) return i>0?list[i-1]:null;
    return null;
  }
  function nth(n){
    if(n==null||n==="") return "—";
    n=Number(n);
    if(!isFinite(n)) return "—";
    var v=n%100, s=["th","st","nd","rd"];
    return n+(s[(v-20)%10]||s[v]||s[0]);
  }
  function periodDateLabel(per){
    if(!per) return "";
    var months=["January","February","March","April","May","June","July","August","September","October","November","December"];
    function part(iso){
      if(!iso) return "";
      var p=String(iso).split("-");
      var m=months[Number(p[1])-1]||p[1];
      var d=Number(p[2]);
      return d===1 ? m : m+" "+d;
    }
    var a=part(per.start), b=part(per.end);
    var y=(per.end||per.start||"").slice(0,4);
    if(a&&b) return a+" thru "+b+", "+y;
    return fmtDate(per.start)+" – "+fmtDate(per.end);
  }
  function attendanceForPeriod(playerId, period){
    var empty={ present:0, total:0, pct:0 };
    if(!period) return { train:empty, games:empty };
    var pidTeam=(playerById(playerId)||{}).teamId;
    function tally(type){
      var present=0,total=0;
      (db.sessions||[]).forEach(function(s){
        if(s.teamId!==pidTeam || s.type!==type) return;
        if(s.date<period.start || s.date>period.end) return;
        var row=(db.attendance||[]).filter(function(a){ return a.sessionId===s.id && a.playerId===playerId; })[0];
        if(row){ total++; if(row.present) present++; }
      });
      return { present:present, total:total, pct: total?Math.round(present/total*100):0 };
    }
    return { train:tally("Training"), games:tally("Match") };
  }
  function rankMaps(periodId, players){
    players=players||teamPlayers();
    var tests=testsList();
    var perTest={};
    tests.forEach(function(t){
      var rows=players.map(function(p){
        var r=testResult(p.id,periodId,t.id);
        return r&&r.value!==""&&r.value!=null&&!isNaN(Number(r.value)) ? { id:p.id, v:Number(r.value) } : null;
      }).filter(Boolean);
      rows.sort(function(a,b){ return t.lowerIsBetter ? a.v-b.v : b.v-a.v; });
      var map={}, i=0;
      while(i<rows.length){
        var j=i;
        while(j<rows.length && rows[j].v===rows[i].v) j++;
        var rank=i+1;
        for(var k=i;k<j;k++) map[rows[k].id]=rank;
        i=j;
      }
      players.forEach(function(p){ var rr=testResult(p.id,periodId,t.id); if(rr && rr.rank!=null && rr.rank!=="" && !isNaN(Number(rr.rank))) map[p.id]=Number(rr.rank); });
      perTest[t.id]=map;
    });
    function overall(group){
      var subset=tests.filter(function(t){ return !group || t.group===group; });
      var avgs=players.map(function(p){
        var ranks=[];
        subset.forEach(function(t){ if(perTest[t.id][p.id]) ranks.push(perTest[t.id][p.id]); });
        if(!ranks.length) return null;
        return { id:p.id, v:ranks.reduce(function(a,b){ return a+b; },0)/ranks.length };
      }).filter(Boolean);
      avgs.sort(function(a,b){ return a.v-b.v; });
      var map={}, i=0;
      while(i<avgs.length){
        var j=i;
        while(j<avgs.length && avgs[j].v===avgs[i].v) j++;
        var rank=i+1;
        for(var k=i;k<j;k++) map[avgs[k].id]=rank;
        i=j;
      }
      return map;
    }
    var res={ perTest:perTest, overall:overall(null), fitness:overall("fitness"), ball:overall("ball") };
    players.forEach(function(p){
      var rc=reportCardRec(p.id,periodId), cr=(rc&&rc.criteria)||{}, st=false;
      if(cr.fitness && cr.fitness.rank!=null && cr.fitness.rank!=="" && !isNaN(Number(cr.fitness.rank))){ res.fitness[p.id]=Number(cr.fitness.rank); st=true; }
      if(cr.ballSkills && cr.ballSkills.rank!=null && cr.ballSkills.rank!=="" && !isNaN(Number(cr.ballSkills.rank))){ res.ball[p.id]=Number(cr.ballSkills.rank); st=true; }
      if(st) delete res.overall[p.id];
    });
    return res;
  }
  function rankDelta(curr, prev){
    if(curr==null||prev==null) return "";
    if(curr<prev) return ' <span class="up" title="Improved ranking">▲</span>';
    if(curr>prev) return ' <span class="down" title="Dropped ranking">▼</span>';
    return ' <span class="help">→</span>';
  }
  function reportCardRec(playerId, periodId){
    return (db.reportCards||[]).filter(function(r){ return r.playerId===playerId && r.periodId===periodId; })[0];
  }
  function ensureReportCard(playerId, periodId){
    if(!db.reportCards) db.reportCards=[];
    var rec=reportCardRec(playerId, periodId);
    if(!rec){
      rec={ id:"rc-"+playerId+"-"+periodId, playerId:playerId, periodId:periodId, overallRating:"ON TRACK", notes:"",
        criteria:{ attendance:{status:"ON TRACK",feedback:""}, fitness:{status:"ON TRACK",feedback:""}, ballSkills:{status:"ON TRACK",feedback:""},
          gameDay:{status:"ON TRACK",feedback:""}, attitude:{status:"ON TRACK",feedback:""}, parents:{status:"ON TRACK",feedback:""} } };
      db.reportCards.push(rec);
    }
    if(!rec.criteria) rec.criteria={};
    return rec;
  }
  function statusOptions(cur){
    return ["ON TRACK","NEEDS FOCUS","EXCEEDING"].map(function(s){ return '<option value="'+s+'"'+(cur===s?" selected":"")+">"+s+"</option>"; }).join("");
  }
  function assessPeriodId(){
    if(state.assessPeriodId && periodById(state.assessPeriodId)) return state.assessPeriodId;
    var withData=periodList().filter(function(per){
      return (db.testResults||[]).some(function(r){ return r.periodId===per.id && teamPlayers().some(function(p){ return p.id===r.playerId; }); });
    });
    return (withData[withData.length-1]||periodList()[1]||periodList()[0]||{}).id;
  }
  function assessPlayerId(){
    var list=teamPlayers();
    if(state.assessPlayerId && list.some(function(p){ return p.id===state.assessPlayerId; })) return state.assessPlayerId;
    return list[0] ? list[0].id : "";
  }

  function rankCellHtml(rank, prevRank, rec){
    var cf=rec&&rec.carriedForward?' <span class="badge" title="Carried forward from the previous period">CF</span>':"";
    var tip=rec&&rec.value!==""&&rec.value!=null?' title="Result: '+esc(rec.value)+'"':"";
    var vis=(isDaveTeam() && rec && rec.value!=="" && rec.value!=null)?'<strong class="rc-val">'+esc(rec.value)+'</strong> · ':"";
    return "<span"+tip+">"+vis+(rank?esc(nth(rank)):"—")+rankDelta(rank,prevRank)+cf+"</span>";
  }

  function viewAssessment(){
    var base=viewAssessmentBase();
    return isDaveTeam()?withBar(base,"assess"):base;
  }
  function viewAssessmentBase(){
    var players=teamPlayers();
    var periods=periodList();
    var pid=assessPeriodId();
    var view=state.assessView||"grid";
    var periodOpts=periods.map(function(p){ return '<option value="'+p.id+'"'+(p.id===pid?" selected":"")+">"+esc(p.name)+"</option>"; }).join("");
    var selAll=!state.assessPlayerId||state.assessPlayerId==="all"||!players.some(function(p){ return p.id===state.assessPlayerId; });
    var shown=(view!=="card"&&!selAll)?players.filter(function(p){ return p.id===state.assessPlayerId; }):players;
    var playerOpts=players.map(function(p){ return '<option value="'+p.id+'"'+((view==="card"?p.id===assessPlayerId():(!selAll&&p.id===state.assessPlayerId))?" selected":"")+">"+esc(p.name)+"</option>"; }).join("");
    var tabs='<div class="filters"><span class="help">View</span>'+
      '<button type="button" class="btn btn-small'+(view==="grid"?"":" btn-outline")+'" data-act="assess-view" data-view="grid">Rankings grid</button>'+
      '<button type="button" class="btn btn-small'+(view==="entry"?"":" btn-outline")+'" data-act="assess-view" data-view="entry">Enter results</button>'+
      '<button type="button" class="btn btn-small'+(view==="card"?"":" btn-outline")+'" data-act="assess-view" data-view="card">Report card</button>'+
      '<label>Period <select id="assess-period">'+periodOpts+"</select></label>"+
      '<label>Player <select id="assess-player">'+(view==="card"?"":'<option value="all"'+(selAll?" selected":"")+'>All players</option>')+playerOpts+"</select></label>"+
      "</div>";
    var actions='<button class="btn btn-small" data-act="print-card">Print report card</button>'+
      '<button class="btn btn-outline btn-small" data-act="mailto-card">Email draft (this player)</button>'+
      '<button class="btn btn-outline btn-small" data-act="print-team-fitness">Print team fitness report</button>'+
      '<button class="btn btn-ghost btn-small" data-act="mailto-team-fitness">Email draft (whole team)</button>';
    var body=view==="entry"?viewAssessEntry(shown,periods,pid):view==="card"?viewAssessCard(pid):viewAssessGrid(players,periods,shown);
    return pageHead("Fitness tests & assessment",(isDaveTeam()?"Quarterly battery, squad rankings and report cards. Each cell shows the result, then the ranking. Results are real, copied from the printed fitness scorecards and report cards, and only for players whose results have been supplied. Green ▲ improved, red ▼ dropped.":"Quarterly battery, squad rankings and report cards. Sample data only. Green ▲ improved, red ▼ dropped."), actions)+
      tabs+body+
      '<p class="help">CF = result carried forward from the previous period (for example if a player was injured). Rankings are calculated within this team only. This is a prototype, not official club records.</p>';
  }

  function viewAssessGrid(players, periods, shown){
    shown=shown||players;
    if(!players.length) return "<p>No players in this team. Add players on the Player List tab, or sign in as a coach who has a sample squad (Selena for U9 Girls, David Crisp for Under 14 Girls).</p>";
    var tests=testsList();
    var maps={};
    periods.forEach(function(per){ maps[per.id]=rankMaps(per.id, players); });
    var heads=periods.map(function(per){ return "<th>"+esc(per.name)+"</th>"; }).join("");
    function row(label, kind, testId, group, player){
      var cells=periods.map(function(per, idx){
        var prev=idx>0?periods[idx-1]:null;
        var rec=testId?testResult(player.id, per.id, testId):null;
        var rank, prevRank;
        if(kind==="overall"){ rank=maps[per.id].overall[player.id]; prevRank=prev?maps[prev.id].overall[player.id]:null; }
        else if(kind==="group"){ rank=maps[per.id][group][player.id]; prevRank=prev?maps[prev.id][group][player.id]:null; }
        else { rank=maps[per.id].perTest[testId]?maps[per.id].perTest[testId][player.id]:null; prevRank=prev&&maps[prev.id].perTest[testId]?maps[prev.id].perTest[testId][player.id]:null; }
        return "<td>"+rankCellHtml(rank, prevRank, rec)+"</td>";
      }).join("");
      var cls=kind==="overall"?" class=\"rc-overall-row\"":(kind==="group"?" class=\"rc-group-row\"":"");
      return "<tr"+cls+"><th>"+label+"</th>"+cells+"</tr>";
    }
    var blocks=shown.map(function(p){
      var body=row("Overall","overall",null,null,p)+
        row(isDaveTeam()?"Fitness":"Fitness (7 tests)","group",null,"fitness",p)+
        tests.filter(function(t){ return t.group==="fitness"; }).map(function(t){ return row(esc(t.name)+(t.unit?" ("+esc(t.unit)+")":""),"test",t.id,null,p); }).join("")+
        row(isDaveTeam()?"Ball skills":"Ball skills (4 tests)","group",null,"ball",p)+
        tests.filter(function(t){ return t.group==="ball"; }).map(function(t){ return row(esc(t.name)+(t.unit?" ("+esc(t.unit)+")":""),"test",t.id,null,p); }).join("");
      return '<h3 class="rc-player-head">'+esc(p.name)+"</h3>"+
        '<div class="table-wrap"><table class="data assess-grid"><thead><tr><th>Test / ranking</th>'+heads+"</tr></thead><tbody>"+body+"</tbody></table></div>";
    }).join("");
    var latest=periods.filter(function(per){ return maps[per.id] && Object.keys(maps[per.id].overall).length; });
    var a=latest.length>=2?latest[latest.length-2]:null;
    var b=latest.length?latest[latest.length-1]:null;
    var stats="";
    if(a&&b&&shown.length===players.length){
      var up=0,down=0,same=0;
      players.forEach(function(p){
        var r0=maps[a.id].overall[p.id], r1=maps[b.id].overall[p.id];
        if(r0==null||r1==null) return;
        if(r1<r0) up++; else if(r1>r0) down++; else same++;
      });
      stats='<div class="stats">'+stat(up,"Improved overall ("+esc(a.name)+" → "+esc(b.name)+")")+stat(down,"Dropped overall")+stat(same,"Unchanged")+"</div>";
    }
    return stats+blocks;
  }

  function viewAssessEntry(players, periods, periodId){
    var per=periodById(periodId)||periods[0];
    if(!per) return "<p>Add a period in Settings first.</p>";
    var prev=previousPeriod(per.id);
    var tests=testsList();
    var heads=tests.map(function(t){ return "<th>"+esc(t.name)+"<br><span class=\"help\">"+esc(t.unit)+" · "+(t.lowerIsBetter?"lower better":"higher better")+"</span></th>"; }).join("");
    var rows=players.map(function(p){
      var cells=tests.map(function(t){
        var rec=testResult(p.id, per.id, t.id);
        var v=rec&&rec.value!=null?rec.value:"";
        var cf=rec&&rec.carriedForward;
        return "<td><input class=\"assess-val\" data-act=\"test-val\" data-pid=\""+p.id+"\" data-per=\""+per.id+"\" data-tid=\""+t.id+"\" value=\""+esc(v)+"\" inputmode=\"decimal\">"+
          '<label class="help cf-lab"><input type="checkbox" data-act="test-carry" data-pid="'+p.id+'" data-per="'+per.id+'" data-tid="'+t.id+'"'+(cf?" checked":"")+(prev?"":" disabled")+"> CF</label></td>";
      }).join("");
      return "<tr><th>"+esc(p.name)+"</th>"+cells+"</tr>";
    }).join("");
    return '<div class="card" style="margin-bottom:1rem"><p><strong>Entering results for '+esc(per.name)+"</strong> ("+esc(periodDateLabel(per))+"). Tick <strong>CF</strong> to carry forward the previous period’s result (for example if a player was injured and could not complete a test). Test names and units can be edited in Settings.</p></div>"+
      '<div class="table-wrap"><table class="data assess-entry"><thead><tr><th>Player</th>'+heads+"</tr></thead><tbody>"+(rows||"<tr><td>No players.</td></tr>")+"</tbody></table></div>";
  }

  function viewAssessCard(periodId){
    var player=playerById(assessPlayerId());
    var per=periodById(periodId);
    if(!player||!per) return "<p>Select a player and a period.</p>";
    return reportCardHTML(player, per, true)+
      '<div class="no-print toolbar" style="margin-top:1rem">'+
      '<button class="btn" data-act="print-card">Print / save as PDF</button>'+
      '<button class="btn btn-outline" data-act="mailto-card">Open email draft</button>'+
      '<button class="btn btn-ghost" data-act="dl-card">Download HTML</button></div>';
  }

  function reportCardHTML(player, per, editable){
    var rec=ensureReportCard(player.id, per.id);
    var maps=rankMaps(per.id, teamPlayers());
    var att=attendanceForPeriod(player.id, per);
    var crit=[
      { key:"attendance", title:"Attendance", measure:"Measurement - actual times at training & Game Days",
        metrics:"Train "+att.train.pct+"%"+(att.train.total?" ("+att.train.present+" of "+att.train.total+")":"")+"<br>Games "+att.games.pct+"%"+(att.games.total?" ("+att.games.present+" of "+att.games.total+")":"") },
      { key:"fitness", title:"Fitness", measure:"Measurement - set of 7 tests",
        metrics:maps.fitness[player.id]?"Ranked "+esc(nth(maps.fitness[player.id])):"—" },
      { key:"ballSkills", title:"Ball Skills", measure:"Measurement - set of 4 tests",
        metrics:maps.ball[player.id]?"Ranked "+esc(nth(maps.ball[player.id])):"—" },
      { key:"gameDay", title:"Game Day Impact", measure:"Measurement - Coaches view based on game contribution", metrics:"" },
      { key:"attitude", title:"Attitude/Behaviour", measure:"Measurement - Coaches view based on training/game days", metrics:"" },
      { key:"parents", title:"Parents", measure:"Measurement - Coaches view on overall interactions", metrics:"" }
    ];
    var rows=crit.map(function(c){
      var item=(rec.criteria&&rec.criteria[c.key])||{status:"ON TRACK",feedback:""};
      var status=editable?'<select data-act="rc-crit" data-k="status" data-ck="'+c.key+'" data-pid="'+player.id+'" data-per="'+per.id+'">'+statusOptions(item.status)+"</select>":'<strong class="rc-status">'+esc(item.status||"")+"</strong>";
      var fb=editable?'<textarea data-act="rc-crit" data-k="feedback" data-ck="'+c.key+'" data-pid="'+player.id+'" data-per="'+per.id+'" rows="3">'+esc(item.feedback||"")+"</textarea>":esc(item.feedback||"");
      var metr=c.metrics; if(c.key==="attendance" && item.reported) metr=esc(item.reported).replace(" | ","<br>")+'<br><span class="help">as printed on the card</span>';
      return "<tr><td><strong>"+c.title+"</strong><br><span class=\"help\">"+c.measure+"</span></td><td>"+status+"</td><td>"+metr+"</td><td>"+fb+"</td></tr>";
    }).join("");
    var rating=editable?'<select data-act="rc-rating" data-pid="'+player.id+'" data-per="'+per.id+'">'+statusOptions(rec.overallRating)+"</select>":'<span class="rc-rating">'+esc(rec.overallRating||"")+"</span>";
    var notes=editable?'<textarea data-act="rc-notes" data-pid="'+player.id+'" data-per="'+per.id+'" rows="3">'+esc(rec.notes||"")+"</textarea>":esc(rec.notes||"");
    var carried=(db.testResults||[]).filter(function(r){ return r.playerId===player.id && r.periodId===per.id && r.carriedForward; }).map(function(r){ var t=testById(r.testId); return t?t.name:r.testId; });
    return '<div class="rc-sheet" id="report-card">'+
      '<p class="rc-conf">CONFIDENTIAL - Do not Share</p>'+
      '<p class="rc-kicker">HUME CITY FC - 2026 Girls Program '+esc(team().name)+' Squad</p>'+
      '<p class="rc-period">'+esc(per.name)+' Report Card Period - '+esc(periodDateLabel(per))+"</p>"+
      '<div class="rc-meta"><div><span class="help">Player Name</span><strong>'+esc(player.name)+"</strong></div>"+
      '<div><span class="help">Overall Rating</span>'+rating+"</div></div>"+
      '<table class="rc-table"><thead><tr><th>Criteria Reviewed</th><th>Status</th><th>Ranking/Metrics</th><th>Feedback and How could be even better</th></tr></thead><tbody>'+rows+"</tbody></table>"+
      '<div class="rc-notes"><strong>Notes</strong>'+(carried.length && !rec.notes ? '<p class="help">Carried-forward tests: '+esc(carried.join(", "))+"</p>":"")+notes+"</div>"+
      '<p class="help rc-foot">'+(rec.vault?"Copied from the Hume City FC report card as printed (scores, rankings, status and feedback). Rankings are as printed on the card.":"Prototype sample report card — not an official Hume City FC record. Rankings are within this squad only.")+'</p></div>';
  }

  function fitnessReportText(players, per, comment){
    players=players||teamPlayers();
    per=per||periodById(assessPeriodId());
    var maps=rankMaps(per.id, teamPlayers());
    var prev=previousPeriod(per.id);
    var prevMaps=prev?rankMaps(prev.id, teamPlayers()):null;
    var lines=[];
    lines.push("Hume City FC Girls Program — fitness tests & assessment (SAMPLE / PROTOTYPE)");
    lines.push("CONFIDENTIAL - Do not Share");
    lines.push("Team: "+team().name+" Squad");
    lines.push(per.name+" Report Card Period - "+periodDateLabel(per));
    lines.push("Coach: "+currentCoach().name+" ("+currentCoach().role+")");
    lines.push("");
    players.forEach(function(p){
      var rec=reportCardRec(p.id, per.id)||ensureReportCard(p.id, per.id);
      var att=attendanceForPeriod(p.id, per);
      lines.push(p.name);
      lines.push("Overall rating: "+(rec.overallRating||"—"));
      lines.push("Overall squad ranking: "+(maps.overall[p.id]?nth(maps.overall[p.id]):"—")+(prevMaps&&prevMaps.overall[p.id]&&maps.overall[p.id] ? (maps.overall[p.id]<prevMaps.overall[p.id]?" (improved from "+nth(prevMaps.overall[p.id])+")":maps.overall[p.id]>prevMaps.overall[p.id]?" (dropped from "+nth(prevMaps.overall[p.id])+")":" (unchanged)"):""));
      lines.push("Attendance: Train "+att.train.pct+"% ("+att.train.present+" of "+att.train.total+"), Games "+att.games.pct+"% ("+att.games.present+" of "+att.games.total+")");
      lines.push("Fitness ranking: "+(maps.fitness[p.id]?nth(maps.fitness[p.id]):"—")+" | Ball skills ranking: "+(maps.ball[p.id]?nth(maps.ball[p.id]):"—"));
      testsList().forEach(function(t){
        var r=testResult(p.id, per.id, t.id);
        var rank=maps.perTest[t.id]?maps.perTest[t.id][p.id]:null;
        var prevRank=prevMaps&&prevMaps.perTest[t.id]?prevMaps.perTest[t.id][p.id]:null;
        var ch="";
        if(rank&&prevRank){ ch=rank<prevRank?" ▲ improved":rank>prevRank?" ▼ dropped":" →"; }
        var val=r&&r.value!==""&&r.value!=null?r.value:"—";
        lines.push("  - "+t.name+": "+val+(t.unit?" "+t.unit:"")+"  ranked "+(rank?nth(rank):"—")+ch+(r&&r.carriedForward?" (carried forward)":""));
      });
      if(rec.notes) lines.push("Notes: "+rec.notes);
      if(comment) lines.push("Coach comment: "+comment);
      lines.push("");
    });
    lines.push("Concerns or feedback: "+tdLabel()+", "+td().email+". "+policiesNote());
    lines.push("This is a prototype report generated from sample data. It is not an official club communication. Nothing has been sent automatically.");
    return lines.join("\n");
  }

  function openFitnessReportModal(players, per, bulk){
    var text=fitnessReportText(players, per, "");
    var emails=[];
    players.forEach(function(p){ if(p.email) emails.push(p.email); if(p.guardian1&&p.guardian1.email) emails.push(p.guardian1.email); });
    state._fitnessReport={ players:players, text:text, emails:emails, bulk:!!bulk, period:per };
    state.modal="<h2>"+(bulk?"Team fitness report preview":"Fitness report preview")+"</h2>"+
      '<p class="help">Sample / prototype only. This opens an email draft or a printable view. Nothing is sent automatically.</p>'+
      '<pre class="report-pre" style="white-space:pre-wrap;padding:1rem;border-radius:8px;max-height:40vh;overflow:auto">'+esc(text)+"</pre>"+
      '<div class="toolbar">'+
      '<button class="btn" data-act="mailto-fitness">Open email draft</button>'+
      '<button class="btn btn-outline" data-act="copy-fitness">Copy report</button>'+
      '<button class="btn btn-outline" data-act="print-fitness-text">Print</button>'+
      '<button class="btn btn-ghost" data-act="close-modal">Close</button></div>';
    render(true);
  }

  function printReportCard(){
    state.assessView="card";
    render();
    setTimeout(function(){ window.print(); }, 200);
  }


  /* ---- Under 14 Girls: real fitness / ball-skill results (from the printed report cards) ---- */
  function hasResult(r){ return r && r.value!=="" && r.value!=null; }
  function periodsWithResults(playerIds){
    var ids={}; playerIds.forEach(function(i){ ids[i]=true; });
    return periodList().filter(function(per){
      return (db.testResults||[]).some(function(r){ return r.periodId===per.id && ids[r.playerId] && hasResult(r); });
    });
  }
  function chgMark(ch){
    if(!ch) return "";
    if(ch.same) return ' <span class="help">no change</span>';
    return ' <span class="'+(ch.improved?"up":"down")+'">'+(ch.improved?"▲ better":"▼ worse")+" "+(ch.pct>0?"+":"")+ch.pct+"%</span>";
  }
  function viewFitnessDave(){
    var players=teamPlayers(), tests=testsList();
    var periods=periodsWithResults(players.map(function(p){ return p.id; }));
    var maps={}; periods.forEach(function(per){ maps[per.id]=rankMaps(per.id, players); });
    var have={}; (db.testResults||[]).forEach(function(r){ if(hasResult(r)) have[r.playerId]=true; });
    var withData=players.filter(function(p){ return have[p.id]; }), without=players.filter(function(p){ return !have[p.id]; });
    var heads=tests.map(function(t){
      return "<th>"+esc(t.name)+"<br><span class=\"help\">"+esc(t.unit||"")+" · "+(t.lowerIsBetter?"lower better":"higher better")+(t.target?" · target "+esc(t.target):"")+"</span></th>";
    }).join("");
    var rows=players.map(function(p){
      var cells=tests.map(function(t){
        var vals=[], first, prevV, last;
        periods.forEach(function(per){
          var r=testResult(p.id,per.id,t.id);
          if(!hasResult(r)) return;
          var rk=maps[per.id].perTest[t.id]?maps[per.id].perTest[t.id][p.id]:null;
          vals.push('<div><span class="help">'+esc(per.name.split(" ")[0])+'</span> <strong>'+esc(r.value)+'</strong>'+(rk?' <span class="help">('+esc(nth(rk))+')</span>':"")+(r.carriedForward?' <span class="badge" title="Carried forward from the previous period">CF</span>':"")+"</div>");
          if(first==null) first=r.value; prevV=last; last=r.value;
        });
        if(!vals.length) return "<td>—</td>";
        return "<td>"+vals.join("")+(vals.length>1?"<div>"+chgMark(changeInfo(prevV,last,t.lowerIsBetter))+"</div>":"")+"</td>";
      }).join("");
      return "<tr><td><strong>"+playerLink(p)+"</strong></td>"+cells+"</tr>";
    }).join("");
    var note='<p class="note"><strong>Real results, not sample data.</strong> Copied as printed from Dave’s 2026 Under 12 Girls fitness scorecards (Interim and Mid Season) and Chloe Trump-Crisp’s two report cards. Each cell shows the period, the result, then the squad ranking in brackets. Interim (Q1) rankings are as printed on the scorecard; the Mid Season (Q2) scorecard has no rankings, so Q2 rankings are calculated from the results. Ball-skill results and report cards were supplied for Chloe only. “fail only N” means the player completed only N of the 20 push-ups. Mira Adas’s Interim push-ups result is written as “Estimate 32” on the scorecard. Results are in '+
      (withData.length?withData.map(function(p){ return esc(p.name); }).join(", "):"no one yet")+". "+
      (without.length?"<strong>No results supplied yet for:</strong> "+without.map(function(p){ return esc(p.name); }).join(", ")+". ":"")+
      "Previous (Oct–Dec 2025): no results have been supplied for any player. To add or change results use Assessment → Enter results.</p>";
    return pageHead("Fitness","Fitness and ball-skill results by player and period. Green ▲ means better in the direction set for that test.")+note+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Player</th>'+heads+"</tr></thead><tbody>"+(rows||"<tr><td colspan='"+(tests.length+1)+"'>No players.</td></tr>")+"</tbody></table></div>";
  }
  function profileFitnessHTML(pl){
    var tests=testsList(), periods=periodsWithResults([pl.id]);
    if(!periods.length) return '<p class="profile-empty">No fitness or ball-skill results have been supplied for this player yet.</p>';
    var heads=periods.map(function(per){ return "<th>"+esc(per.name)+"<br><span class=\"help\">"+esc(periodDateLabel(per))+"</span></th>"; }).join("");
    var maps={}; periods.forEach(function(per){ maps[per.id]=rankMaps(per.id, teamPlayers()); });
    function block(group,title){
      var list=tests.filter(function(t){ return t.group===group; }).filter(function(t){ return periods.some(function(per){ return hasResult(testResult(pl.id,per.id,t.id)); }); });
      if(!list.length) return "";
      var gr=periods.map(function(per){ var r=maps[per.id][group==="ball"?"ball":"fitness"][pl.id]; return "<td>"+(r?"Ranked "+esc(nth(r)):"—")+"</td>"; }).join("");
      var body=list.map(function(t){
        var first,prevV,last;
        var cells=periods.map(function(per){
          var r=testResult(pl.id,per.id,t.id);
          if(!hasResult(r)) return "<td>—</td>";
          var rk=maps[per.id].perTest[t.id]?maps[per.id].perTest[t.id][pl.id]:null;
          prevV=last; last=r.value;
          return "<td><strong>"+esc(r.value)+"</strong> "+(!isNaN(Number(r.value))?esc(t.unit||""):"")+(rk?' <span class="help">ranked '+esc(nth(rk))+"</span>":"")+(r.carriedForward?' <span class="badge" title="Carried forward from the previous period (injured)">CF</span>':"")+"</td>";
        }).join("");
        var chg=(periods.length>1&&prevV!=null)?chgMark(changeInfo(prevV,last,t.lowerIsBetter)):"";
        return "<tr><td>"+esc(t.name)+"</td>"+cells+"<td>"+esc(t.target||"")+(t.unit&&t.target&&/^\d+$/.test(String(t.target))?" "+esc(t.unit):"")+"</td><td>"+(chg||"—")+"</td></tr>";
      }).join("");
      return '<tr class="rc-group-row"><th>'+title+"</th>"+gr+"<td></td><td></td></tr>"+body;
    }
    var table='<div class="table-wrap"><table class="data"><thead><tr><th>Test</th>'+heads+"<th>Target</th><th>Change</th></tr></thead><tbody>"+block("fitness","Fitness")+block("ball","Ball skills")+"</tbody></table></div>";
    var cards=periods.map(function(per){
      var rec=reportCardRec(pl.id,per.id); if(!rec) return "";
      var cr=rec.criteria||{};
      function line(k,label){ var c=cr[k]; if(!c||(!c.feedback&&!c.status)) return ""; return "<li><strong>"+label+":</strong> "+esc(c.status||"")+(c.reported?" · "+esc(c.reported):"")+(c.rank?" · ranked "+esc(nth(c.rank)):"")+(c.feedback?" — "+esc(c.feedback).replace(/\n/g,"<br>"):"")+"</li>"; }
      return "<h3>"+esc(per.name)+' report card <span class="help">'+esc(periodDateLabel(per))+" · overall "+esc(rec.overallRating||"")+"</span></h3><ul>"+
        line("attendance","Attendance")+line("fitness","Fitness")+line("ballSkills","Ball skills")+line("gameDay","Game day impact")+line("attitude","Attitude / behaviour")+line("parents","Parents")+"</ul>"+(rec.notes?'<p class="help">Note on the card: '+esc(rec.notes)+"</p>":"");
    }).join("");
    return '<p class="help">Real results, copied as printed from Dave’s 2026 Under 12 Girls fitness scorecards and the Hume City FC report cards. Interim (Q1) rankings are the squad rankings printed on the scorecard; the Mid Season (Q2) scorecard has no rankings, so Q2 rankings are calculated from the results.</p>'+table+cards;
  }

  function viewFitness(){
    if(isDaveTeam()) return viewFitnessDave();
    return viewFitnessSample();
  }

  function viewFitnessSample(){
    var rows=teamPlayers().map(function(p){
      var cells=db.metrics.map(function(m){
        var first, prev, last;
        db.periods.forEach(function(per){
          var a=assessment(p.id,per.id,m.id);
          if(a&&a.value!==""&&a.value!=null){ if(first==null) first=a.value; prev=last; last=a.value; }
        });
        var vsFirst=changeInfo(first,last,m.lowerIsBetter);
        var vsPrev=changeInfo(prev,last,m.lowerIsBetter);
        function mark(ch){ if(!ch) return "—"; if(ch.same) return "0%"; var cls=ch.improved?"up":"down"; var arrow=ch.improved?"▲":"▼"; return '<span class="'+cls+'">'+arrow+" "+(ch.pct>0?"+":"")+ch.pct+"%</span>"; }
        var inputs=db.periods.map(function(per){
          var a=assessment(p.id,per.id,m.id); var v=a?a.value:"";
          return '<label class="help">'+esc(per.name)+'<input data-act="assess" data-pid="'+p.id+'" data-per="'+per.id+'" data-met="'+m.id+'" value="'+esc(v)+'" style="width:4.4rem"></label>';
        }).join(" ");
        return "<td>"+sparkline(p.id,m)+"<br>"+inputs+"<br>vs first "+mark(vsFirst)+" · vs prev "+mark(vsPrev)+"</td>";
      }).join("");
      return "<tr><td><strong>"+esc(p.name)+"</strong></td>"+cells+"</tr>";
    }).join("");
    var heads=db.metrics.map(function(m){ return "<th>"+esc(m.name)+" ("+esc(m.unit)+")<br><span class=\"help\">"+(m.lowerIsBetter?"Lower is better":"Higher is better")+"</span></th>"; }).join("");
    return pageHead("Fitness tracker","Periods and tests are configurable in Settings — they are not hardcoded.")+
      '<p class="note">Green / ▲ means improvement in the direction set for that test. Red / ▼ means a decline. Figures are sample data.</p>'+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Player</th>'+heads+"</tr></thead><tbody>"+rows+"</tbody></table></div>";
  }

  function viewMedical(){
    var follow=0;
    var list=db.medical.filter(function(m){
      var p=playerById(m.playerId);
      if(!p||p.teamId!==teamId()) return false;
      if(m.needsFollowUp&&m.status!=="Cleared") follow++;
      if(state.medFlagged && !(m.needsFollowUp&&m.status!=="Cleared")) return false;
      return true;
    });
    var rows=list.map(function(m){
      var p=playerById(m.playerId);
      return "<tr><td>"+esc(p.name)+"</td><td>"+fmtDate(m.date)+"</td><td>"+esc(m.type)+"</td><td>"+esc(m.description)+"</td><td>"+esc(m.status)+"</td><td>"+
        (m.needsFollowUp?'<span class="alert-dot"></span>Yes · '+fmtDate(m.followUpDate):"No")+"</td>"+
        '<td><button class="btn btn-ghost btn-small" data-act="edit-med" data-id="'+m.id+'">Edit</button> <button class="btn btn-ghost btn-small" data-act="del-med" data-id="'+m.id+'">Delete</button></td></tr>';
    }).join("");
    return pageHead("Injury and medical notes","Sensitive health information")+
      '<div class="sensitive-note"><strong>Sensitive health information.</strong> In production this area should be restricted to the head coach and encrypted. This prototype stores notes only in this browser. Sample entries only.</div>'+
      '<div class="stats">'+stat(follow,"Need follow-up")+stat(list.length,"Notes in this view")+"</div>"+
      '<div class="filters"><label><input type="checkbox" id="med-flag"'+(state.medFlagged?" checked":"")+"> Show flagged follow-ups only</label>"+
      '<button class="btn btn-small" data-act="add-med">Add note</button></div>'+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Player</th><th>Date</th><th>Type</th><th>Description</th><th>Status</th><th>Follow-up</th><th></th></tr></thead><tbody>'+
      (rows||"<tr><td colspan='7'>No notes.</td></tr>")+"</tbody></table></div>";
  }
  function medForm(m){
    m=m||{playerId:(teamPlayers()[0]||{}).id,date:todayISO(),type:"",description:"",status:"Active",needsFollowUp:false,followUpDate:""};
    var opts=teamPlayers().map(function(p){ return '<option value="'+p.id+'"'+(p.id===m.playerId?" selected":"")+'>'+esc(p.name)+'</option>'; }).join("");
    state.modal="<h2>"+(m.id?"Edit":"Add")+" medical note</h2>"+
      '<div class="sensitive-note">Prototype only. Do not enter real medical details.</div>'+
      '<form id="med-form" class="form">'+
      '<div class="field"><label>Player</label><select name="playerId">'+opts+"</select></div>"+
      '<div class="grid-2"><div class="field"><label>Date</label><input name="date" type="date" value="'+esc(m.date)+'"></div>'+
      '<div class="field"><label>Type</label><input name="type" value="'+esc(m.type)+'"></div></div>'+
      '<div class="field"><label>Description</label><textarea name="description">'+esc(m.description)+"</textarea></div>"+
      '<div class="field"><label>Status</label><select name="status"><option>Active</option><option>Recovering</option><option>Cleared</option></select></div>'+
      '<label><input type="checkbox" name="needsFollowUp"'+(m.needsFollowUp?" checked":"")+"> Needs follow-up</label>"+
      '<div class="field"><label>Follow-up date</label><input name="followUpDate" type="date" value="'+esc(m.followUpDate)+'"></div>'+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    var f=document.getElementById("med-form"); f.status.value=m.status;
    f.addEventListener("submit", function(e){
      e.preventDefault();
      var rec={playerId:f.playerId.value,date:f.date.value,type:f.type.value,description:f.description.value,status:f.status.value,needsFollowUp:f.needsFollowUp.checked,followUpDate:f.followUpDate.value};
      if(m.id){ rec.id=m.id; db.medical=db.medical.map(function(x){ return x.id===m.id?rec:x; }); }
      else { rec.id=HCFC.uid("med"); db.medical.push(rec); }
      persist(); closeModal(); toast("Medical note saved locally (sample / prototype).");
    });
  }

  function viewMatches(){
    var base=viewMatchesBase();
    return isDaveTeam()?withBar(base,"matches"):base;
  }
  function viewMatchesBase(){
    var ms=db.matches.filter(function(m){ return m.teamId===teamId(); }).sort(function(a,b){ return a.date<b.date?1:-1; });
    var P=ms.length,W=0,D=0,L=0,GF=0,GA=0;
    ms.forEach(function(m){ if(m.result==="W")W++; else if(m.result==="D")D++; else if(m.result==="L")L++; GF+=Number(m.scoreFor||0); GA+=Number(m.scoreAgainst||0); });
    var scorers={};
    db.matchStats.forEach(function(s){
      var match=db.matches.filter(function(m){ return m.id===s.matchId; })[0];
      if(!match||match.teamId!==teamId()) return;
      if(!scorers[s.playerId]) scorers[s.playerId]={goals:0,assists:0,minutes:0};
      scorers[s.playerId].goals+=Number(s.goals||0); scorers[s.playerId].assists+=Number(s.assists||0); scorers[s.playerId].minutes+=Number(s.minutes||0);
    });
    var top=Object.keys(scorers).map(function(id){ return {p:playerById(id),s:scorers[id]}; }).filter(function(x){ return x.p; }).sort(function(a,b){ return b.s.goals-a.s.goals; });
    var matchRows=ms.map(function(m){
      return "<tr><td>"+fmtDate(m.date)+"</td><td>"+esc(m.opponent)+"</td><td>"+esc(m.homeAway)+"</td><td>"+m.scoreFor+"–"+m.scoreAgainst+"</td><td>"+m.result+"</td>"+
        '<td><button class="btn btn-ghost btn-small" data-act="edit-match" data-id="'+m.id+'">Edit / stats</button> <button class="btn btn-ghost btn-small" data-act="del-match" data-id="'+m.id+'">Delete</button></td></tr>';
    }).join("");
    var topRows=top.map(function(x){ return "<tr><td>"+esc(x.p.name)+"</td><td>"+x.s.goals+"</td><td>"+x.s.assists+"</td><td>"+x.s.minutes+"</td></tr>"; }).join("");
    return pageHead("Match results","Sample opponents only",'<button class="btn btn-small" data-act="add-match">Add result</button>')+
      '<div class="stats">'+stat(P,"Played")+stat(W,"Won")+stat(D,"Drawn")+stat(L,"Lost")+stat(GF,"GF")+stat(GA,"GA")+stat(GF-GA,"GD")+"</div>"+
      '<div class="grid-2"><div class="table-wrap"><table class="data"><thead><tr><th>Date</th><th>Opponent</th><th>H/A</th><th>Score</th><th>R</th><th></th></tr></thead><tbody>'+
      (matchRows||"<tr><td colspan='6'>No matches.</td></tr>")+"</tbody></table></div>"+
      '<div><h2>Player stats / top scorers</h2><div class="table-wrap"><table class="data"><thead><tr><th>Player</th><th>Goals</th><th>Assists</th><th>Minutes</th></tr></thead><tbody>'+
      (topRows||"<tr><td colspan='4'>No stats yet.</td></tr>")+"</tbody></table></div></div></div>";
  }
  function matchForm(m){
    m=m||{date:todayISO(),opponent:"",homeAway:"Home",scoreFor:0,scoreAgainst:0,result:"W"};
    var stats=teamPlayers().map(function(p){
      var s=(m.id?db.matchStats.filter(function(x){ return x.matchId===m.id&&x.playerId===p.id; })[0]:null)||{goals:0,assists:0,minutes:0};
      return '<tr><td>'+esc(p.name)+'</td>'+
        '<td><input name="g-'+p.id+'" type="number" min="0" value="'+s.goals+'" style="width:4rem"></td>'+
        '<td><input name="a-'+p.id+'" type="number" min="0" value="'+s.assists+'" style="width:4rem"></td>'+
        '<td><input name="min-'+p.id+'" type="number" min="0" value="'+s.minutes+'" style="width:5rem"></td></tr>';
    }).join("");
    state.modal="<h2>"+(m.id?"Edit match":"Add match")+"</h2><form id='match-form' class='form'>"+
      '<div class="grid-2"><div class="field"><label>Date</label><input name="date" type="date" value="'+esc(m.date)+'"></div>'+
      '<div class="field"><label>Opponent</label><input name="opponent" value="'+esc(m.opponent)+'" placeholder="Sample opponent name"></div>'+
      '<div class="field"><label>Home or away</label><select name="homeAway"><option>Home</option><option>Away</option><option>Neutral</option></select></div>'+
      '<div class="field"><label>Score for</label><input name="scoreFor" type="number" min="0" value="'+esc(m.scoreFor)+'"></div>'+
      '<div class="field"><label>Score against</label><input name="scoreAgainst" type="number" min="0" value="'+esc(m.scoreAgainst)+'"></div>'+
      '<div class="field"><label>Result</label><select name="result"><option>W</option><option>D</option><option>L</option></select></div></div>'+
      '<h3>Per-player stats</h3><div class="table-wrap"><table class="data"><thead><tr><th>Player</th><th>Goals</th><th>Assists</th><th>Minutes</th></tr></thead><tbody>'+stats+"</tbody></table></div>"+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    var f=document.getElementById("match-form"); f.homeAway.value=m.homeAway; f.result.value=m.result;
    f.addEventListener("submit", function(e){
      e.preventDefault();
      var rec={teamId:teamId(),date:f.date.value,opponent:f.opponent.value,homeAway:f.homeAway.value,scoreFor:Number(f.scoreFor.value||0),scoreAgainst:Number(f.scoreAgainst.value||0),result:f.result.value};
      rec.id=m.id||HCFC.uid("m");
      if(m.id) db.matches=db.matches.map(function(x){ return x.id===m.id?rec:x; }); else db.matches.push(rec);
      db.matchStats=db.matchStats.filter(function(s){ return s.matchId!==rec.id; });
      teamPlayers().forEach(function(p){ db.matchStats.push({matchId:rec.id,playerId:p.id,goals:Number(f["g-"+p.id].value||0),assists:Number(f["a-"+p.id].value||0),minutes:Number(f["min-"+p.id].value||0)}); });
      persist(); afterMatchEdit(); closeModal(); toast("Match saved.");
    });
  }

  function fixtureDateTime(f){ return new Date(f.date+"T"+(f.time||"00:00")+":00"); }
  function countdown(f){
    var ms=fixtureDateTime(f)-new Date();
    if(isNaN(ms)) return "Date to be confirmed";
    if(ms<0) return "Played / past";
    var d=Math.floor(ms/86400000), h=Math.floor((ms%86400000)/3600000), m=Math.floor((ms%3600000)/60000);
    if(d>0) return "In "+d+" day"+(d===1?"":"s")+", "+h+" hr";
    if(h>0) return "In "+h+" hr "+m+" min";
    return "In "+m+" min";
  }
  function viewFixtures(){
    var list=db.fixtures.filter(function(f){ return f.teamId===teamId(); }).sort(function(a,b){ return fixtureDateTime(a)-fixtureDateTime(b); });
    var upcoming=list.filter(function(f){ return fixtureDateTime(f)>=new Date(); });
    var next=upcoming[0];
    var cards=list.map(function(f){
      var isNext=next&&f.id===next.id;
      var link=f.matchId
        ? '<button class="btn btn-outline btn-small" data-act="goto-match" data-id="'+f.matchId+'">View match result</button>'
        : '<button class="btn btn-outline btn-small" data-act="result-from-fx" data-id="'+f.id+'">Record result</button>';
      return '<article class="card'+(isNext?" fixture-next":"")+'">'+
        (f.isSample?'<span class="badge badge-warn">Sample fixture</span> ':"")+
        (isNext?'<span class="badge badge-red">Next match</span>':"")+
        "<h3>"+esc(f.homeTeam)+" vs "+esc(f.awayTeam)+"</h3>"+
        "<p>"+fmtDate(f.date)+" · "+esc(f.time||"")+" · "+esc(f.round)+"<br>"+
        esc(f.venue)+(f.field?", "+esc(f.field):"")+"<br>"+esc(f.competition)+" · "+esc(f.ageGroup)+"</p>"+
        (isNext?'<p class="countdown">'+countdown(f)+"</p>":"<p>"+countdown(f)+"</p>")+
        '<div class="toolbar">'+link+
        '<button class="btn btn-ghost btn-small" data-act="ics-one" data-id="'+f.id+'">Add to calendar (.ics)</button>'+
        '<button class="btn btn-ghost btn-small" data-act="edit-fx" data-id="'+f.id+'">Edit</button>'+
        '<button class="btn btn-ghost btn-small" data-act="del-fx" data-id="'+f.id+'">Delete</button></div></article>';
    }).join("");
    return pageHead("Fixtures","Import a Dribl Events export, or add fixtures by hand",
      '<button class="btn btn-small" data-act="add-fx">Add fixture</button>'+
      '<label class="btn btn-outline btn-small">Import Dribl fixtures (CSV)<input type="file" accept=".csv,text/csv" hidden id="import-dribl"></label>'+
      '<button class="btn btn-ghost btn-small" data-act="ics-all">Download all upcoming .ics</button>')+
      (next?'<p class="note">Next match: <strong>'+esc(next.homeTeam)+" vs "+esc(next.awayTeam)+"</strong> — "+countdown(next)+". Sample fixtures are labelled.</p>":"<p>No upcoming fixtures for this team.</p>")+
      '<div class="warn-note">Dribl has no documented public API. Export events from <strong>app.dribl.com</strong> via Events → Filter → Export → Exports → Download, then import the file here. Automatic sync would need official API access from Dribl or Football Victoria. This tool does not scrape Dribl. A sample CSV is in <code>coach/sample/dribl-fixtures-sample.csv</code>.</div>'+
      '<div class="grid-2" style="margin-top:1rem">'+(cards||"<p>No fixtures yet.</p>")+"</div>";
  }
  function fxForm(f){
    f=f||{date:"",time:"10:00",round:"",homeTeam:"Hume City FC "+team().name+" (sample)",awayTeam:"",venue:"",field:"",competition:"",ageGroup:team().name,isSample:true,matchId:""};
    state.modal="<h2>"+(f.id?"Edit fixture":"Add fixture")+"</h2><form id='fx-form' class='form'><div class='grid-2'>"+
      '<div class="field"><label>Date</label><input name="date" type="date" value="'+esc(f.date)+'" required></div>'+
      '<div class="field"><label>Time</label><input name="time" type="time" value="'+esc(f.time)+'"></div>'+
      '<div class="field"><label>Round</label><input name="round" value="'+esc(f.round)+'"></div>'+
      '<div class="field"><label>Home team</label><input name="homeTeam" value="'+esc(f.homeTeam)+'"></div>'+
      '<div class="field"><label>Away team</label><input name="awayTeam" value="'+esc(f.awayTeam)+'"></div>'+
      '<div class="field"><label>Venue / ground</label><input name="venue" value="'+esc(f.venue)+'"></div>'+
      '<div class="field"><label>Field</label><input name="field" value="'+esc(f.field)+'"></div>'+
      '<div class="field"><label>League / competition</label><input name="competition" value="'+esc(f.competition)+'"></div>'+
      '<div class="field"><label>Age group</label><input name="ageGroup" value="'+esc(f.ageGroup)+'"></div></div>'+
      '<label><input type="checkbox" name="isSample"'+(f.isSample?" checked":"")+"> Mark as sample fixture</label>"+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    document.getElementById("fx-form").addEventListener("submit", function(e){
      e.preventDefault();
      var fom=e.target;
      var rec={teamId:teamId(),date:fom.date.value,time:fom.time.value,round:fom.round.value,homeTeam:fom.homeTeam.value,awayTeam:fom.awayTeam.value,venue:fom.venue.value,field:fom.field.value,competition:fom.competition.value,ageGroup:fom.ageGroup.value,isSample:fom.isSample.checked,matchId:f.matchId||""};
      rec.id=f.id||HCFC.uid("fx");
      if(f.id) db.fixtures=db.fixtures.map(function(x){ return x.id===f.id?rec:x; }); else db.fixtures.push(rec);
      persist(); closeModal(); toast("Fixture saved.");
    });
  }
  function icsFor(list){
    function stamp(d){ function z(n){ return String(n).padStart(2,"0"); } return d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+"T"+z(d.getHours())+z(d.getMinutes())+"00"; }
    var ev=list.map(function(f){
      var start=fixtureDateTime(f); var end=new Date(start.getTime()+90*60000);
      return "BEGIN:VEVENT\nUID:"+f.id+"@hcfc-prototype.local\nDTSTAMP:"+stamp(new Date())+"\nDTSTART;TZID=Australia/Melbourne:"+stamp(start)+"\nDTEND;TZID=Australia/Melbourne:"+stamp(end)+"\nSUMMARY:"+(f.homeTeam+" vs "+f.awayTeam).replace(/\n/g," ")+"\nLOCATION:"+[f.venue,f.field].filter(Boolean).join(", ")+"\nDESCRIPTION:"+(f.isSample?"SAMPLE fixture. ":"")+(f.round||"")+" "+(f.competition||"")+"\nEND:VEVENT";
    }).join("\n");
    return "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//Hume City FC Girls Coach Dashboard//EN\nCALSCALE:GREGORIAN\n"+ev+"\nEND:VCALENDAR\n";
  }
  function normaliseDate(s){
    s=String(s||"").trim();
    var m=s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
    if(m){ var y=m[3].length===2?"20"+m[3]:m[3]; return y+"-"+String(m[2]).padStart(2,"0")+"-"+String(m[1]).padStart(2,"0"); }
    if(/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0,10);
    return s;
  }
  function driblMapper(headers, rows){
    var fields=[["date","Date"],["time","Time"],["round","Round"],["homeTeam","Home team"],["awayTeam","Away team"],["venue","Venue / ground"],["field","Field"],["competition","League / competition"],["ageGroup","Age group"]];
    var saved=db.settings.driblFixtureMap||{};
    function guess(key,label){
      var want=(saved[key]||label).toLowerCase();
      var found=headers.filter(function(h){ return h.toLowerCase()===want || h.toLowerCase().indexOf(want.split(" ")[0])!==-1; })[0];
      return found||saved[key]||"";
    }
    var selects=fields.map(function(f){
      var g=guess(f[0],f[1]);
      var opts=['<option value="">— skip —</option>'].concat(headers.map(function(h){ return "<option"+(h===g?" selected":"")+">"+esc(h)+"</option>"; })).join("");
      return '<div class="field"><label>'+f[1]+'</label><select name="'+f[0]+'">'+opts+"</select></div>";
    }).join("");
    state.modal="<h2>Map Dribl CSV columns</h2><p>Headers in a Dribl export can vary. Map them once; the mapping is saved in this browser.</p>"+
      '<form id="map-form" class="form"><div class="grid-2">'+selects+"</div>"+
      "<p class='help'>First rows preview: "+esc(rows.slice(0,2).map(function(r){ return r.join(" | "); }).join(" / "))+"</p>"+
      '<div class="toolbar"><button class="btn" type="submit">Import fixtures</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    document.getElementById("map-form").addEventListener("submit", function(e){
      e.preventDefault();
      var form=e.target, map={};
      fields.forEach(function(f){ map[f[0]]=form[f[0]].value; });
      db.settings.driblFixtureMap=map;
      var idx={}; headers.forEach(function(h,i){ idx[h]=i; });
      var added=0;
      rows.forEach(function(r){
        function cell(k){ return map[k]&&idx[map[k]]!=null?String(r[idx[map[k]]]||"").trim():""; }
        if(!cell("date")&&!cell("homeTeam")) return;
        db.fixtures.push({ id:HCFC.uid("fx"), teamId:teamId(), date:normaliseDate(cell("date")), time:cell("time")||"10:00",
          round:cell("round"), homeTeam:cell("homeTeam"), awayTeam:cell("awayTeam"), venue:cell("venue"),
          field:cell("field"), competition:cell("competition"), ageGroup:cell("ageGroup")||team().name, isSample:true, matchId:"" });
        added++;
      });
      persist(); closeModal(); toast("Imported "+added+" fixtures (marked sample until you uncheck that).");
    });
  }

  function viewSessions(){
    var plans=db.sessionPlans.filter(function(p){ return p.teamId===teamId(); });
    var cards=plans.map(function(p){
      return '<article class="card" id="plan-'+p.id+'"><span class="badge">Sample / editable</span><h3>'+esc(p.week)+" · "+fmtDate(p.date)+"</h3>"+
        "<p><strong>Focus:</strong> "+esc(p.theme)+"</p>"+
        "<p><strong>Warm-up:</strong> "+esc(p.warmup)+"</p>"+
        "<p><strong>Main activities:</strong><br>"+(p.activities||[]).map(function(a){ return esc(a.duration)+" — "+esc(a.name); }).join("<br>")+"</p>"+
        "<p><strong>Game:</strong> "+esc(p.game)+"<br><strong>Cool-down:</strong> "+esc(p.cooldown)+"<br><strong>Equipment:</strong> "+esc(p.equipment)+"</p>"+
        "<p><strong>Coach notes:</strong> "+esc(p.notes)+"</p>"+
        '<div class="toolbar no-print"><button class="btn btn-ghost btn-small" data-act="edit-plan" data-id="'+p.id+'">Edit</button>'+
        '<button class="btn btn-ghost btn-small" data-act="dup-plan" data-id="'+p.id+'">Duplicate week</button>'+
        '<button class="btn btn-ghost btn-small" data-act="print-plan">Print</button>'+
        '<button class="btn btn-ghost btn-small" data-act="del-plan" data-id="'+p.id+'">Delete</button></div></article>';
    }).join("");
    return pageHead("Weekly session plans","Fill in, duplicate a previous week, or print",
      '<button class="btn btn-small" data-act="add-plan">New plan</button>')+(cards||"<p>No plans yet.</p>");
  }
  function planForm(p){
    p=p||{week:"",date:todayISO(),theme:"",warmup:"",activities:[{name:"",duration:"10 min"},{name:"",duration:"15 min"}],game:"",cooldown:"",equipment:"",notes:""};
    var acts=(p.activities||[]).map(function(a,i){
      return '<div class="grid-2"><div class="field"><label>Activity '+(i+1)+'</label><input name="actn'+i+'" value="'+esc(a.name)+'"></div><div class="field"><label>Duration</label><input name="actd'+i+'" value="'+esc(a.duration)+'"></div></div>';
    }).join("");
    state.modal="<h2>"+(p.id?"Edit plan":"New session plan")+"</h2><form id='plan-form' class='form'>"+
      '<div class="grid-2"><div class="field"><label>Week</label><input name="week" value="'+esc(p.week)+'"></div>'+
      '<div class="field"><label>Date</label><input name="date" type="date" value="'+esc(p.date)+'"></div></div>'+
      '<div class="field"><label>Focus / theme</label><input name="theme" value="'+esc(p.theme)+'"></div>'+
      '<div class="field"><label>Warm-up</label><textarea name="warmup">'+esc(p.warmup)+"</textarea></div>"+acts+
      '<div class="field"><label>Game</label><textarea name="game">'+esc(p.game)+"</textarea></div>"+
      '<div class="field"><label>Cool-down</label><textarea name="cooldown">'+esc(p.cooldown)+"</textarea></div>"+
      '<div class="field"><label>Equipment needed</label><input name="equipment" value="'+esc(p.equipment)+'"></div>'+
      '<div class="field"><label>Coach notes</label><textarea name="notes">'+esc(p.notes)+"</textarea></div>"+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    document.getElementById("plan-form").addEventListener("submit", function(e){
      e.preventDefault();
      var f=e.target, acts2=[], i;
      for(i=0;i<6;i++) if(f["actn"+i]) acts2.push({name:f["actn"+i].value,duration:f["actd"+i].value});
      var rec={teamId:teamId(),week:f.week.value,date:f.date.value,theme:f.theme.value,warmup:f.warmup.value,activities:acts2,game:f.game.value,cooldown:f.cooldown.value,equipment:f.equipment.value,notes:f.notes.value};
      rec.id=p.id||HCFC.uid("sp");
      if(p.id) db.sessionPlans=db.sessionPlans.map(function(x){ return x.id===p.id?rec:x; }); else db.sessionPlans.push(rec);
      persist(); closeModal(); toast("Session plan saved.");
    });
  }

  function viewEquipment(){
    var rows=db.equipment.filter(function(e){ return e.teamId===teamId(); }).map(function(e){
      return "<tr><td>"+esc(e.item)+"</td><td>"+e.quantity+"</td><td>"+esc(e.condition)+"</td><td>"+esc(e.location)+"</td>"+
        '<td><input type="checkbox" data-act="eq-check" data-id="'+e.id+'"'+(e.checked?" checked":"")+"></td>"+
        "<td>"+fmtDate(e.lastChecked)+"</td>"+
        '<td><button class="btn btn-ghost btn-small" data-act="edit-eq" data-id="'+e.id+'">Edit</button> <button class="btn btn-ghost btn-small" data-act="del-eq" data-id="'+e.id+'">Delete</button></td></tr>';
    }).join("");
    return pageHead("Equipment inventory","Checklist for matchday and training",
      '<button class="btn btn-small" data-act="add-eq">Add item</button>')+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Item</th><th>Qty</th><th>Condition</th><th>Location</th><th>Checked</th><th>Last checked</th><th></th></tr></thead><tbody>'+
      (rows||"<tr><td colspan='7'>No items.</td></tr>")+"</tbody></table></div>";
  }
  function eqForm(e){
    e=e||{item:"",quantity:1,condition:"Good",location:"",checked:false,lastChecked:todayISO()};
    state.modal="<h2>"+(e.id?"Edit item":"Add item")+"</h2><form id='eq-form' class='form'><div class='grid-2'>"+
      '<div class="field"><label>Item</label><input name="item" value="'+esc(e.item)+'" required></div>'+
      '<div class="field"><label>Quantity</label><input name="quantity" type="number" min="0" value="'+esc(e.quantity)+'"></div>'+
      '<div class="field"><label>Condition</label><input name="condition" value="'+esc(e.condition)+'"></div>'+
      '<div class="field"><label>Location</label><input name="location" value="'+esc(e.location)+'"></div>'+
      '<div class="field"><label>Last checked</label><input name="lastChecked" type="date" value="'+esc(e.lastChecked)+'"></div></div>'+
      '<label><input type="checkbox" name="checked"'+(e.checked?" checked":"")+"> Checked</label>"+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    document.getElementById("eq-form").addEventListener("submit", function(ev){
      ev.preventDefault();
      var f=ev.target;
      var rec={teamId:teamId(),item:f.item.value,quantity:Number(f.quantity.value||0),condition:f.condition.value,location:f.location.value,checked:f.checked.checked,lastChecked:f.lastChecked.value};
      rec.id=e.id||HCFC.uid("eq");
      if(e.id) db.equipment=db.equipment.map(function(x){ return x.id===e.id?rec:x; }); else db.equipment.push(rec);
      persist(); closeModal(); toast("Equipment item saved.");
    });
  }

  function viewComms(){
    var players=teamPlayers();
    var staleN=players.filter(function(p){ var lc=lastContact(p.id); return !lc||daysBetween(lc.date)>=30; }).length;
    var notesRows=db.developmentNotes.filter(function(n){ var p=playerById(n.playerId); return p&&p.teamId===teamId(); })
      .sort(function(a,b){ return a.date<b.date?1:-1; })
      .map(function(n){ return "<tr><td>"+esc(playerById(n.playerId).name)+"</td><td>"+fmtDate(n.date)+"</td><td>"+esc(n.text)+"</td>"+
        '<td><button class="btn btn-ghost btn-small" data-act="del-note" data-id="'+n.id+'">Delete</button></td></tr>'; }).join("");
    var commRows=db.comms.filter(function(c){ var p=playerById(c.playerId); return p&&p.teamId===teamId(); })
      .sort(function(a,b){ return a.date<b.date?1:-1; })
      .map(function(c){
        var p=playerById(c.playerId); var days=daysBetween(c.date);
        return "<tr class='"+(days>=30?"stale":"")+"'><td>"+esc(p.name)+"</td><td>"+fmtDate(c.date)+"</td><td>"+esc(c.method)+"</td><td>"+esc(c.summary)+"</td><td>"+(c.followUpNeeded?"Yes":"No")+"</td>"+
          '<td><button class="btn btn-ghost btn-small" data-act="del-comm" data-id="'+c.id+'">Delete</button></td></tr>';
      }).join("");
    return pageHead("Communications and development notes", staleN+" families not contacted in 30+ days")+
      '<div class="stats">'+stat(staleN,"Families 30+ days")+"</div>"+
      '<div class="toolbar"><button class="btn btn-small" data-act="add-comm">Log a contact</button><button class="btn btn-outline btn-small" data-act="add-note">Add development note</button></div>'+
      "<h2>Family contact log</h2>"+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Family / player</th><th>Date</th><th>Method</th><th>Summary</th><th>Follow-up</th><th></th></tr></thead><tbody>'+
      (commRows||"<tr><td colspan='6'>No log entries.</td></tr>")+"</tbody></table></div>"+
      "<h2 style='margin-top:1.4rem'>Player development notes</h2>"+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Player</th><th>Date</th><th>Note</th><th></th></tr></thead><tbody>'+
      (notesRows||"<tr><td colspan='4'>No notes.</td></tr>")+"</tbody></table></div>";
  }
  function commForm(){
    var opts=teamPlayers().map(function(p){ return '<option value="'+p.id+'">'+esc(p.name)+"</option>"; }).join("");
    state.modal="<h2>Log a contact</h2><form id='comm-form' class='form'>"+
      '<div class="field"><label>Player / family</label><select name="playerId">'+opts+"</select></div>"+
      '<div class="grid-2"><div class="field"><label>Date</label><input name="date" type="date" value="'+todayISO()+'"></div>'+
      '<div class="field"><label>Method</label><select name="method"><option>Email</option><option>Phone</option><option>In person</option><option>SMS</option></select></div></div>'+
      '<div class="field"><label>Summary</label><textarea name="summary" required></textarea></div>'+
      '<label><input type="checkbox" name="followUpNeeded"> Follow-up needed</label>'+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    document.getElementById("comm-form").addEventListener("submit", function(e){
      e.preventDefault(); var f=e.target;
      db.comms.push({id:HCFC.uid("c"),playerId:f.playerId.value,date:f.date.value,method:f.method.value,summary:f.summary.value,followUpNeeded:f.followUpNeeded.checked});
      persist(); closeModal(); toast("Contact logged.");
    });
  }
  function noteForm(){
    var opts=teamPlayers().map(function(p){ return '<option value="'+p.id+'">'+esc(p.name)+"</option>"; }).join("");
    state.modal="<h2>Development note</h2><form id='note-form' class='form'>"+
      '<div class="field"><label>Player</label><select name="playerId">'+opts+"</select></div>"+
      '<div class="field"><label>Date</label><input name="date" type="date" value="'+todayISO()+'"></div>'+
      '<div class="field"><label>Note</label><textarea name="text" required></textarea></div>'+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    document.getElementById("note-form").addEventListener("submit", function(e){
      e.preventDefault(); var f=e.target;
      db.developmentNotes.push({id:HCFC.uid("dn"),playerId:f.playerId.value,date:f.date.value,text:f.text.value});
      persist(); closeModal(); toast("Note saved.");
    });
  }


  function teamTaskSets(){ return (db.taskSets||[]).filter(function(s){ return s.teamId===teamId(); }); }
  function currentTaskSet(){
    var sets=teamTaskSets();
    if(!sets.length) return null;
    if(state.taskSetId){
      var found=sets.filter(function(s){ return s.id===state.taskSetId; })[0];
      if(found) return found;
    }
    return sets[0];
  }
  function setTasks(setId){ return (db.tasks||[]).filter(function(tk){ return tk.setId===setId; }); }
  function taskDone(setId, taskId, playerId){
    var row=(db.taskProgress||[]).filter(function(x){ return x.setId===setId && x.taskId===taskId && x.playerId===playerId; })[0];
    return !!(row && row.complete);
  }
  function playerTaskPct(setId, playerId){
    var list=setTasks(setId);
    if(!list.length) return { done:0, total:0, pct:0 };
    var done=list.filter(function(tk){ return taskDone(setId, tk.id, playerId); }).length;
    return { done:done, total:list.length, pct:Math.round(done/list.length*100) };
  }
  function teamTaskPct(setId){
    var players=teamPlayers(), list=setTasks(setId);
    var total=players.length*list.length;
    if(!total) return { done:0, total:0, pct:0 };
    var done=0;
    players.forEach(function(p){ list.forEach(function(tk){ if(taskDone(setId, tk.id, p.id)) done++; }); });
    return { done:done, total:total, pct:Math.round(done/total*100) };
  }

  function viewTasks(){
    var sets=teamTaskSets();
    var set=currentTaskSet();
    if(set) state.taskSetId=set.id;
    var setOpts=sets.map(function(s){ return '<option value="'+esc(s.id)+'"'+(set&&s.id===set.id?" selected":"")+'>'+esc(s.name)+'</option>'; }).join("");
    if(!set){
      return pageHead("Player tasks","Create a task set for this team",
        '<button class="btn btn-small" data-act="add-set">New task set</button>')+
        '<p>No task sets yet for this team. Create one, for example a Summer Break Tasks set.</p>';
    }
    var tasks=setTasks(set.id);
    var teamPct=teamTaskPct(set.id);
    var cats={fitness:"Fitness",skills:"Skills",knowledge:"Knowledge",team:"Team"};
    var taskRows=tasks.map(function(tk){
      return '<tr><td><span class="badge">'+esc(cats[tk.category]||tk.category)+'</span></td><td><strong>'+esc(tk.title)+'</strong>'+
        (tk.url?' <a href="'+esc(tk.url)+'" target="_blank" rel="noopener">Video</a>':'')+
        '<br><span class="help">'+esc(tk.description)+'</span></td><td>'+esc(tk.frequency||"")+'</td><td>'+esc(tk.target||"")+'</td><td>'+fmtDate(tk.dueDate)+'</td>'+
        '<td><button class="btn btn-ghost btn-small" data-act="edit-task" data-id="'+tk.id+'">Edit</button> '+
        '<button class="btn btn-ghost btn-small" data-act="del-task" data-id="'+tk.id+'">Delete</button></td></tr>';
    }).join("");
    var heads=tasks.map(function(tk){ return '<th title="'+esc(tk.title)+'">'+esc(tk.title)+'</th>'; }).join("");
    var grid=teamPlayers().map(function(p){
      var pct=playerTaskPct(set.id,p.id);
      var cells=tasks.map(function(tk){
        var on=taskDone(set.id,tk.id,p.id);
        return '<td><input type="checkbox" data-act="task-check" data-set="'+set.id+'" data-tid="'+tk.id+'" data-pid="'+p.id+'"'+(on?" checked":"")+' aria-label="'+esc(p.name)+' — '+esc(tk.title)+'"></td>';
      }).join("");
      return '<tr><td><strong>'+esc(p.name)+'</strong></td>'+cells+'<td><strong>'+pct.done+'/'+pct.total+' ('+pct.pct+'%)</strong></td></tr>';
    }).join("");
    return pageHead("Player tasks", esc(set.name)+" · source: "+esc(set.source||"Coach"))+
      '<div class="filters"><label>Task set <select id="task-set-switch">'+setOpts+"</select></label>"+
      '<button class="btn btn-small" data-act="add-set">New set</button>'+
      '<button class="btn btn-outline btn-small" data-act="edit-set">Edit set</button>'+
      '<button class="btn btn-ghost btn-small" data-act="del-set">Delete set</button>'+
      '<button class="btn btn-outline btn-small" data-act="add-task">Add task</button></div>'+
      '<div class="stats">'+stat(teamPct.pct+"%","Team complete")+stat(teamPct.done+"/"+teamPct.total,"Tasks ticked")+stat(teamPlayers().length,"Players")+stat(tasks.length,"Tasks in this set")+"</div>"+
      '<div class="card" style="margin-bottom:1rem"><p style="white-space:pre-wrap;margin:0">'+esc(set.notes||"")+'</p></div>'+
      '<h2>Completion grid</h2>'+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Player</th>'+heads+"<th>% complete</th></tr></thead><tbody>"+
      (grid||"<tr><td>No players.</td></tr>")+"</tbody></table></div>"+
      "<h2 style='margin-top:1.4rem'>Task list</h2>"+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Category</th><th>Task</th><th>Frequency</th><th>Target</th><th>Due</th><th></th></tr></thead><tbody>'+
      (taskRows||"<tr><td colspan='6'>No tasks yet.</td></tr>")+"</tbody></table></div>";
  }
  function setForm(s){
    s=s||{name:"",source:"",dueDate:"",notes:""};
    state.modal="<h2>"+(s.id?"Edit task set":"New task set")+"</h2><form id='set-form' class='form'>"+
      '<div class="field"><label>Name</label><input name="name" required value="'+esc(s.name)+'" placeholder="Summer Break Tasks"></div>'+
      '<div class="grid-2"><div class="field"><label>Source</label><input name="source" value="'+esc(s.source)+'" placeholder="U11 Girls coaching staff"></div>'+
      '<div class="field"><label>Default due date</label><input name="dueDate" type="date" value="'+esc(s.dueDate||"")+'"></div></div>'+
      '<div class="field"><label>Notes for families</label><textarea name="notes">'+esc(s.notes)+"</textarea></div>"+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    document.getElementById("set-form").addEventListener("submit", function(e){
      e.preventDefault();
      var f=e.target;
      var rec={ teamId:teamId(), name:f.name.value, source:f.source.value, dueDate:f.dueDate.value, notes:f.notes.value };
      rec.id=s.id||HCFC.uid("ts");
      if(s.id) db.taskSets=db.taskSets.map(function(x){ return x.id===s.id?Object.assign({},x,rec):x; });
      else { if(!db.taskSets) db.taskSets=[]; db.taskSets.push(rec); }
      state.taskSetId=rec.id;
      persist(); closeModal(); toast("Task set saved.");
    });
  }
  function taskForm(tk){
    var set=currentTaskSet();
    tk=tk||{title:"",category:"fitness",description:"",frequency:"At least twice a week",target:"",dueDate:(set&&set.dueDate)||"",url:""};
    state.modal="<h2>"+(tk.id?"Edit task":"Add task")+"</h2><form id='task-form' class='form'>"+
      '<div class="field"><label>Title</label><input name="title" required value="'+esc(tk.title)+'"></div>'+
      '<div class="grid-2"><div class="field"><label>Category</label><select name="category"><option value="fitness">Fitness</option><option value="skills">Skills</option><option value="knowledge">Knowledge</option><option value="team">Team</option></select></div>'+
      '<div class="field"><label>Due date</label><input name="dueDate" type="date" value="'+esc(tk.dueDate||"")+'"></div></div>'+
      '<div class="field"><label>Description</label><textarea name="description">'+esc(tk.description)+"</textarea></div>"+
      '<div class="grid-2"><div class="field"><label>Frequency</label><input name="frequency" value="'+esc(tk.frequency)+'"></div>'+
      '<div class="field"><label>Target</label><input name="target" value="'+esc(tk.target)+'"></div></div>'+
      '<div class="field"><label>Video or link (optional)</label><input name="url" value="'+esc(tk.url||"")+'"></div>'+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    var f=document.getElementById("task-form"); f.category.value=tk.category||"fitness";
    f.addEventListener("submit", function(e){
      e.preventDefault();
      var rec={ setId:set.id, title:f.title.value, category:f.category.value, description:f.description.value, frequency:f.frequency.value, target:f.target.value, dueDate:f.dueDate.value, url:f.url.value };
      rec.id=tk.id||HCFC.uid("tk");
      if(tk.id) db.tasks=db.tasks.map(function(x){ return x.id===tk.id?rec:x; });
      else { if(!db.tasks) db.tasks=[]; db.tasks.push(rec); }
      persist(); closeModal(); toast("Task saved.");
    });
  }

  function buildReport(p, comment){
    var att=attendanceFor(p.id), lines=[];
    lines.push("Hume City FC Girls Program — player progress report (SAMPLE / PROTOTYPE)");
    lines.push("Team: "+team().name);
    lines.push("Player: "+p.name);
    lines.push("Date: "+fmtDate(todayISO()));
    lines.push("");
    lines.push("Attendance: "+att.present+" of "+att.total+" sessions ("+att.pct+"%)");
    lines.push("");
    lines.push("Fitness changes (sample measurements):");
    db.metrics.forEach(function(m){
      var first,last,firstN,lastN;
      db.periods.forEach(function(per){
        var a=assessment(p.id,per.id,m.id);
        if(a&&a.value!==""&&a.value!=null){ if(first==null){ first=a.value; firstN=per.name; } last=a.value; lastN=per.name; }
      });
      var ch=changeInfo(first,last,m.lowerIsBetter);
      var arrow=!ch||ch.same?"→":(ch.improved?"▲ improved":"▼ declined");
      var pct=ch?(ch.pct>0?"+":"")+ch.pct+"%":"n/a";
      lines.push("- "+m.name+" ("+m.unit+"): "+(first!=null?first:"—")+" ("+(firstN||"")+") → "+(last!=null?last:"—")+" ("+(lastN||"")+")  "+arrow+"  vs first "+pct+(m.lowerIsBetter?" (lower is better)":" (higher is better)"));
    });
    lines.push("");
    var setsForTeam=teamTaskSets();
    if(setsForTeam.length){
      lines.push("Player tasks:");
      setsForTeam.forEach(function(s){
        var pct=playerTaskPct(s.id, p.id);
        lines.push("- "+s.name+": "+pct.done+" of "+pct.total+" complete ("+pct.pct+"%)");
        setTasks(s.id).forEach(function(tk){
          lines.push("    "+(taskDone(s.id,tk.id,p.id)?"[x]":"[ ]")+" "+tk.title+(tk.category?" ("+tk.category+")":""));
        });
      });
      lines.push("");
    }
    var ap=periodById(assessPeriodId())||periodList().filter(function(per){ return (db.testResults||[]).some(function(r){ return r.periodId===per.id && r.playerId===p.id; }); }).pop();
    if(ap && testsList().length){
      var mapsR=rankMaps(ap.id, teamPlayers());
      var attR=attendanceForPeriod(p.id, ap);
      var cardR=reportCardRec(p.id, ap.id);
      lines.push("Fitness tests & assessment — "+ap.name+" ("+periodDateLabel(ap)+"):");
      lines.push("Overall rating: "+((cardR&&cardR.overallRating)||"—"));
      lines.push("Attendance: Train "+attR.train.pct+"%, Games "+attR.games.pct+"%");
      lines.push("Fitness ranking: "+(mapsR.fitness[p.id]?nth(mapsR.fitness[p.id]):"—")+" | Ball skills ranking: "+(mapsR.ball[p.id]?nth(mapsR.ball[p.id]):"—")+" | Overall: "+(mapsR.overall[p.id]?nth(mapsR.overall[p.id]):"—"));
      testsList().forEach(function(t){
        var r=testResult(p.id, ap.id, t.id);
        var rank=mapsR.perTest[t.id]?mapsR.perTest[t.id][p.id]:null;
        lines.push("  - "+t.name+": "+(r&&r.value!=null&&r.value!==""?r.value:"—")+(t.unit?" "+t.unit:"")+"  ranked "+(rank?nth(rank):"—")+(r&&r.carriedForward?" (carried forward)":""));
      });
      if(cardR&&cardR.notes) lines.push("Notes: "+cardR.notes);
      lines.push("");
    }
    lines.push("Coach comment:");
    lines.push(comment||"[Add a comment]");
    lines.push("");
    lines.push("Concerns or feedback: "+tdLabel()+", "+td().email+". "+policiesNote());
    lines.push("This is a prototype report generated from sample data. It is not an official club communication.");
    return lines.join("\n");
  }
  function reportHTML(p, comment){
    return "<!DOCTYPE html><html lang='en-AU'><head><meta charset='utf-8'><title>Report — "+esc(p.name)+"</title></head><body style='font-family:Segoe UI,Arial,sans-serif;max-width:720px;margin:2rem auto;color:#1A1214'>"+
      "<p style='background:#FFF6D8;padding:.6rem 1rem'>SAMPLE / PROTOTYPE REPORT</p>"+
      "<h1>Hume City FC Girls Program</h1><h2>"+esc(p.name)+" · "+esc(team().name)+"</h2>"+
      '<pre class="report-pre" style="white-space:pre-wrap;font-family:inherit">'+esc(buildReport(p,comment))+"</pre></body></html>";
  }
  function viewReports(){
    var opts=['<option value="">— Choose a player —</option>'].concat(teamPlayers().map(function(p){ return '<option value="'+p.id+'">'+esc(p.name)+"</option>"; })).join("");
    return pageHead("Email reports","Preview a summary, then open it in your email program")+
      '<div class="warn-note">"Send" opens a mailto: message to the player or parent address. Bulk send uses BCC, or you can send one at a time. Real automated sending needs a backend or an email service such as Resend, SendGrid or Microsoft 365.</div>'+
      '<form id="report-form" class="card form">'+
      '<div class="field"><label>Player</label><select name="playerId">'+opts+"</select></div>"+
      '<div class="field"><label>Coach comment</label><textarea name="comment" placeholder="[Comment for the family]"></textarea></div>'+
      '<div class="toolbar"><button class="btn" type="button" data-act="preview-report">Preview report</button>'+
      '<button class="btn btn-outline" type="button" data-act="preview-bulk">Preview whole team</button></div></form>'+
      '<div class="note" style="margin-top:1rem">For the club-style report card and the quarterly fitness battery, use the <button type="button" class="btn btn-ghost btn-small" data-act="tab" data-tab="assessment">Assessment</button> tab. Reports there open as a printable view or an email draft — nothing is sent automatically.</div>';
  }
  function openReportModal(players, comment, bulk){
    var text=players.map(function(p){ return buildReport(p,comment); }).join("\n\n-----\n\n");
    var emails=[];
    players.forEach(function(p){ if(p.email) emails.push(p.email); if(p.guardian1&&p.guardian1.email) emails.push(p.guardian1.email); });
    state._report={players:players,text:text,emails:emails,comment:comment,bulk:!!bulk};
    state.modal="<h2>Report preview</h2><p class='help'>Sample / prototype report. Check addresses before you send.</p>"+
      '<pre class="report-pre" style="white-space:pre-wrap;padding:1rem;border-radius:8px;max-height:40vh;overflow:auto">'+esc(text)+"</pre>"+
      '<div class="toolbar">'+
      '<button class="btn" data-act="mailto-report">Send (opens email)</button>'+
      '<button class="btn btn-outline" data-act="copy-report">Copy report</button>'+
      '<button class="btn btn-outline" data-act="dl-report">Download report (HTML)</button>'+
      '<button class="btn btn-ghost" data-act="close-modal">Close</button></div>'+
      '<p class="help">After sending, you can add a communication log entry automatically.</p>';
    render(true);
  }

  function viewSettings(){
    var per=db.periods.map(function(p){
      return '<tr><td><input data-act="per" data-id="'+p.id+'" data-k="name" value="'+esc(p.name)+'"></td>'+
        '<td><input data-act="per" data-id="'+p.id+'" data-k="start" type="date" value="'+esc(p.start)+'"></td>'+
        '<td><input data-act="per" data-id="'+p.id+'" data-k="end" type="date" value="'+esc(p.end)+'"></td>'+
        '<td><button class="btn btn-ghost btn-small" data-act="del-per" data-id="'+p.id+'">Remove</button></td></tr>';
    }).join("");
    var met=db.metrics.map(function(m){
      return '<tr><td><input data-act="met" data-id="'+m.id+'" data-k="name" value="'+esc(m.name)+'"></td>'+
        '<td><input data-act="met" data-id="'+m.id+'" data-k="unit" value="'+esc(m.unit)+'"></td>'+
        '<td><select data-act="met" data-id="'+m.id+'" data-k="lowerIsBetter"><option value="false"'+(!m.lowerIsBetter?" selected":"")+">Higher is better</option><option value=\"true\""+(m.lowerIsBetter?" selected":"")+">Lower is better</option></select></td>"+
        '<td><button class="btn btn-ghost btn-small" data-act="del-met" data-id="'+m.id+'">Remove</button></td></tr>';
    }).join("");
    var coachRows=(clubCoaches()||[]).map(function(c){
      var tm=(db.teams||[]).filter(function(x){ return x.id===c.teamId; })[0];
      var scope=c.canViewAll?"All teams":(tm?tm.name:"—");
      return "<tr><td>"+coachAvatar(c.id,32)+esc(c.name)+"</td><td>"+esc(c.role)+"</td><td>"+esc(scope)+"</td><td>"+esc(c.email)+" <span class=\"help\">(placeholder)</span></td><td>"+esc(c.phone)+"</td></tr>";
    }).join("");
    var testRows=(testsList()||[]).map(function(t){
      return '<tr><td><input data-act="test-meta" data-id="'+t.id+'" data-k="name" value="'+esc(t.name)+'"></td>'+
        '<td><select data-act="test-meta" data-id="'+t.id+'" data-k="group"><option value="fitness"'+(t.group==="fitness"?" selected":"")+">Fitness</option><option value=\"ball\""+(t.group==="ball"?" selected":"")+">Ball skills</option></select></td>"+
        '<td><input data-act="test-meta" data-id="'+t.id+'" data-k="unit" value="'+esc(t.unit)+'"></td>'+
        '<td><select data-act="test-meta" data-id="'+t.id+'" data-k="lowerIsBetter"><option value="false"'+(!t.lowerIsBetter?" selected":"")+">Higher is better</option><option value=\"true\""+(t.lowerIsBetter?" selected":"")+">Lower is better</option></select></td>"+
        '<td><button class="btn btn-ghost btn-small" data-act="del-test" data-id="'+t.id+'">Remove</button></td></tr>';
    }).join("");
    return pageHead("Settings","Periods, tests, sizes, contacts and backup")+
      "<h2>Club contacts</h2>"+
      '<p class="help">Technical Director details confirmed by the club. Coach emails and phone numbers are placeholders only — no personal addresses are stored here.</p>'+
      '<div class="card" style="margin-bottom:1rem"><p><strong>'+esc(tdLabel())+'</strong><br>Email: <a href="mailto:'+esc(td().email)+'">'+esc(td().email)+"</a></p><p>"+esc(policiesNote())+"</p></div>"+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Role</th><th>Sees</th><th>Email</th><th>Phone</th></tr></thead><tbody>'+
      coachRows+"</tbody></table></div>"+

      "<h2>Assessment periods</h2><p class='help'>Default is Previous plus Q1–Q4 (Interim and Mid Season named to match the club report card periods). Rename, change dates, or add periods at any time.</p>"+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Start</th><th>End</th><th></th></tr></thead><tbody>'+per+"</tbody></table></div>"+
      '<p><button class="btn btn-outline btn-small" data-act="add-per">Add period</button></p>'+
      "<h2>Fitness test battery</h2>"+
      '<p class="help">Seven fitness tests and four ball-skill tests used on the Assessment tab and report cards. Names, units and direction are editable.</p>'+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Group</th><th>Unit</th><th>Direction</th><th></th></tr></thead><tbody>'+testRows+"</tbody></table></div>"+
      '<p><button class="btn btn-outline btn-small" data-act="add-test">Add test</button></p>'+
      "<h2>Additional fitness metrics</h2>"+
      '<p class="help">Optional extra measures shown on the Fitness tab only.</p>'+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Unit</th><th>Direction</th><th></th></tr></thead><tbody>'+met+"</tbody></table></div>"+
      '<p><button class="btn btn-outline btn-small" data-act="add-met">Add metric</button></p>'+
      "<h2>Uniform sizes</h2><p><input id='sizes' value='"+esc(db.settings.uniformSizes.join(", "))+"' style='width:min(32rem,100%)'> <button class='btn btn-outline btn-small' data-act='save-sizes'>Save sizes</button></p>"+
      "<h2>Backup</h2><div class='toolbar'>"+
      '<button class="btn btn-outline" data-act="export-json">Export JSON</button>'+
      '<label class="btn btn-outline">Import JSON<input type="file" accept="application/json,.json" hidden id="import-json"></label>'+
      '<button class="btn btn-ghost" data-act="reset">Reset sample data</button>'+
      '<button class="btn btn-ghost" data-act="clear">Clear all data</button></div>'+
      '<div class="sensitive-note" style="margin-top:1rem"><strong>Privacy.</strong> This prototype stores everything in localStorage in this browser. The players in a real program include minors. Production needs authentication, a hosted database, consent, and consideration of the Australian Privacy Act. Medical notes need tighter restriction and encryption. Do not put real personal data in this pack.</div>';
  }


  function daveNote(){
    return '<p class="note">Layout and patterns follow David Crisp’s 2026 Under 14 Girls Google files — the parent-role grid, the shared workbook, and the league campaign diary. This team book is only visible after login and is stored encrypted in this demo.</p>';
  }
  function tabList(){
    var tabs = TABS.slice();
    if(isDaveTeam()){
      var i=0;
      for(;i<tabs.length;i++){ if(tabs[i][0]==="campaign") break; }
      tabs.splice(i+1, 0, ["winpct","Win %"], ["goals","Goals &amp; Assists"], ["subs","Subs &amp; Positions"]);
      var r=0;
      for(;r<tabs.length;r++){ if(tabs[r][0]==="roster") break; }
      tabs.splice(r+1, 0, ["past","Past players"]);
    }
    return tabs;
  }
  function davePlayer(id){
    var p=playerById(id);
    return p||{id:id,name:id};
  }
  function fmtShortDate(iso){
    if(!iso) return "";
    var p=String(iso).split("-");
    if(p.length!==3) return esc(iso);
    return esc(p[2]+"/"+p[1]);
  }
  function codesHtml(codes){
    return (codes||[]).map(function(c){ return '<span class="role-code role-'+esc(c)+'">'+esc(c)+'</span>'; }).join(" ");
  }

  function viewDaveDuties(){
    var d=daveData();
    var matches=d.roleMatches||[];
    var players=(d.players||[]).filter(function(p){ return p.onMatchGrid!==false; });
    var legend=(d.roleLegend||[]).map(function(x){ return '<span class="role-code role-'+esc(x.code)+'">'+esc(x.code)+'</span> '+esc(x.label); }).join(" · ");
    var dateRow="<tr><th class=\"sticky\">Date</th>"+matches.map(function(m){ return '<th class="'+(m.schoolHoliday?"holiday":"")+'">'+fmtShortDate(m.date)+"</th>"; }).join("")+"</tr>";
    var oppRow="<tr><th class=\"sticky\">Opponent</th>"+matches.map(function(m){ return '<th class="'+(m.schoolHoliday?"holiday":"")+'">'+esc(m.opponent||"")+"</th>"; }).join("")+"</tr>";
    var haRow="<tr><th class=\"sticky\">H / A / time</th>"+matches.map(function(m){ return '<th class="'+(m.schoolHoliday?"holiday":"")+'">'+esc(m.ha||"")+"</th>"; }).join("")+"</tr>";
    var body=players.map(function(p){
      var cells=matches.map(function(m){
        var a=(m.assignments||[]).filter(function(x){ return x.playerId===p.id; })[0];
        return '<td class="'+(m.schoolHoliday?"holiday":"")+'">'+(a?codesHtml(a.codes):"")+"</td>";
      }).join("");
      return '<tr><th class="sticky">'+esc(p.name)+' <span class="muted">#'+esc(String(p.squadNo||""))+'</span><br><span class="muted">C × '+(p.timesCaptain||0)+"</span></th>"+cells+"</tr>";
    }).join("");
    var refRow="<tr><th class=\"sticky\">Referee source</th>"+matches.map(function(m){ return '<td class="'+(m.schoolHoliday?"holiday":"")+'">'+esc(m.refSource||"")+"</td>"; }).join("")+"</tr>";
    return pageHead("Food, Ref, POTM &amp; Parent Roles","Player-by-match duty grid: Food, Captain, Referee, Lines person and Video. Sample names only.")+
      daveNote()+
      '<p class="help">Codes: '+legend+'. Highlighted columns are school-holiday weeks. "Times captain" (C ×) is the season count from the sheet. The bottom row is who supplied the referee that week.</p>'+
      '<div class="table-wrap sheet-wrap"><table class="data sheet-grid"><thead>'+dateRow+oppRow+haRow+"</thead><tbody>"+body+refRow+"</tbody></table></div>";
  }

  function viewDaveCampaignOld(){
    var d=daveData();
    var header=d.campaignHeader||{};
    var stats=(header.lines||[]).map(function(line){ return '<li>'+esc(line)+"</li>"; }).join("");
    var cards=(d.campaignMatches||[]).map(function(b){
      function field(label,val){
        if(!val) return "";
        return '<div class="campaign-field"><dt>'+esc(label)+"</dt><dd>"+esc(val)+"</dd></div>";
      }
      return '<article class="campaign-card'+(b.afterReset?" is-reset":"")+'">'+
        "<h3>"+esc(b.heading||"")+"</h3>"+
        '<div class="campaign-meta">'+
          field("Final score", b.score)+
          field("Half time", b.halfTime)+
          field("Goals", b.goals)+
          field("Assists", b.assists)+
          field("Captain", b.captain)+
          field("Players of the match", b.potm)+
          field("Ref", b.ref)+
          field("Lines person", b.lines)+
          field("Video", b.video)+
          field("Time on pitch", b.timeOnPitch)+
          field("Half-time fruit", b.fruit)+
          field("Absences", b.absences)+
          field("Injuries", b.injuries)+
          field("Opposition coaches", b.oppCoaches)+
        "</div>"+
        (b.insights?field("Insights", b.insights):"")+
        (b.highlights?field("Highlights", b.highlights):"")+
        (b.lessons?field("Lessons", b.lessons):"")+
      "</article>";
    }).join("");
    return pageHead("League Campaign","Match-by-match 2026 league diary, including phase totals and the after-reset rounds. Sample names only.")+
      daveNote()+
      '<div class="campaign-summary"><h2>Season totals</h2><ul>'+stats+"</ul></div>"+
      cards;
  }

  function viewWinPct(){
    var d=daveData();
    if(!isDaveTeam()) return pageHead("Win %","Competition record")+'<p class="help">This view is set up for the Under 14 Girls.</p>';
    var rows=(d.winPct||[]).map(function(w){
      var cls=String(w.season).toLowerCase()==="career"?" class=\"is-total\"":"";
      return "<tr"+cls+"><th>"+esc(w.season)+"</th><td>"+(w.winPct!=null?w.winPct+"%":"")+"</td><td>"+esc(String(w.played??""))+"</td><td>"+esc(String(w.won??""))+"</td><td>"+esc(String(w.drew??""))+"</td><td>"+esc(String(w.lost??""))+"</td><td>"+esc(String(w.goalsFor??""))+"</td><td>"+esc(String(w.goalsAgainst??""))+"</td><td>"+esc(String(w.goalDiff??""))+"</td><td>"+esc(String(w.cleanSheets??""))+"</td><td>"+esc(w.note||"")+"</td></tr>";
    }).join("");
    return pageHead("Win % — Competition Matches","Season and career record from the shared Under 14 workbook. Team totals only.")+
      daveNote()+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Season</th><th>Win %</th><th>Played</th><th>Won</th><th>Drew</th><th>Lost</th><th>Goals for</th><th>Goals against</th><th>Goal diff</th><th>Clean sheets</th><th>Note</th></tr></thead><tbody>'+rows+"</tbody></table></div>";
  }

  function viewGoalsOld(){
    var d=daveData();
    if(!isDaveTeam()) return pageHead("Goals &amp; Assists","")+'<p class="help">This view is set up for the Under 14 Girls.</p>';
    var matches=(d.matchList||[]).filter(function(m){ return m.opponent && !/^CUR$/i.test(m.opponent) && !/BYE/i.test(m.opponent); });
    var byId={};
    (d.goals||[]).forEach(function(g){ byId[g.playerId]=g; });
    var players=(d.players||[]).filter(function(p){ return byId[p.id]; });
    players.sort(function(a,b){ return (byId[b.id].goalTotal||0)-(byId[a.id].goalTotal||0); });
    var head="<tr><th class=\"sticky\">Player</th><th>G</th><th>A</th>"+matches.map(function(m){ return "<th>"+fmtShortDate(m.date)+"<br>"+esc(m.opponent)+"<br>"+esc(m.score||"")+"</th>"; }).join("")+"</tr>";
    var body=players.map(function(p){
      var g=byId[p.id];
      var cells=matches.map(function(m){
        var key=m.date+"|"+m.opponent;
        // keys in data may have 2026 vs slight opponent typo — try date prefix
        var gv=g.goals[key], av=g.assists[key];
        if(gv==null && av==null){
          Object.keys(g.goals||{}).forEach(function(k){ if(k.indexOf(m.date)===0) gv=g.goals[k]; });
          Object.keys(g.assists||{}).forEach(function(k){ if(k.indexOf(m.date)===0) av=g.assists[k]; });
        }
        var bits=[];
        if(gv) bits.push('<span class="role-code role-C">'+gv+"G</span>");
        if(av) bits.push('<span class="role-code role-F">'+av+"A</span>");
        return "<td>"+bits.join(" ")+"</td>";
      }).join("");
      return '<tr><th class="sticky">'+esc(p.name)+"</th><td><strong>"+g.goalTotal+"</strong></td><td>"+g.assistTotal+"</td>"+cells+"</tr>";
    }).join("");
    return pageHead("Goals &amp; Assists","Per-match goals (G) and assists (A) from the shared workbook, including friendlies and cup games. Sample names only.")+
      daveNote()+
      '<p class="help">A few score cells in the original sheet were stored as dates (for example 6-1 became 6 January). Those have been read back as scores. League reports on the Season Campaign tab are the match-day write-up if a total differs.</p>'+
      '<div class="table-wrap sheet-wrap"><table class="data sheet-grid"><thead>'+head+"</thead><tbody>"+body+"</tbody></table></div>";
  }

  function viewSubs(){
    var d=daveData();
    if(!isDaveTeam()) return pageHead("Subs &amp; Positions","")+'<p class="help">This view is set up for the Under 14 Girls.</p>';
    var bands=d.subsTimeBands||[];
    var planRows=(d.subsPlan||[]).map(function(r){
      var slots=(r.slots||[]).map(function(nm){ return "<td>"+esc(nm||"")+"</td>"; }).join("");
      return "<tr><th class=\"sticky\">"+esc(r.position)+"</th>"+slots+"<td>"+esc(r.minutes||"")+"</td><td>"+esc(r.note||"")+"</td></tr>";
    }).join("");
    var posRows=(d.positions||[]).map(function(r){
      var backs=(r.backups||[]).map(function(nm){ return "<td>"+esc(nm||"")+"</td>"; }).join("");
      while((r.backups||[]).length<3 && false){}
      return "<tr><th>"+esc(r.position)+"</th><td>"+esc(r.primary||"")+"</td>"+backs+"<td>"+esc(r.note||"")+"</td></tr>";
    }).join("");
    return pageHead("Subs &amp; Positions","A 30-minute-half rotation plan and a draft two-positions-each sheet. Sample names only.")+
      daveNote()+
      "<h2>Subs plan 2026</h2>"+
      '<p class="help">Time on the pitch is planned in 10-minute buckets for a squad of 11. The original sheet labelled one flank "Ring Wing"; it is shown here as Right Wing.</p>'+
      '<div class="table-wrap"><table class="data sheet-grid"><thead><tr><th class="sticky">Position</th>'+bands.map(function(b){ return "<th>"+esc(b)+"</th>"; }).join("")+"<th>Minutes</th><th>Note</th></tr></thead><tbody>"+planRows+"</tbody></table></div>"+
      "<h2>Two positions each (draft)</h2>"+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Position</th><th>Primary</th><th>Backup 1</th><th>Backup 2</th><th>Backup 3</th><th>Coach note</th></tr></thead><tbody>'+posRows+'</tbody></table></div>';
  }

  function viewDaveTrackingOld(){
    var d=daveData();
    var dates=d.trainingDates||[];
    var byId={};
    (d.training||[]).forEach(function(r){ byId[r.playerId]=r; });
    var players=(d.players||[]).filter(function(p){ return byId[p.id]; });
    var legend=(d.trainingLegend||[]).map(function(x){ return '<span class="att-pill att-'+esc(x.code)+'">'+esc(x.code)+"</span> "+esc(x.label); }).join(" · ");
    var head="<tr><th class=\"sticky\">Player</th><th>2026</th><th>2026 %</th><th>Tot</th><th>Tot %</th><th>No</th><th>Miss</th>"+dates.map(function(dt){ return "<th>"+fmtShortDate(dt.date)+"</th>"; }).join("")+"</tr>";
    var body=players.map(function(p){
      var r=byId[p.id];
      var marks={};
      (r.marks||[]).forEach(function(m){ marks[m.date]=m.code; });
      var cells=dates.map(function(dt){
        var c=marks[dt.date]||"";
        return '<td class="att-'+esc(c)+'">'+esc(c)+"</td>";
      }).join("");
      return '<tr><th class="sticky">'+esc(p.name)+"</th><td>"+esc(String(r.y2026??""))+"</td><td>"+esc(r.pct2026!=null?r.pct2026+"%":"")+"</td><td>"+esc(String(r.tot??""))+"</td><td>"+esc(r.pctTot!=null?r.pctTot+"%":"")+"</td><td>"+esc(String(r.no??""))+"</td><td>"+esc(String(r.miss??""))+"</td>"+cells+"</tr>";
    }).join("");
    return pageHead("Training Attendance","Session-by-session marks from the shared workbook, plus 2026 and all-season totals. Sample names only.")+
      daveNote()+
      '<p class="help">Codes: '+legend+'. The original sheet did not include a written legend; these labels are inferred from how the letters were used (Y present, A absent, S sick, I injured, N not available).</p>'+
      '<div class="table-wrap sheet-wrap"><table class="data sheet-grid"><thead>'+head+"</thead><tbody>"+body+"</tbody></table></div>";
  }

  function viewDaveRosterExtra(base){
    var d=daveData();
    var players=teamPlayers();
    var rows=players.map(function(p){
      var g=p.guardian1||{};
      var med=p.medicalNotes||"";
      return "<tr><td><strong>"+playerLink(p)+'</strong><br><span class="muted">#'+esc(String(p.squadNo||""))+(p.onMatchGrid===false?" · not on match-day grid":"")+"</span></td>"+
        "<td>"+esc(p.dob||"")+"</td>"+
        "<td>"+esc(g.name||"")+(g.contact?"<br>Contact: "+esc(g.contact):"")+"</td>"+
        "<td>"+esc(p.mobile||g.phone||"")+"<br>"+esc(p.email||g.email||"")+"</td>"+
        "<td>"+esc(p.kitSize||"")+"</td>"+
        "<td>"+esc(p.coming||"")+"</td>"+
        "<td>"+esc(p.kitReceived||"")+"</td>"+
        "<td>"+esc(p.kitNote||"")+(p.positionNote?"<br>"+esc(p.positionNote):"")+"</td>"+
        "<td>"+esc(med)+"</td>"+
        "<td>"+esc(String(p.timesCaptain||0))+"</td>"+
        '<td><button class="btn btn-ghost btn-small" data-act="edit-player" data-id="'+p.id+'">Edit</button></td></tr>';
    }).join("");
    return pageHead("Player List", players.length+" sample players — squad, kit and family contacts")+
      daveNote()+
      '<p class="help">Contact details, dates of birth, kit notes and medical notes come from the Under 14 Girls team book and are only shown after login.</p>'+
      '<div class="toolbar"><button class="btn btn-small" data-act="add-player">Add player</button></div>'+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Player</th><th>DOB</th><th>Parent / contact</th><th>Mobile / email</th><th>Kit size</th><th>Coming</th><th>Kit received</th><th>Kit / role note</th><th>Medical / notes</th><th>Times captain</th><th></th></tr></thead><tbody>'+
      (rows||'<tr><td colspan="11">No players yet.</td></tr>')+"</tbody></table></div>";
  }

    function render(keepModal){
    if(isDaveArea() && !daveUnlocked()){
      document.body.className="coach theme-dark dave-locked";
      document.getElementById("app").innerHTML=viewDaveLogin();
      bind();
      bindDaveLogin();
      return;
    }
    document.body.className="coach theme-dark";
    var view={ roster:viewRoster, tracking:viewTracking, fees:viewFeesUniform, duties:viewDuties, campaign:viewCampaign, winpct:viewWinPct, goals:viewGoals, subs:viewSubs, training:viewTraining, assessment:viewAssessment, fitness:viewFitness, tasks:viewTasks, medical:viewMedical, matches:viewMatches, fixtures:viewFixtures, sessions:viewSessions, equipment:viewEquipment, comms:viewComms, reports:viewReports, settings:viewSettings }[state.tab]||viewRoster;
    if(state.pastId && isDaveTeam()) view=viewPastProfile;
    else if(state.profileId) view=viewProfile;
    else if(state.tab==="past") view=isDaveTeam()?viewPastPlayers:viewRoster;
    document.getElementById("app").innerHTML=shell(view());
    bind();
    (function(){ var tb=document.querySelector(".tabbar"); var on=tb&&tb.querySelector(".is-active"); if(tb&&on&&tb.scrollWidth>tb.clientWidth+2){ var a=on.offsetLeft-tb.offsetLeft; if(a<tb.scrollLeft||a+on.offsetWidth>tb.scrollLeft+tb.clientWidth){ tb.scrollLeft=Math.max(0,a-(tb.clientWidth-on.offsetWidth)/2); } } })();
  }

  function importRosterFile(file){
    var reader=new FileReader();
    reader.onload=function(){
      var rows=parseCSV(String(reader.result)); if(!rows.length) return;
      var h=rows[0].map(function(x){ return x.toLowerCase(); });
      function col(name){ return h.indexOf(name); }
      rows.slice(1).forEach(function(r){
        db.players.push({ id:HCFC.uid("pl"), teamId:teamId(),
          name:r[col("player name")]||r[col("name")]||r[0]||"Sample Player",
          email:r[col("player email")]||r[col("email")]||r[1]||"sample@example.com",
          guardian1:{name:r[col("guardian name")]||"",relationship:r[col("relationship")]||"Parent",email:r[col("guardian email")]||r[col("parent email")]||"",phone:r[col("phone")]||""},
          guardian2:{name:"",relationship:"",email:"",phone:""},
          feeStatus:"Unpaid",feeAmount:0,feeDate:"",uniformOrder:"Not ordered",uniformCollection:"Not collected",uniformSize:db.settings.uniformSizes[0] });
      });
      persist(); toast("Player list CSV imported."); render();
    };
    reader.readAsText(file);
  }
  function onDomChange(e){
    if(daveChange(e)) return;
    if(e.target && e.target.classList && (e.target.classList.contains("plan-qrate")||e.target.classList.contains("plan-qoverall")||e.target.classList.contains("plan-qnote"))){ var qrv=planReview(), qn=e.target.getAttribute("data-q"); var qq=qrv.quarters[qn]=qrv.quarters[qn]||{focus:{},overall:"",note:""}; qq.focus=qq.focus||{}; if(e.target.classList.contains("plan-qrate")) qq.focus[e.target.getAttribute("data-week")]=e.target.value; else if(e.target.classList.contains("plan-qoverall")) qq.overall=e.target.value; else qq.note=e.target.value; persist(); render(); return; }
    if(e.target && e.target.classList && e.target.classList.contains("todo-done")){ var tdi=(db.coachTodos||[]).filter(function(x){ return x.id===e.target.getAttribute("data-id"); })[0]; if(tdi){ tdi.done=e.target.checked; tdi.doneAt=tdi.done?new Date().toISOString().slice(0,10):""; tdi.seenByTD=tdi.done?isTD():true; persist(); if(tdi.done&&!isTD()) toast("Done. Ozzi has been notified."); state.todoOpen=true; render(); } return; }
    if(e.target && e.target.classList && (e.target.classList.contains("todo-text")||e.target.classList.contains("todo-who"))){ var tde=(db.coachTodos||[]).filter(function(x){ return x.id===e.target.getAttribute("data-id"); })[0]; if(tde&&isTD()){ if(e.target.classList.contains("todo-text")) tde.text=e.target.value; else tde.assigneeId=e.target.value; persist(); state.todoOpen=true; render(); } return; }
    if(e.target && e.target.id==="plan-age"){ state.planAge=e.target.value; render(); return; }
    if(e.target && e.target.classList && e.target.classList.contains("plan-done")){ db.trainingDone=db.trainingDone||{}; var tdk=teamId(); db.trainingDone[tdk]=db.trainingDone[tdk]||{}; db.trainingDone[tdk][e.target.getAttribute("data-week")]=e.target.checked; persist(); render(); return; }
    if(e.target && e.target.id==="team-switch"){ db.currentTeamId=e.target.value; persist(); render(); return; }
    if(e.target && e.target.id==="coach-switch"){
      db.currentCoachId=e.target.value; applyCoachScope(); persist(); render(); return;
    }
    if(e.target && e.target.id==="assess-period"){ state.assessPeriodId=e.target.value; render(); return; }
    if(e.target && e.target.id==="assess-player"){ state.assessPlayerId=e.target.value; render(); return; }
    if(e.target && e.target.id==="search"){ state.q=e.target.value; if(e.type==="change") render(); return; }
    if(e.target && e.target.id==="track-filter"){ state.tracking=e.target.value; render(); return; }
    if(e.target && e.target.id==="fees-filter"){ state.feesFilter=e.target.value; render(); return; }
    if(e.target && e.target.getAttribute && e.target.getAttribute("data-act")==="duty"){
      var dw=e.target.getAttribute("data-week"), drec=dutyFor(dw);
      if(!drec){ drec={teamId:teamId(),week:dw,captainId:"",fruitId:"",notes:""}; db.duties.push(drec); }
      drec[e.target.getAttribute("data-k")]=e.target.value; persist(); render(); return;
    }
    if(e.target && e.target.getAttribute && e.target.getAttribute("data-act")==="team-captain"){
      db.teamCaptains=db.teamCaptains||{}; var tcr=db.teamCaptains[teamId()]||(db.teamCaptains[teamId()]={captainId:"",viceId:""});
      tcr[e.target.getAttribute("data-k")]=e.target.value; persist(); render(); return;
    }
    if(e.target && e.target.id==="task-set-switch"){ state.taskSetId=e.target.value; render(); return; }
    if(e.target && e.target.id==="med-flag"){ state.medFlagged=e.target.checked; render(); return; }
    if(e.target && e.target.id==="import-roster" && e.target.files && e.target.files[0]) importRosterFile(e.target.files[0]);
    if(e.target && e.target.id==="import-dribl" && e.target.files && e.target.files[0]){
      var reader=new FileReader();
      reader.onload=function(){ var rows=parseCSV(String(reader.result)); if(rows.length<2){ toast("No data rows found."); return; } driblMapper(rows[0], rows.slice(1)); };
      reader.readAsText(e.target.files[0]);
    }
    if(e.target && e.target.id==="import-json" && e.target.files && e.target.files[0]){
      var reader2=new FileReader();
      reader2.onload=function(){ try{ db=JSON.parse(String(reader2.result)); persist(); toast("JSON imported."); render(); } catch(err){ alert("Could not read that JSON file."); } };
      reader2.readAsText(e.target.files[0]);
    }
    onChange(e);
  }
  function bind(){
    if(window.__hcfcBound) return;
    window.__hcfcBound=true;
    document.addEventListener("click", onClick);
    document.addEventListener("change", onDomChange);
  }

  function onClick(e){
    var btn=e.target.closest("[data-act]");
    if(!btn) return;
    var act=btn.getAttribute("data-act");
    var id=btn.getAttribute("data-id");
    if(daveClick(act,btn,e)) return;
    if(act==="dave-logout"){ lockDave(); toast("Logged out of the Under 14 Girls team book."); render(); return; }
    if(act==="tab"){ state.tab=btn.getAttribute("data-tab"); state.modal=null; if(state.profileId||state.pastId){ state.profileId=null; state.pastId=null; try{ history.replaceState(null,"",location.pathname+location.search); }catch(x){} } render(); }
    else if(act==="duty-autofill"){ dutyAutofill(false); render(); toast("Parent-role rotation filled for this team’s match days."); }
    else if(act==="duty-clear"){ if(confirm("Clear the food, ref, POTM and parent-role roster for this team?")){ db.duties=(db.duties||[]).filter(function(x){ return x.teamId!==teamId(); }); db.duties.push({teamId:teamId(),week:"cleared",captainId:"",fruitId:"",foodId:"",refId:"",potmId:"",notes:""}); persist(); render(); } }
    else if(act==="todo-add"){ if(!isTD()) return; var tx=document.getElementById("todo-new-text"), tw=document.getElementById("todo-new-who"); var txt=tx&&tx.value.trim(); if(!txt){ toast("Type a task first."); return; } db.coachTodos=db.coachTodos||[]; db.coachTodos.push({id:"todo-"+Date.now(), text:txt, assigneeId:tw?tw.value:"", done:false, doneAt:"", seenByTD:true}); persist(); state.todoOpen=true; render(); }
    else if(act==="todo-del"){ if(!isTD()) return; db.coachTodos=(db.coachTodos||[]).filter(function(x){ return x.id!==id; }); persist(); state.todoOpen=true; render(); }
    else if(act==="todo-dismiss"){ (db.coachTodos||[]).forEach(function(x){ if(x.done) x.seenByTD=true; }); persist(); state.todoOpen=true; render(); }
    else if(act==="assess-view"){ state.assessView=btn.getAttribute("data-view"); render(); }
    else if(act==="print-card"){ printReportCard(); }
    else if(act==="dl-card"){
      var pl=playerById(assessPlayerId()), pe=periodById(assessPeriodId());
      if(!pl||!pe) return;
      var html="<!DOCTYPE html><html lang='en-AU'><head><meta charset='utf-8'><title>Report card — "+esc(pl.name)+"</title><style>body{font-family:Segoe UI,Calibri,Arial,sans-serif;padding:24px;color:#1a1a1a} .rc-conf{background:#8B1E1E;color:#fff;text-align:center;padding:8px;font-weight:700;letter-spacing:.04em} .rc-kicker{text-align:center;font-weight:700;margin:16px 0 4px} .rc-period{text-align:center;margin:0 0 16px} table{width:100%;border-collapse:collapse} th,td{border:1px solid #ccc;padding:8px;text-align:left;vertical-align:top} th{background:#f6f2f2}</style></head><body>"+reportCardHTML(pl,pe,false)+"</body></html>";
      download((pl.name+"_"+pe.name+"_report_card.html").replace(/\s+/g,"_"), html, "text/html");
    }
    else if(act==="mailto-card"){
      var plM=playerById(assessPlayerId()), peM=periodById(assessPeriodId());
      if(!plM||!peM) return;
      var textM=fitnessReportText([plM], peM, "");
      var emailsM=[]; if(plM.email) emailsM.push(plM.email); if(plM.guardian1&&plM.guardian1.email) emailsM.push(plM.guardian1.email);
      var hrefM="mailto:"+encodeURIComponent(emailsM.join(","))+"?subject="+encodeURIComponent("Hume City FC fitness report card (sample) — "+plM.name+" — "+peM.name)+"&body="+encodeURIComponent(textM.slice(0,1800));
      window.location.href=hrefM;
    }
    else if(act==="print-team-fitness" || act==="mailto-team-fitness"){
      openFitnessReportModal(teamPlayers(), periodById(assessPeriodId()), true);
    }
    else if(act==="mailto-fitness"){
      var fr=state._fitnessReport; if(!fr) return;
      var subject=encodeURIComponent("Hume City FC fitness report (sample) — "+(fr.bulk?team().name:fr.players[0].name)+(fr.period?" — "+fr.period.name:""));
      var body=encodeURIComponent(fr.text.slice(0,1800));
      var href=fr.bulk?("mailto:?bcc="+encodeURIComponent(fr.emails.join(","))+"&subject="+subject+"&body="+body):("mailto:"+encodeURIComponent(fr.emails.join(","))+"?subject="+subject+"&body="+body);
      window.location.href=href;
    }
    else if(act==="copy-fitness"){
      var ft=state._fitnessReport&&state._fitnessReport.text; if(!ft) return;
      if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(ft).then(function(){ toast("Report copied."); }); else prompt("Copy this report:", ft);
    }
    else if(act==="print-fitness-text"){
      var ft2=state._fitnessReport&&state._fitnessReport.text; if(!ft2) return;
      var w=window.open("", "_blank");
      if(w){ w.document.write('<pre class="report-pre" style="font-family:Segoe UI,Calibri,Arial,sans-serif;white-space:pre-wrap;padding:24px">'+esc(ft2)+"</pre>"); w.document.close(); w.focus(); w.print(); }
    }
    else if(act==="add-test"){ if(!db.tests) db.tests=[]; var nt={id:HCFC.uid("ft"),group:"fitness",name:"New test",unit:"",lowerIsBetter:false}; if(db.tests.some(function(x){ return x.teamId===teamId(); })) nt.teamId=teamId(); db.tests.push(nt); persist(); render(); }
    else if(act==="del-test"){ db.tests=(db.tests||[]).filter(function(x){ return x.id!==id; }); persist(); render(); }
    else if(act==="close-modal" || (act==="backdrop" && e.target===btn)) closeModal();
    else if(act==="add-player") playerForm(null);
    else if(act==="edit-player") playerForm(playerById(id));
    else if(act==="delete-player"){ if(confirm("Delete this sample player?")){ db.players=db.players.filter(function(p){ return p.id!==id; }); persist(); toast("Player deleted."); render(); } }
    else if(act==="export-roster"){
      var rows=[["Player name","Player email","Guardian name","Relationship","Guardian email","Phone","Guardian 2 name","Guardian 2 email","Guardian 2 phone"]];
      teamPlayers().forEach(function(p){ rows.push([p.name,p.email,p.guardian1.name,p.guardian1.relationship,p.guardian1.email,p.guardian1.phone,(p.guardian2||{}).name||"",(p.guardian2||{}).email||"",(p.guardian2||{}).phone||""]); });
      download(team().name.replace(/\s+/g,"_")+"_roster.csv", toCSV(rows), "text/csv");
    } else if(act==="add-session"){
      var typ=prompt("Session type: Training or Match","Training"); if(!typ) return;
      typ=typ.toLowerCase().indexOf("match")>=0?"Match":"Training";
      var date=prompt("Date (YYYY-MM-DD)", todayISO()); if(!date) return;
      var s={id:HCFC.uid("s"),teamId:teamId(),date:date,type:typ};
      db.sessions.push(s);
      teamPlayers().forEach(function(p){ db.attendance.push({sessionId:s.id,playerId:p.id,present:true}); });
      persist(); toast("Session added."); render();
    } else if(act==="add-med") medForm(null);
    else if(act==="edit-med") medForm(db.medical.filter(function(m){ return m.id===id; })[0]);
    else if(act==="del-med"){ db.medical=db.medical.filter(function(m){ return m.id!==id; }); persist(); render(); }
    else if(act==="add-match") matchForm(null);
    else if(act==="edit-match") matchForm(db.matches.filter(function(m){ return m.id===id; })[0]);
    else if(act==="del-match"){ db.matches=db.matches.filter(function(m){ return m.id!==id; }); db.matchStats=db.matchStats.filter(function(s){ return s.matchId!==id; }); persist(); afterMatchEdit(); render(); }
    else if(act==="goto-match"){ state.tab="matches"; state.modal=null; render(); matchForm(db.matches.filter(function(m){ return m.id===id; })[0]); }
    else if(act==="result-from-fx"){
      var fx=db.fixtures.filter(function(f){ return f.id===id; })[0];
      var opp=fx.homeTeam.indexOf("Hume")>=0?fx.awayTeam:fx.homeTeam;
      var rec={id:HCFC.uid("m"),teamId:teamId(),date:fx.date,opponent:opp,homeAway:fx.homeTeam.indexOf("Hume")>=0?"Home":"Away",scoreFor:0,scoreAgainst:0,result:"D"};
      db.matches.push(rec); fx.matchId=rec.id; persist(); state.tab="matches"; matchForm(rec);
    } else if(act==="add-fx") fxForm(null);
    else if(act==="edit-fx") fxForm(db.fixtures.filter(function(f){ return f.id===id; })[0]);
    else if(act==="del-fx"){ db.fixtures=db.fixtures.filter(function(f){ return f.id!==id; }); persist(); render(); }
    else if(act==="ics-one"){ var f=db.fixtures.filter(function(x){ return x.id===id; })[0]; download((f.round||"fixture")+".ics", icsFor([f]), "text/calendar"); }
    else if(act==="ics-all"){ var up=db.fixtures.filter(function(f){ return f.teamId===teamId() && fixtureDateTime(f)>=new Date(); }); download("fixtures.ics", icsFor(up), "text/calendar"); }
    else if(act==="add-plan") planForm(null);
    else if(act==="edit-plan") planForm(db.sessionPlans.filter(function(p){ return p.id===id; })[0]);
    else if(act==="dup-plan"){ var src=db.sessionPlans.filter(function(p){ return p.id===id; })[0]; var copy=JSON.parse(JSON.stringify(src)); copy.id=HCFC.uid("sp"); copy.week=src.week+" (copy)"; copy.date=todayISO(); db.sessionPlans.push(copy); persist(); toast("Week duplicated."); render(); }
    else if(act==="print-plan") window.print();
    else if(act==="del-plan"){ db.sessionPlans=db.sessionPlans.filter(function(p){ return p.id!==id; }); persist(); render(); }
    else if(act==="add-eq") eqForm(null);
    else if(act==="edit-eq") eqForm(db.equipment.filter(function(x){ return x.id===id; })[0]);
    else if(act==="del-eq"){ db.equipment=db.equipment.filter(function(x){ return x.id!==id; }); persist(); render(); }
    else if(act==="add-comm") commForm();
    else if(act==="add-note") noteForm();
    else if(act==="del-comm"){ db.comms=db.comms.filter(function(x){ return x.id!==id; }); persist(); render(); }
    else if(act==="del-note"){ db.developmentNotes=db.developmentNotes.filter(function(x){ return x.id!==id; }); persist(); render(); }
    else if(act==="preview-report"){ var form=document.getElementById("report-form"); var p=playerById(form.playerId.value); if(!p){ alert("Choose a player first."); return; } openReportModal([p], form.comment.value, false); }
    else if(act==="preview-bulk"){ var formB=document.getElementById("report-form"); openReportModal(teamPlayers(), formB?formB.comment.value:"", true); }
    else if(act==="copy-report"){ var t=state._report&&state._report.text; if(!t) return; if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function(){ toast("Report copied."); }); else prompt("Copy this report:", t); }
    else if(act==="dl-report"){ if(!state._report) return; download("player-report.html", state._report.players.map(function(p){ return reportHTML(p, state._report.comment); }).join(""), "text/html"); }
    else if(act==="mailto-report"){
      if(!state._report) return;
      var r=state._report;
      var subject=encodeURIComponent("Hume City FC progress report (sample) — "+(r.bulk?team().name:r.players[0].name));
      var body=encodeURIComponent(r.text.slice(0,1800));
      var href=r.bulk?("mailto:?bcc="+encodeURIComponent(r.emails.join(","))+"&subject="+subject+"&body="+body):("mailto:"+encodeURIComponent(r.emails.join(","))+"?subject="+subject+"&body="+body);
      window.location.href=href;
      if(confirm("Add a communication log entry for this report?")){
        r.players.forEach(function(p){ db.comms.push({id:HCFC.uid("c"),playerId:p.id,date:todayISO(),method:"Email",summary:"SAMPLE: Progress report generated from the coach dashboard.",followUpNeeded:false}); });
        persist(); toast("Log entries added.");
      }
    } else if(act==="add-set") setForm(null);
    else if(act==="edit-set"){ var cur=currentTaskSet(); if(cur) setForm(cur); }
    else if(act==="del-set"){
      var curDel=currentTaskSet();
      if(curDel && confirm("Delete this task set and its completion ticks?")){
        db.taskSets=(db.taskSets||[]).filter(function(s){ return s.id!==curDel.id; });
        db.tasks=(db.tasks||[]).filter(function(tk){ return tk.setId!==curDel.id; });
        db.taskProgress=(db.taskProgress||[]).filter(function(x){ return x.setId!==curDel.id; });
        state.taskSetId=null; persist(); toast("Task set deleted."); render();
      }
    } else if(act==="add-task"){ if(!currentTaskSet()){ alert("Create a task set first."); return; } taskForm(null); }
    else if(act==="edit-task") taskForm((db.tasks||[]).filter(function(x){ return x.id===id; })[0]);
    else if(act==="del-task"){
      if(confirm("Delete this task?")){
        db.tasks=(db.tasks||[]).filter(function(x){ return x.id!==id; });
        db.taskProgress=(db.taskProgress||[]).filter(function(x){ return x.taskId!==id; });
        persist(); render();
      }
    } else if(act==="add-per"){ db.periods.push({id:HCFC.uid("p"),name:"New period",start:todayISO(),end:todayISO()}); persist(); render(); }
    else if(act==="del-per"){ db.periods=db.periods.filter(function(p){ return p.id!==id; }); persist(); render(); }
    else if(act==="add-met"){ db.metrics.push({id:HCFC.uid("m"),name:"New metric",unit:"",lowerIsBetter:false}); persist(); render(); }
    else if(act==="del-met"){ db.metrics=db.metrics.filter(function(m){ return m.id!==id; }); persist(); render(); }
    else if(act==="save-sizes"){ db.settings.uniformSizes=document.getElementById("sizes").value.split(",").map(function(s){ return s.trim(); }).filter(Boolean); persist(); toast("Sizes saved."); render(); }
    else if(act==="export-json") download("hcfc-coach-data.json", JSON.stringify((daveUnlocked()?db:HCFC.stripDaveU12(db)),null,2), "application/json");
    else if(act==="reset"){ if(confirm("Replace everything in this browser with the sample dataset?")){ db=HCFC.resetSample(); toast("Sample data restored."); render(); } }
    else if(act==="clear"){ if(confirm("Clear all data in this browser? This cannot be undone.")){ db=HCFC.clearAll(); toast("All data cleared."); render(); } }
  }

  function onChange(e){
    var el=e.target, act=el.getAttribute("data-act");
    if(!act) return;
    if(act==="task-check"){
      var setId=el.getAttribute("data-set"), tid=el.getAttribute("data-tid"), pid=el.getAttribute("data-pid");
      db.taskProgress=(db.taskProgress||[]).filter(function(x){ return !(x.setId===setId && x.taskId===tid && x.playerId===pid); });
      if(el.checked) db.taskProgress.push({ setId:setId, taskId:tid, playerId:pid, complete:true, completedDate:todayISO() });
      persist();
      render();
    } else if(act==="att"){
      var sid=el.getAttribute("data-sid"), pid=el.getAttribute("data-pid");
      db.attendance=db.attendance.filter(function(a){ return !(a.sessionId===sid && a.playerId===pid); });
      if(el.value==="P"||el.value==="A") db.attendance.push({sessionId:sid,playerId:pid,present:el.value==="P"});
      persist();
    } else if(act==="field"){
      var p=playerById(el.getAttribute("data-id")); var k=el.getAttribute("data-k");
      p[k]=k==="feeAmount"?Number(el.value||0):el.value; persist();
    } else if(act==="assess"){
      var pid2=el.getAttribute("data-pid"), per=el.getAttribute("data-per"), met=el.getAttribute("data-met");
      db.assessments=db.assessments.filter(function(a){ return !(a.playerId===pid2 && a.periodId===per && a.metricId===met); });
      if(el.value!=="") db.assessments.push({playerId:pid2,periodId:per,metricId:met,value:Number(el.value)});
      persist();
    } else if(act==="eq-check"){
      var item=db.equipment.filter(function(x){ return x.id===el.getAttribute("data-id"); })[0];
      item.checked=el.checked; item.lastChecked=todayISO(); persist();
    } else if(act==="per"){
      var perObj=db.periods.filter(function(p){ return p.id===el.getAttribute("data-id"); })[0];
      perObj[el.getAttribute("data-k")]=el.value; persist();
    } else if(act==="met"){
      var m=db.metrics.filter(function(x){ return x.id===el.getAttribute("data-id"); })[0];
      var key=el.getAttribute("data-k");
      m[key]=key==="lowerIsBetter"?el.value==="true":el.value; persist();
    } else if(act==="test-meta"){
      var tst=testById(el.getAttribute("data-id"));
      if(!tst) return;
      var tk=el.getAttribute("data-k");
      tst[tk]=tk==="lowerIsBetter"?el.value==="true":el.value; persist();
    } else if(act==="test-val"){
      var raw=el.value.trim();
      upsertTestResult(el.getAttribute("data-pid"), el.getAttribute("data-per"), el.getAttribute("data-tid"), { value: raw===""?"":Number(raw), carriedForward:false });
      persist();
    } else if(act==="test-carry"){
      var pidC=el.getAttribute("data-pid"), perC=el.getAttribute("data-per"), tidC=el.getAttribute("data-tid");
      if(el.checked){
        var prevP=previousPeriod(perC);
        var prevR=prevP?testResult(pidC, prevP.id, tidC):null;
        upsertTestResult(pidC, perC, tidC, { value: prevR&&prevR.value!=null&&prevR.value!==""?prevR.value:"", carriedForward:true });
      } else {
        upsertTestResult(pidC, perC, tidC, { carriedForward:false });
      }
      persist(); render();
    } else if(act==="rc-rating"){
      var card=ensureReportCard(el.getAttribute("data-pid"), el.getAttribute("data-per"));
      card.overallRating=el.value; delete card.vault; persist();
    } else if(act==="rc-notes"){
      var cardN=ensureReportCard(el.getAttribute("data-pid"), el.getAttribute("data-per"));
      cardN.notes=el.value; delete cardN.vault; persist();
    } else if(act==="rc-crit"){
      var cardC=ensureReportCard(el.getAttribute("data-pid"), el.getAttribute("data-per"));
      var ck=el.getAttribute("data-ck");
      if(!cardC.criteria[ck]) cardC.criteria[ck]={status:"ON TRACK",feedback:""};
      cardC.criteria[ck][el.getAttribute("data-k")]=el.value; delete cardC.vault; persist();
    }
  }


  /* ================= Under 14 Girls (Dave): saved edits, sick-call flags, profiles, season campaign ================= */
  var CUTOFF = "10:00";
  var EDIT_DOMAINS = {
    training: { label: "Training attendance", fields: ["training", "trainingDates", "storeSessions"] },
    goals: { label: "Goals & Assists", fields: ["goals", "matchList"] },
    matches: { label: "Matches", fields: ["storeMatches", "storeMatchStats"] },
    campaign: { label: "Season Campaign", fields: ["campaignMatches", "campaignHeader"] },
    assess: { label: "Assessment", fields: [] }
  };
  state.edit = {};
  state.campSort = { key: "round", dir: 1 };
  state.goalsEdit = false;
  state.profileId = null;
  state.cmtFilter = "all";

  function withBar(base,dom){ var i=base.indexOf("</div></div>"); return i<0?editBar(dom)+base:base.slice(0,i+12)+editBar(dom)+base.slice(i+12); }
  function clone(x){ return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function timeLabel(){ var d=new Date(), h=d.getHours(), m=d.getMinutes(); return ((h%12)||12)+":"+String(m).padStart(2,"0")+(h<12?"am":"pm"); }
  function fmtStamp(iso){ try{ var d=new Date(iso); return d.toLocaleDateString("en-AU")+" "+d.toLocaleTimeString("en-AU",{hour:"numeric",minute:"2-digit"}); }catch(e){ return ""; } }
  function fmt12(t){ if(!t) return ""; var p=String(t).split(":"), h=+p[0]; return ((h%12)||12)+":"+p[1]+(h<12?"am":"pm"); }
  function normOpp(s){ return String(s||"").replace(/[^a-z0-9]/gi,"").toLowerCase(); }
  function stripRound(s){ return String(s||"").replace(/^\d+\s+/,""); }
  function safeNum(v){ var n=Number(v); return isNaN(n)?0:n; }

  function snapDomain(dom){
    var d=daveData(), o={};
    EDIT_DOMAINS[dom].fields.forEach(function(f){ o[f]=(d[f]===undefined?null:clone(d[f])); });
    return o;
  }
  /* 2027 pre-season attendance: if this browser has saved training edits, those edits replace the
     vault training data. Merge the pre-season sessions and marks in without changing any mark
     already saved in this browser. A saved mark that differs from the sheet is kept and listed. */
  var PRESEASON_BUILTIN = {"dates":[{"date":"2026-10-20","note":"2027 pre-season","preseason":true},{"date":"2026-10-22","note":"2027 pre-season","preseason":true},{"date":"2026-10-27","note":"2027 pre-season","preseason":true},{"date":"2026-11-05","note":"2027 pre-season","preseason":true},{"date":"2026-11-10","note":"2027 pre-season","preseason":true},{"date":"2026-11-12","note":"2027 pre-season","preseason":true},{"date":"2026-11-26","note":"2027 pre-season","preseason":true},{"date":"2026-12-01","note":"2027 pre-season","preseason":true},{"date":"2026-12-03","note":"2027 pre-season","preseason":true},{"date":"2026-12-10","note":"2027 pre-season","preseason":true}],"training":[{"playerId":"pl-u14d-02","marks":[{"date":"2026-10-20","code":"Y"},{"date":"2026-10-22","code":"Y"},{"date":"2026-10-27","code":"S"},{"date":"2026-11-05","code":"Y"},{"date":"2026-11-10","code":"Y"},{"date":"2026-11-12","code":"Y"},{"date":"2026-11-26","code":"Y"},{"date":"2026-12-01","code":"Y"},{"date":"2026-12-03","code":"Y"},{"date":"2026-12-10","code":"Y"}],"preseason2027":{"attended":9,"sessions":10}},{"playerId":"pl-u14d-03","marks":[{"date":"2026-10-20","code":"Y"},{"date":"2026-10-22","code":"Y"},{"date":"2026-10-27","code":"Y"},{"date":"2026-11-05","code":"Y"},{"date":"2026-11-10","code":"Y"},{"date":"2026-11-12","code":"Y"},{"date":"2026-11-26","code":"Y"},{"date":"2026-12-01","code":"A"},{"date":"2026-12-03","code":"S"},{"date":"2026-12-10","code":"Y"}],"preseason2027":{"attended":8,"sessions":10}},{"playerId":"pl-u14d-05","marks":[{"date":"2026-10-20","code":"Y"},{"date":"2026-10-22","code":"A"},{"date":"2026-10-27","code":"Y"},{"date":"2026-11-05","code":"Y"},{"date":"2026-11-10","code":"Y"},{"date":"2026-11-12","code":"Y"},{"date":"2026-11-26","code":"Y"},{"date":"2026-12-01","code":"Y"},{"date":"2026-12-03","code":"S"},{"date":"2026-12-10","code":"Y"}],"preseason2027":{"attended":8,"sessions":10}},{"playerId":"pl-u14d-06","marks":[{"date":"2026-10-20","code":"Y"},{"date":"2026-10-22","code":"Y"},{"date":"2026-10-27","code":"Y"},{"date":"2026-11-05","code":"Y"},{"date":"2026-11-10","code":"A"},{"date":"2026-11-12","code":"A"},{"date":"2026-11-26","code":"A"},{"date":"2026-12-01","code":"Y"},{"date":"2026-12-03","code":"NR"},{"date":"2026-12-10","code":"Y"}],"preseason2027":{"attended":6,"sessions":10}},{"playerId":"pl-u14d-07","marks":[{"date":"2026-10-20","code":"Y"},{"date":"2026-10-22","code":"Y"},{"date":"2026-10-27","code":"Y"},{"date":"2026-11-05","code":"Y"},{"date":"2026-11-10","code":"Y"},{"date":"2026-11-12","code":"S"},{"date":"2026-11-26","code":"Y"},{"date":"2026-12-01","code":"S"},{"date":"2026-12-03","code":"Y"},{"date":"2026-12-10","code":"A"}],"preseason2027":{"attended":7,"sessions":10}},{"playerId":"pl-u14d-08","marks":[{"date":"2026-10-20","code":"Y"},{"date":"2026-10-22","code":"Y"},{"date":"2026-10-27","code":"Y"},{"date":"2026-11-05","code":"Y"},{"date":"2026-11-10","code":"S"},{"date":"2026-11-12","code":"Y"},{"date":"2026-11-26","code":"Y"},{"date":"2026-12-01","code":"A"},{"date":"2026-12-03","code":"A"},{"date":"2026-12-10","code":"Y"}],"preseason2027":{"attended":7,"sessions":10}},{"playerId":"pl-u14d-10","marks":[{"date":"2026-10-20","code":"Y"},{"date":"2026-10-22","code":"Y"},{"date":"2026-10-27","code":"A"},{"date":"2026-11-05","code":"A"},{"date":"2026-11-10","code":"Y"},{"date":"2026-11-12","code":"Y"},{"date":"2026-11-26","code":"S"},{"date":"2026-12-01","code":"Y"},{"date":"2026-12-03","code":"S"},{"date":"2026-12-10","code":"A"}],"preseason2027":{"attended":5,"sessions":10}},{"playerId":"pl-u14d-11","marks":[{"date":"2026-10-20","code":"Y"},{"date":"2026-10-22","code":"Y"},{"date":"2026-10-27","code":"Y"},{"date":"2026-11-05","code":"Y"},{"date":"2026-11-10","code":"S"},{"date":"2026-11-12","code":"Y"},{"date":"2026-11-26","code":"S"},{"date":"2026-12-01","code":"Y"},{"date":"2026-12-03","code":"Y"},{"date":"2026-12-10","code":"Y"}],"preseason2027":{"attended":8,"sessions":10}},{"playerId":"pl-u14d-14","marks":[{"date":"2026-10-20","code":"S"},{"date":"2026-10-22","code":"S"},{"date":"2026-10-27","code":"Y"},{"date":"2026-11-05","code":"A"},{"date":"2026-11-10","code":"S"},{"date":"2026-11-12","code":"S"},{"date":"2026-11-26","code":"S"},{"date":"2026-12-01","code":"Y"},{"date":"2026-12-03","code":"Y"},{"date":"2026-12-10","code":"Y"}],"preseason2027":{"attended":4,"sessions":10}}],"legend":[{"code":"NR","label":"NR (as written on the 2027 pre-season sheet; no meaning given)"}]};
  function mergePreseason(payload, vaultDates, vaultTraining){
    var pre=(vaultDates||[]).filter(function(x){ return x.preseason; });
    if(!pre.length) return;
    payload.trainingDates=payload.trainingDates||[];
    var have={}; payload.trainingDates.forEach(function(x){ have[x.date]=true; });
    pre.forEach(function(x){ if(!have[x.date]) payload.trainingDates.push(clone(x)); });
    payload.trainingDates.sort(function(a,b){ return a.date<b.date?-1:a.date>b.date?1:0; });
    var preSet={}; pre.forEach(function(x){ preSet[x.date]=true; });
    payload.training=payload.training||[];
    var conflicts=[];
    (vaultTraining||[]).forEach(function(vr){
      var marks=(vr.marks||[]).filter(function(m){ return preSet[m.date]; });
      if(!marks.length && !vr.preseason2027) return;
      var row=payload.training.filter(function(r){ return r.playerId===vr.playerId; })[0];
      if(!row){ row=clone(vr); row.marks=marks.map(clone); payload.training.push(row); return; }
      row.marks=row.marks||[];
      marks.forEach(function(m){
        var ex=row.marks.filter(function(x){ return x.date===m.date; })[0];
        if(!ex) row.marks.push(clone(m));
        else if((ex.code||"")!==(m.code||"")) conflicts.push({playerId:vr.playerId,date:m.date,saved:ex.code||"",sheet:m.code||""});
      });
      if(vr.preseason2027 && !row.preseason2027) row.preseason2027=clone(vr.preseason2027);
    });
    payload.preseasonConflicts=conflicts;
    if(!(payload.trainingLegend||[]).some(function(x){ return x.code==="NR"; }) && (vaultDates||[]).some(function(x){ return x.preseason; })){
      payload.trainingLegend=(payload.trainingLegend||[]).concat([{code:"NR",label:"NR (as written on the 2027 pre-season sheet; no meaning given)"}]);
    }
    var ss=payload.storeSessions||[];
    pre.forEach(function(x){
      if(ss.some(function(y){ return y.type==="Training" && y.date===x.date; })) return;
      var n=1; while(ss.some(function(y){ return y.id==="s-u14d-t"+n; })) n++;
      ss.push({id:"s-u14d-t"+n,teamId:DAVE_TEAM,date:x.date,type:"Training"});
    });
    payload.storeSessions=ss;
  }
  function applyDaveEdits(payload){
    var vaultDates=clone(payload.trainingDates||[]), vaultTraining=clone(payload.training||[]);
    /* A session restored from before this update has no pre-season data in its saved copy of the vault,
       so fall back to the built-in copy (current players only, no parent details). */
    if(!vaultDates.some(function(x){ return x.preseason; })){
      vaultDates=vaultDates.concat(clone(PRESEASON_BUILTIN.dates));
      PRESEASON_BUILTIN.training.forEach(function(br){
        var vr=vaultTraining.filter(function(r){ return r.playerId===br.playerId; })[0];
        if(!vr){ vaultTraining.push(clone(br)); return; }
        vr.marks=vr.marks||[];
        br.marks.forEach(function(m){ if(!vr.marks.some(function(x){ return x.date===m.date; })) vr.marks.push(clone(m)); });
        if(br.preseason2027 && !vr.preseason2027) vr.preseason2027=clone(br.preseason2027);
      });
    }
    var e=HCFC.editsGet().domains||{};
    Object.keys(EDIT_DOMAINS).forEach(function(dom){
      var rec=e[dom]; if(!rec||!rec.data) return;
      EDIT_DOMAINS[dom].fields.forEach(function(f){ if(rec.data[f]!==undefined&&rec.data[f]!==null) payload[f]=clone(rec.data[f]); });
    });
    if((e.training && e.training.data) || !(payload.trainingDates||[]).some(function(x){ return x.preseason; })) mergePreseason(payload, vaultDates, vaultTraining);
    return payload;
  }
  function syncMatchesIntoPayload(){
    var d=daveData(); if(!d) return;
    d.storeMatches=clone(db.matches.filter(function(m){ return m.teamId===DAVE_TEAM; }));
    var ids={}; d.storeMatches.forEach(function(m){ ids[m.id]=true; });
    d.storeMatchStats=clone(db.matchStats.filter(function(s){ return ids[s.matchId]; }));
  }
  function setStatusEl(dom){
    var el=document.getElementById("edit-status-"+dom); if(!el) return;
    var st=state.edit[dom]||{};
    if(st.dirty){ el.className="edit-status is-dirty"; el.textContent="● Unsaved changes — press Save"; }
    else if(st.savedAt){ el.className="edit-status is-saved"; el.textContent="✓ Saved at "+st.savedAt; }
  }
  function markDirty(dom){ var s=state.edit[dom]=state.edit[dom]||{}; s.dirty=true; setStatusEl(dom); }
  function anyDirty(){ return Object.keys(state.edit).some(function(k){ return state.edit[k]&&state.edit[k].dirty; }); }
  function saveDomain(dom){
    if(dom==="assess"){ persist(); }
    else {
      if(dom==="matches"||dom==="campaign") syncMatchesIntoPayload();
      HCFC.editsSaveDomain(dom, snapDomain(dom));
    }
    var s=state.edit[dom]=state.edit[dom]||{}; s.dirty=false; s.savedAt=timeLabel();
    setStatusEl(dom);
  }
  window.addEventListener("beforeunload", function(e){ if(anyDirty()){ e.preventDefault(); e.returnValue=""; return ""; } });

  function editBar(dom){
    var st=state.edit[dom]||{}, rec=HCFC.editsGet().domains[dom], status;
    if(st.dirty) status='<span id="edit-status-'+dom+'" class="edit-status is-dirty" role="status">● Unsaved changes — press Save</span>';
    else if(st.savedAt) status='<span id="edit-status-'+dom+'" class="edit-status is-saved" role="status">✓ Saved at '+esc(st.savedAt)+'</span>';
    else if(dom==="assess") status='<span id="edit-status-'+dom+'" class="edit-status" role="status">Entries are saved as you type; press Save to confirm.</span>';
    else if(rec) status='<span id="edit-status-'+dom+'" class="edit-status is-saved" role="status">✓ Showing your saved edits (last saved '+esc(fmtStamp(rec.savedAt))+')</span>';
    else status='<span id="edit-status-'+dom+'" class="edit-status" role="status">Showing the built-in data. Nothing edited yet.</span>';
    var warn=HCFC.storageAvailable()?"":' <strong class="edit-warn">This browser cannot store data, so edits will be lost when this page closes.</strong>';
    return '<div class="edit-bar no-print"><div class="edit-bar-main"><strong>'+esc(EDIT_DOMAINS[dom].label)+' — edit and save</strong> '+status+warn+'</div>'+
      '<div class="toolbar">'+
      '<button class="btn btn-small" type="button" data-act="edit-save" data-dom="'+dom+'">Save</button>'+
      '<button class="btn btn-outline btn-small" type="button" data-act="edit-export">Export backup (JSON)</button>'+
      '<button class="btn btn-outline btn-small" type="button" data-act="edit-import">Import backup</button>'+
      '<button class="btn btn-ghost btn-small" type="button" data-act="edit-reset" data-dom="'+dom+'">Reset to original</button>'+
      '<input type="file" id="edits-import" accept=".json,application/json" style="display:none"></div>'+
      '<p class="help">Your edits are saved in this browser on this device and override the built-in data. Use <strong>Export backup</strong> to keep a copy or move them to another device (Import backup there).</p></div>';
  }

  function assessSlice(){
    var ids={}; db.players.forEach(function(p){ if(p.teamId===DAVE_TEAM) ids[p.id]=true; });
    return {
      testResults: clone((db.testResults||[]).filter(function(r){ return ids[r.playerId]; })),
      reportCards: clone((db.reportCards||[]).filter(function(r){ return ids[r.playerId]; })),
      assessments: clone((db.assessments||[]).filter(function(r){ return ids[r.playerId]; }))
    };
  }
  function exportEdits(){
    var out={ app:"hcfc-dave-u14-edits", v:1, team:"Under 14 Girls", exportedAt:new Date().toISOString(), domains:{}, assess:assessSlice() };
    Object.keys(EDIT_DOMAINS).forEach(function(dom){ if(dom!=="assess") out.domains[dom]={ data: snapDomain(dom) }; });
    var d=new Date(), stamp=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    download("hcfc-under14-edits-"+stamp+".json", JSON.stringify(out,null,2), "application/json");
  }
  function reloadDavePayload(){
    var raw=null;
    try{ raw=sessionStorage.getItem(DAVE_SESS); }catch(e){}
    if(!raw){ toast("Please log out, log in again and the change will show."); return false; }
    var payload=JSON.parse(HCFC.migrateRaw(raw));
    applyDaveEdits(payload);
    window.HCFC_DAVE_U12=payload;
    HCFC.applyDaveU12(db);
    return true;
  }
  function importEditsFile(file){
    var reader=new FileReader();
    reader.onload=function(){
      var o; try{ o=JSON.parse(String(reader.result)); }catch(e){ o=null; }
      if(!o||o.app!=="hcfc-dave-u14-edits"||!o.domains){ alert("That file is not a backup made by this dashboard."); return; }
      if(!confirm("Replace the edits saved in this browser with the ones in this backup?")) return;
      Object.keys(o.domains).forEach(function(dom){ if(EDIT_DOMAINS[dom]&&dom!=="assess"&&o.domains[dom]&&o.domains[dom].data) HCFC.editsSaveDomain(dom,o.domains[dom].data); });
      if(o.assess){
        var ids={}; db.players.forEach(function(p){ if(p.teamId===DAVE_TEAM) ids[p.id]=true; });
        ["testResults","reportCards","assessments"].forEach(function(k){
          db[k]=(db[k]||[]).filter(function(r){ return !ids[r.playerId]; }).concat(o.assess[k]||[]);
        });
        persist();
      }
      if(reloadDavePayload()){ state.edit={}; toast("Backup imported and saved."); render(); }
    };
    reader.readAsText(file);
  }
  function resetDomain(dom){
    var label=EDIT_DOMAINS[dom].label;
    if(!confirm("Reset "+label+" to the original built-in data? Your saved edits for this tab will be removed from this browser.")) return;
    if(dom==="assess"){
      var ids={}; db.players.forEach(function(p){ if(p.teamId===DAVE_TEAM) ids[p.id]=true; });
      ["testResults","reportCards","assessments"].forEach(function(k){ db[k]=(db[k]||[]).filter(function(r){ return !ids[r.playerId]; }); });
      if(window.HCFC_DAVE_U12 && HCFC.applyDaveU12) HCFC.applyDaveU12(db);
      persist();
    } else {
      HCFC.editsClearDomain(dom);
      if(!reloadDavePayload()) return;
    }
    state.edit[dom]={};
    toast(label+" reset to the original data.");
    render();
  }

  /* ---- attendance: sick-call time flags ---- */
  function callFlag(mk){
    if(!mk||!mk.code||mk.code==="Y"||!mk.callTime) return "";
    var cut=(daveData()&&daveData().trainingCutoff)||CUTOFF;
    return mk.callTime<=cut?"green":"red";
  }
  function flagText(fl){ return fl==="green"?"on time (at or before 10:00am)":fl==="red"?"late (after 10:00am)":"no call time recorded"; }
  function fmtTrainDate(iso){ var p=String(iso).split("-"); return p.length===3?p[2]+"/"+p[1]+(p[0]!=="2026"?"/"+p[0].slice(2):""):iso; }
  function recalcRow(row){
    var dates=(daveData().trainingDates||[]);
    var n26=dates.filter(function(x){ return x.date.indexOf("2026")===0 && !x.preseason; }).length, N=dates.filter(function(x){ return !x.preseason; }).length;
    var pre={}; dates.forEach(function(x){ if(x.preseason) pre[x.date]=true; });
    var y26=0, tot=0, no=0;
    (row.marks||[]).forEach(function(m){ if(pre[m.date]) return; if(m.code==="Y"){ tot++; if(m.date.indexOf("2026")===0) y26++; } if(m.code==="N") no++; });
    var miss=safeNum(row.miss);
    row.y2026=y26; row.tot=tot; row.no=no;
    row.pct2026=(n26-miss)>0?Math.round(1000*y26/(n26-miss))/10:null;
    row.pctTot=(N-miss)>0?Math.round(1000*tot/(N-miss))/10:null;
  }
  function rebuildDaveAttendance(){
    var d=daveData(); if(!d) return;
    db.sessions=(db.sessions||[]).filter(function(x){ return x.teamId!==DAVE_TEAM; }).concat(clone(d.storeSessions||[]));
    db.attendance=(db.attendance||[]).filter(function(a){ return String(a.sessionId||"").indexOf("s-u14d-")!==0; });
    var byDate={};
    (d.storeSessions||[]).forEach(function(s){ if(s.type==="Training") byDate[s.date]=s.id; });
    (d.training||[]).forEach(function(row){ (row.marks||[]).forEach(function(m){ var sid=byDate[m.date]; if(!sid) return; db.attendance.push({sessionId:sid,playerId:row.playerId,present:m.code==="Y",code:m.code}); }); });
  }
  function playerLink(p){ return '<a class="name-link" href="#player='+encodeURIComponent(p.id)+'" data-act="profile" data-id="'+esc(p.id)+'">'+esc(p.name)+"</a>"; }

  function viewDaveTracking(){
    var d=daveData();
    var dates=d.trainingDates||[];
    var byId={};
    (d.training||[]).forEach(function(r){ if(!byId[r.playerId]) byId[r.playerId]=r; });
    var players=(d.players||[]).filter(function(p){ return byId[p.id]; });
    var legend=(d.trainingLegend||[]).map(function(x){ return '<span class="att-pill att-'+esc(x.code)+'">'+esc(x.code)+"</span> "+esc(x.label); }).join(" · ");
    var head='<tr><th class="sticky">Player</th><th>2026</th><th>2026 %</th><th>Tot</th><th>Tot %</th><th>No</th><th>Miss</th>'+dates.map(function(dt){
      return '<th class="sess-head" data-act="edit-session" data-date="'+esc(dt.date)+'" title="'+esc(dt.date+(dt.note?" — "+dt.note:""))+'">'+esc(fmtTrainDate(dt.date))+(dt.preseason?'<br><span class="pre-tag" style="font-size:.62rem;font-weight:600;white-space:nowrap">2027 pre-season</span>':"")+(dt.note && !dt.preseason?' <span class="note-dot" aria-label="session note">•</span>':"")+"</th>";
    }).join("")+"</tr>";
    var allComments=[], nGreen=0, nRed=0, nUntimed=0;
    var body=players.map(function(p){
      var r=byId[p.id], marks={};
      (r.marks||[]).forEach(function(m){ marks[m.date]=m; });
      var cells=dates.map(function(dt){
        var mk=marks[dt.date]||{}, c=mk.code||"", fl=callFlag(mk);
        if(mk.comment){
          allComments.push({p:p,date:dt.date,mk:mk,flag:fl});
          if(c!=="Y"&&c){ if(fl==="green") nGreen++; else if(fl==="red") nRed++; else nUntimed++; }
        }
        var tip=p.name+" — "+dt.date+(c?" — "+c:"")+(mk.callTime&&c!=="Y"?" — call/message at "+fmt12(mk.callTime)+" ("+flagText(fl)+")":"")+(mk.comment?" — "+mk.comment:"");
        var time=(mk.callTime&&c&&c!=="Y")?'<span class="call-time call-'+fl+'" title="'+esc(flagText(fl))+'">'+esc(fmt12(mk.callTime))+(mk.timeAssumed?"*":"")+"</span>":"";
        var cm=mk.comment?'<span class="cmt-dot" aria-hidden="true">✎</span>':"";
        return '<td class="att-cell att-'+esc(c)+'" data-act="edit-att" data-pid="'+esc(p.id)+'" data-date="'+esc(dt.date)+'" tabindex="0" role="button" title="'+esc(tip)+'">'+esc(c)+cm+time+"</td>";
      }).join("");
      return '<tr><th class="sticky">'+playerLink(p)+"</th><td>"+esc(String(r.y2026!=null?r.y2026:""))+"</td><td>"+esc(r.pct2026!=null?r.pct2026+"%":"")+"</td><td>"+esc(String(r.tot!=null?r.tot:""))+"</td><td>"+esc(r.pctTot!=null?r.pctTot+"%":"")+"</td><td>"+esc(String(r.no!=null?r.no:""))+"</td><td>"+esc(String(r.miss!=null?r.miss:""))+"</td>"+cells+"</tr>";
    }).join("");
    allComments.sort(function(a,b){ return a.date<b.date?-1:a.date>b.date?1:(a.p.name<b.p.name?-1:1); });
    var f=state.cmtFilter;
    var shown=allComments.filter(function(x){ var abs=x.mk.code&&x.mk.code!=="Y"; return f==="all"||(f==="timed"&&abs&&x.mk.callTime)||(f==="untimed"&&abs&&!x.mk.callTime); });
    var logRows=shown.map(function(x){
      var abs=x.mk.code&&x.mk.code!=="Y";
      var tcell=(abs&&x.mk.callTime)?'<span class="call-time call-'+x.flag+'">'+esc(fmt12(x.mk.callTime))+(x.mk.timeAssumed?"*":"")+'</span> <span class="flag-word flag-'+x.flag+'">'+(x.flag==="green"?"Green — on time":"Red — late")+"</span>":(abs?'<span class="help">no time recorded</span>':'<span class="help">arrival / note</span>');
      return "<tr><td>"+esc(fmtTrainDate(x.date))+"</td><td>"+playerLink(x.p)+'</td><td><span class="att-pill att-'+esc(x.mk.code)+'">'+esc(x.mk.code)+"</span></td><td>"+tcell+"</td><td class=\"cmt-text\">"+esc(x.mk.comment)+'</td><td><button type="button" class="btn btn-ghost btn-small" data-act="edit-att" data-pid="'+esc(x.p.id)+'" data-date="'+esc(x.date)+'">Edit</button></td></tr>';
    }).join("");
    var notes=(dates||[]).filter(function(x){ return x.note; }).map(function(x){ return "<li><strong>"+esc(fmtTrainDate(x.date))+"</strong> — "+esc(x.note)+"</li>"; }).join("");
    var missNotes=(d.training||[]).filter(function(r){ return r.missNote; }).map(function(r){ var p=(d.players||[]).filter(function(q){ return q.id===r.playerId; })[0]; return "<li><strong>"+esc(p?p.name:r.playerId)+"</strong> — "+esc(r.missNote)+"</li>"; }).join("");
    var fbNotes=(d.trainingFeedback||[]).map(function(x){ var p=(d.players||[]).filter(function(q){ return q.id===x.playerId; })[0]; return "<li><strong>"+esc(p?p.name:x.playerId)+"</strong> — "+esc(x.text)+"</li>"; }).join("");
    return pageHead("Training Attendance","Session-by-session marks, sick-call times and notes. Click a cell to add or change a mark, call time or comment. Sample names only.",
        '<button type="button" class="btn btn-small" data-act="att-add-session">Add session</button>')+
      daveNote()+editBar("training")+
      '<div class="rule-box"><strong>10am sick-call rule.</strong> A sick call or message made <span class="call-time call-green">at or before 10:00am</span> on the session day is flagged <strong>green</strong>; one made <span class="call-time call-red">after 10:00am</span> is flagged <strong>red</strong>. The time and flag show next to the absence. Times come from the comments in David’s workbook; * = no am/pm was written, so morning was assumed.</div>'+
      '<p class="help">Codes: '+legend+'.'+((d.trainingDates||[]).some(function(x){ return x.preseason; })?' Sessions marked <strong>2027 pre-season</strong> (20 Oct 2026 to 10 Dec 2026) come from the 2027 Under 14 Girls shared sheet and are not counted in the 2026 or season totals.':'')+' The original sheet did not include a written legend; these labels are inferred from how the letters were used (Y present, A absent, S sick, I injured, N not available). Totals in the first columns come from the sheet and are recalculated for any player whose marks you edit.</p>'+
      '<div class="table-wrap sheet-wrap"><table class="data sheet-grid att-grid"><thead>'+head+"</thead><tbody>"+(body||"<tr><td>No players yet.</td></tr>")+"</tbody></table></div>"+
      '<h2 id="sick-calls">Comments and sick-call times</h2>'+
      '<div class="stats">'+stat(nGreen,"Green (on time)")+stat(nRed,"Red (late)")+stat(nUntimed,"Absence, no time recorded")+stat(allComments.length,"Comments")+"</div>"+
      '<div class="filters"><label>Show <select id="cmt-filter"><option value="all"'+(f==="all"?" selected":"")+'>All comments</option><option value="timed"'+(f==="timed"?" selected":"")+'>Absences with a call time</option><option value="untimed"'+(f==="untimed"?" selected":"")+'>Absences with no time recorded</option></select></label></div>'+
      '<div class="table-wrap"><table class="data"><thead><tr><th>Date</th><th>Player</th><th>Code</th><th>Call time / flag</th><th>Comment</th><th></th></tr></thead><tbody>'+(logRows||'<tr><td colspan="6">No comments to show.</td></tr>')+"</tbody></table></div>"+
      (notes?'<h3>Session notes</h3><ul class="plain-list">'+notes+"</ul>":"")+
      (missNotes?'<h3>Notes on missed sessions</h3><ul class="plain-list">'+missNotes+"</ul>":"")+
      (fbNotes?'<details class="fb-notes"><summary>Player and parent feedback notes found under the attendance grid in the sheet ('+(d.trainingFeedback||[]).length+')</summary><ul class="plain-list">'+fbNotes+"</ul></details>":"");
  }
  function attForm(pid,date){
    var d=daveData(), row=(d.training||[]).filter(function(r){ return r.playerId===pid; })[0];
    var pl=(d.players||[]).filter(function(p){ return p.id===pid; })[0];
    if(!row||!pl) return;
    var mk=(row.marks||[]).filter(function(m){ return m.date===date; })[0]||{date:date,code:""};
    var opts=[["","(no mark)"],["Y","Y — present"],["A","A — absent"],["S","S — sick"],["I","I — injured"],["N","N — not available"],["NR","NR"]].map(function(o){ return '<option value="'+o[0]+'"'+(o[0]===(mk.code||"")?" selected":"")+">"+o[1]+"</option>"; }).join("");
    state.modal="<h2>"+esc(pl.name)+" — "+esc(fmtTrainDate(date))+"</h2><form id='att-form' class='form'>"+
      '<div class="field"><label for="att-code">Attendance</label><select id="att-code" name="code">'+opts+"</select></div>"+
      '<div class="field"><label for="att-time">Time of sick call / message (for an absence)</label><input id="att-time" name="callTime" type="time" value="'+esc(mk.callTime||"")+'"><p class="help" id="att-flag-preview"></p></div>'+
      '<div class="field"><label for="att-comment">Comment</label><textarea id="att-comment" name="comment" rows="3">'+esc(mk.comment||"")+"</textarea></div>"+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-outline" type="button" data-act="att-clear" data-pid="'+esc(pid)+'" data-date="'+esc(date)+'">Clear this mark</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    var f=document.getElementById("att-form");
    function preview(){
      var code=f.code.value, t=f.callTime.value, el=document.getElementById("att-flag-preview");
      if(!el) return;
      if(!code||code==="Y"){ el.textContent="Times are flagged for absences only."; el.className="help"; return; }
      if(!t){ el.textContent="No time entered, so no flag."; el.className="help"; return; }
      var fl=t<=((daveData().trainingCutoff)||CUTOFF)?"green":"red";
      el.textContent="Flag: "+(fl==="green"?"GREEN — "+fmt12(t)+" is at or before 10:00am":"RED — "+fmt12(t)+" is after 10:00am");
      el.className="help flag-word flag-"+fl;
    }
    f.addEventListener("input",preview); f.addEventListener("change",preview); preview();
    f.addEventListener("submit",function(e){
      e.preventDefault();
      var code=f.code.value, t=f.callTime.value, c=f.comment.value.trim();
      var m=(row.marks||[]).filter(function(x){ return x.date===date; })[0];
      if(!code&&!c){ row.marks=(row.marks||[]).filter(function(x){ return x.date!==date; }); }
      else {
        if(!m){ m={date:date,code:""}; row.marks.push(m); }
        m.code=code;
        if(c) m.comment=c; else delete m.comment;
        if(code&&code!=="Y"&&t){ m.callTime=t; delete m.timeAssumed; } else { delete m.callTime; delete m.timeAssumed; }
      }
      recalcRow(row); rebuildDaveAttendance(); saveDomain("training"); state.modal=null; toast("Saved ✓"); 
    });
  }
  function sessionForm(date){
    var d=daveData(), dt=date?(d.trainingDates||[]).filter(function(x){ return x.date===date; })[0]:null;
    state.modal="<h2>"+(dt?"Session note — "+esc(fmtTrainDate(date)):"Add a training session")+"</h2><form id='sess-form' class='form'>"+
      (dt?"":'<div class="field"><label for="sess-date">Session date</label><input id="sess-date" name="date" type="date" required></div>')+
      '<div class="field"><label for="sess-note">Note (optional)</label><textarea id="sess-note" name="note" rows="3">'+esc(dt?dt.note||"":"")+"</textarea></div>"+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    document.getElementById("sess-form").addEventListener("submit",function(e){
      e.preventDefault();
      var f=e.target, note=f.note.value.trim();
      if(dt){ dt.note=note; delete dt.noteSource; }
      else {
        var nd=f.date.value;
        if(!nd) return;
        if((d.trainingDates||[]).some(function(x){ return x.date===nd; })){ alert("That date is already in the grid."); return; }
        d.trainingDates.push({date:nd,note:note});
        d.trainingDates.sort(function(a,b){ return a.date<b.date?-1:a.date>b.date?1:0; });
        var n=1; (d.storeSessions||[]).forEach(function(s){ var mm=/^s-u14d-t(\d+)$/.exec(s.id); if(mm) n=Math.max(n,+mm[1]+1); });
        d.storeSessions.push({id:"s-u14d-t"+n,teamId:DAVE_TEAM,date:nd,type:"Training"});
        (d.training||[]).forEach(function(r){ recalcRow(r); });
        rebuildDaveAttendance();
      }
      saveDomain("training"); state.modal=null; toast("Saved ✓");
    });
  }

  /* ---- goals & assists ---- */
  function ckey(m){ return m.date+"|"+m.opponent; }
  function findKey(map,m){
    if(!map) return null;
    var k=ckey(m);
    if(Object.prototype.hasOwnProperty.call(map,k)) return k;
    var n=normOpp(m.opponent), ks=Object.keys(map), i;
    for(i=0;i<ks.length;i++){ var p=ks[i].split("|"); if(p[0]===m.date&&normOpp(p.slice(1).join("|"))===n) return ks[i]; }
    return null;
  }
  function sumMap(o){ var t=0; Object.keys(o||{}).forEach(function(k){ t+=safeNum(o[k]); }); return t; }
  function linkedMatch(m){
    if(m.matchId){ var x=db.matches.filter(function(q){ return q.id===m.matchId; })[0]; if(x) return x; }
    return null;
  }
  function matchScoreText(m){ var x=linkedMatch(m); if(x) return x.scoreFor+"-"+x.scoreAgainst; return m.score||""; }
  function viewGoals(){
    var d=daveData();
    if(!isDaveTeam()) return pageHead("Goals &amp; Assists","")+'<p class="help">This view is set up for the Under 14 Girls.</p>';
    var matches=(d.matchList||[]).filter(function(m){ return m.opponent && !/^CUR$/i.test(m.opponent) && !/BYE/i.test(m.opponent); });
    var byId={};
    (d.goals||[]).forEach(function(g){ byId[g.playerId]=g; });
    var players=(d.players||[]).filter(function(p){ return byId[p.id]; });
    function tot(p,kind){ var g=byId[p.id]; return sumMap(kind==="G"?g.goals:g.assists); }
    players.sort(function(a,b){ return tot(b,"G")-tot(a,"G"); });
    var ed=state.goalsEdit;
    var head='<tr><th class="sticky">Player</th><th>G</th><th>A</th>'+matches.map(function(m){
      var sc=matchScoreText(m);
      var scoreHtml=ed?'<input class="ga-score" data-act="ga-score" data-mid="'+esc(m.matchId||"")+'" data-key="'+esc(ckey(m))+'" value="'+esc(sc)+'" size="4" aria-label="Score for '+esc(m.opponent)+'" placeholder="0-0">':esc(sc);
      return "<th>"+fmtShortDate(m.date)+"<br>"+esc(m.opponent)+"<br>"+scoreHtml+"</th>";
    }).join("")+"</tr>";
    var body=players.map(function(p){
      var g=byId[p.id];
      var cells=matches.map(function(m){
        var kg=findKey(g.goals,m), ka=findKey(g.assists,m);
        var gv=kg?g.goals[kg]:0, av=ka?g.assists[ka]:0;
        if(ed){
          return '<td class="ga-cell"><label class="ga-lab">G <input class="ga-in" type="number" min="0" max="99" data-act="ga" data-kind="G" data-pid="'+esc(p.id)+'" data-key="'+esc(ckey(m))+'" value="'+(gv||"")+'" aria-label="Goals, '+esc(p.name)+', '+esc(m.opponent)+'"></label>'+
            '<label class="ga-lab">A <input class="ga-in" type="number" min="0" max="99" data-act="ga" data-kind="A" data-pid="'+esc(p.id)+'" data-key="'+esc(ckey(m))+'" value="'+(av||"")+'" aria-label="Assists, '+esc(p.name)+', '+esc(m.opponent)+'"></label></td>';
        }
        var bits=[];
        if(gv) bits.push('<span class="role-code role-C">'+gv+"G</span>");
        if(av) bits.push('<span class="role-code role-F">'+av+"A</span>");
        return "<td>"+bits.join(" ")+"</td>";
      }).join("");
      return '<tr><th class="sticky">'+esc(p.name)+'</th><td><strong data-tot="G" data-pid="'+esc(p.id)+'">'+tot(p,"G")+'</strong></td><td data-tot="A" data-pid="'+esc(p.id)+'">'+tot(p,"A")+"</td>"+cells+"</tr>";
    }).join("");
    return pageHead("Goals &amp; Assists","Per-match goals (G) and assists (A) from the shared workbook, including friendlies and cup games. Sample names only.",
        '<button type="button" class="btn btn-small'+(ed?"":" btn-outline")+'" data-act="goals-edit-toggle">'+(ed?"Done editing":"Edit figures")+"</button>")+
      daveNote()+editBar("goals")+
      (ed?'<p class="note">Edit mode: type the goals (G) and assists (A) each player had in each match, and match scores in the column headings (scores are shared with the Matches tab). Totals update as you type. Press <strong>Save</strong> when you are done.</p>':"")+
      '<p class="help">A few score cells in the original sheet were stored as dates (for example 6-1 became 6 January). Those have been read back as scores. League reports on the Season Campaign tab are the match-day write-up if a total differs. Two games on the same day are shown in separate columns.</p>'+
      '<div class="table-wrap sheet-wrap"><table class="data sheet-grid"><thead>'+head+"</thead><tbody>"+(body||"<tr><td>No players yet.</td></tr>")+"</tbody></table></div>";
  }
  function setGoalCell(pid,key,kind,val){
    var d=daveData(), g=(d.goals||[]).filter(function(x){ return x.playerId===pid; })[0];
    if(!g) return;
    var map=kind==="G"?g.goals:g.assists;
    var mm=null; (d.matchList||[]).forEach(function(m){ if(ckey(m)===key) mm=m; });
    var k=mm?(findKey(map,mm)||key):key;
    var n=Math.max(0,Math.min(99,Math.floor(safeNum(val))));
    if(n>0) map[k]=n; else delete map[k];
    g.goalTotal=sumMap(g.goals); g.assistTotal=sumMap(g.assists);
    var tg=document.querySelector('[data-tot="G"][data-pid="'+pid+'"]'), ta=document.querySelector('[data-tot="A"][data-pid="'+pid+'"]');
    if(tg) tg.textContent=g.goalTotal; if(ta) ta.textContent=g.assistTotal;
    markDirty("goals");
  }
  function setScoreFromGoals(el){
    var v=el.value.trim(), mid=el.getAttribute("data-mid");
    var mm=/^(\d+)\s*[-–]\s*(\d+)$/.exec(v);
    if(!mm){ if(v!=="") toast("Type a score like 3-0."); return; }
    var x=db.matches.filter(function(q){ return q.id===mid; })[0];
    if(!x){ toast("This match is not linked to the Matches tab, so its score can't be changed here."); return; }
    x.scoreFor=+mm[1]; x.scoreAgainst=+mm[2]; x.result=x.scoreFor>x.scoreAgainst?"W":x.scoreFor===x.scoreAgainst?"D":"L";
    persist(); syncMatchesIntoPayload(); markDirty("goals"); markDirty("matches");
  }

  /* ---- match hook ---- */
  function afterMatchEdit(){
    if(!isDaveTeam()) return;
    syncMatchesIntoPayload();
    saveDomain("matches");
  }

  /* ---- season campaign ---- */
  function campRows(){
    var d=daveData(), list=(d.campaignMatches||[]);
    return list.map(function(e,i){
      var m=e.matchId?db.matches.filter(function(q){ return q.id===e.matchId; })[0]:null;
      var date=m?m.date:(e.date||"");
      var opp=e.opponent||(m?stripRound(m.opponent):"");
      var ha=m?m.homeAway:(e.ha||"");
      var score=m?(m.scoreFor+"-"+m.scoreAgainst):(e.score||"");
      var res=m?m.result:"";
      return {i:i,e:e,m:m,date:date,opp:opp,ha:ha,score:score,res:res};
    });
  }
  function sortedCampRows(){
    var rows=campRows(), k=state.campSort.key, dir=state.campSort.dir;
    if(k==="round") return rows;
    rows.sort(function(a,b){
      var x,y;
      if(k==="opponent"){ x=a.opp.toLowerCase(); y=b.opp.toLowerCase(); return dir*(x<y?-1:x>y?1:0); }
      if(k==="date"){ x=a.date||"9999"; y=b.date||"9999"; return dir*(x<y?-1:x>y?1:0); }
      if(k==="score"){ x=a.score?+a.score.split("-")[0]-+a.score.split("-")[1]:-99; y=b.score?+b.score.split("-")[0]-+b.score.split("-")[1]:-99; return dir*(x-y); }
      return 0;
    });
    return rows;
  }
  function viewDaveCampaign(){
    var d=daveData(), header=d.campaignHeader||{};
    var stats=(header.lines||[]).map(function(line){ return "<li>"+esc(line)+"</li>"; }).join("");
    var rows=sortedCampRows(), ss=state.campSort;
    function th(label,key){
      var on=ss.key===key, arrow=on?(ss.dir>0?" ▲":" ▼"):"";
      return '<th><button type="button" class="sort-btn'+(on?" is-on":"")+'" data-act="camp-sort" data-key="'+key+'" aria-label="Sort by '+label+'">'+label+arrow+"</button></th>";
    }
    var table='<div class="table-wrap"><table class="data camp-table"><thead><tr>'+th("Round","round")+th("Date","date")+th("Opponent","opponent")+"<th>H/A</th>"+th("Score","score")+"<th>R</th></tr></thead><tbody>"+
      rows.map(function(r){ return "<tr><td><a href=\"#camp-"+r.i+"\">"+esc(r.e.title||"")+"</a></td><td>"+(r.date?esc(fmtDate(r.date)):"—")+"</td><td>"+esc(r.opp||"—")+"</td><td>"+esc(r.ha||"")+"</td><td>"+esc(r.score||"")+"</td><td>"+esc(r.res||"")+"</td></tr>"; }).join("")+"</tbody></table></div>";
    var cards=rows.map(function(r){
      var b=r.e;
      function field(label,val){ if(!val) return ""; return '<div class="campaign-field"><dt>'+esc(label)+"</dt><dd>"+esc(val)+"</dd></div>"; }
      return '<article class="campaign-card'+(b.afterReset?" is-reset":"")+'" id="camp-'+r.i+'">'+
        '<div class="camp-card-head"><h3>'+esc(b.heading||b.title||"")+'</h3><div class="toolbar no-print"><button type="button" class="btn btn-ghost btn-small" data-act="camp-edit" data-i="'+r.i+'">Edit</button><button type="button" class="btn btn-ghost btn-small" data-act="camp-del" data-i="'+r.i+'">Delete</button></div></div>'+
        '<div class="campaign-meta">'+
          field("Date", r.date?fmtDate(r.date):"")+field("Opponent", r.opp)+field("Home / away", r.ha)+
          field("Final score", r.score)+field("Half time", b.halfTime)+field("Goals", b.goals)+field("Assists", b.assists)+
          field("Captain", b.captain)+field("Players of the match", b.potm)+field("Ref", b.ref)+field("Lines person", b.lines)+field("Video", b.video)+
          field("Time on pitch", b.timeOnPitch)+field("Half-time fruit", b.fruit)+field("Absences", b.absences)+field("Injuries", b.injuries)+field("Opposition coaches", b.oppCoaches)+
        "</div>"+
        (b.insights?field("Insights", b.insights):"")+(b.highlights?field("Highlights", b.highlights):"")+(b.lessons?field("Lessons", b.lessons):"")+
        ((b.extra&&b.extra.length)?field("Notes", b.extra.join("\n")):"")+
        "</article>";
    }).join("");
    var sortSel='<label>Sort by <select id="camp-sort-sel"><option value="round:1"'+(ss.key==="round"?" selected":"")+'>Round order (original)</option><option value="opponent:1"'+(ss.key==="opponent"&&ss.dir>0?" selected":"")+'>Opponent A–Z</option><option value="opponent:-1"'+(ss.key==="opponent"&&ss.dir<0?" selected":"")+'>Opponent Z–A</option><option value="date:1"'+(ss.key==="date"&&ss.dir>0?" selected":"")+'>Date, oldest first</option><option value="date:-1"'+(ss.key==="date"&&ss.dir<0?" selected":"")+'>Date, newest first</option></select></label>';
    return pageHead("League Campaign","Match-by-match 2026 league diary, including phase totals and the after-reset rounds. Dates, opponents and scores are shared with the Matches tab. Sample names only.",
        '<button type="button" class="btn btn-small" data-act="camp-add">Add round</button>')+
      daveNote()+editBar("campaign")+
      '<div class="campaign-summary"><div class="camp-card-head"><h2>Season totals</h2><div class="toolbar no-print"><button type="button" class="btn btn-ghost btn-small" data-act="camp-totals">Edit totals</button></div></div><ul>'+(stats||"<li>No totals yet.</li>")+"</ul></div>"+
      '<div class="filters">'+sortSel+'<span class="help">Click a column heading to sort the table and the round cards below it; click again to reverse.</span></div>'+
      table+(cards||'<p class="help">No rounds yet — press Add round.</p>');
  }
  function campForm(i){
    var d=daveData(), list=d.campaignMatches, isNew=(i==null);
    var b=isNew?{heading:"",title:"",halfTime:"",goals:"",assists:"",captain:"",potm:"",ref:"",lines:"",video:"",timeOnPitch:"",fruit:"",absences:"",injuries:"",oppCoaches:"",insights:"",highlights:"",lessons:""}:list[i];
    var m=(!isNew&&b.matchId)?db.matches.filter(function(q){ return q.id===b.matchId; })[0]:null;
    var date=m?m.date:(b.date||todayISO()), opp=b.opponent||(m?stripRound(m.opponent):""), ha=m?m.homeAway:(b.ha||"Home");
    var sf=m?m.scoreFor:"", sa=m?m.scoreAgainst:"";
    function tf(label,name,val,full){ return '<div class="field'+(full?" field-wide":"")+'"><label>'+label+'</label><input name="'+name+'" value="'+esc(val||"")+'"></div>'; }
    function ta(label,name,val){ return '<div class="field field-wide"><label>'+label+'</label><textarea name="'+name+'" rows="3">'+esc(val||"")+"</textarea></div>"; }
    state.modal="<h2>"+(isNew?"Add a round":"Edit round")+"</h2><form id='camp-form' class='form'>"+
      '<div class="grid-2">'+tf("Round title (e.g. Round 5)","title",b.title)+tf("Heading (shown on the card)","heading",b.heading)+
      '<div class="field"><label>Date</label><input name="date" type="date" value="'+esc(date)+'"></div>'+
      tf("Opponent","opponent",opp)+
      '<div class="field"><label>Home or away</label><select name="ha"><option'+(ha==="Home"?" selected":"")+'>Home</option><option'+(ha==="Away"?" selected":"")+'>Away</option><option'+(ha==="Neutral"?" selected":"")+'>Neutral</option></select></div>'+
      '<div class="field"><label>Score for</label><input name="sf" type="number" min="0" value="'+esc(sf)+'"></div>'+
      '<div class="field"><label>Score against</label><input name="sa" type="number" min="0" value="'+esc(sa)+'"></div>'+
      tf("Half time","halfTime",b.halfTime)+tf("Goals","goals",b.goals)+tf("Assists","assists",b.assists)+tf("Captain","captain",b.captain)+tf("Players of the match","potm",b.potm)+
      tf("Ref","ref",b.ref)+tf("Lines person","lines",b.lines)+tf("Video","video",b.video)+tf("Time on pitch","timeOnPitch",b.timeOnPitch)+tf("Half-time fruit","fruit",b.fruit)+
      tf("Absences","absences",b.absences)+tf("Injuries","injuries",b.injuries)+tf("Opposition coaches","oppCoaches",b.oppCoaches)+"</div>"+
      ta("Insights","insights",b.insights)+ta("Highlights","highlights",b.highlights)+ta("Lessons","lessons",b.lessons)+
      '<p class="help">Date, opponent, home/away and score are saved to the Matches tab too, so you only enter them once.</p>'+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    document.getElementById("camp-form").addEventListener("submit",function(e){
      e.preventDefault();
      var f=e.target, ent=isNew?{matchId:""}:b;
      ["title","heading","halfTime","goals","assists","captain","potm","ref","lines","video","timeOnPitch","fruit","absences","injuries","oppCoaches","insights","highlights","lessons"].forEach(function(k){ ent[k]=f[k].value.trim(); });
      ent.opponent=f.opponent.value.trim(); ent.ha=f.ha.value; ent.date=f.date.value;
      var hasScore=f.sf.value!==""&&f.sa.value!=="";
      var mm=ent.matchId?db.matches.filter(function(q){ return q.id===ent.matchId; })[0]:null;
      if(!mm&&(hasScore||isNew)){
        mm={id:HCFC.uid("m"),teamId:DAVE_TEAM,date:ent.date,opponent:ent.opponent,homeAway:ent.ha,scoreFor:0,scoreAgainst:0,result:"D"};
        db.matches.push(mm); ent.matchId=mm.id;
      }
      if(mm){
        var prefix=(/^(\d+\s+)/.exec(mm.opponent)||[,""])[1];
        mm.date=ent.date; mm.opponent=prefix+ent.opponent; mm.homeAway=ent.ha;
        if(hasScore){ mm.scoreFor=+f.sf.value; mm.scoreAgainst=+f.sa.value; mm.result=mm.scoreFor>mm.scoreAgainst?"W":mm.scoreFor===mm.scoreAgainst?"D":"L"; ent.score=mm.scoreFor+"-"+mm.scoreAgainst; }
      } else if(hasScore){ ent.score=f.sf.value+"-"+f.sa.value; }
      if(!ent.heading) ent.heading=(ent.title?ent.title+" - ":"")+(ent.date?fmtDate(ent.date)+" ":"")+"vs "+ent.opponent;
      if(isNew) list.push(ent);
      persist(); syncMatchesIntoPayload();
      saveDomain("campaign"); saveDomain("matches");
      state.modal=null; toast("Saved ✓");
    });
  }
  function totalsForm(){
    var d=daveData(), lines=((d.campaignHeader||{}).lines||[]).join("\n");
    state.modal="<h2>Season totals</h2><form id='tot-form' class='form'><div class='field'><label for='tot-lines'>One line per total</label><textarea id='tot-lines' name='lines' rows='9'>"+esc(lines)+"</textarea></div>"+
      '<div class="toolbar"><button class="btn" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="close-modal">Cancel</button></div></form>';
    render(true);
    document.getElementById("tot-form").addEventListener("submit",function(e){
      e.preventDefault();
      d.campaignHeader=d.campaignHeader||{title:"League Campaign",lines:[]};
      d.campaignHeader.lines=e.target.lines.value.split("\n").map(function(x){ return x.trim(); }).filter(Boolean);
      saveDomain("campaign"); state.modal=null; toast("Saved ✓");
    });
  }

  /* ---- player profile pages (scaffold) ---- */

  /* ---- career history (past seasons from club sheets; data lives in the encrypted vault as careerHistory.seasons) ---- */
  var CAREER_BUILTIN = {"v":4,"seasons":[{"id":"2026-hcfc-u12g","season":"2026","club":"Hume City FC","team":"Under 12 Girls","source":"2026 Under 12 Girls sheet ('Bron 2026 U12 Girls Shared'), tabs 'Matches - Matches', 'Goals & Assists  - Matches' and 'Win % - Competition Matches'. Competition games only: 18 played (rounds 2 to 18 plus the semi-final). Not counted: round 1 (bye), two CUR rounds with no game, and 17 other games before the competition (2 friendlies, 12 JSL games and 3 WS Cup games), which are shown in the game list.","teamGames":18,"record":{"wins":15,"draws":2,"losses":1,"goalsFor":66,"goalsAgainst":9},"note":"15 wins, 2 draws, 1 defeat; 66 goals for, 9 against (18 competition matches, including the semi-final and one forfeit win)","games":[{"col":"V","date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","kind":"comp","round":2},{"col":"W","date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","kind":"comp","round":3},{"col":"X","date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","kind":"comp","round":4},{"col":"Y","date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","kind":"comp","round":5},{"col":"Z","date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","kind":"comp","round":6},{"col":"AB","date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","kind":"comp","round":7},{"col":"AC","date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","kind":"comp","round":8},{"col":"AD","date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","kind":"comp","round":9},{"col":"AF","date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","kind":"comp","round":10},{"col":"AG","date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","kind":"comp","round":11},{"col":"AH","date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","kind":"comp","round":12},{"col":"AI","date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","kind":"comp","round":13},{"col":"AJ","date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","kind":"comp","round":14},{"col":"AK","date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","kind":"comp","round":15},{"col":"AL","date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","kind":"comp","round":16},{"col":"AM","date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","kind":"comp","round":17},{"col":"AN","date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","kind":"comp","round":18},{"col":"AO","date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","kind":"comp"}],"friendlies":[{"col":"D","date":"Feb 8","opponent":"Whittlesea Rangers","ha":"Home","score":"3-0","result":"W","kind":"friendly"},{"col":"E","date":"Feb 21","opponent":"JSL Broxham Black","ha":"Home","score":"0-4","result":"L","kind":"JSL"},{"col":"F","date":"Feb 21","opponent":"JSL Broxham Grey","ha":"Home","score":"0-6","result":"L","kind":"JSL"},{"col":"G","date":"Feb 22","opponent":"Brunswick City","ha":"Home","score":"1-1","result":"D","kind":"friendly"},{"col":"H","date":"Feb 28","opponent":"JSL South Melb","ha":"Away","score":"0-4","result":"L","kind":"JSL"},{"col":"I","date":"Feb 28","opponent":"JSL Green Gully","ha":"Away","score":"9-0","result":"W","kind":"JSL"},{"col":"J","date":"Mar 14","opponent":"JSL Essen Royals","ha":"Away","score":"0-0","result":"D","kind":"JSL"},{"col":"K","date":"Mar 14","opponent":"JSL Doreen","ha":"Away","score":"2-0","result":"W","kind":"JSL"},{"col":"L","date":"Mar 21","opponent":"JSL Moonee Ponds","ha":"Home","score":"1-4","result":"L","kind":"JSL"},{"col":"M","date":"Apr 12","opponent":"WS Cup Altona City","ha":"Away","score":"4-0","result":"W","kind":"WS Cup"},{"col":"N","date":"Apr 12","opponent":"WS Cup Westside Strikers","ha":"Away","score":"3-0","result":"W","kind":"WS Cup"},{"col":"O","date":"Apr 12","opponent":"WS Cup Altona City FINAL","ha":"Away","score":"1-0","result":"W","kind":"WS Cup"},{"col":"P","date":"Apr 16","opponent":"JSL Green Gully","ha":"Away","score":"2-0","result":"W","kind":"JSL"},{"col":"Q","date":"Apr 16","opponent":"JSL Doreen","ha":"Away","score":"1-1","result":"D","kind":"JSL"},{"col":"R","date":"Apr 16","opponent":"JSL Essen Royals","ha":"Away","score":"0-2","result":"L","kind":"JSL"},{"col":"S","date":"Apr 18","opponent":"JSL Green Gully","ha":"Away","score":"4-0","result":"W","kind":"JSL"},{"col":"T","date":"Apr 18","opponent":"JSL Essen Royals","ha":"Away","score":"0-1","result":"L","kind":"JSL"}],"otherLabel":"other games (friendlies, JSL and WS Cup)","players":{"pl-u14d-01":{"name":"Ayla","played":5,"of":18,"goals":0,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"}],"note":"1 assist in the competition games (Goals & Assists tab).","assists":1},"pl-u14d-02":{"name":"Chloe","played":17,"of":18,"goals":1,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false}],"note":"5 assists in the competition games (Goals & Assists tab).","assists":5},"pl-u14d-03":{"name":"Feyza","played":16,"of":18,"goals":0,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"A"},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"A"},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"A"},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":false,"goals":0,"friendly":false,"status":"A"},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false}],"note":"2 assists in the competition games (Goals & Assists tab).","assists":2},"pl-u14d-04":{"name":"Leyla","played":5,"of":18,"goals":0,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":2,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"}],"note":"1 assist in the competition games (Goals & Assists tab).","assists":1},"pl-u14d-05":{"name":"Maya","played":17,"of":18,"goals":21,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":true,"goals":2,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"A"},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":3,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":3,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":3,"friendly":false},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false}],"note":"6 assists in the competition games (Goals & Assists tab).","assists":6},"pl-u14d-06":{"name":"Malak","played":17,"of":18,"goals":2,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":false,"goals":0,"friendly":true,"status":"PS"},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"PS"},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false}],"note":"2 assists in the competition games (Goals & Assists tab).","assists":2},"pl-u14d-07":{"name":"Menna","played":17,"of":18,"goals":0,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false}],"note":"1 assist in the competition games (Goals & Assists tab).","assists":1},"pl-u14d-08":{"name":"Sofia","played":17,"of":18,"goals":28,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":true,"goals":5,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":4,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":1,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":true,"goals":4,"friendly":false},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":3,"friendly":false},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":3,"friendly":false},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":3,"friendly":false},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false}],"note":"8 assists in the competition games (Goals & Assists tab).","assists":8},"pl-u14d-09":{"name":"Azaria","played":5,"of":18,"goals":0,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"A"},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"A"},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"A"},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"}]},"pl-u14d-10":{"name":"Belinay","played":13,"of":18,"goals":0,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"A"},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"A"},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"A"},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"A"},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"A"},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false}]},"pl-u14d-11":{"name":"Selen","played":17,"of":18,"goals":1,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"A"},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"A"},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"A"},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false}],"note":"2 assists in the competition games (Goals & Assists tab).","assists":2},"pl-u14d-12":{"name":"Alyssa","played":16,"of":18,"goals":2,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":false,"goals":0,"friendly":false,"status":"A"}],"note":"7 assists in the competition games (Goals & Assists tab).","assists":7},"pl-u14d-13":{"name":"Kayla","played":15,"of":18,"goals":4,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":false,"goals":0,"friendly":false,"status":"S"},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":false,"goals":0,"friendly":false,"status":"A"}],"note":"1 assist in the competition games (Goals & Assists tab).","assists":1},"pl-u14d-14":{"name":"Mira","played":15,"of":18,"goals":1,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":true,"played":false,"goals":0,"friendly":true,"status":"I"},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":true,"played":false,"goals":0,"friendly":false,"status":"S"},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"S"},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false}],"note":"4 assists in the competition games (Goals & Assists tab).","assists":4},"pl-u14d-15":{"name":"Reema","played":10,"of":18,"goals":0,"games":[{"date":"Feb 8","opponent":"Whittlesea Rangers (friendly)","ha":"Home","score":"3-0","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Black (JSL)","ha":"Home","score":"0-4","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Feb 21","opponent":"JSL Broxham Grey (JSL)","ha":"Home","score":"0-6","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Feb 22","opponent":"Brunswick City (friendly)","ha":"Home","score":"1-1","result":"D","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL South Melb (JSL)","ha":"Away","score":"0-4","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Feb 28","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"9-0","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-0","result":"D","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Mar 14","opponent":"JSL Doreen (JSL)","ha":"Away","score":"2-0","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Mar 21","opponent":"JSL Moonee Ponds (JSL)","ha":"Home","score":"1-4","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City (WS Cup)","ha":"Away","score":"4-0","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Westside Strikers (WS Cup)","ha":"Away","score":"3-0","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 12","opponent":"WS Cup Altona City FINAL (WS Cup)","ha":"Away","score":"1-0","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"2-0","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Doreen (JSL)","ha":"Away","score":"1-1","result":"D","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 16","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-2","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Green Gully (JSL)","ha":"Away","score":"4-0","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 18","opponent":"JSL Essen Royals (JSL)","ha":"Away","score":"0-1","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"May 3","opponent":"Dallas City","ha":"Home","score":"5-1","result":"W","listed":false,"played":false,"goals":0,"friendly":false},{"date":"May 10","opponent":"Kensington","ha":"Away","score":"3-0","result":"W","listed":false,"played":false,"goals":0,"friendly":false},{"date":"May 17","opponent":"Heidelberg United","ha":"Home","score":"6-1","result":"W","listed":false,"played":false,"goals":0,"friendly":false},{"date":"May 24","opponent":"Darebin","ha":"Away","score":"1-1","result":"D","listed":false,"played":false,"goals":0,"friendly":false},{"date":"May 31","opponent":"Eltham","ha":"Home","score":"4-1","result":"W","listed":false,"played":false,"goals":0,"friendly":false},{"date":"Jun 14","opponent":"Northern Falcons","ha":"Away","score":"6-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 22","opponent":"Brunswick City","ha":"Home","score":"6-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"S"},{"date":"Jun 28","opponent":"Dallas City","ha":"Away","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 12","opponent":"Kensington (forfeit)","ha":"Home","score":"3-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false},{"date":"Jul 19","opponent":"Preston","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 26","opponent":"Heidelberg","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 2","opponent":"Darebin","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 9","opponent":"Eltham","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 16","opponent":"Doreen","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 23","opponent":"Northern Falcons","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 30","opponent":"Brunswick City","ha":"Away","score":"5-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"S"},{"date":"Sept 6","opponent":"Dallas City","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 13","opponent":"Semi Final Spring Hills","ha":"Neutral","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false}]}}},{"id":"2025-u11g","season":"2025","club":"Hume City FC","team":"Under 11 Girls","source":"2025 U11 Girls sheet, tabs 'Matches - Matches' and 'Goals & Assists  - Matches'. Competition games only: 17 played rounds. Not counted: round 3 (bye), two CUR rounds with no game, and six pre-season friendlies (shown in the game list, not counted).","teamGames":17,"record":{"wins":11,"draws":1,"losses":5,"goalsFor":47,"goalsAgainst":20},"note":"11 wins, 1 draw, 5 defeats; 47 goals for, 20 against (17 competition matches)","games":[{"col":"J","date":"Apr 27","opponent":"Northern Falcons","ha":"Home","score":"1-1","result":"D","kind":"comp","round":1},{"col":"K","date":"May 4","opponent":"Darebin Falcons","ha":"Away","score":"5-1","result":"W","kind":"comp","round":2},{"col":"M","date":"May 18","opponent":"Brunswick City","ha":"Away","score":"1-3","result":"L","kind":"comp","round":4},{"col":"N","date":"May 25","opponent":"Darebin Falcons","ha":"Home","score":"4-0","result":"W","kind":"comp","round":5},{"col":"O","date":"Jun 1","opponent":"Doreen United DAN","ha":"Away","score":"0-4","result":"L","kind":"comp","round":6},{"col":"Q","date":"Jun 15","opponent":"Moonee Ponds","ha":"Home","score":"3-1","result":"W","kind":"comp","round":7},{"col":"R","date":"Jun 22","opponent":"Northern Falcons","ha":"Home","score":"5-2","result":"W","kind":"comp","round":8},{"col":"S","date":"Jun 29","opponent":"Doreen United MATT","ha":"Away","score":"1-0","result":"W","kind":"comp","round":9},{"col":"T","date":"Jul 6","opponent":"Moonee Ponds","ha":"Away","score":"1-2","result":"L","kind":"comp","round":10},{"col":"V","date":"Jul 20","opponent":"Pascoe Vale","ha":"Home","score":"5-0","result":"W","kind":"comp","round":11},{"col":"W","date":"Jul 27","opponent":"Darebin Falcons WOMEN","ha":"Home","score":"7-0","result":"W","kind":"comp","round":12},{"col":"X","date":"Aug 3","opponent":"Keilor Park","ha":"Away","score":"0-2","result":"L","kind":"comp","round":13},{"col":"Y","date":"Aug 10","opponent":"Brunswick Zebras","ha":"Away","score":"3-1","result":"W","kind":"comp","round":14},{"col":"Z","date":"Aug 17","opponent":"Watsonia Heights","ha":"Home","score":"4-1","result":"W","kind":"comp","round":15},{"col":"AA","date":"Aug 24","opponent":"Brunswick City","ha":"Away","score":"0-1","result":"L","kind":"comp","round":16},{"col":"AB","date":"Aug 31","opponent":"Darebin Falcons","ha":"Home","score":"3-0","result":"W","kind":"comp","round":17},{"col":"AC","date":"Sept 7","opponent":"Doreen United DAN","ha":"Away","score":"4-1","result":"W","kind":"comp","round":18}],"friendlies":[{"col":"D","date":"Feb 9","opponent":"Eltham U10","ha":"Home","score":"4-1","result":"W","kind":"friendly"},{"col":"E","date":"Feb 23","opponent":"Green Gully U12","ha":"Home","score":"3-4","result":"L","kind":"friendly"},{"col":"F","date":"Mar 2","opponent":"Westside Strikers U11","ha":"Home","score":"0-3","result":"L","kind":"friendly"},{"col":"G","date":"Mar 23","opponent":"Eltham U11","ha":"Home","score":"13-0","result":"W","kind":"friendly"},{"col":"H","date":"Apr 6","opponent":"Spring Hills U11","ha":"Home","score":"4-5","result":"L","kind":"friendly"},{"col":"I","date":"Apr 13","opponent":"Essendon Royals","ha":"Away","score":"3-6","result":"L","kind":"friendly"}],"players":{"pl-u14d-02":{"name":"Chloe","played":16,"of":17,"goals":4,"games":[{"date":"Feb 9","opponent":"Eltham U10 (friendly)","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Feb 23","opponent":"Green Gully U12 (friendly)","ha":"Home","score":"3-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 2","opponent":"Westside Strikers U11 (friendly)","ha":"Home","score":"0-3","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 23","opponent":"Eltham U11 (friendly)","ha":"Home","score":"13-0","result":"W","listed":true,"played":true,"goals":2,"friendly":true},{"date":"Apr 6","opponent":"Spring Hills U11 (friendly)","ha":"Home","score":"4-5","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 13","opponent":"Essendon Royals (friendly)","ha":"Away","score":"3-6","result":"L","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 27","opponent":"Northern Falcons","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 4","opponent":"Darebin Falcons","ha":"Away","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 18","opponent":"Brunswick City","ha":"Away","score":"1-3","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 25","opponent":"Darebin Falcons","ha":"Home","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 1","opponent":"Doreen United DAN","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 15","opponent":"Moonee Ponds","ha":"Home","score":"3-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"S"},{"date":"Jun 22","opponent":"Northern Falcons","ha":"Home","score":"5-2","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 29","opponent":"Doreen United MATT","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 6","opponent":"Moonee Ponds","ha":"Away","score":"1-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 20","opponent":"Pascoe Vale","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 27","opponent":"Darebin Falcons WOMEN","ha":"Home","score":"7-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Aug 3","opponent":"Keilor Park","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 10","opponent":"Brunswick Zebras","ha":"Away","score":"3-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 17","opponent":"Watsonia Heights","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Aug 24","opponent":"Brunswick City","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 31","opponent":"Darebin Falcons","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Sept 7","opponent":"Doreen United DAN","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":1,"friendly":false}],"note":"6 assists in the competition games (Goals & Assists tab).","assists":6.0},"pl-u14d-03":{"name":"Feyza","played":16,"of":17,"goals":0,"games":[{"date":"Feb 9","opponent":"Eltham U10 (friendly)","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 23","opponent":"Green Gully U12 (friendly)","ha":"Home","score":"3-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 2","opponent":"Westside Strikers U11 (friendly)","ha":"Home","score":"0-3","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 23","opponent":"Eltham U11 (friendly)","ha":"Home","score":"13-0","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 6","opponent":"Spring Hills U11 (friendly)","ha":"Home","score":"4-5","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 13","opponent":"Essendon Royals (friendly)","ha":"Away","score":"3-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 27","opponent":"Northern Falcons","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 4","opponent":"Darebin Falcons","ha":"Away","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 18","opponent":"Brunswick City","ha":"Away","score":"1-3","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 25","opponent":"Darebin Falcons","ha":"Home","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 1","opponent":"Doreen United DAN","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 15","opponent":"Moonee Ponds","ha":"Home","score":"3-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 22","opponent":"Northern Falcons","ha":"Home","score":"5-2","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 29","opponent":"Doreen United MATT","ha":"Away","score":"1-0","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"N"},{"date":"Jul 6","opponent":"Moonee Ponds","ha":"Away","score":"1-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 20","opponent":"Pascoe Vale","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 27","opponent":"Darebin Falcons WOMEN","ha":"Home","score":"7-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 3","opponent":"Keilor Park","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 10","opponent":"Brunswick Zebras","ha":"Away","score":"3-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 17","opponent":"Watsonia Heights","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 24","opponent":"Brunswick City","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 31","opponent":"Darebin Falcons","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 7","opponent":"Doreen United DAN","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false}]},"pl-u14d-05":{"name":"Maya","played":17,"of":17,"goals":10,"games":[{"date":"Feb 9","opponent":"Eltham U10 (friendly)","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Feb 23","opponent":"Green Gully U12 (friendly)","ha":"Home","score":"3-4","result":"L","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Mar 2","opponent":"Westside Strikers U11 (friendly)","ha":"Home","score":"0-3","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 23","opponent":"Eltham U11 (friendly)","ha":"Home","score":"13-0","result":"W","listed":true,"played":true,"goals":5,"friendly":true},{"date":"Apr 6","opponent":"Spring Hills U11 (friendly)","ha":"Home","score":"4-5","result":"L","listed":true,"played":true,"goals":2,"friendly":true},{"date":"Apr 13","opponent":"Essendon Royals (friendly)","ha":"Away","score":"3-6","result":"L","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 27","opponent":"Northern Falcons","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 4","opponent":"Darebin Falcons","ha":"Away","score":"5-1","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"May 18","opponent":"Brunswick City","ha":"Away","score":"1-3","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 25","opponent":"Darebin Falcons","ha":"Home","score":"4-0","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Jun 1","opponent":"Doreen United DAN","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 15","opponent":"Moonee Ponds","ha":"Home","score":"3-1","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jun 22","opponent":"Northern Falcons","ha":"Home","score":"5-2","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Jun 29","opponent":"Doreen United MATT","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 6","opponent":"Moonee Ponds","ha":"Away","score":"1-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 20","opponent":"Pascoe Vale","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jul 27","opponent":"Darebin Falcons WOMEN","ha":"Home","score":"7-0","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Aug 3","opponent":"Keilor Park","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 10","opponent":"Brunswick Zebras","ha":"Away","score":"3-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 17","opponent":"Watsonia Heights","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 24","opponent":"Brunswick City","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 31","opponent":"Darebin Falcons","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 7","opponent":"Doreen United DAN","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":1,"friendly":false}],"note":"9 assists in the competition games (Goals & Assists tab).","assists":9.0},"pl-u14d-07":{"name":"Menna","played":16,"of":17,"goals":5,"games":[{"date":"Feb 9","opponent":"Eltham U10 (friendly)","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Feb 23","opponent":"Green Gully U12 (friendly)","ha":"Home","score":"3-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 2","opponent":"Westside Strikers U11 (friendly)","ha":"Home","score":"0-3","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 23","opponent":"Eltham U11 (friendly)","ha":"Home","score":"13-0","result":"W","listed":true,"played":true,"goals":3,"friendly":true},{"date":"Apr 6","opponent":"Spring Hills U11 (friendly)","ha":"Home","score":"4-5","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 13","opponent":"Essendon Royals (friendly)","ha":"Away","score":"3-6","result":"L","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Apr 27","opponent":"Northern Falcons","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 4","opponent":"Darebin Falcons","ha":"Away","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 18","opponent":"Brunswick City","ha":"Away","score":"1-3","result":"L","listed":true,"played":true,"goals":1,"friendly":false},{"date":"May 25","opponent":"Darebin Falcons","ha":"Home","score":"4-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jun 1","opponent":"Doreen United DAN","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 15","opponent":"Moonee Ponds","ha":"Home","score":"3-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 22","opponent":"Northern Falcons","ha":"Home","score":"5-2","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Jun 29","opponent":"Doreen United MATT","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 6","opponent":"Moonee Ponds","ha":"Away","score":"1-2","result":"L","listed":true,"played":false,"goals":0,"friendly":false,"status":"S"},{"date":"Jul 20","opponent":"Pascoe Vale","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 27","opponent":"Darebin Falcons WOMEN","ha":"Home","score":"7-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Aug 3","opponent":"Keilor Park","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 10","opponent":"Brunswick Zebras","ha":"Away","score":"3-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 17","opponent":"Watsonia Heights","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 24","opponent":"Brunswick City","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 31","opponent":"Darebin Falcons","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 7","opponent":"Doreen United DAN","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false}],"note":"2 assists in the competition games (Goals & Assists tab).","assists":2.0},"pl-u14d-08":{"name":"Sofia","played":17,"of":17,"goals":27,"games":[{"date":"Feb 9","opponent":"Eltham U10 (friendly)","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":1,"friendly":true},{"date":"Feb 23","opponent":"Green Gully U12 (friendly)","ha":"Home","score":"3-4","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 2","opponent":"Westside Strikers U11 (friendly)","ha":"Home","score":"0-3","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Mar 23","opponent":"Eltham U11 (friendly)","ha":"Home","score":"13-0","result":"W","listed":true,"played":true,"goals":3,"friendly":true},{"date":"Apr 6","opponent":"Spring Hills U11 (friendly)","ha":"Home","score":"4-5","result":"L","listed":true,"played":true,"goals":2,"friendly":true},{"date":"Apr 13","opponent":"Essendon Royals (friendly)","ha":"Away","score":"3-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 27","opponent":"Northern Falcons","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":1,"friendly":false},{"date":"May 4","opponent":"Darebin Falcons","ha":"Away","score":"5-1","result":"W","listed":true,"played":true,"goals":4,"friendly":false},{"date":"May 18","opponent":"Brunswick City","ha":"Away","score":"1-3","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 25","opponent":"Darebin Falcons","ha":"Home","score":"4-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jun 1","opponent":"Doreen United DAN","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 15","opponent":"Moonee Ponds","ha":"Home","score":"3-1","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Jun 22","opponent":"Northern Falcons","ha":"Home","score":"5-2","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jun 29","opponent":"Doreen United MATT","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jul 6","opponent":"Moonee Ponds","ha":"Away","score":"1-2","result":"L","listed":true,"played":true,"goals":1,"friendly":false},{"date":"Jul 20","opponent":"Pascoe Vale","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":4,"friendly":false},{"date":"Jul 27","opponent":"Darebin Falcons WOMEN","ha":"Home","score":"7-0","result":"W","listed":true,"played":true,"goals":3,"friendly":false},{"date":"Aug 3","opponent":"Keilor Park","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 10","opponent":"Brunswick Zebras","ha":"Away","score":"3-1","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Aug 17","opponent":"Watsonia Heights","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":3,"friendly":false},{"date":"Aug 24","opponent":"Brunswick City","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 31","opponent":"Darebin Falcons","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":2,"friendly":false},{"date":"Sept 7","opponent":"Doreen United DAN","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":2,"friendly":false}],"note":"1 assist in the competition games (Goals & Assists tab).","assists":1.0},"pl-u14d-10":{"name":"Belinay","played":17,"of":17,"goals":0,"games":[{"date":"Feb 9","opponent":"Eltham U10 (friendly)","ha":"Home","score":"4-1","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Feb 23","opponent":"Green Gully U12 (friendly)","ha":"Home","score":"3-4","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Mar 2","opponent":"Westside Strikers U11 (friendly)","ha":"Home","score":"0-3","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Mar 23","opponent":"Eltham U11 (friendly)","ha":"Home","score":"13-0","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 6","opponent":"Spring Hills U11 (friendly)","ha":"Home","score":"4-5","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 13","opponent":"Essendon Royals (friendly)","ha":"Away","score":"3-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 27","opponent":"Northern Falcons","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 4","opponent":"Darebin Falcons","ha":"Away","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 18","opponent":"Brunswick City","ha":"Away","score":"1-3","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 25","opponent":"Darebin Falcons","ha":"Home","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 1","opponent":"Doreen United DAN","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 15","opponent":"Moonee Ponds","ha":"Home","score":"3-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 22","opponent":"Northern Falcons","ha":"Home","score":"5-2","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 29","opponent":"Doreen United MATT","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 6","opponent":"Moonee Ponds","ha":"Away","score":"1-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 20","opponent":"Pascoe Vale","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 27","opponent":"Darebin Falcons WOMEN","ha":"Home","score":"7-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 3","opponent":"Keilor Park","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 10","opponent":"Brunswick Zebras","ha":"Away","score":"3-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 17","opponent":"Watsonia Heights","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 24","opponent":"Brunswick City","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 31","opponent":"Darebin Falcons","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 7","opponent":"Doreen United DAN","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false}]},"pl-u14d-11":{"name":"Selen","played":17,"of":17,"goals":0,"games":[{"date":"Feb 9","opponent":"Eltham U10 (friendly)","ha":"Home","score":"4-1","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Feb 23","opponent":"Green Gully U12 (friendly)","ha":"Home","score":"3-4","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Mar 2","opponent":"Westside Strikers U11 (friendly)","ha":"Home","score":"0-3","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Mar 23","opponent":"Eltham U11 (friendly)","ha":"Home","score":"13-0","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 6","opponent":"Spring Hills U11 (friendly)","ha":"Home","score":"4-5","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 13","opponent":"Essendon Royals (friendly)","ha":"Away","score":"3-6","result":"L","listed":true,"played":true,"goals":0,"friendly":true},{"date":"Apr 27","opponent":"Northern Falcons","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 4","opponent":"Darebin Falcons","ha":"Away","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 18","opponent":"Brunswick City","ha":"Away","score":"1-3","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 25","opponent":"Darebin Falcons","ha":"Home","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 1","opponent":"Doreen United DAN","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 15","opponent":"Moonee Ponds","ha":"Home","score":"3-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 22","opponent":"Northern Falcons","ha":"Home","score":"5-2","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 29","opponent":"Doreen United MATT","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 6","opponent":"Moonee Ponds","ha":"Away","score":"1-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 20","opponent":"Pascoe Vale","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 27","opponent":"Darebin Falcons WOMEN","ha":"Home","score":"7-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 3","opponent":"Keilor Park","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 10","opponent":"Brunswick Zebras","ha":"Away","score":"3-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 17","opponent":"Watsonia Heights","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 24","opponent":"Brunswick City","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 31","opponent":"Darebin Falcons","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 7","opponent":"Doreen United DAN","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false}]},"pl-u14d-15":{"name":"Reema","played":16,"of":17,"goals":0,"games":[{"date":"Feb 9","opponent":"Eltham U10 (friendly)","ha":"Home","score":"4-1","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Feb 23","opponent":"Green Gully U12 (friendly)","ha":"Home","score":"3-4","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Mar 2","opponent":"Westside Strikers U11 (friendly)","ha":"Home","score":"0-3","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Mar 23","opponent":"Eltham U11 (friendly)","ha":"Home","score":"13-0","result":"W","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 6","opponent":"Spring Hills U11 (friendly)","ha":"Home","score":"4-5","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 13","opponent":"Essendon Royals (friendly)","ha":"Away","score":"3-6","result":"L","listed":false,"played":false,"goals":0,"friendly":true},{"date":"Apr 27","opponent":"Northern Falcons","ha":"Home","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 4","opponent":"Darebin Falcons","ha":"Away","score":"5-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 18","opponent":"Brunswick City","ha":"Away","score":"1-3","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"May 25","opponent":"Darebin Falcons","ha":"Home","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 1","opponent":"Doreen United DAN","ha":"Away","score":"0-4","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 15","opponent":"Moonee Ponds","ha":"Home","score":"3-1","result":"W","listed":true,"played":false,"goals":0,"friendly":false,"status":"S"},{"date":"Jun 22","opponent":"Northern Falcons","ha":"Home","score":"5-2","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jun 29","opponent":"Doreen United MATT","ha":"Away","score":"1-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 6","opponent":"Moonee Ponds","ha":"Away","score":"1-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 20","opponent":"Pascoe Vale","ha":"Home","score":"5-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Jul 27","opponent":"Darebin Falcons WOMEN","ha":"Home","score":"7-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 3","opponent":"Keilor Park","ha":"Away","score":"0-2","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 10","opponent":"Brunswick Zebras","ha":"Away","score":"3-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 17","opponent":"Watsonia Heights","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 24","opponent":"Brunswick City","ha":"Away","score":"0-1","result":"L","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Aug 31","opponent":"Darebin Falcons","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"friendly":false},{"date":"Sept 7","opponent":"Doreen United DAN","ha":"Away","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"friendly":false}]}}},{"id":"2024-u10g","season":"2024","club":"Craigieburn City FC","team":"Under 10 Girls","source":"2024 U10 Girls sheet (file name 'Bron copy of 2024 U10_Girls'), tab 'Matches - Matches'. Competition games only: 14 played rounds. Not counted: rounds 1 and 8 (byes), round 11 on Jul 21 (no score recorded), round 18 on Sept 8 (score 4-0 but every player marked Bye), and two April friendlies (shown in the game list, not counted).","teamGames":14,"record":{"wins":10,"draws":1,"losses":3,"goalsFor":52,"goalsAgainst":13},"note":"10 wins, 1 draw, 3 defeats; 52 goals for, 13 against (14 competition matches)","games":[{"col":"G","date":"Apr 28","round":2,"opponent":"Moreland City","ha":"Away","score":"1-1","result":"D","kind":"comp"},{"col":"H","date":"May 5","round":3,"opponent":"Doreen","ha":"Home","score":"3-0","result":"W","kind":"comp"},{"col":"I","date":"May 12","round":4,"opponent":"Eltham","ha":"Away","score":"2-3","result":"L","kind":"comp"},{"col":"J","date":"May 19","round":5,"opponent":"Fawkner","ha":"Home","score":"1-3","result":"L","kind":"comp"},{"col":"K","date":"May 26","round":6,"opponent":"Moonee","ha":"Home","score":"7-0","result":"W","kind":"comp"},{"col":"L","date":"Jun 2","round":7,"opponent":"Whittlesea","ha":"Away","score":"2-0","result":"W","kind":"comp"},{"col":"N","date":"Jun 16","round":9,"opponent":"Moreland City","ha":"Home","score":"4-1","result":"W","kind":"comp"},{"col":"R","date":"Jul 14","round":10,"opponent":"Doreen","ha":"Away","score":"6-0","result":"W","kind":"comp"},{"col":"T","date":"Jul 28","round":12,"opponent":"Fawkner","ha":"Away","score":"2-5","result":"L","kind":"comp"},{"col":"U","date":"Aug 4","round":13,"opponent":"Moonee","ha":"Away","score":"8-0","result":"W","kind":"comp"},{"col":"V","date":"Aug 11","round":14,"opponent":"Whittlesea","ha":"Home","score":"3-0","result":"W","kind":"comp"},{"col":"W","date":"Aug 18","round":15,"opponent":"Bundoora","ha":"Home","score":"7-0","result":"W","kind":"comp"},{"col":"X","date":"Aug 25","round":16,"opponent":"Moreland City","ha":"Away","score":"4-0","result":"W","kind":"comp"},{"col":"Y","date":"Sept 1","round":17,"opponent":"Doreen","ha":"Home","score":"2-0","result":"W","kind":"comp"}],"friendlies":[{"col":"D","date":"Apr 7","round":"Friendly","opponent":"U11","ha":"","score":"2-6","result":"L","kind":"friendly"},{"col":"E","date":"Apr 14","round":"Friendly","opponent":"Whittlesea","ha":"Home","score":"6-8","result":"L","kind":"friendly"}],"players":{"pl-u14d-01":{"name":"Ayla","played":11,"of":14,"goals":0,"games":[{"date":"Apr 7","opponent":"U11 (friendly)","ha":"—","score":"2-6","result":"L","listed":true,"played":true,"goals":0,"code":"Y","friendly":true},{"date":"Apr 14","opponent":"Whittlesea (friendly)","ha":"Home","score":"6-8","result":"L","listed":true,"played":true,"goals":0,"code":"Y","friendly":true},{"date":"Apr 28","opponent":"Moreland City","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"May 5","opponent":"Doreen","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"May 12","opponent":"Eltham","ha":"Away","score":"2-3","result":"L","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"May 19","opponent":"Fawkner","ha":"Home","score":"1-3","result":"L","listed":true,"played":false,"goals":0,"code":"S","friendly":false,"status":"S"},{"date":"May 26","opponent":"Moonee","ha":"Home","score":"7-0","result":"W","listed":true,"played":false,"goals":0,"code":"S","friendly":false,"status":"S"},{"date":"Jun 2","opponent":"Whittlesea","ha":"Away","score":"2-0","result":"W","listed":true,"played":false,"goals":0,"code":"S","friendly":false,"status":"S"},{"date":"Jun 16","opponent":"Moreland City","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"Jul 14","opponent":"Doreen","ha":"Away","score":"6-0","result":"W","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"Jul 28","opponent":"Fawkner","ha":"Away","score":"2-5","result":"L","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"Aug 4","opponent":"Moonee","ha":"Away","score":"8-0","result":"W","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"Aug 11","opponent":"Whittlesea","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"Aug 18","opponent":"Bundoora","ha":"Home","score":"7-0","result":"W","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"Aug 25","opponent":"Moreland City","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"Sept 1","opponent":"Doreen","ha":"Home","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"code":"Y","friendly":false}],"note":"Training sheet note: \"Missed first 8 sessions - joined Mar 14\"."},"pl-u14d-02":{"name":"Chloe","played":14,"of":14,"goals":14,"games":[{"date":"Apr 7","opponent":"U11 (friendly)","ha":"—","score":"2-6","result":"L","listed":true,"played":false,"goals":0,"code":"A","friendly":true},{"date":"Apr 14","opponent":"Whittlesea (friendly)","ha":"Home","score":"6-8","result":"L","listed":true,"played":true,"goals":0,"code":"Y","friendly":true},{"date":"Apr 28","opponent":"Moreland City","ha":"Away","score":"1-1","result":"D","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"May 5","opponent":"Doreen","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"May 12","opponent":"Eltham","ha":"Away","score":"2-3","result":"L","listed":true,"played":true,"goals":1,"code":"Y","friendly":false},{"date":"May 19","opponent":"Fawkner","ha":"Home","score":"1-3","result":"L","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"May 26","opponent":"Moonee","ha":"Home","score":"7-0","result":"W","listed":true,"played":true,"goals":1,"code":"Y","friendly":false},{"date":"Jun 2","opponent":"Whittlesea","ha":"Away","score":"2-0","result":"W","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"Jun 16","opponent":"Moreland City","ha":"Home","score":"4-1","result":"W","listed":true,"played":true,"goals":1,"code":"Y","friendly":false},{"date":"Jul 14","opponent":"Doreen","ha":"Away","score":"6-0","result":"W","listed":true,"played":true,"goals":2,"code":"Y","friendly":false},{"date":"Jul 28","opponent":"Fawkner","ha":"Away","score":"2-5","result":"L","listed":true,"played":true,"goals":0,"code":"Y","friendly":false},{"date":"Aug 4","opponent":"Moonee","ha":"Away","score":"8-0","result":"W","listed":true,"played":true,"goals":1,"code":"Y","friendly":false},{"date":"Aug 11","opponent":"Whittlesea","ha":"Home","score":"3-0","result":"W","listed":true,"played":true,"goals":2,"code":"Y","friendly":false},{"date":"Aug 18","opponent":"Bundoora","ha":"Home","score":"7-0","result":"W","listed":true,"played":true,"goals":1,"code":"Y","friendly":false},{"date":"Aug 25","opponent":"Moreland City","ha":"Away","score":"4-0","result":"W","listed":true,"played":true,"goals":3,"code":"Y","friendly":false},{"date":"Sept 1","opponent":"Doreen","ha":"Home","score":"2-0","result":"W","listed":true,"played":true,"goals":2,"code":"Y","friendly":false}]}}},{"id":"2023-ccfc-u10g","season":"2023","club":"Craigieburn City FC","team":"Under 10 Girls","source":"2023 Craigieburn City FC Under 10 Girls sheet, tab 'Games & Goals' (league games Apr 30 to Sept 10; practice-game columns excluded)","teamGames":17,"record":{"wins":8,"draws":2,"losses":7,"goalsFor":24,"goalsAgainst":37},"note":"8 wins, 2 draws, 7 defeats; 24 goals for, 37 against","games":[{"col":"K","date":"Apr 30","opponent":"Alphington","ha":"Home","score":"0-1","result":"L"},{"col":"L","date":"May 7","opponent":"Darebin","ha":"Away","score":"0-11","result":"L"},{"col":"M","date":"May 14","opponent":"Clifton","ha":"Home","score":"0-3","result":"L"},{"col":"N","date":"May 21","opponent":"Ivanhoe","ha":"Away","score":"1-4","result":"L"},{"col":"O","date":"May 28","opponent":"Yarra Jets","ha":"Home","score":"2-0","result":"W"},{"col":"P","date":"June 4","opponent":"Fitzroy","ha":"Away","score":"2-1","result":"W"},{"col":"Q","date":"June 11","opponent":"Northern","ha":"Home","score":"1-0","result":"W"},{"col":"R","date":"June 18","opponent":"Alphington","ha":"Home","score":"2-2","result":"D"},{"col":"S","date":"July 9","opponent":"Darebin","ha":"Away","score":"2-6","result":"L"},{"col":"T","date":"July 16","opponent":"Clifton Hill","ha":"Away","score":"0-0","result":"D"},{"col":"U","date":"July 23","opponent":"Invanhoe","ha":"Home","score":"3-1","result":"W"},{"col":"V","date":"July 30","opponent":"Yarra Jets","ha":"Away","score":"1-2","result":"L"},{"col":"W","date":"Aug 6","opponent":"Fitzroy","ha":"Home","score":"1-0","result":"W"},{"col":"X","date":"Aug 13","opponent":"Northern","ha":"Home","score":"2-1","result":"W"},{"col":"Y","date":"Aug 27","opponent":"Alphington","ha":"Away","score":"1-2","result":"L"},{"col":"Z","date":"Sept 3","opponent":"Darebin","ha":"Home","score":"2-1","result":"W"},{"col":"AA","date":"Sept 10","opponent":"Clifton","ha":"Away","score":"4-2","result":"W"}],"players":{"pl-u14d-02":{"name":"Chloe Trump-Crisp","played":15,"of":17,"goals":1,"games":[{"date":"Apr 30","opponent":"Alphington","ha":"Home","score":"0-1","result":"L","listed":true,"played":true,"goals":0},{"date":"May 7","opponent":"Darebin","ha":"Away","score":"0-11","result":"L","listed":true,"played":true,"goals":0},{"date":"May 14","opponent":"Clifton","ha":"Home","score":"0-3","result":"L","listed":true,"played":true,"goals":0},{"date":"May 21","opponent":"Ivanhoe","ha":"Away","score":"1-4","result":"L","listed":true,"played":true,"goals":0},{"date":"May 28","opponent":"Yarra Jets","ha":"Home","score":"2-0","result":"W","listed":true,"played":true,"goals":0},{"date":"June 4","opponent":"Fitzroy","ha":"Away","score":"2-1","result":"W","listed":true,"played":true,"goals":0},{"date":"June 11","opponent":"Northern","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0},{"date":"June 18","opponent":"Alphington","ha":"Home","score":"2-2","result":"D","listed":true,"played":true,"goals":0},{"date":"July 9","opponent":"Darebin","ha":"Away","score":"2-6","result":"L","listed":true,"played":true,"goals":0},{"date":"July 16","opponent":"Clifton Hill","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0},{"date":"July 23","opponent":"Invanhoe","ha":"Home","score":"3-1","result":"W","listed":true,"played":true,"goals":0},{"date":"July 30","opponent":"Yarra Jets","ha":"Away","score":"1-2","result":"L","listed":true,"played":true,"goals":0},{"date":"Aug 6","opponent":"Fitzroy","ha":"Home","score":"1-0","result":"W","listed":true,"played":false,"goals":0},{"date":"Aug 13","opponent":"Northern","ha":"Home","score":"2-1","result":"W","listed":true,"played":false,"goals":0},{"date":"Aug 27","opponent":"Alphington","ha":"Away","score":"1-2","result":"L","listed":true,"played":true,"goals":0},{"date":"Sept 3","opponent":"Darebin","ha":"Home","score":"2-1","result":"W","listed":true,"played":true,"goals":0},{"date":"Sept 10","opponent":"Clifton","ha":"Away","score":"4-2","result":"W","listed":true,"played":true,"goals":1}]},"pl-u14d-15":{"name":"Reema Obeid","played":14,"of":15,"goals":0,"games":[{"date":"Apr 30","opponent":"Alphington","ha":"Home","score":"0-1","result":"L","listed":false,"played":false,"goals":0},{"date":"May 7","opponent":"Darebin","ha":"Away","score":"0-11","result":"L","listed":false,"played":false,"goals":0},{"date":"May 14","opponent":"Clifton","ha":"Home","score":"0-3","result":"L","listed":true,"played":true,"goals":0},{"date":"May 21","opponent":"Ivanhoe","ha":"Away","score":"1-4","result":"L","listed":true,"played":true,"goals":0},{"date":"May 28","opponent":"Yarra Jets","ha":"Home","score":"2-0","result":"W","listed":true,"played":false,"goals":0},{"date":"June 4","opponent":"Fitzroy","ha":"Away","score":"2-1","result":"W","listed":true,"played":true,"goals":0},{"date":"June 11","opponent":"Northern","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0},{"date":"June 18","opponent":"Alphington","ha":"Home","score":"2-2","result":"D","listed":true,"played":true,"goals":0},{"date":"July 9","opponent":"Darebin","ha":"Away","score":"2-6","result":"L","listed":true,"played":true,"goals":0},{"date":"July 16","opponent":"Clifton Hill","ha":"Away","score":"0-0","result":"D","listed":true,"played":true,"goals":0},{"date":"July 23","opponent":"Invanhoe","ha":"Home","score":"3-1","result":"W","listed":true,"played":true,"goals":0},{"date":"July 30","opponent":"Yarra Jets","ha":"Away","score":"1-2","result":"L","listed":true,"played":true,"goals":0},{"date":"Aug 6","opponent":"Fitzroy","ha":"Home","score":"1-0","result":"W","listed":true,"played":true,"goals":0},{"date":"Aug 13","opponent":"Northern","ha":"Home","score":"2-1","result":"W","listed":true,"played":true,"goals":0},{"date":"Aug 27","opponent":"Alphington","ha":"Away","score":"1-2","result":"L","listed":true,"played":true,"goals":0},{"date":"Sept 3","opponent":"Darebin","ha":"Home","score":"2-1","result":"W","listed":true,"played":true,"goals":0},{"date":"Sept 10","opponent":"Clifton","ha":"Away","score":"4-2","result":"W","listed":true,"played":true,"goals":0}]}}}]};
  /* Seasons come from the decrypted vault payload when it has them, merged with the built-in copy
     (current players only) so a login saved before a season was added still gets that season. */
  function careerSeasons(){
    var d=daveData();
    var vs=(d && d.careerHistory && d.careerHistory.seasons) || null;
    var bs=CAREER_BUILTIN.seasons || [];
    if(!vs || !vs.length) return bs;
    var out=[], byId={};
    vs.forEach(function(sn){ var c=JSON.parse(JSON.stringify(sn)); c.players=c.players||{}; byId[c.id]=c; out.push(c); });
    bs.forEach(function(sn){
      var c=byId[sn.id];
      if(!c){ out.push(sn); return; }
      Object.keys(sn.players||{}).forEach(function(pid){ if(!c.players[pid]) c.players[pid]=sn.players[pid]; });
    });
    return out;
  }
  function careerPastPlayers(){
    var d=daveData();
    return (d && d.careerHistory && d.careerHistory.pastPlayers) || null;
  }
  function careerRowsFor(playerId){
    var rows=[];
    careerSeasons().forEach(function(sn){
      var p=sn.players && sn.players[playerId];
      if(p) rows.push({ season:sn, p:p });
    });
    rows.sort(function(a,b){ return String(b.season.season).localeCompare(String(a.season.season)); });
    return rows;
  }
  function careerHistoryHTML(pl){
    var rows=careerRowsFor(pl.id);
    if(!rows.length) return '<p class="profile-empty">No career history added yet</p>';
    var body=rows.map(function(x){
      var sn=x.season, p=x.p;
      var ofNote=(p.of!=null && sn.teamGames!=null && p.of!==sn.teamGames)?'<br><span class="help">'+(p.ofNote?esc(p.ofNote):'of the '+esc(p.of)+' games she was on the squad list for ('+esc(sn.teamGames)+' team games in the season)')+'</span>':"";
      return "<tr><td>"+esc(sn.season)+"</td><td>"+esc(sn.club)+"</td><td>"+esc(sn.team)+"</td><td>"+esc(p.played)+" of "+esc(p.of)+ofNote+"</td><td>"+esc(p.goals)+"</td><td>"+esc(sn.note||"")+"</td></tr>";
    }).join("");
    var details=rows.map(function(x){
      var sn=x.season, p=x.p;
      var games=(p.games||[]).map(function(g){
        var st=!g.listed?'<span class="help">'+(g.friendly?'Not listed':'Not in squad yet')+'</span>':(g.played?'Played':('Did not play'+(g.status?' <span class="help">(sheet mark: '+esc(g.status)+')</span>':'')));
        return "<tr><td>"+esc(g.date)+"</td><td>"+esc(g.opponent)+"</td><td>"+esc(g.ha)+"</td><td>"+esc(g.score)+" "+esc(g.result||"")+"</td><td>"+st+"</td><td>"+(g.played||g.goals?esc(g.goals):"—")+"</td></tr>";
      }).join("");
      if(!games) return "";
      return '<details class="career-games"><summary>Game by game: '+esc(sn.season)+" "+esc(sn.club)+" "+esc(sn.team)+" ("+esc((p.games||[]).length)+' games'+(sn.friendlies&&sn.friendlies.length?', including '+sn.friendlies.length+' '+(sn.otherLabel||'friendlies')+' that are not counted in the season total':'')+')</summary><div class="table-wrap"><table class="data"><thead><tr><th>Date</th><th>Opponent</th><th>H/A</th><th>Score</th><th>'+esc(pl.first||pl.name)+'</th><th>Goals</th></tr></thead><tbody>'+games+"</tbody></table></div></details>";
    }).join("");
    return '<div class="table-wrap"><table class="data career-table"><thead><tr><th>Season</th><th>Club</th><th>Team / age group</th><th>Games played</th><th>Goals</th><th>Team record that season</th></tr></thead><tbody>'+body+"</tbody></table></div>"+details+
      rows.filter(function(x){ return x.p.note; }).map(function(x){ return '<p class="help">'+esc(x.season.season)+": "+esc(x.p.note)+"</p>"; }).join("")+
      '<p class="help">From the club sheets supplied for each season. Scores are shown as the team\'s goals first.</p>';
  }

  function viewPastPlayers(){
    var list=careerPastPlayers();
    var head=pageHead("Past players","Girls named in the earlier season sheets who are not in the current "+esc(team().name)+" squad.");
    if(!list) return head+'<section class="card" id="past-players"><p class="profile-empty">Log out and log in again to load the past players list.</p></section>';
    if(!list.length) return head+'<section class="card" id="past-players"><p class="profile-empty">No past players added yet.</p></section>';
    var seasons=careerSeasons();
    var rows=list.map(function(pp){
      var mine=seasons.filter(function(sn){ return sn.players && sn.players[pp.id]; });
      var yrs=mine.map(function(sn){ return sn.season; }).sort(function(a,b){ return String(b).localeCompare(String(a)); }).join(", ");
      var sum=mine.map(function(sn){ var p=sn.players[pp.id]; return esc(sn.season)+": "+esc(p.played)+" of "+esc(p.of)+", "+esc(p.goals)+(p.goals===1?" goal":" goals"); }).join("<br>");
      return '<tr><td><a class="name-link" href="#past='+encodeURIComponent(pp.id)+'" data-act="past" data-id="'+esc(pp.id)+'">'+esc(pp.name)+"</a>"+(pp.note?'<br><span class="help">'+esc(pp.note)+"</span>":"")+"</td><td>"+esc(yrs||"—")+"</td><td>"+(sum||'<span class="help">No games recorded</span>')+"</td></tr>";
    }).join("");
    return head+'<section class="card" id="past-players"><p class="help">'+list.length+' past players. This list is separate from the Player List; these girls are not on the current roster.</p><div class="table-wrap"><table class="data"><thead><tr><th>Player</th><th>Seasons</th><th>Games played, goals</th></tr></thead><tbody>'+rows+"</tbody></table></div></section>";
  }
  function viewPastProfile(){
    var list=careerPastPlayers()||[];
    var pp=list.filter(function(x){ return x.id===state.pastId; })[0];
    var back='<a class="btn btn-small btn-outline" href="#" data-act="past-back">&larr; Back to Past players</a>';
    if(!pp) return pageHead("Past player not found",list.length?"This past player is not in the list.":"Log out and log in again to load the past players.",back);
    return pageHead(esc(pp.name),"Past player — "+esc(team().name),back)+
      '<div class="profile-head card"><div><span class="help">Past player</span><strong>'+esc(pp.name)+'</strong></div><div><span class="help">Team</span><strong>'+esc(team().name)+'</strong></div></div>'+
      (pp.note?'<p class="help">'+esc(pp.note)+"</p>":"")+
      '<section class="card profile-section" id="profile-career"><h2>Career history</h2>'+careerHistoryHTML({id:pp.id,name:pp.name,first:String(pp.name).split(" ")[0]})+"</section>";
  }

  function viewProfile(){
    var d=daveData(), pl=(d.players||[]).filter(function(p){ return p.id===state.profileId; })[0];
    var back='<a class="btn btn-small btn-outline" href="#" data-act="profile-back">&larr; Back to Training Attendance</a>';
    if(!pl) return pageHead("Player not found","This player is not on the Under 14 Girls list.",back);
    var prof=((d.profiles||{})[pl.id])||{};
    function table(cols,rows){
      if(!rows||!rows.length) return "";
      return '<div class="table-wrap"><table class="data"><thead><tr>'+cols.map(function(c){ return "<th>"+esc(c[1])+"</th>"; }).join("")+"</tr></thead><tbody>"+rows.map(function(r){ return "<tr>"+cols.map(function(c){ return "<td>"+esc(r[c[0]]==null?"":r[c[0]])+"</td>"; }).join("")+"</tr>"; }).join("")+"</tbody></table></div>";
    }
    var h1=table([["season","Season"],["team","Team"],["role","Role"],["games","Games"],["goals","Goals"],["assists","Assists"],["notes","Notes"]],prof.daveHistory);
    var h2=table([["years","Years"],["club","Club"],["team","Team"],["notes","Notes"]],prof.career);
    function empty(){ return '<p class="profile-empty">Nothing added yet — this section is ready to receive data.</p>'; }
    return pageHead(esc(pl.name),"Player profile — "+esc(team().name),back)+
      '<div class="profile-head card"><div><span class="help">Player</span><strong>'+esc(pl.name)+'</strong></div><div><span class="help">Team</span><strong>'+esc(team().name)+"</strong></div></div>"+
      '<section class="card profile-section" id="profile-fitness"><h2>Fitness &amp; ball skills</h2>'+profileFitnessHTML(pl)+"</section>"+
      '<section class="card profile-section" id="profile-career"><h2>Career history</h2>'+careerHistoryHTML(pl)+"</section>"+
      '<section class="card profile-section" id="history-dave"><h2>History under Dave’s teams</h2>'+(h1||empty())+"</section>"+
      (h2?'<section class="card profile-section" id="history-career"><h2>Overall career history</h2>'+h2+"</section>":"");
  }
  function syncHash(){
    var m=/^#player=(.+)$/.exec(location.hash||"");
    var mp=/^#past=(.+)$/.exec(location.hash||"");
    if(m){ state.profileId=decodeURIComponent(m[1]); state.pastId=null; db.currentTeamId=DAVE_TEAM; state.modal=null; }
    else if(mp){ state.pastId=decodeURIComponent(mp[1]); state.profileId=null; db.currentTeamId=DAVE_TEAM; state.modal=null; }
    else { state.profileId=null; state.pastId=null; }
  }
  window.addEventListener("hashchange",function(){ syncHash(); render(); });

  /* ---- click / change / key handlers for the new features ---- */
  function daveClick(act,btn,e){
    var id=btn.getAttribute("data-id");
    switch(act){
      case "profile": e.preventDefault(); state.profileId=id; state.modal=null; try{ history.pushState(null,"","#player="+encodeURIComponent(id)); }catch(x){ location.hash="player="+encodeURIComponent(id); } render(); window.scrollTo(0,0); return true;
      case "past": e.preventDefault(); state.pastId=id; state.profileId=null; state.modal=null; try{ history.pushState(null,"","#past="+encodeURIComponent(id)); }catch(x){ location.hash="past="+encodeURIComponent(id); } render(); window.scrollTo(0,0); return true;
      case "past-back": e.preventDefault(); state.pastId=null; state.tab="past"; try{ history.pushState(null,"",location.pathname+location.search); }catch(x){ location.hash=""; } render(); return true;
      case "profile-back": e.preventDefault(); state.profileId=null; state.tab="tracking"; try{ history.pushState(null,"",location.pathname+location.search); }catch(x){ location.hash=""; } render(); return true;
      case "edit-att": if(isDaveTeam()) attForm(btn.getAttribute("data-pid"),btn.getAttribute("data-date")); return true;
      case "att-clear": (function(){ var d=daveData(), pid=btn.getAttribute("data-pid"), dt=btn.getAttribute("data-date"); var row=(d.training||[]).filter(function(r){ return r.playerId===pid; })[0]; if(row){ row.marks=(row.marks||[]).filter(function(x){ return x.date!==dt; }); recalcRow(row); rebuildDaveAttendance(); saveDomain("training"); } state.modal=null; toast("Saved ✓"); })(); return true;
      case "att-add-session": sessionForm(null); return true;
      case "edit-session": sessionForm(btn.getAttribute("data-date")); return true;
      case "edit-save": saveDomain(btn.getAttribute("data-dom")); render(); toast("Saved ✓"); return true;
      case "edit-export": exportEdits(); return true;
      case "edit-import": var inp=document.getElementById("edits-import"); if(inp) inp.click(); return true;
      case "edit-reset": resetDomain(btn.getAttribute("data-dom")); return true;
      case "goals-edit-toggle": state.goalsEdit=!state.goalsEdit; render(); return true;
      case "camp-sort": (function(){ var k=btn.getAttribute("data-key"); if(state.campSort.key===k) state.campSort.dir=-state.campSort.dir; else state.campSort={key:k,dir:1}; render(); })(); return true;
      case "camp-edit": campForm(+btn.getAttribute("data-i")); return true;
      case "camp-add": campForm(null); return true;
      case "camp-del": (function(){ var i=+btn.getAttribute("data-i"), d=daveData(); if(confirm("Delete this round from the Season Campaign? The match stays on the Matches tab.")){ d.campaignMatches.splice(i,1); saveDomain("campaign"); render(); toast("Saved ✓"); } })(); return true;
      case "camp-totals": totalsForm(); return true;
    }
    return false;
  }
  function daveChange(e){
    var el=e.target; if(!el) return false;
    var act=el.getAttribute&&el.getAttribute("data-act");
    if(el.id==="edits-import"){ if(el.files&&el.files[0]) importEditsFile(el.files[0]); return true; }
    if(el.id==="cmt-filter"){ state.cmtFilter=el.value; render(); return true; }
    if(el.id==="camp-sort-sel"){ var p=el.value.split(":"); state.campSort={key:p[0],dir:+p[1]}; render(); return true; }
    if(act==="ga"){ setGoalCell(el.getAttribute("data-pid"),el.getAttribute("data-key"),el.getAttribute("data-kind"),el.value); return true; }
    if(act==="ga-score"){ setScoreFromGoals(el); return true; }
    return false;
  }
  function daveKey(e){
    if((e.key==="Enter"||e.key===" ")&&e.target&&e.target.getAttribute&&e.target.getAttribute("data-act")==="edit-att"&&e.target.tagName==="TD"){ e.preventDefault(); attForm(e.target.getAttribute("data-pid"),e.target.getAttribute("data-date")); }
  }
  document.addEventListener("keydown",daveKey);

  window.HCFC_APP={ render:render, get db(){ return db; }, set db(v){ db=v; }, state:state, teamPlayers:teamPlayers, attendanceFor:attendanceFor, buildReport:buildReport, changeInfo:changeInfo };
  restoreDaveSession();
  syncHash();
  render();
})();
