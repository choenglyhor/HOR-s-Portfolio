const $ = (selector) => document.querySelector(selector);
const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const people = [
  ['Ali Patel', 'Engineering', 6400],
  ['June Kim', 'Product', 5800],
  ['Sam Austin', 'Operations', 4800],
  ['Mara Reyes', 'Design', 5200],
  ['Amir Carter', 'Marketing', 5100],
  ['Noah Braun', 'Engineering', 6300],
  ['Maya Bell', 'Design', 5450],
  ['Max Chen', 'Product', 6200],
  ['Ann Clarke', 'Operations', 5250],
  ['Jo Evans', 'Marketing', 4600],
  ['Kai Novak', 'Engineering', 5900],
  ['Avery Nair', 'Product', 5400],
];
// All calculations use integer cents. Different months contain different headcounts.
const payrolls = months.map((month, m) =>
  people.slice(0, [6, 6, 7, 7, 7, 8, 8, 9, 9, 10, 11, 12][m]).map(([name, team, pay], id) => ({
    id,
    name,
    team,
    base: pay * 100,
    bonus: (m % 3 === 0 ? 650 : 100) * ((id + m) % 4) * 100,
    deduction: (Math.round(pay * 0.12) + ((m + id) % 5) * 25) * 100,
  })),
);
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = (cents) => currency.format(cents / 100);
const net = (employee) => employee.base + employee.bonus - employee.deduction;
const sum = (month, field) => payrolls[month].reduce((total, p) => total + field(p), 0);
const period = $('#month');
const search = $('input[type=search]');
const dialog = $('dialog');
const form = $('form');
let current = 11;
let employee;
for (let i = 11; i >= 5; i--) period.add(new Option(months[i] + ' 2026', i));

function renderTable() {
  const query = search.value.toLowerCase().trim();
  const staff = payrolls[current].filter((p) => (p.name + ' ' + p.team).toLowerCase().includes(query));
  $('#counter').textContent = staff.length;
  $('#empty').hidden = !!staff.length;
  $('tbody').innerHTML = staff
    .map(
      (p) => `
    <tr>
      <th scope="row"><div><span class="avatar" aria-hidden="true">${p.name
        .split(' ')
        .map((word) => word[0])
        .join('')}</span>${p.name}</div></th>
      <td data-label="Department">${p.team}</td>
      <td data-label="Base pay">${money(p.base)}</td>
      <td data-label="Bonus">${money(p.bonus)}</td>
      <td data-label="Deductions">${money(p.deduction)}</td>
      <td data-label="Net pay"><strong>${money(net(p))}</strong></td>
      <td><button data-id="${p.id}" aria-label="Edit pay for ${p.name}">Edit</button></td>
    </tr>`,
    )
    .join('');
}
function render() {
  const totals = Array.from({ length: 6 }, (_, i) => sum(current - 5 + i, net));
  const max = Math.max(...totals, 1);
  $('.bars').innerHTML = totals
    .map((amount, i) => {
      const height = Math.round((100 * amount) / max);
      const label = months[current - 5 + i];
      return `<div title="${label} · ${money(amount)}">
      <svg viewBox="0 0 60 100" preserveAspectRatio="none" aria-hidden="true"><rect width="60" height="${height}" y="${100 - height}" rx="4"/></svg>
      ${label.slice(0, 3)}<span class="sr"> ${money(amount)}</span></div>`;
    })
    .join('');
  $('#net').textContent = $('#sum').textContent = money(totals.at(-1));
  $('#base').textContent = money(sum(current, (p) => p.base));
  $('#bonus').textContent = '+ ' + money(sum(current, (p) => p.bonus));
  $('#deductions').textContent = '− ' + money(sum(current, (p) => p.deduction));
  renderTable();
}
function preview() {
  const bonus = Math.round(form.elements.bonus.valueAsNumber * 100);
  const deduction = Math.round(form.elements.deduction.valueAsNumber * 100);
  const pay = employee.base + bonus - deduction;
  form.elements.deduction.setCustomValidity(pay < 0 ? 'Deductions can’t exceed base pay plus bonus.' : '');
  $('#preview').textContent = Number.isFinite(pay) ? 'Net pay · ' + money(pay) : 'Enter both amounts.';
  return { bonus, deduction };
}
period.addEventListener('change', () => {
  current = Number(period.value);
  render();
});
search.addEventListener('input', renderTable);
$('tbody').addEventListener('click', (event) => {
  if (!event.target.matches('button')) return;
  employee = payrolls[current][Number(event.target.dataset.id)];
  $('#employee').textContent = employee.name + ' · ' + months[current] + ' 2026';
  $('#base-display').textContent = 'Base pay · ' + money(employee.base);
  form.elements.bonus.value = (employee.bonus / 100).toFixed(2);
  form.elements.deduction.value = (employee.deduction / 100).toFixed(2);
  preview();
  dialog.showModal();
  form.elements.bonus.focus();
});
$('.close').addEventListener('click', () => dialog.close());
form.addEventListener('input', preview);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const values = preview();
  if (!form.reportValidity()) return;
  Object.assign(employee, values);
  dialog.close();
  render();
  $('button[data-id="' + employee.id + '"]').focus();
  $('[role=status]').textContent = 'Updated ' + employee.name + '. Net pay is ' + money(net(employee));
});
$('#export').addEventListener('click', () => {
  const rows = payrolls[current].map((p) => [
    months[current] + ' 2026',
    p.name,
    p.team,
    ...[p.base, p.bonus, p.deduction, net(p)].map((v) => (v / 100).toFixed(2)),
  ]);
  rows.unshift(['Period', 'Name', 'Department', 'Base USD', 'Bonus USD', 'Deductions USD', 'Net USD']);
  const csv = new Blob([rows.map((row) => row.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(csv);
  link.download = 'payroll-2026-' + String(current + 1).padStart(2, '0') + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
});
render();
