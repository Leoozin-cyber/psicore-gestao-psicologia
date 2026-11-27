const state = {
  token: localStorage.getItem('psicore_token') || null,
  user: null,
  activeSection: 'dashboard',
  users: [],
  psychologists: [],
  patients: [],
  appointments: [],
};

const SECTION_TITLES = {
  dashboard: 'Painel Geral',
  users: 'Gestão de Usuários e Acessos',
  psychologists: 'Profissionais de Psicologia',
  patients: 'Clientes e Pacientes',
  appointments: 'Agenda Multiárea com Confirmação',
  audit: 'Logs de Auditoria',
  profile: 'Meu Perfil',
};

const $ = (id) => document.getElementById(id);

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message, isError = false) {
  const toast = $('toast');
  toast.textContent = message;
  toast.className = `toast ${isError ? 'error' : ''}`;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.add('hidden'), 3500);
}

async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;

  const response = await fetch(`/api${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/login') {
      clearSession();
    }
    throw new Error(data.error || 'Erro ao comunicar com o servidor.');
  }
  return data;
}

function clearSession() {
  state.token = null;
  state.user = null;
  localStorage.removeItem('psicore_token');
  $('app-view').classList.add('hidden');
  $('login-view').classList.remove('hidden');
}

function openModal(title, htmlContent) {
  $('modal-title').textContent = title;
  $('modal-body').innerHTML = htmlContent;
  $('modal-backdrop').classList.remove('hidden');
}

function closeModal() {
  $('modal-backdrop').classList.add('hidden');
  $('modal-body').innerHTML = '';
}

function applyRoleVisibility() {
  const role = state.user.perfil;
  document.querySelectorAll('[data-roles]').forEach((el) => {
    const allowed = el.dataset.roles.split(',');
    el.classList.toggle('hidden', !allowed.includes(role));
  });

  $('sidebar-user-name').textContent = state.user.nome;
  const roleBadge = $('sidebar-user-role');
  roleBadge.textContent = role;
  roleBadge.className = `badge badge-${role}`;
  $('topbar-email').textContent = state.user.email;
}

async function switchSection(section) {
  state.activeSection = section;
  $('page-title').textContent = SECTION_TITLES[section] || 'PsiCore';

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.section === section);
  });
  document.querySelectorAll('.page-section').forEach((sec) => {
    sec.classList.toggle('hidden', sec.id !== `section-${section}`);
  });

  try {
    if (section === 'dashboard') await loadDashboard();
    if (section === 'users') await loadUsers();
    if (section === 'psychologists') await loadPsychologists();
    if (section === 'patients') await loadPatients();
    if (section === 'appointments') await loadAppointments();
    if (section === 'audit') await loadAuditLogs();
    if (section === 'profile') await loadProfile();
  } catch (err) {
    showToast(err.message, true);
  }
}

/* ==================== DASHBOARD ==================== */
async function loadDashboard() {
  const data = await apiFetch('/dashboard');
  const grid = $('kpi-grid');
  let cards = [];

  if (data.scope === 'PSICOLOGO') {
    cards = [
      { label: 'Meus Pacientes Vinculados', value: data.meusPacientesTotal },
      { label: 'Pacientes Ativos', value: data.meusPacientesAtivos },
      { label: 'Agendamentos Pendentes', value: data.agendamentosPendentes },
      { label: 'Agendamentos Confirmados', value: data.agendamentosConfirmados },
      { label: 'Atendimentos Realizados', value: data.atendimentosRealizados },
    ];
    $('dashboard-scope-msg').textContent =
      'Modo Psicólogo: você visualiza exclusivamente seus próprios pacientes vinculados e sua agenda individual.';
  } else {
    cards = [
      { label: 'Usuários Ativos / Total', value: `${data.usuariosAtivos} / ${data.usuariosTotal}` },
      { label: 'Usuários Bloqueados', value: data.usuariosBloqueados },
      { label: 'Psicólogos Cadastrados', value: data.psicologosTotal },
      { label: 'Clientes/Pacientes Ativos', value: `${data.pacientesAtivos} / ${data.pacientesTotal}` },
      { label: 'Agendamentos Pendentes', value: data.agendamentosPendentes },
      { label: 'Agendamentos Confirmados', value: data.agendamentosConfirmados },
    ];
    $('dashboard-scope-msg').textContent =
      data.scope === 'ADMIN'
        ? 'Modo Administrador: acesso completo à gestão de usuários, bloqueios, profissionais, pacientes, agenda e auditoria.'
        : 'Modo Atendente: suporte operacional para cadastro de pacientes, vínculos e confirmações de agenda.';
  }

  grid.innerHTML = cards
    .map(
      (c) => `
      <div class="kpi-card">
        <span>${escapeHtml(c.label)}</span>
        <strong>${escapeHtml(c.value)}</strong>
      </div>`
    )
    .join('');
}

/* ==================== USUÁRIOS (ADMIN) ==================== */
async function loadUsers() {
  const search = $('filter-users-search').value.trim();
  const situacao = $('filter-users-status').value;
  const qs = new URLSearchParams();
  if (search) qs.set('search', search);
  if (situacao) qs.set('situacao', situacao);

  state.users = await apiFetch(`/users?${qs.toString()}`);
  const tbody = $('users-table-body');

  if (!state.users.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="muted">Nenhum usuário encontrado.</td></tr>';
    return;
  }

  tbody.innerHTML = state.users
    .map((u) => {
      const isSelf = u.id === state.user.id;
      const toggleBtn =
        u.situacao === 'BLOQUEADO'
          ? `<button class="btn btn-sm btn-success" data-action="user-status" data-id="${u.id}" data-status="ATIVO">Liberar</button>`
          : `<button class="btn btn-sm btn-danger" data-action="user-status" data-id="${u.id}" data-status="BLOQUEADO" ${isSelf ? 'disabled' : ''}>Bloquear</button>`;

      return `
        <tr>
          <td>#${u.id}</td>
          <td>${escapeHtml(u.nome)}</td>
          <td>${escapeHtml(u.email)}</td>
          <td><span class="badge badge-${u.perfil}">${escapeHtml(u.perfil)}</span></td>
          <td><span class="badge badge-${u.situacao}">${escapeHtml(u.situacao)}</span></td>
          <td class="actions-cell">
            <button class="btn btn-sm btn-outline" data-action="edit-user" data-id="${u.id}">Editar</button>
            ${toggleBtn}
          </td>
        </tr>`;
    })
    .join('');
}

function openUserModal(existing = null) {
  const isEdit = Boolean(existing);
  openModal(
    isEdit ? `Editar Usuário #${existing.id}` : 'Cadastrar Novo Usuário',
    `
    <form id="modal-user-form" class="form-stack">
      <div class="field">
        <label>Nome completo</label>
        <input name="nome" value="${escapeHtml(existing?.nome || '')}" required />
      </div>
      <div class="field">
        <label>E-mail</label>
        <input name="email" type="email" value="${escapeHtml(existing?.email || '')}" required />
      </div>
      <div class="form-row">
        <div class="field">
          <label>Perfil</label>
          <select name="perfil" id="modal-user-perfil">
            ${['ADMIN', 'PSICOLOGO', 'ATENDENTE']
              .map((p) => `<option value="${p}" ${existing?.perfil === p ? 'selected' : ''}>${p}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field">
          <label>Situação</label>
          <select name="situacao">
            ${['ATIVO', 'INATIVO', 'BLOQUEADO']
              .map((s) => `<option value="${s}" ${(existing?.situacao || 'ATIVO') === s ? 'selected' : ''}>${s}</option>`)
              .join('')}
          </select>
        </div>
      </div>
      <div class="field">
        <label>${isEdit ? 'Nova senha (opcional)' : 'Senha inicial (mín. 6 caracteres)'}</label>
        <input name="senha" type="password" ${isEdit ? '' : 'required'} />
      </div>
      ${
        !isEdit
          ? `
        <div id="new-user-psych-extra" class="hidden form-stack">
          <hr />
          <div class="form-row">
            <div class="field"><label>CRP</label><input name="crp" placeholder="Ex: 03/24501" /></div>
            <div class="field"><label>Telefone</label><input name="telefone" placeholder="(71) 99999-0000" /></div>
          </div>
          <div class="field"><label>Área de atuação</label><input name="area_atuacao" placeholder="Ex: Psicologia Clínica" /></div>
        </div>`
          : ''
      }
      <div class="form-actions">
        <button type="button" class="btn btn-outline" id="modal-cancel">Cancelar</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Cadastrar'}</button>
      </div>
    </form>`
  );

  $('modal-cancel').onclick = closeModal;
  const perfilSelect = $('modal-user-perfil');
  const psychExtra = $('new-user-psych-extra');
  if (psychExtra) {
    const syncExtra = () => psychExtra.classList.toggle('hidden', perfilSelect.value !== 'PSICOLOGO');
    perfilSelect.onchange = syncExtra;
    syncExtra();
  }

  $('modal-user-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    if (isEdit && !body.senha) delete body.senha;

    try {
      if (isEdit) {
        await apiFetch(`/users/${existing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
        showToast('Usuário atualizado com sucesso.');
      } else {
        await apiFetch('/users', { method: 'POST', body: JSON.stringify(body) });
        showToast('Usuário cadastrado com sucesso.');
      }
      closeModal();
      await loadUsers();
    } catch (err) {
      showToast(err.message, true);
    }
  };
}

