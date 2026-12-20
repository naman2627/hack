/** Result of the "Try Sample Hinglish Note" button. */
export const SAMPLE_VISIT = {
  id: 'visit_101',
  timestamp: '10:15 AM',
  client_name: 'Verma Provision Store',
  visit_summary:
    'Ordered 40 cartons Maggi; ₹15,000 payment due Friday; competitor offering cheaper rate.',
  discussed: [
    'Competitor offering ₹5/box cheaper on noodles',
    'Current stock running low before weekend',
  ],
  promised: {
    order_items: '40 cartons Maggi',
    payment_amount: 15000,
    payment_due_date: '2026-12-25',
  },
  next_steps: [
    { action: 'Deliver 40 cartons Maggi', due_date: '2026-12-22' },
    { action: 'Collect pending payment', due_date: '2026-12-25' },
  ],
  missing_info: ['Next follow-up visit date not mentioned'],
  risk_alert: 'Competitor price undercut (₹5/box cheaper)',
  sentiment: 'At-Risk',
  payment_status: 'Pending',
  whatsapp_draft:
    'Namaste Verma ji, aaj mil kar accha laga! Aapka 40 cartons Maggi ka order 22 Dec tak deliver ho jayega, aur ₹15,000 payment 25 Dec ko collect kar lenge. Dhanyawad!',
}
