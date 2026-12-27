import {esc} from './r2-common.js?v=2';
const stamp=/\b(\d{2})\/(\d{2})\/(\d{4})(?:,? (\d\d:\d\d:\d\d))?/g;
function key(v) {
 const dates=[...v.matchAll(stamp)].map(([,d,m,y,h])=>y+m+d+(h||'00:00:00'));
 if(dates.length)return dates.sort().pop();
 const v1=v.match(/\b(?:(\d\d)\/)?((?:19|20)\d\d)\b/);
 return v1?v1[2]+(v1[1]||'00')+'0000:00:00':'';
}
const byDate=(a,b)=>key(b).localeCompare(key(a));
const joinList=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' e '+a.at(-1);
const down=s=>s.replace(/^[A-ZÁÉÍÓÚÀÂ]/,c=>c.toLowerCase());
function parse(t) {
 return t.split('\n\n').map((s,index)=>{
  const [title,...body]=s.split('\n');
  const note=body.filter(v=>!v.startsWith('- ')).join('\n');
  const rows=body.filter(v=>v.startsWith('- ')).map(s=>s.slice(2)).sort(byDate);
  return {title,note,rows,index};
 });
}
const find=(a,p)=>a.find(x=>x.title.startsWith(p));
const months='janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
const monthYear=(m,y)=>months[Number(m)-1]+' de '+y;
const dateText=d=>{const [day,m,y]=d.split('/');return (day==='01'?'1º':Number(day))+' de '+monthYear(m,y);};
function narrative(a){
 const [age,sex]=a[0].note.split(', ');
 const rx=find(a,'Prescrições sem').rows;
 const reasons=new Set(rx.map(s=>s.split(' | ')[1]?.slice(8)));
 const diagnoses=find(a,'Condições sem').rows.map(s=>s.split(' (registro de')[0]);
 const linked=new Set(find(a,'Planos de cuidado e intervalos').rows.map(s=>s.match(/\(motivo: (.+)\) ·/)?.[1]));
 const rank=s=>reasons.has(s)?2:linked.has(s)?1:0;
 const dx=[...new Set(diagnoses)].sort((x,y)=>rank(y)-rank(x)).slice(0,3).map(down);
 const events=find(a,'Eventos clínicos').rows;
 const note=events.find(s=>s.includes('Última nota clínica:'));
 const hx=find(a,'Histórico clínico')?.rows||[];
 const encounter=find(a,'Atendimentos e motivos').rows[0];
 const recent=note?.match(/^(\d+\/\d+\/\d+): Última nota clínica: (.+)\.$/);
 const context=hx.find(s=>/transplante renal|cisplatina/i.test(s))||hx[0]||'';
 let opening=`${sex==='feminino'?'Mulher':'Homem'} de ${age}${dx.length?', com histórico de '+joinList(dx):''}.`;
 if(context){
  opening+=' '+context.replace(/^(.+) em (\d\d)\/(\d{4})\.$/,(_,term,m,y)=>{
   if(/^Há |documentado/.test(term))return _;
   return `Em ${monthYear(m,y)}, o prontuário registra ${down(term)}.`;
  }).replace(/\b(\d\d)\/(\d{4})\b/g,(v,m,y,i,s)=>s[i-1]==='/'?v:monthYear(m,y));
 }
 const acute=events.filter(s=>s.match(stamp)&&!s.includes('Última nota clínica:'));
 const visit=acute.find(s=>/interna[cç][aã]o/i.test(s))||acute[0];
 const event=visit?.match(/^(\d\d\/\d\d\/\d{4})(?:, \d\d\/\d\d\/\d{4})*( \(UTC\))?: ([^.]+)/);
 if(event){
  const [,date,zone,kind]=event;
  opening+=` Em ${dateText(date)}${zone||''}, houve registro de ${down(kind)}.`;
  if(/obstétrica/i.test(kind))opening+=' '+visit.split('. ').slice(1).join('. ');
 }
 let line='';
 if(recent){
  const [,date,complaint]=recent;
  line=complaint==='sem queixas'?`A nota de ${dateText(date)} não relata queixas.`:
    `Na nota de ${dateText(date)}, consta${complaint.includes(', ')?'m':''} ${joinList(complaint.split(', '))}.`;
 }else if(encounter&&!event){
  const date=encounter.match(stamp)?.[0];
  if(date)line=`Em ${dateText(date)}, o prontuário registra ${down(encounter.split(' · ')[0])}.`;
 }
 const dt=rx[0]?.match(stamp)?.[0];
 if(dt){
  const names=[...new Set(rx.filter(s=>s.includes('('+dt+')')).map(s=>{
   const title=s.split(' | ')[0];
   return title.startsWith('{')?'etinilestradiol + levonorgestrel':title.split(' / ').map(v=>down(v.split(/ \d/)[0])).join(' + ');
  }))];
  const when=dt===(recent?.[1]||event?.[1])?'Na mesma data':'Em '+dateText(dt);
  line+=` ${when}, ${names.length===1?'foi registrada a prescrição':'foram registradas prescrições'} de ${joinList(names)}.`;
 }
 return '<p>'+esc(opening)+'</p><p>'+esc(line.trim())+'</p>';
}
const notice=s=>s?'<p class="explain">'+esc(s)+'</p>':'';
function rxRow(s){
 const [med,reason,order,freq]=s.split(' | ');
 const m=med.match(/^(.+) \((\d\d\/\d\d\/\d{4})\)$/);
 if(!m||!freq)return '<li>'+esc(s)+'</li>';
 const text=v=>esc(v.slice(v.indexOf(': ')+2).replace(/^—$/,'Não informada'));
 return `<li><div class="rx-title"><strong>${esc(m[1])}</strong><time>${m[2]}</time></div>
 <dl>${[reason,order,freq].map((v,i)=>`<div><dt>${['Motivo','Instrução','Frequência'][i]}</dt><dd>${i===0&&v.endsWith(': —')?'Não informado':text(v)}</dd></div>`).join('')}</dl></li>`;
}