/* ==================== PSICÓLOGOS ==================== */
async function loadPsychologists() {
  state.psychologists = await apiFetch('/psychologists');
  const tbody = $('psychologists-table-body');

  if (!state.psychologists.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="muted">Nenhum psicólogo encontrado.</td></tr>';
    return;
  }

  tbody.innerHTML = state.psychologists
    .map((p) => {
      const canEdit =
        state.user.perfil === 'ADMIN' ||
        (state.user.perfil === 'PSICOLOGO' && state.user.psicologoId === p.id);
      return `
        <tr>
          <td><strong>${escapeHtml(p.nome)}</strong><br><small class="muted">${escapeHtml(p.email)}</small></td>
          <td>${escapeHtml(p.crp)}</td>
          <td>${escapeHtml(p.area_atuacao)}</td>
          <td>${escapeHtml(p.telefone)}</td>
          <td><span class="badge badge-${p.situacao}">${escapeHtml(p.situacao)}</span></td>
          <td>
            ${
              canEdit
                ? `<button class="btn btn-sm btn-outline" data-action="edit-psychologist" data-id="${p.id}">Editar</button>`
                : '<span class="muted">—</span>'
            }
          </td>
        </tr>`;
    })
    .join('');
}

function openPsychologistModal(existing = null) {
  const isEdit = Boolean(existing);
  openModal(
    isEdit ? `Editar Psicólogo — ${existing.nome}` : 'Cadastrar Novo Psicólogo',
    `
    <form id="modal-psych-form" class="form-stack">
      ${
        !isEdit
          ? `
        <div class="field"><label>Nome completo</label><input name="nome" required /></div>
        <div class="form-row">
          <div class="field"><label>E-mail</label><input name="email" type="email" required /></div>
          <div class="field"><label>Senha inicial</label><input name="senha" type="password" required /></div>
        </div>`
          : ''
      }
      <div class="form-row">
        <div class="field"><label>CRP</label><input name="crp" value="${escapeHtml(existing?.crp || '')}" required /></div>
        <div class="field"><label>Telefone</label><input name="telefone" value="${escapeHtml(existing?.telefone || '')}" required /></div>
      </div>
      <div class="field">
        <label>Área de atuação</label>
        <input name="area_atuacao" value="${escapeHtml(existing?.area_atuacao || '')}" placeholder="Clínica, Organizacional, Escolar..." required />
      </div>
      <div class="field">
        <label>Biografia / Abordagem</label>
        <textarea name="bio" rows="3">${escapeHtml(existing?.bio || '')}</textarea>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" id="modal-cancel">Cancelar</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Cadastrar'}</button>
      </div>
    </form>`
  );

  $('modal-cancel').onclick = closeModal;
  $('modal-psych-form').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    try {
      if (isEdit) {
        await apiFetch(`/psychologists/${existing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
        showToast('Psicólogo atualizado com sucesso.');
      } else {
        await apiFetch('/psychologists', { method: 'POST', body: JSON.stringify(body) });
        showToast('Psicólogo cadastrado com sucesso.');
      }
      closeModal();
      await loadPsychologists();
    } catch (err) {
      showToast(err.message, true);
    }
  };
}

/* ==================== CLIENTES / PACIENTES ==================== */
async function loadPatients() {
  const search = $('filter-patients-search').value.trim();
  const situacao = $('filter-patients-status').value;
  const qs = new URLSearchParams();
  if (search) qs.set('search', search);
  if (situacao) qs.set('situacao', situacao);

  state.patients = await apiFetch(`/patients?${qs.toString()}`);
  const tbody = $('patients-table-body');

  if (!state.patients.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="muted">Nenhum cliente/paciente encontrado.</td></tr>';
    return;
  }

  tbody.innerHTML = state.patients
    .map((p) => {
      const nextStatus = p.situacao === 'ATIVO' ? 'INATIVO' : 'ATIVO';
      const nextLabel = p.situacao === 'ATIVO' ? 'Inativar' : 'Reativar';
      return `
        <tr>
          <td><strong>${escapeHtml(p.nome)}</strong><br><small class="muted">${escapeHtml(p.email || 'Sem e-mail')}</small></td>
          <td>${escapeHtml(p.telefone)}</td>
          <td>${escapeHtml(p.area_demanda)}</td>
          <td>${escapeHtml(p.psicologo_nome || 'Sem vínculo')}</td>
          <td><span class="badge badge-${p.situacao}">${escapeHtml(p.situacao)}</span></td>
          <td class="actions-cell">
            <button class="btn btn-sm btn-outline" data-action="edit-patient" data-id="${p.id}">Editar</button>
            <button class="btn btn-sm ${p.situacao === 'ATIVO' ? 'btn-danger' : 'btn-success'}" data-action="patient-status" data-id="${p.id}" data-status="${nextStatus}">${nextLabel}</button>
          </td>
        </tr>`;
    })
    .join('');
}

async function openPatientModal(existing = null) {
  const isEdit = Boolean(existing);
  if (!state.psychologists.length) {
    state.psychologists = await apiFetch('/psychologists');
  }

  const psychSelectHtml =
    state.user.perfil !== 'PSICOLOGO'
      ? `
      <div class="field">
        <label>Psicólogo Vinculado</label>
        <select name="psicologo_id">
          <option value="">— Selecione —</option>
          ${state.psychologists
            .map(
              (ps) =>
                `<option value="${ps.id}" ${existing?.psicologo_id === ps.id ? 'selected' : ''}>${escapeHtml(ps.nome)} (${escapeHtml(ps.area_atuacao)})</option>`
            )
            .join('')}
        </select>
      </div>`
      : '';

  openModal(
    isEdit ? `Editar Cliente/Paciente — ${existing.nome}` : 'Cadastrar Cliente / Paciente',
    `
    <form id="modal-patient-form" class="form-stack">
      <div class="field"><label>Nome completo</label><input name="nome" value="${escapeHtml(existing?.nome || '')}" required /></div>
      <div class="form-row">
        <div class="field"><label>Telefone</label><input name="telefone" value="${escapeHtml(existing?.telefone || '')}" required /></div>
        <div class="field"><label>Data de nascimento</label><input name="data_nascimento" type="date" value="${escapeHtml(existing?.data_nascimento || '')}" required /></div>
      </div>
      <div class="form-row">
        <div class="field"><label>E-mail (opcional)</label><input name="email" type="email" value="${escapeHtml(existing?.email || '')}" /></div>
        <div class="field"><label>Documento / CPF (opcional)</label><input name="documento" value="${escapeHtml(existing?.documento || '')}" /></div>
      </div>
      <div class="field">
        <label>Área de demanda</label>
        <input name="area_demanda" value="${escapeHtml(existing?.area_demanda || 'Psicologia Clínica')}" required />
      </div>
      ${psychSelectHtml}
      <div class="field">
        <label>Observações administrativas</label>
        <textarea name="observacoes_admin" rows="2">${escapeHtml(existing?.observacoes_admin || '')}</textarea>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" id="modal-cancel">Cancelar</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Salvar' : 'Cadastrar'}</button>
      </div>
    </form>`
  );

  $('modal-cancel').onclick = closeModal;
  $('modal-patient-form').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    if (!body.psicologo_id) delete body.psicologo_id;

    try {
      if (isEdit) {
        await apiFetch(`/patients/${existing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
        showToast('Dados do cliente/paciente atualizados.');
      } else {
        await apiFetch('/patients', { method: 'POST', body: JSON.stringify(body) });
        showToast('Cliente/paciente cadastrado com sucesso.');
      }
      closeModal();
      await loadPatients();
    } catch (err) {
      showToast(err.message, true);
    }
  };
}

/* ==================== AGENDA MULTIÁREA ==================== */
async function loadAppointments() {
  const status = $('filter-appointments-status').value;
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  state.appointments = await apiFetch(`/appointments${qs}`);
  const tbody = $('appointments-table-body');

  if (!state.appointments.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="muted">Nenhum agendamento encontrado.</td></tr>';
    return;
  }

  tbody.innerHTML = state.appointments
    .map(
      (a) => `
      <tr>
        <td><strong>${escapeHtml(a.data_hora)}</strong></td>
        <td>${escapeHtml(a.paciente_nome)}</td>
        <td>${escapeHtml(a.psicologo_nome)}</td>
        <td>${escapeHtml(a.area_atendimento)}</td>
        <td><span class="badge badge-${a.modalidade}">${escapeHtml(a.modalidade)}</span></td>
        <td><span class="badge badge-${a.status_confirmacao}">${escapeHtml(a.status_confirmacao)}</span></td>
        <td class="actions-cell">
          ${a.status_confirmacao !== 'CONFIRMADO' && a.status_confirmacao !== 'REALIZADO' ? `<button class="btn btn-sm btn-info" data-action="appt-status" data-id="${a.id}" data-status="CONFIRMADO">Confirmar</button>` : ''}
          ${a.status_confirmacao !== 'REALIZADO' && a.status_confirmacao !== 'CANCELADO' ? `<button class="btn btn-sm btn-success" data-action="appt-status" data-id="${a.id}" data-status="REALIZADO">Realizar</button>` : ''}
          ${a.status_confirmacao !== 'CANCELADO' && a.status_confirmacao !== 'REALIZADO' ? `<button class="btn btn-sm btn-danger" data-action="appt-status" data-id="${a.id}" data-status="CANCELADO">Cancelar</button>` : ''}
        </td>
      </tr>`
    )
    .join('');
}

async function openAppointmentModal() {
  const [patients, psychologists] = await Promise.all([
    apiFetch('/patients?situacao=ATIVO'),
    apiFetch('/psychologists'),
  ]);

  if (!patients.length) {
    showToast('Cadastre ao menos um cliente/paciente ATIVO antes de agendar.', true);
    return;
  }

  const psychField =
    state.user.perfil !== 'PSICOLOGO'
      ? `
      <div class="field">
        <label>Psicólogo responsável</label>
        <select name="psicologo_id" required>
          ${psychologists.map((p) => `<option value="${p.id}">${escapeHtml(p.nome)} — ${escapeHtml(p.area_atuacao)}</option>`).join('')}
        </select>
      </div>`
      : '';

  openModal(
    'Novo Agendamento Multiárea',
    `
    <form id="modal-appt-form" class="form-stack">
      <div class="field">
        <label>Cliente / Paciente (ativos)</label>
        <select name="cliente_paciente_id" required>
          ${patients.map((p) => `<option value="${p.id}">${escapeHtml(p.nome)} (${escapeHtml(p.area_demanda)})</option>`).join('')}
        </select>
      </div>
      ${psychField}
      <div class="form-row">
        <div class="field"><label>Data e Hora</label><input name="data_hora" type="datetime-local" required /></div>
        <div class="field">
          <label>Modalidade</label>
          <select name="modalidade">
            <option value="PRESENCIAL">PRESENCIAL</option>
            <option value="ONLINE">ONLINE</option>
          </select>
        </div>
      </div>
      <div class="field">
        <label>Área de atendimento</label>
        <input name="area_atendimento" value="Psicologia Clínica" required />
      </div>
      <div class="field">
        <label>Observação (opcional)</label>
        <textarea name="observacao" rows="2"></textarea>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-outline" id="modal-cancel">Cancelar</button>
        <button type="submit" class="btn btn-primary">Agendar</button>
      </div>
    </form>`
  );

  $('modal-cancel').onclick = closeModal;
  $('modal-appt-form').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    try {
      await apiFetch('/appointments', { method: 'POST', body: JSON.stringify(body) });
      showToast('Agendamento criado com sucesso.');
      closeModal();
      await loadAppointments();
    } catch (err) {
      showToast(err.message, true);
    }
  };
}

