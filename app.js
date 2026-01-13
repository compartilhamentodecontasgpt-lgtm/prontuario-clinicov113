import { DB } from './db.js';
import { RX_CATEGORIES, RX_PRESETS } from './rx_presets.js';
import { pdfRx, pdfProntuario, pdfAgendaDia, pdfRecibo, pdfLaudo } from './pdf.js';

// ---------- Utils ----------
const $ = (q) => document.querySelector(q);
const $$ = (q) => Array.from(document.querySelectorAll(q));

function uuid(){
  // RFC4122-ish
  return (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random()*16|0; const v = c==='x' ? r : (r&0x3|0x8);
    return v.toString(16);
  }));
}

function debounce(fn, ms){
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

function fmtDate(iso){
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR');
}
function fmtTime(iso){
  const d = new Date(iso);
  return d.toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' });
}
function todayISODate(){
  const d = new Date();
  const tz = d.getTimezoneOffset();
  const local = new Date(d.getTime() - tz*60000);
  return local.toISOString().slice(0,10);
}

function safeLower(s){ return (s||'').toString().toLowerCase(); }

// ---------- Toast ----------
const toastEl = document.createElement('div');
toastEl.className = 'toast';
toastEl.innerHTML = `<div class="toast__title" id="toastTitle"></div><div class="toast__msg" id="toastMsg"></div>`;
document.body.appendChild(toastEl);
function toast(title, msg){
  $('#toastTitle').textContent = title;
  $('#toastMsg').textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(() => toastEl.classList.remove('show'), 2800);
}

// ---------- State ----------
const state = {
  view: 'schedule',
  patients: [],
  selectedPatientId: null,
  scheduleDate: todayISODate(),
  scheduleEncounters: [],
  currentEncounter: null, // full object
  currentRx: null,        // prescription draft object
  professional: { name:'', reg:'', contact:'', address:'' }
};

// ---------- Service Worker ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register('./sw.js');
    } catch (e) {
      console.warn('SW falhou', e);
    }
  });
}

// ---------- Boot ----------
await DB.init();
await loadSettings();
await refreshPatients();
setupUI();
await refreshSchedule();
await refreshDocRefs();
updateStoragePill();

