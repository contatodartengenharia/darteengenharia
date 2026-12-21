'use strict'

const $ = sel => document.querySelector(sel)
const TITLES = { dashboard: 'Dashboard', services: 'Serviços', portfolio: 'Portfólio', leads: 'Mensagens', account: 'Senha' }
const STATUS = { new: ['badge-new', '● Nova'], read: ['badge-read', 'Lida'], done: ['badge-done', '✓ Respondida'] }

let csrf = null
let needsSetup = false
let data = { services: [], projects: [], messages: [] }
let screen = 'dashboard'
let openProjectId = null

/* Monta elementos sem innerHTML: textos de visitantes nunca viram código. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value)
    else if (key in node) node[key] = value
    else node.setAttribute(key, value)
  }
  node.append(...children.flat().filter(c => c !== null && c !== false))
  return node
}
const button = (label, cls, onclick) => el('button', { type: 'button', className: 'btn ' + cls, onclick }, label)

function toast(message, error = false) {
  const t = el('div', { className: 'toast' + (error ? ' error' : ''), role: 'status' }, message)
  document.body.append(t)
  setTimeout(() => t.remove(), error ? 5000 : 2500)
}

async function api(action, body) {
  const options = {}
  if (body !== undefined) {
    options.method = 'POST'
    options.headers = csrf ? { 'X-CSRF-Token': csrf } : {}
    if (body instanceof FormData) options.body = body
    else {
      options.headers['Content-Type'] = 'application/json'
      options.body = JSON.stringify(body)
    }
  }
  const res = await fetch('/api/admin.php?action=' + action, options)
  const json = await res.json().catch(() => null)
  if (!res.ok || !json) {
    if (res.status === 401 && action !== 'login') showLogin()
    throw new Error(json?.error || 'O servidor não respondeu. Tente novamente.')
  }
  return json
}

/* Executa uma ação, recarrega os dados e avisa o resultado. */
async function run(task, success) {
  try {
    await task()
    data = await api('data')
    render()
    if (success) toast('✓ ' + success)
    return true
  } catch (error) {
    toast(error.message, true)
    return false
  }
}

/* ── Fotos ── */
function pickFiles(multiple) {
  return new Promise(resolve => {
    const input = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple })
    input.onchange = () => resolve(Array.from(input.files))
    input.click()
  })
}

/* Reduz a foto no próprio aparelho antes de enviar. */
async function shrink(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height))
  const canvas = el('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) })
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.85))
}

async function upload(file) {
  const form = new FormData()
  form.append('file', await shrink(file), 'foto')
  return (await api('upload', form)).path
}

async function withUpload(task) {
  toast('Enviando foto…')
  try { await task() } catch (error) { toast(error.message, true) }
}

/* ── Modal ── */
function openModal(title, ...body) {
  $('#modal .modal').replaceChildren(
    el('div', { className: 'modal-header' },
      el('div', { className: 'modal-title' }, title),
      el('button', { type: 'button', className: 'modal-close', onclick: closeModal, 'aria-label': 'Fechar' }, '✕')),
    ...body)
  $('#modal').classList.add('open')
}
function closeModal() { $('#modal').classList.remove('open') }

function field(label, input) {
  return el('div', { className: 'form-group' }, el('label', { className: 'form-label' }, label, input))
}
const textInput = (value, maxLength, type = 'text') => el('input', { className: 'form-input', type, value, maxLength })
const textArea = (value, maxLength, rows = 3) => el('textarea', { className: 'form-textarea', value, maxLength, rows })

/* ── Telas ── */
const header = (title, ...actions) =>
  el('div', { className: 'section-header' }, el('div', { className: 'section-title' }, title), el('div', {}, actions))

const when = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
const badge = status => el('span', { className: 'badge ' + STATUS[status][0] }, STATUS[status][1])

function messageTable(messages) {
  if (!messages.length) return el('div', { className: 'table-wrap empty' }, 'Nenhuma mensagem recebida ainda.')
  return el('div', { className: 'table-wrap' }, el('table', {},
    el('thead', {}, el('tr', {}, ['Nome', 'Telefone', 'Mensagem', 'Data', 'Status', ''].map(h => el('th', {}, h)))),
    el('tbody', {}, messages.map(m => el('tr', {},
      el('td', {}, el('strong', {}, m.name), el('span', { className: 'muted-sm' }, m.email)),
      el('td', {}, m.phone || '—'),
      el('td', { className: 'cell-msg' }, m.message),
      el('td', {}, when(m.createdAt)),
      el('td', {}, badge(m.status)),
      el('td', {}, button('Ver', 'btn-sm ' + (m.status === 'new' ? 'btn-primary' : 'btn-ghost'), () => openMessage(m))))))))
}

