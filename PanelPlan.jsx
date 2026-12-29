const { useState, useRef, useCallback, useEffect, useMemo } = React
let getRango, getSiguienteRangoObjetivo, getSiguienteRangoVenta, getPotencialEquipo, getProgresoPct, getPlanAccion, getInitials, useIsMobile, RankBadge, RANGO_IMG, Icons, exportAffiliateReport, esOroPlus, calcularLineasOro, frontalesQueCuentan, getPlanSemana, waUrl, rutaOro

// ───────── PLAN ÚNICO: meta, enfoque, acciones y gente por comportamiento ─────────
// El comportamiento sale de los puntos del mes: PP (compra propia) y PG (lo que mueve su equipo).
function comportamientoDe(f) {
  const a = f.a, pp = a.pp || 0, pg = a.pg || 0
  if (f.grupo === 'nuevo') return 'nuevo'
  if (pp + pg === 0) return 'dormido'
  if (f.grupo === 'cerca' && f.pct >= 60) return 'cerca'
  if (pp === 0 && pg > 0) return 'equipo'
  if (pp > 0 && pg === 0) return 'solo'
  if (f.grupo === 'ok') return 'fuerte'
  return 'arrancando'
}

function PlanSencillo({ ps, sel, esUnoMismo, nombreCorto }) {
  const semana = () => { const d = new Date(); const j = new Date(d.getFullYear(), 0, 1); return d.getFullYear() + '-' + Math.ceil(((d - j) / 86400000 + j.getDay() + 1) / 7) }
  const clave = 'rn_plan_hecho_' + semana() + '_' + sel.ein
  const [hechos, setHechos] = useState(() => { try { return JSON.parse(localStorage.getItem(clave) || '[]') } catch (e) { return [] } })
  const [grupoAbierto, setGrupoAbierto] = useState(null)
  const guardar = (arr) => { setHechos(arr); try { localStorage.setItem(clave, JSON.stringify(arr)) } catch (e) {} }
  const corta = (t) => { const m = String(t || '').match(/^[^.!?]*[.!?]/); return m ? m[0] : String(t || '') }
  const bonito = (a) => String(a.nombre || '').toLowerCase().replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ')
  const primer = (a) => bonito(a).split(' ')[0]

  // Cada comportamiento: cómo se ve en puntos, qué hacer y qué decirle
  const COMP = {
    cerca:      { e: '⭐', t: 'Cerca de su rango', d: 'Ya casi lo logran', c: '#C47F17', btn: 'Animarle', porque: 'Está a pocos puntos de subir de rango. Un empujón ahora vale más que cualquier otro esfuerzo.', accion: f => `Impulsa a ${bonito(f.a)}`, hacer: 'Ayúdales a cerrar los puntos que les faltan antes del cierre del mes.', msg: f => f.msg },
    nuevo:      { e: '🆕', t: 'Nuevos', d: 'Primeros 15 días', c: '#2563EB', btn: 'Darle la bienvenida', porque: 'Los primeros 15 días deciden si se quedan. Sin primer pedido se enfrían.', accion: f => `Ayuda a ${bonito(f.a)} a hacer su primer pedido`, hacer: 'Acompáñalos hasta que hagan su primer pedido.', msg: f => f.msg },
    equipo:     { e: '🤝', t: 'Su equipo se mueve, ellos no compran', d: 'Tienen puntos de grupo, pero 0 propios', c: '#7C3AED', btn: 'Pedirle su pedido', porque: 'Su equipo ya trabaja. Con su pedido propio suma puntos y puede subir de rango.', accion: f => `Pídele su pedido a ${bonito(f.a)}`, hacer: 'Pídeles su pedido propio: su equipo ya se está moviendo.', msg: f => `Hola ${primer(f.a)} 👋 ¡Qué bien que tu equipo ya se está moviendo! Para que tú también avances, ¿hacemos tu pedido de este mes? Te ayudo a elegirlo.` },
    dormido:    { e: '😴', t: 'Sin movimiento', d: '0 puntos este mes', c: '#DC2626', btn: 'Escribirle', porque: 'No tiene movimiento este mes. Una pregunta sencilla puede reactivarlo.', accion: f => `Reactiva a ${bonito(f.a)}`, hacer: 'Escríbeles sin presionar: pregunta qué les ha frenado y ofrece ayuda.', msg: f => f.msg },
    solo:       { e: '🛒', t: 'Compran, pero sin equipo', d: 'Puntos propios, 0 de grupo', c: '#0891B2', btn: 'Animarle', porque: 'Ya compra, pero aún no comparte el negocio. Invitar a 2 personas es su siguiente paso.', accion: f => `Ayuda a ${bonito(f.a)} a invitar a 2 personas`, hacer: 'Ayúdales a invitar a 2 personas esta semana.', msg: f => `Hola ${primer(f.a)}, ¡qué bueno que ya compras! 🙌 El siguiente paso es compartirlo: ¿te ayudo a invitar a 2 personas esta semana?` },
    arrancando: { e: '🌱', t: 'Arrancando', d: 'Tienen puntos, falta constancia', c: '#16A34A', btn: 'Animarle', porque: 'Ya tiene puntos. Falta ayudarle a ser constante para llegar a su siguiente rango.', accion: f => `Anima a ${bonito(f.a)} a subir sus puntos`, hacer: 'Pregúntales qué necesitan para subir sus puntos este mes.', msg: f => `Hola ${primer(f.a)}, vas arrancando bien 👏 ¿Qué necesitas para subir tus puntos este mes? Te ayudo.` },
    fuerte:     { e: '🔥', t: 'Van muy bien', d: 'Ya cumplen su meta', c: '#16A34A', btn: 'Felicitarle', porque: '', accion: f => `Felicita a ${bonito(f.a)}`, hacer: 'Felicítalos y pídeles que sostengan el ritmo.', msg: f => f.msg },
  }
  // Orden de prioridad para decidir en qué enfocarse
  const PRIORIDAD = ['cerca', 'nuevo', 'equipo', 'dormido', 'solo', 'arrancando']
  const grupos = Object.keys(COMP).map(id => ({ id, ...COMP[id], lista: ps.filas.filter(f => comportamientoDe(f) === id) }))
  const porId = Object.fromEntries(grupos.map(g => [g.id, g]))
  const foco = PRIORIDAD.map(id => porId[id]).find(g => g.lista.length > 0)

  // Acciones del día: la de la meta (si hay) + una por comportamiento prioritario
  const acciones = []
  const accMeta = ps.acciones.find(a => a.tipo === 'meta')
  if (accMeta) acciones.push({ ...accMeta, k: 'meta:' + (accMeta.ein || 'yo') })
  const usados = new Set(acciones.map(a => a.ein).filter(Boolean))
  PRIORIDAD.forEach(id => {
    if (acciones.length >= 3) return
    const g = porId[id]
    const f = g.lista.find(x => !usados.has(x.a.ein))
    if (!f) return
    usados.add(f.a.ein)
    acciones.push({ tipo: id, ein: f.a.ein, k: id + ':' + f.a.ein, titulo: g.accion(f), porque: g.porque, tel: f.a.telefono, msg: g.msg(f) })
  })

  const pendientes = acciones.filter(a => !hechos.includes(a.k))
  const hechas = acciones.length - pendientes.length
  const actual = pendientes[0]
  const card = { background: 'var(--win-surface)', border: '1px solid var(--win-border)', borderRadius: 16, boxShadow: '0 4px 18px rgba(15,35,65,.06)', marginBottom: 12, overflow: 'hidden' }
  const tituloBloque = { fontSize: 13, fontWeight: 800, color: 'var(--win-muted)', letterSpacing: '.05em', marginBottom: 10 }
  const btnWA = (tel, msg, txt, grande) => {
    const u = waUrl(tel, msg)
    if (!u) return <span style={{ fontSize: 12, color: 'var(--win-muted)' }}>Sin teléfono registrado</span>
    return <a href={u} target='_blank' rel='noopener noreferrer' style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: grande ? '14px 20px' : '8px 12px', borderRadius: 12, background: '#25D366', color: '#fff', fontSize: grande ? 16 : 13, fontWeight: 800, textDecoration: 'none', flexShrink: 0 }}>📲 {txt}</a>
  }
  const pctMeta = ps.meta ? ps.meta.pct : 0
  const colorMeta = pctMeta >= 100 ? 'var(--win-green)' : 'var(--win-accent)'
  const gruposVisibles = grupos.filter(g => g.lista.length > 0)

  return (
    <div>
      {/* 1. Meta */}
      <div style={{ ...card, padding: '18px 20px' }}>
        <div style={tituloBloque}>🎯 {esUnoMismo ? 'TU META' : 'SU META'}</div>
        {ps.meta ? (
          <>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
              <span style={{ fontSize: 24, fontWeight: 800, color: 'var(--win-title)' }}>{ps.meta.label}</span>
              <span style={{ fontSize: 28, fontWeight: 800, color: colorMeta, fontVariantNumeric: 'tabular-nums' }}>{ps.meta.pct}%</span>
            </div>
            <div style={{ height: 14, background: 'var(--win-surface2)', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--win-border)', marginBottom: 10 }}>
              <div style={{ width: Math.min(100, ps.meta.pct) + '%', height: '100%', background: colorMeta, borderRadius: 8, transition: '.6s ease' }}/>
            </div>
            <div style={{ fontSize: 15, color: 'var(--win-text)', lineHeight: 1.5 }}>{corta(ps.meta.frase)}</div>
          </>
        ) : (
          <div style={{ fontSize: 16, color: 'var(--win-text)', lineHeight: 1.5 }}>🏆 {esUnoMismo ? 'Ya tienes' : nombreCorto + ' ya tiene'} el rango más alto. Ahora toca sostenerlo y ayudar a otros a crecer.</div>
        )}
      </div>

      {/* 2. En qué enfocarte */}
      {foco && (
        <div style={{ ...card, padding: '18px 20px', background: 'linear-gradient(120deg,var(--win-surface) 55%,var(--win-accent-l))' }}>
          <div style={tituloBloque}>⭐ EN QUÉ ENFOCARTE ESTA SEMANA</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--win-title)', lineHeight: 1.35, marginBottom: 6 }}>
            {foco.e} {foco.t} <span style={{ color: 'var(--win-muted)', fontWeight: 700 }}>({foco.lista.length} {foco.lista.length === 1 ? 'persona' : 'personas'})</span>
          </div>
          <div style={{ fontSize: 14.5, color: 'var(--win-text)', lineHeight: 1.5, marginBottom: 8 }}>{foco.hacer}{ps.meta && ps.meta.pct < 100 ? ` Eso te acerca a ${ps.meta.label}.` : ''}</div>
          <div style={{ fontSize: 13, color: 'var(--win-muted)' }}>
            Empieza por: <b style={{ color: 'var(--win-title)' }}>{foco.lista.slice(0, 3).map(f => bonito(f.a)).join(', ')}</b>
          </div>
        </div>
      )}

      {/* 3. Haz esto hoy */}
      <div style={{ ...card, padding: '18px 20px', borderLeft: '6px solid ' + (actual ? '#2563EB' : '#16A34A') }}>
        <div style={tituloBloque}>✅ HAZ ESTO HOY</div>
        {acciones.length === 0 ? (
          <div style={{ fontSize: 15, color: 'var(--win-text)', lineHeight: 1.5 }}>No hay pendientes urgentes. Escríbele a 3 personas de tu equipo para saber cómo van.</div>
        ) : actual ? (
          <>
            <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--win-title)', lineHeight: 1.3, marginBottom: 6 }}>{actual.titulo}</div>
            <div style={{ fontSize: 14, color: 'var(--win-muted)', lineHeight: 1.5, marginBottom: 14 }}>{corta(actual.porque)}</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              {actual.tel ? btnWA(actual.tel, actual.msg, 'Escribirle por WhatsApp', true) : null}
              <button onClick={() => guardar([...hechos, actual.k])} style={{ padding: '14px 18px', borderRadius: 12, border: '2px solid var(--win-green)', background: 'var(--win-surface)', color: 'var(--win-green)', fontSize: 15, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>✓ Ya lo hice</button>
            </div>
          </>
        ) : (
          <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--win-green)', lineHeight: 1.4 }}>🎉 ¡Listo! Terminaste tus acciones de esta semana. Sigue así.</div>
        )}
        {pendientes.length > 1 && (
          <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--win-border)' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--win-muted)', marginBottom: 6 }}>DESPUÉS</div>
            {pendientes.slice(1).map(ac => (
              <div key={ac.k} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0' }}>
                <div style={{ flex: 1, fontSize: 14, color: 'var(--win-text)', lineHeight: 1.4 }}>{ac.titulo}</div>
                {ac.tel ? btnWA(ac.tel, ac.msg, 'Escribir') : null}
                <button onClick={() => guardar([...hechos, ac.k])} title='Marcar como hecho' style={{ width: 34, height: 34, borderRadius: 9, border: '1px solid var(--win-border2)', background: 'var(--win-surface)', color: 'var(--win-green)', fontSize: 16, fontWeight: 800, cursor: 'pointer', flexShrink: 0 }}>✓</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Tu gente por comportamiento */}
      {gruposVisibles.length > 0 && (
        <div style={{ ...card, padding: '18px 20px' }}>
          <div style={tituloBloque}>👥 {esUnoMismo ? 'TU GENTE' : 'SU GENTE'} SEGÚN SUS PUNTOS ({ps.filas.length} directos)</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
            {gruposVisibles.map(g => (
              <button key={g.id} onClick={() => setGrupoAbierto(grupoAbierto === g.id ? null : g.id)} style={{ textAlign: 'center', padding: '14px 8px', borderRadius: 14, border: '2px solid ' + (grupoAbierto === g.id ? g.c : 'var(--win-border)'), background: grupoAbierto === g.id ? g.c + '12' : 'var(--win-surface2)', cursor: 'pointer', fontFamily: 'inherit' }}>
                <div style={{ fontSize: 22 }}>{g.e}</div>
                <div style={{ fontSize: 28, fontWeight: 800, color: g.c, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{g.lista.length}</div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--win-title)', marginTop: 3, lineHeight: 1.25 }}>{g.t}</div>
                <div style={{ fontSize: 11, color: 'var(--win-muted)', marginTop: 2 }}>{g.d}</div>
              </button>
            ))}
          </div>
          {grupoAbierto && porId[grupoAbierto] && (() => {
            const g = porId[grupoAbierto]
            return (
              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: 13, color: 'var(--win-text)', background: 'var(--win-surface2)', borderRadius: 10, padding: '10px 12px', marginBottom: 6, lineHeight: 1.45 }}>💡 {g.hacer}</div>
                {g.lista.slice(0, 8).map(f => (
                  <div key={f.a.ein} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderTop: '1px solid var(--win-border)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--win-title)' }}>{bonito(f.a)}</div>
                      <div style={{ fontSize: 12, color: 'var(--win-muted)', lineHeight: 1.4 }}>{(f.a.pp || 0).toLocaleString()} pts propios · {(f.a.pg || 0).toLocaleString()} de su equipo</div>
                    </div>
                    {btnWA(f.a.telefono, g.msg(f), g.btn)}
                  </div>
                ))}
                {g.lista.length > 8 && <div style={{ fontSize: 12, color: 'var(--win-muted)', paddingTop: 8 }}>… y {g.lista.length - 8} más</div>}
              </div>
            )
          })()}
        </div>
      )}

      {/* 5. Avance */}
      {acciones.length > 0 && (
        <div style={{ ...card, padding: '16px 20px' }}>
          <div style={tituloBloque}>📈 TU AVANCE DE ESTA SEMANA</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {acciones.map(ac => (
              <div key={ac.k} style={{ flex: 1, height: 12, borderRadius: 6, background: hechos.includes(ac.k) ? 'var(--win-green)' : 'var(--win-border)' }}/>
            ))}
            <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--win-title)', marginLeft: 6, whiteSpace: 'nowrap' }}>{hechas} de {acciones.length}</span>
          </div>
          {hechas > 0 && <button onClick={() => guardar([])} style={{ marginTop: 10, background: 'none', border: 'none', color: 'var(--win-muted)', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', padding: 0, textDecoration: 'underline' }}>Empezar de nuevo</button>}
        </div>
      )}
    </div>
  )
}

