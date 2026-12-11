// profile.js - the employee's own page
const $ = (id) => document.getElementById(id);
const TYPES = { full_time: 'Full time', part_time: 'Part time', contract: 'Contract', intern: 'Intern' };
let reqField = null;

(async function () {
  await initLayout('My Profile', 'Your personal and job information');
  $('contactForm').addEventListener('submit', saveContact);
  $('reqForm').addEventListener('submit', sendRequest);
  $('reqCancel').addEventListener('click', () => $('reqModal').classList.remove('open'));
  $('btnName').addEventListener('click', () => openReq('legalName'));
  $('btnBank').addEventListener('click', () => openReq('bank'));
  load();
})();

const kv = (pairs) => pairs.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${esc(v)}</b></div>`).join('');
const bankText = (b) => (b ? (b.name || '-') + ' / ' + (b.accountNumber || '-') : '-');

async function load() {
  let data;
  try { data = await api('/api/employees/me'); }
  catch (e) {
    $('content').style.display = 'none';
    $('empty').style.display = '';
    $('emptyMsg').textContent = e.message;
    return;
  }
  const e = data.employee, c = e.emergencyContact || {};

  $('jobInfo').innerHTML = kv([['Employee no.', e.employeeNumber], ['Department', e.department], ['Job title', e.jobTitle],
    ['Manager', e.manager ? e.manager.legalName : '-'], ['Employment type', TYPES[e.employmentType]],
    ['Start date', fmtDate(e.startDate)], ['Work email', e.workEmail || '-']]);

  $('cPhone').value = e.phone || '';       $('cAddress').value = e.address || '';
  $('cEcName').value = c.name || '';       $('cEcPhone').value = c.phone || '';

  $('privateInfo').innerHTML = kv([['Legal name', e.legalName], ['Salary', ugx(e.salary)],
    ['Bank', bankText(e.bank)], ['National ID', e.nationalId || '-']]);

  $('myReqs').innerHTML = data.requests.length ? data.requests.map((r) => {
    const cls = r.status === 'approved' ? 'ok' : r.status === 'rejected' ? 'bad' : 'warn';
    const what = r.field === 'legalName' ? 'Name: ' + r.newValue : 'Bank: ' + bankText(r.newValue);
    return `<div class="req"><div><b>${esc(what)}</b>
      <div class="muted">Sent ${fmtDate(r.createdAt)}${r.reviewNote ? ' &middot; HR note: ' + esc(r.reviewNote) : ''}</div></div>
      <span class="badge ${cls}">${r.status}</span></div>`;
  }).join('') : '<p class="muted">You have not sent any requests.</p>';
}

async function saveContact(ev) {
  ev.preventDefault();
  try {
    await api('/api/employees/me', { method: 'PUT', body: {
      phone: $('cPhone').value, address: $('cAddress').value,
      emergencyContact: { name: $('cEcName').value, phone: $('cEcPhone').value } } });
    toast('Contact details saved');
  } catch (e) { toast(e.message, true); }
}

function openReq(field) {
  reqField = field;
  $('reqTitle').textContent = field === 'legalName' ? 'Request a name change' : 'Request a bank details change';
  $('nameGroup').style.display = field === 'legalName' ? '' : 'none';
  $('bankGroup').style.display = field === 'bank' ? '' : 'none';
  $('rName').required = field === 'legalName';
  $('rBank').required = $('rAcc').required = field === 'bank';
  $('reqError').style.display = 'none';
  $('reqForm').reset();
  $('reqModal').classList.add('open');
}

async function sendRequest(ev) {
  ev.preventDefault();
  const value = reqField === 'legalName' ? $('rName').value : { name: $('rBank').value, accountNumber: $('rAcc').value };
  try {
    await api('/api/employees/me/change-requests', { method: 'POST', body: { field: reqField, value, reason: $('rReason').value } });
    $('reqModal').classList.remove('open');
    toast('Request sent to HR');
    load();
  } catch (e) {
    $('reqError').textContent = e.message;
    $('reqError').style.display = 'block';
  }
}