function stat(label, value, info, highlight) {
  return el('div', { className: 'stat-card' + (highlight ? ' highlight' : '') },
    el('div', { className: 'label' }, label),
    el('div', { className: 'value' }, String(value)),
    el('div', { className: 'sub-info' }, info))
}

const screens = {
  dashboard() {
    const { services, projects, messages } = data
    const photos = projects.reduce((n, p) => n + 1 + p.gallery.length, 0)
    return [
      el('div', { className: 'stat-grid' },
        stat('Mensagens novas', messages.filter(m => m.status === 'new').length, 'Aguardando leitura', true),
        stat('Serviços ativos', services.filter(s => s.active).length, 'de ' + services.length),
        stat('Fotos no portfólio', photos, projects.length + ' projeto(s)'),
        stat('Total de mensagens', messages.length, 'Desde o lançamento')),
      header('Mensagens recentes', button('Ver todas →', 'btn-ghost btn-sm', () => show('leads'))),
      messageTable(messages.slice(0, 5)),
    ]
  },

  services() {
    return [
      header('Gerenciar serviços'),
      el('div', { className: 'services-grid' }, data.services.map(s => el('div', { className: 'service-card' },
        el('div', { className: 'card-top' },
          el('div', { className: 'card-title' }, s.title),
          el('button', {
            type: 'button', className: 'toggle', 'aria-pressed': String(s.active),
            title: s.active ? 'Visível no site' : 'Oculto no site',
            onclick: () => run(() => api('service', { ...s, active: !s.active }), s.active ? 'Serviço ocultado' : 'Serviço visível'),
          }, el('div', { className: 'toggle-track' + (s.active ? ' on' : '') }, el('div', { className: 'toggle-thumb' })))),
        el('div', { className: 'card-desc' }, s.description),
        el('div', { className: 'card-actions' }, button('✏️ Editar', 'btn-ghost btn-sm', () => editService(s)))))),
    ]
  },

  portfolio() {
    const project = data.projects.find(p => p.id === openProjectId)
    if (project) return projectDetail(project)
    return [
      header('Projetos do portfólio', button('+ Novo projeto', 'btn-primary btn-sm', newProject)),
      el('div', { className: 'portfolio-grid' },
        data.projects.map(p => el('div', { className: 'portfolio-card' },
          el('div', { className: 'portfolio-img' },
            el('img', { src: p.cover, alt: p.title }),
            el('span', { className: 'img-count' }, `🖼 ${1 + p.gallery.length} fotos`)),
          el('div', { className: 'portfolio-body' },
            el('div', { className: 'p-title' }, p.title),
            el('div', { className: 'p-sub' }, p.subtitle),
            el('div', { className: 'p-actions' },
              button('Gerenciar →', 'btn-primary btn-sm', () => { openProjectId = p.id; render() }),
              el('button', { type: 'button', className: 'btn btn-sm btn-danger', onclick: () => deleteProject(p), 'aria-label': 'Excluir projeto' }, '🗑'))))),
        el('button', { type: 'button', className: 'upload-card', onclick: newProject },
          el('div', { className: 'upload-icon' }, '📁'),
          el('div', { className: 'upload-label' }, 'Criar novo projeto'))),
    ]
  },

  leads() {
    return [
      header('Mensagens recebidas', el('a', { className: 'btn btn-ghost btn-sm', href: '/api/admin.php?action=export' }, '⬇ Exportar CSV')),
      messageTable(data.messages),
    ]
  },

  account() {
    const current = textInput('', 72, 'password')
    const password = textInput('', 72, 'password')
    const form = el('form', {
      className: 'gallery-block', style: 'max-width:420px',
      onsubmit: async e => {
        e.preventDefault()
        if (await run(() => api('password', { current: current.value, password: password.value }), 'Senha alterada')) form.reset()
      },
    },
    field('Senha atual', current),
    field('Nova senha (mínimo 8 caracteres)', password),
    el('button', { className: 'btn btn-primary' }, 'Alterar senha'))
    return [header('Alterar senha'), form]
  },
}

/* ── Serviços ── */
function editService(s) {
  const title = textInput(s.title, 80)
  const description = textArea(s.description, 300)
  const detail = textArea(s.detail, 800, 5)
  const includes = textArea(s.includes.join('\n'), 4000, 7)
  openModal('Editar serviço',
    field('Título', title),
    field('Descrição curta (card fechado)', description),
    field('Detalhamento (card expandido)', detail),
    field('O que está incluso (um item por linha)', includes),
    el('div', { className: 'modal-footer' },
      button('Cancelar', 'btn-ghost', closeModal),
      button('💾 Salvar alterações', 'btn-primary', async () => {
        const changed = { ...s, title: title.value, description: description.value, detail: detail.value, includes: includes.value.split('\n') }
        if (await run(() => api('service', changed), 'Alterações salvas')) closeModal()
      })))
}

