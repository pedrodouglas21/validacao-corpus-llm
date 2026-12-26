import {esc} from './r2-common.js?v=2';

const decode = bytes => new TextDecoder('utf-8',{fatal:true}).decode(bytes);
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const num = n => n.toLocaleString('pt-BR');
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const names = {
  DocumentReference:'Notas clínicas', Observation:'Exames, medidas e questionários',
  MedicationRequest:'Prescrições', MedicationAdministration:'Administrações',
  Medication:'Medicamentos', Condition:'Condições clínicas', AllergyIntolerance:'Alergias e intolerâncias',
  DiagnosticReport:'Relatórios diagnósticos', Encounter:'Atendimentos', Procedure:'Procedimentos',
  CarePlan:'Planos de cuidado', CareTeam:'Equipes assistenciais', Patient:'Dados pessoais e sociais',
  Immunization:'Vacinas', ImagingStudy:'Estudos de imagem', Device:'Dispositivos',
  SupplyDelivery:'Suprimentos', Claim:'Cobranças', ExplanationOfBenefit:'Cobertura de despesas',
  Provenance:'Proveniência',
  patients:'Pessoas e contexto social', observations:'Exames, medidas e questionários',
  medications:'Medicamentos', encounters:'Atendimentos', procedures:'Procedimentos',
  careplans:'Planos de cuidado', conditions:'Condições clínicas', allergies:'Alergias e intolerâncias',
  devices:'Dispositivos', immunizations:'Vacinas', supplies:'Suprimentos', imaging_studies:'Imagens',
  organizations:'Instituições', providers:'Profissionais', payers:'Fontes pagadoras',
  payer_transitions:'Histórico de cobertura', claims:'Cobranças',claims_transactions:'Transações'
};
const csv = group => group.name.endsWith('.csv');
const label = group => names[group.name.replace(/\.csv$/,'')]||group.name;
async function sha(bytes) {
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash), b=>b.toString(16).padStart(2,'0')).join('');
}

export async function sourceIndex(c) {
 if (!c.source_index || await sha(new TextEncoder().encode(c.source_index))!==c.source_sha)
   throw Error('NOT_READY');
 const m=JSON.parse(c.source_index);
 if(m.case!==c.case_code || m.release!==c.release_id || !m.sections?.length ||
    m.sections.filter(csv).length!==18 || m.sections.some(g=>!g.parts.length ||
    g.n!==g.parts.reduce((n,p)=>n+p[1],0)) ||
    m.fhir.n!==m.sections.reduce((n,g)=>n+(csv(g)?0:g.n),0))throw Error('NOT_READY');
 return m;
}
function csvValues(s) {
 let quoted=false,part='';const values=[];
 for(let i=0;i<s.length;i++){
  const ch=s[i];
  if(ch==='"'){
   if(quoted&&s[i+1]==='"'){part+='"';i++;}else quoted=!quoted;
  }else if(ch===','&&!quoted){values.push(part);part='';}
  else part+=ch;
 }
 if(quoted)throw Error('CSV');
 values.push(part);return values;
}
function textNote(row) {
 const r=row.resource;
 const attachments=r.resourceType==='DocumentReference'?r.content.map(a=>a.attachment):(r.presentedForm||[]);
 return attachments.map(a=>decode(b64(a.data))).join('\n\n');
}
function flatten(v,path='',a=[]) {
 if(v!==null&&typeof v==='object'){
   for(const [k,x]of Object.entries(v))flatten(x,path?path+'.'+k:k,a);
 }else a.push([path,String(v)]);
 return a;
}
function lines(p,g,body) {
 const a=csv(g)?body.slice(g.header.length).split(/\r?\n/):body.split('\x1e');
 if(csv(g)){
   if(!body.startsWith(g.header))throw Error('CSV');
   if(a.at(-1)==='')a.pop();
 }
 if(a.length!==p[1])throw Error('SIZE');
 return a;
}

