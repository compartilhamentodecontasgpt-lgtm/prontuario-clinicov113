// pdf.js - geração de PDFs com borda elegante + paginação

export function getJsPDF(){
  const { jsPDF } = window.jspdf || {};
  if (!jsPDF) throw new Error('jsPDF não carregou. Verifique sua internet (CDN).');
  return jsPDF;
}

function mm(n){ return n; }

function drawFrame(doc, margin){
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  doc.setDrawColor(0, 181, 255);
  doc.setLineWidth(0.5);
  doc.rect(margin, margin, w - margin*2, h - margin*2);
}

function header(doc, title, prof, margin){
  const w = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title, margin+2, margin+10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const rightX = w - margin - 2;
  const lines = [
    prof?.name || '',
    prof?.reg ? `Registro: ${prof.reg}` : '',
    prof?.contact || '',
    prof?.address || ''
  ].filter(Boolean);
  let y = margin+6;
  lines.forEach((ln) => {
    doc.text(ln, rightX, y, { align: 'right' });
    y += 4.2;
  });

  doc.setDrawColor(255,255,255);
  doc.setLineWidth(0.2);
  doc.line(margin, margin+14, w-margin, margin+14);
}

function footer(doc, margin){
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const page = doc.internal.getNumberOfPages();
  doc.setFont('helvetica','normal');
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text(`BTX Clinic • Página ${page}`, w - margin, h - margin + 6, { align:'right' });
  doc.setTextColor(0);
}

function addPagedText(doc, text, x, y, maxW, lineH, bottomY){
  const paras = (text || '').split(/\n/);
  let cursorY = y;
  doc.setFont('helvetica','normal');
  doc.setFontSize(11);

  for (const p of paras) {
    const lines = doc.splitTextToSize(p || ' ', maxW);
    for (const line of lines) {
      if (cursorY > bottomY) {
        doc.addPage();
        cursorY = y;
      }
      doc.text(line, x, cursorY);
      cursorY += lineH;
    }
    cursorY += lineH*0.4;
  }
  return cursorY;
}

export function makeRxPdf({prof, patient, rxText, freeText, dateStr}){
  const jsPDF = getJsPDF();
  const doc = new jsPDF({ unit:'mm', format:'a4' });
  const margin = 12;
  drawFrame(doc, margin);
  header(doc, 'Receituário', prof, margin);

  const w = doc.internal.pageSize.getWidth();
  const startY = margin + 22;
  let y = startY;
  doc.setFontSize(11);
  doc.setFont('helvetica','bold');
  doc.text('Paciente:', margin+2, y);
  doc.setFont('helvetica','normal');
  doc.text(patient?.name || '—', margin+24, y);
  doc.text(dateStr || '', w-margin-2, y, { align:'right' });
  y += 8;

  doc.setFont('helvetica','bold');
  doc.text('Prescrição', margin+2, y);
  y += 5;

  doc.setFont('helvetica','normal');
  y = addPagedText(doc, (rxText||'').trim(), margin+2, y, w - (margin*2) - 4, 5.2, 280);

  if ((freeText||'').trim()) {
    doc.setFont('helvetica','bold');
    if (y > 270) { doc.addPage(); y = startY; }
    doc.text('Orientações', margin+2, y);
    y += 5;
    doc.setFont('helvetica','normal');
    y = addPagedText(doc, freeText.trim(), margin+2, y, w - (margin*2) - 4, 5.2, 280);
  }

  // assinatura
  if (y > 265) { doc.addPage(); y = startY; }
  doc.setDrawColor(0);
  doc.setLineWidth(0.2);
  doc.line(margin+2, 270, margin+80, 270);
  doc.setFontSize(10);
  doc.text(prof?.name || 'Assinatura', margin+2, 275);

  footer(doc, margin);
  return doc;
}

export function makeProntuarioPdf({prof, patient, encounters, mode='resumo'}){
  const jsPDF = getJsPDF();
  const doc = new jsPDF({ unit:'mm', format:'a4' });
  const margin = 12;
  const w = doc.internal.pageSize.getWidth();
  const startY = margin + 22;

  const drawPageChrome = () => {
    drawFrame(doc, margin);
    header(doc, 'Prontuário', prof, margin);
  };
  drawPageChrome();

  let y = startY;
  doc.setFont('helvetica','bold');
  doc.setFontSize(12);
  doc.text(patient?.name || 'Paciente', margin+2, y);
  doc.setFont('helvetica','normal');
  doc.setFontSize(10);
  const meta = [patient?.phone ? `Tel: ${patient.phone}` : '', patient?.tags ? `Tags: ${(patient.tags||[]).join(', ')}` : ''].filter(Boolean).join(' • ');
  if (meta) doc.text(meta, margin+2, y+5);
  y += 12;

  const list = (encounters||[]).slice().sort((a,b)=> (b.dateTime||'').localeCompare(a.dateTime||''));
  if (!list.length) {
    doc.setFontSize(11);
    doc.text('Sem visitas registradas.', margin+2, y);
    footer(doc, margin);
    return doc;
  }

  for (const enc of list) {
    const date = (enc.dateTime||'').slice(0,16).replace('T',' ');
    const head = `${date} • ${enc.chiefComplaint || 'Visita'}`;

    if (y > 270) { doc.addPage(); drawPageChrome(); y = startY; }
    doc.setFont('helvetica','bold');
    doc.setFontSize(11);
    doc.text(head, margin+2, y);
    y += 5;

    doc.setFont('helvetica','normal');
    doc.setFontSize(11);

    if (mode === 'resumo') {
      const resumo = [
        enc.assessment ? `Avaliação: ${enc.assessment}` : '',
        enc.plan ? `Plano: ${enc.plan}` : ''
      ].filter(Boolean).join('\n');
      y = addPagedText(doc, resumo || '—', margin+2, y, w - (margin*2) - 4, 5.2, 280);
    } else {
      const full = [
        enc.subjective ? `Subjetivo:\n${enc.subjective}` : '',
        enc.objective ? `Objetivo:\n${enc.objective}` : '',
        enc.assessment ? `Avaliação:\n${enc.assessment}` : '',
        enc.plan ? `Plano / Conduta:\n${enc.plan}` : ''
      ].filter(Boolean).join('\n\n');
      y = addPagedText(doc, full || '—', margin+2, y, w - (margin*2) - 4, 5.2, 280);
    }

    y += 2;
  }

  footer(doc, margin);
  return doc;
}

