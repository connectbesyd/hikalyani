/**
 * Details the legal pages print. Fill the bracketed ones before publishing,
 * then have a lawyer review the texts in Legal.tsx.
 */
export const COMPANY = {
  product: 'Hello Kalyani',
  legalName: 'Besyd',
  address: '[Registered business address]',
  supportEmail: '[support email address]',
  phone: '[support phone number]',
  grievanceOfficer: '[Name of grievance officer]',
  grievanceEmail: '[grievance email address]',
  city: '[City]',
  gstin: '[GSTIN, once registered]',
  lastUpdated: '17 December 2026',
  eventFee: '₹249',
  photographerFee: '₹199',
} as const

export const PLACEHOLDER = /\[[^\]]+\]/
