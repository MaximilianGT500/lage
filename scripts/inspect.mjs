export function inspect({ shell, touch, width, height, colors: extra }) {
  const root = document.documentElement
  const findings = []
  const seen = new Set()
  const all = [...document.body.querySelectorAll('*')].filter(
    (node) => !node.closest('[data-check="ignore"], iframe, script, style, template'),
  )

  const name = (node) => {
    const label = (node.getAttribute('aria-label') ?? node.innerText ?? node.textContent ?? '').trim().replace(/\s+/g, ' ')
    const look = String(node.className?.baseVal ?? node.className ?? '')
      .split(' ')
      .slice(0, 5)
      .join(' ')
    return `<${node.tagName.toLowerCase()}>${label ? ` „${label.slice(0, 36)}“` : ''}${!label && look ? ` ${look}` : ''}`
  }
  const add = (level, rule, node, detail = '') => {
    const where = node ? name(node) : ''
    const key = rule + where + detail
    if (seen.has(key)) return
    seen.add(key)
    findings.push({ level, rule, where, detail })
  }

  const hidden = new Set(all.filter((node) => getComputedStyle(node).clipPath === 'inset(50%)'))
  const shown = (node) => {
    if (!node.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false
    for (let up = node; up; up = up.parentElement) if (hidden.has(up)) return false
    const box = node.getBoundingClientRect()
    return box.width > 1 && box.height > 1
  }
  const visible = all.filter(shown)
  const written = visible.filter((node) => [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent.trim()))
  const prose = (node) => Boolean(node.closest('.prose'))
  const inactive = (node) => Boolean(node.closest(':disabled, [data-disabled]:not([data-disabled="false"]), [aria-disabled="true"]'))

  const probe = document.createElement('i')
  probe.style.setProperty('transition', 'none', 'important')
  document.body.append(probe)
  const computed = (property, value) => {
    probe.style[property] = ''
    probe.style[property] = value
    return getComputedStyle(probe)[property]
  }
  const colors = new Map()
  const rgba = (value) => {
    if (!colors.has(value)) {
      const parts = (computed('color', `rgb(from ${value} r g b / alpha)`).match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number)
      colors.set(value, [...parts.slice(0, 3).map((part) => part * 255), parts[3] ?? 1])
    }
    return colors.get(value)
  }

  const tokens = {}
  const rules = [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules]
    } catch {
      return []
    }
  })
  let hovers = 0
  while (rules.length) {
    const rule = rules.pop()
    if (rule.cssRules) rules.push(...rule.cssRules)
    if (rule.selectorText?.includes(':hover')) {
      let chain = ''
      for (let up = rule; up; up = up.parentRule) chain += up.selectorText ?? ''
      if (chain.includes('hover\\:')) hovers++
    }
    if (!rule.style || !/:root|:host/.test(rule.selectorText ?? '')) continue
    for (const property of rule.style)
      if (/^--(color|text|font|shadow)-/.test(property)) tokens[property] = rule.style.getPropertyValue(property).trim()
  }
  const named = (prefix) => Object.entries(tokens).filter(([key]) => key.startsWith(prefix) && !key.slice(2).includes('--'))
  const palette = [...named('--color-').map(([, value]) => value), ...extra].map(rgba)
  const sizes = new Set(named('--text-').map(([, value]) => parseFloat(computed('fontSize', value))))
  const fonts = new Set(
    named('--font-')
      .filter(([, value]) => !/^\d/.test(value))
      .map(([, value]) => computed('fontFamily', value)),
  )
  const hex = (value) => {
    const color = rgba(value)
    return `#${color
      .slice(0, 3)
      .map((part) => Math.round(part).toString(16).padStart(2, '0'))
      .join('')}`
  }
  const layers = (value) =>
    value === 'none'
      ? []
      : value.split(/,(?![^(]*\))/).flatMap((layer) => {
          const tint = layer.match(/[a-z]+\([^)]*\)/)?.[0]
          const lengths = (layer.replace(tint ?? '', '').match(/-?[\d.]+px/g) ?? []).map(parseFloat)
          return tint && rgba(tint)[3] > 0 ? [{ blur: lengths[2] ?? 0, text: `${hex(tint)} ${lengths.join(' ')}` }] : []
        })

  const popup = layers(computed('boxShadow', tokens['--shadow-popup'] ?? 'none'))
    .map((layer) => layer.text)
    .join()

  if (!palette.length) add('fehler', 'Keine Tokens gefunden', null, 'styles.css ist nicht eingebunden')
  if (!hovers && all.some((node) => /(?:^|\s)hover:/.test(String(node.className?.baseVal ?? node.className ?? ''))))
    add('fehler', 'Hover-Klassen ohne Wirkung', null, 'eigene Variante „hover“ entfernen, die eingebaute nehmen')

  const known = (value) => {
    const color = rgba(value)
    return color[3] === 0 || palette.some((entry) => [0, 1, 2].every((index) => Math.abs(entry[index] - color[index]) <= 3))
  }

  const ground = (node) => {
    const layers = []
    for (let up = node; up; up = up.parentElement) {
      const style = getComputedStyle(up)
      if (style.backgroundImage.includes('url(')) return null
      const color = rgba(style.backgroundColor)
      if (color[3] > 0) layers.push(color)
      if (color[3] === 1) break
    }
    return layers.reduceRight((under, over) => [0, 1, 2].map((index) => over[index] * over[3] + under[index] * (1 - over[3])), [0, 0, 0])
  }
  const light = (color) => {
    const [red, green, blue] = color.map((part) => {
      const share = part / 255
      return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue
  }
  const contrast = (value, node) => {
    const under = ground(node)
    if (!under) return null
    const over = rgba(value)
    const mixed = [0, 1, 2].map((index) => over[index] * over[3] + under[index] * (1 - over[3]))
    const [high, low] = [light(mixed), light(under)].sort((left, right) => right - left)
    return (high + 0.05) / (low + 0.05)
  }

  if (!root.lang) add('fehler', 'Sprache fehlt', null, 'lang am html-Element setzen')
  if (!document.title.trim()) add('fehler', 'Seitentitel fehlt', null, 'document.title setzen')
  const heads = visible.filter((node) => node.tagName === 'H1')
  if (heads.length !== 1) add('fehler', 'Genau eine h1 pro Seite', null, `gefunden: ${heads.length}`)

  if (root.scrollWidth > width + 1) add('fehler', 'Seite ist breiter als das Fenster', null, `${root.scrollWidth} statt ${width} px`)
  if (shell && root.scrollHeight > height + 1)
    add(
      'fehler',
      'Zweite Bildlaufleiste',
      null,
      `Dokument ${root.scrollHeight}, Fenster ${height} px. Meist fehlt „relative“ am Bildlaufbereich`,
    )
  const contained = (node) => {
    for (let up = node; up && up !== document.body; up = up.parentElement) {
      const style = getComputedStyle(up)
      if (up !== node && /auto|scroll|hidden|clip/.test(style.overflowX)) return up.getBoundingClientRect().right <= width + 1
      if (style.position === 'fixed') return false
    }
    return false
  }
  const out = new Set()
  for (const node of visible) {
    if ((node instanceof SVGElement && node.tagName !== 'svg') || node.getBoundingClientRect().right <= width + 1 || contained(node))
      continue
    if (!out.has(node.parentElement)) add('fehler', 'Ragt rechts heraus', node, `bis ${Math.round(node.getBoundingClientRect().right)} px`)
    out.add(node)
  }
  for (const node of visible) {
    if (
      node.scrollWidth <= node.clientWidth + 1 ||
      !/auto|scroll/.test(getComputedStyle(node).overflowX) ||
      !node.matches('main, .scroll-area') ||
      node.matches('pre, [data-check="wide"]')
    )
      continue
    const edge = node.getBoundingClientRect().left + node.clientWidth + 1
    const cause = [...node.querySelectorAll('*')].find((entry) => entry.getBoundingClientRect().right > edge && shown(entry))
    add(
      'fehler',
      'Bereich lässt sich seitlich schieben',
      cause ?? node,
      `${node.scrollWidth} statt ${node.clientWidth} px. Meist fehlt grid-cols-1 oder min-w-0`,
    )
  }

  for (const node of visible) {
    const style = getComputedStyle(node)
    if (!prose(node)) {
      const used = []
      if (rgba(style.backgroundColor)[3] > 0) used.push(['Fläche', style.backgroundColor])
      for (const side of ['Top', 'Right', 'Bottom', 'Left'])
        if (parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none')
          used.push(['Rand', style[`border${side}Color`]])
      if (node instanceof SVGGeometryElement)
        for (const property of ['fill', 'stroke'])
          if (/^(rgb|ok|color|#|hsl|lab|lch)/.test(style[property])) used.push([property, style[property]])
      for (const [part, value] of used) if (!known(value)) add('fehler', 'Farbe außerhalb der Tokens', node, `${part} ${hex(value)}`)
    }

    const corners = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((corner) => parseFloat(style[`border${corner}Radius`]) || 0)
    const box = node.getBoundingClientRect()
    for (const corner of corners)
      if (![0, 2, 3, 4, 5, 6, 8, 10, 12].includes(corner) && corner < Math.min(box.width, box.height) / 2)
        add('hinweis', 'Ungewohnter Radius', node, `${corner} px`)

    const shadow = layers(style.boxShadow)
    if (shadow.some((layer) => layer.blur > 0) && shadow.map((layer) => layer.text).join() !== popup)
      add('fehler', 'Schatten außerhalb von Popups', node, 'Ebenen trennen Haarlinien, nur Schwebendes bekommt shadow-popup')
    if (style.backgroundImage.includes('gradient(') && !node.matches('.guides')) add('fehler', 'Farbverlauf', node)
  }

  for (const node of written) {
    const style = getComputedStyle(node)
    const own = [...node.childNodes]
      .filter((child) => child.nodeType === 3)
      .map((child) => child.textContent)
      .join(' ')
    const ink = node instanceof SVGElement ? style.fill : style.color
    if (!prose(node) && !known(ink)) add('fehler', 'Farbe außerhalb der Tokens', node, `Schrift ${hex(ink)}`)
    if (!prose(node) && !fonts.has(style.fontFamily)) add('fehler', 'Fremde Schrift', node, style.fontFamily.slice(0, 40))
    if (!prose(node) && ![...sizes].some((size) => Math.abs(size - parseFloat(style.fontSize)) < 0.1))
      add('fehler', 'Schriftgröße außerhalb der Skala', node, style.fontSize)
    if (parseInt(style.fontWeight) > 600) add('fehler', 'Zu fette Schrift', node, `${style.fontWeight}, höchstens 600`)
    if (style.textTransform === 'uppercase') add('fehler', 'Großbuchstaben', node)
    if (parseFloat(style.letterSpacing) > parseFloat(style.fontSize) * 0.05 && node.tagName !== 'INPUT')
      add('fehler', 'Gesperrte Schrift', node, style.letterSpacing)
    if (/\s·\s/.test(own)) add('fehler', 'Mittelpunkt als Trenner', node, 'Abstand, Komma oder eine eigene Zeile nehmen')
    if (/[→»›]\s*$/.test(own) && node.closest('a, button')) add('fehler', 'Pfeil am Ende einer Beschriftung', node)
    if (/\p{Emoji_Presentation}/u.test(own) && !prose(node)) add('fehler', 'Emoji in der Oberfläche', node)
    if (inactive(node) || getComputedStyle(node.parentElement ?? node).opacity !== '1') continue
    const ratio = contrast(ink, node)
    const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && parseInt(style.fontWeight) >= 700)
    if (ratio && ratio < (large ? 3 : 4.5)) add('fehler', 'Zu wenig Kontrast', node, `${ratio.toFixed(1)} zu 1`)
  }

  for (const family of fonts) {
    const first = family.split(',')[0].replaceAll('"', '').trim()
    const wanted = written.some((node) => getComputedStyle(node).fontFamily === family)
    if (wanted && ![...document.fonts].some((font) => font.family.replaceAll('"', '') === first && font.status === 'loaded'))
      add('fehler', 'Schrift nicht geladen', null, first)
  }

  const controls = visible.filter(
    (node) =>
      node.matches(
        'button, a[href], input, select, textarea, summary, [role="button"], [role="checkbox"], [role="switch"], [role="radio"], [role="tab"], [role="combobox"]',
      ) && !node.closest('[aria-hidden="true"]'),
  )
  for (const node of controls) {
    const labels = [...(node.labels ?? [])].map((label) => label.textContent).join('')
    const pointed = (node.getAttribute('aria-labelledby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join('')
    const picture = [...node.querySelectorAll('img[alt], [aria-label]')]
      .map((entry) => entry.getAttribute('alt') ?? entry.getAttribute('aria-label'))
      .join('')
    if (!`${node.getAttribute('aria-label') ?? ''}${pointed}${labels}${node.textContent}${node.title}${picture}`.trim())
      add('fehler', 'Ohne Namen für Screenreader', node, 'aria-label setzen')
    if (!touch || inactive(node)) continue
    const style = getComputedStyle(node)
    if (style.display === 'inline' && node.closest('p, .prose, dd, li')) continue
    const cut = style.position !== 'static' && style.overflow !== 'visible'
    const extra = ['::before', '::after']
      .map((part) => getComputedStyle(node, part))
      .filter((part) => !cut && part.position === 'absolute' && part.content !== 'none')
    const grown = Math.max(0, ...extra.map((part) => parseFloat(part.height) || 0))
    const small = node.matches('[role="checkbox"], [role="switch"], [role="radio"], input[type="checkbox"], input[type="radio"]')
    const label = node.closest('label') ?? node
    const reach = Math.max(node.getBoundingClientRect().height, grown, small ? label.getBoundingClientRect().height : 0)
    if (reach < (small ? 30 : 38))
      add('fehler', 'Klickfläche zu klein für Finger', node, `${Math.round(reach)} px, nötig sind ${small ? 32 : 40}`)
    if (node.matches('input, textarea, select') && parseFloat(style.fontSize) < 16)
      add('fehler', 'Feld zoomt auf dem Handy', node, `Schrift ${style.fontSize}, nötig sind 16 px`)
  }
  for (const node of visible) if (node.tagName === 'IMG' && !node.hasAttribute('alt')) add('fehler', 'Bild ohne alt', node)

  probe.remove()
  return findings
}

export function focusLook(token) {
  const node = token ? document.querySelector(`[data-check-focus="${token}"]`) : document.activeElement
  if (!node || node === document.body || (token && node === document.activeElement)) return null
  const look = []
  for (let up = node, depth = 0; up && depth < 5; up = up.parentElement, depth++) {
    const style = getComputedStyle(up)
    const before = getComputedStyle(up, '::before')
    look.push(
      style.outlineStyle === 'none' ? '' : `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
      style.boxShadow,
      style.backgroundColor,
      style.borderTopColor,
      before.content,
      before.backgroundColor,
    )
  }
  const mark = token ?? String((window.checkSerial = (window.checkSerial ?? 0) + 1))
  node.setAttribute('data-check-focus', mark)
  const label = (node.getAttribute('aria-label') ?? node.textContent ?? '').trim().slice(0, 36)
  return { token: mark, look: look.join('|'), where: `<${node.tagName.toLowerCase()}> „${label}“` }
}