// ---------- UI Setup ----------
function setupUI(){
  // sidebar nav
  $$('#sidebar .navbtn').forEach(btn => {
    btn.addEventListener('click', () => showView(btn.dataset.view));
  });
  showView('schedule');

  // mobile sidebar
  $('#menuBtn').addEventListener('click', () => {
    $('#sidebar').classList.toggle('open');
  });
  document.addEventListener('click', (e) => {
    if (window.innerWidth <= 920) {
      const sb = $('#sidebar');
      if (!sb.contains(e.target) && !$('#menuBtn').contains(e.target)) sb.classList.remove('open');
    }
  });

  // quick actions
  $('#quickNewPatient').addEventListener('click', () => openNewPatient());
  $('#quickTodayPdf').addEventListener('click', async () => {
    try {
      const encs = await DB.listEncountersByDate(state.scheduleDate);
      await pdfAgendaDia({ date: state.scheduleDate, encounters: encs, professional: state.professional, getPatientById });
      toast('PDF', 'Agenda do dia gerada.');
    } catch (e) { toast('Erro', e.message || String(e)); }
  });

  // schedule
  $('#scheduleDate').value = state.scheduleDate;
  $('#scheduleDate').addEventListener('change', async (e) => {
    state.scheduleDate = e.target.value || todayISODate();
    await refreshSchedule();
  });
  $('#newAppointmentBtn').addEventListener('click', () => openNewAppointment());

  // patients
  $('#newPatientBtn').addEventListener('click', () => openNewPatient());
  $('#patientSearch').addEventListener('input', debounce((e)=> renderPatientsList(e.target.value), 150));
  $('#newEncounterBtn').addEventListener('click', () => createEncounterForSelectedPatient());
  $('#patientPdfBtn').addEventListener('click', async () => {
    try {
      const p = await DB.getPatient(state.selectedPatientId);
      const encs = await DB.listEncountersByPatient(p.id);
      await pdfProntuario({ patient:p, encounters:encs, professional: state.professional, mode:'resumo' });
      await DB.addDocRef({ type:'prontuario_resumo', patientId:p.id });
      await refreshDocRefs();
      toast('PDF', 'Prontuário (resumo) gerado.');
    } catch (e){ toast('Erro', e.message || String(e)); }
  });

  // encounter modal
  $('#closeEncounter').addEventListener('click', closeEncounterModal);
  $('#saveEncounterBtn').addEventListener('click', async () => { await saveEncounter(true); });
  $('#markDoneBtn').addEventListener('click', async () => {
    if (!state.currentEncounter) return;
    state.currentEncounter.status = 'done';
    await saveEncounter(true);
    toast('Status', 'Visita marcada como feita.');
  });
  $('#encRxPdfBtn').addEventListener('click', async () => {
    try{
      const enc = state.currentEncounter;
      if (!enc) return;
      const p = await DB.getPatient(enc.patientId);
      const rx = enc.rxId ? await DB.getPrescription(enc.rxId) : null;
      if (!rx) throw new Error('Sem receita vinculada. Abra o receituário e vincule.');
      await pdfRx({ patient:p, prescription:rx, professional: state.professional });
      await DB.addDocRef({ type:'rx', patientId:p.id, encounterId: enc.id });
      await refreshDocRefs();
      toast('PDF', 'Receita gerada.');
    } catch(e){ toast('Erro', e.message || String(e)); }
  });
  $('#encReceiptBtn').addEventListener('click', async () => {
    try{
      const enc = state.currentEncounter;
      if (!enc) return;
      const p = await DB.getPatient(enc.patientId);
      await pdfRecibo({ patient:p, text: 'Recebi do(a) paciente acima, a importância referente a serviços prestados.', professional: state.professional });
      await DB.addDocRef({ type:'recibo', patientId:p.id, encounterId: enc.id });
      await refreshDocRefs();
      toast('PDF', 'Recibo gerado.');
    } catch(e){ toast('Erro', e.message || String(e)); }
  });
  $('#encLaudoBtn').addEventListener('click', async () => {
    try{
      const enc = state.currentEncounter;
      if (!enc) return;
      const p = await DB.getPatient(enc.patientId);
      await pdfLaudo({ patient:p, text: 'Laudo simples (preencha no módulo Documentos para personalizar).', professional: state.professional });
      await DB.addDocRef({ type:'laudo', patientId:p.id, encounterId: enc.id });
      await refreshDocRefs();
      toast('PDF', 'Laudo gerado.');
    } catch(e){ toast('Erro', e.message || String(e)); }
  });
  $('#openRxFromEncounter').addEventListener('click', () => {
    showView('rx');
    $('#rxAttachToEncounter').disabled = false;
    toast('Receituário', 'Monte a receita e clique em “Vincular à visita”.');
  });

  // autosave fields
  const fields = [
    ['#encChief','chiefComplaint'],
    ['#encSubj','subjective'],
    ['#encObj','objective'],
    ['#encAssess','assessment'],
    ['#encPlan','plan']
  ];
  fields.forEach(([sel, key]) => {
    $(sel).addEventListener('input', debounce(async (e) => {
      if (!state.currentEncounter) return;
      state.currentEncounter[key] = e.target.value;
      await saveEncounter(false);
    }, 600));
  });

  // RX UI
  buildRxCats();
  $('#rxNewDraft').addEventListener('click', () => newRxDraft());
  $('#rxPdfBtn').addEventListener('click', async () => {
    try{
      const rx = await commitRxDraft({ ensureSaved:true });
      const p = await DB.getPatient(rx.patientId);
      await pdfRx({ patient:p, prescription:rx, professional: state.professional });
      await DB.addDocRef({ type:'rx', patientId:p.id, encounterId: rx.encounterId || null });
      await refreshDocRefs();
      toast('PDF', 'Receita gerada.');
    } catch(e){ toast('Erro', e.message || String(e)); }
  });
  $('#rxAttachToEncounter').addEventListener('click', async () => {
    try{
      if (!state.currentEncounter) throw new Error('Abra uma visita (evolução) para vincular.');
      const rx = await commitRxDraft({ ensureSaved:true, encounterId: state.currentEncounter.id });
      state.currentEncounter.rxId = rx.id;
      await DB.upsertEncounter(state.currentEncounter);
      renderEncounterRxPreview();
      toast('OK', 'Receita vinculada à visita.');
    } catch(e){ toast('Erro', e.message || String(e)); }
  });

  $('#rxItems').addEventListener('input', debounce(async (e)=>{
    if (!state.currentRx) return;
    state.currentRx.itemsText = e.target.value;
    await commitRxDraft({ ensureSaved:false });
  }, 600));
  $('#rxFree').addEventListener('input', debounce(async (e)=>{
    if (!state.currentRx) return;
    state.currentRx.freeText = e.target.value;
    await commitRxDraft({ ensureSaved:false });
  }, 600));

  // DOCS
  $('#docsGenerateBtn').addEventListener('click', async () => {
    try{
      const pid = $('#docsPatientSelect').value;
      const type = $('#docsType').value;
      const text = $('#docsText').value || '';
      if (type.startsWith('prontuario')){
        if (!pid) throw new Error('Selecione um paciente.');
        const p = await DB.getPatient(pid);
        const encs = await DB.listEncountersByPatient(pid);
        const mode = (type === 'prontuario_completo') ? 'completo' : 'resumo';
        await pdfProntuario({ patient:p, encounters:encs, professional: state.professional, mode });
      } else if (type === 'agenda_dia'){
        const encs = await DB.listEncountersByDate(state.scheduleDate);
        await pdfAgendaDia({ date: state.scheduleDate, encounters: encs, professional: state.professional, getPatientById });
      } else if (type === 'recibo'){
        if (!pid) throw new Error('Selecione um paciente.');
        const p = await DB.getPatient(pid);
        await pdfRecibo({ patient:p, text: text || 'Recebi do(a) paciente acima, a importância referente a serviços prestados.', professional: state.professional });
      } else if (type === 'laudo'){
        if (!pid) throw new Error('Selecione um paciente.');
        const p = await DB.getPatient(pid);
        await pdfLaudo({ patient:p, text: text || 'Laudo simples.', professional: state.professional });
      }
      await DB.addDocRef({ type, patientId: pid || null });
      await refreshDocRefs();
      toast('PDF', 'Documento gerado.');
    } catch(e){ toast('Erro', e.message || String(e)); }
  });
  $('#docsTodayBtn').addEventListener('click', async () => {
    $('#docsType').value = 'agenda_dia';
    $('#docsText').value = '';
    $('#docsGenerateBtn').click();
  });

  // BACKUP
  $('#exportBtn').addEventListener('click', exportBackup);
  $('#importBtn').addEventListener('click', importBackup);
  $('#saveCfgBtn').addEventListener('click', saveSettings);

  // fill settings inputs
  $('#cfgName').value = state.professional.name;
  $('#cfgReg').value = state.professional.reg;
  $('#cfgContact').value = state.professional.contact;
  $('#cfgAddress').value = state.professional.address;

  // populate selects
  populatePatientSelects();

  // initial rx draft
  newRxDraft();
}

