const KEY='rollcall.v1';
let db={students:[],sessions:[],attendance:[]},storageOk=true,activeId=null,scanner=null,busy=false,stopping=Promise.resolve(),flashT,qrStudent=null;
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const hm=(d=new Date())=>pad(d.getHours())+':'+pad(d.getMinutes());
const stamp=iso=>{const d=new Date(iso);return ymd(d)+' '+hm(d)+':'+pad(d.getSeconds())};
const ftime=iso=>new Date(iso).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true});
const fdt=iso=>new Date(iso).toLocaleString('en-IN',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true});
const normClass=s=>s.trim().replace(/\s+/g,' ').toUpperCase();
const newId=()=>window.crypto&&crypto.randomUUID?crypto.randomUUID():[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');
const byRoll=(a,b)=>a.rollNo.localeCompare(b.rollNo,undefined,{numeric:true});
const table=(h,r)=>'<table><thead><tr>'+h.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+r+'</tbody></table>';

function toast(msg,kind='',ms){const t=document.createElement('div');t.className='toast '+kind;t.textContent=msg;$('toasts').appendChild(t);setTimeout(()=>t.remove(),ms||(kind==='error'?6000:3200))}
function load(){try{const r=localStorage.getItem(KEY);if(r){const d=JSON.parse(r);['students','sessions','attendance'].forEach(k=>{if(Array.isArray(d[k]))db[k]=d[k]})}}catch(e){storageOk=false}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){if(storageOk)toast('Browser storage is blocked or full. Changes will be lost when you close this page. Use Backup JSON.','error');storageOk=false}}
function download(name,type,content){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}

/* Navigation */
function showView(n){
  if(n!=='scanner')stopScanner();
  document.querySelectorAll('.view').forEach(v=>v.classList.add('hidden'));
  $('view-'+n).classList.remove('hidden');
  document.querySelectorAll('.side nav button').forEach(b=>b.classList.toggle('on',b.dataset.view===n));
  if(n==='dashboard')renderDashboard();
  if(n==='roster')renderRoster();
  if(n==='reports')renderReports();
  if(n==='new-session'){
    $('s-date').value=ymd();$('s-time').value=hm();
    $('class-options').innerHTML=[...new Set(db.students.map(s=>s.className))].map(c=>'<option value="'+esc(c)+'">').join('');
  }
  window.scrollTo(0,0);
}
document.addEventListener('click',async e=>{
  const v=e.target.closest('[data-view]');if(v){showView(v.dataset.view);return}
  const b=e.target.closest('[data-act]');if(!b)return;
  const id=b.dataset.id,act=b.dataset.act;
  if(act==='open')openScanner(id);
  else if(act==='close'){await closeSession(id);renderDashboard();toast('Session closed.','ok')}
  else if(act==='report'){const s=db.sessions.find(x=>x.id===id);if(s){showView('reports');$('f-class').value=s.className;applyFilters()}}
  else if(act==='qr')showQr(db.students.find(x=>x.id===id));
  else if(act==='remove'){
    const st=db.students.find(x=>x.id===id);
    if(st&&confirm('Remove '+st.name+' and all of their attendance records?')){
      db.students=db.students.filter(x=>x.id!==id);db.attendance=db.attendance.filter(a=>a.studentId!==id);
      save();$('qr-panel').classList.add('hidden');renderRoster();toast('Student removed.','ok');
    }
  }
  else if(act==='unmark'){db.attendance=db.attendance.filter(a=>a.id!==id);save();renderPresent()}
});

