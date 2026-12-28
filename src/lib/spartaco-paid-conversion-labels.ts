/** Presentation only. Does not reclassify source rows or deduplicate platform actions. */
export type PaidConversionType = 'checkout';

const checkoutText: Record<string, string> = {
  'Tracked leads': 'Checkout actions',
  'Tracked Leads': 'Checkout actions',
  'Leads': 'Checkout actions',
  'Lead-focused results': 'Checkout actions',
  'Scheduled demos / tracked leads': 'Checkout actions',
  'CPL': 'Cost per checkout action',
  'Lead-form/demo actions only': 'Platform-reported checkout actions, not unique checkouts or purchases',
  'Lead Capture Breakdown': 'Checkout action breakdown',
  'Facebook lead ads vs on-site / Google actions': 'Paid checkout actions by platform',
  'Quick campaign/platform split: Meta native lead forms are typically cheaper and lower-friction; Google/on-site actions are usually more expensive but can signal stronger intent.': 'Platform-reported checkout actions can overlap across tags. They are not deduplicated people, qualified leads, or purchases.',
  'Total paid lead capture': 'Total paid checkout actions',
  'Lead share': 'Checkout action share',
  'total known tracked leads': 'total known checkout actions',
  'Non-paid lead tracking unavailable': 'Non-paid checkout action tracking unavailable',
  'Non-paid leads': 'Non-paid checkout actions',
  'No Lead campaign for this product': 'No checkout actions for this product',
};

export function paidConversionText(text: string, type?: PaidConversionType): string {
  return type === 'checkout' ? checkoutText[text] ?? text : text;
}

export function paidConversionMetricLabels(type?: PaidConversionType) {
  return type === 'checkout'
    ? { ad_conversions: 'Checkout actions', ad_cpl: 'Cost per checkout action' }
    : undefined;
}