function showView(v){
  state.view = v;
  $$('.view').forEach(sec => sec.hidden = true);
  $('#view-' + v).hidden = false;
  $$('#sidebar .navbtn').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  const titles = { schedule:'Agenda', patients:'Pacientes', rx:'Receituário', docs:'Documentos', backup:'Backup' };
  $('#topTitle').textContent = titles[v] || 'BTX';
  // close sidebar on mobile
  $('#sidebar').classList.remove('open');
}

// ---------- Data Loading ----------
async function refreshPatients(){
  state.patients = await DB.listPatients();
  renderPatientsList($('#patientSearch')?.value || '');
  populatePatientSelects();
}

async function refreshSchedule(){
  state.scheduleEncounters = await DB.listEncountersByDate(state.scheduleDate);
  renderSchedule();
}

async function refreshDocRefs(){
  const refs = await DB.listDocRefs(30);
  renderDocRefs(refs);
}

async function loadSettings(){
  const prof = await DB.getSetting('professional');
  if (prof) state.professional = prof;
}

// ---------- Rendering ----------
function renderPatientsList(query){
  const q = safeLower(query);
  const list = $('#patientsList');
  const items = state.patients
    .filter(p => {
      if (!q) return true;
      const hay = safeLower(p.name) + ' ' + safeLower(p.phone) + ' ' + safeLower((p.tags||[]).join(','));
      return hay.includes(q);
    })
    .sort((a,b) => a.name.localeCompare(b.name, 'pt-BR'))
    .map(p => {
      const active = (p.id === state.selectedPatientId) ? 'active' : '';
      const tags = (p.tags||[]).slice(0,3).map(t => `<span class="pill">${escapeHtml(t)}</span>`).join('');
      return `<div class="listitem ${active}" data-id="${p.id}">
        <div class="title">${escapeHtml(p.name)}</div>
        <div class="sub">${escapeHtml(p.phone||'')} • ${escapeHtml(p.dob||'')}</div>
        <div class="meta">${tags}</div>
      </div>`;
    }).join('');

  list.innerHTML = items || `<div class="muted">Nenhum paciente.</div>`;
  $$('#patientsList .listitem').forEach(el => {
    el.addEventListener('click', () => selectPatient(el.dataset.id));
  });
}