/* Dashboard */
function renderDashboard(){
  const t=ymd();
  $('st-students').textContent=db.students.length;
  $('st-sessions').textContent=db.sessions.length;
  $('st-today').textContent=db.attendance.filter(a=>ymd(new Date(a.markedAt))===t).length;
  const rec=[...db.sessions].reverse().slice(0,15),box=$('sessions-table');
  if(!rec.length){box.innerHTML='<p class="empty">No sessions yet. Add students on the Students page, then choose Start session and scan their QR codes.</p>';return}
  box.innerHTML=table(['Subject','Class','Date','Time','Present','Status',''],rec.map(s=>{
    const p=db.attendance.filter(a=>a.sessionId===s.id).length,n=db.students.filter(x=>x.className===s.className).length;
    const act=s.active?'<button class="btn sm" data-act="open" data-id="'+s.id+'">Open scanner</button><button class="btn sm ghost" data-act="close" data-id="'+s.id+'">Close</button>':'<button class="btn sm ghost" data-act="report" data-id="'+s.id+'">View report</button>';
    return '<tr><td>'+esc(s.subject)+'</td><td>'+esc(s.className)+'</td><td class="mono">'+esc(s.sessionDate)+'</td><td class="mono">'+esc(s.startTime)+'</td><td class="mono">'+p+' / '+n+'</td><td>'+(s.active?'<span class="tag live">Live</span>':'<span class="tag">Closed</span>')+'</td><td class="acts">'+act+'</td></tr>';
  }).join(''));
}
async function closeSession(id){
  const s=db.sessions.find(x=>x.id===id);
  if(s){s.active=false;save()}
  if(activeId===id)await stopScanner();
}

/* New session */
$('session-form').addEventListener('submit',e=>{
  e.preventDefault();
  const subject=$('s-subject').value.trim(),cls=normClass($('s-class').value);
  if(!subject||!cls){toast('Enter a subject and a class.','error');return}
  if(!db.students.some(x=>x.className===cls)){toast('No students in '+cls+' yet. Add them on the Students page first.','error');return}
  const s={id:newId(),subject,className:cls,sessionDate:$('s-date').value||ymd(),startTime:$('s-time').value||hm(),active:true,createdAt:new Date().toISOString()};
  db.sessions.push(s);save();e.target.reset();openScanner(s.id);
});

/* Students and QR codes */
$('student-form').addEventListener('submit',e=>{
  e.preventDefault();
  const name=$('st-name').value.trim().replace(/\s+/g,' '),roll=$('st-roll').value.trim(),cls=normClass($('st-class').value);
  if(!name||!roll||!cls){toast('Fill in name, roll number and class.','error');return}
  if(db.students.some(s=>s.className===cls&&s.rollNo.toLowerCase()===roll.toLowerCase())){toast('Roll number '+roll+' already exists in '+cls+'.','error');return}
  const st={id:newId(),name,rollNo:roll,className:cls,token:newId(),createdAt:new Date().toISOString()};
  db.students.push(st);save();
  e.target.reset();$('st-class').value=cls;
  renderRoster();showQr(st);toast(name+' added.','ok');
});
function showQr(st){
  if(!st)return;
  qrStudent=st;
  $('qr-panel').classList.remove('hidden');
  $('qr-name').textContent=st.name;
  $('qr-meta').textContent='Roll '+st.rollNo+', '+st.className;
  const box=$('qr-box');box.innerHTML='';
  if(typeof QRCode==='undefined'){box.textContent='The QR library did not load. Check your internet connection and reload.';return}
  new QRCode(box,{text:st.token,width:200,height:200,colorDark:'#16231f',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});
  $('qr-panel').scrollIntoView({block:'nearest'});
}
$('qr-dl').addEventListener('click',()=>{
  if(!qrStudent)return;
  const c=$('qr-box').querySelector('canvas'),i=$('qr-box').querySelector('img');
  const href=c?c.toDataURL('image/png'):(i&&i.src);
  if(!href){toast('The QR code is not ready yet.','error');return}
  const a=document.createElement('a');a.href=href;a.download=('qr_'+qrStudent.className+'_'+qrStudent.rollNo).replace(/[^\w-]+/g,'_')+'.png';a.click();
});
function renderRoster(){
  const box=$('roster-table');
  if(!db.students.length){box.innerHTML='<p class="empty">No students yet. Use the form above to add the first one.</p>';return}
  const sorted=[...db.students].sort((a,b)=>a.className.localeCompare(b.className)||byRoll(a,b));
  box.innerHTML=table(['Roll no','Name','Class','Added',''],sorted.map(s=>'<tr><td class="mono">'+esc(s.rollNo)+'</td><td>'+esc(s.name)+'</td><td>'+esc(s.className)+'</td><td class="mono small">'+esc(s.createdAt.slice(0,10))+'</td><td class="acts"><button class="btn sm" data-act="qr" data-id="'+s.id+'">Show QR</button><button class="btn sm ghost" data-act="remove" data-id="'+s.id+'">Remove</button></td></tr>').join(''));
}

