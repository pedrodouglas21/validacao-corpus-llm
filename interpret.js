import {terms} from './terms-pt.js?v=7';
import {esc} from './r2-common.js?v=2';
function normal(s){
 return String(s).trim().toLowerCase().replace(/\s*\((?:disorder|situation|action|observable entity|assessment scale|physical object|procedure|substance|finding|qualifier value|event|morphologic abnormality|regime\/therapy|body structure|product)\)$/,'').replace(/\s+/g,' ');
}
const alt=new Map(Object.entries(terms).map(([k,v])=>[k.replace(/,\s*/g,' '),v]));
export function pt(s){
 if(s==null)return '';
 const k=normal(s);
 return Object.hasOwn(terms,k)?terms[k]:alt.get(k.replace(/,\s*/g,' '))||String(s);
}
const lnames={
 'Chief Complaint':'Queixa principal','History of Present Illness':'História da doença atual','Social History':'História social','Allergies':'Alergias','Medications':'Medicamentos','Assessment and Plan':'Avaliação e plano','Plan':'Plano',
 'The following lab reports were completed:':'Exames registrados:', 'The following procedures were conducted:':'Procedimentos realizados:', 'The patient was prescribed the following medications:':'Medicamentos prescritos:', 'The patient was placed on a careplan:':'Plano de cuidado registrado:'
};
const socials={
 'is single':'Estado civil: solteiro(a)','is married':'Estado civil: casado(a)','has never smoked':'Nunca fumou','has a documented history of opioid addiction':'Histórico documentado de dependência de opioides',
 'identifies as heterosexual':'Orientação sexual: heterossexual','identifies as bisexual':'Orientação sexual: bissexual',
 'has completed some college courses':'Cursou disciplinas do ensino superior','has a high school education':'Ensino médio','did not finish high school':'Ensino médio incompleto','is a college graduate':'Ensino superior completo',
 'comes from a high socioeconomic background':'Nível socioeconômico alto','comes from a middle socioeconomic background':'Nível socioeconômico intermediário','comes from a low socioeconomic background':'Nível socioeconômico baixo'
};
export function time7(x){
 if(!x)return '';
 const s=String(x);
 return s.length>10&&s.includes('T')&&!Number.isNaN(Date.parse(s))?new Date(s).toISOString():s;
}
export function localDate(x,time=false){
 if(!x)return '';
 const s=time7(x);
 return /^\d{4}-\d\d-\d\d/.test(s)?s.slice(0,10).split('-').reverse().join('/')+(time&&s.includes('T')?' · '+s.slice(11,19)+' UTC':''):s;
}