async function selectPatient(id){
  state.selectedPatientId = id;
  renderPatientsList($('#patientSearch').value || '');

  const p = await DB.getPatient(id);
  const encs = await DB.listEncountersByPatient(id);

  $('#patientDetailTitle').textContent = p.name;
  $('#newEncounterBtn').disabled = false;
  $('#patientPdfBtn').disabled = false;

  const tags = (p.tags||[]).map(t=>`<span class="pill">${escapeHtml(t)}</span>`).join(' ');

  const timeline = encs
    .sort((a,b)=> new Date(b.dateTime) - new Date(a.dateTime))
    .slice(0, 30)
    .map(enc => {
      const st = statusPill(enc.status);
      return `<div class="mini">
        <div class="row" style="justify-content:space-between; gap:10px;">
          <div><b>${fmtDate(enc.dateTime)} ${fmtTime(enc.dateTime)}</b> ${st}</div>
          <button class="btn btn--ghost" data-open-enc="${enc.id}">Abrir</button>
        </div>
        <div class="muted tiny" style="margin-top:6px; white-space:pre-wrap;">${escapeHtml(enc.chiefComplaint||'')}
${escapeHtml(shortLine(enc.assessment||enc.plan||enc.subjective||''))}</div>
      </div>`;
    }).join('');

  $('#patientDetail').innerHTML = `
    <div class="mini">
      <div class="row" style="justify-content:space-between;">
        <div>
          <div class="muted tiny">Nascimento</div>
          <div>${escapeHtml(p.dob||'—')}</div>
        </div>
        <div>
          <div class="muted tiny">Telefone</div>
          <div>${escapeHtml(p.phone||'—')}</div>
        </div>
      </div>
      <div style="margin-top:10px;">
        <div class="muted tiny">Tags</div>
        <div>${tags || '<span class="muted">—</span>'}</div>
      </div>
      <div style="margin-top:10px;">
        <button class="btn btn--ghost" id="editPatientBtn">Editar</button>
        <button class="btn btn--danger" id="deletePatientBtn">Excluir</button>
      </div>
    </div>
    <div>
      <div class="row" style="justify-content:space-between; align-items:flex-end;">
        <div>
          <div class="muted tiny">Timeline (últimas 30)</div>
          <div style="font-weight:800; margin-top:4px;">Visitas</div>
        </div>
      </div>
      <div class="stack" style="margin-top:10px;">${timeline || '<div class="muted">Sem visitas.</div>'}</div>
    </div>
  `;

  $('#editPatientBtn').addEventListener('click', () => openEditPatient(p));
  $('#deletePatientBtn').addEventListener('click', async () => {
    if (!confirm('Excluir paciente e suas visitas?')) return;
    await DB.deletePatientCascade(id);
    state.selectedPatientId = null;
    $('#patientDetailTitle').textContent = 'Selecione um paciente';
    $('#patientDetail').innerHTML = '';
    $('#newEncounterBtn').disabled = true;
    $('#patientPdfBtn').disabled = true;
    toast('OK', 'Paciente excluído.');
    await refreshPatients();
    await refreshSchedule();
  });

  $$('#patientDetail [data-open-enc]').forEach(b => {
    b.addEventListener('click', async () => {
      const enc = await DB.getEncounter(b.dataset.openEnc);
      await openEncounter(enc);
    });
  });
}

