/* eshi/emergency/gantt-yom.js · v1.2.1 · 29.12.2026 · פיתוח: רני בן זאב
   רני: "כשהלוח במצב מנהל, וביומי, שיהיו בצד כל הנתונים של אותו יום: כמה הגיעו לבית הספר, לפי שכבות, כיתות, חטיבות,
        מי יצא מבית הספר, מי איחר, מי בגיחה ועוד".
   ⬛ קריאה בלבד. מוצג רק בלוח לעריכה (לא ב-?view=1), בתצוגה היומית.
   ⬛ מקורות: students, daily_attendance, late_arrivals, student_releases (מערכת הנוכחות) · trip_attendance_status, trips, outside_log
      (מערכת הטיולים). יום שעבר: הארכיון event_history, כמו ב-nochehut-history.html.
   ⬛ כל תלמיד נספר פעם אחת, לפי הסדר: בגיחה/בטיול ← שוחרר ← נוכח ← חסר ← עוד לא סומן. לכן הסכום תמיד שווה למספר התלמידים.
      (במסך המנהלת "נוכחים" כולל גם את מי ששוחרר אחר כך, ו"חסרים" כולל גם את מי שעוד לא סומן.)
   ⬛ v1.1.0 · "דורש תשומת לב" (רק היום): חסרים 3 ימי לימוד ברצף ומעלה, גיחות היום (מה מתוכנן, מה יצא, מה חזר), וכיתות בלי נוכחות עם
      וואטסאפ למחנך (class_teachers, אותה הודעה ואותו סימון "נשלח" של מסך הסיכום).
      ברצף לא נספרים, וגם לא שוברים אותו: יום שהכיתה לא מולאה בו, יום שהתלמיד היה בו בגיחה או בטיול, שבת, ושישי בלי אף כניסה בשער.
   ⬛ v1.2.0 · רני: "אם תלחץ על השם תראה את הפירוט". ב"חסרים ברצף", לחיצה על שם פותחת את הימים אחד אחד: באילו תאריכים חסר/ה,
      מתי היה/תה לאחרונה, ואילו ימים לא נספרו ולמה (הכיתה לא מולאה, גיחה או טיול). החישוב עצמו לא השתנה (MINOR).
   ⬛ v1.2.1 · גיחה מהגנט של כמה ימים: מי שיצא נספר "בגיחה" גם בימים הבאים, עד סוף האירוע או עד "חזרנו" (PATCH).
   ⬛ דיווחי "תלמידים בחוץ" (לא בשיעור, תלבושת, משמעת) — מספרים בלבד, בלי שמות. */
