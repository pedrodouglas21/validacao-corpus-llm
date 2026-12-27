import {pt,localDate,notePT,readable,facts,resourceDate,testValue,csvDate,searchable} from './interpret.js?v=7';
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
 if(m.case!==c.case_code || m.release!=='R2-20261226-RC6'||c.release_id!=='R2-20261227-RC7' || !m.sections?.length ||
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
function lines(p,g,body) {
 const a=csv(g)?body.slice(g.header.length).split(/\r?\n/):body.split('\x1e');
 if(csv(g)){
   if(!body.startsWith(g.header))throw Error('CSV');
   if(a.at(-1)==='')a.pop();
 }
 if(a.length!==p[1])throw Error('SIZE');
 return a;
}

function extract(g,line){
 if(csv(g)){
  const values=csvValues(line),headers=csvValues(g.header.trimEnd());
  if(values.length!==headers.length)throw Error('CSV');
  return Object.fromEntries(headers.map((h,i)=>[h,values[i]]));
 }
 return JSON.parse(line.slice(line.indexOf('\t')+1));
}
function record(g,line,numInGroup,refs){
 const entry=extract(g,line),tab=csv(g),raw=tab?line:line.slice(line.indexOf('\t')+1);
 const info=readable(tab?entry:entry.resource,label(g),refs,tab);
 const idx=tab?'Linha '+num(numInGroup):'Entrada '+num(Number(line.slice(0,line.indexOf('\t')))+1);
 const d=document.createElement('details');
 d.className='src-row';d.dataset.when=info.when;
 d.innerHTML='<summary><small>'+esc(localDate(info.when)||'Data não informada')+' · '+esc(label(g))+(tab?' · Tabela':'')+'</small><span>'+esc(info.heading)+'</span>'+(info.result?'<b>'+esc(info.result)+'</b>':'')+'</summary>';
 d.ontoggle=()=>{
  if(!d.open||d.childElementCount>1)return;
  const e=document.createElement('div');
  e.innerHTML=facts(info,tab?'':textNote(entry))+'<details class="src-raw"><summary>Ver original · '+esc(g.name)+' · '+esc(idx)+'</summary>'+
  (tab?'<pre>'+esc(g.header+raw)+'</pre>':(textNote(entry)?'<pre>'+esc(textNote(entry))+'</pre>':'')+'<pre>'+esc(raw)+'</pre>')+'</details>';
  d.append(e);
 };
 return d;
}
export function addSource(parent,c,m,rpc) {
 const area=document.createElement('section');
 area.className='source-entry compact';
 area.innerHTML='<form role="search"><label for="lookup-case">Buscar no prontuário integral</label><div><input id="lookup-case" type="search" autocomplete="off" placeholder="Exame, medicamento, data ou palavra"><button type="submit">Buscar</button></div><button type="button" class="open-history">Explorar histórico por categoria e período →</button></form>';
 parent.firstElementChild.after(area);
 const input=area.querySelector('input');
 area.querySelector('form').onsubmit=e=>{e.preventDefault();showSource(c,m,rpc,input.value.trim());};
 area.querySelector('.open-history').onclick=()=>showSource(c,m,rpc);
}

function showSource(c,m,rpc,initial='') {
 const modal=document.createElement('dialog');
 modal.className='src-modal';
 modal.setAttribute('aria-labelledby','src-title');
 const ordered=m.sections.slice().sort((a,b)=>Number(csv(a))-Number(csv(b))||
   Object.keys(names).indexOf(a.name.replace(/\.csv$/,''))-Object.keys(names).indexOf(b.name.replace(/\.csv$/,'')));
 const groups=new Map(ordered.map(g=>[g.name,g]));
 const choices=ordered.map(g=>'<option value="'+esc(g.name)+'">'+esc(label(g))+(csv(g)?' · Tabela':' · Prontuário')+' ('+num(g.n)+')</option>').join('');
 modal.innerHTML='<div class="bar"><h2 id="src-title">Prontuário · '+esc(c.case_code)+'</h2><button type="button" class="alt" id="src-close">Fechar</button></div>'+
 '<p>Data de referência: <b>19/09/2026</b>. Confira as datas: registros antigos não confirmam uso atual. O mesmo evento pode aparecer nos dois formatos.</p>'+
 '<form id="src-f"><label>Fonte e categoria<select name="category"><option value="">Todas as categorias</option>'+choices+'</select></label>'+
 '<label>Pesquisar no histórico<input name="query" type="search" autocomplete="off" placeholder="Ex.: creatinina, tacrolimo ou 02/09/2026"></label>'+
 '<small>Use português ou inglês. Datas em DD/MM/AAAA. A busca inclui o texto das notas.</small>'+
 '<details id="src-period"><summary>Filtrar por período e ordenar</summary><div class="src-dates"><label>De<input type="date" name="since"></label><label>Até<input type="date" name="until"></label><label>Ordem<select name="order"><option value="desc">Mais recentes primeiro</option><option value="asc">Mais antigos primeiro</option></select></label></div><small>O período usa a data inicial do registro em UTC. Com esse filtro, registros sem data ficam de fora.</small></details>'+
 '<div class="src-buttons"><button>Buscar</button><button class="alt" type="button" id="src-home">Limpar e ver categorias</button></div></form>'+
 '<div id="src-state" role="status"></div><div id="src-result"></div>'+
 '<details class="src-meta"><summary>Identificação dos arquivos e cabeçalhos</summary><p>Dados sintéticos do caso '+esc(c.case_code)+' · '+esc(c.release_id)+'</p><b>FHIR · Bundle</b><pre>'+esc(m.fhir.start)+'\n[entradas apresentadas por categoria]\n'+esc(m.fhir.end)+'</pre><small>SHA-256 · '+esc(m.fhir.sha)+'</small>'+
 ordered.filter(csv).map(g=>'<h3>'+esc(g.name)+'</h3><pre>'+esc(g.header)+'</pre><small>SHA-256 · '+esc(g.sha)+'</small>').join('')+'</details>';
 document.body.append(modal);
 const q=id=>modal.querySelector('#src-'+id);
 const f=q('f'),res=q('result'),status=q('state');
 const cache=new Map(),parts=new Map(),refs=new Map();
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
  for(const tab of [false,true,'admin']){
   const h=document.createElement('h3');
   h.textContent=tab==='admin'?'Dados administrativos e financeiros':tab?'Tabelas de origem · CSV':'Prontuário clínico';
   const box=document.createElement('div');box.className='src-grid';res.append(h,box);
   for(const g of ordered.filter(g=>['Claim','ExplanationOfBenefit','Provenance','claims.csv','claims_transactions.csv','providers.csv','organizations.csv','payers.csv','payer_transitions.csv'].includes(g.name)?tab==='admin':csv(g)===tab)){
    const button=document.createElement('button');
    button.type='button';button.className='alt';
    button.innerHTML='<span>'+esc(label(g))+'<small>'+(csv(g)?'Tabela':'Prontuário')+'</small></span><b>'+num(g.n)+'</b>';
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
  const from=f.elements.since.value,to=f.elements.until.value,asc=f.elements.order.value==='asc';
  if(!filter&&!term&&!from&&!to)return catalog();
  if(from&&to&&from>to){++run;res.replaceChildren();announce('Escolha uma data inicial anterior ou igual à data final.');return;}
  const id=++run;
  const selected=filter?[groups.get(filter)]:ordered;
  const hits=[],picks=selected.flatMap(g=>g.parts);
  const pageSize=12;
  res.replaceChildren();
  announce('Conferindo registros…');
  try{
   const dateTerm=term.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/,'$3-$2-$1');
   const altTerm=term&&searchable(term);
   let done=0;
   while(done<picks.length){
    const chunk=picks.slice(done,done+12);
    await fetchParts(chunk,id);
    if(id!==run)return;
    for(const [k] of chunk){
     const {g}=parts.get(k),tab=csv(g),rows=await unpack(k);
     if(id!==run)return;
     const whole=!term||norm(label(g)+' '+g.name+' '+(g.header||'')).includes(term);
     for(let j=0;j<rows.length;j++){
      const row=rows[j],val=extract(g,row),o=tab?val:val.resource;
      const when=tab?csvDate(o):resourceDate(o);
      if((from||to)&&(!when||(from&&when.slice(0,10)<from)||(to&&when.slice(0,10)>to)))continue;
      let ok=whole||localDate(when).includes(term)||norm(row).includes(dateTerm)||altTerm?.test(row);
      if(!ok&&['DiagnosticReport','DocumentReference'].includes(g.name)){
       const note=textNote(val);
       ok=norm(note).includes(term)||norm(notePT(note)).includes(term);
      }
      if(!ok){
       const info=readable(o,label(g),refs,tab);
       ok=norm([info.heading,info.result,...info.items.flat()].join(' ')).includes(term);
      }
      if(ok)hits.push([k,j,when]);
     }
     status.textContent='Organizando o histórico… '+Math.round(++done*100/picks.length)+'%';
    }
   }
   hits.sort((a,b)=>!a[2]||!b[2]?Number(!!b[2])-Number(!!a[2]):(asc?1:-1)*a[2].localeCompare(b[2]));
   if(id!==run)return;
   if(!hits.length){
    announce(from||to?'Nenhum registro correspondente nesse período. Limpe os filtros para incluir todas as datas e os registros sem data.':term?'Nenhuma correspondência para o termo na seleção. Tente outra grafia ou selecione todas as categorias.':'Tabela sem linhas para este caso. O cabeçalho original está disponível abaixo.');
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
    if(slice.some(([k,j])=>parts.get(k).g.name==='DiagnosticReport'&&extract(parts.get(k).g,parsed.get(k)[j]).resource.result?.length)&&!refs.size){
     const obs=groups.get('Observation')?.parts||[];
     await fetchParts(obs,id);if(id!==run)return;
     const mapped=new Map();
     for(const [k] of obs){
      const rows=await unpack(k);if(id!==run)return;
      for(const line of rows){
       const {fullUrl,resource:o}=extract(parts.get(k).g,line);
       const result=testValue(o)||o.component?.map(c=>pt(c.code.text||c.code.coding?.[0]?.display)+': '+testValue(c)).join('; ');
       mapped.set(fullUrl,{what:pt(o.code?.coding?.[0]?.display||o.code?.text),result});
      }
     }
     for(const [k,v]of mapped)refs.set(k,v);
    }
    const pages=Math.ceil(hits.length/pageSize),cur=pos/pageSize+1;
    status.innerHTML='<b>'+esc(filter?label(groups.get(filter)):'Todas as categorias')+'</b> · '+num(pos+1)+'–'+num(pos+slice.length)+' de '+num(hits.length)+(term?' · “'+esc(term)+'”':'')+(from?' · desde '+esc(localDate(from)):'')+(to?' · até '+esc(localDate(to)):'')+'<small>'+(asc?'Mais antigos':'Mais recentes')+' primeiro · Abra um registro para ver detalhes e consultar a fonte.</small>';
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
     res.append(record(g,parsed.get(k)[j],start+j+1,refs));
    }
   }
   await page(0);
  }catch(e){showError(id);}
 }
 f.onsubmit=e=>{e.preventDefault();search();};
 q('home').onclick=catalog;
 catalog();modal.showModal();
 if(initial){f.elements.query.value=initial;search();}
}
