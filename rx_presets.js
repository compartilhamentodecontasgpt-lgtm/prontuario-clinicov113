// rx_presets.js - Protocolos de prescrição (editável)
// AVISO: exemplos comuns. Ajuste conforme avaliação clínica e contraindicações.

export const RX_CATEGORIES = [
  { key: 'analgesicos', label: 'Analgésicos' },
  { key: 'antiinflamatorios', label: 'Anti-inflamatórios' },
  { key: 'antibioticos', label: 'Antibióticos' },
  { key: 'hipertensao', label: 'Hipertensão' },
  { key: 'diabetes', label: 'Diabetes' },
  { key: 'dermato', label: 'Dermatologia' },
  { key: 'vermifugos', label: 'Vermífugos' }
];

export const RX_PRESETS = [
  // Analgésicos
  {
    cat: 'analgesicos',
    title: 'Dipirona 500mg',
    lines: [
      'Dipirona 500 mg — tomar 1 comprimido VO a cada 6-8h se dor, por 3 dias.'
    ]
  },
  {
    cat: 'analgesicos',
    title: 'Paracetamol 750mg',
    lines: [
      'Paracetamol 750 mg — tomar 1 comprimido VO a cada 8h se dor, por 3 dias.'
    ]
  },

  // Anti-inflamatórios
  {
    cat: 'antiinflamatorios',
    title: 'Ibuprofeno 600mg',
    lines: [
      'Ibuprofeno 600 mg — tomar 1 comprimido VO a cada 8h, após refeições, por 3-5 dias.'
    ]
  },
  {
    cat: 'antiinflamatorios',
    title: 'Naproxeno 500mg',
    lines: [
      'Naproxeno 500 mg — tomar 1 comprimido VO a cada 12h, após refeições, por 3-5 dias.'
    ]
  },
  {
    cat: 'antiinflamatorios',
    title: 'Diclofenaco 50mg',
    lines: [
      'Diclofenaco 50 mg — tomar 1 comprimido VO a cada 8-12h, após refeições, por 3 dias.'
    ]
  },

  // Antibióticos (exemplos)
  {
    cat: 'antibioticos',
    title: 'Amoxicilina 500mg',
    lines: [
      'Amoxicilina 500 mg — tomar 1 cápsula VO a cada 8h por 7 dias.'
    ]
  },
  {
    cat: 'antibioticos',
    title: 'Amoxicilina + Clavulanato 875/125mg',
    lines: [
      'Amoxicilina + Clavulanato 875/125 mg — tomar 1 comprimido VO a cada 12h por 7 dias.'
    ]
  },
  {
    cat: 'antibioticos',
    title: 'Azitromicina 500mg',
    lines: [
      'Azitromicina 500 mg — tomar 1 comprimido VO 1x/dia por 3 dias.'
    ]
  },
  {
    cat: 'antibioticos',
    title: 'Cefalexina 500mg',
    lines: [
      'Cefalexina 500 mg — tomar 1 cápsula VO a cada 6h por 7 dias.'
    ]
  },

  // Hipertensão (exemplos)
  {
    cat: 'hipertensao',
    title: 'Losartana 50mg',
    lines: [
      'Losartana 50 mg — tomar 1 comprimido VO 1-2x/dia (conforme prescrição).'
    ]
  },
  {
    cat: 'hipertensao',
    title: 'Amlodipina 5mg',
    lines: [
      'Amlodipina 5 mg — tomar 1 comprimido VO 1x/dia.'
    ]
  },
  {
    cat: 'hipertensao',
    title: 'Enalapril 10mg',
    lines: [
      'Enalapril 10 mg — tomar 1 comprimido VO 1-2x/dia.'
    ]
  },
  {
    cat: 'hipertensao',
    title: 'Hidroclorotiazida 25mg',
    lines: [
      'Hidroclorotiazida 25 mg — tomar 1 comprimido VO 1x/dia, pela manhã.'
    ]
  },

  // Diabetes (exemplos)
  {
    cat: 'diabetes',
    title: 'Metformina 500mg',
    lines: [
      'Metformina 500 mg — tomar 1 comprimido VO 2x/dia com refeições (conforme tolerância).'
    ]
  },
  {
    cat: 'diabetes',
    title: 'Gliclazida MR 30mg',
    lines: [
      'Gliclazida MR 30 mg — tomar 1 comprimido VO 1x/dia (conforme prescrição).'
    ]
  },

  // Dermatologia (exemplos)
  {
    cat: 'dermato',
    title: 'Cetoconazol creme 2%',
    lines: [
      'Cetoconazol creme 2% — aplicar fina camada 2x/dia por 14 dias.'
    ]
  },
  {
    cat: 'dermato',
    title: 'Hidrocortisona creme 1%',
    lines: [
      'Hidrocortisona creme 1% — aplicar fina camada 1-2x/dia por até 7 dias.'
    ]
  },

  // Vermífugos (exemplos)
  {
    cat: 'vermifugos',
    title: 'Albendazol 400mg',
    lines: [
      'Albendazol 400 mg — tomar 1 comprimido VO dose única (repetir em 14 dias se necessário).'
    ]
  },
  {
    cat: 'vermifugos',
    title: 'Ivermectina 6mg',
    lines: [
      'Ivermectina 6 mg — dose conforme peso (ex.: 200 mcg/kg), conforme prescrição.'
    ]
  }
];
