export const demoPartitions = [
  {
    id: 'part-prod-01',
    name: 'prod-analytics-us-west',
    description: 'Primary production Teradata Vantage to Spark QueryGrid fabrics in US-West region.',
    totalCounters: 500,
    startDate: '2026-06-01',
    validityDays: 365,
    expiryDate: '2027-06-01',
    allocatedCounters: 320,
    availableCounters: 180,
    createdAt: '2026-06-01 08:15 UTC',
    updatedAt: '2026-10-18 14:22 UTC',
    clients: [
      {
        id: 'lic-8821',
        name: 'qg-teradata-link-prod-01',
        allocatedCounters: 120,
        keyStandard: 'CRYPTO',
        keySize: 16,
        licenseKey: 'QG27-CR16-8821-99B0-4F2E-77C1',
        issuedAt: '2026-06-02',
        accessCount: 1428,
        lastAccessedAt: '2026-10-23 09:41 UTC'
      },
      {
        id: 'lic-8849',
        name: 'qg-floating-trino-pool-west',
        allocatedCounters: 150,
        keyStandard: 'FLOATING',
        keySize: 24,
        licenseKey: 'QG27-FL24-8849-31A7-90E1-62B8-19C4-88D0',
        issuedAt: '2026-07-14',
        accessCount: 892,
        lastAccessedAt: '2026-10-23 10:12 UTC'
      },
      {
        id: 'lic-8904',
        name: 'qg-edge-offline-ingest',
        allocatedCounters: 50,
        keyStandard: 'SIMPLE',
        keySize: 12,
        licenseKey: 'QG27-SM12-8904-77D2',
        issuedAt: '2026-09-01',
        accessCount: 0,
        lastAccessedAt: null
      }
    ]
  },
  {
    id: 'part-dr-02',
    name: 'dr-failover-eu-central',
    description: 'Disaster recovery and compliance verification partition for Frankfurt data center.',
    totalCounters: 250,
    startDate: '2026-09-15',
    validityDays: 180,
    expiryDate: '2027-03-14',
    allocatedCounters: 100,
    availableCounters: 150,
    createdAt: '2026-09-10 11:00 UTC',
    updatedAt: '2026-09-15 09:30 UTC',
    clients: [
      {
        id: 'lic-9102',
        name: 'qg-eu-verify-node-01',
        allocatedCounters: 100,
        keyStandard: 'CRYPTO',
        keySize: 20,
        licenseKey: 'QG27-CR20-9102-55E1-83A9-12F4-99B2',
        issuedAt: '2026-09-16',
        accessCount: 319,
        lastAccessedAt: '2026-10-22 21:08 UTC'
      }
    ]
  },
  {
    id: 'part-q1-03',
    name: 'fy27-expansion-apac-pending',
    description: 'Scheduled Q1 capacity partition for Singapore analytics deployment (starts Nov 2026).',
    totalCounters: 400,
    startDate: '2026-11-15',
    validityDays: 365,
    expiryDate: '2027-11-15',
    allocatedCounters: 0,
    availableCounters: 400,
    createdAt: '2026-10-20 16:40 UTC',
    updatedAt: '2026-10-20 16:40 UTC',
    clients: []
  },
  {
    id: 'part-leg-04',
    name: 'legacy-poc-migration-2025',
    description: 'Historical migration sandbox partition. Expired; retained for audit reference prior to removal.',
    totalCounters: 100,
    startDate: '2026-01-01',
    validityDays: 90,
    expiryDate: '2026-04-01',
    allocatedCounters: 40,
    availableCounters: 60,
    createdAt: '2026-01-01 00:00 UTC',
    updatedAt: '2026-04-01 00:00 UTC',
    clients: [
      {
        id: 'lic-7012',
        name: 'poc-connector-client-01',
        allocatedCounters: 40,
        keyStandard: 'SIMPLE',
        keySize: 12,
        licenseKey: 'QG27-SM12-7012-19A0',
        issuedAt: '2026-01-03',
        accessCount: 42,
        lastAccessedAt: '2026-03-28 17:50 UTC'
      }
    ]
  }
];