function record(g,line,numInGroup) {
 let heading='',when='',fields=[],note='',raw=line,idx='';
 if(csv(g)){
  const v=csvValues(line),h=csvValues(g.header.trimEnd());
  if(v.length!==h.length)throw Error('CSV');
  fields=h.map((s,j)=>[s,v[j]]);
  const obj=Object.fromEntries(fields);
  heading=obj.DESCRIPTION||obj.NAME||obj.NOTES||obj.TYPE||label(g);
  if(obj.VALUE)heading+=' · '+obj.VALUE+' '+(obj.UNITS||'');
  when=obj.DATE||obj.START||obj.SERVICEDATE||obj.FROMDATE||obj.START_DATE||'';
  idx='Linha de dados '+num(numInGroup);
 }else{
  const k=line.indexOf('\t');
  idx='Entrada '+num(Number(line.slice(0,k))+1);
  raw=line.slice(k+1);
  const entry=JSON.parse(raw),r=entry.resource;
  const code=r.medicationCodeableConcept||r.code||r.vaccineCode||r.type||r.category?.[0]||{};
  heading=code.text||code.coding?.[0]?.display||label(g);
  const value=r.valueQuantity;
  if(value)heading+=' · '+value.value+' '+(value.unit||'');
  if(r.valueString)heading+=' · '+r.valueString;
  if(r.valueCodeableConcept)heading+=' · '+(r.valueCodeableConcept.text||r.valueCodeableConcept.coding?.[0]?.display||'');
  when=r.date||r.effectiveDateTime||r.authoredOn||r.period?.start||r.onsetDateTime||r.performedPeriod?.start||r.performedDateTime||r.occurrenceDateTime||r.started||r.created||r.recorded||'';
  note=textNote(entry);
  fields=flatten(entry);
 }
 const title=when?when.slice(0,10).split('-').reverse().join('/')+' · '+heading:heading;
 const d=document.createElement('details');
 d.className='src-row';
 d.innerHTML='<summary><small>'+esc(g.name)+' · '+esc(idx)+'</small>'+esc(title)+'</summary>';
 d.ontoggle=()=>{
  if(!d.open||d.childElementCount>1)return;
  const e=document.createElement('div');
  e.innerHTML=(note?'<h3>Nota clínica original</h3><pre>'+esc(note)+'</pre>':'')+
   '<dl>'+fields.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+(v===''?'<i>Campo vazio</i>':esc(v))+'</dd>').join('')+
   '</dl><details><summary>Registro original · '+(csv(g)?'CSV':'FHIR')+'</summary><pre>'+esc(raw)+'</pre></details>';
  d.append(e);
 };
 return d;
}

export function addSource(parent,c,m,rpc) {
 const csvN=m.sections.reduce((n,g)=>n+(csv(g)?g.n:0),0);
 const area=document.createElement('section');
 area.className='source-entry';
 area.innerHTML='<h3>Prontuário integral</h3><p>A ficha é um resumo. Consulte aqui todo o histórico do paciente sintético, inclusive notas clínicas, dados sociais e registros administrativos. Antes de indicar que falta uma informação, confira também a fonte.</p>'+
   '<button type="button">Consultar prontuário integral</button><small>'+num(m.fhir.n)+' entradas FHIR · '+num(csvN)+' linhas em 18 tabelas</small>';
 parent.firstElementChild.after(area);
 area.querySelector('button').onclick=()=>showSource(c,m,rpc);
}