function renderSchedule(){
  const list = $('#scheduleList');
  const encs = (state.scheduleEncounters||[]).sort((a,b)=> new Date(a.dateTime)-new Date(b.dateTime));
  if (!encs.length){
    list.innerHTML = `<div class="muted">Sem itens para ${state.scheduleDate}.</div>`;
    $('#scheduleQuick').innerHTML = '';
    return;
  }
  list.innerHTML = encs.map(enc => {
    const st = statusPill(enc.status);
    return `<div class="listitem" data-enc="${enc.id}">
      <div class="title">${fmtTime(enc.dateTime)} • <span class="sub">${escapeHtml(enc.patientName || 'Paciente')}</span></div>
      <div class="sub">${escapeHtml(enc.chiefComplaint || '—')}</div>
      <div class="meta">${st}</div>
    </div>`;
  }).join('');

  $$('#scheduleList .listitem').forEach(el => {
    el.addEventListener('click', async () => {
      const enc = await DB.getEncounter(el.dataset.enc);
      await renderScheduleQuick(enc);
    });
  });
}

async function renderScheduleQuick(enc){
  const p = await DB.getPatient(enc.patientId);
  const last = (await DB.listEncountersByPatient(enc.patientId))
    .filter(e => e.id !== enc.id)
    .sort((a,b)=> new Date(b.dateTime)-new Date(a.dateTime))[0];

  $('#scheduleQuick').innerHTML = `
    <div class="mini">
      <div style="font-weight:900; font-size:16px;">${escapeHtml(p.name)}</div>
      <div class="muted tiny">${escapeHtml(p.phone||'')} • ${escapeHtml(p.dob||'')}</div>
      <div class="row gap wrap" style="margin-top:10px;">
        <button class="btn" id="openEncBtn">Abrir visita</button>
        <button class="btn btn--ghost" id="openPatientBtn">Ver paciente</button>
      </div>
      <div style="margin-top:12px;" class="muted tiny">Última visita</div>
      <div class="muted" style="white-space:pre-wrap;">${last ? escapeHtml(fmtDate(last.dateTime) + ' • ' + shortLine(last.chiefComplaint||last.assessment||last.plan||'')) : '—'}</div>
    </div>
  `;

  $('#openEncBtn').addEventListener('click', async () => { await openEncounter(enc); });
  $('#openPatientBtn').addEventListener('click', async () => {
    showView('patients');
    await selectPatient(p.id);
  });
}

function renderDocRefs(refs){
  const el = $('#docRefList');
  el.innerHTML = (refs||[]).map(r => {
    return `<div class="listitem">
      <div class="title">${escapeHtml(r.type)} • ${fmtDate(r.createdAt)}</div>
      <div class="sub">${escapeHtml(r.patientName||'')} ${r.encounterId ? '• visita' : ''}</div>
      <div class="meta"><span class="pill">ref</span></div>
    </div>`;
  }).join('') || `<div class="muted">Sem documentos ainda.</div>`;
}

// ---------- Patient Create/Edit ----------
function openNewPatient(){
  const name = prompt('Nome do paciente:');
  if (!name) return;
  const phone = prompt('Telefone (opcional):') || '';
  const dob = prompt('Nascimento (opcional — ex: 1990-05-20):') || '';
  const tagsRaw = prompt('Tags (separadas por vírgula) — ex: hipertenso, diabético:') || '';
  const tags = tagsRaw.split(',').map(s=>s.trim()).filter(Boolean);
  createPatient({ name, phone, dob, tags });
}