function PanelPlan({ afiliados, tc, umbralUSD, preselectEin, periodos }) {
  ;({ getRango, getSiguienteRangoObjetivo, getSiguienteRangoVenta, getPotencialEquipo, getProgresoPct, getPlanAccion, getInitials, useIsMobile, RankBadge, RANGO_IMG, Icons, exportAffiliateReport, esOroPlus, calcularLineasOro, frontalesQueCuentan, getPlanSemana, waUrl, rutaOro } = window)
  // Respaldo: si el runtime aún no expone la función de App.jsx, se usa la misma regla aquí.
  if (typeof frontalesQueCuentan !== 'function') frontalesQueCuentan = (a) => a.frontalesOro200 != null ? a.frontalesOro200 : (a.frontalesOro || 0)
  if (typeof getPlanSemana !== 'function') getPlanSemana = () => null
  if (typeof waUrl !== 'function') waUrl = (tel, msg) => { const d = String(tel || '').replace(/\D/g, ''); return d ? 'https://wa.me/' + (d.length === 10 ? '52' + d : d) + (msg ? '?text=' + encodeURIComponent(msg) : '') : null }
  if (typeof rutaOro !== 'function') rutaOro = (a) => ({ falta: Math.max(0, 3000 - (a.pp || 0)), req: 3000, label: '3,000 PP personales', pct: 0 })
  const nombreBonitoCorto = (a) => String(a.nombre || '').toLowerCase().replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ')
  const isMobile = useIsMobile()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(null)
  const [drop, setDrop] = useState(false)
  const [verTodosInactivos, setVerTodosInactivos] = useState(false)
  const [lineaExpandida, setLineaExpandida] = useState(null)
  const [nivelExpandido, setNivelExpandido] = useState(null)
  const [simExpandida, setSimExpandida] = useState(null)
  const [verGente, setVerGente] = useState(false)
  const [verDetalle, setVerDetalle] = useState(false)
  const res = q.length > 1 ? afiliados.filter(a => a.nombre.toLowerCase().includes(q.toLowerCase()) || a.ein.includes(q)).slice(0, 8) : []
  const elegir = (a) => { setSel(a); setQ(a.nombre); setDrop(false); setVerTodosInactivos(false); setLineaExpandida(null); setNivelExpandido(null); setVerGente(false) }
  const limpiar = () => { setSel(null); setQ(''); setDrop(false) }
  const hasData = afiliados.length > 0
  useEffect(() => {
    if (!hasData) return
    if (preselectEin) {
      const p = afiliados.find(a => a.ein === preselectEin)
      if (p) { elegir(p); return }
    }
    if (!sel) {
      const yo = afiliados.find(a => a.gen === 0) || afiliados[0]
      if (yo) { setSel(yo); setQ(yo.nombre) }
    }
  }, [hasData, preselectEin])

  const esUnoMismo = !!(sel && sel.gen === 0)
  const nombreCorto = sel ? sel.nombre.split(' ').slice(0, 2).join(' ') : ''
  const pos = { suyo: esUnoMismo ? 'tu' : 'su', suyos: esUnoMismo ? 'tus' : 'sus', el: esUnoMismo ? 'Tu' : `${nombreCorto} —`, deSujeto: esUnoMismo ? '' : ` de ${nombreCorto}` }

  const r = sel ? getRango(sel.rango) : null
  const sig = sel ? getSiguienteRangoObjetivo(sel) : null
  const pct = sel && sig ? getProgresoPct(sel, sig) : 0
  const pasos = sel ? getPlanAccion(sel, sig, afiliados, tc, umbralUSD) : []
  const ps = sel ? getPlanSemana(sel, afiliados, tc, umbralUSD, esUnoMismo) : null
  const potencial = sel ? getPotencialEquipo(sel) : null
  const tienePotencialExtra = potencial && (!sig || potencial.id !== sig.id)

  // Meta de Ventas: escalera de esfuerzo personal (independiente del rango de equipo),
  // solo aplica una vez que el afiliado ya es Oro+ (así lo define el plan de carrera).
  const sigVenta = sel && esOroPlus(sel) ? getSiguienteRangoVenta(sel) : null
  const pctVenta = sel && sigVenta ? getProgresoPct(sel, sigVenta) : 0
  const rVenta = sel ? getRango(sel.rangoVenta) : null

  // Líneas de Oro: cada frontal Oro directo se analiza por separado (su propio
  // Nivel 1-3, con su propio % según sus puntos), para ver cuál línea ya llega
  // a los $200 USD y cuál conviene apoyar primero.
  const lineasOro = sel && esOroPlus(sel) ? calcularLineasOro(sel, afiliados, tc, umbralUSD) : null

  // Frontales Oro directos: para que Isaac (o quien esté viendo el plan) sepa
  // exactamente con quién trabajar y cuál es el siguiente reto de cada uno.
  const frontalesOroDirectos = sel ? afiliados.filter(a => a.einPresentador === sel.ein && esOroPlus(a)) : []

  // Riesgo de EIN inactivo: la regla NICE exige mínimo 1,000 PP en 12 meses o
  // se pierde la red — el rango y el descuento NUNCA bajan una vez alcanzados.
  // Solo se puede evaluar con los periodos que Isaac ya subió (no siempre
  // serán 12 meses completos).
  const ultimos12 = (sel && periodos && periodos.length > 1)
    ? [...periodos].sort((a, b) => a.año * 12 + a.mes - (b.año * 12 + b.mes)).slice(-12).map(p => {
        const af = p.afiliados.find(x => x.ein === sel.ein)
        return { label: p.label, pts: (af?.pp || 0) + (af?.pg || 0) }
      })
    : []
  const rachaInactiva = (() => {
    let n = 0
    for (let i = ultimos12.length - 1; i >= 0; i--) { if (ultimos12[i].pts === 0) n++; else break }
    return n
  })()
  const totalUlt12 = ultimos12.reduce((s, p) => s + p.pts, 0)
  const enRiesgoEIN = ultimos12.length >= 2 && (rachaInactiva >= 2 || (ultimos12.length >= 12 && totalUlt12 < 1000))

  const getReqText = () => {
    if (!sig) return ''
    if (sig.tipo === 'personal') return sel.pp + ' de ' + sig.ppReq.toLocaleString() + ' PP × 3 meses consecutivos'
    if (sig.tipo === 'equipo') return frontalesQueCuentan(sel) + ' de ' + sig.frontalesOro + ' frontales Oro con $200 USD'
    if (sig.id === 'ORO') { const ro = rutaOro(sel); return ro.falta > 0 ? 'Ruta más corta: ' + ro.label + ' · te faltan ' + ro.falta.toLocaleString() + ' puntos' : 'Cumples la ruta a Oro (' + ro.label + ')' }
    const req = sig.id === 'COBRE' ? 700 : sig.id === 'BRONCE' ? 1000 : sig.id === 'PLATA' ? 2000 : 3000
    return (sel.pp + sel.pg).toLocaleString() + ' de ' + req.toLocaleString() + ' PP/PG combinados'
  }

  const getChecks = () => {
    if (!sig) return []
    const propioPts = sel.pp + sel.pg
    const checks = [
      { ok: propioPts > 0, txt: 'Tiene actividad este período (PP o PG > 0)', sub: sel.pp.toLocaleString() + ' PP + ' + sel.pg.toLocaleString() + ' PG = ' + propioPts.toLocaleString() + ' puntos combinados' },
      { ok: propioPts >= 2000, txt: 'Meta mínima: 2,000 PP/PG combinados', sub: 'Tiene ' + propioPts.toLocaleString() + ' de 2,000' + (propioPts < 2000 ? ' · le faltan ' + (2000 - propioPts).toLocaleString() : ' · completo') + ' — desbloquea el mejor % de Descuento por Red y es la base para llegar a Diamante+' },
    ]
    if (sig.tipo === 'desc') {
      checks.splice(1, 1)   // los 2,000 solo importan para el % de Descuento por Red (Oro en adelante)
      if (sig.id === 'ORO') { const ro = rutaOro(sel); checks.push({ ok: ro.falta === 0, txt: 'Ruta a Oro: ' + ro.label, sub: ro.falta > 0 ? 'Te faltan ' + ro.falta.toLocaleString() + ' puntos' : 'Cumples la ruta · sostenla el período que falte' }) }
      else {
        const req = sig.id === 'COBRE' ? 700 : sig.id === 'BRONCE' ? 1000 : 2000
        checks.push({ ok: propioPts >= req, txt: 'Alcanzar ' + req.toLocaleString() + ' PP/PG combinados', sub: 'Tiene ' + propioPts.toLocaleString() + ' de ' + req.toLocaleString() + ' puntos' })
      }
    }
    if (sig.tipo === 'personal') checks.push({ ok: sel.pp >= sig.ppReq, txt: 'Alcanzar ' + sig.ppReq.toLocaleString() + ' PP × 3 meses consecutivos', sub: 'Este mes: ' + sel.pp + ' PP de ' + sig.ppReq.toLocaleString() + ' requeridos' })
    if (sig.tipo === 'equipo') {
      const tieneF = frontalesQueCuentan(sel)
      const faltanF = Math.max(0, sig.frontalesOro - tieneF)
      checks.push({ ok: tieneF >= sig.frontalesOro, txt: sig.frontalesOro + ' frontal' + (sig.frontalesOro > 1 ? 'es' : '') + ' Oro con $200 USD' + ' en tu gen.1', sub: 'Tienes ' + tieneF + ' de ' + sig.frontalesOro + ' frontal' + (sig.frontalesOro > 1 ? 'es' : '') + ' Oro que generan $200 USD de Descuento por Red' + ((sel.frontalesOro || 0) > tieneF ? ' · hay ' + sel.frontalesOro + ' Oro con movimiento, pero solo ' + tieneF + ' llegan a $200' : '') + (faltanF > 0 ? ' · te ' + (faltanF > 1 ? 'faltan ' : 'falta ') + faltanF : ' · completo') })
    }
    return checks
  }

  // Personas a contactar: une en un solo cálculo lo que antes vivía en 2 lugares
  // (Seguimiento prioritario + tabla "Candidatos" dentro de Plan de acción).
  // Compartida con Mi Semana vía window.getContactosDirectos (App.jsx).
  const getContactos = () => window.getContactosDirectos(afiliados, sel.ein)

  const contactosParaExport = () => {
    if (!sel) return []
    const { orosInactivos, candidatosOro, nuevos15 } = getContactos()
    return [
      ...orosInactivos.map(a => ({ t: `Reactivar a ${a.nombre.split(' ').slice(0, 2).join(' ')}`, s: 'Es rango Oro o superior pero sin movimiento este mes' })),
      ...nuevos15.filter(x => (x.a.pp || 0) + (x.a.pg || 0) === 0).slice(0, 2).map(({ a, dias }) => ({ t: `Activar a ${a.nombre.split(' ').slice(0, 2).join(' ')} (nuevo)`, s: `Se afilió hace ${dias} día${dias === 1 ? '' : 's'} y aún no tiene PP/PG` })),
      ...candidatosOro.slice(0, 3).map(({ a, total, falta }) => ({ t: `Impulsar a ${a.nombre.split(' ').slice(0, 2).join(' ')}`, s: `${total.toLocaleString()} de 3,000 pts para ser frontal Oro — faltan ${falta.toLocaleString()}` })),
    ].slice(0, 5)
  }

  const waLink = (tel) => `https://wa.me/52${tel.toString().replace(/\D/g, '')}`

  return (
    <div style={{ minWidth: 0 }}>
        <div style={{ background: 'var(--win-surface)', border: '1px solid var(--win-border)', borderRadius: 10, boxShadow: '0 1px 3px rgba(0,0,0,.08)', marginBottom: 14 }}>
          <div style={{ padding: '12px 16px' }}>
            <div style={{ fontSize: 12, color: 'var(--win-muted)', marginBottom: 8 }}>Selecciona un afiliado para ver su plan personalizado con los requisitos exactos del plan de carrera NICE</div>
            <div style={{ position: 'relative' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', border: '1px solid var(--win-border)', borderRadius: 8, background: 'var(--win-surface2)' }}>
                <div style={{ width: 16, height: 16, color: 'var(--win-muted)', flexShrink: 0 }}><Icons.Search/></div>
                <input value={q} onChange={ev => { setQ(ev.target.value); setDrop(true); if (!ev.target.value) setSel(null) }} placeholder="Buscar por nombre o EIN..." style={{ flex: 1, border: 'none', background: 'transparent', fontSize: 13, color: 'var(--win-text)', fontFamily: 'inherit', outline: 'none' }}/>
                {q && <div style={{ width: 16, height: 16, color: 'var(--win-muted)', cursor: 'pointer' }} onClick={limpiar}><Icons.X/></div>}
              </div>
              {drop && res.length > 0 && (
                <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, background: 'var(--win-surface)', border: '1px solid var(--win-border)', borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,.10)', zIndex: 50, overflow: 'hidden' }}>
                  {res.map(a => {
                    const ar = getRango(a.rango)
                    return (
                      <div key={a.ein} onClick={() => elegir(a)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid var(--win-border)' }} onMouseEnter={ev => ev.currentTarget.style.background = 'var(--win-accent-l)'} onMouseLeave={ev => ev.currentTarget.style.background = 'transparent'}>
                        <div style={{ width: 28, height: 28, borderRadius: '50%', background: ar.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden' }}>{RANGO_IMG[ar.id]?<img src={RANGO_IMG[ar.id]} alt='' style={{width:24,height:24,objectFit:'contain'}}/>:<span style={{fontSize:9,fontWeight:700,color:ar.color}}>{getInitials(a.nombre)}</span>}</div>
                        <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 600, color: 'var(--win-title)' }}>{a.nombre}</div><div style={{ fontSize: 11, color: 'var(--win-muted)' }}>EIN {a.ein} · Gen. {a.gen} · {a.ciudad}</div></div>
                        <RankBadge rangoStr={a.rango}/>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {!sel && (
          <div style={{ textAlign: 'center', padding: '52px 24px', background: 'var(--win-surface)', border: '1px solid var(--win-border)', borderRadius: 10 }}>
            <div style={{ width: 56, height: 56, background: 'var(--win-accent-l)', borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px', color: 'var(--win-accent)' }}>
              <div style={{ width: 30, height: 30 }}><Icons.Search/></div>
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--win-title)', marginBottom: 8 }}>Busca a cualquier afiliado</div>
            <div style={{ fontSize: 13, color: 'var(--win-muted)', maxWidth: 360, margin: '0 auto', lineHeight: 1.6 }}>Escribe el nombre o EIN para ver su plan personalizado con requisitos exactos del plan de carrera NICE 2025</div>
          </div>
        )}

        {sel && (() => {
          const { orosInactivos, candidatosOro, nuevos15, sinMovimiento } = getContactos()
          const hayContactos = orosInactivos.length > 0 || nuevos15.length > 0 || candidatosOro.length > 0 || sinMovimiento.length > 0
          return (
          <div>
            <div style={{ background: 'linear-gradient(135deg,#1E3A8A 0%,#2563EB 100%)', borderRadius: 10, padding: '18px 20px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 16, flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
              <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'rgba(255,255,255,.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden', border: '2px solid rgba(255,255,255,.3)' }}>{RANGO_IMG[r?.id] ? <img src={RANGO_IMG[r?.id]} alt={r?.label} style={{ width: 46, height: 46, objectFit: 'contain' }}/> : <span style={{ fontSize: 14, fontWeight: 700, color: 'white' }}>{getInitials(sel.nombre)}</span>}</div>
              <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 16, fontWeight: 700, color: 'white', marginBottom: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sel.nombre}</div><div style={{ fontSize: 11, color: 'rgba(255,255,255,.6)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>EIN {sel.ein} · Gen. {sel.gen} · {sel.ciudad}, {sel.estado}</div></div>
              {!isMobile && <RankBadge rangoStr={sel.rango}/>}
              <button onClick={() => window.exportAffiliateReport(sel, sig, pct, getChecks(), contactosParaExport(), pasos).catch(e=>{console.error(e); alert('No se pudo generar el plan.\n\nDetalle técnico:\n' + (e && (e.stack || e.message) ? (e.stack || e.message) : String(e)))})} title="Descargar plan como imagen" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, background: 'rgba(255,255,255,.16)', border: '1px solid rgba(255,255,255,.3)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0, width: isMobile ? '100%' : 'auto', order: isMobile ? 1 : 0 }}>
                <div style={{ width: 14, height: 14 }}><Icons.Download/></div>
                Descargar
              </button>
            </div>

            {enRiesgoEIN && (
              <div style={{ background: '#FEF2F2', border: '1px solid #FCA5A5', borderRadius: 10, padding: '12px 16px', marginBottom: 12, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <span style={{ fontSize: 17, lineHeight: 1 }}>⚠️</span>
                <div style={{ fontSize: 12, color: '#991B1B', lineHeight: 1.5 }}>
                  <b>Riesgo de perder la red.</b> {esUnoMismo ? 'Llevas' : `${nombreCorto} lleva`} {rachaInactiva} periodo{rachaInactiva > 1 ? 's' : ''} cargado{rachaInactiva > 1 ? 's' : ''} seguido{rachaInactiva > 1 ? 's' : ''} sin actividad (PP+PG = 0) — de los últimos {ultimos12.length} periodos que subiste, suma {totalUlt12.toLocaleString()} PP. La regla NICE exige mínimo 1,000 PP en 12 meses o se pierde la red (el rango y el descuento ya alcanzados no bajan).
                </div>
              </div>
            )}

            {/* ── Plan de la semana: 1 meta + 3 acciones concretas + siguiente paso de tu gente ── */}
            {ps && <PlanSencillo key={sel.ein} ps={ps} sel={sel} esUnoMismo={esUnoMismo} nombreCorto={nombreBonitoCorto(sel)}/>}
          </div>
          )
        })()}
    </div>
  )
}


window.PanelPlan = PanelPlan
