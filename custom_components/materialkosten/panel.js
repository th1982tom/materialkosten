// Module scope prevents global class redeclarations. Never reuse the legacy
// element: browsers cannot replace a custom element once it is registered.
const panelElement = new URL(import.meta.url).searchParams.get("element")
  || "materialkosten-panel-v0-7-20";
class MaterialkostenPanel extends HTMLElement {
  set hass(hass){
    this._hass=hass;
    if(JSON.stringify(this.attrs())!==this._renderedAttributes)this.render();
  }
  setConfig(c){this.config=c||{};this.render()}
  esc(v){return String(v??"").replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
  attrs(){return this._hass.states["sensor.materialkosten_projekte"]?.attributes||{}}
  async call(s,d){await this._hass.callService("materialkosten",s,d)}
  dialog(title,body,submit){
    this.close();
    const d=document.createElement("div"); d.className="overlay";
    d.innerHTML=`<div class="dialog"><h2>${this.esc(title)}</h2><form>${body}<div class="buttons"><button type="button" class="cancel">Abbrechen</button><button class="primary">Speichern</button></div></form></div>`;
    this.appendChild(d);this._dialog=d;
    d.querySelector(".cancel").onclick=()=>this.close();
    let saving=false;
    d.querySelector("form").onsubmit=async e=>{
      e.preventDefault();if(saving)return;
      const button=d.querySelector(".primary");
      saving=true;button.disabled=true;
      try{if(await submit(new FormData(e.target))!==false)this.close()}
      catch(err){
        let message=d.querySelector(".save-error");
        if(!message){message=document.createElement("p");message.className="save-error";message.setAttribute("role","alert");d.querySelector("form").appendChild(message)}
        message.textContent=`Speichern fehlgeschlagen: ${err.message||err}`;
      }finally{saving=false;button.disabled=false}
    }
  }
  close(){if(this._dialog)this._dialog.remove();this._dialog=null;this.render()}

  project(){
    this.dialog("Neuer Auftrag",`
      <div class="sub">Die Auftragsnummer wird beim Speichern automatisch vergeben.</div>
      <label>Projektname<input name="name" required autofocus></label>
      <label>Kunde<input name="customer"></label>
      <label>Status<select name="status"><option value="offen">Offen</option><option value="in_bearbeitung">In Bearbeitung</option><option value="abgeschlossen">Abgeschlossen</option></select></label>
      <label>Notiz<textarea name="note"></textarea></label>`,
      async f=>this.call("add_project",{name:f.get("name"),customer:f.get("customer")||"",status:f.get("status"),note:f.get("note")||""}))
  }

  editProject(project){
    this.dialog("Auftrag bearbeiten",`
      <label>Auftragsnummer<input name="order" value="${this.esc(project.order_number||project.auftragsnummer||"")}"></label>
      <label>Auftragsname<input name="name" required value="${this.esc(project.name)}"></label>
      <label>Kunde<input name="customer" value="${this.esc(project.customer||"")}"></label>
      <label>Bereits bezahlt (€)<input name="paid" type="number" min="0" max="999999999999.99" step="0.01" value="${(Number(project.paid_cents||0)/100).toFixed(2)}"></label>
      <div class="sub">Bisher insgesamt erhaltener Betrag. Leer entspricht 0 €.</div>
      <label>Bezahlt am<input name="payment_date" type="date" value="${this.esc(project.payment_date||"")}"></label>
      <label>Zahlungsart<input name="payment_method" maxlength="200" placeholder="z. B. Bar, Überweisung, PayPal, Karte" value="${this.esc(project.payment_method||"")}"></label>
      <div class="sub">Optionale Angaben zum bereits bezahlten Betrag.</div>
      <label>Notiz / zusätzlicher Text<textarea name="note" rows="5">${this.esc(project.note||"")}</textarea></label>`,
      async f=>this.call("update_project",{
        project_id:project.id,order_number:f.get("order")||"",name:f.get("name"),
        customer:f.get("customer")||"",note:f.get("note")||"",paid_amount:f.get("paid")||"0",
        payment_date:f.get("payment_date")||"",payment_method:f.get("payment_method")||""
      }));
  }

  material(){
    this.dialog("Material anlegen",`
      <label>Material<input name="name" required autofocus placeholder="NYM-J 3×1,5"></label>
      <div class="grid"><label>Einheit<input name="unit" value="Stk." required></label><label>Standardpreis (€)<input name="price" type="number" step="0.01" min="0" value="0"></label></div>`,
      async f=>this.call("add_material",{name:f.get("name"),unit:f.get("unit"),unit_price:Number(f.get("price"))}))
  }

  addMaterial(project){
    const mats=this.attrs().materialien||[];
    const opts=mats.map(m=>`<option value="${this.esc(m.id)}">${this.esc(m.name)} – ${Number(m.unit_price).toFixed(2)} €/${this.esc(m.unit)}</option>`).join("");
    this.dialog("Material erfassen",`
      <label>Material auswählen<select name="material"><option value="" selected>Freie Eingabe / neues Material</option>${opts}</select></label>
      <div class="free-material">
        <label>Materialname<input name="name" required placeholder="Material eingeben"></label>
        <label>Einheit<input name="unit" required value="Stk."></label>
        <label class="catalog-choice"><input name="save_to_catalog" type="checkbox" style="width:auto;margin-right:8px"> Auch in den Materialstamm übernehmen</label>
      </div>
      <div class="grid"><label>Menge<input name="qty" type="number" step="0.001" min="0.001" required value="1"></label><label>Einzelpreis (€, optional)<input name="price" type="number" step="0.01" min="0" placeholder="Ohne Preis: 0 €" value="0"></label></div>
      <label>Notiz<textarea name="note"></textarea></label>`,
      async f=>{
        const m=mats.find(x=>x.id===f.get("material"));
        return this.call("add_item",{
          project_id:project,material:m?m.name:String(f.get("name")||"").trim(),
          quantity:Number(f.get("qty")),unit:m?m.unit:String(f.get("unit")||"").trim(),
          unit_price:Number(f.get("price")),note:f.get("note")||"",
          save_to_catalog:!m && f.get("save_to_catalog")==="on"
        });
      });
    const sel=this._dialog.querySelector("[name=material]"),price=this._dialog.querySelector("[name=price]");
    const free=this._dialog.querySelector(".free-material");
    const name=this._dialog.querySelector("[name=name]"),unit=this._dialog.querySelector("[name=unit]");
    const save=this._dialog.querySelector("[name=save_to_catalog]");
    const upd=()=>{
      const m=mats.find(x=>x.id===sel.value);
      free.hidden=!!m;name.disabled=!!m;unit.disabled=!!m;save.disabled=!!m;
      price.value=m?Number(m.unit_price).toFixed(2):"0.00";
    };sel.onchange=upd;upd();
  }

  work(project){
    this.dialog("Arbeitszeit erfassen",`
      <div class="grid"><label>Datum<input name="date" type="date" value="${new Date().toISOString().slice(0,10)}"></label></div>
      <div class="grid"><label>Von<input name="start" type="time" required></label><label>Bis<input name="end" type="time" required></label></div><div class="sub">Bis vor Von bedeutet Folgetag. Die Dauer wird automatisch berechnet.</div><label>Tätigkeit<input name="description" required placeholder="Verkabelung"></label>
      <label>Stundensatz (€)<input name="rate" type="number" step="0.50" min="0" value="45"></label>`,
      async f=>this.call("add_work",{project_id:project,date:f.get("date"),description:f.get("description"),start_time:f.get("start"),end_time:f.get("end"),hourly_rate:Number(f.get("rate"))}))
  }

  editItem(item){
    if(!item)return;
    this.dialog("Materialposition bearbeiten",`
      <label>Materialname<input name="material" required value="${this.esc(item.material)}"></label>
      <div class="grid"><label>Menge<input name="quantity" type="number" step="any" min="0.001" required value="${this.esc(item.quantity)}"></label><label>Einheit<input name="unit" required value="${this.esc(item.unit)}"></label></div>
      <label>Einzelpreis (€, optional)<input name="price" type="number" step="any" min="0" placeholder="Ohne Preis: 0 €" value="${this.esc(item.unit_price??0)}"></label>
      <label>Notiz<textarea name="note" rows="3">${this.esc(item.note||"")}</textarea></label>`,
      async f=>this.call("update_item",{
        item_id:item.id,material:f.get("material"),quantity:Number(f.get("quantity")),
        unit:f.get("unit"),unit_price:Number(f.get("price")),note:f.get("note")||""
      }));
  }

  editWork(work){
    if(!work)return;
    this.dialog("Arbeitszeit bearbeiten",`
      ${!work.start_time?`<div class="sub">Bisher: ${this.esc(work.hours)} Stunden. Uhrzeiten wurden nicht gespeichert. Für eine Änderung bitte Von und Bis ergänzen.</div>`:""}
      <label>Datum<input name="date" type="date" value="${this.esc(work.date||"")}"></label>
      <label>Tätigkeit<input name="description" required value="${this.esc(work.description)}"></label>
      <div class="grid"><label>Von<input name="start" type="time" required value="${this.esc(work.start_time||"")}"></label><label>Bis<input name="end" type="time" required value="${this.esc(work.end_time||"")}"></label><label>Stundensatz (€)<input name="rate" type="number" step="any" min="0" required value="${this.esc(work.hourly_rate)}"></label></div>`,
      async f=>this.call("update_work",{
        work_id:work.id,date:f.get("date")||"",description:f.get("description"),
        start_time:f.get("start"),end_time:f.get("end"),hourly_rate:Number(f.get("rate"))
      }));
  }

  payment(project){
    const paid=Number(project.paid_cents||0);
    const balance=paid-Math.round(Number(project.kosten||0)*100);
    const euro=cents=>new Intl.NumberFormat("de-AT",{style:"currency",currency:"EUR"}).format(cents/100);
    return {paid:euro(paid),label:balance>0?"Guthaben":balance<0?"Offener Betrag":"Ausgeglichen",amount:euro(Math.abs(balance))};
  }

  bookingText(entry,material=false){
    if(entry.booked_at){
      const timestamp=new Date(entry.booked_at);
      if(Number.isFinite(timestamp.getTime())){
        const options={year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:this._hass?.config?.time_zone};
        return `Gebucht am: ${timestamp.toLocaleString("de-AT",options)}`;
      }
    }
    if(material && /^\d{4}-\d{2}-\d{2}$/.test(entry.date||"")){
      const [year,month,day]=entry.date.split("-");
      return `Gebucht am: ${day}.${month}.${year} (Uhrzeit nicht gespeichert)`;
    }
    return "Buchungszeitpunkt nicht gespeichert (älterer Eintrag)";
  }

  status(id,status){return this.call("update_project_status",{project_id:id,status})}
  dateText(value){
    const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value||"");
    return match?`${match[3]}.${match[2]}.${match[1]}`:"Nicht angegeben";
  }
  async downloadMaterials(project,button){
    if(button.disabled)return;
    button.disabled=true;button.textContent="PDF wird erstellt …";
    let url;
    try{
      const response=await this._hass.fetchWithAuth(`/api/materialkosten/projects/${encodeURIComponent(project.id)}/materials.pdf`);
      if(!response.ok)throw new Error(response.status===404?"Der Auftrag existiert nicht mehr.":"Die PDF konnte nicht erstellt werden.");
      const blob=await response.blob();
      url=URL.createObjectURL(blob);
      const link=document.createElement("a");
      link.href=url;
      const number=project.order_number||project.auftragsnummer||project.id;
      link.download=`Materialliste_${number}_${project.name||"Auftrag"}.pdf`.replace(/[<>:"/\\|?*\x00-\x1f]/g,"_");
      document.body.appendChild(link);link.click();link.remove();
    }catch(err){alert(`PDF-Download fehlgeschlagen: ${err.message||err}`)}
    finally{
      if(url)setTimeout(()=>URL.revokeObjectURL(url),60000);
      button.disabled=false;button.textContent="Materialliste als PDF";
    }
  }
  async remove(id,name){if(confirm(`Auftrag "${name}" wirklich löschen?`)){await this.call("remove_project",{project_id:id});this._selectedProject=null;this.render()}}
  async removeItem(id,name){
    if(confirm(`Materialposition "${name}" wirklich löschen?`)){
      await this.call("remove_item",{item_id:id});
    }
  }
  async removeWork(id,name){
    if(confirm(`Arbeitszeit "${name}" wirklich löschen?`)){
      await this.call("remove_work",{work_id:id});
    }
  }

  selectProject(id){this._selectedProject=id;this.render()}

  render(){
    if(!this._hass || this._dialog)return;
    // Never replace the native select while the user is interacting with it.
    // Relevant sensor updates are applied after focus leaves the control.
    if(this._statusEditing){this._statusPending=true;return}
    this._statusPending=false;
    this._renderedAttributes=JSON.stringify(this.attrs());
    const a=this.attrs(),ps=a.projekte||[];
    const selected=ps.find(p=>p.id===this._selectedProject);

    if(this._selectedProject && !selected)this._selectedProject=null;

    this.innerHTML=`<style>
      :host{display:block;padding:24px;box-sizing:border-box}.wrap{max-width:1100px;margin:auto}
      .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:24px}.title{font-size:28px;font-weight:600}.sub{color:var(--secondary-text-color);font-size:13px}
      .actions{display:flex;gap:8px;margin-bottom:20px}button{border:0;border-radius:8px;padding:10px 14px;background:var(--primary-color);color:white;cursor:pointer}button:disabled{opacity:.45;cursor:not-allowed}button.delete{background:var(--secondary-background-color);color:var(--primary-text-color)}button.back{background:var(--secondary-background-color);color:var(--primary-text-color)}
      .section{font-size:18px;font-weight:600;border-top:1px solid var(--divider-color);padding:20px 0 8px}.project{padding:16px 0;border-bottom:1px solid var(--divider-color);cursor:pointer}.project:hover{background:var(--secondary-background-color)}
      .prow{display:grid;grid-template-columns:1fr auto auto;gap:16px;align-items:center}.name{font-weight:600;font-size:17px}.cost{font-weight:600;text-align:right}.break{font-size:12px;color:var(--secondary-text-color);text-align:right}
      .detail-head{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;padding-bottom:18px;border-bottom:1px solid var(--divider-color)}.detail-meta{display:grid;grid-template-columns:repeat(2,minmax(150px,1fr));gap:10px 24px;margin-top:16px}.meta-label{font-size:12px;color:var(--secondary-text-color)}.meta-value{font-weight:500}
      .cards{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:18px}.card{padding:14px;border-radius:12px;background:var(--secondary-background-color)}
      .card-title{font-size:17px;font-weight:600;margin-bottom:8px}.row{display:flex;justify-content:space-between;gap:16px;padding:9px 0;border-top:1px solid var(--divider-color);align-items:center}.row:first-of-type{border-top:0}.row-main{min-width:0}.row-actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px;flex-shrink:0}.position-total{white-space:nowrap}.delete-position{background:transparent!important;color:var(--secondary-text-color)!important;padding:4px 7px!important;font-size:16px}.delete-position:hover{color:var(--error-color)!important;background:var(--secondary-background-color)!important}.empty{color:var(--secondary-text-color);padding:10px 0}
      .pactions{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}.summary{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:18px}.summary .card{background:var(--card-background-color);border:1px solid var(--divider-color)}
      select,input,textarea{box-sizing:border-box;width:100%;margin-top:5px;padding:10px;border:1px solid var(--divider-color);border-radius:8px;background:var(--secondary-background-color);color:var(--primary-text-color);font:inherit}label{display:block;margin:11px 0}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      .overlay{position:fixed;inset:0;background:#0008;display:flex;align-items:center;justify-content:center;z-index:10000}.dialog{background:var(--card-background-color);padding:22px;border-radius:14px;width:min(520px,calc(100vw - 32px));box-shadow:0 10px 40px #0008}.dialog{max-height:calc(100dvh - 48px);overflow-y:auto}.dialog h2{margin-top:0}.buttons{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}.cancel{background:var(--secondary-background-color);color:var(--primary-text-color)}
      @media(max-width:760px){.row{flex-wrap:wrap}.row-actions{width:100%;justify-content:flex-end}.edit-item,.edit-work{padding:7px 10px}.prow{grid-template-columns:1fr auto}.detail-meta,.cards,.summary{grid-template-columns:1fr}.cost{grid-column:1/-1;text-align:left}.break{text-align:left}.grid{grid-template-columns:1fr}}
    </style>`;

    if(selected){
      const locked=selected.status==="abgeschlossen", disabled=locked?"disabled":"";
      const items=selected.material_positionen||[];
      const works=selected.arbeitspositionen||[];
      const matTotal=Number(selected.material||0), workTotal=Number(selected.arbeitszeit||0), total=Number(selected.kosten||0);
      const payment=this.payment(selected);
      this.innerHTML+=`<div class="wrap">
        <div class="actions"><button class="back" id="back">← Aufträge</button></div>
        <div class="detail-head">
          <div>
            <div class="title">${this.esc(((selected.order_number||selected.auftragsnummer)?(selected.order_number||selected.auftragsnummer)+" – ":"")+selected.name)}</div>
            <div class="sub">${this.esc(selected.customer||"Kein Kunde")} · ${this.esc(selected.status||"offen")}</div>
            <div class="detail-meta">
              <div><div class="meta-label">Auftrag</div><div class="meta-value">${this.esc((selected.order_number||selected.auftragsnummer)||"–")}</div></div>
              <div><div class="meta-label">Kunde</div><div class="meta-value">${this.esc(selected.customer||"–")}</div></div>
              <div><div class="meta-label">Erstellt</div><div class="meta-value">${this.esc(selected.erstellt?new Date(selected.erstellt).toLocaleString("de-DE"):"–")}</div></div>
              <div><div class="meta-label">Abgeschlossen</div><div class="meta-value">${this.esc(selected.abgeschlossen?new Date(selected.abgeschlossen).toLocaleString("de-DE"):"–")}</div></div>
            </div>
          </div>
          <div style="min-width:180px"><label>Status<select class="detail-status" data-id="${selected.id}"><option value="offen" ${selected.status==="offen"?"selected":""}>Offen</option><option value="in_bearbeitung" ${selected.status==="in_bearbeitung"?"selected":""}>In Bearbeitung</option><option value="abgeschlossen" ${selected.status==="abgeschlossen"?"selected":""}>Abgeschlossen</option></select></label></div>
        </div>

        ${locked?`<p role="status">Dieser Auftrag ist abgeschlossen und gesperrt. Zum Bearbeiten zuerst den Status auf Offen oder In Bearbeitung ändern.</p>`:""}
        <div class="pactions">
          <button id="pdfmaterials" class="back">Materialliste als PDF</button>
          <button ${disabled} id="editproject" class="back">Auftrag bearbeiten</button><button ${disabled} id="addm">＋ Material</button><button ${disabled} id="addw">＋ Arbeit</button><button ${disabled} id="newmat" class="back">＋ Materialstamm</button><button ${disabled} id="delete" class="delete">Auftrag löschen</button>
        </div>

        <div class="summary">
          <div class="card"><div class="meta-label">Material</div><div class="meta-value">${matTotal.toFixed(2)} €</div></div>
          <div class="card"><div class="meta-label">Arbeitszeit</div><div class="meta-value">${workTotal.toFixed(2)} €</div></div>
          <div class="card"><div class="meta-label">Gesamt</div><div class="meta-value">${total.toFixed(2)} €</div></div>
          <div class="card"><div class="meta-label">Bereits bezahlt</div><div class="meta-value">${payment.paid}</div></div>
          <div class="card"><div class="meta-label">Bezahlt am</div><div class="meta-value">${this.esc(this.dateText(selected.payment_date))}</div><div class="sub">Zahlungsart: ${this.esc(selected.payment_method||"Nicht angegeben")}</div></div>
          <div class="card"><div class="meta-label">${payment.label}</div><div class="meta-value">${payment.amount}</div></div>
        </div>

        <div class="cards">
          <div class="card"><div class="card-title">Gebuchtes Material</div>
            ${items.length?items.map(i=>`<div class="row"><div class="row-main"><b>${this.esc(i.material)}</b><div class="sub">${Number(i.quantity).toLocaleString("de-DE")} ${this.esc(i.unit)} × ${Number(i.unit_price).toFixed(2)} €${i.note?` · ${this.esc(i.note)}`:""}</div><div class="sub">${this.esc(this.bookingText(i,true))}</div></div><div class="row-actions"><b class="position-total">${(Number(i.quantity)*Number(i.unit_price)).toFixed(2)} €</b><button ${disabled} class="back edit-item" data-id="${this.esc(i.id)}" aria-label="Materialposition bearbeiten">Bearbeiten</button><button ${disabled} class="delete-position del-item" title="Position löschen" data-id="${this.esc(i.id)}" data-name="${this.esc(i.material)}">✕</button></div></div>`).join(""):`<div class="empty">Noch kein Material gebucht.</div>`}
          </div>
          <div class="card"><div class="card-title">Arbeitszeit</div>
            ${works.length?works.map(w=>`<div class="row"><div class="row-main"><b>${this.esc(w.description)}</b><div class="sub">Arbeitsdatum: ${this.esc(w.date||"nicht angegeben")} · ${w.start_time?`${this.esc(w.start_time)} – ${this.esc(w.end_time)}${w.end_time<w.start_time?" (Folgetag)":""} · `:""}${Number(w.hours).toFixed(2)} Std. × ${Number(w.hourly_rate).toFixed(2)} €</div><div class="sub">${this.esc(this.bookingText(w))}</div></div><div class="row-actions"><b class="position-total">${(Number(w.hours)*Number(w.hourly_rate)).toFixed(2)} €</b><button ${disabled} class="back edit-work" data-id="${this.esc(w.id)}" aria-label="Arbeitszeit bearbeiten">Bearbeiten</button><button ${disabled} class="delete-position del-work" title="Arbeitszeit löschen" data-id="${this.esc(w.id)}" data-name="${this.esc(w.description)}">✕</button></div></div>`).join(""):`<div class="empty">Noch keine Arbeitszeit erfasst.</div>`}
          </div>
        </div>

        ${selected.note?`<div class="section">Notiz</div><div class="card" style="white-space:pre-wrap;overflow-wrap:anywhere">${this.esc(selected.note)}</div>`:""}
      </div>`;

      this.querySelector("#back").onclick=()=>{this._selectedProject=null;this.render()};
      this.querySelector("#pdfmaterials").onclick=e=>this.downloadMaterials(selected,e.currentTarget);
      this.querySelector("#addm").onclick=()=>this.addMaterial(selected.id);
      this.querySelector("#addw").onclick=()=>this.work(selected.id);
      this.querySelector("#newmat").onclick=()=>this.material();
      this.querySelector("#editproject").onclick=()=>this.editProject(selected);
      this.querySelector("#delete").onclick=()=>this.remove(selected.id,selected.name);
      const statusSelect=this.querySelector(".detail-status");
      statusSelect.onfocus=()=>{this._statusEditing=true};
      statusSelect.onblur=()=>{
        this._statusEditing=false;
        if(this._statusPending)this.render();
      };
      statusSelect.onchange=async()=>{
        try{await this.status(selected.id,statusSelect.value);this._statusEditing=false;this.render()}
        catch(err){
          statusSelect.value=selected.status||"offen";
          alert(`Status konnte nicht gespeichert werden: ${err.message||err}`);
        }
      };
      this.querySelectorAll(".del-item").forEach(b=>b.onclick=()=>this.removeItem(b.dataset.id,b.dataset.name));
      this.querySelectorAll(".del-work").forEach(b=>b.onclick=()=>this.removeWork(b.dataset.id,b.dataset.name));
      this.querySelectorAll(".edit-item").forEach(b=>b.onclick=()=>this.editItem(items.find(i=>i.id===b.dataset.id)));
      this.querySelectorAll(".edit-work").forEach(b=>b.onclick=()=>this.editWork(works.find(w=>w.id===b.dataset.id)));
      return;
    }

    const orderedProjects=ps.map((project,index)=>({
      project,index,closed:Number(project.status==="abgeschlossen"),
      created:Date.parse(project.erstellt)||0
    })).sort((a,b)=>a.closed-b.closed||b.created-a.created||b.index-a.index);

    this.innerHTML+=`<div class="wrap">
      <div class="top"><div><div class="title">Materialkosten</div><div class="sub">Aufträge</div></div></div>
      <div class="actions"><button id="p">＋ Auftrag</button></div>
      <div class="section">Aufträge</div>
      ${orderedProjects.length?orderedProjects.map(({project:p})=>`<div class="project" data-id="${p.id}">
        <div class="prow">
          <div><div class="name">${this.esc((p.order_number||p.auftragsnummer)? (p.order_number||p.auftragsnummer)+" – ":"")}${this.esc(p.name)}</div><div class="sub">${this.esc(p.customer||"Kein Kunde")} · ${this.esc(p.status||"offen")}</div></div>
          <div class="cost"><div class="break">Material ${Number(p.material||0).toFixed(2)} € · Arbeit ${Number(p.arbeitszeit||0).toFixed(2)} €</div>${Number(p.kosten||0).toFixed(2)} €<div class="break">${this.payment(p).label}: ${this.payment(p).amount}</div></div>
          <span>›</span>
        </div>
      </div>`).join(""):`<div class="empty">Noch keine Aufträge.</div>`}
    </div>`;

    this.querySelector("#p").onclick=()=>this.project();
    this.querySelectorAll(".project").forEach(b=>b.onclick=()=>this.selectProject(b.dataset.id));
  }
}
if (!customElements.get(panelElement)) {
  customElements.define(panelElement, MaterialkostenPanel);
}