function openEditPatient(p){
  const name = prompt('Nome do paciente:', p.name) || p.name;
  const phone = prompt('Telefone:', p.phone||'') || '';
  const dob = prompt('Nascimento (YYYY-MM-DD):', p.dob||'') || '';
  const tagsRaw = prompt('Tags (vírgula):', (p.tags||[]).join(', ')) || '';
  const tags = tagsRaw.split(',').map(s=>s.trim()).filter(Boolean);
  updatePatient({ ...p, name, phone, dob, tags });
}

async function createPatient({ name, phone, dob, tags }){
  const p = { id: uuid(), name: name.trim(), phone, dob, tags, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  await DB.upsertPatient(p);
  toast('OK', 'Paciente criado.');
  await refreshPatients();
  await selectPatient(p.id);
  showView('patients');
  await refreshSchedule();
}

async function updatePatient(p){
  p.updatedAt = new Date().toISOString();
  await DB.upsertPatient(p);
  toast('OK', 'Paciente atualizado.');
  await refreshPatients();
  await selectPatient(p.id);
  await refreshSchedule();
}

// ---------- Scheduling / Encounters ----------
function openNewAppointment(){
  if (!state.patients.length){ toast('Ops', 'Crie um paciente primeiro.'); return; }
  const pid = prompt('Cole o ID do paciente OU digite o nome (vamos buscar):\n\nDica: melhor ir em Pacientes e copiar o nome — aqui é rápido mesmo.');
  if (!pid) return;
  // try find by name
  const match = state.patients.find(p => safeLower(p.name).includes(safeLower(pid))) || state.patients.find(p => p.id === pid);
  if (!match){ toast('Não achei', 'Paciente não encontrado.'); return; }
  const time = prompt('Horário (HH:MM) — ex: 14:30:', '08:00') || '08:00';
  const complaint = prompt('Motivo / observação (opcional):', '') || '';
  const iso = `${state.scheduleDate}T${time}:00`;
  createEncounter(match.id, iso, complaint, 'scheduled');
}

async function createEncounter(patientId, dateTimeISO, chiefComplaint, status){
  const p = await DB.getPatient(patientId);
  const enc = {
    id: uuid(),
    patientId,
    dateTime: new Date(dateTimeISO).toISOString(),
    chiefComplaint: chiefComplaint || '',
    subjective: '', objective: '', assessment: '', plan: '',
    status: status || 'scheduled',
    rxId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  await DB.upsertEncounter(enc);
  toast('OK', 'Agendado.');
  await refreshSchedule();
}

async function createEncounterForSelectedPatient(){
  if (!state.selectedPatientId){ toast('Ops', 'Selecione um paciente.'); return; }
  const dt = new Date();
  // schedule now
  await createEncounter(state.selectedPatientId, dt.toISOString(), '', 'in_progress');
  const latest = (await DB.listEncountersByPatient(state.selectedPatientId)).sort((a,b)=> new Date(b.dateTime)-new Date(a.dateTime))[0];
  await openEncounter(latest);
}

async function openEncounter(enc){
  // hydrate & open modal
  const p = await DB.getPatient(enc.patientId);
  state.currentEncounter = { ...enc };
  $('#encounterMeta').textContent = `${p.name} • ${fmtDate(enc.dateTime)} ${fmtTime(enc.dateTime)}`;
  $('#encChief').value = enc.chiefComplaint || '';
  $('#encSubj').value = enc.subjective || '';
  $('#encObj').value = enc.objective || '';
  $('#encAssess').value = enc.assessment || '';
  $('#encPlan').value = enc.plan || '';
  // enable attach btn in rx
  $('#rxAttachToEncounter').disabled = false;
  // encounter status
  if (!state.currentEncounter.status || state.currentEncounter.status === 'scheduled') state.currentEncounter.status = 'in_progress';
  renderEncounterRxPreview();
  $('#encounterModal').hidden = false;
}

function closeEncounterModal(){
  $('#encounterModal').hidden = true;
  state.currentEncounter = null;
}

async function saveEncounter(showToast){
  const enc = state.currentEncounter;
  if (!enc) return;
  enc.chiefComplaint = $('#encChief').value || '';
  enc.subjective = $('#encSubj').value || '';
  enc.objective = $('#encObj').value || '';
  enc.assessment = $('#encAssess').value || '';
  enc.plan = $('#encPlan').value || '';
  enc.updatedAt = new Date().toISOString();
  await DB.upsertEncounter(enc);
  if (showToast) toast('Salvo', 'Visita salva.');
  await refreshSchedule();
  if (state.selectedPatientId === enc.patientId) {
    await selectPatient(enc.patientId);
  }
}

async function renderEncounterRxPreview(){
  const enc = state.currentEncounter;
  if (!enc) return;
  if (!enc.rxId){
    $('#encRxPreview').textContent = 'Nenhuma receita vinculada.';
    $('#encRxPreview').classList.add('muted');
    return;
  }
  const rx = await DB.getPrescription(enc.rxId);
  if (!rx){
    $('#encRxPreview').textContent = 'Receita não encontrada.';
    $('#encRxPreview').classList.add('muted');
    return;
  }
  const txt = (rx.itemsText||'').trim() + (rx.freeText ? `\n\n${rx.freeText.trim()}` : '');
  $('#encRxPreview').textContent = txt || '—';
  $('#encRxPreview').classList.remove('muted');
}

// ---------- RX ----------
function buildRxCats(){
  const wrap = $('#rxCats');
  wrap.innerHTML = RX_CATEGORIES.map((c, i) => {
    return `<button class="pillbtn ${i===0?'active':''}" data-cat="${c.key}">${c.label}</button>`;
  }).join('');
  $$('#rxCats .pillbtn').forEach(b => {
    b.addEventListener('click', () => {
      $$('#rxCats .pillbtn').forEach(x=>x.classList.remove('active'));
      b.classList.add('active');
      renderRxPresets(b.dataset.cat);
    });
  });
  renderRxPresets(RX_CATEGORIES[0].key);
}

function renderRxPresets(cat){
  const list = $('#rxPresetList');
  const items = RX_PRESETS.filter(p=>p.cat===cat);
  list.innerHTML = items.map(p => {
    return `<div class="listitem">
      <div class="title">${escapeHtml(p.title)}</div>
      <div class="sub">Clique para inserir</div>
      <div class="meta"><span class="pill">protocolo</span></div>
    </div>`;
  }).join('') || `<div class="muted">Sem protocolos nesta categoria.</div>`;

  $$('#rxPresetList .listitem').forEach((el, idx) => {
    el.addEventListener('click', () => {
      const preset = items[idx];
      insertRxLines(preset.lines);
      toast('Inserido', preset.title);
    });
  });
}

function insertRxLines(lines){
  const ta = $('#rxItems');
  const cur = (ta.value || '').trim();
  const add = lines.join('\n');
  ta.value = cur ? (cur + '\n' + add) : add;
  ta.dispatchEvent(new Event('input'));
}

function newRxDraft(){
  const pid = state.selectedPatientId || (state.patients[0]?.id || '');
  if (!pid){
    $('#rxPatientSelect').innerHTML = `<option value="">(crie um paciente)</option>`;
    state.currentRx = null;
    return;
  }
  state.currentRx = {
    id: uuid(),
    patientId: pid,
    encounterId: null,
    itemsText: '',
    freeText: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  $('#rxItems').value = '';
  $('#rxFree').value = '';
  $('#rxPatientSelect').value = pid;
}

async function commitRxDraft({ ensureSaved, encounterId }={}){
  if (!state.currentRx) throw new Error('Sem rascunho de receita.');
  const pid = $('#rxPatientSelect').value;
  if (!pid) throw new Error('Selecione um paciente.');
  state.currentRx.patientId = pid;
  if (encounterId) state.currentRx.encounterId = encounterId;
  state.currentRx.itemsText = $('#rxItems').value || '';
  state.currentRx.freeText = $('#rxFree').value || '';
  state.currentRx.updatedAt = new Date().toISOString();
  if (ensureSaved){
    await DB.upsertPrescription(state.currentRx);
  } else {
    // lightweight: save draft too (still ok in IndexedDB)
    await DB.upsertPrescription(state.currentRx);
  }
  return state.currentRx;
}

// ---------- Docs / Backup / Settings ----------
function populatePatientSelects(){
  const opts = state.patients
    .slice()
    .sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))
    .map(p => `<option value="${p.id}">${escapeHtml(p.name)}</option>`)
    .join('');
  $('#rxPatientSelect').innerHTML = opts || `<option value="">(crie um paciente)</option>`;
  $('#docsPatientSelect').innerHTML = `<option value="">(nenhum)</option>` + (opts || '');
  if (state.selectedPatientId){
    $('#rxPatientSelect').value = state.selectedPatientId;
    $('#docsPatientSelect').value = state.selectedPatientId;
  }
}

async function exportBackup(){
  try{
    const blob = await DB.exportAll({ schemaVersion: 1 });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `btx-backup-${todayISODate()}.btxbackup`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Backup', 'Arquivo exportado.');
  } catch(e){ toast('Erro', e.message || String(e)); }
}

async function importBackup(){
  try{
    const f = $('#importFile').files?.[0];
    if (!f) throw new Error('Selecione um arquivo.');
    const txt = await f.text();
    const json = JSON.parse(txt);
    if (!confirm('Importar vai substituir os dados atuais do app neste navegador. Continuar?')) return;
    await DB.importAll(json);
    toast('OK', 'Backup importado.');
    await refreshPatients();
    await refreshSchedule();
    await refreshDocRefs();
    await loadSettings();
    // refresh settings inputs
    $('#cfgName').value = state.professional.name;
    $('#cfgReg').value = state.professional.reg;
    $('#cfgContact').value = state.professional.contact;
    $('#cfgAddress').value = state.professional.address;
  } catch(e){ toast('Erro', e.message || String(e)); }
}

async function saveSettings(){
  state.professional = {
    name: $('#cfgName').value || '',
    reg: $('#cfgReg').value || '',
    contact: $('#cfgContact').value || '',
    address: $('#cfgAddress').value || ''
  };
  await DB.setSetting('professional', state.professional);
  toast('OK', 'Configurações salvas.');
}

function getPatientById(id){
  return state.patients.find(p => p.id === id) || null;
}

async function updateStoragePill(){
  try{
    if (navigator.storage?.estimate){
      const est = await navigator.storage.estimate();
      const used = est.usage || 0;
      const quota = est.quota || 1;
      const mb = (n)=> (n/1024/1024);
      $('#storagePill').textContent = `Memória ${mb(used).toFixed(1)}MB / ${mb(quota).toFixed(0)}MB`;
    } else {
      $('#storagePill').textContent = 'Memória local ativa';
    }
  } catch {
    $('#storagePill').textContent = 'Memória local ativa';
  }
}

// ---------- Helpers ----------
function escapeHtml(str){
  return (str||'').replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
}
function shortLine(s){
  const t = (s||'').trim().replace(/\s+/g,' ');
  return t.length>120 ? t.slice(0,120)+'…' : t;
}
function statusPill(st){
  const map = {
    scheduled: ['Agendado', 'pill'],
    in_progress: ['Em atendimento', 'pill'],
    done: ['Feito', 'pill'],
    missed: ['Faltou', 'pill'],
    cancelled: ['Cancelado', 'pill']
  };
  const [label] = map[st] || ['—'];
  return `<span class="pill">${label}</span>`;
}


// ---------- Boot ----------
async function boot(){
  // Register SW
  if ('serviceWorker' in navigator){
    try{ await navigator.serviceWorker.register('./sw.js'); }
    catch{ /* ignore */ }
  }

  await DB.init();

  // Defaults
  $('#scheduleDate').value = todayISODate();

  bindNav();
  bindTopbar();
  bindPatients();
  bindSchedule();
  bindEncounterModal();
  bindRx();
  bindDocs();
  bindBackupAndSettings();

  await loadSettings();
  $('#cfgName').value = state.professional.name;
  $('#cfgReg').value = state.professional.reg;
  $('#cfgContact').value = state.professional.contact;
  $('#cfgAddress').value = state.professional.address;

  await refreshPatients();
  await refreshSchedule();
  await refreshDocRefs();
  updateStoragePill();

  // pick default view
  setView('schedule');
}

document.addEventListener('DOMContentLoaded', () => {
  boot().catch((e) => {
    console.error(e);
    toast('Erro', e.message || String(e));
  });
});
