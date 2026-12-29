/* eshi/emergency/gicha-ishur.js · v1.2.1 · 29.12.2026 · פיתוח: רני בן זאב
   v1.2.1 · תלמיד שרשום פעמיים במצבת באותו שם ובאותה כיתה (למשל "י6" ו"י 6") — לוקחים את הרשומה הראשונה, במקום "לא נמצא במצבת".
   v1.2.0 · who(): איך תלמיד אחד רשום באישור של הגיחה ובאישורים אחרים (אישר / חסר / לא מאשר). רק המצב, בלי פרטי הורה.
   גיחה לפי אישורי הורים: קורא מי אישר ממערכת האישורים (consent.html ב-galil-students) ומתאים לתלמידים של מערכת הנוכחות.
   ⬛ הסיסמה לא כתובה כאן: מקלידים פעם אחת (סיסמת הרכזים, או סיסמת המעקב של האישור) והיא נשמרת במכשיר בלבד.
   ⬛ נשמר בגיחה רק מי אישר. הערות ההורים, טלפונים וחתימות לא נשמרים ולא מוצגים.
   ⬛ בשתי המערכות סדר השם שונה (פרטי-משפחה / משפחה-פרטי), ולכן ההתאמה היא לפי מילות השם והכיתה.
      שם שלא נמצא במצבת לא נעלם: הוא נשאר ברשימה עם מזהה 'ishur:<שם>'. */
window.GI=(()=>{
  const U='https://ohxnrjtdenylcwnszzfq.supabase.co/rest/v1/rpc/',K='sb_publishable_maSeTa8gQ-Jx8DCGhryltw_bZzQYfl5',NO='⛔ לא מאשר/ת השתתפות';
  const mem={},ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k)||mem[k]||'';if(v===null){delete mem[k];localStorage.removeItem(k)}else{mem[k]=v;localStorage.setItem(k,v)}}catch(e){return mem[k]||''}};
  async function rpc(fn,b){const r=await fetch(U+fn,{method:'POST',headers:{apikey:K,Authorization:'Bearer '+K,'Content-Type':'application/json'},body:JSON.stringify(b)}),t=await r.text();let j=null;try{j=JSON.parse(t)}catch(e){}
    if(!r.ok)throw new Error(j&&j.message||'שגיאה '+r.status);return j||[]}
  const words=s=>String(s||'').replace(/\([^)]*\)/g,' ').replace(/['׳’"״`.]/g,'').replace(/[-־–]/g,' ').trim().split(/\s+/).filter(Boolean).sort();
  const cls=s=>String(s||'').replace(/['׳’"״`\-־\s]/g,''),grade=s=>(cls(s).match(/^(יב|יא|ז|ח|ט|י)/)||[''])[0];
  const pwd=c=>ls('gicha_ishur_pw:'+c)||ls('gicha_ishur_pw');
  return {
    pwd, list:async p=>{const r=await rpc('consent_ev_list',{p_admin:p});ls('gicha_ishur_pw',p);return r},
    /* קוד האישור מתוך הקישור להורים או קישור המעקב */
    code:l=>{l=String(l||'').trim();const m=l.match(/[?&]e=([^&#\s]+)/);return m?decodeURIComponent(m[1]):/^[\w-]+$/.test(l)?l:''},
    title:async c=>{const r=await rpc('consent_ev_get',{p_event:c}),e=Array.isArray(r)?r[0]:r;return e&&e.title||''},
    forget:()=>ls('gicha_ishur_pw',null),
    async who(code,p,name){
      const w=words(name),st=async c=>{const R=(await rpc('consent_ev_status',{p_event:c,p_password:p})).map(r=>({n:r.student_name,c:r.class_name,at:r.submitted_at,s:!r.submission_id?'miss':String(r.notes||'').indexOf(NO)===0?'no':'ok',m:words(r.student_name).filter(x=>w.includes(x)).length}));
        const two=R.filter(r=>r.m>=2);return (two.length?two:R.filter(r=>r.m)).slice(0,6).map(r=>({...r,full:two.length>0}))};
      const here=await st(code);let other=[],all=true;
      try{const L=(await rpc('consent_ev_list',{p_admin:p})).filter(e=>e.event_code!==code).slice(0,25);
        other=(await Promise.all(L.map(async e=>(await st(e.event_code).catch(()=>{all=false;return []})).filter(r=>r.full&&r.s!=='miss').map(r=>({...r,t:e.title}))))).flat().sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')))}catch(e){all=false}
      return {here,other:other.slice(0,5),all}},
    /* מחזיר {ok:[מזהים], okx:[{n,c}], total} */
    async read(code,p,students){
      const rows=await rpc('consent_ev_status',{p_event:code,p_password:p});if(p!==ls('gicha_ishur_pw'))ls('gicha_ishur_pw:'+code,p);
      const S=students.map(s=>({s,w:words(s.name),k:words(s.name).join(' '),c:cls(s.class),g:grade(s.class)})),ok=[],okx=[],used=new Set();
      const yes=rows.filter(r=>r.submission_id&&String(r.notes||'').indexOf(NO)!==0),left=[];
      const one=L=>{L=L.filter(x=>!used.has(String(x.s.id)));return L.length&&L.every(x=>x.k===L[0].k&&x.c===L[0].c)?L[0]:null},take=x=>{used.add(String(x.s.id));ok.push(String(x.s.id))};
      yes.forEach(r=>{const k=words(r.student_name).join(' '),c=cls(r.class_name),x=one(S.filter(x=>x.k===k&&x.c===c))||one(S.filter(x=>x.k===k&&x.g===grade(c)));x?take(x):left.push(r)});
      /* שם אמצעי שמופיע רק באחת המערכות */
      left.forEach(r=>{const w=words(r.student_name),c=cls(r.class_name),x=one(S.filter(x=>{const m=w.filter(y=>x.w.includes(y)).length;return x.c===c&&m>=2&&m===Math.min(w.length,x.w.length)}));x?take(x):okx.push({n:r.student_name,c:r.class_name})});
      return {ok,okx,total:rows.length};
    }};
})();
