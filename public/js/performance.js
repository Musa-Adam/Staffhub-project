const $ = (id) => document.getElementById(id);
const RATING_LABELS = ['', 'Needs improvement', 'Developing', 'Meets expectations', 'Exceeds expectations', 'Exceptional'];
let team = [];

(async function () {
  const me = await initLayout('Performance', 'Support growth across your team');
  if (me.role !== 'line_manager') return (location.href = '/dashboard.html');
  $('reviewForm').addEventListener('submit', saveReview);
  await load();
})();

async function load() {
  try {
    const data = await api('/api/performance');
    team = data.team;
    renderTeam();
    renderReviews(data.reviews);
  } catch (e) {
    toast(e.message, true);
    $('reviewRows').innerHTML = '<tr><td class="empty" colspan="5">Unable to load performance reviews.</td></tr>';
  }
}

function renderTeam() {
  $('employee').innerHTML = '<option value="">Choose a team member</option>' + team.map((employee) =>
    `<option value="${employee._id}">${esc(employee.legalName)} · ${esc(employee.employeeNumber)}</option>`
  ).join('');
  $('teamEmpty').hidden = team.length > 0;
  $('employee').disabled = team.length === 0;
  $('saveReview').disabled = team.length === 0;
}

function renderReviews(reviews) {
  $('reviewCount').textContent = reviews.length + (reviews.length === 1 ? ' review' : ' reviews');
  $('reviewRows').innerHTML = reviews.length ? reviews.map((review) => `
    <tr>
      <td><b>${esc(review.employee.legalName)}</b><small class="muted" style="display:block">${esc(review.employee.employeeNumber)} · ${esc(review.employee.jobTitle)}</small></td>
      <td>${esc(review.period)}</td>
      <td><span class="badge role">${review.rating}/5 · ${esc(RATING_LABELS[review.rating])}</span></td>
      <td class="performance-feedback">${esc(review.feedback)}</td>
      <td>${fmtDate(review.createdAt)}</td>
    </tr>`).join('')
    : '<tr><td class="empty" colspan="5">No performance reviews yet.</td></tr>';
}

async function saveReview(event) {
  event.preventDefault();
  const button = $('saveReview');
  const error = $('formError');
  button.disabled = true;
  error.style.display = 'none';
  try {
    const result = await api('/api/performance', { method: 'POST', body: {
      employee: $('employee').value,
      period: $('period').value,
      rating: $('rating').value,
      feedback: $('feedback').value
    } });
    $('reviewForm').reset();
    toast(result.message);
    await load();
  } catch (e) {
    error.textContent = e.message;
    error.style.display = 'block';
  } finally {
    button.disabled = team.length === 0;
  }
}