window.YOM=(()=>{
  const TU='https://ohxnrjtdenylcwnszzfq.supabase.co/rest/v1/',TK='sb_publishable_maSeTa8gQ-Jx8DCGhryltw_bZzQYfl5';
  const il=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem'}).format(new Date(d)),hm=d=>new Date(d).toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jerusalem'});
  const add=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
  const sat=d=>new Date(d+'T12:00:00Z').getUTCDay()===6,dn=d=>new Intl.DateTimeFormat('he',{weekday:'long',day:'numeric',month:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
  const trips=async p=>{const r=await fetch(TU+p,{headers:{apikey:TK,Authorization:'Bearer '+TK}});if(!r.ok)throw new Error(await r.text());return r.json()};
  const all=async(f,p)=>{const o=[];for(let i=0;;i+=1000){const r=await f(p+'&limit=1000&offset='+i)||[];o.push(...r);if(r.length<1000)return o}};
  const nc=s=>String(s||'').replace(/['׳]/g,'').replace(/\s+/g,' ').trim().replace(/^(יב|יא|ז|ח|ט|י)\s*(\d+)$/,'$1 $2'),G=['ז','ח','ט','י','יא','יב'],gr=c=>(nc(c).match(/^(יב|יא|ז|ח|ט|י)/)||[''])[0]||'אחר';
  const byCls=(a,b)=>G.indexOf(gr(a))-G.indexOf(gr(b))||a.localeCompare(b,'he',{numeric:true});
  const DIV=[['חט״ן',['ז','ח','ט']],['חט״ע',['י','יא','יב']]];
  let D='',X=null,T=0,SEQ=0,OPEN=new Set();

  /* ימי הלימוד האחרונים: Map של תלמיד ← 'in' / 'no' / 'x' (הכיתה לא מולאה) / 't' (גיחה או טיול). x ו-t לא נספרים */
  let HC=null;
  const recs=z=>{z=z||{};return Array.isArray(z.students)?z.students:Object.entries(z.classes||{}).flatMap(([c,v])=>(v.students||[]).map(s=>({class:c,...s})))};
  async function hist(d){
    if(HC&&HC.d===d)return HC.L;
    const from=add(d,-21),[h,late,out]=await Promise.all([api('event_history?select=event_date,details&event_type=eq.daily_attendance&present_count=gte.50&event_date=gte.'+from+'&event_date=lt.'+d+'&order=event_date.desc'),
      all(api,'late_arrivals?select=student_id,arrival_date,arrived_at&arrival_date=gte.'+from+'&arrival_date=lt.'+d+'&order=arrival_date'),
      all(trips,'trip_attendance_status?left_school_at=gte.'+add(from,-6)+'T00:00:00Z&select=student_id,trip_name,left_school_at,returned_at&order=id')]);
    const gate=new Set(late.map(l=>l.arrival_date)),GT={},B={};late.forEach(l=>GT[l.arrival_date+'|'+l.student_id]=hm(l.arrived_at));
    (h||[]).forEach(x=>{const k=x.event_date,w=new Date(k+'T12:00:00Z').getUTCDay();if(w===6||(w===5&&!gate.has(k)))return;const L=recs(x.details),p=L.filter(s=>s.status==='present').length;if(!B[k]||p>B[k].p)B[k]={p,L}});
    const away=out.filter(r=>r.left_school_at&&!/\(בוטל\)$/.test(r.trip_name||'')).map(r=>{const a=il(r.left_school_at);return [String(r.student_id),a,r.returned_at?il(r.returned_at):a]});
    const L=Object.keys(B).sort().reverse().map(k=>{const ok=new Set(B[k].L.filter(s=>s.status==='present').map(s=>nc(s.class))),A=new Set(away.filter(a=>a[1]<=k&&a[2]>=k).map(a=>a[0])),m=new Map();
      B[k].L.forEach(s=>m.set(String(s.id),s.status==='present'||s.released?'in':A.has(String(s.id))?'t':!ok.has(nc(s.class))?'x':'no'));return {k,m,g:id=>GT[k+'|'+id]||''}});
    HC={d,L};return L;
  }
  const dm=d=>+d.slice(8)+'.'+ +d.slice(5,7);
  /* גיחה של כמה ימים: מי שיצא ביום הראשון נספר בחוץ גם בימים הבאים, עד סוף האירוע */
  const span=(tag,left,d)=>EVENTS.some(e=>GICHA[e.id]&&GICHA[e.id].tag===tag&&e.start_date<=left&&left<=d&&e.end_date>=d);
  async function attn(d,S,soft){
    const evs=EVENTS.filter(e=>e.start_date<=d&&e.end_date>=d),gs=evs.filter(e=>GICHA[e.id]);
    const [H,tc,rows]=await Promise.all([soft('ימים קודמים',hist(d)),soft('טלפונים של מחנכים',api('class_teachers?select=class_name,teacher_name,phone')),
      gs.length?soft('גיחות היום',all(trips,'trip_attendance_status?source_type=eq.gicha&trip_name=in.('+encodeURIComponent(gs.map(e=>'"'+GICHA[e.id].tag.replace(/(["\\])/g,'\\$1')+'"').join(','))+')&left_school_at=gte.'+add(gs.map(e=>e.start_date).sort()[0],-1)+'T20:00:00Z&select=student_id,trip_name,left_school_at,is_active,returned_at&order=id')):[]]);
    const run=[];Object.values(S).forEach(s=>{if(s.st!=='no'&&s.st!=='none')return;let n=s.st==='no'?1:0,since=n?d:'',full=true;
      for(const h of H){const v=h.m.get(s.id);if(!v||v==='x'||v==='t')continue;if(v==='in'){full=false;break}n++;since=h.k}
      if(n>=3)run.push({days:[{k:d,v:s.st==='no'?'no':'un',g:''},...H.filter(h=>h.m.has(s.id)).map(h=>({k:h.k,v:h.m.get(s.id),g:h.g(s.id)}))],id:s.id,n:s.n,c:s.c,k:n,since,full,un:s.st==='none'})});
    run.sort((a,b)=>b.k-a.k||byCls(a.c,b.c)||a.n.localeCompare(b.n,'he'));
    const G2=gs.map(e=>{const c=GICHA[e.id],R=rows.filter(r=>r.trip_name===c.tag&&il(r.left_school_at)>=e.start_date&&il(r.left_school_at)<=d),o=new Set(R.filter(r=>r.is_active).map(r=>r.student_id)),b=new Set(R.filter(r=>!r.is_active&&r.returned_at&&!o.has(r.student_id)).map(r=>r.student_id));return {id:e.id,t:e.title,name:c.name,phone:c.phone,o:o.size,b:b.size,plan:c.mode==='ok'?c.ok.length+c.okx.length:0}});
    const maybe=evs.filter(e=>!GICHA[e.id]&&(e.track==='junior'||e.track==='senior')&&/טיול|סיור|של["״']{1,2}ח/.test(e.title)&&!/טיול שנתי/.test(e.title)).map(e=>({id:e.id,t:e.title}));
    const T2={};tc.forEach(r=>T2[nc(r.class_name)]=r);
    return {run,G2,maybe,T2};
  }
  const phone=p=>{let q=String(p||'').replace(/\D/g,'');if(q.startsWith('00'))q=q.slice(2);if(q.startsWith('0'))q='972'+q.slice(1);if(q.length===9&&q[0]==='5')q='972'+q;return q.length>=11?q:''};
  const sk=()=>'att_remind_sent_'+new Date().toLocaleDateString('en-CA'),sent=()=>{try{return JSON.parse(localStorage.getItem(sk())||'{}')}catch(e){return {}}};
  function attnHtml(x,un){
    const a=x.A;if(!a)return '';const S2=sent(),link=location.origin+location.pathname.replace(/[^/]*$/,'')+'emergency-drill.html?page=attendance&role=teacher&class=';
    const nv=s=>s.full&&s.k>=8;
    const DV={no:'חסר/ה',in:'נכח/ה',x:'הכיתה לא מולאה, לא נספר',t:'בגיחה או בטיול, לא נספר',un:'עוד לא סומן/ה'};
    const det=s=>`<p class="z">${s.k} ימי לימוד ברצף, מ-${dn(s.since)}. שבת ושישי בלי כניסות בשער לא נספרים.</p><ol class="dl">${s.days.map(y=>`<li class="${y.v}"><span>${dn(y.k)}</span><b>${DV[y.v]}${y.g?' · נסרק/ה בשער '+y.g:''}</b></li>`).join('')}</ol>`;
    const wa=c=>{const m=a.T2[c]||{},p=phone(m.phone);return `<li><span>${esc(c)}${m.teacher_name?' <small>'+esc(m.teacher_name)+'</small>':''}</span>${p?`<a class="wa" target="_blank" rel="noopener" data-wa="${esc(c)}" href="https://wa.me/${p}?text=${encodeURIComponent((m.teacher_name?'בוקר טוב '+m.teacher_name+' 👋':'בוקר טוב 👋')+'\nנוכחות כיתה '+c+' עדיין לא מולאה היום.\nלמילוי, הכיתה נפתחת ישר מהקישור:\n'+link+encodeURIComponent(c)+'\nתודה!')}">${S2[c]?'נשלח '+esc(S2[c]):'תזכורת בוואטסאפ'}</a>`:'<small>אין טלפון מחנך</small>'}</li>`};
    const gx=g=>`<li><span>${esc(g.t)}${g.name?' <small>'+esc(g.name)+'</small>':''}</span><b class="${g.o||g.b?'':'w'}">${g.o?g.o+(g.plan?' מתוך '+g.plan:'')+' בחוץ'+(g.b?', '+g.b+' חזרו':''):g.b?'חזרו ('+g.b+')':'עוד לא סומן אף אחד'}</b></li>`;
    const gn=a.G2.filter(g=>!g.o&&!g.b).length+a.maybe.length,un2=x.marked?un:[];
    return `<section class="at"><h3>דורש תשומת לב</h3>`+
      acc('a:run',`<span>חסרים 3 ימים ברצף או יותר</span><b>${a.run.filter(s=>!nv(s)).length}</b>`,()=>a.run.length?[['היום הוא היום השלישי',a.run.filter(s=>!nv(s)&&s.k===3&&!s.un)],['4 ימים ומעלה, או שהיום עוד לא סומנו',a.run.filter(s=>!nv(s)&&(s.k!==3||s.un))],['לא הגיעו אף פעם בשבועיים וחצי האחרונים (לא נספרים למעלה). אם עזבו, כדאי לעדכן במסך הניהול',a.run.filter(nv)]].filter(z=>z[1].length).map(([h,L])=>`<h4>${h} (${L.length})</h4><ul>${L.map(s=>`<li class="pr">${acc('p:'+s.id,`<span>${esc(s.n)} <small>${esc(s.c)}</small></span><small>${s.full?'לפחות ':''}${s.k} ימים, מ-${dm(s.since)}${s.un?' · היום עוד לא סומן/ה':''}</small>`,()=>det(s))}</li>`).join('')}</ul>`).join(''):'<p class="z">אין.</p>')+
      acc('a:gi',`<span>גיחות היום</span><b>${a.G2.length||a.maybe.length?(gn?gn+' לבדיקה':a.G2.length+' ✓'):'אין'}</b>`,()=>(a.G2.length?'<ul>'+a.G2.map(gx).join('')+'</ul>':'')+(a.maybe.length?`<p class="z">בלוח, ולא מסומנים כגיחה. אם יוצאים מבית הספר, כדאי לסמן, כי אחרת היוצאים נספרים כחסרים:</p><ul>${a.maybe.map(m=>`<li><span>${esc(m.t)}</span><button type="button" class="wa" data-ed="${esc(m.id)}">סימון כגיחה</button></li>`).join('')}</ul>`:'')||'<p class="z">אין גיחות היום.</p>')+
      acc('a:un',`<span>כיתות בלי נוכחות</span><b>${x.marked?un2.length:'כולן'}</b>`,()=>!x.marked?'<p class="z">עוד לא סומנה נוכחות היום.</p>':un2.length?'<ul>'+un2.map(wa).join('')+'</ul>':'<p class="z">כל הכיתות התחילו למלא.</p>')+'</section>';
  }

  async function load(d){
    const now=il(Date.now()),live=d===now,bad=[],soft=(n,p)=>p.catch(()=>{bad.push(n);return []});
    const win=k=>`${k}=gte.${add(d,-1)}T20:00:00Z&${k}=lte.${add(d,1)}T00:00:00Z`;
    const [stu,late,rel,out,log]=await Promise.all([
      all(api,'students?select=id,name,class,active&order=id'),
      soft('איחורים',all(api,'late_arrivals?select=student_id,arrived_at&arrival_date=eq.'+d+'&order=arrived_at')),
      soft('שחרורים',all(api,'student_releases?select=*&status=eq.released&'+win('released_at')+'&order=released_at')),
      soft('גיחות וטיולים',live?all(trips,'trip_attendance_status?is_active=eq.true&select=student_id,student_name,trip_id,source_type,trip_name,left_school_at,returned_at&order=id')
        :all(trips,'trip_attendance_status?left_school_at=gte.'+add(d,-8)+'T00:00:00Z&left_school_at=lte.'+add(d,1)+'T00:00:00Z&select=student_id,student_name,trip_id,source_type,trip_name,left_school_at,returned_at&order=id')),
      soft('דיווחים',all(trips,'outside_log?select=kinds,seen_at&'+win('seen_at')+'&order=id'))]);
    const S={};let marked=true;
    if(live){
      const [day,la]=await Promise.all([all(api,'daily_attendance?select=student_id,status&order=student_id'),api('app_state?key=eq.last_active_date&select=value').catch(()=>[])]);
      const old=la&&la[0]&&la[0].value&&la[0].value!==d;   /* הנוכחות של אתמול עוד לא נוקתה — לא נספרת */
      stu.filter(s=>s.active!==false&&s.class).forEach(s=>S[s.id]={id:String(s.id),n:s.name,c:nc(s.class),st:'none'});
      (old?[]:day).forEach(r=>{const s=S[r.student_id];if(s)s.st=r.status==='present'?'in':r.status==='absent'?'no':'none'});
      late.forEach(l=>{const s=S[l.student_id];if(s&&s.st==='none')s.st='in'});
    }else{
      /* בשבת אין לימודים. שמירה שנרשמה על שבת היא עותק של היום האחרון, ולא מוצגת */
      const h=sat(d)?[]:await api('event_history?select=details&event_type=eq.daily_attendance&event_date=eq.'+d)||[];let best=null,bp=-1;
      h.forEach(x=>{const z=x.details||{},L=Array.isArray(z.students)?z.students:Object.entries(z.classes||{}).flatMap(([c,v])=>(v.students||[]).map(s=>({class:c,...s}))),p=L.filter(s=>s.status==='present').length;if(p>bp){bp=p;best=L}});
      marked=!!best&&bp>0;const any=new Set((best||[]).filter(s=>s.status==='present').map(s=>nc(s.class)));
      (best||[]).filter(s=>s.class).forEach(s=>S[s.id]={id:String(s.id),n:s.name,c:nc(s.class),st:s.status==='present'?'in':any.has(nc(s.class))?'no':'none',rel:s.released});
      Object.values(S).forEach(s=>{if(s.rel)s.st='rel'});
    }
    rel.filter(r=>il(r.released_at)===d).forEach(r=>{const s=S[r.student_id];if(s){s.st='rel';s.t=s.t||hm(r.released_at);s.why=r.release_reason||''}});
    let R=out.filter(r=>!/\(בוטל\)$/.test(r.trip_name||'')&&r.left_school_at);
    if(live){let ok=null;if(R.some(r=>r.source_type!=='gicha'))ok=new Set((await soft('טיולים',trips('trips?is_active=eq.true&start_date=lte.'+d+'&select=id'))).map(t=>String(t.id)));
      R=R.filter(r=>r.source_type==='gicha'?!(/^(🧪|📅)/u.test(r.trip_name||'')&&il(r.left_school_at)!==d&&!span(r.trip_name,il(r.left_school_at),d)):ok.has(String(r.trip_id)))}
    else R=R.filter(r=>{const l=il(r.left_school_at);return l===d||(l<d&&r.returned_at&&il(r.returned_at)>=d)});
    const TR={},seen=new Set();
    R.forEach(r=>{const k=r.trip_name||'גיחה',id=String(r.student_id);if(seen.has(k+id))return;seen.add(k+id);const s=S[id],p=String(r.student_name||'').split(' · ');
      (TR[k]=TR[k]||[]).push({n:s?s.n:p[0],c:s?s.c:nc(p[1]),t:hm(r.left_school_at),b:r.returned_at&&il(r.returned_at)===d?hm(r.returned_at):''});if(s){s.st='out';s.why=k}});
    const K={outside:0,uniform:0,discipline:0};log.filter(r=>il(r.seen_at)===d).forEach(r=>(r.kinds&&r.kinds.length?r.kinds:['outside']).forEach(k=>K[k]=(K[k]||0)+1));
    let prev='';if(!(live?Object.values(S).some(s=>s.st!=='none'):marked)){const q=await soft('ימים קודמים',api('event_history?select=event_date&event_type=eq.daily_attendance&present_count=gte.50&event_date=lt.'+d+'&order=event_date.desc&limit=12'));const lt=new Set((await soft('איחורים קודמים',all(api,'late_arrivals?select=arrival_date&arrival_date=gte.'+add(d,-21)+'&arrival_date=lt.'+d+'&order=arrival_date'))).map(x=>x.arrival_date));prev=(q.map(x=>x.event_date).find(x=>{const w=new Date(x+'T12:00:00Z').getUTCDay();return w!==6&&(w!==5||lt.has(x))}))||''}
    const A=live&&!sat(d)?await attn(d,S,soft).catch(()=>{bad.push('דורש תשומת לב');return null}):null;
    const names={};stu.forEach(s=>names[s.id]={n:s.name,c:nc(s.class)});
    return {d,live,prev,A,marked:live?Object.values(S).some(s=>s.st!=='none'):marked,L:Object.values(S),TR,K,bad,late:late.map(l=>({...(names[l.student_id]||{n:'תלמיד/ה',c:''}),t:hm(l.arrived_at)})),at:hm(Date.now())};
  }

  const cnt=L=>{const o={all:L.length,in:0,rel:0,out:0,no:0,none:0};L.forEach(s=>o[s.st]++);o.came=o.in+o.rel;return o};
  const ppl=(L,t)=>L.length?'<ul>'+[...L].sort((a,b)=>byCls(a.c,b.c)||a.n.localeCompare(b.n,'he')).map(s=>`<li><span>${esc(s.n)}</span><small>${esc(s.c)}${t?t(s):''}</small></li>`).join('')+'</ul>':'<p class="z">אין.</p>';
  const acc=(k,h,b,cls)=>`<details data-k="${esc(k)}" class="${cls||''}"${OPEN.has(k)?' open':''}><summary>${h}</summary><div>${b()}</div></details>`;
  const row=(k,col,t,n,b)=>acc(k,`<i style="background:${col}"></i><span>${t}</span><b>${n}</b>`,b,'r');
  function html(){
    const x=X,o=cnt(x.L),of=s=>x.L.filter(p=>p.st===s),w=n=>o.all?(n/o.all*100).toFixed(2)+'%':0;
    const C={in:'#1f7a4d',rel:'#2f6db5',out:'#c26a12',no:'#b3362b',none:'#c3ccd4'},tm=s=>s.t?' · '+s.t:'';
    const cell=q=>`<td class="g">${q.came}<small>/${q.all}</small></td><td>${q.no||'·'}</td><td>${q.out+q.rel||'·'}</td><td>${q.none||'·'}</td>`;
    const tr=(l,c,t,k)=>`<tr class="${l}"${k?` data-t="${esc(k)}" tabindex="0" aria-expanded="${OPEN.has(k)}"`:''}><th scope="row">${t}</th>${cell(cnt(c))}</tr>`;
    const tbl=DIV.map(([t,gs])=>{const dl=x.L.filter(s=>gs.includes(gr(s.c)));if(!dl.length)return '';
      return tr('dv',dl,t)+gs.map(g=>{const gl=dl.filter(s=>gr(s.c)===g);if(!gl.length)return '';const k='g:'+g;
        return tr('gd',gl,(OPEN.has(k)?'▾ ':'◂ ')+'שכבת '+g,k)+(OPEN.has(k)?[...new Set(gl.map(s=>s.c))].sort(byCls).map(c=>{const cl=gl.filter(s=>s.c===c),ck='c:'+c;
          return tr('cl',cl,(OPEN.has(ck)?'▾ ':'◂ ')+esc(c),ck)+(OPEN.has(ck)?`<tr class="nm"><td colspan="5">${[['no','חסרים'],['none','עוד לא סומנו'],['out','בגיחה או בטיול'],['rel','יצאו הביתה'],['in','נוכחים']].map(([s,l])=>{const z=cl.filter(p=>p.st===s);return z.length?`<p><b>${l} (${z.length}):</b> ${z.map(p=>esc(p.n)+(p.t?' '+p.t:'')).join(', ')}</p>`:''}).join('')}</td></tr>`:'')}).join(''):'')}).join('')}).join('');
    const un=[...new Set(x.L.map(s=>s.c))].sort(byCls).filter(c=>{const l=x.L.filter(s=>s.c===c&&(s.st!=='out'));return l.length&&l.every(s=>s.st==='none')});
    const tn=Object.keys(x.TR),ln=x.late.length;
    return `<div class="h"><h2>${x.live?'בית הספר היום':'מה היה ביום הזה'}</h2><button type="button" data-re>${x.live?'עודכן '+x.at+' ↻':'רענון ↻'}</button></div>`+
      (x.marked?`<p class="big"><b>${o.came}</b> הגיעו לבית הספר, מתוך ${o.all}</p><div class="bar1" aria-hidden="true">${['in','rel','out','no','none'].map(k=>`<i style="width:${w(o[k])};background:${C[k]}"></i>`).join('')}</div>`
        :`<p class="big sm">${sat(x.d)?'שבת, אין לימודים.':x.live?'עוד לא סומנה נוכחות היום.':'אין נוכחות שמורה ליום הזה.'}</p>${x.prev?`<button type="button" class="go" data-go="${x.prev}">ליום האחרון עם נוכחות: ${dn(x.prev)}</button>`:''}`)+
      attnHtml(x,un)+
      (x.marked?row('in',C.in,'נוכחים, ולא יצאו',o.in,()=>ppl(of('in'))):'')+
      row('rel',C.rel,'יצאו הביתה (שוחררו)',o.rel,()=>ppl(of('rel'),s=>tm(s)+(s.why?' · '+esc(s.why):'')))+
      row('out',C.out,'בגיחה או בטיול',tn.reduce((a,k)=>a+x.TR[k].length,0),()=>tn.length?tn.map(k=>`<h3>${esc(k)} (${x.TR[k].length})</h3>`+ppl(x.TR[k],s=>' · יצא/ה '+s.t+(s.b?' · חזר/ה '+s.b:''))).join(''):'<p class="z">אין.</p>')+
      (x.marked?row('no',C.no,'חסרים',o.no,()=>ppl(of('no')))+row('none',C.none,'עוד לא סומנו',o.none,()=>ppl(of('none'))):'')+
      row('late','#7a5bb0','איחרו (נכנסו בשער)',ln,()=>ppl(x.late,s=>' · '+s.t))+
      (x.marked?`<h3 class="t">לפי חטיבה, שכבה וכיתה</h3><table><thead><tr><th></th><th>הגיעו</th><th>חסרים</th><th>בחוץ</th><th>לא סומנו</th></tr></thead><tbody>${tbl}</tbody></table>`:'')+
      (!x.A&&x.marked&&un.length?`<h3 class="t">כיתות בלי נוכחות (${un.length})</h3><p class="chips">${un.map(c=>`<span>${esc(c)}</span>`).join('')}</p>`:'')+
      `<h3 class="t">דיווחים ${x.live?'היום':'באותו יום'}</h3><p class="rp"><span>לא בשיעור <b>${x.K.outside}</b></span><span>תלבושת <b>${x.K.uniform}</b></span><span>משמעת <b>${x.K.discipline}</b></span></p>`+
      (x.bad.length?`<p class="er">לא נטענו: ${x.bad.join(', ')}. המספרים שלהם חסרים כאן.</p>`:'')+
      `<p class="lk"><a href="emergency-drill.html?page=summary">למסך הנוכחות המלא</a><a href="nochehut-history.html">היסטוריה וסטטיסטיקה</a></p>`;
  }
  const el=()=>document.getElementById('yom');
  function paint(){const e=el();if(e&&X&&X.d===D)e.innerHTML=html()}
  async function get(d){const n=++SEQ;try{const x=await load(d);if(n!==SEQ||D!==d)return;X=x;paint()}
    catch(e){if(n!==SEQ||D!==d)return;const b=el();if(!b)return;if(X&&X.d===d){const r=b.querySelector('[data-re]');if(r)r.textContent='אין חיבור. נתונים מ-'+X.at+' ↻'}else b.innerHTML='<p class="er">נתוני היום לא נטענו. בדקו חיבור.</p><button type="button" data-re>ניסיון נוסף</button>'}}
  document.addEventListener('click',e=>{if(!e.target.closest('#yom'))return;const go=e.target.closest('[data-go]');if(go){CUR=go.dataset.go;syncBar();safeRefresh();return}if(e.target.closest('[data-re]')){e.target.closest('[data-re]').textContent='מעדכן…';get(D);return}
    const ed=e.target.closest('[data-ed]');if(ed){openEdit(ed.dataset.ed);const c=document.getElementById('gOn');c.checked=true;gDraw();return}
    const w=e.target.closest('[data-wa]');if(w){try{const m=sent();m[w.dataset.wa]=new Date().toTimeString().slice(0,5);localStorage.setItem(sk(),JSON.stringify(m))}catch(x){}setTimeout(paint,300);return}
    const t=e.target.closest('[data-t]');if(t){const k=t.dataset.t;OPEN.has(k)?OPEN.delete(k):OPEN.add(k);paint()}});
  document.addEventListener('keydown',e=>{const t=e.target.closest&&e.target.closest('#yom [data-t]');if(t&&(e.key==='Enter'||e.key===' ')){e.preventDefault();const k=t.dataset.t;t.click();const z=[...document.querySelectorAll('#yom [data-t]')].find(q=>q.dataset.t===k);if(z)z.focus()}});
  document.addEventListener('toggle',e=>{const d=e.target;if(d.dataset&&d.dataset.k&&d.closest('#yom'))d.open?OPEN.add(d.dataset.k):OPEN.delete(d.dataset.k)},true);
  setInterval(()=>{if(el()&&X&&X.live&&X.d===D&&document.visibilityState==='visible')get(D)},30000);
  return {show(d){const e=el();if(!e)return;D=d;if(d>il(Date.now())){SEQ++;e.innerHTML='<div class="h"><h2>נתוני בית הספר</h2></div><p class="z">ביום עצמו יופיע כאן מי הגיע, מי חסר, מי יצא ומי בגיחה.</p>';return}
    if(X&&X.d===d)paint();else e.innerHTML='<p class="z">טוען את נתוני היום…</p>';get(d)}};
})();