export function makeAgendaPdf({prof, dateLabel, items}){
  const jsPDF = getJsPDF();
  const doc = new jsPDF({ unit:'mm', format:'a4' });
  const margin = 12;
  const w = doc.internal.pageSize.getWidth();
  const startY = margin + 22;

  const chrome = () => {
    drawFrame(doc, margin);
    header(doc, 'Agenda do dia', prof, margin);
  };
  chrome();

  let y = startY;
  doc.setFont('helvetica','bold');
  doc.setFontSize(12);
  doc.text(dateLabel || '', margin+2, y);
  y += 10;

  doc.setFontSize(10);
  doc.setFont('helvetica','bold');
  doc.text('Hora', margin+2, y);
  doc.text('Paciente', margin+20, y);
  doc.text('Status', w-margin-2, y, { align:'right' });
  y += 4;
  doc.setDrawColor(200);
  doc.setLineWidth(0.2);
  doc.line(margin+2, y, w-margin-2, y);
  y += 5;

  doc.setFont('helvetica','normal');
  const list = (items||[]).slice().sort((a,b)=>(a.time||'').localeCompare(b.time||''));
  for (const it of list) {
    if (y > 280) {
      doc.addPage();
      chrome();
      y = startY;
    }
    doc.text(it.time || '--:--', margin+2, y);
    doc.text(it.patientName || '—', margin+20, y);
    doc.text(it.statusLabel || '', w-margin-2, y, { align:'right' });
    y += 6;
  }

  footer(doc, margin);
  return doc;
}

export function makeFreeTextDoc({prof, title, patient, text}){
  const jsPDF = getJsPDF();
  const doc = new jsPDF({ unit:'mm', format:'a4' });
  const margin = 12;
  const w = doc.internal.pageSize.getWidth();
  const startY = margin + 22;

  const chrome = () => {
    drawFrame(doc, margin);
    header(doc, title || 'Documento', prof, margin);
  };
  chrome();

  let y = startY;
  doc.setFont('helvetica','bold');
  doc.setFontSize(12);
  doc.text(patient?.name ? `Paciente: ${patient.name}` : '', margin+2, y);
  y += 10;

  doc.setFont('helvetica','normal');
  doc.setFontSize(11);
  addPagedText(doc, (text||'').trim() || '—', margin+2, y, w - (margin*2) - 4, 5.2, 280);

  footer(doc, margin);
  return doc;
}

// ----- Thin wrappers used by app.js -----
export function pdfRx({ professional, patient, rx, filename }){
  const doc = makeRxPdf({
    prof: professional,
    patient,
    rxText: rx?.itemsText || '',
    freeText: rx?.freeText || '',
    dateStr: new Date().toLocaleDateString('pt-BR')
  });
  doc.save(filename || `receita-${(patient?.name||'paciente').replace(/\s+/g,'_')}.pdf`);
}

export function pdfProntuario({ professional, patient, encounters, mode, filename }){
  const doc = makeProntuarioPdf({ prof: professional, patient, encounters, mode });
  doc.save(filename || `prontuario-${(patient?.name||'paciente').replace(/\s+/g,'_')}.pdf`);
}

export function pdfAgendaDia({ professional, dateLabel, items, filename }){
  const doc = makeAgendaPdf({ prof: professional, dateLabel, items });
  doc.save(filename || `agenda-${dateLabel.replace(/\s+/g,'_')}.pdf`);
}

export function pdfRecibo({ professional, patient, text, filename }){
  const doc = makeFreeTextDoc({ prof: professional, title: 'Recibo', patient, text });
  doc.save(filename || `recibo-${(patient?.name||'paciente').replace(/\s+/g,'_')}.pdf`);
}

export function pdfLaudo({ professional, patient, text, filename }){
  const doc = makeFreeTextDoc({ prof: professional, title: 'Laudo simples', patient, text });
  doc.save(filename || `laudo-${(patient?.name||'paciente').replace(/\s+/g,'_')}.pdf`);
}
