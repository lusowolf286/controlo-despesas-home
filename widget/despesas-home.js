// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: home;

// Despesas HOME — widget para o ecrã principal do iPhone (app Scriptable).
// Mostra o investimento, o pago, o por pagar e o próximo pagamento a vencer.
// Os dados vêm cifrados do site da dashboard; a palavra-passe fica guardada
// no Porta-chaves deste iPhone e só é usada aqui, para os decifrar.
// Tamanhos: pequeno, médio e grande. Tocar no widget abre a dashboard.

const SITE = 'https://controlo-despesas-home.vercel.app/'
const DADOS = SITE + 'widget.json'
const CHAVE = 'despesas_home_pw'

const COR = {
  fundo1: '#191c20', fundo2: '#1c3a52',
  texto: '#e8edf1', texto2: '#b2bcc6', apagado: '#87929d',
  pago: '#3987e5', porPagar: '#c23a5a', porPagarTxt: '#f08ba3',
  vencido: '#ff9d8a', calha: '#2d343c'
}

const fm = FileManager.local()
const CACHE = fm.joinPath(fm.documentsDirectory(), 'despesas-home-cache.json')

// ---------- formatação
function eur (n, dec = 0) {
  const neg = n < 0
  let [i, f] = Math.abs(n).toFixed(dec).split('.')
  i = i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return (neg ? '−' : '') + i + (dec ? ',' + f : '') + ' €'
}
function dataLocal (iso) { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d) }
function dmy (iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7) }
function diasAte (iso) {
  const h = new Date(); const hoje = new Date(h.getFullYear(), h.getMonth(), h.getDate())
  return Math.round((dataLocal(iso) - hoje) / 864e5)
}
function estado (iso) {
  const d = diasAte(iso)
  if (d < 0) return { txt: `vencido há ${-d} dia${d === -1 ? '' : 's'}`, curto: `vencido ${-d} d`, cor: COR.vencido }
  if (d === 0) return { txt: 'vence hoje', curto: 'hoje', cor: COR.porPagarTxt }
  return { txt: `vence em ${d} dia${d === 1 ? '' : 's'}`, curto: `em ${d} d`, cor: COR.porPagarTxt }
}

// ---------- palavra-passe e dados
async function pedirPalavraPasse (msg) {
  const a = new Alert()
  a.title = 'Despesas HOME'
  a.message = msg || 'Introduza a palavra-passe da dashboard. Fica guardada neste iPhone.'
  a.addSecureTextField('Palavra-passe', '')
  a.addAction('Guardar')
  a.addCancelAction('Cancelar')
  if (await a.presentAlert() === -1) return null
  const pw = a.textFieldValue(0).trim()
  if (pw) Keychain.set(CHAVE, pw)
  return pw || null
}

async function decifrar (P, pw) {
  // O WebView corre num contexto https, onde o navegador do iPhone permite crypto.subtle.
  const wv = new WebView()
  await wv.loadHTML('<html><body></body></html>', SITE)
  const js = `(async () => {
    try {
      const b = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
      const P = ${JSON.stringify(P)};
      const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(${JSON.stringify(pw)}), 'PBKDF2', false, ['deriveKey']);
      const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b(P.s), iterations: P.n, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b(P.i) }, k, b(P.c));
      completion(new TextDecoder().decode(pt));
    } catch (e) { completion('ERRO:' + ((e && e.name) || e)); }
  })()`
  const r = await wv.evaluateJavaScript(js, true)
  if (typeof r !== 'string' || r.startsWith('ERRO:')) throw new Error(String(r))
  return JSON.parse(r)
}

async function carregar (pw) {
  // Devolve { dados, aviso }; em caso de falha usa a última cópia guardada.
  try {
    const req = new Request(DADOS)
    req.timeoutInterval = 20
    const P = await req.loadJSON()
    const dados = await decifrar(P, pw)
    fm.writeString(CACHE, JSON.stringify(dados))
    return { dados, aviso: null }
  } catch (e) {
    const s = String(e && e.message || e)
    const aviso = s.includes('OperationError') ? 'Palavra-passe incorreta' : 'Sem ligação'
    const dados = fm.fileExists(CACHE) ? JSON.parse(fm.readString(CACHE)) : null
    return { dados, aviso }
  }
}

