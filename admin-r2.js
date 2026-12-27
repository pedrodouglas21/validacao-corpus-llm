import {clinical} from './reading.js?v=7';
import {sourceIndex,addSource} from './source-r2.js?v=7';
import {$,client,view,esc,note,api,sheet,failure,time} from './r2-common.js?v=2';
import {download,report} from './r2-report.js?v=2';
const db=client(true),rpc=api(db);
async function load(){
 note('Conferindo acesso…');
 try{
 if(!(await db.auth.getSession()).data.session||!(await db.rpc('is_admin')).data){
 note('');view.innerHTML='<article class="intro"><h1>Administração da segunda rodada</h1><p>Acesse a administração com o mesmo e-mail da primeira rodada. Depois, escolha “Rodada 2”.</p><a class="btn" href="./admin.html">Entrar pela administração</a></article>';return;
 }
 const d=await rpc('admin');
 if(d.cases?.length!==85||d.participants?.length!==6)throw new Error('NOT_READY');
 const {detail,summary,scvi}=report(d);
 const n=d.ratings.filter(r=>r.is_complete).length;
 const number=v=>v==null?'—':v.toFixed(3).replace('.',',');
 note('');
 view.innerHTML=`<article><div class="bar"><small>${esc(d.release_id)}</small><button id="refresh" class="alt">Atualizar</button><a href="./">Ver entrada do especialista ↗</a></div>
 <h1>Coleta ${d.enabled?'aberta':'fechada'}</h1><div class="bar">
 <button id="toggle">${d.enabled?'Pausar coleta':'Abrir coleta'}</button>
 <button id="detail" class="alt">CSV · Pareceres</button><button id="summary" class="alt">CSV · Casos</button></div>
 <div class="stats">${[[n+' / 510','Pareceres completos'],[summary.filter(r=>r.n_ratings===6).length+' / 85','Casos com seis pareceres'],[summary.filter(r=>r.requires_clinical_review).length,'Casos com impedimento'],[number(scvi),'S-CVI/Ave · 85 casos']].map(([v,l])=>'<div><b>'+v+'</b>'+l+'</div>').join('')}</div>
 <p>O CSV de pareceres contém os 510 pares previstos, com situação, notas, motivo, justificativa e comentário. Os cálculos excluem rascunhos. O S-CVI/Ave do conjunto final de 80 casos dependerá da seleção após a revisão clínica.</p>
 </article><article><h2>Participação</h2><div class="table"><table><thead><tr><th>Painel</th><th>Aceite da R2</th><th>Concluídos</th><th>Rascunhos</th></tr></thead><tbody>
 ${d.participants.map(a=>{const v=d.ratings.filter(r=>r.slot===a.slot);return '<tr><td>E'+a.slot+(a.active?'':' · Inativo')+'</td><td>'+(time(a.accepted_at)||'Pendente')+'</td><td>'+v.filter(r=>r.is_complete).length+' / 85</td><td>'+v.filter(r=>!r.is_complete).length+'</td></tr>';}).join('')}</tbody></table></div></article>
 <article><h2>Conferência dos casos</h2><p>Abra o código para conferir a ficha e os pareceres. O I-CVI mínimo é 0,78, aplicado antes do arredondamento. Todo impedimento exige revisão documentada.</p>
 <div class="table"><table><thead><tr><th>Caso</th><th>Concluídos</th><th>Favoráveis</th><th>I-CVI parcial</th><th>I-CVI</th><th>Impedimentos</th><th>Limiar</th></tr></thead><tbody>
 ${summary.map(r=>'<tr><td><button class="alt" data-id="'+r.case_code+'">'+r.case_code+'</button></td><td>'+r.n_ratings+' / 6</td><td>'+r.n_valid+'</td><td>'+number(r.i_cvi_partial)+'</td><td>'+number(r.i_cvi)+'</td><td class="'+(r.blocking_flags?'warn':'')+'">'+r.blocking_flags+'</td><td>'+(r.threshold_met==null?'Pendente':r.threshold_met?'Atingido':'Abaixo')+'</td></tr>').join('')}</tbody></table></div></article>
 <dialog id="preview"><div class="bar"><button id="back">Fechar</button><button id="lang" class="alt">English</button></div><div id="text"></div><h2>Pareceres completos</h2><div id="votes"></div></dialog>`;
 $('detail').onclick=()=>download(detail,'pareceres');$('summary').onclick=()=>download(summary.map(r=>({...r,s_cvi_ave_85:scvi})),'casos');
 $('refresh').onclick=load;
 $('toggle').onclick=async()=>{
 if(!confirm(d.enabled?'Pausar a coleta dos seis especialistas?':'Liberar as 85 fichas para os seis especialistas? Os convites não são enviados pelo painel.'))return;
 $('toggle').disabled=true;
 try{await rpc('toggle',{enabled:!d.enabled,version:d.version});await load();}catch(e){note(failure(e),true);$('toggle').disabled=false;}
 };
 $('back').onclick=()=>$('preview').close();
 view.querySelectorAll('[data-id]').forEach(b=>b.onclick=async()=>{
 try{
 const c=await rpc('preview',{case_code:b.dataset.id});let en=false;
 const manifest=await sourceIndex(c);
 const display=()=>{$('text').innerHTML=(en?sheet(c.en):clinical(c.pt));addSource($('text'),c,manifest,rpc);$('lang').textContent=en?'Português':'English';};
 $('lang').onclick=()=>{en=!en;display();};display();
 $('votes').innerHTML=detail.filter(r=>r.case_code===c.case_code&&r.is_complete).map(r=>'<section class="chapter"><b>'+r.evaluator_label+' · '+[r.pertinence,r.complexity,r.representativeness,r.global_adequacy].join(' / ')+'</b><div>'+esc([r.blocker_reason||'Sem impedimento',r.justification,r.comment].filter(Boolean).join('\n'))+'</div></section>').join('')||'Ainda não há pareceres concluídos.';
 $('preview').showModal();$('preview').scrollTop=0;
 }catch(e){note(failure(e),true);}
 });
 }catch(e){note(failure(e),true);view.innerHTML='<a href="./admin-r2.html">Recarregar</a>';}
}
db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')location.replace('./admin.html');});
load();
