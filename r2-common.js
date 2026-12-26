import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/+esm";
import {CONFIG} from "./config.js";
export const $=id=>document.getElementById(id), view=$('view');
export const client=admin=>createClient(CONFIG.SUPABASE_URL,CONFIG.SUPABASE_ANON_KEY,{auth:admin?{detectSessionInUrl:true}:{storageKey:'corpus-r2-v1',detectSessionInUrl:false}});
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const time=s=>s?new Date(s).toLocaleString('pt-BR'):'';
export function note(s='',err=false){const n=$('status');n.textContent=s;n.className=err?'err':'';n.hidden=!s;}
export function failure(e){
 const m=e.message||'';
 const code=['STALE','FINAL','INVALID','NO_ACCESS','CONSENT','NOT_READY'].find(k=>m.includes(k));
 return ({STALE:'A ficha ou o estado da coleta mudou. Confira a versão salva antes de prosseguir.',FINAL:'A resposta já foi concluída. Atualize o painel.',INVALID:'Confira os campos do formulário.',NO_ACCESS:'Entre novamente com o acesso adequado.',CONSENT:'O termo de consentimento precisa ser conferido novamente.',NOT_READY:'Confira os seis cadastros, a versão do termo e o encerramento da R1.'})[code]||'Não foi possível confirmar a operação. Verifique a conexão e tente novamente.';
}
export const api=db=>async(op,p={})=>{
 const {data,error}=await db.rpc('r2_api',{op,p});if(error||!data)throw error||new Error();return data;
};
export function sheet(t){
 const sections=t.split('\n\n'), extra=sections.findIndex(s=>/^(Registros complementares|Additional records)\n/.test(s));
 return sections.map((section,i)=>{
 const [title,...body]=section.split('\n');
 const heading='<'+(i?'h3':'h2')+'>'+esc(title)+'</'+(i?'h3':'h2')+'>';
 const copy='<div>'+esc(body.join('\n'))+'</div>';
 if(extra>=0 && i>extra && i<sections.length-1){
  return '<details class="chapter extension" open><summary>'+esc(title)+'</summary>'+copy+'</details>';
 }
 const ctl=i===extra?'<button class="alt" type="button" data-group="collapse">Recolher detalhes</button>':'';
 const dest=i===extra?' id="extra-records"':i===sections.length-1?' id="task-clin"':'';
 const nav=i===0&&extra>=0?'<nav class="jump"><a href="#extra-records">Registros complementares ↓</a><a href="#task-clin">Tarefa clínica ↓</a></nav>':'';
 return '<section class="chapter"'+dest+'>'+heading+copy+ctl+nav+'</section>';
 }).join('');
}
document.addEventListener('click',ev=>{
 const btn=ev.target.closest('[data-group]');if(!btn)return;
 const expand=btn.dataset.group==='expand';
 btn.parentElement.parentElement.querySelectorAll('.extension').forEach(s=>s.open=expand);
 btn.textContent=expand?'Recolher detalhes':'Mostrar todos os detalhes';btn.dataset.group=expand?'collapse':'expand';
});
