import './style.css'
import { createClient } from '@supabase/supabase-js'

// Las claves NO están en el código: vienen de variables de entorno (Vercel o archivo .env local).
const URL_SUPABASE = import.meta.env.VITE_SUPABASE_URL
const CLAVE_PUBLICA = import.meta.env.VITE_SUPABASE_ANON_KEY

const $ = (id) => document.getElementById(id)

if (!URL_SUPABASE || !CLAVE_PUBLICA) {
  document.getElementById('app').textContent =
    'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en las variables de entorno.'
  throw new Error('Faltan variables de entorno de Supabase')
}

const supabase = createClient(URL_SUPABASE, CLAVE_PUBLICA)

const MAX_MIN_COBRABLES = 600 // máximo legal: 10 horas al día
const estado = {
  usuario: null,
  ajustes: { precio_hora: 40, franquicia_min: 60 },
  abierta: null,
  crono: null,
  listo: false,
}

/* ---------- utilidades ---------- */
const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const fechaHora = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const soloHora = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' })
const nombreMes = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' })

function minutosEntre(a, b) {
  return Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000))
}
function hhmm(min) {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${h} h ${String(m).padStart(2, '0')} min`
}
function minCobrables(min) {
  return Math.min(Math.max(0, min - Number(estado.ajustes.franquicia_min)), MAX_MIN_COBRABLES)
}
function euros(minCob) {
  return (minCob / 60) * Number(estado.ajustes.precio_hora)
}
function aInputLocal(fecha) {
  const d = new Date(fecha)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
function mesActual() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
function rangoMes(valor) {
  const [a, m] = valor.split('-').map(Number)
  return { desde: new Date(a, m - 1, 1), hasta: new Date(a, m, 1) }
}
function el(etiqueta, props = {}, ...hijos) {
  const n = document.createElement(etiqueta)
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v)
    else n.setAttribute(k, v)
  }
  for (const h of hijos) n.append(h instanceof Node ? h : document.createTextNode(String(h)))
  return n
}
let temporizadorAviso
function avisar(texto, error = false) {
  const a = $('aviso')
  a.textContent = texto
  a.classList.toggle('error', error)
  a.classList.remove('oculto')
  clearTimeout(temporizadorAviso)
  temporizadorAviso = setTimeout(() => a.classList.add('oculto'), 4000)
}
function mostrar(vista) {
  for (const v of ['vista-entrar', 'vista-app']) $(v).classList.toggle('oculto', v !== vista)
  $('btn-salir').classList.toggle('oculto', vista !== 'vista-app')
}

/* ---------- entrar / registrarse ---------- */
$('form-entrar').addEventListener('submit', async (e) => {
  e.preventDefault()
  const { error } = await supabase.auth.signInWithPassword({ email: $('correo').value.trim(), password: $('clave').value })
  if (error) avisar('No se pudo entrar: revisa el correo y la contraseña.', true)
})
$('btn-registro').addEventListener('click', async () => {
  const form = $('form-entrar')
  if (!form.reportValidity()) return
  const { data, error } = await supabase.auth.signUp({
    email: $('correo').value.trim(),
    password: $('clave').value,
    options: { emailRedirectTo: window.location.origin },
  })
  if (error) return avisar('No se pudo crear la cuenta: ' + error.message, true)
  if (!data.session) avisar('Cuenta creada. Revisa tu correo y pulsa el enlace para activarla.')
})
$('btn-salir').addEventListener('click', () => supabase.auth.signOut())

supabase.auth.onAuthStateChange((_evento, sesion) => {
  const nuevo = sesion?.user ?? null
  if (estado.listo && nuevo?.id === estado.usuario?.id) return
  estado.listo = true
  estado.usuario = nuevo
  // setTimeout evita llamar a Supabase dentro del propio aviso de sesión
  setTimeout(() => (nuevo ? iniciarApp() : salirApp()), 0)
})

function salirApp() {
  clearInterval(estado.crono)
  estado.abierta = null
  $('form-entrar').reset()
  mostrar('vista-entrar')
}

async function iniciarApp() {
  mostrar('vista-app')
  $('mes-esperas').value = mesActual()
  $('mes-informe').value = mesActual()
  await cargarAjustes()
  await cargarRegistrar()
}

/* ---------- pestañas ---------- */
document.querySelectorAll('.pestana').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('.pestana').forEach((x) => x.classList.toggle('activa', x === b))
    for (const p of ['registrar', 'esperas', 'informe', 'ajustes']) $('p-' + p).classList.toggle('oculto', p !== b.dataset.p)
    if (b.dataset.p === 'registrar') cargarRegistrar()
    if (b.dataset.p === 'esperas') cargarEsperas()
    if (b.dataset.p === 'informe') cargarInforme()
  })
)

/* ---------- ajustes ---------- */
async function cargarAjustes() {
  const { data, error } = await supabase.from('ajustes').select('precio_hora, franquicia_min').maybeSingle()
  if (error) return avisar('No se pudieron leer los ajustes.', true)
  if (data) estado.ajustes = data
  $('precio-hora').value = estado.ajustes.precio_hora
  $('franquicia').value = estado.ajustes.franquicia_min
}
$('form-ajustes').addEventListener('submit', async (e) => {
  e.preventDefault()
  const fila = {
    user_id: estado.usuario.id,
    precio_hora: Number($('precio-hora').value),
    franquicia_min: Math.round(Number($('franquicia').value)),
  }
  const { error } = await supabase.from('ajustes').upsert(fila)
  if (error) return avisar('No se pudieron guardar los ajustes.', true)
  estado.ajustes = fila
  avisar('Ajustes guardados.')
})

/* ---------- registrar: LLEGO / SALGO ---------- */
async function cargarRegistrar() {
  clearInterval(estado.crono)
  const { data, error } = await supabase
    .from('esperas').select('*').is('salida', null)
    .order('llegada', { ascending: false }).limit(1)
  if (error) return avisar('No se pudieron leer tus esperas.', true)
  estado.abierta = data[0] ?? null
  $('form-llego').classList.toggle('oculto', !!estado.abierta)
  $('espera-abierta').classList.toggle('oculto', !estado.abierta)
  if (estado.abierta) {
    const a = estado.abierta
    $('ea-cliente').textContent = `${a.cliente} · ${a.tipo}`
    $('ea-desde').textContent = 'Desde ' + fechaHora.format(new Date(a.llegada))
    const pintar = () => {
      const seg = Math.max(0, Math.floor((Date.now() - new Date(a.llegada)) / 1000))
      const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60
      $('ea-crono').textContent = `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      $('ea-euros').textContent = 'Te está costando ' + eur.format(euros(minCobrables(Math.floor(seg / 60))))
    }
    pintar()
    estado.crono = setInterval(pintar, 1000)
  } else {
    await cargarClientes()
  }
}
async function cargarClientes() {
  const { data } = await supabase.from('esperas').select('cliente').order('llegada', { ascending: false }).limit(200)
  const unicos = [...new Set((data ?? []).map((r) => r.cliente))]
  $('lista-clientes').replaceChildren(...unicos.map((c) => el('option', { value: c })))
}
$('form-llego').addEventListener('submit', async (e) => {
  e.preventDefault()
  const tipo = document.querySelector('input[name="tipo"]:checked').value
  const { error } = await supabase.from('esperas').insert({ cliente: $('cliente').value.trim(), tipo })
  if (error) return avisar('No se pudo guardar la llegada.', true)
  $('cliente').value = ''
  avisar('Llegada apuntada. Pulsa SALGO cuando termines.')
  cargarRegistrar()
})
$('btn-salgo').addEventListener('click', async () => {
  if (!estado.abierta) return
  const { error } = await supabase.from('esperas').update({ salida: new Date().toISOString() }).eq('id', estado.abierta.id)
  if (error) return avisar('No se pudo guardar la salida.', true)
  const min = minutosEntre(estado.abierta.llegada, new Date())
  avisar(`Espera de ${hhmm(min)} guardada.`)
  cargarRegistrar()
})