// ---------- desenho
function barra (pago, total, largura, altura = 7) {
  const dc = new DrawContext()
  dc.size = new Size(largura, altura)
  dc.opaque = false
  dc.respectScreenScale = true
  const r = altura / 2
  const fundo = new Path(); fundo.addRoundedRect(new Rect(0, 0, largura, altura), r, r)
  dc.addPath(fundo); dc.setFillColor(new Color(COR.porPagar)); dc.fillPath()
  const w = total > 0 ? Math.max(altura, Math.min(largura, largura * pago / total)) : 0
  const p = new Path(); p.addRoundedRect(new Rect(0, 0, w, altura), r, r)
  dc.addPath(p); dc.setFillColor(new Color(COR.pago)); dc.fillPath()
  return dc.getImage()
}

function texto (pilha, t, tam, cor, peso = 'regular') {
  const el = pilha.addText(t)
  el.font = peso === 'bold' ? Font.boldSystemFont(tam) : peso === 'semibold' ? Font.semiboldSystemFont(tam) : Font.systemFont(tam)
  el.textColor = new Color(cor)
  el.lineLimit = 1
  el.minimumScaleFactor = 0.6
  return el
}

function cabecalho (w, d) {
  const l = w.addStack(); l.centerAlignContent()
  const ic = l.addImage(SFSymbol.named('house.fill').image)
  ic.imageSize = new Size(12, 12); ic.tintColor = new Color(COR.pago)
  l.addSpacer(5)
  texto(l, 'Despesas HOME', 12, COR.texto2, 'semibold')
  l.addSpacer()
  if (d) texto(l, dmy(d.asof), 10, COR.apagado)
}

function totais (pilha, d, largura, grande, compacto) {
  texto(pilha, 'Investimento', 10, COR.apagado)
  texto(pilha, eur(d.tot), grande ? 24 : 20, COR.texto, 'bold')
  pilha.addSpacer(5)
  const img = pilha.addImage(barra(d.pago, d.tot, largura))
  img.imageSize = new Size(largura, 7)
  pilha.addSpacer(5)
  const venc = vencidoTotal(d)
  if (!compacto) {
    const l1 = pilha.addStack(); l1.centerAlignContent()
    texto(l1, 'Pago', 11, COR.texto2); l1.addSpacer(); texto(l1, eur(d.pago), 11, COR.texto, 'semibold')
  }
  const l2 = pilha.addStack(); l2.centerAlignContent()
  texto(l2, 'Por pagar', 11, COR.porPagarTxt); l2.addSpacer(); texto(l2, eur(d.porPagar), 11, COR.texto, 'semibold')
  if (venc > 0) {
    const l3 = pilha.addStack(); l3.centerAlignContent()
    texto(l3, 'Vencido', 11, COR.vencido); l3.addSpacer(); texto(l3, eur(venc), 11, COR.vencido, 'semibold')
  }
}

function aVencer (d) { return d.pend.filter(p => diasAte(p[0]) >= 0) }
function vencidos (d) { return d.pend.filter(p => diasAte(p[0]) < 0) }

function proximo (pilha, d) {
  const p = aVencer(d)[0]
  texto(pilha, 'Próximo a vencer', 10, COR.apagado)
  if (!p) { texto(pilha, 'Nada a vencer', 13, COR.texto2, 'semibold'); return }
  const e = estado(p[0])
  texto(pilha, p[1], 13, COR.texto, 'semibold')
  texto(pilha, eur(p[2]), 15, COR.texto, 'bold')
  texto(pilha, e.txt + ' (' + dmy(p[0]) + ')', 11, e.cor, 'semibold')
}

function vencidoTotal (d) { return vencidos(d).reduce((s, p) => s + p[2], 0) }