function readings(rows) {
 const list=[],rest=[];
 for(const row of rows){
  const m=row.match(/^(.+?): (.+) \((\d{2}\/\d{2}\/\d{4}(?:, \d\d:\d\d:\d\d UTC)?)\)$/);
  if(!m){rest.push(row);continue;}
  list.push({what:m[1],value:m[2],date:m[3]});
 }
 return '<div class="lab-list">'+list.map(v=>`<div><time>${esc(v.date)}</time><span>${esc(v.what)}</span><strong>${esc(v.value)}</strong></div>`).join('')+'</div>'+plain(rest);
}
function seq(rows) {
 const values=rows.flatMap(r=>{
  const [term,dates,...more]=r.split(' · ');
  if(!dates||!dates.match(stamp))return [{when:'',label:r}];
  if(!dates.includes('; ') && more.length && !more.some(s=>s.startsWith('Motivo:')))return [{when:'',label:r}];
  return dates.split('; ').map(d=>({when:d,label:[term,...more].join(' · ')}));
 });
 values.sort((a,b)=>byDate(a.when||a.label,b.when||b.label));
 return '<ul class="trail">'+values.map(r=>'<li>'+(r.when?'<time>'+esc(r.when)+'</time>':'')+'<span>'+esc(r.label)+'</span></li>').join('')+'</ul>';
}
function history(rows) {
 const items=rows.flatMap(s=>{
  const j=s.indexOf(' · ');if(j<0)return [{name:s,date:'',value:''}];
  const name=s.slice(0,j);
  return s.slice(j+3).split('; ').map(el=>{
   const [date,...v]=el.split(': ');
   return {name,date,value:v.join(': ')};
  });
 });
 items.sort((a,b)=>byDate(a.date,b.date));
 return '<div class="lab-list">'+items.map(r=>`<div><time>${esc(r.date)}</time><span>${esc(r.name)}</span><strong>${esc(r.value)}</strong></div>`).join('')+'</div>';
}
function plain(rows){
 return rows.length?'<ul class="clean-list">'+rows.map(r=>'<li>'+esc(r)+'</li>').join('')+'</ul>':'';
}
function conditions(list){
 return '<ul class="trail">'+list.map(s=>{
  const m=s.match(/^(.+) \(registro de (.+)\)$/);
  return m?`<li><time>${esc(m[2])}</time><span>${esc(m[1])}</span></li>`:'<li>'+esc(s)+'</li>';
 }).join('')+'</ul>';
}
function ended(rows){
 const entries=rows.flatMap(r=>{
  const [name,dates,...other]=r.split(' · ');
  if(!dates||!dates.match(stamp))return [{name:r,date:'',other:[]}];
  return dates.split('; ').map(date=>({name,date,other}));
 });
 entries.sort((a,b)=>byDate(a.date,b.date));
 return '<ul class="rx-list past">'+entries.map(({name,date,other})=>
  `<li><div class="rx-title"><strong>${esc(name)}</strong><time>${esc(date)}</time></div>${other.map(s=>'<span>'+esc(s)+'</span>').join('')}</li>`).join('')+'</ul>';
}
function dispensing(rows) {
 const intervals=rows.flatMap(s=>{
  const j=s.indexOf(' · ');
  if(j<0)return [s];
  return s.slice(j+3).split('; ').map(interval=>s.slice(0,j)+' · '+interval);
 });
 return plain(intervals.sort(byDate));
}
function section(s){
 let content=notice(s.note.replace('O traço indica campo em branco. ','').replace('A data indica quando a prescrição foi registrada. Nesta seção, não há data de término nem confirmação de uso.', 'A data é a da prescrição. Não há registro de término nem confirmação de uso atual.'));
 const t=s.title;
 if(t.startsWith('Prescrições sem'))content+='<ul class="rx-list">'+s.rows.map(rxRow).join('')+'</ul>';
 else if(t.startsWith('Prescrições encerradas'))content+=ended(s.rows);
 else if(/^(Exames e sinais|Resultados anteriores|Outros exames|Histórico de exames|Questionários)/.test(t))content+=readings(s.rows);
 else if(/^Condições sem/.test(t))content+=conditions(s.rows);
 else if(/^(Série de exames|Últimas medidas)/.test(t))content+=history(s.rows);
 else if(/^(Atendimentos e motivos|Procedimentos anteriores|Procedimentos registrados|Datas de administração|Materiais e insumos|Vacinas no período|Intervenções e exames)/.test(t))content+=seq(s.rows);
 else if(t.startsWith('Contagens de dispensação'))content+=dispensing(s.rows);
 else content+=plain(s.rows);
 const defaultOpen=/^(Prescrições sem|Exames e sinais|Eventos clínicos|Condições sem|Alergias e)/.test(t);
 return `<details class="clinical-block" data-section="${s.index}" ${defaultOpen?'open':''}><summary>${esc(t)}</summary>${content}</details>`;
}

