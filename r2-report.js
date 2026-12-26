export const dims=['pertinence','complexity','representativeness','global_adequacy'];
export function report(d){
 const detail=[],summary=[];
 for(const c of d.cases){
  const votes=d.ratings.filter(r=>r.case_code===c.case_code&&r.is_complete);
  const n=votes.length,ok=votes.filter(r=>r.global_adequacy>=3).length,flags=votes.filter(r=>r.blocking_issue).length;
  const means=Object.fromEntries(dims.map(k=>['mean_'+k,n?votes.reduce((a,r)=>a+r[k],0)/n:null]));
  const row={round:'R2',release_id:d.release_id,...c,n_ratings:n,n_valid:ok,i_cvi_partial:n?ok/n:null,i_cvi:n===6?ok/6:null,...means,blocking_flags:flags,threshold_met:n===6?ok/6>=0.78:null,requires_clinical_review:flags>0};
  summary.push(row);
  for(const a of d.participants){
   const r=d.ratings.find(r=>r.slot===a.slot&&r.case_code===c.case_code);
   detail.push({...row,evaluator_label:'E'+a.slot,consent_version:a.accepted_at?d.consent_version:null,consented_at:a.accepted_at,status:r?.is_complete?'Concluído':r?'Rascunho':'Pendente',...Object.fromEntries([...dims,'blocking_issue','blocker_reason','justification','comment','is_complete','saved_at','completed_at','revision'].map(k=>[k,r?.[k]??null]))});
  }
 }
 const scvi=summary.length===85&&summary.every(c=>c.n_ratings===6)?summary.reduce((a,r)=>a+r.n_valid,0)/510:null;
 return {detail,summary,scvi};
}
export function csv(rows){
 const cols=Object.keys(rows[0]);
 function q(v){
  let s=typeof v==='number'?String(v).replace('.',','):String(v??'');
  if(typeof v==='string'&&/^[\s\x00-\x20]*[=+@-]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
 }
 return '\ufeff'+[cols,...rows.map(r=>cols.map(k=>r[k]))].map(row=>row.map(q).join(';')).join('\r\n')+'\r\n';
}
export function download(rows,suffix){
 const stamp=new Date().toISOString();
 const text=csv(rows.map(r=>({...r,exported_at:stamp})));
 const a=document.createElement('a');a.download='R2_'+suffix+'_'+stamp.slice(0,10)+'.csv';
 a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8;'}));
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