function montar (d, aviso, familia) {
  const w = new ListWidget()
  const g = new LinearGradient()
  g.colors = [new Color(COR.fundo1), new Color(COR.fundo2)]
  g.locations = [0, 1]
  g.startPoint = new Point(0, 0); g.endPoint = new Point(1, 1)
  w.backgroundGradient = g
  w.url = SITE
  w.setPadding(14, 14, 14, 14)
  w.refreshAfterDate = new Date(Date.now() + 60 * 60 * 1000)

  cabecalho(w, d)
  w.addSpacer(6)

  if (!d) {
    texto(w, aviso === 'Palavra-passe incorreta' ? 'Palavra-passe incorreta.' : 'Ainda sem dados.', 13, COR.texto, 'semibold')
    const t = w.addText('Abra o script na app Scriptable para introduzir a palavra-passe ou tentar de novo.')
    t.font = Font.systemFont(11); t.textColor = new Color(COR.texto2)
    return w
  }

  if (familia === 'small') {
    totais(w, d, 130, false, vencidoTotal(d) > 0)
    w.addSpacer()
    const p = aVencer(d)[0]
    if (p) {
      const e = estado(p[0])
      texto(w, p[1], 11, COR.texto, 'semibold')
      const l = w.addStack(); l.centerAlignContent()
      texto(l, eur(p[2]), 11, COR.texto2); l.addSpacer(4); texto(l, e.curto, 11, e.cor, 'semibold')
    } else texto(w, 'Nada a vencer', 11, COR.texto2)
  } else if (familia === 'large') {
    totais(w, d, 290, true)
    w.addSpacer(10)
    const lista = aVencer(d).concat(vencidos(d).reverse())
    texto(w, 'Próximos a vencer e vencidos', 10, COR.apagado)
    w.addSpacer(4)
    for (const p of lista.slice(0, 6)) {
      const e = estado(p[0])
      const l = w.addStack(); l.centerAlignContent()
      const c1 = l.addStack(); c1.size = new Size(44, 0); texto(c1, dmy(p[0]), 11, COR.texto2)
      texto(l, p[1], 12, COR.texto, 'semibold')
      l.addSpacer()
      texto(l, e.curto, 10, e.cor)
      l.addSpacer(8)
      texto(l, eur(p[2]), 12, COR.texto, 'semibold')
      w.addSpacer(4)
    }
    if (lista.length > 6) texto(w, `+ ${lista.length - 6} pagamentos pendentes`, 10, COR.apagado)
    w.addSpacer()
  } else {
    const corpo = w.addStack()
    const esq = corpo.addStack(); esq.layoutVertically(); esq.size = new Size(150, 0)
    totais(esq, d, 150, false)
    corpo.addSpacer(14)
    const dir = corpo.addStack(); dir.layoutVertically()
    proximo(dir, d)
    const nv = vencidos(d).length
    if (nv) {
      dir.addSpacer(4)
      texto(dir, `${nv} vencido${nv === 1 ? '' : 's'} · ${eur(vencidoTotal(d))}`, 10, COR.vencido)
    }
    w.addSpacer()
  }

  if (aviso) {
    w.addSpacer(2)
    texto(w, aviso + ' · dados de ' + dmy(d.asof), 9, COR.vencido)
  }
  return w
}

// ---------- execução
let pw = Keychain.contains(CHAVE) ? Keychain.get(CHAVE) : null

if (!config.runsInWidget) {
  if (pw) {
    const m = new Alert()
    m.title = 'Despesas HOME'
    m.addAction('Ver o widget')
    m.addAction('Mudar a palavra-passe')
    m.addCancelAction('Fechar')
    const op = await m.presentAlert()
    if (op === -1) { Script.complete(); return }
    if (op === 1) pw = await pedirPalavraPasse()
  } else {
    pw = await pedirPalavraPasse()
  }
}

let res = pw ? await carregar(pw) : { dados: null, aviso: 'Sem palavra-passe' }
if (!config.runsInWidget && res.aviso === 'Palavra-passe incorreta') {
  pw = await pedirPalavraPasse('A palavra-passe não abriu os dados. Introduza-a de novo.')
  if (pw) res = await carregar(pw)
}

const widget = montar(res.dados, res.aviso, config.widgetFamily || 'medium')
if (config.runsInWidget) {
  Script.setWidget(widget)
} else if (res.dados) {
  const t = new Alert()
  t.title = 'Tamanho'
  t.addAction('Pequeno'); t.addAction('Médio'); t.addAction('Grande')
  const i = await t.presentAlert()
  const fam = ['small', 'medium', 'large'][Math.max(0, i)]
  const w2 = montar(res.dados, res.aviso, fam)
  if (fam === 'small') await w2.presentSmall(); else if (fam === 'large') await w2.presentLarge(); else await w2.presentMedium()
}
Script.complete()