export function clinical(t) {
 const a=parse(t);
 const layout=[
  ['curso','História e evolução',/^(Eventos clínicos|Alergias e|Condições|Histórico clínico|Outros registros|Queixas)/],
  ['rx','Prescrições e administrações',/^(Prescrições|Medicamentos|Datas de administração|Contagens de dispensação)/],
  ['labs','Exames e sinais vitais',/^(Exames e|Outros exames|Série de exames|Resultados anteriores|Histórico de exames|Últimas medidas)/],
  ['care','Atendimentos e cuidados',/^(Atendimentos|Planos|Procedimentos|Intervenções|Materiais|Vacinas|Imagens|Dispositivos)/],
  ['more','Contexto e informações complementares',/./]
 ];
 const rest=new Set(a.slice(1,-1));
 const groups=layout.map(([id,title,re])=>{
  const rows=[...rest].filter(s=>re.test(s.title));
  rows.forEach(s=>rest.delete(s));
  if(id==='curso')rows.sort((x,y)=>['Alergias','Eventos','Condições sem'].reduce((z,t,i)=>z+(y.title.startsWith(t)?4-i:0)-(x.title.startsWith(t)?4-i:0),0));
  if(!rows.length)return '';
  return `<section class="record-set" id="group-${id}"><h3>${title}</h3>${rows.map(section).join('')}</section>`;
 });
 return `<section class="case-intro"><div class="case-head"><h2>${esc(a[0].title)}</h2><small>Referência · 19/09/2026</small></div><h3>História clínica</h3>${narrative(a)}</section>
 <nav aria-label="Seções da ficha" class="read-nav"><button type="button" data-go="search">Buscar</button>${['História','Prescrições','Exames','Cuidados','Contexto','Tarefa'].map((name,i)=>`<button type="button" data-go="${layout[i]?.[0]||'task'}">${name}</button>`).join('')}</nav>
 <div class="read-tools"><span>Datas mais recentes primeiro</span><button type="button" data-read>Expandir seções</button></div>
 ${groups.join('')}
 <section id="group-task" class="record-set task-read"><h3>${esc(a.at(-1).title)}</h3>${esc(a.at(-1).note)}</section>
 <details class="plain-original"><summary>Conferir texto original da ficha em português</summary><pre>${esc(t)}</pre></details>`;
}
document.addEventListener('click',e=>{
 const trigger=e.target.closest('[data-go],[data-read]');
 if(!trigger)return;
 const parent=trigger.closest('#clinical,#text');
 if(trigger.dataset.go){
  if(trigger.dataset.go==='search'){
   const search=parent.querySelector('#lookup-case');
   search.scrollIntoView({block:'center'});search.focus({preventScroll:true});return;
  }
  const block=parent.querySelector('#group-'+trigger.dataset.go);
  if(!block)return;
  const item=block.querySelector('details');
  if(item)item.open=true;
  block.scrollIntoView({block:'start'});
 }else{
  const open=trigger.textContent.startsWith('Expandir');
  parent.querySelectorAll('.clinical-block').forEach(el=>el.open=open);
  trigger.textContent=open?'Recolher seções':'Expandir seções';
 }
});
