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
    approver: 'Approver (rate issues)',
    mis: 'MIS – Sales Data',
    viewer: 'Management (view only)',
  },

  // Sheet: planned = enquiry / previous actual date at 19:00, Sunday off, Holidays tab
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
      // the sheet reached CRR-9999 and wrapped to CRR-0001; the portal continues from the highest code (10000+)
      codeStart: 10000,
      title: ['consignee', 'dealer'],
      fields: [
        // ---- Section 1 of the ECS form ----
        { key: 'enquiry_date', label: 'Enquiry date', type: 'date', required: true, list: true, default: 'today' },
        { key: 'dealer', label: 'Dealer name', type: 'select', master: 'dealer', required: true, list: true, search: true },
        { key: 'consignee', label: 'Consignee name', type: 'text', required: true, list: true, search: true, suggest: 'consignee' },
        { key: 'requirement', label: 'Requirement', type: 'number', required: true, default: 10 },
        { key: 'quality', label: 'Quality (BF / GSM)', type: 'select', options: ['ALL BF / GSM', '16', '18', '20', '22', '24', '28', '35'], required: true, default: 'ALL BF / GSM' },
        { key: 'erf', label: 'ERF', type: 'select', options: ['SC1', 'SC2', 'S1', 'S2', 'OSR1', 'OSR2'], required: true, list: true, default: 'SC1' },
        { key: 'lhb', label: 'LHB', type: 'select', master: 'lhb', required: true, default: 'CHANDANI' },
        { key: 'type', label: 'Type', type: 'select', options: ['CRR', 'CRR EXPORT'], required: true, list: true, default: 'CRR' },
        { key: 'source', label: 'Source', type: 'select', options: ['SCOT', 'PHONE', 'EMAIL', 'WHATSAPP', 'C7/D7', 'EXPORT CALLING', 'OTHER'], required: true, list: true, default: 'SCOT' },
        // filled from the dealer master (sheet: VLOOKUP into CLIENT DETAILS), editable
        { key: 'category', label: 'Category', type: 'text', auto: true },
        { key: 'location', label: 'Location', type: 'text', auto: true },
        // ---- Section 2 of the ECS form (optional) ----
        { key: 'shade', label: 'Shade', type: 'select', options: ['GOLDEN', 'NATURAL', 'CADBURY'], section: 2 },
        { key: 'crm_activity', label: 'CRM activity', type: 'text', section: 2 },
        { key: 'so_number', label: 'SO number', type: 'text', section: 2 },
        { key: 'bf_gsm_size_reels', label: 'BF / GSM / Size / Reels', type: 'text', section: 2 },
        { key: 'delivery_date', label: 'Delivery date', type: 'date', section: 2 },
        // ---- manual columns of the FMS row ----
        { key: 'only_s1_date', label: 'Only S1 date (sale window start for ERF S1)', type: 'date', section: 3 },
        { key: 'c7d7_sales', label: 'C7/D7 sales', type: 'select', options: ['YES', 'NO'], section: 3 },
      ],
      steps: [
        {
          code: 'M1', name: 'Meeting', doer: 'sc', tat: { days: 0 }, planFrom: 'enquiry_date',
          how: 'ZOOM / call. Select SCOT type exactly as the MOC "scot" column and Runs as the MOC "feedback".',
          fields: [
            { key: 'scot_type', label: 'SCOT type', type: 'select', master: 'scot' },
            { key: 'runs', label: 'Runs', type: 'select', master: 'runs' },
          ],
          results: [
            { value: 'Done', color: 'green', requires: ['scot_type'] },
            // sheet: SCOT = NO → no Step-2 planned
            { value: 'Done – No Order (NO)', color: 'red', outcome: 'close', set: { scot_type: 'NO' }, autoWhen: { scot_type: ['NO'] } },
          ],
        },
        {
          code: 'L2', name: 'Lead Assign', doer: 'sc', tat: { days: 0 },
          how: 'WhatsApp / S1. PF, NP, ORD → CHANDANI · PR (rate issue) → S1 and post in "CRR SC 1 FOLLOWUP GROUP".',
          fields: [{ key: 'lead_assigned_to', label: 'Lead assigned to', type: 'select', master: 'lead_person' }],
          results: [{ value: 'Assigned', color: 'green', requires: ['lead_assigned_to'] }],
        },
        {
          code: 'N3', name: 'Negotiation / Follow-up', doer: 'sc', tat: { days: 0 }, planFrom: 'next_followup_date',
          how: 'S1 / WhatsApp / email. Not finished? Choose "Next Follow-up" with the date – the step comes back on that date (unlimited).',
          fields: [
            { key: 'scot_type_3', label: 'SCOT type (after negotiation)', type: 'select', master: 'scot' },
            { key: 'next_followup_date', label: 'Next follow-up date', type: 'date' },
          ],
          results: [
            { value: 'Negotiation Done', color: 'green' },
            { value: 'Next Follow-up', color: 'amber', outcome: 'replan', requires: ['next_followup_date'] },
            { value: 'Closed – Lost', color: 'red', outcome: 'close' },
          ],
        },
      ],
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
      { label: 'Meetings done', process: 'crr', step: 'M1', tone: 'sky' },
      { label: 'Leads assigned', process: 'crr', step: 'L2', tone: 'amber' },
      { label: 'Negotiations done', process: 'crr', step: 'N3', result: 'Negotiation Done', tone: 'green' },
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
