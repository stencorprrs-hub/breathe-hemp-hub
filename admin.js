const ADMIN_SESSION_KEY = 'breatheAdminSession';
const ADMIN_STORE_KEY = 'breatheAdminData';
const ADMIN_PASSWORD_HASH = '458b15bdae9bf8d8b20f6326e25441f5e3d8128dc7b1c5cd5ed347596d80abd8'; // BreatheAdmin2026!

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const schema = {
  leads: ['name', 'email', 'phone', 'source', 'status', 'value', 'createdAt', 'notes'],
  newsletter: ['name', 'email', 'segment', 'status', 'createdAt'],
  contacts: ['name', 'email', 'topic', 'priority', 'status', 'createdAt', 'message'],
  projects: ['title', 'category', 'status', 'featured', 'image', 'updatedAt'],
  posts: ['title', 'author', 'status', 'category', 'updatedAt']
};

const labels = {
  leads: 'Leads',
  newsletter: 'Newsletter Subscribers',
  contacts: 'Contact Requests',
  projects: 'Project Gallery',
  posts: 'Blog Posts'
};

const storageAdapter = {
  async load() {
    const cached = localStorage.getItem(ADMIN_STORE_KEY);
    if (cached) return JSON.parse(cached);

    const response = await fetch('data/admin-data.json');
    const seed = await response.json();
    localStorage.setItem(ADMIN_STORE_KEY, JSON.stringify(seed));
    return seed;
  },
  async save(data) {
    localStorage.setItem(ADMIN_STORE_KEY, JSON.stringify(data));
    return data;
  }
};

let state = { data: null, currentSection: 'home', editContext: null };

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hashBuffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hasSession() {
  const session = JSON.parse(sessionStorage.getItem(ADMIN_SESSION_KEY) || 'null');
  return session && session.expiresAt > Date.now();
}

function setSession() {
  sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ expiresAt: Date.now() + 1000 * 60 * 60 * 8 }));
}

function protectDashboard() {
  $('.admin-login').hidden = hasSession();
  $('.admin-shell').hidden = !hasSession();
}

async function login(event) {
  event.preventDefault();
  const password = $('#admin-password').value;
  const hash = await sha256(password);
  if ($('#admin-email').value.trim().toLowerCase() === 'admin@breathehemphub.com' && hash === ADMIN_PASSWORD_HASH) {
    setSession();
    $('#login-error').textContent = '';
    protectDashboard();
    await initDashboard();
  } else {
    $('#login-error').textContent = 'Invalid admin credentials. Use the private Breathe admin account.';
  }
}

async function initDashboard() {
  if (state.data) return render();
  state.data = await storageAdapter.load();
  render();
}

function render() {
  renderStats();
  renderSection(state.currentSection);
  $$('.admin-nav button').forEach((button) => button.classList.toggle('active', button.dataset.section === state.currentSection));
}

function renderStats() {
  const stats = [
    ['Open Leads', state.data.leads.filter((lead) => lead.status !== 'Closed').length],
    ['Subscribers', state.data.newsletter.filter((sub) => sub.status === 'Active').length],
    ['Open Requests', state.data.contacts.filter((item) => item.status !== 'Closed').length],
    ['Published Posts', state.data.posts.filter((post) => post.status === 'Published').length]
  ];
  $('#admin-stats').innerHTML = stats.map(([label, value]) => `<article><span>${label}</span><strong>${value}</strong></article>`).join('');
}

function renderSection(section) {
  const panel = $('#admin-panel');
  if (section === 'home') {
    panel.innerHTML = `<div class="panel-head"><div><p class="eyebrow">Command Center</p><h2>Dashboard Home</h2><p>Monitor Breathe Hemp Hub operations, content, and incoming opportunities from one local JSON-backed workspace.</p></div></div>${activityHtml()}`;
    return;
  }
  if (section === 'settings') {
    const settings = state.data.settings;
    panel.innerHTML = `<div class="panel-head"><div><p class="eyebrow">Admin Controls</p><h2>Settings</h2><p>Database-ready site preferences currently persisted in local JSON storage.</p></div><button class="admin-action" data-action="reset">Reload Seed Data</button></div><div class="settings-grid">${Object.entries(settings).map(([key, value]) => `<label>${key}<input data-setting="${key}" value="${value}" /></label>`).join('')}</div><p class="adapter-note">Future database migration: keep the same collection names and swap <code>storageAdapter</code> for an authenticated API adapter.</p>`;
    return;
  }
  panel.innerHTML = tableHtml(section);
}

