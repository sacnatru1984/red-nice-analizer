const { useState, useRef, useCallback, useEffect, useMemo } = React
let getRango, valorPuntoDe, buildTree, getInitials, useIsMobile, RankBadge, RANGO_IMG, RANGOS, TC_FALLBACK, Icons, S

// ── Panel Árbol: tarjetas visuales con brillo por rango + panel de detalle ──
function fmtFechaArbol(v) {
  if (v == null || v === '') return '—'
  if (v instanceof Date) return isNaN(v.getTime()) ? '—' : v.toLocaleDateString('es-MX')
  if (typeof v === 'number') {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000))
    return isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('es-MX')
  }
  return String(v)
}

function contarDescendientesFlat(ein, afiliados) {
  const directos = (afiliados||[]).filter(a=>a.einPresentador===ein)
  return directos.reduce((acc,d)=>acc+1+contarDescendientesFlat(d.ein, afiliados), 0)
}

function historialPP(ein, periodos) {
  if (!periodos || periodos.length < 2) return []
  const ordenados = [...periodos].sort((a,b)=>(a.año-b.año)||(a.mes-b.mes))
  return ordenados.slice(-6).map(p=>{
    const a = (p.afiliados||[]).find(x=>x.ein===ein)
    return { m: p.label || p.labelLargo || '', pts: a ? (a.pp||0) : 0 }
  })
}

