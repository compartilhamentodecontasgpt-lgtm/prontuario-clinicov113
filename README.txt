BTX Agenda & Prontuário (PWA offline-first)

COMO USAR (no computador):
1) Extraia a pasta.
2) Abra no VSCode e rode um servidor local (recomendado):
   - Extensão "Live Server" -> Open with Live Server
   OU
   - Python: python -m http.server 8000
3) Acesse: http://localhost:8000
4) Para subir no GitHub Pages:
   - Crie um repositório
   - Suba TODOS os arquivos da pasta
   - Ative GitHub Pages (branch main / root)

OBS IMPORTANTES:
- Dados ficam no navegador (IndexedDB). Use BACKUP regularmente.
- PDFs são gerados sob demanda (não pesam o banco).
- jsPDF está via CDN. Se abrir sem internet pela primeira vez, o PDF pode não gerar.
  Depois de abrir 1x com internet, o navegador costuma cachear.
  Se você quiser 100% offline, depois a gente coloca o jsPDF local.

Atalhos:
- "+ Paciente" cria paciente rápido.
- "+ Nova visita" abre modal com autosave.
- Receituário: clique no protocolo -> ele entra no texto.
- "Vincular à visita" conecta a receita ao atendimento aberto.

Arquivos principais:
- index.html (UI)
- styles.css (tema preto + azul meta)
- app.js (lógica)
- db.js (IndexedDB)
- pdf.js (PDF com borda + paginação)
- rx_presets.js (protocolos editáveis)
- sw.js + manifest.webmanifest (PWA)
