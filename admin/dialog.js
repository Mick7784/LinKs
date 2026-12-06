"use strict";
// Boîtes de dialogue communes de l’administration : elles remplacent confirm(), alert() et prompt().
// Chaque appel renvoie une promesse ; les appels simultanés sont servis l’un après l’autre.
window.StudioDialog=(()=>{
 const titles={confirm:"Confirmation",alert:"Information",prompt:"Saisie requise"};
 const destructive=new Set(["Supprimer","Retirer","Quitter","Abandonner","Suspendre"]);
 const verbs=new Set([...destructive,"Archiver","Restaurer","Autoriser","Reprendre","Ouvrir","Remplacer","Désactiver","Créer","Enregistrer"]);
 let sequence=0,queue=Promise.resolve();
 function make(kind,message,options){
  const id="studio-dialog-"+(++sequence),first=String(message).split(/\s/)[0];
  const dialog=document.createElement("dialog");dialog.className="studio-dialog";dialog.dataset.studioDialog=kind;
  dialog.setAttribute("aria-labelledby",id+"-title");dialog.setAttribute("aria-describedby",id+"-message");
  const form=document.createElement("form");form.method="dialog";
  const title=document.createElement("h2");title.id=id+"-title";title.textContent=options.title||titles[kind];
  const text=document.createElement("p");text.id=id+"-message";text.className="studio-dialog-message";text.dataset.studioDialogMessage="";text.textContent=message;
  form.append(title,text);
  let input=null;
  if(kind==="prompt"){
   input=document.createElement("input");input.type="text";input.value=options.defaultValue||"";input.dataset.studioDialogInput="";input.setAttribute("aria-labelledby",id+"-message");form.append(input);
  }
  const actions=document.createElement("div");actions.className="dialog-actions";
  const danger=options.danger??(kind==="confirm"&&destructive.has(first));
  let cancel=null;
  if(kind!=="alert"){cancel=document.createElement("button");cancel.type="button";cancel.textContent=options.cancelLabel||"Annuler";cancel.dataset.studioDialogCancel="";actions.append(cancel)}
  const accept=document.createElement("button");accept.type="submit";accept.className=danger?"primary danger":"primary";accept.dataset.studioDialogAccept="";
  accept.textContent=options.confirmLabel||(kind==="alert"?"Fermer":kind==="prompt"?"Valider":verbs.has(first)?first:"Confirmer");
  actions.append(accept);form.append(actions);dialog.append(form);
  return {dialog,input,cancel,accept,danger};
 }
 function ask(kind,message,options={}){
  const run=()=>new Promise(resolve=>{
   const opener=document.activeElement,{dialog,input,cancel,accept,danger}=make(kind,message,options);
   let accepted=false;
   accept.addEventListener("click",()=>{accepted=true});
   cancel?.addEventListener("click",()=>dialog.close());
   dialog.addEventListener("close",()=>{
    const value=input?.value;dialog.remove();
    if(opener?.isConnected&&typeof opener.focus==="function")opener.focus({preventScroll:true});
    if(kind==="alert")resolve();else if(kind==="confirm")resolve(accepted);else resolve(accepted?value:null);
   });
   document.body.append(dialog);dialog.showModal();
   (input||(danger&&cancel)||accept).focus();input?.select();
  });
  const next=queue.then(run);queue=next.catch(()=>{});return next;
 }
 return {
  confirm:(message,options)=>ask("confirm",message,options),
  alert:(message,options)=>ask("alert",message,options),
  prompt:(message,defaultValue="",options={})=>ask("prompt",message,{...options,defaultValue})
 };
})();