/* ── Portfólio ── */
const saveProject = (project, success) => run(() => api('project', project), success)

function projectDetail(p) {
  const title = textInput(p.title, 80)
  const subtitle = textInput(p.subtitle, 120)

  const replaceCover = async () => {
    const [file] = await pickFiles(false)
    if (file) withUpload(async () => saveProject({ ...p, cover: await upload(file) }, 'Capa atualizada'))
  }
  const addPhotos = async () => {
    const files = await pickFiles(true)
    if (files.length) withUpload(async () => {
      const gallery = [...p.gallery]
      for (const file of files) gallery.push(await upload(file))
      await saveProject({ ...p, gallery }, 'Fotos adicionadas')
    })
  }
  const replacePhoto = async i => {
    const [file] = await pickFiles(false)
    if (file) withUpload(async () => saveProject({ ...p, gallery: p.gallery.with(i, await upload(file)) }, 'Foto substituída'))
  }
  const removePhoto = i => {
    if (confirm('Remover esta foto?')) saveProject({ ...p, gallery: p.gallery.toSpliced(i, 1) }, 'Foto removida')
  }

  return [
    el('div', { className: 'breadcrumb' },
      button('← Portfólio', 'btn-ghost btn-sm', () => { openProjectId = null; render() })),
    el('div', { className: 'project-detail-layout' },
      el('div', { className: 'cover-block' },
        el('img', { className: 'cover-img', src: p.cover, alt: 'Capa do projeto' }),
        el('div', { className: 'cover-body' },
          el('div', { className: 'cover-label' }, 'Foto de capa'),
          button('🔄 Trocar capa', 'btn-ghost btn-sm', replaceCover),
          el('div', { style: 'margin-top:16px' }, field('Nome do projeto', title), field('Descrição curta', subtitle)),
          button('💾 Salvar textos', 'btn-primary btn-sm', () => saveProject({ ...p, title: title.value, subtitle: subtitle.value }, 'Projeto atualizado')))),
      el('div', { className: 'gallery-block' },
        el('div', { className: 'gallery-header' },
          el('div', { className: 'gallery-title' }, 'Galeria de fotos'),
          button('+ Adicionar foto', 'btn-primary btn-sm', addPhotos)),
        el('div', { className: 'gallery-grid' },
          p.gallery.map((src, i) => el('div', { className: 'gallery-item' },
            el('img', { src, alt: `Foto ${i + 1}` }),
            el('div', { className: 'item-overlay' },
              el('button', { type: 'button', className: 'item-btn replace', onclick: () => replacePhoto(i) }, '🔄 Trocar'),
              el('button', { type: 'button', className: 'item-btn del', onclick: () => removePhoto(i), 'aria-label': 'Remover' }, '🗑')))),
          el('button', { type: 'button', className: 'gallery-add', onclick: addPhotos }, el('span', {}, '📤'), el('p', {}, 'Adicionar foto'))))),
  ]
}

function deleteProject(p) {
  if (confirm(`Excluir o projeto "${p.title}" e as fotos enviadas pelo painel?`)) {
    run(() => api('projectDelete', { id: p.id }), 'Projeto excluído')
  }
}

function newProject() {
  const name = textInput('', 80)
  const subtitle = textInput('', 120)
  let cover = null
  const gallery = []

  const coverLabel = el('span', { className: 'muted-sm' }, 'Nenhuma foto escolhida (obrigatória)')
  const galleryLabel = el('span', { className: 'muted-sm' }, 'Nenhuma foto escolhida')

  const create = button('✓ Criar projeto', 'btn-gold', async () => {
    if (!name.value.trim() || !cover) return toast('Informe o nome e a foto de capa.', true)
    create.disabled = true
    create.textContent = 'Enviando fotos…'
    const ok = await run(async () => {
      const project = { title: name.value, subtitle: subtitle.value, cover: await upload(cover), gallery: [] }
      for (const file of gallery) project.gallery.push(await upload(file))
      await api('project', project)
    }, 'Projeto criado')
    if (ok) return closeModal()
    create.disabled = false
    create.textContent = '✓ Criar projeto'
  })

  openModal('Novo projeto',
    field('Nome do projeto', name),
    field('Descrição curta', subtitle),
    el('div', { className: 'form-group' },
      button('🖼 Escolher capa', 'btn-ghost btn-sm', async () => {
        const [file] = await pickFiles(false)
        if (file) { cover = file; coverLabel.textContent = file.name }
      }), coverLabel),
    el('div', { className: 'form-group' },
      button('📤 Adicionar fotos à galeria', 'btn-ghost btn-sm', async () => {
        gallery.push(...await pickFiles(true))
        galleryLabel.textContent = gallery.length + ' foto(s) escolhida(s)'
      }), galleryLabel),
    el('div', { className: 'modal-footer' }, button('Cancelar', 'btn-ghost', closeModal), create))
}