function activityHtml() {
  const lead = state.data.leads[0];
  const contact = state.data.contacts[0];
  const project = state.data.projects.find((item) => item.featured);
  return `<div class="activity-grid"><article><h3>Priority Lead</h3><p><strong>${lead.name}</strong> · ${lead.source}</p><span>${lead.notes}</span></article><article><h3>Latest Inquiry</h3><p><strong>${contact.topic}</strong> from ${contact.name}</p><span>${contact.message}</span></article><article><h3>Featured Project</h3><p><strong>${project.title}</strong></p><span>${project.category} · ${project.status}</span></article></div>`;
}

function tableHtml(section) {
  const fields = schema[section];
  return `<div class="panel-head"><div><p class="eyebrow">Manage</p><h2>${labels[section]}</h2><p>Add, edit, and track records locally. Changes are saved to browser JSON storage.</p></div><button class="admin-action" data-action="new" data-section="${section}">Add New</button></div><div class="admin-table-wrap"><table><thead><tr>${fields.slice(0, 5).map((field) => `<th>${field}</th>`).join('')}<th>Actions</th></tr></thead><tbody>${state.data[section].map((record) => `<tr>${fields.slice(0, 5).map((field) => `<td>${formatValue(record[field])}</td>`).join('')}<td><button data-action="edit" data-section="${section}" data-id="${record.id}">Edit</button><button data-action="delete" data-section="${section}" data-id="${record.id}">Delete</button></td></tr>`).join('')}</tbody></table></div>`;
}

function formatValue(value) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value || '—';
}

function openEditor(section, id = null) {
  const fields = schema[section];
  const record = id ? state.data[section].find((item) => item.id === id) : {};
  state.editContext = { section, id };
  $('#modal-title').textContent = id ? `Edit ${labels[section]}` : `Add ${labels[section]}`;
  $('#modal-fields').innerHTML = fields.map((field) => `<label>${field}<${field.includes('notes') || field.includes('message') ? 'textarea' : 'input'} name="${field}" value="${record[field] ?? ''}">${field.includes('notes') || field.includes('message') ? (record[field] ?? '') + '</textarea>' : ''}</label>`).join('');
  $('#admin-modal').showModal();
}

async function saveEditor(event) {
  event.preventDefault();
  const { section, id } = state.editContext;
  const form = new FormData(event.target);
  const payload = Object.fromEntries(form.entries());
  payload.featured = payload.featured === 'true' || payload.featured === 'Yes';
  if (id) {
    state.data[section] = state.data[section].map((record) => record.id === id ? { ...record, ...payload } : record);
  } else {
    state.data[section].unshift({ id: `${section}-${Date.now()}`, ...payload });
  }
  await storageAdapter.save(state.data);
  $('#admin-modal').close();
  render();
}

async function handlePanelClick(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const { action, section, id } = button.dataset;
  if (action === 'new') openEditor(section);
  if (action === 'edit') openEditor(section, id);
  if (action === 'delete') {
    state.data[section] = state.data[section].filter((record) => record.id !== id);
    await storageAdapter.save(state.data);
    render();
  }
  if (action === 'reset') {
    localStorage.removeItem(ADMIN_STORE_KEY);
    state.data = await storageAdapter.load();
    render();
  }
}

async function saveSettings(event) {
  if (!event.target.dataset.setting) return;
  state.data.settings[event.target.dataset.setting] = event.target.value;
  await storageAdapter.save(state.data);
}

$('#login-form').addEventListener('submit', login);
$('#logout').addEventListener('click', () => { sessionStorage.removeItem(ADMIN_SESSION_KEY); protectDashboard(); });
$('#admin-panel').addEventListener('click', handlePanelClick);
$('#admin-panel').addEventListener('change', saveSettings);
$('#modal-form').addEventListener('submit', saveEditor);
$('#modal-cancel').addEventListener('click', () => $('#admin-modal').close());
$$('.admin-nav button').forEach((button) => button.addEventListener('click', () => { state.currentSection = button.dataset.section; render(); }));

protectDashboard();
if (hasSession()) initDashboard();