function showSource(c,m,rpc) {
 const modal=document.createElement('dialog');
 modal.className='src-modal';
 modal.setAttribute('aria-labelledby','src-title');
 const ordered=m.sections.slice().sort((a,b)=>Number(csv(a))-Number(csv(b))||
   Object.keys(names).indexOf(a.name.replace(/\.csv$/,''))-Object.keys(names).indexOf(b.name.replace(/\.csv$/,'')));
 const groups=new Map(ordered.map(g=>[g.name,g]));
 const choices=ordered.map(g=>'<option value="'+esc(g.name)+'">'+esc(label(g))+' · '+esc(g.name)+' ('+num(g.n)+')</option>').join('');
 modal.innerHTML='<div class="bar"><h2 id="src-title">Prontuário · '+esc(c.case_code)+'</h2><button type="button" class="alt" id="src-close">Fechar</button></div>'+
 '<p>Histórico completo do Synthea. A data de referência é <b>19/09/2026</b>. Confira as datas: registros antigos não confirmam uso atual. O mesmo evento pode aparecer nos dois formatos.</p>'+
 '<form id="src-f"><label>Fonte e categoria<select name="category"><option value="">Todas as categorias</option>'+choices+'</select></label>'+
 '<label>Pesquisar no original<input name="query" type="search" autocomplete="off" placeholder="Ex.: tacrolimus, potassium ou uma data"></label>'+
 '<small>Use termos em inglês, códigos ou datas no formato AAAA-MM-DD. A busca inclui o texto das notas.</small>'+
 '<div class="src-buttons"><button>Buscar</button><button class="alt" type="button" id="src-home">Ver categorias</button></div></form>'+
 '<div id="src-state" role="status"></div><div id="src-result"></div>'+
 '<details class="src-meta"><summary>Identificação dos arquivos e cabeçalhos</summary><p>Dados sintéticos do caso '+esc(c.case_code)+' · '+esc(c.release_id)+'</p><b>FHIR · Bundle</b><pre>'+esc(m.fhir.start)+'\n[entradas apresentadas por categoria]\n'+esc(m.fhir.end)+'</pre><small>SHA-256 · '+esc(m.fhir.sha)+'</small>'+
 ordered.filter(csv).map(g=>'<h3>'+esc(g.name)+'</h3><pre>'+esc(g.header)+'</pre><small>SHA-256 · '+esc(g.sha)+'</small>').join('')+'</details>';
 document.body.append(modal);
 const q=id=>modal.querySelector('#src-'+id);
 const f=q('f'),res=q('result'),status=q('state');
 const cache=new Map(),parts=new Map();
 let run=0;
 for(const g of ordered){
  let start=0;
  for(const p of g.parts){parts.set(p[0],{p,g,start});start+=p[1];}
 }
 const quit=()=>{run++;cache.clear();modal.remove();};
 modal.onclose=quit;
 q('close').onclick=()=>modal.close();
 function catalog(){
  ++run;status.textContent='';f.reset();res.replaceChildren();
  for(const tab of [false,true]){
   const h=document.createElement('h3');
   h.textContent=tab?'Tabelas originais · CSV':'Registros do prontuário · FHIR';
   const box=document.createElement('div');box.className='src-grid';res.append(h,box);
   for(const g of ordered.filter(g=>csv(g)===tab)){
    const button=document.createElement('button');
    button.type='button';button.className='alt';
    button.innerHTML='<span>'+esc(label(g))+'<small>'+esc(g.name)+'</small></span><b>'+num(g.n)+'</b>';
    button.onclick=()=>{f.elements.category.value=g.name;search();};
    box.append(button);
   }
  }
  modal.scrollTop=0;
 }

 async function fetchParts(picks,id){
  const wanted=picks.filter(p=>!cache.has(p[0]));
  while(wanted.length && id===run){
   let size=0;const batch=[];
   while(wanted.length && batch.length<20 && (!batch.length||size+wanted[0][2]<=630000)){
    const part=wanted.shift();size+=part[2];batch.push(part);
   }
   const d=await rpc('source',{case_code:c.case_code,release_id:c.release_id,source_sha:c.source_sha,parts:batch.map(p=>p[0])});
   if(id!==run)return;
   if(d.source_sha!==c.source_sha || d.case_code!==c.case_code || d.state!=='ready')throw Error('SOURCE');
   for(const [k,n,size,hash]of batch){
    const buf=b64(d.parts[k]);
    if(buf.byteLength!==size || await sha(buf)!==hash)throw Error('SHA');
    cache.set(k,buf);
   }
  }
 }
 async function unpack(k){
  const {p,g}=parts.get(k);
  const stream=new Blob([cache.get(k)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const body=decode(await new Response(stream).arrayBuffer());
  return lines(p,g,body);
 }
 function showError(id){
  if(run!==id)return;
  cache.clear();res.replaceChildren();
  status.innerHTML='<p class="warn">Não foi possível carregar e conferir todos os registros solicitados. Não interprete a falha como ausência de dados. Tente novamente com a conexão ativa e um navegador atualizado.</p><button type="button">Tentar novamente</button>';
  status.querySelector('button').onclick=search;
 }
 function announce(s){
  status.textContent=s;
  const top=status.getBoundingClientRect().top-modal.getBoundingClientRect().top;
  if(top<92||top>modal.clientHeight-155)modal.scrollTop+=top-95;
 }
 async function search(){
  const filter=f.elements.category.value,term=norm(f.elements.query.value.trim());
  if(!filter&&!term)return catalog();
  const id=++run;
  const selected=filter?[groups.get(filter)]:ordered;
  const hits=[],picks=selected.flatMap(g=>g.parts);
  const pageSize=12;
  res.replaceChildren();
  announce('Conferindo registros…');
  try{
   if(!term){
    for(const [k,n]of picks)for(let j=0;j<n;j++)hits.push([k,j]);
   }else{
    let done=0;
    while(done<picks.length){
     const chunk=picks.slice(done,done+12);
     await fetchParts(chunk,id);
     if(id!==run)return;
     for(const [k] of chunk){
      const {g}=parts.get(k);
      const rows=await unpack(k);
      if(id!==run)return;
      const whole=norm(label(g)+' '+g.name+' '+(g.header||'')).includes(term);
      for(let j=0;j<rows.length;j++){
       const r=rows[j];
       const note=(g.name==='DocumentReference'||g.name==='DiagnosticReport')?textNote(JSON.parse(r.slice(r.indexOf('\t')+1))):'';
       if(whole||norm(note).includes(term)||norm(csv(g)?r:r.slice(r.indexOf('\t')+1)).includes(term))hits.push([k,j]);
      }
      status.textContent='Buscando no prontuário… '+Math.round(++done*100/picks.length)+'%';
     }
    }
   }
   if(id!==run)return;
   if(!hits.length){
    announce(term?'Nenhuma correspondência para o termo na seleção. Tente outra grafia ou selecione todas as categorias.':'Tabela sem linhas para este caso. O cabeçalho original está disponível abaixo.');
    return;
   }

   async function page(pos){
    if(id!==run)return;
    const slice=hits.slice(pos,pos+pageSize);
    const keys=[...new Set(slice.map(a=>a[0]))];
    const parsed=new Map();
    res.replaceChildren();
    announce('Abrindo registros…');
    await fetchParts(keys.map(k=>parts.get(k).p),id);
    if(id!==run)return;
    for(const k of keys){
     parsed.set(k,await unpack(k));
     if(id!==run)return;
    }
    const pages=Math.ceil(hits.length/pageSize),cur=pos/pageSize+1;
    status.innerHTML='<b>'+esc(filter?label(groups.get(filter)):'Todas as categorias')+'</b> · '+num(pos+1)+'–'+num(pos+slice.length)+' de '+num(hits.length)+(term?' · “'+esc(term)+'”':'');
    if(pages>1){
     const nav=document.createElement('form');
     nav.className='src-pager';
     nav.innerHTML='<button type="button" class="alt" '+(cur===1?'disabled':'')+'>Anterior</button><label>Página <input aria-label="Página de resultados" type="number" min="1" max="'+pages+'" value="'+cur+'" required> de '+num(pages)+'</label><button class="alt">Ir</button><button type="button" class="alt" '+(cur>=pages?'disabled':'')+'>Próxima</button>';
     const go=n=>page((n-1)*pageSize).catch(()=>showError(id));
     nav.onsubmit=e=>{e.preventDefault();go(nav.querySelector('input').valueAsNumber);};
     nav.firstElementChild.onclick=()=>go(cur-1);nav.lastElementChild.onclick=()=>go(cur+1);
     res.append(nav);
    }
    for(const [k,j]of slice){
     const {g,start}=parts.get(k);
     res.append(record(g,parsed.get(k)[j],start+j+1));
    }
   }
   await page(0);
  }catch(e){showError(id);}
 }
 f.onsubmit=e=>{e.preventDefault();search();};
 q('home').onclick=catalog;
 catalog();modal.showModal();
}