/* ── Mensagens ── */
function openMessage(m) {
  const digits = m.phone.replace(/\D/g, '')
  const meta = (label, value) => el('div', { className: 'meta-item' },
    el('div', { className: 'meta-label' }, label), el('div', { className: 'meta-value' }, value))
  const setStatus = (status, label) => button(label, 'btn-ghost btn-sm', async () => {
    if (await run(() => api('message', { id: m.id, status }), 'Status atualizado')) closeModal()
  })

  openModal('Mensagem de ' + m.name,
    el('div', { className: 'meta-row' }, meta('Telefone', m.phone || '—'), meta('E-mail', m.email), meta('Recebida', when(m.createdAt))),
    el('div', { className: 'lead-msg' }, m.message),
    el('div', { className: 'modal-footer footer-actions' },
      button('Excluir', 'btn-danger btn-sm', async () => {
        if (confirm('Excluir esta mensagem?') && await run(() => api('messageDelete', { id: m.id }), 'Mensagem excluída')) closeModal()
      }),
      setStatus('new', 'Marcar como nova'),
      setStatus('done', 'Marcar como respondida'),
      el('a', { className: 'btn btn-ghost btn-sm', href: 'mailto:' + m.email }, '✉ E-mail'),
      digits.length >= 10 && el('a', {
        className: 'btn btn-gold', target: '_blank', rel: 'noopener noreferrer',
        href: 'https://wa.me/' + (digits.length <= 11 ? '55' + digits : digits),
      }, '💬 WhatsApp')))

  if (m.status === 'new') run(() => api('message', { id: m.id, status: 'read' }))
}

/* ── Navegação ── */
function render() {
  $('#page-title').textContent = TITLES[screen]
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.screen === screen))
  const unread = data.messages.filter(m => m.status === 'new').length
  $('#badge').textContent = unread
  $('#badge').hidden = !unread
  $('#content').replaceChildren(...screens[screen]())
}

function show(name) {
  screen = name
  openProjectId = null
  render()
}

function showLogin() {
  closeModal()
  $('#app').hidden = true
  $('#login-screen').hidden = false
  document.querySelectorAll('.setup-only').forEach(node => {
    node.hidden = !needsSetup
    node.querySelector('input').required = needsSetup
  })
  $('#login-subtitle').textContent = needsSetup ? 'Primeiro acesso' : 'Painel Administrativo'
  $('#login-button').textContent = needsSetup ? 'Criar acesso' : 'Entrar'
}

async function start() {
  const status = await api('status')
  needsSetup = status.needsSetup
  csrf = status.csrf
  if (!status.authed) return showLogin()
  data = await api('data')
  $('#user-name').textContent = status.name
  $('#avatar').textContent = status.name.charAt(0).toUpperCase()
  $('#today').textContent = new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
  $('#login-screen').hidden = true
  $('#app').hidden = false
  render()
}

$('#login-form').addEventListener('submit', async e => {
  e.preventDefault()
  $('#login-error').textContent = ''
  $('#login-button').disabled = true
  try {
    await api(needsSetup ? 'setup' : 'login', Object.fromEntries(new FormData(e.target)))
    e.target.reset()
    await start()
  } catch (error) {
    $('#login-error').textContent = error.message
  }
  $('#login-button').disabled = false
})
$('#logout').addEventListener('click', async () => {
  await api('logout', {}).catch(() => {})
  csrf = null
  showLogin()
})
document.querySelectorAll('.nav-item').forEach(n => n.addEventListener('click', () => show(n.dataset.screen)))
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal() })

/* Busca mensagens novas sozinho enquanto o painel está aberto na tela. */
setInterval(async () => {
  if ($('#app').hidden || document.hidden) return
  const fresh = await api('data').catch(() => null)
  if (!fresh || JSON.stringify(fresh.messages) === JSON.stringify(data.messages)) return
  data.messages = fresh.messages
  // Só redesenha as telas que mostram mensagens, para não atrapalhar quem está editando.
  const unread = data.messages.filter(m => m.status === 'new').length
  $('#badge').textContent = unread
  $('#badge').hidden = !unread
  if ((screen === 'dashboard' || screen === 'leads') && !$('#modal').classList.contains('open')) render()
}, 10000)

start().catch(error => {
  showLogin()
  $('#login-error').textContent = error.message
})