function ArbolSparkline({ data, color }) {
  const w = 280, h = 70, pad = 6
  const values = data.map(d=>d.pts)
  const max = Math.max(...values), min = Math.min(...values)
  const range = (max - min) || 1
  const step = (w - pad*2) / Math.max(data.length - 1, 1)
  const points = data.map((d,i)=>({ x: pad + i*step, y: pad + (h-pad*2)*(1-(d.pts-min)/range), ...d }))
  const linePath = points.map((p,i)=>`${i===0?'M':'L'} ${p.x} ${p.y}`).join(' ')
  const areaPath = `${linePath} L ${points[points.length-1].x} ${h-pad} L ${points[0].x} ${h-pad} Z`
  const gradId = `arbol-spark-${color.replace('#','')}`
  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{display:'block'}}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.35}/>
          <stop offset="100%" stopColor={color} stopOpacity={0}/>
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`}/>
      <path d={linePath} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"/>
      {points.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={i===points.length-1?3:2} fill={color}/>)}
    </svg>
  )
}

function ArbolTarjeta({ nodo, onSelect, onGenealogia, isMobile }) {
  const r = getRango(nodo.rango)
  const activo = (nodo.pp + nodo.pg) > 0
  const esOro = r.id.includes('ORO')||r.id==='PLATINO'||r.id.includes('DIAMANTE')
  return (
    <div
      onClick={()=>onSelect(nodo)}
      role="button" tabIndex={0} onKeyDown={e=>e.key==='Enter'&&onSelect(nodo)}
      style={{
        width: isMobile?148:172, borderRadius:12, background:'var(--win-surface)',
        border:`1px solid ${esOro?r.color+'55':'var(--win-border)'}`,
        boxShadow: esOro ? `0 0 0 1px ${r.color}33, 0 6px 18px -6px ${r.color}55` : '0 1px 3px rgba(0,0,0,.08)',
        opacity: activo?1:0.6, cursor:'pointer', overflow:'hidden', flexShrink:0, transition:'transform .12s ease'
      }}
      onMouseDown={e=>e.currentTarget.style.transform='scale(0.97)'}
      onMouseUp={e=>e.currentTarget.style.transform='scale(1)'}
      onMouseLeave={e=>e.currentTarget.style.transform='scale(1)'}
    >
      <div style={{height:4,background:r.color}}/>
      <div style={{padding:'12px 10px 8px',position:'relative'}}>
        {onGenealogia && (
          <button title="Ver genealogía desde este afiliado" onClick={e=>{e.stopPropagation(); onGenealogia(nodo.ein)}}
            style={{position:'absolute',top:8,right:8,width:22,height:22,border:'none',borderRadius:6,background:'var(--win-surface2)',color:'var(--win-accent)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',padding:0}}>
            <div style={{width:12,height:12}}><Icons.GitBranch/></div>
          </button>
        )}
        <div style={{width:40,height:40,borderRadius:'50%',margin:'0 auto 8px',background:r.bg,border:`1px solid ${r.color}44`,display:'flex',alignItems:'center',justifyContent:'center',boxShadow:esOro?`0 0 10px ${r.color}55`:'none',overflow:'hidden'}}>
          {RANGO_IMG[r.id] ? <img src={RANGO_IMG[r.id]} alt={r.label} style={{width:34,height:34,objectFit:'contain'}}/> : <span style={{fontSize:12,fontWeight:700,color:r.color}}>{getInitials(nodo.nombre)}</span>}
        </div>
        <div style={{fontSize:12,fontWeight:700,color:'var(--win-title)',textAlign:'center',lineHeight:1.25,marginBottom:2,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{nodo.nombre.split(' ').slice(0,2).join(' ')}</div>
        <div style={{fontSize:10,color:r.color,textAlign:'center',fontWeight:700,marginBottom:6}}>{r.label}</div>
        <div style={{display:'flex',justifyContent:'center',gap:8,fontSize:10,color:'var(--win-muted)'}}>
          <span><b style={{color:'var(--win-gold)'}}>{nodo.pp}</b> PP</span>
          {nodo.pg>0 && <span><b style={{color:'#7C3AED'}}>{nodo.pg}</b> PG</span>}
        </div>
      </div>
    </div>
  )
}

function ArbolRama({ nodo, depth, onSelect, onGenealogia, isMobile }) {
  const [expanded, setExpanded] = useState(depth < 2)
  const hasChildren = (nodo.children||[]).length > 0
  return (
    <div style={{display:'flex',flexDirection:'column',alignItems:'center'}}>
      <ArbolTarjeta nodo={nodo} onSelect={onSelect} onGenealogia={onGenealogia} isMobile={isMobile}/>
      {hasChildren && (
        <div style={{position:'relative',width:2,height:26,background:'var(--win-link)',boxShadow:'var(--win-link-glow)'}}>
          <button
            onClick={()=>setExpanded(e=>!e)}
            title={expanded ? 'Contraer rama' : `Expandir rama (${nodo.children.length})`}
            style={{position:'absolute',top:'50%',left:'50%',transform:'translate(-50%,-50%)',width:26,height:26,borderRadius:'50%',border:'1px solid var(--win-border)',background:'var(--win-surface)',color:'var(--win-accent)',display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',boxShadow:'0 2px 6px rgba(0,0,0,.3)',padding:0,zIndex:2}}>
            <div style={{width:13,height:13,transform:expanded?'rotate(180deg)':'none',transition:'transform .15s'}}><Icons.ChevDown/></div>
          </button>
        </div>
      )}
      {hasChildren && expanded && (
        <>
          <div style={{position:'relative',display:'flex',gap:isMobile?16:24}}>
            {nodo.children.length>1 && (
              <div style={{position:'absolute',top:0,left:isMobile?70:82,right:isMobile?70:82,height:2,background:'var(--win-link)',boxShadow:'var(--win-link-glow)'}}/>
            )}
            {nodo.children.map(c=>(
              <div key={c.ein} style={{display:'flex',flexDirection:'column',alignItems:'center'}}>
                <div style={{width:2,height:18,background:'var(--win-link)',boxShadow:'var(--win-link-glow)'}}/>
                <ArbolRama nodo={c} depth={depth+1} onSelect={onSelect} onGenealogia={onGenealogia} isMobile={isMobile}/>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function ArbolDetalle({ nodo, afiliados, periodos, onClose, onPlanAccion }) {
  if (!nodo) return null
  const r = getRango(nodo.rango)
  const activo = (nodo.pp + nodo.pg) > 0
  const directos = (afiliados||[]).filter(a=>a.einPresentador===nodo.ein).length
  const total = contarDescendientesFlat(nodo.ein, afiliados||[])
  const historial = historialPP(nodo.ein, periodos)
  const fecha = fmtFechaArbol(nodo.fechaRegistro || nodo.fechaContrato)

  return (
    <div onClick={onClose} style={{position:'fixed',inset:0,background:'rgba(10,14,24,.55)',zIndex:200,display:'flex',alignItems:'flex-end',justifyContent:'center'}}>
      <div onClick={e=>e.stopPropagation()} style={{width:'100%',maxWidth:440,background:'var(--win-surface)',borderTopLeftRadius:18,borderTopRightRadius:18,border:'1px solid var(--win-border)',borderBottom:'none',padding:'16px 20px 26px',maxHeight:'86vh',overflowY:'auto'}}>
        <div style={{display:'flex',justifyContent:'flex-end'}}>
          <button onClick={onClose} style={{background:'var(--win-surface2)',border:'none',borderRadius:'50%',width:26,height:26,display:'flex',alignItems:'center',justifyContent:'center',color:'var(--win-muted)',cursor:'pointer',padding:0}}>
            <div style={{width:12,height:12}}><Icons.X/></div>
          </button>
        </div>

        <div style={{display:'flex',flexDirection:'column',alignItems:'center',marginTop:-4,marginBottom:16}}>
          <div style={{width:56,height:56,borderRadius:'50%',background:r.bg,border:`2px solid ${r.color}`,display:'flex',alignItems:'center',justifyContent:'center',marginBottom:8,overflow:'hidden'}}>
            {RANGO_IMG[r.id] ? <img src={RANGO_IMG[r.id]} alt={r.label} style={{width:48,height:48,objectFit:'contain'}}/> : <span style={{fontSize:16,fontWeight:700,color:r.color}}>{getInitials(nodo.nombre)}</span>}
          </div>
          <div style={{fontSize:16,fontWeight:700,color:'var(--win-title)',textAlign:'center'}}>{nodo.nombre}</div>
          <div style={{display:'flex',gap:6,marginTop:6,alignItems:'center'}}>
            <RankBadge rangoStr={nodo.rango}/>
            <span style={{fontSize:10,padding:'2px 9px',borderRadius:20,background:'var(--win-surface2)',color:activo?'var(--win-green)':'var(--win-muted)',fontWeight:700}}>{activo?'Activo':'Inactivo'}</span>
          </div>
        </div>

        <div style={{display:'flex',gap:8,marginBottom:16}}>
          {[
            { label:'PP', value:nodo.pp, color:'var(--win-gold)' },
            { label:'PG', value:nodo.pg, color:'#7C3AED' },
            { label:'Directos', value:directos, color:'var(--win-accent)' },
            { label:'Ramif.', value:total, color:'var(--win-green)' },
          ].map(x=>(
            <div key={x.label} style={{flex:1,textAlign:'center',padding:'10px 4px',borderRadius:10,background:'var(--win-surface2)',border:'1px solid var(--win-border)'}}>
              <div style={{fontSize:16,fontWeight:800,color:x.color,fontVariantNumeric:'tabular-nums'}}>{(x.value||0).toLocaleString()}</div>
              <div style={{fontSize:9,color:'var(--win-muted)',fontWeight:600,marginTop:2}}>{x.label}</div>
            </div>
          ))}
        </div>

        <div style={{display:'flex',flexDirection:'column'}}>
          {[
            { label:'N° de afiliado', value:nodo.ein },
            { label:'Teléfono', value:nodo.telefono || '—' },
            { label:'Ubicación', value:[nodo.ciudad,nodo.estado].filter(Boolean).join(', ') || '—' },
            { label:'Afiliado desde', value:fecha },
            { label:'Presentador', value:nodo.presentador || '—' },
          ].map((row,i,arr)=>(
            <div key={row.label} style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'10px 2px',borderBottom:i<arr.length-1?'1px solid var(--win-border)':'none'}}>
              <span style={{fontSize:12,color:'var(--win-muted)'}}>{row.label}</span>
              <span style={{fontSize:12.5,fontWeight:600,color:'var(--win-title)',textAlign:'right',maxWidth:'60%'}}>{row.value}</span>
            </div>
          ))}
        </div>

        {historial.length >= 2 && (
          <div style={{marginTop:16}}>
            <div style={{fontSize:11,color:'var(--win-muted)',fontWeight:700,marginBottom:6}}>Evolución de PP · últimos {historial.length} periodos</div>
            <div style={{background:'var(--win-surface2)',border:'1px solid var(--win-border)',borderRadius:10,padding:'10px 8px 4px'}}>
              <ArbolSparkline data={historial} color={r.color}/>
              <div style={{display:'flex',justifyContent:'space-between',padding:'0 4px 4px'}}>
                {historial.map((d,i)=><span key={i} style={{fontSize:9,color:'var(--win-muted)'}}>{d.m}</span>)}
              </div>
            </div>
          </div>
        )}

        {onPlanAccion && (
          <button onClick={()=>{onPlanAccion(nodo.ein); onClose()}} style={{width:'100%',marginTop:18,padding:'11px',borderRadius:10,background:'var(--win-accent)',color:'#fff',border:'none',fontSize:13,fontWeight:700,cursor:'pointer',fontFamily:'inherit',display:'flex',alignItems:'center',justifyContent:'center',gap:8}}>
            <div style={{width:15,height:15}}><Icons.Plan/></div>
            Plan de Acción
          </button>
        )}
      </div>
    </div>
  )
}

// Fila indentada (tipo explorador de archivos): mismo contenido que la lista de
// búsqueda, pero anidada por nivel con expandir/contraer — evita el scroll
// horizontal del árbol de tarjetas cuando hay muchos directos en una rama.
function ArbolListaFila({ nodo, depth, onSelect, onGenealogia, isMobile }) {
  const [expanded, setExpanded] = useState(depth < 1)
  const r = getRango(nodo.rango)
  const hijos = nodo.children || []
  const hasKids = hijos.length > 0
  return (
    <>
      <div onClick={()=>onSelect(nodo)} style={{display:'flex',alignItems:'center',gap:8,padding:`9px 12px 9px ${12+depth*20}px`,borderBottom:'1px solid var(--win-border)',cursor:'pointer'}}>
        {hasKids ? (
          <button onClick={e=>{e.stopPropagation(); setExpanded(x=>!x)}} title={expanded?'Contraer':'Expandir'} style={{width:20,height:20,flexShrink:0,border:'none',background:'transparent',color:'var(--win-muted)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',padding:0}}>
            <div style={{width:11,height:11,transform:expanded?'rotate(180deg)':'rotate(-90deg)',transition:'transform .15s'}}><Icons.ChevDown/></div>
          </button>
        ) : <div style={{width:20,flexShrink:0}}/>}
        <div style={{width:30,height:30,borderRadius:'50%',background:r.bg,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,overflow:'hidden'}}>{RANGO_IMG[r.id]?<img src={RANGO_IMG[r.id]} alt='' style={{width:26,height:26,objectFit:'contain'}}/>:<span style={{fontSize:9,fontWeight:700,color:r.color}}>{getInitials(nodo.nombre)}</span>}</div>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontSize:13,fontWeight:600,color:'var(--win-title)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{nodo.nombre}</div>
          <div style={{fontSize:11,color:'var(--win-muted)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>EIN {nodo.ein} · {r.label}{hasKids?` · ${hijos.length} directo${hijos.length===1?'':'s'}`:''}</div>
        </div>
        {onGenealogia && (
          <button
            title="Ver genealogía desde este afiliado"
            onClick={e=>{e.stopPropagation(); onGenealogia(nodo.ein)}}
            style={{display:'flex',alignItems:'center',justifyContent:'center',width:isMobile?34:30,height:isMobile?34:30,borderRadius:6,border:'1px solid var(--win-border)',background:'var(--win-surface2)',color:'var(--win-accent)',cursor:'pointer',flexShrink:0,padding:0}}>
            <div style={{width:15,height:15}}><Icons.GitBranch/></div>
          </button>
        )}
        {!isMobile && <RankBadge rangoStr={nodo.rango}/>}
        <div style={{fontWeight:700,color:'var(--win-gold)',fontSize:12,flexShrink:0}}>{nodo.pp} PP</div>
      </div>
      {hasKids && expanded && hijos.map(c=>(
        <ArbolListaFila key={c.ein} nodo={c} depth={depth+1} onSelect={onSelect} onGenealogia={onGenealogia} isMobile={isMobile}/>
      ))}
    </>
  )
}

function PanelArbol({ afiliados, onGenealogia, onPlanAccion, periodos }) {
  ;({ getRango, valorPuntoDe, buildTree, getInitials, useIsMobile, RankBadge, RANGO_IMG, RANGOS, TC_FALLBACK, Icons, S } = window)
  const isMobile = useIsMobile()
  const [q, setQ] = useState('')
  const [seleccionado, setSeleccionado] = useState(null)
  const [vista, setVista] = useState('lista')
  const tree = buildTree(afiliados)
  const filtrados = q ? afiliados.filter(a=>a.nombre.toLowerCase().includes(q.toLowerCase())||a.ein.includes(q)) : null
  return (
    <div>
      <div style={{...S.card,marginBottom:14}}>
        <div style={{...S.cardBody,padding:'10px 14px'}}>
          <div style={{position:'relative'}}>
            <div style={{position:'absolute',left:10,top:'50%',transform:'translateY(-50%)',width:16,height:16,color:'var(--win-muted)'}}><Icons.Search/></div>
            <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Buscar afiliado..." style={{width:'100%',padding:'8px 12px 8px 34px',border:'1px solid var(--win-border)',borderRadius:6,background:'var(--win-surface2)',fontSize:13,color:'var(--win-text)',fontFamily:'inherit',outline:'none'}}/>
          </div>
        </div>
      </div>
      <div style={S.card}>
        <div style={{...S.cardHeader, flexWrap:isMobile?'wrap':'nowrap'}}>
          <span style={S.cardTitle}>{q ? `${filtrados.length} resultados` : 'Árbol de red'}</span>
          {!q && (
            <div style={{display:'flex',gap:4,background:'var(--win-surface2)',border:'1px solid var(--win-border)',borderRadius:8,padding:2}}>
              <button onClick={()=>setVista('lista')} title="Vista en lista — un solo scroll vertical" style={{padding:'5px 10px',borderRadius:6,border:'none',background:vista==='lista'?'var(--win-accent)':'transparent',color:vista==='lista'?'#fff':'var(--win-muted)',fontSize:11,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>☰ Lista</button>
              <button onClick={()=>setVista('arbol')} title="Vista en árbol — tarjetas ramificadas" style={{padding:'5px 10px',borderRadius:6,border:'none',background:vista==='arbol'?'var(--win-accent)':'transparent',color:vista==='arbol'?'#fff':'var(--win-muted)',fontSize:11,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>🌳 Árbol</button>
            </div>
          )}
          {!q && <span style={{marginLeft:isMobile?0:'auto',fontSize:11,color:'var(--win-muted)',width:isMobile?'100%':'auto'}}>{afiliados.length} afiliados · clic para ver el detalle</span>}
        </div>
        <div style={{...S.cardBody, overflowX:'auto', padding: q ? S.cardBody.padding : (vista==='lista' ? 0 : '28px 16px')}}>
          {q ? filtrados.map(a=>{
            const r = getRango(a.rango)
            return (
              <div key={a.ein} onClick={()=>setSeleccionado(a)} style={{display:'flex',alignItems:'center',gap:10,padding:'9px 0',borderBottom:'1px solid var(--win-border)',cursor:'pointer'}}>
                <div style={{width:30,height:30,borderRadius:'50%',background:r.bg,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,overflow:'hidden'}}>{RANGO_IMG[r.id]?<img src={RANGO_IMG[r.id]} alt='' style={{width:26,height:26,objectFit:'contain'}}/>:<span style={{fontSize:9,fontWeight:700,color:r.color}}>{getInitials(a.nombre)}</span>}</div>
                <div style={{flex:1,minWidth:0}}><div style={{fontSize:13,fontWeight:600,color:'var(--win-title)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{a.nombre}</div><div style={{fontSize:11,color:'var(--win-muted)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>EIN {a.ein} · Gen. {a.gen} · {a.ciudad}</div></div>
                {onGenealogia && (
                  <button
                    title="Ver genealogía desde este afiliado"
                    onClick={e=>{e.stopPropagation(); onGenealogia(a.ein)}}
                    style={{display:'flex',alignItems:'center',justifyContent:'center',width:isMobile?34:30,height:isMobile?34:30,borderRadius:6,border:'1px solid var(--win-border)',background:'var(--win-surface2)',color:'var(--win-accent)',cursor:'pointer',flexShrink:0,padding:0}}>
                    <div style={{width:15,height:15}}><Icons.GitBranch/></div>
                  </button>
                )}
                {!isMobile && <RankBadge rangoStr={a.rango}/>}
                <div style={{fontWeight:700,color:'var(--win-gold)',fontSize:12,flexShrink:0}}>{a.pp} PP</div>
              </div>
            )
          }) : vista==='lista' ? (
            <div>
              {tree.map(n=><ArbolListaFila key={n.ein} nodo={n} depth={0} onSelect={setSeleccionado} onGenealogia={onGenealogia} isMobile={isMobile}/>)}
            </div>
          ) : (
            <div style={{display:'flex',justifyContent:'center'}}>
              <div style={{display:'flex',flexDirection:'column',gap:28}}>
                {tree.map(n=><ArbolRama key={n.ein} nodo={n} depth={0} onSelect={setSeleccionado} onGenealogia={onGenealogia} isMobile={isMobile}/>)}
              </div>
            </div>
          )}
        </div>
      </div>
      <ArbolDetalle nodo={seleccionado} afiliados={afiliados} periodos={periodos} onClose={()=>setSeleccionado(null)} onPlanAccion={onPlanAccion}/>
    </div>
  )
}

// ── Panel Genealogía: árbol visual ramificado (bolitas compactas) ──
function GenealogiaNodo({ nodo, depth=0, onHover, onLeave, pasaFiltro, onSelect, selectedEin }) {
  ;({ getRango, valorPuntoDe, buildTree, getInitials, useIsMobile, RankBadge, RANGO_IMG, RANGOS, TC_FALLBACK, Icons, S } = window)
  const r = getRango(nodo.rango)
  const esOro = r.id.includes('ORO')||r.id==='PLATINO'||r.id.includes('DIAMANTE')
  const activo = (nodo.pp + nodo.pg) > 0
  const hijosFiltrados = (nodo.children || []).filter(c => !pasaFiltro || pasaFiltro(c))
  const hasKids = hijosFiltrados.length > 0
  const [expanded, setExpanded] = useState(depth < 2)
  const size = Math.max(28, 42 - depth*3)
  return (
    <div style={{display:'flex',flexDirection:'column',alignItems:'center',padding:'0 4px'}}>
      <div
        onMouseEnter={e=>onHover && onHover(nodo, e)}
        onMouseLeave={()=>onLeave && onLeave()}
        onClick={(e)=>{ e.stopPropagation(); onSelect && onSelect(nodo) }}
        title={`Ver genealogía de ${nodo.nombre}`}
        style={{
          position:'relative',width:size,height:size,borderRadius:'50%',
          background:r.bg,
          border: selectedEin===nodo.ein ? `3px solid #2563EB` : `2px solid ${activo?r.color:'#D1D5DB'}`,
          display:'flex',alignItems:'center',justifyContent:'center',
          cursor:'pointer',
          boxShadow: selectedEin===nodo.ein
            ? '0 0 0 4px rgba(56,198,244,.30), 0 0 18px rgba(56,198,244,.6)'
            : esOro ? `0 0 0 3px ${r.color}44, 0 0 12px ${r.color}55`
            : activo ? '0 0 9px var(--win-glow-cyan)' : 'none',
          transition:'.15s'
        }}>
        {RANGO_IMG[r.id]
          ? <img src={RANGO_IMG[r.id]} alt={r.label} style={{width:size-6,height:size-6,objectFit:'contain'}}/>
          : <span style={{fontSize:Math.max(8,size/4),fontWeight:700,color:r.color}}>{getInitials(nodo.nombre)}</span>}
        <div style={{position:'absolute',bottom:-1,right:-1,width:9,height:9,borderRadius:'50%',background:activo?'#16A34A':'#D1D5DB',border:'1.5px solid var(--win-surface)'}}/>
      </div>
      <div style={{fontSize:8,fontWeight:600,color:r.color,marginTop:3,maxWidth:70,textAlign:'center',lineHeight:1.1}}>{r.label}</div>
      <div style={{fontSize:9,fontWeight:600,color:'var(--win-title)',marginTop:2,maxWidth:70,textAlign:'center',lineHeight:1.15,wordBreak:'break-word'}}>{nodo.nombre.split(' ').slice(0,2).join(' ')}</div>
      {hasKids && (
        <div style={{position:'relative',width:2,height:18,background:'var(--win-link)',boxShadow:'var(--win-link-glow)'}}>
          <button
            onClick={e=>{ e.stopPropagation(); setExpanded(x=>!x) }}
            title={expanded ? 'Contraer rama' : `Expandir rama (${hijosFiltrados.length})`}
            style={{position:'absolute',top:'50%',left:'50%',transform:'translate(-50%,-50%)',minWidth:22,height:20,padding:'0 6px',borderRadius:10,border:'1px solid var(--win-border)',background:'var(--win-surface)',color:'var(--win-accent)',display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',boxShadow:'0 2px 6px rgba(0,0,0,.25)',fontSize:10,fontWeight:800,zIndex:2,whiteSpace:'nowrap'}}>
            {expanded ? '−' : `+${hijosFiltrados.length}`}
          </button>
        </div>
      )}
      {hasKids && expanded && (
        <div style={{position:'relative',display:'flex',alignItems:'flex-start',justifyContent:'center'}}>
          {hijosFiltrados.length>1 && (
            <div style={{position:'absolute',top:0,left:'8px',right:'8px',height:2,background:'var(--win-link)',boxShadow:'var(--win-link-glow)'}}/>
          )}
          {hijosFiltrados.map(c=>(
            <div key={c.ein} style={{display:'flex',flexDirection:'column',alignItems:'center'}}>
              <div style={{width:2,height:10,background:'var(--win-link)',boxShadow:'var(--win-link-glow)'}}/>
              <GenealogiaNodo nodo={c} depth={depth+1} onHover={onHover} onLeave={onLeave} pasaFiltro={pasaFiltro} onSelect={onSelect} selectedEin={selectedEin}/>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const RANGOS_FILTRO_GEN = [
  { id: 'ORO_EJECUTIVO', label: 'Oro Ejecutivo' },
  { id: 'ORO', label: 'Oro' },
  { id: 'PLATA', label: 'Plata' },
  { id: 'BRONCE', label: 'Bronce' },
  { id: 'COBRE', label: 'Cobre' },
  { id: 'EIN', label: 'Empresario' },
]
function bucketRangoGen(id) {
  if (['ORO_MASTER','ORO_SENIOR','ORO_EJECUTIVO','PLATINO','DIAMANTE','DIAMANTE_MASTER','DOBLE_DIAMANTE'].includes(id)) return 'ORO_EJECUTIVO'
  if (['ORO','ORO_EXPERTO','ORO_PREMIER','ORO_ELITE'].includes(id)) return 'ORO'
  return id
}

// ── Puntos y valor por nivel: una tarjeta por nivel con toda su info junta.
// Se usa dentro de Genealogia (sobre la persona seleccionada) y en Mi Red
// (pantalla de inicio, sobre toda la organizacion) — por eso vive separado
// y se expone en window, en vez de quedar atado al estado de un solo panel.
function NivelesPorRed({ raiz, tc, pasaFiltro, defaultAbierto = true }) {
  ;({ getRango, valorPuntoDe, buildTree, getInitials, useIsMobile, RankBadge, RANGO_IMG, RANGOS, TC_FALLBACK, Icons, S } = window)
  const isMobile = useIsMobile()
  const [mostrarNiveles, setMostrarNiveles] = useState(defaultAbierto)
  if (!raiz) return null
  const tcVal = tc || TC_FALLBACK
  const nivelStats = {}
  const walkNivel = (n, d) => {
    if (d > 0) {
      const rangoId = getRango(n.rango).id
      if (!nivelStats[d]) nivelStats[d] = { personas: 0, activos: 0, pp: 0, pg: 0, mxn: 0 }
      nivelStats[d].personas++
      if (((n.pp || 0) + (n.pg || 0)) > 0) nivelStats[d].activos++
      nivelStats[d].pp += (n.pp || 0)
      nivelStats[d].pg += (n.pg || 0)
      nivelStats[d].mxn += (n.pp || 0) * valorPuntoDe(rangoId)
    }
    const hijos = (n.children || []).filter(c => !pasaFiltro || pasaFiltro(c))
    for (const c of hijos) walkNivel(c, d + 1)
  }
  walkNivel(raiz, 0)
  const niveles = Object.keys(nivelStats).map(Number).sort((a, b) => a - b)
  if (!niveles.length) return null
  const tot = niveles.reduce((acc, d) => {
    acc.personas += nivelStats[d].personas
    acc.pp += nivelStats[d].pp
    acc.pg += nivelStats[d].pg
    acc.mxn += nivelStats[d].mxn
    return acc
  }, { personas: 0, pp: 0, pg: 0, mxn: 0 })
  const fMXN = v => '$' + Math.round(v).toLocaleString('es-MX')
  const fUSD = v => 'USD $' + Math.round(v / tcVal).toLocaleString('en-US')
  const Row = ({ label, value, color }) => (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 }}>
      <span style={{ fontSize: 9.5, color: 'var(--win-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.02em', whiteSpace: 'nowrap' }}>{label}</span>
      <span style={{ fontSize: 12.5, fontWeight: 800, color, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{value}</span>
    </div>
  )
  return (
    <div style={{ ...S.card, marginBottom: 14, padding: '12px 16px' }}>
      <div
        onClick={() => setMostrarNiveles(v => !v)}
        title={mostrarNiveles ? 'Ocultar' : 'Mostrar'}
        style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: mostrarNiveles ? 10 : 0, cursor: 'pointer', userSelect: 'none' }}>
        <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#C47F17', boxShadow: '0 0 6px #C47F17' }} />
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--win-muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>Puntos y valor por nivel</span>
        <span style={{ fontSize: 10, color: 'var(--win-muted)', marginLeft: 4 }}>· TC: ${tcVal.toFixed(2)} MXN/USD</span>
        <div style={{ marginLeft: 'auto', width: 14, height: 14, color: 'var(--win-muted)', transform: mostrarNiveles ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}><Icons.ChevDown/></div>
      </div>

      {mostrarNiveles && (
      <>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '7px 14px', borderRadius: 20, background: 'var(--win-accent-l)', border: '1px solid var(--win-accent)', marginBottom: 12 }}>
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--win-accent)', flexShrink: 0 }} />
        <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--win-title)' }}>Tu organización llega hasta el Nivel {niveles[niveles.length - 1]}</span>
      </div>
      <div style={{ fontSize: 10.5, color: 'var(--win-muted)', marginBottom: 12, lineHeight: 1.4 }}>
        Los valores en MXN/USD de esta tabla son un <b style={{ color: 'var(--win-text)' }}>estimado de referencia</b> (PP × valor de punto según el rango de cada persona) — no es un cálculo oficial de reembolso de NICE.
      </div>
      {/* Una tarjeta por nivel, todas en una sola fila (scroll horizontal en móvil) */}
      <div style={{ display: isMobile ? 'flex' : 'grid', flexWrap: isMobile ? 'nowrap' : undefined, gridTemplateColumns: isMobile ? undefined : `repeat(${niveles.length}, 1fr)`, gap: 10, overflowX: isMobile ? 'auto' : 'visible', paddingBottom: isMobile ? 4 : 0 }}>
        {niveles.map(d => {
          const s = nivelStats[d]
          const pct = s.personas > 0 ? Math.round(s.activos / s.personas * 100) : 0
          const color = pct >= 50 ? 'var(--win-green)' : pct >= 25 ? 'var(--win-gold)' : 'var(--win-red)'
          return (
            <div key={d} style={{ background: 'var(--win-surface2)', border: '1px solid var(--win-border)', borderRadius: 10, padding: '12px 12px', flexShrink: isMobile ? 0 : undefined, width: isMobile ? 160 : 'auto' }}>
              <div style={{ textAlign: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 17, fontWeight: 800, color: 'var(--win-title)', fontVariantNumeric: 'tabular-nums' }}>Nivel {d}</span>
              </div>
              <div style={{ textAlign: 'center', fontSize: 14, fontWeight: 800, color, fontVariantNumeric: 'tabular-nums', marginBottom: 5 }}>{pct}%</div>
              <div style={{ height: 5, background: 'var(--win-border)', borderRadius: 3, overflow: 'hidden', marginBottom: 4 }}>
                <div style={{ width: pct + '%', height: '100%', background: color }} />
              </div>
              <div style={{ fontSize: 9.5, color: 'var(--win-muted)', textAlign: 'center', marginBottom: 10 }}>{s.activos} de {s.personas} activos</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, paddingTop: 10, borderTop: '1px solid var(--win-border)' }}>
                <Row label="Personas" value={s.personas} color="var(--win-text)" />
                <Row label="PP" value={s.pp.toLocaleString()} color="var(--win-gold)" />
                <Row label="PG" value={s.pg.toLocaleString()} color="#7C3AED" />
                <Row label="Valor MXN" value={fMXN(s.mxn)} color="#16A34A" />
                <Row label="Valor USD" value={fUSD(s.mxn)} color="var(--win-accent)" />
              </div>
            </div>
          )
        })}
      </div>
      {/* Total de la red — resumen debajo, no forma parte de las tarjetas por nivel */}
      <div style={{ marginTop: 12, background: 'var(--win-accent-l)', border: '1.5px solid var(--win-accent)', borderRadius: 10, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--win-title)' }}>Total de la red</span>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', marginLeft: isMobile ? 0 : 'auto' }}>
          <Row label="Personas" value={tot.personas} color="var(--win-text)" />
          <Row label="PP" value={tot.pp.toLocaleString()} color="var(--win-gold)" />
          <Row label="PG" value={tot.pg.toLocaleString()} color="#7C3AED" />
          <Row label="Valor MXN" value={fMXN(tot.mxn)} color="#16A34A" />
          <Row label="Valor USD" value={fUSD(tot.mxn)} color="var(--win-accent)" />
        </div>
      </div>
      </>
      )}
    </div>
  )
}

