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
 return t.split('\n\n').map((section,i)=>{
 const [title,...body]=section.split('\n'); return '<section class="chapter"><'+(i?'h3':'h2')+'>'+esc(title)+'</'+(i?'h3':'h2')+'><div>'+esc(body.join('\n'))+'</div></section>';
 }).join('');
}
