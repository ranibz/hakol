/* eshi/emergency/pdf-dl.js · v1.0.0 · 17/12/2026 · ranibz/hakol
   רני: "חסר לי PDF — שילחץ ויוריד למחשב". הורדה ישירה של קובץ PDF מתוך הדף, בלי חלון הדפסה.
   ⬛ כל חלק בתיק (שער, תוכן עניינים, כל פרק / כל עמוד הדפסה) מצויר כתמונה ע"י הדפדפן עצמו (html-to-image —
     כך העברית מימין לשמאל נשמרת כמו על המסך), ונכנס ל-PDF בגודל A4 (jsPDF). חלק ארוך מעמוד — מתחלק לעמודים
     בגבולות של שורה, פסקה או שורת טבלה, לא באמצע שורה. כל חלק מתחיל בעמוד חדש.
   ⬛ pdfDownload(el, name, {id, cls, prep, blocks}) — el: האלמנט (נעתק; הדף עצמו לא משתנה), cls: מחלקה להעתק
     (מראה של הדפסה), prep(box): שינויים בהעתק, blocks(box): החלקים (ברירת מחדל — הילדים הישירים).
   ⬛ הספריות נטענות רק בלחיצה הראשונה.
   פיתוח: רני בן זאב */
(function(){
  const LIBS = ['https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js',
                'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'];
  const W = 760, PAGE_W_MM = 190, PAGE_H_MM = 275, MARGIN_MM = 10;
  const PAGE_H = Math.round(W * PAGE_H_MM / PAGE_W_MM);
  let loading = null;
  function js(src){ return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('lib')); document.head.appendChild(s); }); }
  function libs(){
    if(window.htmlToImage && window.jspdf) return Promise.resolve();
    if(!loading) loading = Promise.all(LIBS.map(js)).catch(e => { loading = null; throw e; });
    return loading;
  }
  function busy(on, txt){
    let o = document.getElementById('pdfBusy');
    if(!o){ o = document.createElement('div'); o.id = 'pdfBusy';
      o.style.cssText = 'position:fixed;inset:0;background:rgba(10,20,40,.45);display:none;align-items:center;justify-content:center;z-index:99999;padding:16px;direction:rtl';
      o.innerHTML = '<div style="background:#fff;color:#14213d;border-radius:16px;padding:18px 22px;font-weight:800;box-shadow:0 20px 50px rgba(0,0,0,.3)" id="pdfBusyT"></div>';
      document.body.appendChild(o); }
    document.getElementById('pdfBusyT').textContent = txt || '';
    o.style.display = on ? 'flex' : 'none';
  }
  /* נקודות חיתוך אפשריות: סוף של שורת טבלה, פסקה, פריט, כותרת, תמונה — לא בתוך תא */
  function cutsOf(node){
    const top = node.getBoundingClientRect().top, out = new Set();
    node.querySelectorAll('tr,p,li,h1,h2,h3,h4,figure,img,table,blockquote,ul,ol,section,div').forEach(e => {
      if(e.tagName !== 'TR' && e.closest('td,th')) return;
      const b = Math.round(e.getBoundingClientRect().bottom - top); if(b > 0) out.add(b);
    });
    return [...out].sort((a,b) => a - b);
  }
  window.pdfDownload = async function(el, name, o){
    o = o || {};
    busy(true, '⏳ מכין PDF…');
    const stage = document.createElement('div');
    stage.setAttribute('dir','ltr');
    stage.style.cssText = 'position:fixed;top:0;left:-20000px;width:'+W+'px;background:#fff;z-index:-1;direction:ltr';
    try{
      await libs();
      try{ if(document.fonts && document.fonts.ready) await document.fonts.ready; }catch(e){}
      const box = el.cloneNode(true);
      box.removeAttribute('id'); if(o.id) box.id = o.id;
      if(o.cls) box.classList.add(o.cls);
      box.setAttribute('dir','rtl'); box.style.direction = 'rtl'; box.style.width = W+'px'; box.style.margin = '0'; box.style.boxSizing = 'border-box';
      stage.appendChild(box); document.body.appendChild(stage);
      if(o.prep) o.prep(box);
      await Promise.all([...box.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
      const blocks = (o.blocks ? o.blocks(box) : [...box.children]).filter(b => b.offsetHeight > 2);
      /* בלי "בריחת" שוליים של הכותרת הראשונה מחוץ לחלק — אחרת הגובה קטן מהתוכן והסוף נחתך */
      blocks.forEach(b => { if(getComputedStyle(b).display === 'block') b.style.display = 'flow-root'; });
      const pdf = new window.jspdf.jsPDF({unit:'mm', format:'a4', orientation:'portrait', compress:true});
      let first = true;
      for(let k=0;k<blocks.length;k++){
        busy(true, '⏳ מכין PDF… '+(k+1)+'/'+blocks.length);
        const b = blocks[k], H = Math.ceil(b.getBoundingClientRect().height), cuts = cutsOf(b);
        const cv = await window.htmlToImage.toCanvas(b, {pixelRatio:2, backgroundColor:'#ffffff', width:W, height:H, style:{margin:'0'}});
        const R = cv.height / H;
        let y = 0;
        while(y < H - 2){
          let end = Math.min(H, y + PAGE_H);
          if(end < H){ const c = cuts.filter(v => v > y + PAGE_H*0.35 && v <= y + PAGE_H).pop(); if(c) end = c; }
          const sh = Math.max(1, Math.round((end - y) * R)), part = document.createElement('canvas');
          part.width = cv.width; part.height = sh;
          const g = part.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0,0,part.width,sh);
          g.drawImage(cv, 0, Math.round(y*R), cv.width, sh, 0, 0, cv.width, sh);
          if(!first) pdf.addPage(); first = false;
          pdf.addImage(part.toDataURL('image/jpeg', 0.9), 'JPEG', MARGIN_MM, MARGIN_MM, PAGE_W_MM, (end - y) * PAGE_W_MM / W);
          y = end;
        }
      }
      pdf.save(String(name || 'תיק').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf');
      busy(false);
    }catch(e){
      console.warn('[pdf]', e);
      busy(true, '⚠ ההורדה לא הצליחה — נסו שוב, או "הדפסה" ← "שמירה כ-PDF"');
      setTimeout(() => busy(false), 3500);
    }finally{ stage.remove(); }
  };
})();