/* ==================== AUDITORIA (ADMIN) ==================== */
async function loadAuditLogs() {
  const logs = await apiFetch('/audit-logs?limit=100');
  const tbody = $('audit-table-body');

  if (!logs.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="muted">Nenhum log registrado.</td></tr>';
    return;
  }

  tbody.innerHTML = logs
    .map(
      (l) => `
      <tr>
        <td>${escapeHtml(new Date(l.criado_em).toLocaleString('pt-BR'))}</td>
        <td>${escapeHtml(l.usuario_nome || 'Sistema')}<br><small class="muted">${escapeHtml(l.usuario_email || '')}</small></td>
        <td><strong>${escapeHtml(l.acao)}</strong></td>
        <td>${escapeHtml(l.entidade)}${l.entidade_id ? ` #${l.entidade_id}` : ''}</td>
        <td>${escapeHtml(l.detalhes || '')}</td>
      </tr>`
    )
    .join('');
}

/* ==================== MEU PERFIL ==================== */
async function loadProfile() {
  const { user, psychologist } = await apiFetch('/auth/me');
  $('profile-name').value = user.nome || '';
  $('profile-email').value = user.email || '';
  $('profile-password').value = '';

  const psychBox = $('profile-psych-fields');
  if (user.perfil === 'PSICOLOGO' && psychologist) {
    psychBox.classList.remove('hidden');
    $('profile-phone').value = psychologist.telefone || '';
    $('profile-area').value = psychologist.area_atuacao || '';
    $('profile-bio').value = psychologist.bio || '';
  } else {
    psychBox.classList.add('hidden');
  }
}

/* ==================== EVENTOS E BOOTSTRAP ==================== */
function bindEvents() {
  document.querySelectorAll('[data-demo-email]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('login-email').value = btn.dataset.demoEmail;
      $('login-password').value = btn.dataset.demoPass;
    });
  });

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = $('login-error');
    errorEl.classList.add('hidden');
    try {
      const result = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: $('login-email').value.trim(),
          senha: $('login-password').value,
        }),
      });
      state.token = result.token;
      state.user = result.user;
      localStorage.setItem('psicore_token', result.token);
      enterApp();
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.classList.remove('hidden');
    }
  });

  $('btn-logout').addEventListener('click', async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch (_) {}
    clearSession();
    showToast('Sessão encerrada.');
  });

  $('sidebar-nav').addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-item');
    if (btn) switchSection(btn.dataset.section);
  });

  $('modal-close').addEventListener('click', closeModal);
  $('modal-backdrop').addEventListener('click', (e) => {
    if (e.target === $('modal-backdrop')) closeModal();
  });

  $('filter-users-search').addEventListener('input', loadUsers);
  $('filter-users-status').addEventListener('change', loadUsers);
  $('btn-new-user').addEventListener('click', () => openUserModal());

  $('btn-new-psychologist').addEventListener('click', () => openPsychologistModal());

  $('filter-patients-search').addEventListener('input', loadPatients);
  $('filter-patients-status').addEventListener('change', loadPatients);
  $('btn-new-patient').addEventListener('click', () => openPatientModal());

  $('filter-appointments-status').addEventListener('change', loadAppointments);
  $('btn-new-appointment').addEventListener('click', openAppointmentModal);

  $('btn-refresh-audit').addEventListener('click', loadAuditLogs);

  $('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = { nome: $('profile-name').value.trim() };
    const newPass = $('profile-password').value;
    if (newPass) body.senha = newPass;

    if (state.user.perfil === 'PSICOLOGO') {
      body.telefone = $('profile-phone').value.trim();
      body.area_atuacao = $('profile-area').value.trim();
      body.bio = $('profile-bio').value.trim();
    }

    try {
      const updated = await apiFetch('/auth/me', { method: 'PATCH', body: JSON.stringify(body) });
      state.user.nome = updated.user.nome;
      $('sidebar-user-name').textContent = state.user.nome;
      $('profile-password').value = '';
      showToast('Perfil atualizado com sucesso.');
    } catch (err) {
      showToast(err.message, true);
    }
  });

  // Delegação de ações nas tabelas
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = Number(btn.dataset.id);

    try {
      if (action === 'edit-user') {
        const user = state.users.find((u) => u.id === id);
        if (user) openUserModal(user);
      } else if (action === 'user-status') {
        await apiFetch(`/users/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ situacao: btn.dataset.status }),
        });
        showToast(`Situação do usuário alterada para ${btn.dataset.status}.`);
        await loadUsers();
      } else if (action === 'edit-psychologist') {
        const psych = state.psychologists.find((p) => p.id === id);
        if (psych) openPsychologistModal(psych);
      } else if (action === 'edit-patient') {
        const patient = state.patients.find((p) => p.id === id);
        if (patient) openPatientModal(patient);
      } else if (action === 'patient-status') {
        await apiFetch(`/patients/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ situacao: btn.dataset.status }),
        });
        showToast(`Situação do cliente/paciente alterada para ${btn.dataset.status}.`);
        await loadPatients();
      } else if (action === 'appt-status') {
        await apiFetch(`/appointments/${id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status_confirmacao: btn.dataset.status }),
        });
        showToast(`Agendamento marcado como ${btn.dataset.status}.`);
        await loadAppointments();
      }
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

async function enterApp() {
  $('login-view').classList.add('hidden');
  $('app-view').classList.remove('hidden');
  applyRoleVisibility();
  await switchSection('dashboard');
}

async function bootstrap() {
  bindEvents();
  if (!state.token) return;
  try {
    const { user } = await apiFetch('/auth/me');
    state.user = {
      id: user.id,
      nome: user.nome,
      email: user.email,
      perfil: user.perfil,
      situacao: user.situacao,
      psicologoId: user.psicologo_id,
    };
    await enterApp();
  } catch (_) {
    clearSession();
  }
}

bootstrap();