// ── Árbol en pantalla completa (celular): tarjetas grandes, ramas con "+", buscador,
// ruta, resumen y tarjeta de la persona abajo con "Ver ficha" / "Explorar equipo".
// Es una vista aparte: la Genealogía de siempre no se modifica. ──
const FS_PAD = 24, FS_GX = 18, FS_GY = 54, FS_PAG = 6, FS_CW = 148, FS_CH = 168, FS_MED = 62, FS_SHEET = 172, FS_PANEL = 340
const fsClamp = z => Math.min(2, Math.max(0.3, z))
const FsIco = {
  Cerrar: () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{width:'100%',height:'100%'}}><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
  Ajustar: () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{width:'100%',height:'100%'}}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>,
  Flecha: () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{width:'100%',height:'100%'}}><polyline points="6 15 12 9 18 15"/></svg>,
  Dedo: () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{width:'100%',height:'100%'}}><path d="M9 11V5a1.5 1.5 0 0 1 3 0v5l4.2 1a2 2 0 0 1 1.5 2.3L16.6 20H9.8L6 14.5a1.6 1.6 0 0 1 2.7-1.7L9 13.2"/><path d="M3 6h3M18 6h3M4.5 4.5 3 6l1.5 1.5M19.5 4.5 21 6l-1.5 1.5"/></svg>,
}

function fsRuta(origen, ein) {
  if (!origen) return null
  if (origen.ein === ein) return [origen]
  for (const c of origen.children || []) {
    const sub = fsRuta(c, ein)
    if (sub) return [origen, ...sub]
  }
  return null
}

// Acomodo "tidy tree": cada hoja ocupa una tarjeta y cada padre se centra sobre sus
// hijos visibles, así nunca se enciman. Solo recorre las ramas abiertas.
function fsLayout(raiz, expandidos, limites, hijosDe, pag = FS_PAG) {
  const nodos = [], enlaces = [], toggles = []
  let maxX = 0, maxY = 0
  const colocar = (n, depth, x0) => {
    const y = FS_PAD + depth * (FS_CH + FS_GY)
    maxY = Math.max(maxY, y + FS_CH + 24)
    const hijos = hijosDe(n)
    if (!hijos.length || !expandidos.has(n.ein)) {
      const cx = x0 + FS_CW / 2
      nodos.push({ n, x: x0, y, cx })
      if (hijos.length) toggles.push({ ein: n.ein, cx, y: y + FS_CH, abierto: false, total: hijos.length })
      maxX = Math.max(maxX, x0 + FS_CW)
      return { w: FS_CW, cx }
    }
    const vis = hijos.slice(0, limites[n.ein] || pag)
    const resto = hijos.length - vis.length
    const centros = []
    let x = x0
    vis.forEach((c, i) => {
      if (i > 0) x += FS_GX
      const r = colocar(c, depth + 1, x)
      centros.push(r.cx)
      x += r.w
    })
    if (resto > 0) {
      x += FS_GX
      const cxm = x + FS_CW / 2
      nodos.push({ mas: true, padre: n.ein, resto, x, y: y + FS_CH + FS_GY, cx: cxm })
      centros.push(cxm)
      maxX = Math.max(maxX, x + FS_CW)
      x += FS_CW
    }
    const cx = (centros[0] + centros[centros.length - 1]) / 2
    nodos.push({ n, x: cx - FS_CW / 2, y, cx })
    enlaces.push({ px: cx, py: y + FS_CH, hijos: centros, cy: y + FS_CH + FS_GY })
    toggles.push({ ein: n.ein, cx, y: y + FS_CH, abierto: true, total: hijos.length })
    return { w: x - x0, cx }
  }
  if (raiz) colocar(raiz, 0, FS_PAD)
  return { nodos, enlaces, toggles, ancho: maxX + FS_PAD, alto: maxY + FS_PAD }
}

// Conector con esquinas redondeadas que corre por el hueco entre filas.
function fsConector(px, py, cx, cy) {
  if (Math.abs(cx - px) < 1) return `M${px} ${py} V${cy}`
  const mid = py + (cy - py) / 2
  const r = Math.min(12, Math.abs(cx - px) / 2, (cy - py) / 4)
  const s = cx > px ? 1 : -1
  return `M${px} ${py} V${mid - r} Q${px} ${mid} ${px + s * r} ${mid} H${cx - s * r} Q${cx} ${mid} ${cx} ${mid + r} V${cy}`
}

