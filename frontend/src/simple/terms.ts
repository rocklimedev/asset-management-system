// The words printed on the two equipment forms. Edit them here; both the
// screen and the print follow.

export const FORM = {
  HANDOVER: {
    title: 'Equipment handover form',
    code: 'HO',
    dateLabel: 'Handed over on',
    byLabel: 'Handed over by',
    intro: (company: string) => `The equipment below has been handed over by ${company} to the person named here for official use.`,
    terms: [
      'The equipment remains the property of the company. It is given for official work only.',
      'The assigned person has checked the equipment and received it in working condition, except for anything noted in the remarks column.',
      'The assigned person will take reasonable care of the equipment and keep it safe in the office, at home and while travelling.',
      'The equipment must not be lent, sold, transferred or given to anyone else without approval from the IT team.',
      'Any fault, damage, loss or theft must be reported to the IT team on the same day. For theft, a copy of the police complaint must be given.',
      'Repairs and part changes are done only through the IT team. Labels, barcodes and serial numbers must not be removed.',
      'Only licensed and approved software may be installed. Company data and passwords must be kept confidential.',
      'The cost of loss, or of damage caused by misuse or negligence, may be recovered as per company policy and applicable law. Normal wear and tear is not charged.',
      'The equipment must be returned with all accessories when asked, on a change of role, or on or before the last working day.',
    ],
    agree: 'I have read and accept the terms above and confirm that I have received the equipment listed.',
    signs: [['Assigned person', 'Received by'], ['Assigning person', 'Handed over by']],
  },
  RETURN: {
    title: 'Equipment return form',
    code: 'RT',
    dateLabel: 'Returned on',
    byLabel: 'Received by',
    intro: (company: string) => `The equipment below has been returned to ${company} by the person named here.`,
    terms: [
      'The assigned person has returned the equipment listed above, along with its chargers, cables and other accessories.',
      'Both people have checked the equipment together. Its condition, and anything damaged or missing, is noted above.',
      'The company may test the equipment after its return and will inform the assigned person of any fault found that could not be seen at handover.',
      'Damage beyond normal wear and tear, or missing items, will be settled as per the handover terms, company policy and applicable law.',
      'All company files have been handed over. No copy of company data has been kept on personal devices or accounts.',
      'Personal files have been removed and personal accounts signed out. The company may erase the equipment and is not responsible for personal data left on it.',
      'Passwords, PINs and activation locks have been removed or shared with the IT team so that the equipment can be used again.',
      'Once both people sign, the assigned person is no longer responsible for the equipment listed, except for anything noted as damaged or missing.',
    ],
    agree: 'We confirm that the equipment listed above has been returned and checked as noted.',
    signs: [['Assigned person', 'Returned by'], ['Assigning person', 'Received by, for the company']],
  },
} as const;