/* ---------- lista de esperas ---------- */
async function esperasDelMes(valorMes) {
  const { desde, hasta } = rangoMes(valorMes)
  const { data, error } = await supabase
    .from('esperas').select('*')
    .gte('llegada', desde.toISOString()).lt('llegada', hasta.toISOString())
    .order('llegada', { ascending: false })
  if (error) { avisar('No se pudieron leer tus esperas.', true); return [] }
  return data
}
async function cargarEsperas() {
  const filas = await esperasDelMes($('mes-esperas').value || mesActual())
  const lista = $('lista-esperas')
  if (!filas.length) return lista.replaceChildren(el('li', { class: 'vacio' }, 'No hay esperas este mes.'))
  lista.replaceChildren(...filas.map((r) => {
    const abierta = !r.salida
    const min = abierta ? null : minutosEntre(r.llegada, r.salida)
    return el('li', { class: 'item' },
      el('div', {},
        el('strong', {}, r.cliente), ' · ', r.tipo,
        el('br'),
        el('small', {}, fechaHora.format(new Date(r.llegada)), abierta ? ' · en curso' : ` → ${soloHora.format(new Date(r.salida))}`)),
      el('div', { class: 'derecha' },
        abierta ? '' : el('span', {}, hhmm(min)),
        el('button', { class: 'enlace', type: 'button', onclick: () => abrirEditar(r) }, 'Corregir'))
    )
  }))
}
$('mes-esperas').addEventListener('change', cargarEsperas)

