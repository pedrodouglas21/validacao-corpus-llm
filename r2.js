import {clinical} from './reading.js?v=7';
import {sourceIndex,addSource} from './source-r2.js?v=7';
import {$,client,view,esc,note,api,sheet,failure,time} from './r2-common.js?v=2';
const db=client(false),rpc=api(db);
const questions=[["pertinence","1. Pertinência farmacoterapêutica","O caso contém conteúdo relevante para avaliação farmacoterapêutica?",["Não pertinente","Pouco pertinente","Pertinente","Muito pertinente"]],["complexity","2. Complexidade decisória","O caso exige integração clínica suficiente para avaliar raciocínio, e não apenas recuperação factual?",["Muito baixa","Baixa","Moderada","Alta"]],["representativeness","3. Representatividade clínica","O cenário é clinicamente plausível e representa uma situação farmacoterapêutica relevante?",["Não representativo","Pouco representativo","Representativo","Muito representativo"]],["global_adequacy","4. Adequação global do caso","Considerando coerência, suficiência informacional e relevância, o caso é adequado para compor o corpus?",["Inadequado","Pouco adequado","Adequado","Muito adequado"]]];
let list=[],current=null,dirty=false,busy=false;
const promptLeave=()=>!dirty||confirm("Há alterações não salvas. Descartar essas alterações?");
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true;}});
async function run(fn){
 if(busy)return;busy=true;view.inert=true;note('Aguarde…');
 try{await fn();}catch(e){note(failure(e),true);if(!view.innerHTML)view.innerHTML='<a href="./">Tentar novamente</a>';}
 finally{view.inert=false;busy=false;}
}
function closed(){
 note('');current=null;list=[];view.innerHTML='<article class="intro"><small>Validação de conteúdo</small><h1>A segunda rodada está fechada.</h1><p>O acesso aos 85 casos será liberado pela equipe da pesquisa. A primeira rodada foi encerrada.</p><a class="btn" href="./">Verificar novamente</a></article>';
}
function login(meta){
 current=null;list=[];note('');
 view.innerHTML=`<article class="intro"><small>Segunda rodada</small><h1>Reapreciação dos casos clínicos</h1><p>Use o código e os dados informados na primeira rodada. Cada ficha começa com uma história clínica. Você pode pesquisar exames, medicamentos e notas no prontuário integral em português. Você poderá salvar rascunhos e continuar depois.</p>
 <form id="entry"><label>Código individual<input type="password" name="code" required maxlength="80" autocomplete="off"></label>
 <label>Área profissional<select name="area" required><option value="">Selecione</option><option>Farmácia clínica / atenção farmacêutica</option><option>Farmacologia / farmacoterapia</option><option>Clínica médica</option><option>Segurança do paciente</option><option>Outra área da saúde</option></select></label>
 <label>Titulação mais alta<select name="degree" required><option value="">Selecione</option><option>Graduação</option><option>Especialização / residência</option><option>Mestrado</option><option>Doutorado</option><option>Pós-doutorado</option></select></label>
 <label>Tempo de experiência na área (anos)<input type="number" name="years" min="0" max="80" required></label>
 <label class="inline"><input type="checkbox" name="consent" required><span>Declaro que li o <a href="./tcle.html?v=20260920-3" target="_blank" rel="noopener">Termo de Consentimento Livre e Esclarecido (TCLE)</a>, tive oportunidade de esclarecer dúvidas e aceito participar voluntariamente desta etapa de validação.</span></label>
 <button>Entrar na segunda rodada</button></form></article>`;
 $('entry').onsubmit=e=>{
 e.preventDefault();const p=Object.fromEntries(new FormData(e.target));
 run(async()=>{
 if(!(await db.auth.getSession()).data.session){const {error}=await db.auth.signInAnonymously();if(error)throw error;}
 const data=await rpc('join',{...p,reader:'clinica-7',consent:true,consent_version:meta.consent_version});
 if(data.state==='denied')return note('Não foi possível confirmar os dados. Confira o código e os dados usados na primeira rodada.',true);
 if(data.state==='limited')return note('Aguarde dez minutos antes de tentar novamente.',true);
 await enter(data);
 });
 };
}
function progress(){return list.filter(v=>v.status==='done').length;}
const labels={done:'Concluído',draft:'Rascunho',pending:'Pendente'};
async function enter(data){
 if(data.state==='closed')return closed();
 if(data.state==='guest')return login(data);
 if(data.state!=='ready'||data.cases?.length!==85)throw new Error();
 list=data.cases;
 const go=list.find(r=>r.status==='draft')||list.find(r=>r.status==='pending');
 if(!go)return overview();await open(go.case_code);
}
function overview(){
 note('');current=null;const n=progress();
 view.innerHTML=`<article><div class="bar"><small>Segunda rodada</small><button id="exit" class="alt">Sair</button></div>
 <h1>${n===85?'Avaliação concluída. Obrigado!':n+' de 85 casos concluídos'}</h1>
 <p>${n===85?'As 85 respostas foram registradas.':'Selecione uma ficha para continuar de onde parou.'}</p>
 <div class="tiles">${list.map(r=>'<button class="alt '+r.status+'" data-id="'+r.case_code+'">'+esc(r.case_code)+'<small>'+labels[r.status]+'</small></button>').join('')}</div></article>`;
 view.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>run(()=>open(b.dataset.id)));
 $('exit').onclick=exit;window.scrollTo(0,0);
}
function exit(){
 if(!promptLeave())return;
 run(async()=>{const {error}=await db.auth.signOut({scope:'local'});if(error)throw error;dirty=false;location.reload();});
}
function radio(name,value,label){
 return '<label class="choice"><input type="radio" name="'+name+'" value="'+value+'"><span>'+label+'</span></label>';
}
function form(r){
 return `<form id="answer"><fieldset id="items"><h2>Seu parecer</h2>
 ${questions.map(([id,label,hint,options])=>'<fieldset><legend>'+label+'</legend><p>'+hint+'</p><div class="scale">'+options.map((l,i)=>radio(id,i+1,'<b>'+(i+1)+'</b>'+l)).join('')+'</div></fieldset>').join('')}
 <fieldset><legend>Existe incoerência ou ausência de informação que impeça uma decisão farmacoterapêutica razoável?</legend>
 <div class="scale two">${radio('blocking_issue','true','Sim')}${radio('blocking_issue','false','Não')}</div>
 <div id="reason"><label>Motivo do impedimento<select name="blocker_reason"><option value="">Selecione</option><option>Inconsistência clínica ou laboratorial</option><option>Informação essencial ausente</option><option>Dado sintético implausível</option><option>Não há decisão farmacoterapêutica suficientemente definida</option><option>Outro</option></select></label>
 <label>Justifique o impedimento<textarea name="justification" rows="4" maxlength="6000"></textarea></label></div></fieldset>
 <label>Comentário opcional<textarea name="comment" rows="3" maxlength="6000"></textarea></label>
 </fieldset><p id="saving">${r.saved_at?labels[r.is_complete?'done':'draft']+' · '+time(r.saved_at):''}</p>
 <div class="bar" id="actions"><button class="alt" id="draft" type="button">Salvar rascunho</button><button>Concluir caso</button></div>
 <button type="button" id="next" hidden>Continuar</button></form>`;
}
function bind(r){
 const f=$('answer'),field=n=>f.elements.namedItem(n);
 for(const n of [...questions.map(q=>q[0]),'blocking_issue','blocker_reason','justification','comment'])if(r[n]!=null)field(n).value=String(r[n]);
 const reason=()=>{$('reason').hidden=field('blocking_issue').value!=='true';};
 reason();f.oninput=()=>{dirty=true;reason();$('saving').textContent='Alterações ainda não salvas.';};
 f.onchange=reason;
 $('items').disabled=!!r.is_complete;$('actions').hidden=!!r.is_complete;$('next').hidden=!r.is_complete;
 $('draft').onclick=()=>save(false);f.onsubmit=e=>{e.preventDefault();save(true);};
 $('next').onclick=forward;
}
function forward(){
 const i=list.findIndex(r=>r.case_code===current.case_code);
 const n=list.slice(i+1).concat(list.slice(0,i)).find(r=>r.status!=='done');if(!n)return overview();
 run(()=>open(n.case_code));
}
async function open(code){
 const val=await rpc('read',{case_code:code,reader:'clinica-7'});
 if(val.state==='closed')return closed();
 if(val.state==='guest')return login(val);
 if(val.case_code!==code||!val.pt)throw new Error();
 if(globalThis.crypto?.subtle){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(val.pt));
 if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!==val.pt_sha)throw new Error();
 }
 const manifest=await sourceIndex(val);
 current=val;dirty=false;note('');
 const r=val.rating||{};
 list.find(a=>a.case_code===code).status=r.is_complete?'done':r.revision?'draft':'pending';
 view.innerHTML=`<div class="bar toolbar"><button id="all" class="alt">Todos os casos</button><div><b id="count">${progress()} / 85 concluídos</b><progress max="85" value="${progress()}"></progress></div><a href="#answer">Ir ao parecer ↓</a><button id="exit" class="alt">Sair</button></div>
 <div class="work"><article id="clinical">${clinical(val.pt)}</article><aside><small>${esc(code)}</small>${form(r)}</aside></div>`;
 addSource($('clinical'),val,manifest,rpc);
 $('all').onclick=()=>{if(promptLeave()){dirty=false;overview();}};$('exit').onclick=exit;bind(r);window.scrollTo(0,0);
}
function save(finish){
 if(busy||current.rating?.is_complete)return;
 const f=$('answer'),p=Object.fromEntries(new FormData(f));
 for(const [k] of questions)p[k]=p[k]?Number(p[k]):null;
 p.blocking_issue=p.blocking_issue==null?null:p.blocking_issue==='true';
 p.blocker_reason=(p.blocking_issue&&p.blocker_reason)||null;
 p.justification=(p.blocking_issue&&p.justification?.trim())||null;
 p.comment=p.comment?.trim()||null;
 if(finish){
 if(questions.some(([k])=>p[k]===null)||p.blocking_issue===null)return note('Responda aos quatro itens e indique se há impedimento.',true);
 if(p.blocking_issue&&(!p.blocker_reason||!p.justification))return note('Selecione o motivo e escreva a justificativa do impedimento.',true);
 if(!confirm('Concluir '+current.case_code+'? Depois de enviar, você poderá consultar o parecer, mas não editá-lo.'))return;
 }
 run(async()=>{
 const {release_id,pt_sha,case_code,version}=current;
 const d=await rpc('save',{...p,case_code,pt_sha,source_sha:current.source_sha,release_id,version,revision:current.rating?.revision||0,is_complete:finish});
 if(d.state!=='saved')return note('A sessão ou a coleta foi interrompida. A resposta não foi salva. Mantenha a aba aberta e contate a equipe.',true);
 current.rating={...p,...d};dirty=false;
 list.find(a=>a.case_code===case_code).status=finish?'done':'draft';
 $('count').textContent=progress()+' / 85 concluídos';view.querySelector('progress').value=progress();
 $('saving').textContent=(finish?'Parecer concluído':'Rascunho salvo')+' · '+time(d.saved_at);
 note(finish?'Parecer salvo.':'Rascunho salvo.');
 if(finish){$('items').disabled=true;$('actions').hidden=true;$('next').hidden=false;$('next').textContent=progress()===85?'Ver conclusão':'Próximo caso';}
 });
}
run(async()=>{
 const {data,error}=await db.rpc('r2_status');if(error||!data)throw error||new Error();
 if(!data.enabled)return closed();
 if(!window.DecompressionStream||!globalThis.crypto?.subtle){note('Para abrir o prontuário integral, atualize seu navegador ou use outro dispositivo antes de entrar.',true);return;}
 if((await db.auth.getSession()).data.session)return enter(await rpc('session'));
 login(data);
});
