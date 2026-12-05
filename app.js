const $ = s => document.querySelector(s);
let role = 'student', ME = null, lastNote = 0;
const CFG = {student: ['Student ID card number', '24CS1042', 'Sign in with your ID card number, phone number and password.'],
  parent: ['Parent ID', 'PAR-1042', 'Sign in as a parent to approve your ward\'s outpass.'],
  warden: ['Warden ID', 'WRD-B01', 'Sign in as warden to monitor outpasses and hostel services.']};
const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const dt = t => (t || '').replace('T', ' ');

async function api(u, b) {
  const r = await fetch(u, b === undefined ? {} : {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(b)});
  return r.json();
}
function setRole(r) {
  role = r; const c = CFG[r];
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.r === r));
  $('#idl').textContent = c[0]; $('#uid').placeholder = c[1]; $('#sub').textContent = c[2]; $('#err').classList.add('hidden');
}
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => setRole(b.dataset.r));
setRole('student');

$('#login-form').onsubmit = async e => {
  e.preventDefault();
  const r = await api('/api/login', {role, id: $('#uid').value, phone: $('#phone').value, pw: $('#pw').value});
  if (r.error) { $('#err').textContent = r.error; $('#err').classList.remove('hidden'); return; }
  load();
};
$('#logout').onclick = async () => { await api('/api/logout', {}); ME = null; lastNote = 0; $('#app-view').classList.add('hidden'); $('#login-view').classList.remove('hidden'); };

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden'); setTimeout(() => t.classList.add('hidden'), 4500); }
const act = async (u, b = {}) => { await api(u, b); load(); };
window.act = act;

async function load() {
  const s = await api('/api/state');
  if (s.error) return;
  ME = s.user;
  $('#login-view').classList.add('hidden'); $('#app-view').classList.remove('hidden');
  $('#who').textContent = s.user.name + ' (' + s.user.role + ')';
  document.querySelectorAll('[class*="r-"]').forEach(el => {
    const roles = ['student','parent','warden'].filter(r => el.classList.contains('r-' + r));
    if (roles.length) el.classList.toggle('hidden', !roles.includes(ME.role));
  });
  render(s);
}

function render(s) {
  const R = ME.role;
  if (s.notes.length && s.notes[0].id > lastNote) { if (lastNote) toast(s.notes[0].msg); lastNote = s.notes[0].id; }
  $('#notes').innerHTML = s.notes.map(n => `<li>${esc(n.msg)}<time>${n.at}</time></li>`).join('') || '<li>No notifications yet.</li>';
  $('#op-title').textContent = R === 'parent' ? 'Outpass requests from your ward' : R === 'warden' ? 'Outpass monitor (leave & return tracking)' : 'My outpasses';
  $('#ops').innerHTML = s.outpasses.map(o => {
    let a = '';
    if (R === 'parent' && o.status === 'Waiting for parent') a = `<div class="row"><button class="btn sm ok" onclick="act('/api/outpass/${o.id}/approve')">Approve</button><button class="btn sm no" onclick="act('/api/outpass/${o.id}/reject')">Reject</button></div>`;
    if (R === 'warden' && o.status === 'Approved') a = `<button class="btn sm" onclick="act('/api/outpass/${o.id}/left')">Mark left campus</button>`;
    if (R === 'warden' && o.status === 'Left campus') a = `<button class="btn sm ok" onclick="act('/api/outpass/${o.id}/back')">Mark returned</button>`;
    const cls = o.status.split(' ')[0];
    return `<div class="item ${o.code ? 'pass' : ''}"><span class="pill ${cls}">${o.status}</span><b>${esc(o.sname)} (${o.sid})</b>
      <span>To: ${esc(o.dest)}, ${esc(o.reason)}</span><span>Leaves: ${dt(o.leave_at)}</span><span>Expected return: ${o.return_on}</span>
      ${o.code ? `<span class="code">${o.code}</span><span class="muted">Online outpass, show at gate</span>` : ''}
      ${o.left_at ? `<span>Left campus: ${o.left_at}</span>` : ''}${o.back_at ? `<span>Returned: ${o.back_at}</span>` : ''}${a}</div>`;
  }).join('') || '<p class="muted">No outpasses yet.</p>';

  const today = DAYS[(new Date().getDay() + 6) % 7]; $('#today').textContent = '(today: ' + today + ')';
  const M = ['breakfast','lunch','snacks','dinner'];
  $('#menu').innerHTML = '<tr><th>Day</th>' + M.map(m => `<th>${m}</th>`).join('') + '</tr>' +
    DAYS.map(d => `<tr class="${d === today ? 'now' : ''}"><td>${d}</td>${M.map(m => `<td>${esc(s.menu[d][m])}</td>`).join('')}</tr>`).join('');
  $('#timings').innerHTML = Object.entries(s.timings).map(([k, v]) => `<li><b>${k}</b>: ${v}</li>`).join('');
  $('#hw').innerHTML = `<span class="pill ${s.hotwater.on ? 'on' : ''}">${s.hotwater.on ? 'Hot water is ON' : 'Hot water is OFF'}</span><br><br>Usual timings: ${s.hotwater.slot}`;
  $('#contacts').innerHTML = s.contacts.map(c => `<li>${c.name}<br><a href="tel:${c.phone}" style="color:var(--cy)">${c.phone}</a></li>`).join('');

  if (R === 'warden') {
    $('#ready').innerHTML = Object.keys(s.timings).map(m => `<button class="btn sm" onclick="act('/api/foodready',{meal:'${m}'})">${m} ready</button>`).join('');
    if (!$('#ld-sid').options.length) $('#ld-sid').innerHTML = s.students.map(x => `<option value="${x.id}">${x.name} (${x.id})</option>`).join('');
    $('#ld-list').innerHTML = s.laundry.map(l => `<li>${l.name}: <b>${l.status}</b><time>${l.at}</time></li>`).join('');
  } else {
    $('#ld').textContent = s.laundry.length ? `Status: ${s.laundry[0].status} (${s.laundry[0].at})` : 'No laundry submitted yet.';
  }
  $('#hl').innerHTML = s.health.map(h => `<div class="item"><span class="pill ${h.status === 'Reported' ? '' : 'on'}">${h.status}</span><b>${esc(h.sname)}</b><span>${esc(h.issue)}</span><span class="muted">${h.at}</span>
    ${R === 'warden' && h.status === 'Reported' ? `<button class="btn sm" onclick="act('/api/health/${h.id}')">Send vehicle to hospital</button>` : ''}</div>`).join('') || '<p class="muted">No health requests.</p>';
}

$('#m-day').innerHTML = DAYS.map(d => `<option>${d}</option>`).join('');
$('#op-form').onsubmit = async e => { e.preventDefault(); await api('/api/outpass', {reason: $('#reason').value, dest: $('#dest').value, leave_at: $('#leave').value, return_on: $('#ret').value}); e.target.reset(); toast('Request sent to your parent'); load(); };
$('#hl-form').onsubmit = async e => { e.preventDefault(); await api('/api/health', {issue: $('#issue').value}); e.target.reset(); toast('Warden has been alerted'); load(); };
$('#menu-form').onsubmit = async e => { e.preventDefault(); await api('/api/menu', {day: $('#m-day').value, meal: $('#m-meal').value, item: $('#m-item').value}); e.target.reset(); load(); };
$('#ld-form').onsubmit = async e => { e.preventDefault(); await api('/api/laundry', {sid: $('#ld-sid').value, status: $('#ld-st').value}); load(); };
$('#hw-btn').onclick = () => act('/api/hotwater');
setInterval(() => { if (ME) load(); }, 4000);
load();