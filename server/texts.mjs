// Texts the customer reads: automatic letters, quick SMS/email messages and the invoice page. The owner edits them in the admin panel.
// {name} and other words in braces are replaced with the data of the request. A blank line starts a new paragraph.
const DELIVERY = 'Delivery is free within 100 miles of Jeffersontown, KY. Over 100 miles, delivery is paid by the customer, and we tell you the cost first.';
const MAX = { subject: 200, title: 200, button: 60, payTitle: 100, final: 100 };
export const OPTIONAL = ['after', 'mention', 'terms']; // these may be left empty

const email = (vars, subject, title, text, after, button) => ({ group: 'email', vars, fields: { subject, title, text, ...(button ? { button } : {}), after: after || '' } });
const quick = (vars, text) => ({ group: 'quick', vars, fields: { text } });
const BASE = ['name', 'request', 'phone'], INV = [...BASE, 'invoice', 'total', 'due'];

export const TEXTS = {
  confirm: email([...BASE, 'total'], 'We received your request {request}', 'Thank you for choosing FenceSets!',
    'Hi {name},\n\nWe received your request. Our manager will call you to check the details and confirm the order.',
    `The total does not include tax, or delivery over 100 miles.\n\n${DELIVERY}\n\nYou do not need to pay anything now.`),
  invoice_part: email([...INV, 'balance'], 'Prepayment invoice {invoice}', 'Your invoice for the prepayment', 'Hi {name},\n\nYour order is confirmed. To start, please make the prepayment.', '', 'View the invoice'),
  invoice_full: email(INV, 'Invoice {invoice}', 'Your invoice', 'Hi {name},\n\nYour order is confirmed. Here is your invoice.', '', 'View the invoice'),
  deposit: email([...BASE, 'paid'], 'Thank you for your prepayment, {request}', 'Thank you for your prepayment!', 'Hi {name},\n\nWe received your payment and are preparing your order for delivery. We will contact you about the delivery day.'),
  balance: email([...INV, 'paid'], 'Final invoice {invoice}', 'Your order is complete', 'Hi {name},\n\nThank you! Your fence is delivered and the work is finished. Here is the invoice for the rest of the amount.', '', 'View the invoice'),
  paid: email(BASE, 'Thank you for your payment, {request}', 'Thank you for choosing FenceSets!', 'Hi {name},\n\nYour order is paid in full. We hope you enjoy your new fence. Stay with us: we are always happy to help with your next project.'),
  paid_early: email(BASE, 'Thank you for your payment, {request}', 'Thank you for your payment!', 'Hi {name},\n\nYour order is paid in full. We are preparing it for delivery and will contact you about the delivery day.'),
  hello: quick(BASE, 'Hi {name}, this is FenceSets: we received your request {request}. When is a good time to talk about it?'),
  missed: quick(BASE, 'Hi {name}, this is FenceSets: we tried to reach you about your fence request. Are you still interested? You can reply here or call us at {phone}.'),
  invoice: quick([...INV, 'link'], 'Hi {name}, this is FenceSets: here is your invoice {invoice}. Total: {total}. To pay now: {due}.\n{link}'),
  pay: quick([...INV, 'link'], 'Hi {name}, this is FenceSets: a friendly reminder about invoice {invoice}. You can see it here:\n{link}\nLet us know if you have any questions.'),
  delivery: quick(BASE, 'Hi {name}, this is FenceSets: your order {request} is ready for delivery. What day works best for you?'),
  page: { group: 'invoice', vars: [...BASE, 'invoice'], fields: { title: 'Invoice', final: 'Final invoice', payTitle: 'How to pay', noPay: 'Please contact us and we will tell you how to pay.', mention: 'Please mention {invoice} with your payment.', thanks: 'Thank you for your order!', terms: '' } },
};

export const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (all, k) => Object.hasOwn(vars, k) ? String(vars[k]) : all).trim();

// Checks the fields of one text. Returns the cleaned fields, or { error }.
export function checkText(id, fields) {
  const t = TEXTS[id], out = {};
  for (const k of Object.keys(t.fields)) {
    const max = MAX[k] || 3000, raw = fields?.[k], v = typeof raw === 'string' ? raw.replace(/\r\n?/g, '\n').trim() : '';
    if (!v && !OPTIONAL.includes(k)) return { error: 'This field cannot be empty.', field: k };
    if (v.length > max) return { error: 'This text is too long.', field: k };
    const wrong = [...v.matchAll(/\{([^{}]*)\}/g)].find(m => !t.vars.includes(m[1]));
    if (wrong) return { error: 'This word in braces does not work here:', word: wrong[0], field: k };
    out[k] = k === 'subject' ? v.replace(/\n+/g, ' ') : v;
  }
  return { fields: out };
}