/* Scanner */
function openScanner(id){
  const s=db.sessions.find(x=>x.id===id);
  if(!s)return;
  if(!s.active){toast('This session is closed.','error');return}
  activeId=id;showView('scanner');
  $('scan-title').textContent=s.subject;
  $('scan-sub').textContent=s.className+', '+s.sessionDate+' at '+s.startTime;
  renderPresent();startScanner();
}
function camErr(m){$('reader').innerHTML='<p class="cam-err">'+m+'</p>'}
async function startScanner(){
  await stopping;
  const id=activeId;$('reader').innerHTML='';
  if(typeof Html5Qrcode==='undefined'){camErr('The scanner library did not load. Check your internet connection and reload. You can still mark students from the list on the right.');return}
  if(!window.isSecureContext){camErr('The camera needs a secure page. Open this file from https or localhost. You can still mark students from the list on the right.');return}
  const sc=new Html5Qrcode('reader');scanner=sc;
  try{
    await sc.start({facingMode:'environment'},{fps:10,qrbox:{width:220,height:220}},onScan,()=>{});
    if(activeId!==id)stopScanner();
  }catch(e){scanner=null;camErr('Camera unavailable. Allow camera access in your browser, then reopen the scanner. You can still mark students from the list on the right.')}
}
function stopScanner(){
  activeId=null;
  if(!scanner)return stopping;
  const s=scanner;scanner=null;
  stopping=s.stop().catch(()=>{}).then(()=>{try{s.clear()}catch(e){}});
  return stopping;
}
function flash(k,t){const el=$('flash');el.textContent=t;el.className='flash show '+k;clearTimeout(flashT);flashT=setTimeout(()=>{el.className='flash'},1500)}
function onScan(text){
  if(busy||!activeId)return;
  busy=true;
  tryMark(db.students.find(s=>s.token===String(text).trim()));
  setTimeout(()=>{busy=false},1100);
}
function tryMark(st){
  const s=db.sessions.find(x=>x.id===activeId);
  if(!s||!s.active)return flash('error','Session is closed.');
  if(!st)return flash('error','QR code not recognized.');
  if(st.className!==s.className)return flash('error',st.name+' is not in '+s.className+'.');
  if(db.attendance.some(a=>a.studentId===st.id&&a.sessionId===s.id))return flash('warn','Already marked: '+st.name);
  db.attendance.push({id:newId(),studentId:st.id,sessionId:s.id,markedAt:new Date().toISOString()});
  save();flash('ok','Marked present: '+st.name);renderPresent();
}
function renderPresent(){
  const s=db.sessions.find(x=>x.id===activeId);if(!s)return;
  const roster=db.students.filter(x=>x.className===s.className);
  const rec=db.attendance.filter(a=>a.sessionId===s.id).sort((a,b)=>b.markedAt.localeCompare(a.markedAt));
  const done=new Set(rec.map(a=>a.studentId));
  $('present-count').textContent=rec.length+' / '+roster.length;
  $('present-list').innerHTML=rec.map(a=>{const st=db.students.find(x=>x.id===a.studentId);return st?'<li><span>'+esc(st.name)+' <span class="mono small">'+esc(st.rollNo)+'</span></span><span class="mono small">'+ftime(a.markedAt)+'<button class="lnk" data-act="unmark" data-id="'+a.id+'">Undo</button></span></li>':''}).join('')||'<li class="empty">Nobody scanned yet.</li>';
  $('manual-pick').innerHTML=roster.filter(x=>!done.has(x.id)).sort(byRoll).map(x=>'<option value="'+x.id+'">'+esc(x.rollNo)+' '+esc(x.name)+'</option>').join('');
}
$('manual-btn').addEventListener('click',()=>{
  const st=db.students.find(x=>x.id===$('manual-pick').value);
  if(!st){toast('Everyone in this class is already marked.');return}
  tryMark(st);
});
$('close-btn').addEventListener('click',async()=>{
  const id=activeId;if(id)await closeSession(id);
  showView('dashboard');toast('Session closed.','ok');
});