/* ---------- corregir / borrar ---------- */
let editando = null
function abrirEditar(r) {
  editando = r
  $('ed-cliente').value = r.cliente
  $('ed-tipo').value = r.tipo
  $('ed-llegada').value = aInputLocal(r.llegada)
  $('ed-salida').value = r.salida ? aInputLocal(r.salida) : ''
  $('ed-notas').value = r.notas ?? ''
  $('dlg-editar').showModal()
}
$('ed-cancelar').addEventListener('click', () => $('dlg-editar').close())
$('form-editar').addEventListener('submit', async (e) => {
  e.preventDefault()
  const llegada = new Date($('ed-llegada').value)
  const salida = $('ed-salida').value ? new Date($('ed-salida').value) : null
  if (salida && salida < llegada) return avisar('La salida no puede ser antes de la llegada.', true)
  const { error } = await supabase.from('esperas').update({
    cliente: $('ed-cliente').value.trim(),
    tipo: $('ed-tipo').value,
    llegada: llegada.toISOString(),
    salida: salida ? salida.toISOString() : null,
    notas: $('ed-notas').value.trim() || null,
  }).eq('id', editando.id)
  if (error) return avisar('No se pudo guardar el cambio.', true)
  $('dlg-editar').close()
  avisar('Espera corregida.')
  cargarEsperas()
})
$('ed-borrar').addEventListener('click', async () => {
  if (!window.confirm('¿Seguro que quieres borrar esta espera?')) return
  const { error } = await supabase.from('esperas').delete().eq('id', editando.id)
  if (error) return avisar('No se pudo borrar.', true)
  $('dlg-editar').close()
  avisar('Espera borrada.')
  cargarEsperas()
})

/* ---------- informe mensual por cliente ---------- */
async function cargarInforme() {
  const valor = $('mes-informe').value || mesActual()
  const filas = (await esperasDelMes(valor)).filter((r) => r.salida)
  const porCliente = new Map()
  for (const r of filas) {
    const min = minutosEntre(r.llegada, r.salida)
    const c = porCliente.get(r.cliente) ?? { esperas: 0, min: 0, minCob: 0 }
    c.esperas += 1
    c.min += min
    c.minCob += minCobrables(min)
    porCliente.set(r.cliente, c)
  }
  const orden = [...porCliente.entries()].sort((a, b) => b[1].minCob - a[1].minCob)
  const total = orden.reduce((t, [, c]) => ({ esperas: t.esperas + c.esperas, min: t.min + c.min, minCob: t.minCob + c.minCob }), { esperas: 0, min: 0, minCob: 0 })
  const { desde } = rangoMes(valor)

  const cab = el('tr', {}, el('th', {}, 'Cliente'), el('th', {}, 'Esperas'), el('th', {}, 'Tiempo total'), el('th', {}, 'Tiempo cobrable'), el('th', {}, 'Valor'))
  const cuerpo = orden.map(([nombre, c]) =>
    el('tr', {}, el('td', {}, nombre), el('td', {}, c.esperas), el('td', {}, hhmm(c.min)), el('td', {}, hhmm(c.minCob)), el('td', {}, eur.format(euros(c.minCob)))))
  const pie = el('tr', { class: 'total' }, el('td', {}, 'TOTAL'), el('td', {}, total.esperas), el('td', {}, hhmm(total.min)), el('td', {}, hhmm(total.minCob)), el('td', {}, eur.format(euros(total.minCob))))

  $('informe').replaceChildren(
    el('h2', {}, 'Informe de esperas · ' + nombreMes.format(desde)),
    el('p', { class: 'sub' }, estado.usuario.email),
    orden.length
      ? el('div', { class: 'tabla-scroll' }, el('table', {}, el('thead', {}, cab), el('tbody', {}, ...cuerpo, pie)))
      : el('p', {}, 'No hay esperas terminadas este mes.'),
    el('p', { class: 'nota' },
      `Cobrable: tiempo por encima de ${estado.ajustes.franquicia_min} min por espera, con un máximo de 10 h. ` +
      `Precio: ${eur.format(estado.ajustes.precio_hora)}/h. Referencia: art. 22 de la Ley 15/2009 (RDL 3/2022).`)
  )
}
$('mes-informe').addEventListener('change', cargarInforme)
$('btn-imprimir').addEventListener('click', () => window.print())