function list7(s) {
 const ar=s.split(', '),out=[];
 while(ar.length){
  let n=Math.min(ar.length,7);
  while(n>1&&pt(ar.slice(0,n).join(', '))===ar.slice(0,n).join(', '))n--;
  out.push(pt(ar.splice(0,n).join(', ')));
 }
 return out.join('; ');
}
export function notePT(v){
 if(!v)return '';
 let block='';
 return v.split('\n').map(l=>{
  const line=l.trim();
  if(!line)return '';
  if(line.startsWith('#')){block=line.replace(/^#+\s*/,'');return (lnames[block]||block).toUpperCase();}
  if(lnames[line])return lnames[line];
  if(line.startsWith('- '))return '• '+pt(line.slice(2));
  if(/^\d{4}-\d\d-\d\d$/.test(line))return localDate(line);
  if(line.startsWith('Patient is presenting with '))return 'Condições descritas: '+list7(line.slice(27).replace(/\.$/,''))+'.';
  if(line.startsWith('Patient was given the following immunizations: '))return 'Vacinas registradas: '+list7(line.split(': ')[1].replace(/\.$/,''))+'.';
  if(block==='Allergies')return list7(line);
  if(block==='Medications')return line.split('; ').map(pt).join('; ');
  if(block==='Social History')return line.split(/\. +/).map(s=>{
   const x=s.replace(/^Patient /,'').replace(/\.$/,'');
   return socials[x]||x.replace(/^currently has (.*)$/,(_,y)=>'Cobertura: '+(y==='NO INSURANCE'?'sem seguro':y==='Dual Eligible'?'elegibilidade dupla':y)).replace(/^quit smoking at age (\d+)$/,'Parou de fumar aos $1 anos');
  }).join('. ')+'.';
  if(block==='History of Present Illness'){
   const [intro,dx]=line.split(' Patient has a history of ');
   let str=intro.replace(/^(.+?) is (?:a|an) (newborn|\d+ (?:year|month)-old) (nonhispanic|hispanic) (.+) (male|female)\.$/i,(_,who,age,eth,race,sex)=>{
    const ancestry=({'white':'branca','black':'preta','asian':'asiática','hawaiian':'havaiana','native hawaiian':'havaiana nativa'})[race]||race;
    return who+' · '+(sex==='male'?'sexo masculino':'sexo feminino')+' · '+age.replace('newborn','recém-nascido(a)').replace(/(\d+) year-old/,(_,x)=>x+(x==='1'?' ano':' anos')).replace(/(\d+) month-old/,(_,x)=>x+(x==='1'?' mês':' meses'))+' · origem '+(eth==='nonhispanic'?'não hispânica':'hispânica')+' · classificação de raça na fonte: '+ancestry+'.';
   });
   return str+(dx?'\nAntecedentes: '+list7(dx.replace(/\.$/,''))+'.':'');
  }
  return pt(line);
 }).join('\n').replace(/\n{3,}/g,'\n\n').trim();
}

const words={
START:'Início',STOP:'Término',DATE:'Data',CODE:'Código',DESCRIPTION:'Descrição',TYPE:'Tipo',CATEGORY:'Categoria',DESCRIPTION1:'Primeira reação',DESCRIPTION2:'Segunda reação',SEVERITY1:'Gravidade da primeira reação',SEVERITY2:'Gravidade da segunda reação',REASONDESCRIPTION:'Motivo',BODYSITE_DESCRIPTION:'Região',MODALITY_DESCRIPTION:'Modalidade',SOP_DESCRIPTION:'Tipo de imagem',QUANTITY:'Quantidade',DISPENSES:'Dispensações na fonte',VALUE:'Resultado',UNITS:'Unidade',ENCOUNTERCLASS:'Tipo de atendimento',BASE_COST:'Custo básico',TOTALCOST:'Custo total',PAYER_COVERAGE:'Cobertura',BASE_ENCOUNTER_COST:'Custo básico do atendimento',TOTAL_CLAIM_COST:'Custo total solicitado',BIRTHDATE:'Nascimento',DEATHDATE:'Óbito',FIRST:'Nome',MIDDLE:'Segundo nome',LAST:'Sobrenome',MAIDEN:'Sobrenome anterior',MARITAL:'Estado civil',RACE:'Raça',ETHNICITY:'Etnia',GENDER:'Sexo',BIRTHPLACE:'Naturalidade',ADDRESS:'Endereço',CITY:'Cidade',STATE:'Estado',COUNTY:'Condado',ZIP:'Código postal',HEALTHCARE_EXPENSES:'Despesas em saúde',HEALTHCARE_COVERAGE:'Cobertura de saúde',INCOME:'Renda',NAME:'Nome',SPECIALITY:'Especialidade',START_DATE:'Início',END_DATE:'Término',OWNER_NAME:'Titular',PLAN_OWNERSHIP:'Vínculo',SERVICEDATE:'Data do serviço',CURRENTILLNESSDATE:'Data da doença atual',STATUS1:'Situação 1',STATUS2:'Situação 2',STATUSP:'Situação do paciente',LASTBILLEDDATE1:'Última cobrança 1',LASTBILLEDDATE2:'Última cobrança 2',LASTBILLEDDATEP:'Última cobrança do paciente',FROMDATE:'De',TODATE:'Até',AMOUNT:'Valor',METHOD:'Método',NOTES:'Descrição',LINENOTE:'Anotação',UNITAMOUNT:'Valor unitário',PAYMENTS:'Pagamentos',OUTSTANDING:'Saldo em aberto',ADJUSTMENTS:'Ajustes',TRANSFERS:'Transferências',OWNERSHIP:'Titularidade',STATE_HEADQUARTERED:'Estado da sede',REVENUE:'Receita',UTILIZATION:'Utilização',ENCOUNTERS:'Atendimentos',PROCEDURES:'Procedimentos',AMOUNT_COVERED:'Valor coberto',AMOUNT_UNCOVERED:'Valor sem cobertura'
};
const enums={final:'Final',completed:'Concluído',finished:'Finalizado',superseded:'Substituído',active:'Ativo na fonte',inactive:'Inativo na fonte',available:'Disponível',generated:'Gerado','in-progress':'Em andamento',current:'Atual',severe:'Grave',mild:'Leve',moderate:'Moderado',male:'Masculino',female:'Feminino',nonhispanic:'Não hispânica',hispanic:'Hispânica',black:'Preta',hawaiian:'Havaiana',ambulatory:'Ambulatorial',wellness:'Rotina',urgentcare:'Urgência',emergency:'Emergência',outpatient:'Ambulatorial',inpatient:'Internação',virtual:'Remoto',home:'Domiciliar',charge:'Cobrança',payment:'Pagamento',adjustment:'Ajuste',transferin:'Transferência recebida',transferout:'Transferência enviada',closed:'Encerrado',open:'Em aberto',self:'Próprio',parent:'Responsável',spouse:'Cônjuge',private:'Privada',government:'Governo',no_insurance:'Sem seguro',order:'Solicitação',plan:'Plano',confirmed:'Confirmado',resolved:'Resolvido',refuted:'Refutado',recurrence:'Recorrência'};
function describe(s){
 const v=String(s??'');
 if(/^\d{4}-\d\d-\d\d(?:T|$)/.test(v))return localDate(v,true);
 if(/^-?\d+\.\d+$/.test(v))return v.replace('.',',');
 return Object.hasOwn(enums,v.toLowerCase())?enums[v.toLowerCase()]:pt(v);
}
const value=(q)=>q?[q.comparator,describe(q.value),q.unit||q.code].filter(Boolean).join(' '):'';
const concept=c=>typeof c==='string'?pt(c):pt(c?.coding?.[0]?.display||c?.text||c?.display||c?.coding?.[0]?.code);
export const testValue=r=>value(r.valueQuantity)||concept(r.valueCodeableConcept)||describe(r.valueString??r.valueBoolean??r.valueInteger??'')||concept(r.dataAbsentReason);
export const csvDate=o=>time7(o.DATE||o.START||o.SERVICEDATE||o.FROMDATE||o.START_DATE||o.BIRTHDATE);
export const resourceDate=r=>time7(r.effectiveDateTime||r.authoredOn||r.date||r.onsetDateTime||r.period?.start||r.performedPeriod?.start||r.performedDateTime||r.occurrenceDateTime||r.occurrencePeriod?.start||r.recordedDate||r.started||r.created||r.recorded||r.billablePeriod?.start||r.birthDate||r.issued);
function detailsHtml(items){
 return '<dl class="human-facts">'+items.filter(([k,x])=>x!==''&&x!=null).map(([k,x])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(x)+'</dd></div>').join('')+'</dl>';
}

function csvView(obj,title){
 const items=Object.entries(obj).filter(([k,v])=>words[k]&&v).map(([k,v])=>{
  if(k==='GENDER')v=({F:'Feminino',M:'Masculino'})[v]||v;
  if(k==='MARITAL')v=({S:'Solteiro(a)',M:'Casado(a)'})[v]||v;
  return [words[k],describe(v)];
 });
 const heading=pt(obj.DESCRIPTION||obj.MODALITY_DESCRIPTION||obj.NOTES||obj.NAME)||describe(obj.TYPE)||title;
 return {heading,result:obj.VALUE?[describe(obj.VALUE),obj.UNITS].filter(Boolean).join(' '):'',items,when:csvDate(obj)};
}
export function readable(r,category,refs,isCSV=false){
 if(isCSV)return csvView(r,category);
 const what=concept(r.medicationCodeableConcept||r.code||r.vaccineCode||r.type||r.category?.[0]||r.itemCodeableConcept||r.suppliedItem?.itemCodeableConcept)||pt(r.deviceName?.[0]?.name)||category;
 const when=resourceDate(r);
 const items=[['Data do registro',localDate(when,true)],['Término',localDate(r.abatementDateTime||r.period?.end||r.performedPeriod?.end||r.occurrencePeriod?.end||r.billablePeriod?.end,true)],['Situação',describe(r.status)||concept(r.clinicalStatus)],['Confirmação',concept(r.verificationStatus)],['Tipo',concept(r.type)],['Categoria',concept(r.category?.[0])],['Descrição',what]];
 if(r.resourceType==='Patient'){
  items.push(['Sexo',describe(r.gender)],['Nascimento',localDate(r.birthDate)],['Estado civil',describe(r.maritalStatus?.coding?.[0]?.display)],['Localidade',[r.address?.[0]?.city,r.address?.[0]?.state].filter(Boolean).join(', ')]);
 }
 if(r.resourceType==='MedicationRequest')items.push(['Prescrição',localDate(r.authoredOn,true)]);
 for(const code of [...r.reasonCode||[],...r.reasonReference||[],...r.addresses||[]])items.push(['Motivo',concept(code)]);
 const result=testValue(r);
 if(result)items.push(['Resultado',result]);
 for(const c of r.component||[])items.push([concept(c.code),testValue(c)]);
 for(const d of [...r.dosageInstruction||[],...r.dosage?[r.dosage]:[]]){
  const rep=d.timing?.repeat||{};
  const unit=({d:'dia',h:'hora',wk:'semana',mo:'mês',min:'minuto',a:'ano'})[rep.periodUnit]||rep.periodUnit;
  let timing=rep.frequency&&rep.period?`${rep.frequency} vez(es) a cada ${rep.period} ${unit||''}`:'';
  if(rep.period>1&&unit)timing+=unit==='mês'?'es':'s';
  items.push(['Instrução registrada',pt(d.text)],['Frequência registrada',timing],['Via',concept(d.route)],['Quantidade registrada',value(d.dose)]);
  for(const q of d.doseAndRate||[])items.push(['Quantidade registrada',value(q.doseQuantity)]);
  if(d.asNeededBoolean!=null)items.push(['Conforme necessidade',d.asNeededBoolean?'Sim':'Não']);
 }
 for(const a of r.activity||[])items.push(['Atividade',concept(a.detail?.code)]);
 for(const a of r.reaction||[])items.push(['Reação',a.manifestation?.map(concept).join('; ')],['Gravidade',describe(a.severity)]);
 for(const s of r.series||[])items.push(['Modalidade',pt(s.modality?.display)],['Região',pt(s.bodySite?.display)]);
 for(const a of r.result||[]){
  const link=refs?.get(a.reference);
  items.push([link?.what||pt(a.display)||'Exame relacionado',link?.result||'Resultado não localizado no vínculo']);
 }
 return {heading:what,result,items,when};
}
export function facts(model,note) {
 return (note?'<h3>Nota clínica em português</h3><pre class="note-pt">'+esc(notePT(note))+'</pre>':'')+detailsHtml(model.items);
}
export function searchable(s){
 const x=normal(s);
 const keys=Object.entries(terms).filter(([k,v])=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(x)).map(([k])=>k);
 return keys.length&&keys.length<=100?new RegExp(keys.map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replaceAll(' ','[,\\s]+')).join('|'),'i'):null;
}
