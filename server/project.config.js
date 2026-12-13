// =============================================================================
//  EPIL SC PORTAL – FMS-31 CRR (VER 3)
//  Replaces: Google Form "FMS SHEET 31 - VER-3 (CRR ECS Form)", sheet "FMS-31 (CRR VER: 3)-2025-26",
//  the step form "FMS-31 (CRR VER: 3)-2024-2025" and the Looker Studio doer dashboard.
//  Full study of the sheet: docs/CRR-FMS31-ANALYSIS.md
// =============================================================================

const SCOT = ['ORD', 'NP', 'PF', 'PR', 'PD', 'PQC', 'NO', 'PQTY', 'GC', 'PI', 'ANO'];

export default {
  app: {
    name: 'EPIL SC Portal',
    short: 'S',
    subtitle: 'FMS-31 CRR · Sales Coordination',
    company: 'Eminent Paper Industries LLP',
    logo: '/logo.png',
    timezoneOffsetMin: 330,
  },

  roles: {
    admin: 'Admin',
    sc: 'SC – Sales Coordinator',
    sales: 'Sales Person (S1 / S2 / OSR)',
    viewer: 'Management (view only)',
  },

  calendar: { workStartHour: 9, workEndHour: 19, weeklyOff: [0] },

  masters: [
    { type: 'dealer', label: 'Dealers (also see Dealers page)' },
    { type: 'scot', label: 'SCOT types' },
    { type: 'runs', label: 'Runs / CRR type' },
    { type: 'lead_person', label: 'Lead persons (Lead Assigned To)' },
    { type: 'lhb', label: 'LHB' },
    { type: 'dream_client', label: 'Dream clients (consignees)' },
  ],

  backup: { emails: ['sc@epil.biz'], hour: 19 },

  processes: [
    {
      key: 'crr',
      label: 'FMS-31 CRR Enquiries',
      noun: 'Enquiry',
      icon: 'Phone',
      codePrefix: 'CRR',
      // continues the sheet series: next after the latest enquiry, 4 digits (CRR-3124 → CRR-3125; after 10000 → CRR-0001)
      codeStart: 1,
      title: ['consignee', 'dealer'],
      fields: [
        // ---- Section 1 of the ECS form ----
        { key: 'enquiry_date', label: 'ENQUIRY DATE', type: 'date', required: true, list: true, default: 'today' },
        { key: 'dealer', label: 'DEALER NAME', type: 'select', master: 'dealer', required: true, list: true, search: true },
        { key: 'consignee', label: 'CONSIGNEE NAME', type: 'text', required: true, list: true, search: true, suggest: 'consignee' },
        { key: 'requirement', label: 'REQUIREMENT', type: 'number', required: true, default: 10 },
        { key: 'quality', label: 'QUALITY', type: 'select', options: ['ALL BF / GSM', '16', '18', '20', '22', '24', '28', '35'], required: true, default: 'ALL BF / GSM' },
        { key: 'erf', label: 'ERF', type: 'select', options: ['SC1', 'SC2', 'S1', 'S2', 'OSR1', 'OSR2'], required: true, list: true, default: 'SC1' },
        { key: 'lhb', label: 'LHB', type: 'select', master: 'lhb', required: true, default: 'CHANDANI' },
        { key: 'type', label: 'TYPE', type: 'select', options: ['CRR', 'CRR EXPORT'], required: true, list: true, default: 'CRR' },
        { key: 'source', label: 'SOURCE', type: 'select', options: ['SCOT', 'PHONE', 'EMAIL', 'WHATSAPP', 'C7/D7', 'EXPORT CALLING', 'OTHER'], required: true, list: true, default: 'SCOT' },
        // filled from the dealer master (sheet: VLOOKUP into CLIENT DETAILS), editable
        { key: 'category', label: 'CATEGORY', type: 'text', auto: true },
        { key: 'location', label: 'LOCATION', type: 'text', auto: true },
        // ---- Section 2 of the ECS form (optional) ----
        { key: 'shade', label: 'SHADE', type: 'select', options: ['GOLDEN', 'NATURAL', 'CADBURY'], section: 2 },
        { key: 'crm_activity', label: 'CRM ACTIVITY', type: 'text', section: 2 },
        { key: 'so_number', label: 'SO NUMBER', type: 'text', section: 2 },
        { key: 'bf_gsm_size_reels', label: 'BF/GSM/SIZE/REELS', type: 'text', section: 2 },
        { key: 'delivery_date', label: 'DELIVERY DATE', type: 'date', section: 2 },
        // ---- manual columns of the FMS row ----
        { key: 'only_s1_date', label: 'ONLY S1 DATE (BA)', type: 'date', section: 3 },
        { key: 'c7d7_sales', label: 'C7/D7 SALES (BO)', type: 'select', options: ['YES', 'NO'], section: 3 },
        // ---- columns the SC types straight into the FMS sheet ----
        { key: 'scot_type', label: 'SCOT TYPE (R)', type: 'select', master: 'scot', section: 3 },
        { key: 'runs', label: 'Runs (S)', type: 'select', master: 'runs', section: 3 },
        { key: 'lead_assigned_to', label: 'LEAD ASSIGNED TO (T)', type: 'select', master: 'lead_person', section: 3 },
        { key: 'comment', label: 'COMMENT FROM LINK (AK)', type: 'text', section: 3 },
        { key: 'last_order_date', label: 'LAST ORDER DATE (BL)', type: 'date', section: 3 },
        { key: 'pi_followup_date', label: 'PI/PQC/PD NEXT FOLLOWUP DATE (BN)', type: 'date', section: 3 },
        { key: 'contact_no', label: 'CONTACT NO.', type: 'text', auto: true },
        { key: 'email', label: 'EMAIL', type: 'text', auto: true },
        { key: 'contact_person', label: 'CONTACT PERSON', type: 'text', auto: true },
      ],
      // Looker "Click Here" → step form (UID, Step-Code, Status Done) – exactly the three steps of the sheet
      steps: [
        {
          code: 'M1', name: 'Step-1 (MEETING)', short: 'MEETING', doer: 'sc', tat: { sameDay: true }, planFrom: 'enquiry_date',
          how: 'Planned = enquiry date 7 PM. SCOT TYPE and Runs are selected in the FMS sheet (columns R, S). SCOT = NO → no Step-2.',
          results: [
            { value: 'Done', color: 'green' },
            { value: 'Done', hidden: true, color: 'red', outcome: 'close', autoWhen: { scot_type: ['NO'] }, stage: 'SCOT TYPE: NO' },
          ],
        },
        {
          code: 'L2', name: 'Step-2 (LEAD ASSIGN TO)', short: 'LEAD ASSIGN TO', doer: 'sc', tat: { sameDay: true },
          how: 'Planned = Step-1 actual date 7 PM. LEAD ASSIGNED TO is selected in the FMS sheet (column T).',
          results: [{ value: 'Done', color: 'green' }],
        },
        {
          code: 'N3', name: 'Step-3 (NEGOTIATION )', short: 'NEGOTIATION / FOLLOW UP', doer: 'sc', tat: { sameDay: true }, planFrom: 'next_followup_date',
          how: 'Planned = Step-2 actual date 7 PM, or the NEXT FOLLOW UP DATE. Not finished? Choose Next Follow Up with a date – it comes back on that date (no limit).',
          fields: [{ key: 'next_followup_date', label: 'NEXT FOLLOW UP DATE', type: 'date' }],
          results: [
            { value: 'Done', color: 'green' },
            { value: 'Next Follow Up', color: 'amber', outcome: 'replan', requires: ['next_followup_date'] },
          ],
        },
      ],
      closeWhenStepsDone: true,
    },
  ],

  // Step-4 (SELL DATA) is not a doer step: it is calculated from the uploaded sales data (see server/src/sales.js)
  sales: {
    windowDays: 7,          // sheet AG: order date >= start and < start + 7
    windowStart: 'enquiry', // 'enquiry' (sheet) | 'week' (Monday of the enquiry week)
  },

  // monthly plan used by the bottleneck report (sheet: typed inside BOTTLENECK (Dynamic)-M); editable in Settings → Targets
  targets: { enquiries: 640, meetings: 580, negotiations: 568, sales: 208, turnover: 240000000 },

  dashboard: {
    kpis: [
      { label: 'Open enquiries', process: 'crr', status: 'Open', tone: 'indigo' },
      { label: 'Step-1 meetings done', process: 'crr', step: 'M1', tone: 'sky' },
      { label: 'Step-2 leads assigned', process: 'crr', step: 'L2', tone: 'amber' },
      { label: 'Step-3 negotiations done', process: 'crr', step: 'N3', result: 'Done', tone: 'green' },
    ],
  },

  defaultMasters: {
    scot: SCOT,
    runs: ['GOLDEN', 'CRR EXPORT', 'OTHER', 'GC', 'CADBURY', '28 BF', 'SUPER DC', '22 , 24 BF', '24 bf( NATURAL)', '22 BF (NATURAL)', '20,22 BF (NATURAL)', 'NATURAL', '20 BF', '18 /20 BF NATURAL', '18 BF NATURAL', '28 BF NATURAL', 'CUTREEL', 'MUHURAT'],
    lead_person: ['CHANDANI', 'PRIYANKA', 'MUSKAN', 'KAMINI', 'S1', 'S2', 'OSR1', 'OSR2'],
    lhb: ['CHANDANI', 'PRIYANKA', 'JOHN'],
  },
};

export { SCOT };