function FsTarjeta({ rec, seleccionada, esRaiz, onSel, modoActividad }) {
  const n = rec.n
  const r = getRango(n.rango)
  const activo = ((n.pp || 0) + (n.pg || 0)) > 0
  // Modo actividad: verde = con puntos este periodo, gris = sin puntos.
  const fondo = !modoActividad ? 'var(--win-surface)' : activo ? 'rgba(22,163,74,.20)' : 'rgba(156,163,175,.22)'
  const borde = seleccionada ? '2px solid var(--win-accent)' : modoActividad ? (activo ? '2.5px solid #16A34A' : '1.5px solid #9CA3AF') : esRaiz ? '1.5px solid var(--win-accent)' : '1px solid var(--win-border)'
  return (
    <div role="button" tabIndex={0} title={n.nombre}
      onClick={() => onSel(n)} onKeyDown={e => { if (e.key === 'Enter') onSel(n) }}
      style={{position:'absolute',left:rec.x,top:rec.y,width:FS_CW,height:FS_CH,boxSizing:'border-box',padding:'12px 8px 18px',borderRadius:18,background:fondo,border:borde,boxShadow:seleccionada?'0 0 0 4px rgba(59,130,246,.28), 0 0 26px rgba(59,130,246,.45)':(modoActividad && activo)?'0 0 16px rgba(22,163,74,.45)':'0 8px 20px -12px rgba(0,0,0,.55)',filter:(modoActividad && !activo)?'grayscale(1)':'none',opacity:(modoActividad && !activo)?0.65:1,transition:'background .2s, opacity .2s, filter .2s',display:'flex',flexDirection:'column',alignItems:'center',gap:6,textAlign:'center',userSelect:'none',WebkitUserSelect:'none',cursor:'pointer'}}>
      <div title={`PP ${(n.pp || 0).toLocaleString()} · PG ${(n.pg || 0).toLocaleString()}`} style={{position:'absolute',top:6,right:6,display:'flex',flexDirection:'column',alignItems:'flex-end',gap:3,pointerEvents:'none'}}>
        {[{k:'PP',v:n.pp||0,c:'#B7791F',bg:'rgba(245,184,66,.22)'},{k:'PG',v:n.pg||0,c:'#7C3AED',bg:'rgba(124,58,237,.18)'}].map(x => (
          <span key={x.k} style={{fontSize:9.5,fontWeight:800,lineHeight:1,padding:'2px 5px',borderRadius:8,background:x.bg,color:x.v>0?x.c:'var(--win-muted)',opacity:x.v>0?1:.6,fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap'}}>{x.k} {x.v>=10000?(x.v/1000).toFixed(1)+'k':x.v.toLocaleString()}</span>
        ))}
      </div>
      <div style={{position:'relative',width:FS_MED,height:FS_MED,borderRadius:'50%',background:r.bg,border:`2px solid ${r.color}`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,boxSizing:'border-box',boxShadow:`0 0 14px ${r.color}55`}}>
        {RANGO_IMG[r.id]
          ? <img src={RANGO_IMG[r.id]} alt={r.label} draggable={false} style={{width:FS_MED-8,height:FS_MED-8,objectFit:'contain'}}/>
          : <span style={{fontSize:18,fontWeight:700,color:r.color}}>{getInitials(n.nombre)}</span>}
        <span title={activo?'Con puntos este periodo':'Sin puntos este periodo'} style={{position:'absolute',right:-1,bottom:-1,width:13,height:13,borderRadius:'50%',background:activo?'#16A34A':'#E5E7EB',border:'2px solid var(--win-surface)'}}/>
      </div>
      <span style={{padding:'1px 10px',borderRadius:20,background:r.bg,color:r.color,fontSize:11,fontWeight:700,whiteSpace:'nowrap',maxWidth:'100%',overflow:'hidden',textOverflow:'ellipsis'}}>{r.label}</span>
      <div style={{fontSize:12.5,fontWeight:800,color:'var(--win-title)',lineHeight:1.2,display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical',overflow:'hidden',wordBreak:'normal',overflowWrap:'normal'}}>{n.nombre.split(' ').slice(0, 2).join(' ')}</div>
      <div style={{fontSize:10,color:'var(--win-muted)'}}>EIN {n.ein}</div>
    </div>
  )
}

function GenealogiaPantallaCompleta({ tree, afiliados, periodos, onPlanAccion, pasaFiltro, filtroRangos, toggleFiltro, filtroActividad, toggleActividad, onRestaurar, onRestaurarActividad, raizInicial, onClose }) {
  ;({ getRango, valorPuntoDe, buildTree, getInitials, useIsMobile, RankBadge, RANGO_IMG, RANGOS, TC_FALLBACK, Icons, S } = window)
  const principal = tree[0] || null
  const esMovil = useIsMobile()
  const pag = esMovil ? FS_PAG : 8
  const nodoPorEin = useMemo(() => {
    const m = new Map()
    const walk = n => { m.set(n.ein, n); (n.children || []).forEach(walk) }
    tree.forEach(walk)
    return m
  }, [tree])

  const [rootEin, setRootEin] = useState((raizInicial || principal || {}).ein || null)
  const [pila, setPila] = useState([])
  const [selEin, setSelEin] = useState(rootEin)
  const [sheet, setSheet] = useState(false)
  const [buscando, setBuscando] = useState(false)
  const [ficha, setFicha] = useState(null)
  const [expandidos, setExpandidos] = useState(() => new Set(rootEin ? [rootEin] : []))
  const [limites, setLimites] = useState({})
  const [vista, setVista] = useState({ x: 0, y: 0, z: 1 })
  const [vp, setVp] = useState({ w: 390, h: 600 })
  const [pendiente, setPendiente] = useState(null)
  const [cab, setCab] = useState(true)
  const [pista, setPista] = useState(true)
  const [modoActividad, setModoActividad] = useState(false)
  const [q, setQ] = useState('')
  const [drop, setDrop] = useState(false)
  const [sinFiltro, setSinFiltro] = useState(false)
  // Línea ascendente del nodo raíz actual: EINs de quien lo presentó, revelados
  // uno a la vez con el botón "+" de arriba. Índice 0 = su presentador directo.
  const [ascendientes, setAscendientes] = useState([])

  const filtro = sinFiltro ? null : pasaFiltro
  // Filtro de rango: oculta a la persona y a su equipo (como antes).
  // Filtro de actividad: oculta solo a la persona; su equipo que sí pasa el filtro
  // sube a colgar de la persona visible de arriba, para no perder a nadie con puntos.
  const pasaActividad = n => !filtroActividad || filtroActividad.has(((n.pp || 0) + (n.pg || 0)) > 0 ? 'activo' : 'inactivo')
  const pasaRango = n => !filtroRangos || filtroRangos.has(bucketRangoGen(getRango(n.rango).id))
  const hijosDe = n => {
    const hs = n.children || []
    if (!filtro) return hs
    const out = []
    for (const c of hs) {
      if (!pasaRango(c)) continue
      if (pasaActividad(c)) out.push(c)
      else out.push(...hijosDe(c))
    }
    return out
  }
  const raiz = (rootEin && nodoPorEin.get(rootEin)) || principal
  const raizEin = raiz ? raiz.ein : null
  const topeAscendente = ascendientes.length ? nodoPorEin.get(ascendientes[ascendientes.length - 1]) : raiz
  const siguienteAscendente = topeAscendente && topeAscendente.einPresentador ? nodoPorEin.get(topeAscendente.einPresentador) : null
  const subirNivel = () => {
    if (!siguienteAscendente) return
    setAscendientes(prev => [...prev, siguienteAscendente.ein])
    setVista(v => ({ ...v, y: v.y + (FS_CH + FS_GY) * v.z }))
  }

  const conteos = useMemo(() => {
    const m = new Map()
    const contar = n => {
      const hs = hijosDe(n)
      let t = 0, act = 0
      for (const c of hs) {
        const r = contar(c)
        t += 1 + r.equipo
        act += (((c.pp || 0) + (c.pg || 0)) > 0 ? 1 : 0) + r.activos
      }
      m.set(n.ein, { directos: hs.length, equipo: t, activos: act })
      return { equipo: t, activos: act }
    }
    tree.forEach(contar)
    return m
  }, [tree, sinFiltro, pasaFiltro])
  const layout = useMemo(() => fsLayout(raiz, expandidos, limites, hijosDe, pag), [raiz, expandidos, limites, sinFiltro, pasaFiltro, pag])

  const vpRef = useRef(null)
  const vistaRef = useRef(vista)
  vistaRef.current = vista
  const selNodo = selEin ? nodoPorEin.get(selEin) : null
  const panelAbierto = !esMovil && sheet && !!selNodo
  const altoVisible = Math.max(160, vp.h - (esMovil && sheet && selNodo ? FS_SHEET : 0))
  const anchoVisible = Math.max(200, vp.w - (panelAbierto ? FS_PANEL : 0))

  // Bloquea el scroll de la página de fondo y cierra con Escape.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Mientras la vista está abierta, Safari no debe ampliar la página (el zoom lo maneja el árbol).
    const meta = document.querySelector('meta[name=viewport]')
    const metaPrev = meta ? meta.getAttribute('content') : null
    if (meta) meta.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1')
    const onKey = e => { if (e.key === 'Escape') { if (ficha) setFicha(null); else onClose() } }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; if (meta && metaPrev !== null) meta.setAttribute('content', metaPrev); window.removeEventListener('keydown', onKey) }
  }, [ficha])

  useEffect(() => {
    const el = vpRef.current
    if (!el) return
    const medir = () => setVp({ w: el.clientWidth, h: el.clientHeight })
    medir()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', medir)
      return () => window.removeEventListener('resize', medir)
    }
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Al cambiar de raíz: solo se abre su primer nivel, salvo que una búsqueda
  // haya dejado preparadas las ramas necesarias para llegar a alguien.
  const preparado = useRef(null)
  useEffect(() => {
    if (!raizEin) return
    const p = preparado.current
    preparado.current = null
    setAscendientes([])
    setExpandidos(p ? p.expandidos : new Set([raizEin]))
    setLimites(p ? p.limites : {})
    setPendiente(p ? p.pendiente : { ein: raizEin, modo: 'arriba' })
    if (!p) setSelEin(raizEin)
  }, [raizEin])

  useEffect(() => {
    if (!pendiente) return
    const rec = layout.nodos.find(r => r.n && r.n.ein === pendiente.ein)
    setPendiente(null)
    if (!rec) return
    setVista(v => {
      if (pendiente.modo === 'fijo') return { ...v, x: pendiente.sx - rec.cx * v.z, y: pendiente.sy - rec.y * v.z }
      if (pendiente.modo === 'arriba') return { ...v, x: anchoVisible / 2 - rec.cx * v.z, y: 16 - rec.y * v.z }
      const z = Math.max(v.z, 0.9)
      return { z, x: anchoVisible / 2 - rec.cx * z, y: altoVisible / 2 - (rec.y + FS_CH / 2) * z }
    })
  }, [pendiente, layout])

  const zoomEn = (f, px, py) => setVista(v => {
    const z = fsClamp(typeof f === 'function' ? f(v.z) : f)
    const k = z / v.z
    return { z, x: px - (px - v.x) * k, y: py - (py - v.y) * k }
  })
  const zoomBoton = f => zoomEn(z => z * f, anchoVisible / 2, altoVisible / 2)

  // Arrastrar el fondo (dedo o mouse) mueve el mapa; dos dedos hacen zoom.
  const punteros = useRef(new Map())
  const gesto = useRef(null)
  const arrastro = useRef(false)
  const local = e => {
    const rect = vpRef.current.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  const iniciarGesto = () => {
    const pts = [...punteros.current.values()]
    const v = vistaRef.current
    if (pts.length >= 2) {
      const [a, b] = pts
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
      gesto.current = { tipo: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: v.z, px: (mx - v.x) / v.z, py: (my - v.y) / v.z }
    } else if (pts.length === 1) {
      gesto.current = { tipo: 'pan', sx: pts[0].x, sy: pts[0].y, vx: v.x, vy: v.y }
    } else {
      gesto.current = null
    }
  }
  const onPointerDown = e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (e.target.closest && e.target.closest('button,input,a,[data-nopan]')) return
    if (punteros.current.size === 0) arrastro.current = false
    punteros.current.set(e.pointerId, local(e))
    iniciarGesto()
  }
  const onPointerMove = e => {
    if (!punteros.current.has(e.pointerId)) return
    punteros.current.set(e.pointerId, local(e))
    const g = gesto.current
    if (!g) return
    if (g.tipo === 'pinch') {
      const [a, b] = [...punteros.current.values()]
      if (!b) return
      const z = fsClamp(g.z0 * Math.hypot(a.x - b.x, a.y - b.y) / g.d0)
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
      arrastro.current = true
      setPista(false)
      setVista({ z, x: mx - g.px * z, y: my - g.py * z })
      return
    }
    const p = punteros.current.get(e.pointerId)
    const dx = p.x - g.sx, dy = p.y - g.sy
    if (!arrastro.current) {
      if (Math.hypot(dx, dy) < 6) return
      arrastro.current = true
      setPista(false)
      try { vpRef.current.setPointerCapture(e.pointerId) } catch (_) {}
    }
    setVista(v => ({ ...v, x: g.vx + dx, y: g.vy + dy }))
  }
  const onPointerUp = e => {
    if (!punteros.current.has(e.pointerId)) return
    punteros.current.delete(e.pointerId)
    iniciarGesto()
  }
  useEffect(() => {
    const el = vpRef.current
    if (!el) return
    const onWheel = e => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      zoomEn(z => z * Math.exp(-e.deltaY * 0.0015), e.clientX - rect.left, e.clientY - rect.top)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const ajustar = () => {
    const z = fsClamp(Math.min(anchoVisible / layout.ancho, altoVisible / layout.alto) * 0.96)
    setVista({ z, x: (anchoVisible - layout.ancho * z) / 2, y: 10 })
  }
  // Mantiene fija en pantalla la tarjeta tocada mientras el árbol se reacomoda.
  const fijar = ein => {
    const rec = layout.nodos.find(r => r.n && r.n.ein === ein)
    if (rec) setPendiente({ ein, modo: 'fijo', sx: rec.cx * vista.z + vista.x, sy: rec.y * vista.z + vista.y })
  }
  const toggleRama = ein => {
    fijar(ein)
    setExpandidos(prev => { const n = new Set(prev); n.has(ein) ? n.delete(ein) : n.add(ein); return n })
  }
  const verMas = padre => {
    fijar(padre)
    setLimites(l => ({ ...l, [padre]: (l[padre] || pag) + pag }))
  }

  // Cambiar la raíz solo cambia lo que se muestra: el patrocinador real no se toca.
  const cambiarRaiz = ein => {
    if (!ein || ein === raizEin) return false
    setPila(p => [...p, raizEin])
    setRootEin(ein)
    return true
  }
  const irPrincipal = () => { if (principal) { if (!cambiarRaiz(principal.ein)) { setExpandidos(new Set([raizEin])); setLimites({}); setPendiente({ ein: raizEin, modo: 'arriba' }) } } }
  const explorar = ein => { setSheet(true); cambiarRaiz(ein) }
  const seleccionar = n => {
    if (arrastro.current) return
    setSelEin(n.ein)
    setSheet(true)
  }

  // Abre las ramas necesarias para llegar a alguien, lo centra y lo resalta.
  const localizar = ein => {
    if (!nodoPorEin.get(ein) || !principal) return
    let base = raiz
    let ruta = fsRuta(base, ein)
    let cambia = false
    if (!ruta) { base = principal; ruta = fsRuta(principal, ein); cambia = true }
    if (!ruta) return
    const oculto = !!filtro && !ruta.slice(1).every(filtro)
    if (oculto) setSinFiltro(true)
    const hijosIdx = n => (oculto || !filtro) ? (n.children || []) : (n.children || []).filter(filtro)
    const exp = new Set(cambia ? [] : expandidos)
    const lims = cambia ? {} : { ...limites }
    exp.add(base.ein)
    for (let i = 0; i < ruta.length - 1; i++) {
      const padre = ruta[i], hijo = ruta[i + 1]
      exp.add(padre.ein)
      const idx = hijosIdx(padre).findIndex(h => h.ein === hijo.ein)
      if (idx >= pag) lims[padre.ein] = Math.max(lims[padre.ein] || pag, Math.ceil((idx + 1) / pag) * pag)
    }
    const pend = { ein, modo: 'centro' }
    setSelEin(ein)
    setSheet(true)
    if (cambia && base.ein !== raizEin) {
      preparado.current = { expandidos: exp, limites: lims, pendiente: pend }
      setPila(p => [...p, raizEin])
      setRootEin(base.ein)
    } else {
      setExpandidos(exp)
      setLimites(lims)
      setPendiente(pend)
    }
  }
  const sugerencias = q.trim()
    ? afiliados.filter(a => a.nombre.toLowerCase().includes(q.toLowerCase()) || String(a.ein).includes(q.trim())).slice(0, 8)
    : []

  const pgVis = raiz ? sumarPGVisible(raiz, filtro) : { pg: 0 }
  const cr = raiz ? (conteos.get(raiz.ein) || { directos: 0, equipo: 0 }) : { directos: 0, equipo: 0 }
  const cs = selNodo ? (conteos.get(selNodo.ein) || { directos: 0, equipo: 0, activos: 0 }) : { directos: 0, equipo: 0, activos: 0 }
  const rs = selNodo ? getRango(selNodo.rango) : null
  const migas = principal && raiz ? (fsRuta(principal, raiz.ein) || [raiz]) : []
  const listaRuta = migas.length > 1 ? migas.slice(1) : migas
  const btn = { minHeight: 44, minWidth: 44, borderRadius: 12, border: '1px solid var(--win-border)', background: 'var(--win-surface)', color: 'var(--win-title)', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 0, flexShrink: 0 }
  const flot = { ...btn, boxShadow: '0 4px 12px rgba(0,0,0,.35)' }
  const abajo = esMovil && sheet && selNodo ? FS_SHEET : 0
  const sinDirectos = !cs.directos || (selNodo && selNodo.ein === raizEin)
  const activoSel = selNodo ? ((selNodo.pp || 0) + (selNodo.pg || 0)) > 0 : false
  const elegir = a => { setQ(a.nombre); setDrop(false); setBuscando(false); localizar(a.ein) }

  const listaSug = drop && sugerencias.length > 0 && (
    <div style={{position:'absolute',top:'100%',left:0,right:0,marginTop:6,background:'var(--win-surface)',border:'1px solid var(--win-border)',borderRadius:12,boxShadow:'0 12px 30px rgba(0,0,0,.4)',maxHeight:'44vh',overflowY:'auto',zIndex:20,touchAction:'pan-y'}}>
      {sugerencias.map(a => {
        const r = getRango(a.rango)
        return (
          <div key={a.ein} onMouseDown={() => elegir(a)} style={{display:'flex',alignItems:'center',gap:10,padding:'10px 12px',cursor:'pointer',borderBottom:'1px solid var(--win-border)'}}>
            <div style={{width:34,height:34,borderRadius:'50%',background:r.bg,border:`1.5px solid ${r.color}66`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
              {RANGO_IMG[r.id] ? <img src={RANGO_IMG[r.id]} alt="" style={{width:28,height:28,objectFit:'contain'}}/> : <span style={{fontSize:10,fontWeight:700,color:r.color}}>{getInitials(a.nombre)}</span>}
            </div>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontSize:13.5,fontWeight:600,color:'var(--win-title)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{a.nombre}</div>
              <div style={{fontSize:11,color:'var(--win-muted)'}}>EIN {a.ein} · {r.label}</div>
            </div>
          </div>
        )
      })}
    </div>
  )
  const campoBusqueda = (
    <div style={{display:'flex',alignItems:'center',gap:10,height:46,padding:'0 14px',border:'1px solid var(--win-accent)',borderRadius:14,background:'var(--win-surface2)'}}>
      <div style={{width:18,height:18,color:'var(--win-muted)',flexShrink:0}}><Icons.Search/></div>
      <input autoFocus={esMovil} value={q} onChange={e => { setQ(e.target.value); setDrop(true) }} onFocus={() => setDrop(true)} onBlur={() => setTimeout(() => setDrop(false), 150)}
        placeholder="Buscar nombre o EIN" style={{flex:1,minWidth:0,border:'none',background:'transparent',fontSize:16,color:'var(--win-text)',fontFamily:'inherit',outline:'none'}}/>
      {q && <button onClick={() => { setQ(''); setDrop(true) }} aria-label="Limpiar búsqueda" style={{border:'none',background:'transparent',color:'var(--win-muted)',cursor:'pointer',fontSize:20,fontWeight:700,padding:'0 4px'}}>×</button>}
    </div>
  )
  const rutaJSX = (
    <div style={{display:'flex',alignItems:'center',gap:8,marginTop:8,padding:'0 10px',minHeight:38,border:'1px solid var(--win-border)',borderRadius:12,background:'var(--win-surface2)',overflowX:'auto',whiteSpace:'nowrap',touchAction:'pan-x'}}>
      <button onClick={irPrincipal} aria-label="Ir a mi red" style={{border:'none',background:'transparent',color:'var(--win-accent)',cursor:'pointer',padding:'4px 2px',display:'inline-flex',alignItems:'center'}}><span style={{width:18,height:18,display:'inline-flex'}}><Icons.Home/></span></button>
      <button onClick={irPrincipal} style={{border:'none',background:'transparent',color:'var(--win-accent)',cursor:'pointer',padding:'4px 2px',fontSize:13,fontWeight:700,fontFamily:'inherit'}}>← Árbol principal</button>
      {listaRuta.map((m, i) => (
        <React.Fragment key={m.ein}>
          <span style={{color:'var(--win-muted)'}}>›</span>
          {i === listaRuta.length - 1
            ? <span style={{fontSize:13,fontWeight:800,color:'var(--win-title)'}}>{m.nombre}</span>
            : <button onClick={() => cambiarRaiz(m.ein)} style={{border:'none',background:'transparent',color:'var(--win-accent)',cursor:'pointer',padding:'4px 2px',fontSize:13,fontWeight:600,fontFamily:'inherit'}}>{m.nombre.split(' ').slice(0, 2).join(' ')}</button>}
        </React.Fragment>
      ))}
    </div>
  )
  const avisoFiltros = sinFiltro && (
    <div style={{marginTop:6,fontSize:11,color:'var(--win-muted)'}}>Se desactivaron los filtros para mostrar esa búsqueda. <button onClick={() => setSinFiltro(false)} style={{border:'none',background:'transparent',color:'var(--win-accent)',fontWeight:700,cursor:'pointer',padding:0,fontFamily:'inherit',fontSize:11}}>Restaurar</button></div>
  )
  const resumenJSX = (
    <div style={{display:'flex',alignItems:'center',gap:8,marginTop:8,padding:'6px 8px',border:'1px solid var(--win-border)',borderRadius:12,background:'var(--win-surface2)'}}>
      <div style={{textAlign:'center',padding:'4px 10px',borderRadius:10,background:'linear-gradient(135deg, rgba(124,58,237,.22), rgba(124,58,237,.08))',border:'1.5px solid rgba(124,58,237,.5)',flexShrink:0}}>
        <div style={{fontSize:17,fontWeight:800,color:'#7C3AED',lineHeight:1,fontVariantNumeric:'tabular-nums'}}>{pgVis.pg.toLocaleString()}</div>
        <div style={{fontSize:8.5,fontWeight:700,color:'#7C3AED',marginTop:2,whiteSpace:'nowrap'}}>PG EN EL ÁRBOL</div>
      </div>
      <div style={{flex:1,minWidth:0,textAlign:'center',borderLeft:'1px solid var(--win-border)'}}>
        <div style={{fontSize:17,fontWeight:800,color:'var(--win-title)',lineHeight:1.1}}>{cr.directos}</div>
        <div style={{fontSize:10.5,color:'var(--win-muted)'}}>Directos</div>
      </div>
      <div style={{flex:1,minWidth:0,textAlign:'center',borderLeft:'1px solid var(--win-border)'}}>
        <div style={{fontSize:17,fontWeight:800,color:'var(--win-accent)',lineHeight:1.1}}>{cr.equipo}</div>
        <div style={{fontSize:10.5,color:'var(--win-muted)',whiteSpace:'nowrap'}}>Total ramificación</div>
      </div>
    </div>
  )

  const nodo = (
    <div style={{position:'fixed',inset:0,zIndex:300,background:'var(--win-bg)',display:'flex',flexDirection:'column',overflow:'hidden',overscrollBehavior:'contain',touchAction:'none'}}>
      {esMovil ? (
        /* Celular: barra superior fina; buscar y resumen se abren/cierran con botones */
        <div style={{flexShrink:0,padding:'calc(8px + env(safe-area-inset-top)) 10px 8px',background:'var(--win-surface)',borderBottom:'1px solid var(--win-border)',position:'relative',zIndex:5}}>
          <div style={{display:'flex',alignItems:'center',gap:8}}>
            <button onClick={onClose} aria-label="Cerrar pantalla completa" title="Cerrar" style={btn}><span style={{width:18,height:18,display:'inline-flex'}}><FsIco.Cerrar/></span></button>
            <div style={{flex:1,minWidth:0,textAlign:'center'}}>
              <img src="./assets/logo-horizontal.jpg" alt="Red NICE Analizer" style={{height:38,width:'auto',maxWidth:'100%',objectFit:'contain',borderRadius:8,verticalAlign:'middle'}}/>
            </div>
            <button onClick={() => setBuscando(v => !v)} aria-label="Buscar" title="Buscar nombre o EIN" style={{...btn,background:buscando?'var(--win-accent)':'var(--win-surface)',color:buscando?'#fff':'var(--win-title)',borderColor:buscando?'var(--win-accent)':'var(--win-border)'}}><span style={{width:18,height:18,display:'inline-flex'}}><Icons.Search/></span></button>
            <button onClick={() => setCab(v => !v)} aria-label={cab ? 'Ocultar el resumen' : 'Mostrar el resumen'} title={cab ? 'Ocultar resumen' : 'Mostrar resumen'} style={btn}><span style={{width:18,height:18,display:'inline-flex',transform:cab?'none':'rotate(180deg)',transition:'transform .15s'}}><FsIco.Flecha/></span></button>
          </div>
          {buscando && (<div style={{position:'relative',marginTop:8}}>{campoBusqueda}{listaSug}</div>)}
          {cab && (<>{rutaJSX}{resumenJSX}{avisoFiltros}</>)}
        </div>
      ) : (
        /* Computadora: buscador siempre visible y resumen en la misma barra */
        <div style={{flexShrink:0,padding:'10px 18px 10px',background:'var(--win-surface)',borderBottom:'1px solid var(--win-border)',position:'relative',zIndex:5}}>
          <div style={{display:'flex',alignItems:'center',gap:16}}>
            <button onClick={onClose} title="Cerrar (Esc)" style={{...btn,padding:'0 16px'}}><span style={{width:16,height:16,display:'inline-flex'}}><FsIco.Cerrar/></span>Cerrar</button>
            <img src="./assets/logo-horizontal.jpg" alt="Red NICE Analizer" style={{height:44,width:'auto',objectFit:'contain',flexShrink:0,borderRadius:8}}/>
            <div style={{position:'relative',flex:'0 1 400px',minWidth:200}}>{campoBusqueda}{listaSug}</div>
            <div style={{marginLeft:'auto',display:'flex',alignItems:'center',gap:12,flexShrink:0}}>
              <div style={{textAlign:'center',padding:'5px 14px',borderRadius:10,background:'linear-gradient(135deg, rgba(124,58,237,.22), rgba(124,58,237,.08))',border:'1.5px solid rgba(124,58,237,.5)'}}>
                <div style={{fontSize:19,fontWeight:800,color:'#7C3AED',lineHeight:1,fontVariantNumeric:'tabular-nums'}}>{pgVis.pg.toLocaleString()}</div>
                <div style={{fontSize:9,fontWeight:700,color:'#7C3AED',marginTop:3,whiteSpace:'nowrap'}}>PG EN EL ÁRBOL</div>
              </div>
              <div style={{textAlign:'center',padding:'0 6px',borderLeft:'1px solid var(--win-border)',paddingLeft:14}}>
                <div style={{fontSize:19,fontWeight:800,color:'var(--win-title)',lineHeight:1.1}}>{cr.directos}</div>
                <div style={{fontSize:11,color:'var(--win-muted)'}}>Directos</div>
              </div>
              <div style={{textAlign:'center',padding:'0 6px',borderLeft:'1px solid var(--win-border)',paddingLeft:14}}>
                <div style={{fontSize:19,fontWeight:800,color:'var(--win-accent)',lineHeight:1.1}}>{cr.equipo}</div>
                <div style={{fontSize:11,color:'var(--win-muted)',whiteSpace:'nowrap'}}>Total ramificación</div>
              </div>
            </div>
          </div>
          {rutaJSX}
          {avisoFiltros}
        </div>
      )}

      {/* Lienzo: ocupa todo el espacio restante */}
      <div style={{position:'relative',flex:1,minHeight:0,overflow:'hidden',background:'radial-gradient(circle at 1px 1px, var(--win-border) 1px, transparent 0) 0 0 / 22px 22px, var(--win-bg)'}}>
        <div ref={vpRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          style={{position:'absolute',inset:0,overflow:'hidden',touchAction:'none',cursor:'grab'}}>
          {raiz && (
            <div style={{position:'absolute',left:0,top:0,width:layout.ancho,height:layout.alto,transform:`translate(${vista.x}px, ${vista.y}px) scale(${vista.z})`,transformOrigin:'0 0',willChange:'transform'}}>
              <svg width={layout.ancho} height={layout.alto} style={{position:'absolute',left:0,top:0,overflow:'visible',pointerEvents:'none'}}>
                {layout.enlaces.map((e, i) => e.hijos.map((cx, j) => (
                  <path key={i + '-' + j} d={fsConector(e.px, e.py, cx, e.cy)} fill="none" stroke="var(--win-accent)" strokeOpacity={0.75} strokeWidth={2.5} strokeLinecap="round"/>
                )))}
              </svg>
              {layout.nodos.map(rec => rec.mas ? (
                <div key={'mas-' + rec.padre} role="button" tabIndex={0}
                  onClick={() => { if (!arrastro.current) verMas(rec.padre) }} onKeyDown={e => { if (e.key === 'Enter') verMas(rec.padre) }}
                  style={{position:'absolute',left:rec.x,top:rec.y,width:FS_CW,height:FS_CH,boxSizing:'border-box',borderRadius:18,border:'2px dashed var(--win-accent)',background:'var(--win-accent-l)',color:'var(--win-accent)',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:6,cursor:'pointer',fontWeight:800,textAlign:'center',padding:10,userSelect:'none'}}>
                  <div style={{fontSize:26}}>+{rec.resto}</div>
                  <div style={{fontSize:12}}>Ver más de esta rama</div>
                </div>
              ) : (
                <FsTarjeta key={rec.n.ein} rec={rec} seleccionada={rec.n.ein === selEin} esRaiz={rec.n.ein === raiz.ein} onSel={seleccionar} modoActividad={modoActividad}/>
              ))}
              {layout.toggles.map(t => (
                <button key={'t' + t.ein} onClick={e => { e.stopPropagation(); toggleRama(t.ein) }}
                  aria-label={t.abierto ? 'Ocultar su equipo' : `Mostrar ${t.total} directos`} title={t.abierto ? 'Ocultar su equipo (no borra a nadie)' : `Mostrar ${t.total} directo${t.total === 1 ? '' : 's'}`}
                  style={{position:'absolute',left:t.cx - 19,top:t.y - 19,width:38,height:38,borderRadius:'50%',border:'2.5px solid var(--win-accent)',background:'var(--win-surface)',color:'var(--win-accent)',fontSize:t.abierto?20:12.5,fontWeight:800,cursor:'pointer',boxShadow:'0 4px 12px rgba(0,0,0,.35)',padding:0,fontFamily:'inherit',zIndex:2}}>
                  {t.abierto ? '−' : `+${t.total}`}
                </button>
              ))}
              {/* Línea ascendente: quién presentó a la raíz actual, revelada hacia arriba
                  un nivel a la vez con el botón "+". Usa el mismo cx que la raíz para
                  quedar centrada, y coordenadas y negativas (el lienzo no recorta hacia
                  arriba, solo el viewport con scroll/zoom). */}
              {(() => {
                const raizRec = layout.nodos.find(rc => rc.n && rc.n.ein === raizEin)
                if (!raizRec) return null
                const cxAsc = raizRec.cx
                const nivelY = i => raizRec.y - i * (FS_CH + FS_GY)
                return (
                  <React.Fragment>
                    <svg width={layout.ancho} height={layout.alto} style={{position:'absolute',left:0,top:0,overflow:'visible',pointerEvents:'none'}}>
                      {ascendientes.map((ein, i) => (
                        <path key={'ascl-' + ein} d={`M${cxAsc} ${nivelY(i)} V${nivelY(i + 1) + FS_CH}`} fill="none" stroke="var(--win-accent)" strokeOpacity={0.75} strokeWidth={2.5} strokeLinecap="round"/>
                      ))}
                    </svg>
                    {ascendientes.map((ein, i) => {
                      const n = nodoPorEin.get(ein)
                      if (!n) return null
                      const y = nivelY(i + 1)
                      return <FsTarjeta key={'asc-tj-' + ein} rec={{ n, x: cxAsc - FS_CW / 2, y, cx: cxAsc }} seleccionada={n.ein === selEin} esRaiz={false} onSel={seleccionar} modoActividad={modoActividad}/>
                    })}
                    {siguienteAscendente && (
                      <button onClick={e => { e.stopPropagation(); subirNivel() }}
                        aria-label={`Ver quién presentó a ${topeAscendente.nombre.split(' ')[0]}`}
                        title={`Ver línea ascendente de ${topeAscendente.nombre.split(' ')[0]}`}
                        style={{position:'absolute',left:cxAsc - 19,top:nivelY(ascendientes.length) - 19,width:38,height:38,borderRadius:'50%',border:'2.5px solid var(--win-gold)',background:'var(--win-surface)',color:'var(--win-gold)',fontSize:20,fontWeight:800,cursor:'pointer',boxShadow:'0 4px 12px rgba(0,0,0,.35)',padding:0,fontFamily:'inherit',zIndex:2}}>
                        +
                      </button>
                    )}
                  </React.Fragment>
                )
              })()}
            </div>
          )}
        </div>

        {/* Filtro de rangos: columna a la izquierda, mismo estilo que los controles de la derecha */}
        {filtroRangos && toggleFiltro && (() => {
          const hayFiltro = filtroRangos.size < RANGOS_FILTRO_GEN.length || (filtroActividad && filtroActividad.size < 2)
          const corto = { ORO_EJECUTIVO: 'Ejec.', ORO: 'Oro', PLATA: 'Plata', BRONCE: 'Bronce', COBRE: 'Cobre', EIN: 'Empr.' }
          const tocar = (fn) => () => { setSinFiltro(false); fn() }
          const fb = (on) => ({...flot, flexDirection:'column', gap:1, width:48, minHeight:50, padding:'4px 2px', flexShrink:0, border:on?'2px solid var(--win-accent)':'1px dashed var(--win-border)', opacity:on?1:0.45, filter:on?'none':'grayscale(1)'})
          return (
            <div data-nopan style={{position:'absolute',left:esMovil?4:8,bottom:esMovil?abajo + 6:64,display:'flex',flexDirection:'column',gap:6,zIndex:4,maxHeight:Math.max(120, altoVisible - (esMovil ? 150 : 130)),overflowY:'auto',scrollbarWidth:'none',padding:'6px 8px 6px 6px'}}>
              {hayFiltro && onRestaurar && (
                <button onClick={() => { setSinFiltro(false); onRestaurar() }} title="Mostrar todos los rangos y toda la actividad" aria-label="Mostrar todos" style={{...flot,minHeight:34,width:48,flexShrink:0,fontSize:10.5,padding:'0 2px'}}>Todos</button>
              )}
              {RANGOS_FILTRO_GEN.map(r => {
                const on = filtroRangos.has(r.id)
                return (
                  <button key={r.id} onClick={tocar(() => toggleFiltro(r.id))} aria-pressed={on} aria-label={(on ? 'Ocultar ' : 'Mostrar ') + r.label} title={(on ? 'Ocultar ' : 'Mostrar ') + r.label} style={fb(on)}>
                    {RANGO_IMG[r.id] ? <img src={RANGO_IMG[r.id]} alt="" style={{width:28,height:28,objectFit:'contain',pointerEvents:'none'}}/> : <span style={{width:28,height:28}}/>}
                    <span style={{fontSize:8.5,fontWeight:700,lineHeight:1,color:'var(--win-title)'}}>{corto[r.id] || r.label}</span>
                  </button>
                )
              })}
              {filtroActividad && toggleActividad && [
                { id:'activo', label:'Con pts', color:'#16A34A', relleno:true },
                { id:'inactivo', label:'Sin pts', color:'#9CA3AF', relleno:false },
              ].map(a => {
                const on = filtroActividad.has(a.id)
                return (
                  <button key={a.id} onClick={tocar(() => toggleActividad(a.id))} aria-pressed={on} aria-label={(on ? 'Ocultar ' : 'Mostrar ') + (a.id === 'activo' ? 'afiliados con puntos' : 'afiliados sin puntos')} title={(on ? 'Ocultar ' : 'Mostrar ') + (a.id === 'activo' ? 'afiliados con puntos' : 'afiliados sin puntos')} style={{...fb(on), minHeight:44}}>
                    <span style={{width:14,height:14,borderRadius:'50%',background:a.relleno?a.color:'transparent',border:'2px solid ' + a.color,display:'inline-block'}}/>
                    <span style={{fontSize:8.5,fontWeight:700,lineHeight:1,color:'var(--win-title)'}}>{a.label}</span>
                  </button>
                )
              })}
            </div>
          )
        })()}
        {/* Controles flotando sobre el árbol (celular: columna a la derecha; computadora: fila abajo a la izquierda) */}
        <div data-nopan style={esMovil
          ? {position:'absolute',right:10,bottom:abajo + 12,display:'flex',flexDirection:'column',gap:6,zIndex:4}
          : {position:'absolute',left:14,bottom:14,display:'flex',flexDirection:'row',alignItems:'center',gap:6,zIndex:4}}>
          <button onClick={() => zoomBoton(1 / 1.25)} aria-label="Alejar el árbol" title="Alejar el árbol" style={{...flot,fontSize:22,order:esMovil?3:1}}>−</button>
          <button onClick={() => zoomEn(1, anchoVisible / 2, altoVisible / 2)} title="Zoom del árbol al 100%" style={{...flot,fontSize:11.5,fontVariantNumeric:'tabular-nums',minWidth:esMovil?44:56,order:2}}>{Math.round(vista.z * 100)}%</button>
          <button onClick={() => zoomBoton(1.25)} aria-label="Acercar el árbol" title="Acercar el árbol" style={{...flot,fontSize:22,order:esMovil?1:3}}>+</button>
          <button onClick={ajustar} aria-label="Ajustar el árbol a la pantalla" title="Ajustar a la pantalla" style={{...flot,marginTop:esMovil?4:0,marginLeft:esMovil?0:8,order:4}}><span style={{width:18,height:18,display:'inline-flex'}}><FsIco.Ajustar/></span></button>
          <button onClick={() => localizar(selEin || (raiz && raiz.ein))} aria-label="Centrar" title="Centrar en la persona seleccionada" style={{...flot,order:5}}><span style={{width:19,height:19,display:'inline-flex'}}><Icons.Target/></span></button>
          <button onClick={() => { if (modoActividad && filtroActividad && filtroActividad.size < 2 && onRestaurarActividad) onRestaurarActividad(); setModoActividad(x => !x) }} aria-pressed={modoActividad}
            aria-label={modoActividad ? 'Quitar colores de actividad' : 'Pintar actividad: verde con puntos, gris sin puntos'}
            title={modoActividad ? 'Quitar colores de actividad' : 'Ver actividad: verde = con puntos, gris = sin puntos'}
            style={{...flot,order:6,marginTop:esMovil?4:0,marginLeft:esMovil?0:8,background:modoActividad?'#16A34A':flot.background,border:modoActividad?'1px solid #16A34A':flot.border,color:modoActividad?'#fff':'var(--win-title)'}}>
            <span style={{display:'inline-flex',alignItems:'center',gap:2}}>
              <span style={{width:10,height:10,borderRadius:'50%',background:modoActividad?'#fff':'#16A34A'}}/>
              <span style={{width:10,height:10,borderRadius:'50%',background:modoActividad?'rgba(255,255,255,.45)':'#9CA3AF'}}/>
            </span>
          </button>
        </div>

        {modoActividad && (() => {
          // Conteo del equipo completo de la raíz actual (sin filtros), para que no cambie al ocultar.
          let con = 0, sin = 0
          const walk = n => { for (const c of (n.children || [])) { (((c.pp || 0) + (c.pg || 0)) > 0) ? con++ : sin++; walk(c) } }
          if (raiz) walk(raiz)
          const fa = filtroActividad || new Set(['activo', 'inactivo'])
          const modo = fa.has('activo') && fa.has('inactivo') ? 'todos' : fa.has('activo') ? 'activo' : fa.has('inactivo') ? 'inactivo' : 'todos'
          const poner = m => {
            if (!toggleActividad) return
            setSinFiltro(false)
            const quiero = m === 'todos' ? ['activo', 'inactivo'] : [m]
            ;['activo', 'inactivo'].forEach(id => { if (fa.has(id) !== quiero.includes(id)) toggleActividad(id) })
          }
          const op = (m, color, texto) => (
            <button key={m} onClick={() => poner(m)} aria-pressed={modo === m}
              style={{display:'inline-flex',alignItems:'center',gap:5,border:'none',borderRadius:18,padding:'6px 11px',cursor:'pointer',fontFamily:'inherit',fontSize:12,fontWeight:700,whiteSpace:'nowrap',background:modo === m ? (m === 'inactivo' ? '#6B7280' : m === 'activo' ? '#16A34A' : 'var(--win-accent)') : 'transparent',color:modo === m ? '#fff' : 'var(--win-title)'}}>
              {color && <span style={{width:10,height:10,borderRadius:'50%',background:modo === m ? '#fff' : color}}/>}{texto}
            </button>
          )
          return (
            <div data-nopan style={{position:'absolute',top:10,left:esMovil ? '50%' : `calc((100% - ${panelAbierto ? FS_PANEL : 0}px) / 2)`,transform:'translateX(-50%)',display:'inline-flex',alignItems:'center',gap:2,padding:3,borderRadius:22,border:'1px solid var(--win-border2)',background:'var(--win-surface)',zIndex:4,maxWidth:'calc(100% - 16px)',overflowX:'auto',scrollbarWidth:'none',boxShadow:'0 6px 18px rgba(0,0,0,.25)'}}>
              {op('todos', null, `Todos (${con + sin})`)}
              {op('activo', '#16A34A', `Con puntos (${con})`)}
              {op('inactivo', '#9CA3AF', `Sin puntos (${sin})`)}
            </div>
          )
        })()}

        {pista && (
          <div style={{position:'absolute',left:esMovil ? '50%' : `calc((100% - ${panelAbierto ? FS_PANEL : 0}px) / 2)`,transform:'translateX(-50%)',bottom:esMovil ? abajo + 14 : 18,display:'inline-flex',alignItems:'center',gap:8,padding:'8px 16px',borderRadius:24,border:'1px solid var(--win-border2)',background:'var(--win-surface)',color:'var(--win-title)',fontSize:13,pointerEvents:'none',whiteSpace:'nowrap',boxShadow:'0 6px 18px rgba(0,0,0,.3)'}}>
            <span style={{width:20,height:20,display:'inline-flex',color:'var(--win-muted)'}}><FsIco.Dedo/></span>{esMovil ? 'Desliza para explorar' : 'Arrastra para moverte · rueda del mouse para zoom'}
          </div>
        )}

        {/* Celular: tarjeta compacta abajo */}
        {esMovil && sheet && selNodo && (
          <div data-nopan style={{position:'absolute',left:0,right:0,bottom:0,height:FS_SHEET,boxSizing:'border-box',background:'var(--win-surface)',borderTopLeftRadius:20,borderTopRightRadius:20,border:'1px solid var(--win-border)',borderBottom:'none',padding:'6px 14px calc(10px + env(safe-area-inset-bottom))',boxShadow:'0 -10px 30px rgba(0,0,0,.35)',zIndex:6,touchAction:'none',display:'flex',flexDirection:'column'}}>
            <div style={{width:40,height:4,borderRadius:3,background:'var(--win-border2)',margin:'0 auto 6px',flexShrink:0}}/>
            <button onClick={() => setSheet(false)} aria-label="Cerrar la tarjeta" style={{position:'absolute',top:6,right:6,width:44,height:44,border:'none',background:'transparent',color:'var(--win-title)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center'}}><span style={{width:18,height:18,display:'inline-flex'}}><FsIco.Cerrar/></span></button>
            <div style={{display:'flex',alignItems:'center',gap:12,paddingRight:40,flex:1,minHeight:0}}>
              <div style={{width:58,height:58,borderRadius:'50%',background:rs.bg,border:`2px solid ${rs.color}`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,boxSizing:'border-box'}}>
                {RANGO_IMG[rs.id] ? <img src={RANGO_IMG[rs.id]} alt={rs.label} style={{width:50,height:50,objectFit:'contain'}}/> : <span style={{fontSize:16,fontWeight:700,color:rs.color}}>{getInitials(selNodo.nombre)}</span>}
              </div>
              <div style={{minWidth:0}}>
                <div style={{fontSize:15,fontWeight:800,color:'var(--win-title)',lineHeight:1.2,display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical',overflow:'hidden',wordBreak:'normal',overflowWrap:'normal'}}>{selNodo.nombre}</div>
                <div style={{display:'flex',alignItems:'center',gap:8,marginTop:3,flexWrap:'wrap'}}>
                  <span style={{padding:'1px 10px',borderRadius:20,background:rs.bg,color:rs.color,fontSize:11.5,fontWeight:700,whiteSpace:'nowrap'}}>{rs.label}</span>
                  <span style={{fontSize:11.5,color:'var(--win-muted)'}}>EIN {selNodo.ein}</span>
                </div>
                <div style={{fontSize:11,color:'var(--win-muted)',marginTop:2}}>{cs.directos} directo{cs.directos === 1 ? '' : 's'} · {cs.equipo} en su equipo</div>
              </div>
            </div>
            <div style={{display:'flex',gap:10,marginTop:8,flexShrink:0}}>
              <button onClick={() => setFicha(selNodo.ein)} style={{...btn,flex:1,padding:'0 10px'}}><span style={{width:16,height:16,display:'inline-flex'}}><Icons.File/></span>Ver ficha</button>
              <button onClick={() => explorar(selNodo.ein)} disabled={sinDirectos} style={{...btn,flex:1.25,padding:'0 10px',background:'var(--win-accent)',borderColor:'var(--win-accent)',color:'#fff',opacity:sinDirectos ? 0.45 : 1,cursor:sinDirectos ? 'not-allowed' : 'pointer'}}><span style={{width:17,height:17,display:'inline-flex'}}><Icons.Network/></span>Explorar equipo</button>
            </div>
          </div>
        )}

        {/* Computadora: panel a la derecha con la ficha resumida */}
        {panelAbierto && (
          <aside data-nopan style={{position:'absolute',top:0,right:0,bottom:0,width:FS_PANEL,boxSizing:'border-box',background:'var(--win-surface)',borderLeft:'1px solid var(--win-border)',boxShadow:'-10px 0 30px -14px rgba(0,0,0,.45)',padding:'14px 20px 20px',overflowY:'auto',zIndex:6,touchAction:'pan-y'}}>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:14}}>
              <span style={{fontSize:14,fontWeight:700,color:'var(--win-title)'}}>Integrante seleccionado</span>
              <button onClick={() => setSheet(false)} aria-label="Cerrar el panel" title="Cerrar el panel" style={{width:34,height:34,border:'none',borderRadius:'50%',background:'var(--win-surface2)',color:'var(--win-muted)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',padding:0}}><span style={{width:13,height:13,display:'inline-flex'}}><FsIco.Cerrar/></span></button>
            </div>
            <div style={{display:'flex',alignItems:'center',gap:14}}>
              <div style={{width:84,height:84,borderRadius:'50%',background:rs.bg,border:`2px solid ${rs.color}`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,boxSizing:'border-box',boxShadow:`0 0 16px ${rs.color}55`}}>
                {RANGO_IMG[rs.id] ? <img src={RANGO_IMG[rs.id]} alt={rs.label} style={{width:74,height:74,objectFit:'contain'}}/> : <span style={{fontSize:22,fontWeight:700,color:rs.color}}>{getInitials(selNodo.nombre)}</span>}
              </div>
              <div style={{minWidth:0}}>
                <div style={{fontSize:17,fontWeight:800,color:'var(--win-title)',lineHeight:1.2,wordBreak:'normal',overflowWrap:'normal'}}>{selNodo.nombre}</div>
                <div style={{display:'flex',alignItems:'center',gap:8,marginTop:6,flexWrap:'wrap'}}>
                  <span style={{padding:'2px 11px',borderRadius:20,background:rs.bg,color:rs.color,fontSize:12,fontWeight:700,whiteSpace:'nowrap'}}>{rs.label}</span>
                  <span style={{display:'inline-flex',alignItems:'center',gap:5,padding:'2px 10px',borderRadius:20,background:'var(--win-surface2)',color:activoSel?'var(--win-green)':'var(--win-muted)',fontSize:11.5,fontWeight:700}}><span style={{width:8,height:8,borderRadius:'50%',background:activoSel?'#16A34A':'#9CA3AF'}}/>{activoSel ? 'Con puntos' : 'Sin puntos'}</span>
                </div>
                <div style={{fontSize:12,color:'var(--win-muted)',marginTop:5}}>EIN {selNodo.ein}</div>
              </div>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginTop:16}}>
              {[
                { l: 'Directos', v: cs.directos, c: 'var(--win-accent)' },
                { l: 'Equipo total', v: cs.equipo, c: 'var(--win-green)' },
                { l: 'PP', v: (selNodo.pp || 0).toLocaleString(), c: 'var(--win-gold)' },
                { l: 'PG', v: (selNodo.pg || 0).toLocaleString(), c: '#7C3AED' },
              ].map(x => (
                <div key={x.l} style={{textAlign:'center',padding:'10px 4px',borderRadius:10,background:'var(--win-surface2)',border:'1px solid var(--win-border)'}}>
                  <div style={{fontSize:18,fontWeight:800,color:x.c,fontVariantNumeric:'tabular-nums'}}>{x.v}</div>
                  <div style={{fontSize:10.5,color:'var(--win-muted)',fontWeight:600,marginTop:2}}>{x.l}</div>
                </div>
              ))}
            </div>
            <button onClick={() => localizar(selNodo.ein)} style={{...btn,width:'100%',marginTop:16,background:'var(--win-accent)',borderColor:'var(--win-accent)',color:'#fff'}}><span style={{width:17,height:17,display:'inline-flex'}}><Icons.Target/></span>Centrar en el árbol</button>
            <button onClick={() => explorar(selNodo.ein)} disabled={sinDirectos} title="Ver a esta persona y su rama como inicio del árbol" style={{...btn,width:'100%',marginTop:10,opacity:sinDirectos ? 0.45 : 1,cursor:sinDirectos ? 'not-allowed' : 'pointer'}}><span style={{width:17,height:17,display:'inline-flex'}}><Icons.Network/></span>Explorar equipo</button>
            <button onClick={() => setFicha(selNodo.ein)} style={{...btn,width:'100%',marginTop:10}}><span style={{width:16,height:16,display:'inline-flex'}}><Icons.File/></span>Ver ficha completa</button>
            {cs.equipo > 0 && (
              <div style={{marginTop:18,paddingTop:16,borderTop:'1px solid var(--win-border)'}}>
                <div style={{fontSize:12.5,fontWeight:700,color:'var(--win-title)',marginBottom:10}}>Actividad de su equipo</div>
                <div style={{display:'flex',alignItems:'center',gap:14}}>
                  <svg width="80" height="80" viewBox="0 0 88 88" style={{flexShrink:0}}>
                    <circle cx="44" cy="44" r="34" fill="none" stroke="var(--win-border)" strokeWidth="13"/>
                    <circle cx="44" cy="44" r="34" fill="none" stroke="#16A34A" strokeWidth="13" strokeDasharray={`${(cs.activos / cs.equipo) * 213.6} 213.6`} strokeDashoffset="53" strokeLinecap="round"/>
                    <text x="44" y="48" textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--win-title)">{Math.round(cs.activos / cs.equipo * 100)}%</text>
                  </svg>
                  <div style={{minWidth:0}}>
                    {[{ l: 'Con PP/PG', n: cs.activos, c: '#16A34A' }, { l: 'Sin movimiento', n: cs.equipo - cs.activos, c: '#9CA3AF' }].map(item => (
                      <div key={item.l} style={{display:'flex',alignItems:'center',gap:7,marginBottom:6,fontSize:11.5}}>
                        <div style={{width:9,height:9,borderRadius:'50%',background:item.c,flexShrink:0}}/>
                        <span style={{color:'var(--win-text)'}}>{item.l}</span>
                        <span style={{marginLeft:'auto',fontWeight:700,color:'var(--win-title)'}}>{item.n}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      <ArbolDetalle nodo={ficha ? nodoPorEin.get(ficha) : null} afiliados={afiliados} periodos={periodos} onClose={() => setFicha(null)} onPlanAccion={onPlanAccion}/>
    </div>
  )
  return (window.ReactDOM && window.ReactDOM.createPortal) ? window.ReactDOM.createPortal(nodo, document.body) : nodo
}

function PanelGenealogia({ afiliados, rootEin, onChangeRoot, tc, periodos, onPlanAccion, onSalir }) {
  ;({ getRango, valorPuntoDe, buildTree, getInitials, useIsMobile, RankBadge, RANGO_IMG, RANGOS, TC_FALLBACK, Icons, S } = window)
  const isMobile = useIsMobile()
  const tree = buildTree(afiliados)
  const [q, setQ] = useState('')
  const [drop, setDrop] = useState(false)
  const [tooltip, setTooltip] = useState(null)
  const [descargando, setDescargando] = useState(false)
  const [pantallaCompleta, setPantallaCompleta] = useState(true)
  const descargarArbol = async (raiz, pasaFiltro, extra) => {
    setDescargando(true)
    try {
      await window.exportTreeReport(raiz, pasaFiltro, extra)
    } catch (e) {
      console.error(e)
      alert('No se pudo generar el árbol.\n\nDetalle técnico (compártelo para poder arreglarlo):\n' + (e && (e.stack || e.message) ? (e.stack || e.message) : String(e)))
    } finally {
      setDescargando(false)
    }
  }
  const [seleccionado, setSeleccionado] = useState(null)
  const [zoom, setZoom] = useState(() => isMobile ? 0.6 : 1)
  const [history, setHistory] = useState([]) // pila de EINs anteriores
  const scrollRef = useRef(null)
  const [filtroRangos, setFiltroRangos] = useState(() => new Set(RANGOS_FILTRO_GEN.map(x => x.id)))
  const toggleFiltro = (id) => setFiltroRangos(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  const [filtroActividad, setFiltroActividad] = useState(() => new Set(['activo', 'inactivo']))
  const toggleActividad = (id) => setFiltroActividad(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  const restaurarFiltros = () => { setFiltroRangos(new Set(RANGOS_FILTRO_GEN.map(x => x.id))); setFiltroActividad(new Set(['activo', 'inactivo'])) }
  const esActivo = (n) => ((n.pp || 0) + (n.pg || 0)) > 0
  const pasaFiltro = (n) => filtroRangos.has(bucketRangoGen(getRango(n.rango).id)) && filtroActividad.has(esActivo(n) ? 'activo' : 'inactivo')

  const findInTree = (nodos, ein) => {
    for (const n of nodos) {
      if (n.ein === ein) return n
      const found = n.children?.length ? findInTree(n.children, ein) : null
      if (found) return found
    }
    return null
  }
  const raiz = rootEin ? findInTree(tree, rootEin) : null

  // breadcrumb: historial + raíz actual
  const breadcrumb = history
    .map(ein => { const n = findInTree(tree, ein); return n ? { ein, nombre: n.nombre } : null })
    .filter(Boolean)
  if (raiz) breadcrumb.push({ ein: raiz.ein, nombre: raiz.nombre })

  // Encuentra la ruta de ancestros (EINs) desde la raíz hasta el EIN dado (sin incluirlo)
  const findPath = (nodos, ein, acc=[]) => {
    for (const n of nodos || []) {
      if (n.ein === ein) return acc
      const sub = findPath(n.children, ein, [...acc, n.ein])
      if (sub) return sub
    }
    return null
  }

  const navegarA = (ein) => {
    if (ein === rootEin) return
    // Siempre reconstruir el historial con la ruta completa de ancestros,
    // para que el breadcrumb muestre "Árbol principal › ... › NOMBRE"
    // tanto si se navega por clic como si se selecciona desde el buscador.
    const path = findPath(tree, ein) || []
    setHistory(path)
    onChangeRoot(ein)
  }
  const regresar = () => {
    setHistory(h => {
      if (h.length === 0) { onChangeRoot(null); return h }
      const nuevo = h.slice(0, -1)
      onChangeRoot(h[h.length - 1])
      return nuevo
    })
  }
  const irPrincipal = () => { setHistory([]); onChangeRoot(null) }

  const sugerencias = q.trim()
    ? afiliados.filter(a =>
        a.nombre.toLowerCase().includes(q.toLowerCase()) ||
        String(a.ein).includes(q.trim())
      ).slice(0, 8)
    : []

  const seleccionar = (a) => {
    // Desde el buscador: reconstruir el breadcrumb con la ruta real de ancestros
    // para que se vea "Árbol principal › ANCESTRO1 › ... › NOMBRE".
    const path = findPath(tree, a.ein) || []
    setHistory(path)
    if (a.ein !== rootEin) onChangeRoot(a.ein)
    setQ(a.nombre)
    setDrop(false)
  }

  // centrar árbol al cambiar de raíz
  useEffect(() => {
    if (!scrollRef.current || !raiz) return
    const el = scrollRef.current
    requestAnimationFrame(() => {
      el.scrollLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2)
      el.scrollTop = 0
    })
  }, [rootEin, zoom])

  const zoomIn = () => setZoom(z => Math.min(3, +(z + 0.15).toFixed(2)))
  const zoomOut = () => setZoom(z => Math.max(0.4, +(z - 0.15).toFixed(2)))
  const zoomReset = () => setZoom(isMobile ? 0.6 : 1)


  return (
    <div>
      {/* La vista embebida (no pantalla completa) queda oculta a propósito: Genealogía
          siempre abre directo en pantalla completa. No se borra por si se reactiva. */}
      {!pantallaCompleta && (
        <button onClick={() => setPantallaCompleta(true)} style={{width:'100%',maxWidth:isMobile?'none':420,minHeight:52,marginBottom:14,borderRadius:14,border:'1px solid var(--win-accent)',background:'var(--win-accent)',color:'#fff',fontSize:15,fontWeight:800,cursor:'pointer',fontFamily:'inherit',display:'flex',alignItems:'center',justifyContent:'center',gap:10,boxShadow:'0 6px 18px rgba(37,99,235,.35)'}}>
          <span style={{width:20,height:20,display:'inline-flex'}}><FsIco.Ajustar/></span>
          Ver el árbol en pantalla completa
        </button>
      )}
      {pantallaCompleta && (
        <GenealogiaPantallaCompleta tree={tree} afiliados={afiliados} periodos={periodos} onPlanAccion={onPlanAccion}
          pasaFiltro={pasaFiltro} filtroRangos={filtroRangos} toggleFiltro={toggleFiltro} filtroActividad={filtroActividad} toggleActividad={toggleActividad} onRestaurar={restaurarFiltros} onRestaurarActividad={() => setFiltroActividad(new Set(['activo', 'inactivo']))} raizInicial={raiz} onClose={onSalir || (() => setPantallaCompleta(false))}/>
      )}
      {!pantallaCompleta && (<>
      <div style={{...S.card,marginBottom:14}}>
        <div style={{...S.cardBody,display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
          <div style={{position:'relative',flex:1,minWidth:240,maxWidth:420}}>
            <div style={{display:'flex',alignItems:'center',gap:8,padding:'6px 10px',border:'1px solid var(--win-border)',borderRadius:6,background:'var(--win-surface2)'}}>
              <div style={{width:14,height:14,color:'var(--win-muted)'}}><Icons.Search/></div>
              <input
                value={q}
                onChange={e=>{setQ(e.target.value); setDrop(true)}}
                onFocus={()=>setDrop(true)}
                onBlur={()=>setTimeout(()=>setDrop(false),150)}
                placeholder="Buscar afiliado por nombre o EIN..."
                style={{flex:1,border:'none',background:'transparent',fontSize:13,color:'var(--win-text)',fontFamily:'inherit',outline:'none'}}/>
              {(q || rootEin) && (
                <button onClick={()=>{setQ(''); irPrincipal(); setDrop(false)}} style={{border:'none',background:'transparent',color:'var(--win-muted)',cursor:'pointer',fontSize:14,fontWeight:700}}>×</button>
              )}
            </div>
            {drop && sugerencias.length>0 && (
              <div style={{position:'absolute',top:'100%',left:0,right:0,marginTop:4,background:'var(--win-surface)',border:'1px solid var(--win-border)',borderRadius:6,boxShadow:'var(--shadow-md)',maxHeight:280,overflowY:'auto',zIndex:50}}>
                {sugerencias.map(a=>{
                  const r = getRango(a.rango)
                  return (
                    <div key={a.ein} onMouseDown={()=>seleccionar(a)} style={{display:'flex',alignItems:'center',gap:10,padding:'8px 12px',cursor:'pointer',borderBottom:'1px solid var(--win-border)'}}
                      onMouseEnter={e=>e.currentTarget.style.background='var(--win-surface2)'}
                      onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                      <div style={{width:28,height:28,borderRadius:'50%',background:r.bg,border:`1.5px solid ${r.color}66`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                        {RANGO_IMG[r.id]?<img src={RANGO_IMG[r.id]} alt="" style={{width:24,height:24,objectFit:'contain'}}/>:<span style={{fontSize:10,fontWeight:700,color:r.color}}>{getInitials(a.nombre)}</span>}
                      </div>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{fontSize:12,fontWeight:600,color:'var(--win-title)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{a.nombre}</div>
                        <div style={{fontSize:10,color:'var(--win-muted)'}}>EIN {a.ein} · {r.label}</div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
          <div style={{marginLeft:'auto',fontSize:11,color:'var(--win-muted)'}}>
            {raiz ? `${raiz.nombre} · ${countDescendants(raiz)+1} afiliados` : 'Selecciona una persona'}
          </div>
        </div>
        <div style={{padding:'14px 16px',borderTop:'1px solid var(--win-border)',background:'var(--win-surface2)',display:'flex',flexDirection:isMobile?'column':'row',gap:isMobile?16:24,alignItems:'stretch'}}>
          <div style={{flex:isMobile?'none':3,minWidth:0}}>
            <div style={{fontSize:10,fontWeight:700,letterSpacing:'.06em',color:'var(--win-muted)',textTransform:'uppercase',marginBottom:10}}>Filtrar rangos:</div>
            <div style={{display:isMobile?'flex':'grid',flexWrap:isMobile?'nowrap':undefined,gridTemplateColumns:isMobile?undefined:`repeat(${RANGOS_FILTRO_GEN.length}, 1fr)`,gap:12,overflowX:isMobile?'auto':'visible',paddingBottom:isMobile?4:0}}>
              {RANGOS_FILTRO_GEN.map(f => {
                const rDef = RANGOS.find(rr => rr.id === f.id)
                const checked = filtroRangos.has(f.id)
                return (
                  <label key={f.id} style={{display:'flex',flexDirection:'column',alignItems:'center',gap:4,cursor:'pointer',userSelect:'none',opacity:checked?1:0.5,flexShrink:isMobile?0:undefined,width:isMobile?72:'auto'}}>
                    {RANGO_IMG[f.id] && <img src={RANGO_IMG[f.id]} alt={f.label} style={{width:isMobile?36:44,height:isMobile?36:44,objectFit:'contain'}}/>}
                    <span style={{background:rDef?.bg,color:rDef?.color,padding:'2px 8px',borderRadius:20,fontSize:10,fontWeight:600,whiteSpace:'nowrap'}}>{f.label}</span>
                    <input type="checkbox" checked={checked} onChange={()=>toggleFiltro(f.id)} style={{cursor:'pointer',accentColor:'var(--win-accent)'}}/>
                  </label>
                )
              })}
            </div>
          </div>
          <div style={{flex:isMobile?'none':1,minWidth:isMobile?'auto':160,paddingTop:isMobile?14:0,borderTop:isMobile?'1px solid var(--win-border)':'none',paddingLeft:isMobile?0:24,borderLeft:isMobile?'none':'1px solid var(--win-border)'}}>
            <div style={{fontSize:10,fontWeight:700,letterSpacing:'.06em',color:'var(--win-muted)',textTransform:'uppercase',marginBottom:10}}>Actividad:</div>
            <div style={{display:'flex',flexWrap:'nowrap',gap:16,overflowX:isMobile?'auto':'visible',paddingBottom:isMobile?4:0}}>
              {[
                { id:'activo', label:'Con puntos', color:'#16A34A', relleno:true },
                { id:'inactivo', label:'Sin puntos', color:'#9CA3AF', relleno:false },
              ].map(f => {
                const checked = filtroActividad.has(f.id)
                return (
                  <label key={f.id} style={{display:'flex',flexDirection:'column',alignItems:'center',gap:4,cursor:'pointer',userSelect:'none',opacity:checked?1:0.5,flexShrink:0,width:isMobile?72:'auto'}}>
                    <div style={{width:isMobile?36:44,height:isMobile?36:44,display:'flex',alignItems:'center',justifyContent:'center'}}>
                      <div style={{width:isMobile?15:18,height:isMobile?15:18,borderRadius:'50%',background:f.relleno?f.color:'transparent',border:`2px solid ${f.color}`}}/>
                    </div>
                    <span style={{background:f.color+'22',color:f.color,padding:'2px 8px',borderRadius:20,fontSize:10,fontWeight:600,whiteSpace:'nowrap'}}>{f.label}</span>
                    <input type="checkbox" checked={checked} onChange={()=>toggleActividad(f.id)} style={{cursor:'pointer',accentColor:f.color}}/>
                  </label>
                )
              })}
            </div>
          </div>
        </div>
      </div>
      <div style={S.card}>
        <div style={{...S.cardHeader, flexWrap: isMobile ? 'wrap' : 'nowrap'}}>
          <button onClick={regresar} disabled={!rootEin && history.length===0}
            title="Regresar a la vista anterior"
            style={{height:28,padding:'0 10px',marginRight:6,border:'1px solid var(--win-border)',borderRadius:6,background:(!rootEin && history.length===0)?'var(--win-surface)':'var(--win-surface2)',cursor:(!rootEin && history.length===0)?'not-allowed':'pointer',fontSize:11,fontWeight:600,color:'var(--win-title)',opacity:(!rootEin && history.length===0)?0.5:1,display:'flex',alignItems:'center',gap:4}}>
            ← Regresar
          </button>
          <button onClick={irPrincipal} disabled={!rootEin && history.length===0}
            title="Volver al árbol principal"
            style={{height:28,padding:'0 10px',marginRight:10,border:'1px solid var(--win-border)',borderRadius:6,background:(!rootEin && history.length===0)?'var(--win-surface)':'var(--win-surface2)',cursor:(!rootEin && history.length===0)?'not-allowed':'pointer',fontSize:11,fontWeight:600,color:'var(--win-title)',opacity:(!rootEin && history.length===0)?0.5:1}}>
            ⌂ Árbol principal
          </button>
          <span style={{...S.cardTitle, ...(isMobile ? {order:1, width:'100%', marginTop:6} : {})}}>{raiz ? `Ramificaciones de ${raiz.nombre}` : 'Ramificaciones'}</span>
          <div style={{marginLeft: isMobile ? 0 : 'auto',display:'flex',alignItems:'center',gap:6}}>
            <button onClick={zoomOut} title="Alejar" style={{width:isMobile?36:28,height:isMobile?36:28,border:'1px solid var(--win-border)',borderRadius:6,background:'var(--win-surface2)',cursor:'pointer',fontSize:16,fontWeight:700,color:'var(--win-title)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>−</button>
            <button onClick={zoomReset} title="Restablecer zoom" style={{minWidth:50,height:isMobile?36:28,padding:'0 8px',border:'1px solid var(--win-border)',borderRadius:6,background:'var(--win-surface2)',cursor:'pointer',fontSize:11,fontWeight:600,color:'var(--win-title)',fontVariantNumeric:'tabular-nums',flexShrink:0}}>{Math.round(zoom*100)}%</button>
            <button onClick={zoomIn} title="Acercar" style={{width:isMobile?36:28,height:isMobile?36:28,border:'1px solid var(--win-border)',borderRadius:6,background:'var(--win-surface2)',cursor:'pointer',fontSize:16,fontWeight:700,color:'var(--win-title)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>+</button>
          </div>
        </div>

        {/* Breadcrumb */}
        <div style={{display:'flex',alignItems:'center',flexWrap:'wrap',gap:6,padding:'8px 16px',borderBottom:'1px solid var(--win-border)',background:'var(--win-surface2)',fontSize:11}}>
          <button onClick={irPrincipal} style={{border:'none',background:'transparent',color:rootEin?'var(--win-accent)':'var(--win-title)',cursor:'pointer',fontWeight:700,padding:0,fontSize:11}}>
            Árbol principal
          </button>
          {breadcrumb.map((b, i) => {
            const esUltimo = i === breadcrumb.length - 1
            return (
              <span key={b.ein+'-'+i} style={{display:'flex',alignItems:'center',gap:6}}>
                <span style={{color:'var(--win-muted)'}}>›</span>
                {esUltimo ? (
                  <span style={{color:'var(--win-title)',fontWeight:700}}>{b.nombre}</span>
                ) : (
                  <button onClick={()=>{
                    // saltar a un ancestro: recortar history hasta ese índice
                    setHistory(history.slice(0, i))
                    onChangeRoot(b.ein)
                  }} style={{border:'none',background:'transparent',color:'var(--win-accent)',cursor:'pointer',padding:0,fontSize:11,fontWeight:600}}>
                    {b.nombre}
                  </button>
                )}
              </span>
            )
          })}
        </div>

        {/* Tarjeta de info de la persona seleccionada */}
        {raiz && (() => {
          const rr = getRango(raiz.rango)
          const directos = (raiz.children || []).filter(c => !pasaFiltro || pasaFiltro(c)).length
          const total = countDescendantsFiltrado(raiz, pasaFiltro)
          const pgVis = sumarPGVisible(raiz, pasaFiltro)
          return (
            <>
            <div style={{display:'flex',flexDirection:isMobile?'column':'row',alignItems:isMobile?'stretch':'center',gap:isMobile?12:14,padding:'12px 16px',borderBottom:'1px solid var(--win-border)',background:'var(--win-surface)'}}>
              <div style={{display:'flex',alignItems:'center',gap:14,minWidth:0}}>
                <div style={{width:52,height:52,borderRadius:'50%',background:rr.bg,border:`2px solid ${rr.color}`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,boxShadow:'0 0 0 3px rgba(37,99,235,.18)'}}>
                  {RANGO_IMG[rr.id]
                    ? <img src={RANGO_IMG[rr.id]} alt={rr.label} style={{width:44,height:44,objectFit:'contain'}}/>
                    : <span style={{fontSize:14,fontWeight:700,color:rr.color}}>{getInitials(raiz.nombre)}</span>}
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:14,fontWeight:700,color:'var(--win-title)'}}>{raiz.nombre}</div>
                  <div style={{display:'flex',gap:6,marginTop:4,flexWrap:'wrap'}}>
                    <span style={{background:rr.bg,color:rr.color,padding:'2px 8px',borderRadius:10,fontSize:10,fontWeight:700}}>{rr.label}</span>
                    <span style={{fontSize:10,color:'var(--win-muted)'}}>EIN {raiz.ein}</span>
                  </div>
                </div>
              </div>
              <div style={{display:'flex',alignItems:'center',gap:isMobile?10:14,fontSize:11,flexWrap:'wrap',marginLeft:isMobile?0:'auto',justifyContent:isMobile?'space-between':'flex-start'}}>
                <div style={{textAlign:'center',padding:isMobile?'6px 12px':'8px 16px',borderRadius:12,background:'linear-gradient(135deg, rgba(124,58,237,.14), rgba(124,58,237,.05))',border:'1.5px solid rgba(124,58,237,.4)',boxShadow:'0 0 0 3px rgba(124,58,237,.07)'}}>
                  <div style={{fontSize:isMobile?18:24,fontWeight:800,color:'#7C3AED',lineHeight:1,fontVariantNumeric:'tabular-nums',letterSpacing:'-.01em'}}>{pgVis.pg.toLocaleString()}</div>
                  <div style={{color:'#7C3AED',fontWeight:700,letterSpacing:'.04em',fontSize:10,marginTop:3,whiteSpace:'nowrap'}}>PG EN EL ÁRBOL</div>
                </div>
                <div style={{textAlign:'center'}}>
                  <div style={{fontSize:18,fontWeight:700,color:'var(--win-title)'}}>{directos}</div>
                  <div style={{color:'var(--win-muted)',whiteSpace:'nowrap'}}>Directos{filtroRangos.size < RANGOS_FILTRO_GEN.length ? ' *' : ''}</div>
                </div>
                <div style={{textAlign:'center'}}>
                  <div style={{fontSize:18,fontWeight:700,color:'var(--win-accent)'}}>{total}</div>
                  <div style={{color:'var(--win-muted)',whiteSpace:'nowrap'}}>Total ramificación{filtroRangos.size < RANGOS_FILTRO_GEN.length ? ' *' : ''}</div>
                </div>
                <button onClick={()=>descargarArbol(raiz, pasaFiltro, {pg: pgVis.pg})} disabled={descargando} title="Descargar el árbol visible como imagen" style={{display:'flex',alignItems:'center',justifyContent:'center',gap:7,padding:isMobile?'9px 12px':'9px 16px',borderRadius:9,background:'var(--win-accent)',border:'none',color:'#fff',fontSize:12.5,fontWeight:600,cursor:descargando?'default':'pointer',fontFamily:'inherit',boxShadow:'0 2px 8px rgba(37,99,235,.35)',whiteSpace:'nowrap',width:isMobile?'100%':'auto',opacity:descargando?0.7:1}}>
                  <div style={{width:15,height:15,flexShrink:0}}>{descargando?'⏳':<Icons.Download/>}</div>
                  {descargando?'Generando…':'Descargar Árbol'}
                </button>
              </div>
            </div>
            {filtroRangos.size < RANGOS_FILTRO_GEN.length && (
              <div style={{padding:'6px 16px',background:'var(--win-surface2)',borderBottom:'1px solid var(--win-border)',fontSize:10.5,color:'var(--win-muted)'}}>
                * Cuenta solo los rangos marcados en "Filtrar rangos" — no el total real de tu red.
              </div>
            )}
          </>
          )
        })()}

        {/* ── Puntos y valor por nivel ── */}
        <NivelesPorRed raiz={raiz} tc={tc} pasaFiltro={pasaFiltro} defaultAbierto={false} />

        <div ref={scrollRef} style={{...S.cardBody,overflow:'auto',padding:'24px 16px',position:'relative'}}>
          {!raiz ? (
            <div style={{padding:'48px 16px',textAlign:'center',color:'var(--win-muted)',fontSize:13}}>
              Selecciona una persona para ver su genealogía.
              <div style={{marginTop:6,fontSize:11}}>Usa el buscador de arriba o haz clic en un nodo.</div>
            </div>
          ) : (
            <div style={{display:'inline-flex',justifyContent:'center',minWidth:'100%',transform:`scale(${zoom})`,transformOrigin:'top center',transition:'transform .15s ease'}}>
              <GenealogiaNodo
                nodo={raiz}
                pasaFiltro={pasaFiltro}
                selectedEin={rootEin}
                onSelect={(n)=>{ setSeleccionado(n); navegarA(n.ein) }}
                onHover={(n,e)=>setTooltip({a:n,x:e.clientX,y:e.clientY})}
                onLeave={()=>setTooltip(null)}/>
            </div>
          )}
        </div>
      </div>
      </>)}

      <ArbolDetalle nodo={seleccionado} afiliados={afiliados} periodos={periodos} onClose={()=>setSeleccionado(null)} onPlanAccion={onPlanAccion}/>

      {tooltip && (
        <div style={{
          position:'fixed',zIndex:999,pointerEvents:'none',
          left:Math.min(tooltip.x+10,window.innerWidth-150),
          top:Math.max(tooltip.y-60,8),
          background:'var(--win-tooltip-bg)',color:'var(--win-tooltip-fg)',
          borderRadius:6,padding:'6px 10px',
          fontSize:10,minWidth:110,maxWidth:160,
          boxShadow:'0 3px 12px rgba(0,0,0,.3)'
        }}>
          <div style={{fontWeight:700,fontSize:11,marginBottom:2,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{tooltip.a.nombre}</div>
          <div style={{opacity:.75,marginBottom:2}}>EIN {tooltip.a.ein}</div>
          <div><b style={{color:'var(--win-gold)'}}>{tooltip.a.pp}</b> PP</div>
        </div>
      )}
    </div>
  )
}

function countDescendants(nodo) {
  if (!nodo.children?.length) return 0
  return nodo.children.reduce((acc,c)=>acc+1+countDescendants(c),0)
}

// Igual que countDescendants pero solo cuenta ramas que pasan el filtro de rangos
function countDescendantsFiltrado(nodo, pasaFiltro) {
  const hijos = (nodo.children || []).filter(c => !pasaFiltro || pasaFiltro(c))
  return hijos.reduce((acc,c)=>acc+1+countDescendantsFiltrado(c, pasaFiltro),0)
}

// Suma los PG de la rama visible según el filtro de rangos (incluye la raíz)
function sumarPGVisible(nodo, pasaFiltro) {
  let pg = (nodo.pg || 0), nodos = 1
  for (const c of (nodo.children || [])) {
    if (pasaFiltro && !pasaFiltro(c)) continue
    const r = sumarPGVisible(c, pasaFiltro)
    pg += r.pg; nodos += r.nodos
  }
  return { pg, nodos }
}

// ── Red visual de 5 generaciones ──
function RedVisual({ sel, afiliados, filtroRangos, bucketRango }) {
  ;({ getRango, valorPuntoDe, buildTree, getInitials, useIsMobile, RankBadge, RANGO_IMG, RANGOS, TC_FALLBACK, Icons, S } = window)
  const [tooltip, setTooltip] = useState(null)

  const pasaFiltro = (a) => {
    if (!filtroRangos || !bucketRango) return true
    const id = getRango(a.rango).id
    return filtroRangos.has(bucketRango(id))
  }

  // Obtener descendientes hasta 3 generaciones
  const getDescendientes = (einRaiz, maxGen) => {
    const resultado = []
    const buscar = (ein, genActual) => {
      if (genActual > maxGen) return
      const hijos = afiliados.filter(a => a.einPresentador === ein)
      hijos.forEach(h => {
        resultado.push({ ...h, genRelativa: genActual })
        buscar(h.ein, genActual + 1)
      })
    }
    buscar(einRaiz, 1)
    return resultado
  }

  const descAll = getDescendientes(sel.ein, 5)
  const desc = descAll.filter(pasaFiltro)
  const gen1 = desc.filter(d => d.genRelativa === 1)
  const gen2 = desc.filter(d => d.genRelativa === 2)
  const gen3 = desc.filter(d => d.genRelativa === 3)
  const gen4 = desc.filter(d => d.genRelativa === 4)
  const gen5 = desc.filter(d => d.genRelativa === 5)
  const rSel = getRango(sel.rango)

  const Bolita = ({ a, size=36 }) => {
    const r = getRango(a.rango)
    const activo = (a.pp + a.pg) > 0
    const esOro = r.id.includes('ORO') || r.id === 'PLATINO' || r.id.includes('DIAMANTE')
    return (
      <div style={{ position: 'relative', display: 'inline-block' }}
        onMouseEnter={e => setTooltip({ a, x: e.clientX, y: e.clientY })}
        onMouseLeave={() => setTooltip(null)}>
        <div style={{
          width: size, height: size, borderRadius: '50%',
          background: r.bg, border: `2px solid ${activo ? r.color : '#D1D5DB'}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: size > 30 ? 10 : 8, fontWeight: 700, color: r.color,
          cursor: 'pointer', transition: '.15s', position: 'relative',
          boxShadow: esOro ? `0 0 0 3px ${r.color}33` : 'none'
        }}>
          {RANGO_IMG[r.id] ? <img src={RANGO_IMG[r.id]} alt={r.label} style={{ width: size - 6, height: size - 6, objectFit: 'contain' }}/> : <span style={{ fontSize: size > 30 ? 10 : 8, fontWeight: 700, color: r.color }}>{getInitials(a.nombre)}</span>}
          {/* Indicador de actividad */}
          <div style={{
            position: 'absolute', bottom: -1, right: -1,
            width: 10, height: 10, borderRadius: '50%',
            background: activo ? '#16A34A' : '#D1D5DB',
            border: '1.5px solid var(--win-surface)'
          }}/>
        </div>
      </div>
    )
  }

  const totalActivos = desc.filter(d => (d.pp + d.pg) > 0).length
  const orosEnRed = desc.filter(d => {
    const r = getRango(d.rango)
    return r.id.includes('ORO') || r.id.includes('DIAMANTE') || r.id === 'PLATINO'
  }).length

  return (
    <div style={{ ...S.card, height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ ...S.cardHeader, justifyContent: 'space-between' }}>
        <span style={S.cardTitle}>Red de apoyo</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, background: '#F0FDF4', color: '#16A34A', fontWeight: 600 }}>{totalActivos} activos</span>
          <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, background: '#FEF7E6', color: '#C47F17', fontWeight: 600 }}>{orosEnRed} Oro+</span>
        </div>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 12px' }}>

        {/* Leyenda */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
          {[
            { color: '#16A34A', label: 'Activo (PP>0)' },
            { color: '#D1D5DB', label: 'Sin movimiento' },
            { color: '#C47F17', label: 'Rango Oro+' },
          ].map(l => (
            <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: 'var(--win-muted)' }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: l.color }} />
              {l.label}
            </div>
          ))}
        </div>

        {/* Nodo raíz */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ textAlign: 'center', marginBottom: 8 }}>
            <div style={{
              width: 48, height: 48, borderRadius: '50%',
              background: rSel.bg, border: `3px solid ${rSel.color}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 13, fontWeight: 700, color: rSel.color,
              margin: '0 auto 6px',
              boxShadow: `0 0 0 4px ${rSel.color}22`
            }}>
              {RANGO_IMG[rSel.id] ? <img src={RANGO_IMG[rSel.id]} alt={rSel.label} style={{ width: 42, height: 42, objectFit: 'contain' }}/> : <span style={{ fontSize: 13, fontWeight: 700, color: rSel.color }}>{getInitials(sel.nombre)}</span>}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--win-title)', maxWidth: 120, textAlign: 'center', lineHeight: 1.3 }}>
              {sel.nombre.split(' ').slice(0, 2).join(' ')}
            </div>
            <div style={{ fontSize: 10, color: 'var(--win-muted)', marginTop: 2 }}>{getRango(sel.rango).label}</div>
          </div>

          {/* Línea hacia gen1 */}
          {gen1.length > 0 && <div style={{ width: 2, height: 20, background: 'var(--win-border)' }}/>}

          {/* Gen 1 */}
          {gen1.length > 0 && (
            <div style={{ width: '100%' }}>
              <div style={{ fontSize: 9, fontWeight: 600, letterSpacing: '.08em', color: 'var(--win-muted)', textAlign: 'center', marginBottom: 8 }}>GEN. 1 — {gen1.length} personas</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center', marginBottom: 8 }}>
                {gen1.map(a => (
                  <div key={a.ein} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                    <Bolita a={a} size={38}/>
                    <div style={{ fontSize: 9, color: 'var(--win-muted)', textAlign: 'center', maxWidth: 60, lineHeight: 1.2 }}>
                      {a.nombre.split(' ')[0]}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Línea hacia gen2 */}
          {gen2.length > 0 && (
            <>
              <div style={{ width: 2, height: 16, background: 'var(--win-border)' }}/>
              <div style={{ width: '100%' }}>
                <div style={{ fontSize: 9, fontWeight: 600, letterSpacing: '.08em', color: 'var(--win-muted)', textAlign: 'center', marginBottom: 8 }}>GEN. 2 — {gen2.length} personas</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginBottom: 8 }}>
                  {gen2.map(a => (
                    <div key={a.ein} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                      <Bolita a={a} size={32}/>
                      <div style={{ fontSize: 8, color: 'var(--win-muted)', textAlign: 'center', maxWidth: 52, lineHeight: 1.2 }}>
                        {a.nombre.split(' ')[0]}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Gen 3 */}
          {gen3.length > 0 && (
            <>
              <div style={{ width: 2, height: 16, background: 'var(--win-border)' }}/>
              <div style={{ width: '100%' }}>
                <div style={{ fontSize: 9, fontWeight: 600, letterSpacing: '.08em', color: 'var(--win-muted)', textAlign: 'center', marginBottom: 8 }}>GEN. 3 — {gen3.length} personas</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginBottom: 8 }}>
                  {gen3.map(a => (
                    <div key={a.ein} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                      <Bolita a={a} size={26}/>
                      <div style={{ fontSize: 8, color: 'var(--win-muted)', textAlign: 'center', maxWidth: 44, lineHeight: 1.2 }}>
                        {a.nombre.split(' ')[0]}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Gen 4 */}
          {gen4.length > 0 && (
            <>
              <div style={{ width: 2, height: 16, background: 'var(--win-border)' }}/>
              <div style={{ width: '100%' }}>
                <div style={{ fontSize: 9, fontWeight: 600, letterSpacing: '.08em', color: 'var(--win-muted)', textAlign: 'center', marginBottom: 8 }}>GEN. 4 — {gen4.length} personas</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, justifyContent: 'center', marginBottom: 8 }}>
                  {gen4.map(a => (
                    <div key={a.ein} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                      <Bolita a={a} size={22}/>
                      <div style={{ fontSize: 7, color: 'var(--win-muted)', textAlign: 'center', maxWidth: 40, lineHeight: 1.2 }}>
                        {a.nombre.split(' ')[0]}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Gen 5 */}
          {gen5.length > 0 && (
            <>
              <div style={{ width: 2, height: 16, background: 'var(--win-border)' }}/>
              <div style={{ width: '100%' }}>
                <div style={{ fontSize: 9, fontWeight: 600, letterSpacing: '.08em', color: 'var(--win-muted)', textAlign: 'center', marginBottom: 8 }}>GEN. 5 — {gen5.length} personas</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'center' }}>
                  {gen5.map(a => (
                    <div key={a.ein} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                      <Bolita a={a} size={20}/>
                      <div style={{ fontSize: 7, color: 'var(--win-muted)', textAlign: 'center', maxWidth: 36, lineHeight: 1.2 }}>
                        {a.nombre.split(' ')[0]}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {desc.length === 0 && (
            <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--win-muted)', fontSize: 12 }}>
              Sin afiliados en línea descendente
            </div>
          )}
        </div>
      </div>

      {/* Tooltip */}
      {tooltip && (
        <div style={{
          position: 'fixed', zIndex: 999,
          left: tooltip.x + 12, top: tooltip.y - 80,
          background: 'var(--win-tooltip-bg)', color: 'var(--win-tooltip-fg)',
          borderRadius: 8, padding: '10px 14px',
          fontSize: 12, minWidth: 180, pointerEvents: 'none',
          boxShadow: '0 4px 16px rgba(0,0,0,.3)'
        }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>{tooltip.a.nombre}</div>
          <div style={{ opacity: .8, marginBottom: 2 }}>EIN {tooltip.a.ein}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
            <span style={{ background: getRango(tooltip.a.rango).bg, color: getRango(tooltip.a.rango).color, padding: '1px 7px', borderRadius: 10, fontSize: 10, fontWeight: 600 }}>{getRango(tooltip.a.rango).label}</span>
            <span style={{ opacity: .7 }}>{tooltip.a.pp} PP · {tooltip.a.pg} PG</span>
          </div>
          <div style={{ opacity: .6, marginTop: 4, fontSize: 11 }}>{tooltip.a.ciudad}, {tooltip.a.estado}</div>
        </div>
      )}
    </div>
  )
}


window.PanelArbol = PanelArbol
window.GenealogiaNodo = GenealogiaNodo
window.PanelGenealogia = PanelGenealogia
window.RedVisual = RedVisual
window.NivelesPorRed = NivelesPorRed