/* Reports */
function renderReports(){
  const set=[...new Set([...db.students.map(s=>s.className),...db.sessions.map(s=>s.className)])].sort();
  const sel=$('f-class'),cur=sel.value;
  sel.innerHTML='<option value="">All classes</option>'+set.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');
  sel.value=set.includes(cur)?cur:'';
  applyFilters();
}
function getRows(){
  const c=$('f-class').value,f=$('f-from').value,t=$('f-to').value;
  return db.attendance.map(a=>({a,st:db.students.find(x=>x.id===a.studentId),se:db.sessions.find(x=>x.id===a.sessionId)}))
    .filter(r=>r.st&&r.se&&(!c||r.se.className===c)&&(!f||r.se.sessionDate>=f)&&(!t||r.se.sessionDate<=t))
    .sort((x,y)=>y.se.sessionDate.localeCompare(x.se.sessionDate)||y.a.markedAt.localeCompare(x.a.markedAt));
}
function applyFilters(){
  const c=$('f-class').value,f=$('f-from').value,t=$('f-to').value,rows=getRows();
  $('log-table').innerHTML=rows.length?table(['Date','Subject','Roll no','Name','Class','Marked at'],rows.map(r=>'<tr><td class="mono">'+esc(r.se.sessionDate)+'</td><td>'+esc(r.se.subject)+'</td><td class="mono">'+esc(r.st.rollNo)+'</td><td>'+esc(r.st.name)+'</td><td>'+esc(r.se.className)+'</td><td class="mono small">'+fdt(r.a.markedAt)+'</td></tr>').join('')):'<p class="empty">No attendance records match these filters.</p>';
  const card=$('pct-card');
  if(!c){card.classList.add('hidden');return}
  card.classList.remove('hidden');
  $('pct-title').textContent='Attendance percentage for '+c;
  const ss=db.sessions.filter(s=>s.className===c&&!s.active&&(!f||s.sessionDate>=f)&&(!t||s.sessionDate<=t));
  const ids=new Set(ss.map(s=>s.id));
  const roster=db.students.filter(s=>s.className===c).sort(byRoll);
  $('pct-table').innerHTML=roster.length?'<p class="small" style="margin:0 0 .6rem">Counts closed sessions in the selected dates. Below 75% is marked in red.</p>'+table(['Roll no','Name','Attended','Sessions','Percentage'],roster.map(st=>{
    const n=db.attendance.filter(a=>a.studentId===st.id&&ids.has(a.sessionId)).length,tot=ss.length,p=tot?Math.round(n/tot*1000)/10:0;
    return '<tr class="'+(p<75?'low':'')+'"><td class="mono">'+esc(st.rollNo)+'</td><td>'+esc(st.name)+'</td><td class="mono">'+n+'</td><td class="mono">'+tot+'</td><td><div class="pc"><span class="mono">'+p+'%</span><div class="bar"><i style="width:'+p+'%"></i></div></div></td></tr>';
  }).join('')):'<p class="empty">This class has no students.</p>';
}
['f-class','f-from','f-to'].forEach(id=>$(id).addEventListener('change',applyFilters));

$('csv-btn').addEventListener('click',()=>{
  const rows=getRows();
  if(!rows.length){toast('Nothing to export for these filters.');return}
  const q=v=>{v=String(v);if(/^[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  let csv='Name,Roll No,Class,Subject,Date,Marked At\r\n';
  rows.forEach(r=>{csv+=[r.st.name,r.st.rollNo,r.se.className,r.se.subject,r.se.sessionDate,stamp(r.a.markedAt)].map(q).join(',')+'\r\n'});
  download('attendance_'+ymd()+'.csv','text/csv;charset=utf-8','\ufeff'+csv);
  toast('CSV exported.','ok');
});
$('backup-btn').addEventListener('click',()=>{download('rollcall_backup_'+ymd()+'.json','application/json',JSON.stringify(db,null,2));toast('Backup downloaded.','ok')});
$('restore-btn').addEventListener('click',()=>$('restore-in').click());
$('restore-in').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
    const d=JSON.parse(await f.text());
    if(!Array.isArray(d.students)||!Array.isArray(d.sessions)||!Array.isArray(d.attendance))throw new Error('bad');
    if(!confirm('Replace all current data with this backup?'))return;
    db={students:d.students,sessions:d.sessions,attendance:d.attendance};
    save();showView('dashboard');toast('Backup restored.','ok');
  }catch(x){toast('That file is not a valid Roll Call backup.','error')}
});

/* Start */
load();
renderDashboard();
if(!storageOk)toast('Browser storage is unavailable (private mode or blocked). Data will not be saved.','error',8000);
