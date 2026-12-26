window.__ModuleLoader__.load({
  id: 'dsh-novel-fade',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /* ════════════════════════════════════════════════════════════════════════
     * 0. Remote contract — keep in sync with lib/remote-contract.js.
     * ════════════════════════════════════════════════════════════════════════ */
    function scalar(validate) {
      return {
        parse(value) {
          validate(value)
          return value
        },
        safeParse(value) {
          try {
            validate(value)
            return { success: true, data: value }
          } catch (error) {
            return { success: false, error }
          }
        },
      }
    }
    const sessionIdSchema = scalar((value) => {
      if (typeof value !== 'string' || value.length === 0) throw new Error('sessionId must be a non-empty string')
    })
    const booleanSchema = scalar((value) => {
      if (typeof value !== 'boolean') throw new Error('on must be a boolean')
    })
    const modeResultSchema = scalar((value) => {
      if (!value || typeof value.on !== 'boolean') throw new Error('result must be { on: boolean }')
      for (const field of ['controlled', 'manualOn']) {
        if (value[field] !== undefined && typeof value[field] !== 'boolean') throw new Error(`${field} must be a boolean`)
      }
    })
    const jsonObjectSchema = scalar((value) => {
      if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('expected a JSON object')
    })
    const panelResultSchema = scalar((value) => {
      if (!value || typeof value !== 'object') throw new Error('panel result must be an object')
    })
    const codec = (typeSymbol, schema) => ({ mode: 'strict', typeSymbol, create: () => schema })
    const param = (name, schema) => ({ name, wire: name, source: 'json', codec: codec(name, schema) })
    const TYPERT_REMOTE = {
      package: 'dsh-novel-fade',
      descriptors: [
        ['status', [param('sessionId', sessionIdSchema)], modeResultSchema, 'FadeMode'],
        ['setMode', [param('sessionId', sessionIdSchema), param('on', booleanSchema)], modeResultSchema, 'FadeMode'],
        ['panel', [param('sessionId', sessionIdSchema), param('options', jsonObjectSchema)], panelResultSchema, 'FadePanel'],
        ['curve', [param('sessionId', sessionIdSchema), param('options', jsonObjectSchema)], panelResultSchema, 'FadePanel'],
        ['chapter', [param('sessionId', sessionIdSchema), param('options', jsonObjectSchema)], panelResultSchema, 'FadePanel'],
        ['sourceIndex', [param('sessionId', sessionIdSchema), param('options', jsonObjectSchema)], panelResultSchema, 'FadePanel'],
        ['sourceSlice', [param('sessionId', sessionIdSchema), param('options', jsonObjectSchema)], panelResultSchema, 'FadePanel'],
        ['brief', [param('sessionId', sessionIdSchema), param('options', jsonObjectSchema)], panelResultSchema, 'FadePanel'],
        ['timeline', [param('sessionId', sessionIdSchema), param('options', jsonObjectSchema)], panelResultSchema, 'FadePanel'],
        ['character', [param('sessionId', sessionIdSchema), param('options', jsonObjectSchema)], panelResultSchema, 'FadePanel'],
        ['artifact', [param('sessionId', sessionIdSchema), param('options', jsonObjectSchema)], panelResultSchema, 'FadePanel'],
        ['impact', [param('sessionId', sessionIdSchema), param('options', jsonObjectSchema)], panelResultSchema, 'FadePanel'],
        ['reviewImpact', [param('sessionId', sessionIdSchema), param('options', jsonObjectSchema)], panelResultSchema, 'FadePanel'],
      ].map(([method, parameters, result, typeSymbol]) => ({
        id: `dsh-novel-fade#memoMode/${method}`,
        namespace: 'memoMode',
        service: 'memoMode',
        method,
        invocation: { kind: 'direct' },
        parameters,
        result: codec(typeSymbol, result),
      })),
    }

    /* ════════════════════════════════════════════════════════════════════════
     * 1. Helpers
     * ════════════════════════════════════════════════════════════════════════ */

    const fmt = (value) => {
      const number = Number(value)
      if (!Number.isFinite(number)) return '—'
      if (Math.abs(number) >= 10000) return `${(number / 1000).toFixed(1)}k`
      return String(Math.round(number))
    }
    const pct = (value) => {
      const number = Number(value)
      if (!Number.isFinite(number)) return '—'
      return `${Math.round(Math.min(1, Math.max(0, number)) * 100)}%`
    }
    const unwrap = (result) => {
      if (result && result.ok === false) {
        throw new Error(result.error?.message ?? result.message ?? 'remote 调用失败')
      }
      return result && result.ok === true && 'value' in result ? result.value : result
    }
    const sessionIdOf = (value) => {
      if (typeof value === 'string') return value
      if (!value) return null
      return value.id ?? value.sessionId ?? String(value)
    }
    const shortHash = (value) => {
      const text = String(value ?? '').replace(/^sha256:/, '')
      return text.length > 12 ? `${text.slice(0, 6)}…${text.slice(-4)}` : text || '—'
    }
    const clock = (value) => {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return '—'
      return date.toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit' })
    }
    const dayLabel = (value) => {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return '—'
      const now = new Date()
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
      const then = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
      const diff = Math.round((start - then) / 86400000)
      if (diff === 0) return '今天'
      if (diff === 1) return '昨天'
      return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    }
    const parseNames = (value) => String(value ?? '')
      .split(/[、,，\s]+/)
      .map((name) => name.trim())
      .filter(Boolean)

    /* ════════════════════════════════════════════════════════════════════════
     * 2. Palette + CSS
     * ════════════════════════════════════════════════════════════════════════ */
    const PALETTE_CSS = `
.fade-root[data-scheme="dark"]{
  --fade-text:#e8edf5; color-scheme:dark; --fade-muted:#b0bece; --fade-faint:#98a9bf;
  --fade-bg:#111722; --fade-surface:#18212d; --fade-surface-2:#1f2b3a;
  --fade-line:rgba(255,255,255,.08); --fade-line-2:rgba(255,255,255,.15);
  --fade-brand:#7db5f2; --fade-brand-soft:rgba(125,181,242,.12);
  --fade-ok:#63c7a3; --fade-warn:#e6b95c; --fade-danger:#f07f76;
  --fade-mono:"Cascadia Mono","SFMono-Regular",Consolas,monospace;
  --fade-shadow:0 1px 0 rgba(255,255,255,.035) inset,0 18px 50px rgba(0,0,0,.45);
}
.fade-root[data-scheme="light"]{
  --fade-text:#202a36; color-scheme:light; --fade-muted:#505f73; --fade-faint:#627088;
  --fade-bg:#f5f6f8; --fade-surface:#ffffff; --fade-surface-2:#f3f5f8;
  --fade-line:rgba(32,42,54,.09); --fade-line-2:rgba(32,42,54,.16);
  --fade-brand:#286fb7; --fade-brand-soft:rgba(40,111,183,.08);
  --fade-ok:#1f7a5a; --fade-warn:#8f6410; --fade-danger:#b8443c;
  --fade-mono:"Cascadia Mono","SFMono-Regular",Consolas,monospace;
  --fade-shadow:0 1px 2px rgba(16,24,40,.04);
}
.fade-root[data-scheme="light"] .fade-tag.danger{color:#9d352e;background:rgba(184,68,60,.09);border-color:rgba(184,68,60,.24)}
.fade-root[data-scheme="light"] .fade-tag.warn{color:#7d570d;background:rgba(143,100,16,.09);border-color:rgba(143,100,16,.24)}
.fade-root[data-scheme="light"] .fade-tag.ok{color:#176b4e;background:rgba(31,122,90,.09);border-color:rgba(31,122,90,.24)}
.fade-root[data-scheme="light"] .fade-pin{color:#7d570d}
.fade-root[data-scheme="light"] .fade-layer{color:#6b7685}
.fade-root[data-scheme="light"] .fade-cta{background:var(--fade-brand);border-color:var(--fade-brand);color:#fff}`

    function detectScheme() {
      try {
        const forced = window?.__FADE_SCHEME__
        if (forced === 'light' || forced === 'dark') return forced
      } catch { /* no window */ }
      try {
        const probe = document.createElement('div')
        probe.style.cssText = 'position:absolute;left:-9999px;top:0;width:1px;height:1px;background:var(--dsw-alias-bg-base,#0f1011)'
        document.body.appendChild(probe)
        const rgb = getComputedStyle(probe).backgroundColor
        probe.remove()
        const match = String(rgb).match(/(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)/)
        if (!match) return 'dark'
        const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])]
        const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
        return luminance > 0.55 ? 'light' : 'dark'
      } catch {
        return 'dark'
      }
    }

    const CSS = `
.fade-root{container:fade / inline-size;display:flex;flex-direction:column;height:100%;min-height:0;color:var(--fade-text);background:var(--fade-bg);font-family:"Microsoft YaHei","PingFang SC","Noto Sans SC","Segoe UI",system-ui,sans-serif;font-size:13px;line-height:1.55;position:relative;overflow:hidden}
.fade-root *{box-sizing:border-box}
.fade-root button{font-family:inherit;line-height:1.5}
.fade-root button:disabled{cursor:not-allowed;opacity:.55}
.fade-root :is(button,select,input):focus-visible,.fade-health:focus-visible{outline:2px solid var(--fade-brand);outline-offset:1px}
.fade-root .fade-search input:focus-visible,.fade-sheet:focus{outline:none}
.fade-root .fade-search:focus-within{border-color:var(--fade-brand);box-shadow:0 0 0 2px var(--fade-brand-soft)}
.fade-content{display:flex;flex-direction:column;flex:1;min-height:0}
.fade-body>*,.fade-sheet-body>*{flex-shrink:0;min-width:0;overflow-wrap:anywhere}
.fade-root :is(.fade-mcard,.fade-qbtn,.fade-curve-card,.fade-btn,.fade-chip,.fade-tab,.fade-cta,.fade-issue,.fade-person):enabled:hover{border-color:var(--fade-brand);background-color:var(--fade-brand-soft)}
.fade-root .fade-cta:enabled:hover,.fade-root .fade-btn[data-p="1"]:enabled:hover{background:var(--fade-brand);color:var(--fade-bg);filter:brightness(1.08)}
.fade-root button:enabled:active{filter:brightness(.94)}
.fade-welcome h2{font-size:16px;margin:8px 0}
.fade-welcome svg{color:var(--fade-brand)}
.fade-welcome p{margin:4px 0 16px;color:var(--fade-muted);line-height:1.75}
.fade-welcome blockquote{margin:8px 0 14px;padding:10px;border-left:3px solid var(--fade-brand);background:var(--fade-brand-soft)}
.fade-welcome p:last-child{margin-bottom:0}
.fade-head{flex:none;padding:13px 14px 0;position:relative;z-index:1}
.fade-title-row{display:flex;align-items:center;gap:8px;min-height:28px}
.fade-brand{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;flex:none;background:var(--fade-brand-soft);color:var(--fade-brand)}
.fade-title{font-size:15px;font-weight:650;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fade-switch{flex:none;display:inline-flex;align-items:center;gap:6px;height:32px;border:0;padding:0 5px;border-radius:7px;cursor:pointer;font-size:12px;color:var(--fade-muted);background:transparent}
.fade-switch:hover{background:var(--fade-surface-2)}
.fade-switch-track{display:block;width:32px;height:18px;padding:2px;border-radius:99px;background:var(--fade-faint)}
.fade-switch-track::after{content:"";display:block;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0003}
.fade-switch[data-on="1"]{color:var(--fade-ok)}
.fade-switch[data-on="1"] .fade-switch-track{background:var(--fade-ok)}
.fade-switch[data-on="1"] .fade-switch-track::after{transform:translateX(14px)}
.fade-switch-label{font-size:10px;color:var(--fade-muted);font-family:var(--fade-mono);margin-left:-3px}
.fade-controlled{flex:none;padding:2px 6px;border-radius:6px;background:var(--fade-surface);color:var(--fade-muted);font-size:11px;white-space:nowrap}
.fade-controlled[data-on="1"]{color:var(--fade-ok);background:color-mix(in srgb,var(--fade-ok) 10%,transparent)}
.fade-ver{font-size:10px;font-family:var(--fade-mono);color:var(--fade-faint);border:1px solid var(--fade-line);border-radius:5px;padding:2px 5px;white-space:nowrap}
.fade-grow{flex:1;min-width:0}
.fade-iconbtn{width:30px;height:30px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--fade-muted);display:grid;place-items:center;cursor:pointer;flex:none}
.fade-iconbtn:hover{background:var(--fade-surface);border-color:var(--fade-line);color:var(--fade-text)}
.fade-iconbtn:focus-visible,.fade-tab:focus-visible,.fade-cta:focus-visible,.fade-chip:focus-visible,.fade-btn:focus-visible{outline:2px solid var(--fade-brand);outline-offset:2px}
.fade-bookrow{display:flex;align-items:center;gap:7px;min-height:28px;margin-top:7px}
.fade-book{min-width:0;display:flex;align-items:center;gap:5px;color:var(--fade-text);font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden}
.fade-book b{font-weight:600;overflow:hidden;text-overflow:ellipsis}
.fade-book svg{color:var(--fade-faint);flex:none}
.fade-select{max-width:100%;min-width:0;height:30px;cursor:pointer;border:1px solid var(--fade-line);border-radius:6px;background:var(--fade-surface);color:var(--fade-text);font:inherit;font-size:11px;padding:0 4px;outline:none}
.fade-chap{font-family:var(--fade-mono);font-size:10px;color:var(--fade-muted);border:1px solid var(--fade-line);border-radius:5px;padding:2px 5px;white-space:nowrap}
.fade-healthpill{cursor:pointer;min-height:26px;margin-left:auto;display:flex;align-items:center;gap:4px;font-size:9.5px;font-family:var(--fade-mono);color:var(--fade-danger);background:color-mix(in srgb,var(--fade-danger) 8%,transparent);border:1px solid color-mix(in srgb,var(--fade-danger) 22%,transparent);border-radius:99px;padding:2px 7px;white-space:nowrap}
.fade-healthpill[data-ok="1"]{color:var(--fade-ok);background:color-mix(in srgb,var(--fade-ok) 8%,transparent);border-color:color-mix(in srgb,var(--fade-ok) 22%,transparent)}
.fade-dot{width:5px;height:5px;border-radius:50%;background:currentColor;flex:none}
.fade-nav{display:flex;align-items:center;gap:4px;margin-top:9px;border-bottom:1px solid var(--fade-line)}
.fade-tab{flex:1;height:44px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--fade-muted);font-size:13px;cursor:pointer}
.fade-tab[data-a="1"]{border-color:var(--fade-brand);color:var(--fade-brand);font-weight:650}
.fade-cta{height:32px;padding:0 11px;border-radius:8px;border:0;background:var(--fade-brand);color:var(--fade-bg);font-size:12px;font-weight:600;display:flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap}
.fade-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--fade-line-2) transparent;padding:12px 14px 18px;display:flex;flex-direction:column;gap:12px}
.fade-body::-webkit-scrollbar{width:8px}
.fade-body::-webkit-scrollbar-thumb{background:var(--fade-line-2);border-radius:99px}
.fade-card{background:var(--fade-surface);border:1px solid var(--fade-line);border-radius:12px;padding:12px;position:relative}
.fade-card-h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px}
.fade-kicker{font-size:10px;letter-spacing:.1em;color:var(--fade-muted);font-weight:650}
.fade-meta{font-size:10px;color:var(--fade-faint);font-family:var(--fade-mono);white-space:nowrap}
.fade-checkline{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 4px}
.fade-checkline b{font-size:17px}
.fade-sub{font-size:10.5px;color:var(--fade-muted)}
.fade-issue{display:grid;grid-template-columns:3px minmax(0,1fr);gap:9px;padding:10px 6px;border:0;border-top:1px solid var(--fade-line);text-align:left;color:inherit;width:100%;background:transparent}
button.fade-issue{cursor:pointer;border-radius:6px}
.fade-issue-top .fade-meta{margin-left:auto}
.fade-issue:first-of-type{border-top:0}
.fade-issue-bar{width:3px;border-radius:2px;background:var(--fade-danger);margin-top:2px}
.fade-issue-bar.warn{background:var(--fade-warn)}
.fade-issue-bar.info{background:var(--fade-muted)}
.fade-issue-top{display:flex;align-items:center;gap:5px;margin-bottom:2px}
.fade-tag{font-size:9px;line-height:1;padding:3px 5px;border-radius:4px;font-family:var(--fade-mono);white-space:nowrap;border:1px solid var(--fade-line);color:var(--fade-muted)}
.fade-tag.danger{color:#ffb0a9;background:color-mix(in srgb,var(--fade-danger) 10%,transparent);border-color:color-mix(in srgb,var(--fade-danger) 26%,transparent)}
.fade-tag.warn{color:#f1ce86;background:color-mix(in srgb,var(--fade-warn) 9%,transparent);border-color:color-mix(in srgb,var(--fade-warn) 24%,transparent)}
.fade-tag.ok{color:#9fe3c6;background:color-mix(in srgb,var(--fade-ok) 9%,transparent);border-color:color-mix(in srgb,var(--fade-ok) 24%,transparent)}
.fade-issue-title{font-size:12px;line-height:1.45;font-weight:600}
.fade-issue-detail{font-size:11px;line-height:1.5;color:var(--fade-muted);margin-top:2px}
.fade-link{border:0;background:transparent;padding:0;color:var(--fade-brand);font-size:10.5px;cursor:pointer;display:inline-flex;align-items:center;gap:3px;margin-top:3px}
.fade-budget-line{display:flex;align-items:flex-end;justify-content:space-between;gap:8px}
.fade-budget-num{font-family:var(--fade-mono);font-size:24px;font-weight:600;letter-spacing:-.03em;line-height:1}
.fade-budget-num small{font-size:10px;color:var(--fade-muted);font-weight:400;margin-left:2px}
.fade-budget-save{text-align:right;font-family:var(--fade-mono);font-size:10px;color:var(--fade-ok);line-height:1.4}
.fade-bar{height:5px;border-radius:99px;background:color-mix(in srgb,var(--fade-text) 7%,transparent);overflow:hidden;margin:9px 0 6px}
.fade-bar i{display:block;height:5px;border-radius:99px;background:linear-gradient(90deg,#5f9fe0,#7db5f2)}
.fade-scale{display:flex;justify-content:space-between;color:var(--fade-faint);font-family:var(--fade-mono);font-size:9px}
.fade-quick{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
.fade-qbtn{min-height:76px;border:1px solid var(--fade-line);border-radius:10px;background:var(--fade-surface);text-align:left;padding:8px 9px;cursor:pointer;color:var(--fade-text);display:flex;flex-direction:column;justify-content:center;gap:3px}
.fade-qbtn:hover{background:var(--fade-surface-2)}
.fade-qbtn[data-p="1"]{background:var(--fade-brand-soft);border-color:color-mix(in srgb,var(--fade-brand) 32%,transparent)}
.fade-qtop{display:flex;align-items:center;gap:5px;font-size:10.5px;font-weight:600}
.fade-qsub{font-size:9px;color:var(--fade-faint);font-family:var(--fade-mono);white-space:nowrap}
.fade-source-counts{display:flex;flex-wrap:wrap;gap:1px 6px;line-height:1.25}
.fade-quick .fade-qbtn{height:auto;min-height:54px}
.fade-qbtn[data-p="1"] .fade-qsub{color:var(--fade-brand)}
.fade-sec{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin:2px 0 -4px}
.fade-sec h3{margin:0;font-size:10px;font-weight:650;color:var(--fade-muted);letter-spacing:.08em}
.fade-sec span{font-size:10px;color:var(--fade-faint);font-family:var(--fade-mono)}
.fade-person{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--fade-line);width:100%;border-left:0;border-right:0;border-bottom:0;background:transparent;color:inherit;text-align:left;cursor:pointer}
.fade-person:first-of-type{border-top:0}
.fade-avatar{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;background:var(--fade-surface-2);border:1px solid var(--fade-line);font-family:var(--fade-mono);font-size:10px;color:var(--fade-muted);flex:none}
.fade-person-main{min-width:0;flex:1}
.fade-person-name{font-size:11.5px;font-weight:600;display:flex;align-items:center;gap:4px}
.fade-person-sub{font-size:9.5px;color:var(--fade-faint);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fade-spark{display:flex;align-items:flex-end;gap:2px;width:42px;flex:none}
.fade-spark i{width:5px;border-radius:2px;background:var(--fade-brand);opacity:.45}
.fade-spark i:nth-child(2){background:#8fb4d9;opacity:.6}
.fade-spark i:nth-child(3){background:var(--fade-ok);opacity:.55}
.fade-curve-card{padding:11px 12px 10px;background:linear-gradient(180deg,color-mix(in srgb,var(--fade-brand) 7%,var(--fade-surface)),var(--fade-surface));border-color:color-mix(in srgb,var(--fade-brand) 20%,var(--fade-line));cursor:pointer;text-align:left;width:100%;font-family:inherit;color:inherit}
.fade-curve-card:hover{border-color:color-mix(in srgb,var(--fade-brand) 36%,var(--fade-line))}
.fade-curve-top{display:flex;align-items:flex-start;gap:8px}
.fade-curve-kicker{font-size:9px;letter-spacing:.12em;color:var(--fade-brand);font-family:var(--fade-mono)}
.fade-curve-title{font-size:13px;font-weight:650;margin-top:1px}
.fade-curve-sub{font-size:9.5px;color:var(--fade-muted);margin-top:2px;line-height:1.45}
.fade-curve-score{margin-left:auto;text-align:right;font-family:var(--fade-mono);flex:none}
.fade-curve-score b{display:block;font-size:19px;line-height:1;color:var(--fade-text);font-weight:600}
.fade-curve-score span{font-size:8.5px;color:var(--fade-faint)}
.fade-curve-mini{height:58px;margin:5px -2px -3px;overflow:hidden;color:var(--fade-brand)}
.fade-curve-mini svg{width:100%;height:58px;display:block}
.fade-curve-foot{display:flex;align-items:center;gap:6px;margin-top:3px;font-size:9px;color:var(--fade-faint);font-family:var(--fade-mono)}
.fade-curve-foot .warn{color:var(--fade-warn)}
.fade-curve-foot .go{margin-left:auto;color:var(--fade-brand);font-family:inherit}
.fade-curve-badge{font-size:8.5px;border:1px solid color-mix(in srgb,var(--fade-brand) 28%,var(--fade-line));border-radius:4px;padding:2px 4px;color:var(--fade-brand);font-family:var(--fade-mono)}
.fade-cseg{display:flex;gap:2px;padding:2px;border:1px solid var(--fade-line);border-radius:7px;background:color-mix(in srgb,var(--fade-text) 4%,transparent);flex:none}
.fade-cseg button{border:0;background:transparent;color:var(--fade-muted);font:9.5px var(--fade-mono);padding:3px 6px;border-radius:5px;cursor:pointer}
.fade-cseg button[data-a="1"]{background:var(--fade-brand-soft);color:var(--fade-brand);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--fade-brand) 24%,transparent)}
.fade-cfilters{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}
.fade-cfilter{border:1px solid var(--fade-line);background:var(--fade-surface);color:var(--fade-muted);border-radius:99px;font:9px var(--fade-mono);padding:3px 7px;cursor:pointer}
.fade-cfilter[data-a="1"]{border-color:color-mix(in srgb,var(--fade-brand) 34%,var(--fade-line));color:var(--fade-brand);background:var(--fade-brand-soft)}
.fade-curve-hero{background:var(--fade-surface);border:1px solid var(--fade-line);border-radius:11px;padding:10px 11px}
.fade-curve-hero svg{display:block;width:100%;height:auto;max-height:230px;overflow:visible}
.fade-curve-note{font-size:9px;color:var(--fade-faint);line-height:1.5;margin-top:5px;font-family:var(--fade-mono)}
.fade-clegend{display:flex;flex-wrap:wrap;gap:5px 10px;margin-top:7px;font:9px var(--fade-mono);color:var(--fade-muted)}
.fade-clegend span{display:inline-flex;align-items:center;gap:4px}
.fade-clegend i{width:12px;height:2px;border-radius:2px;background:currentColor}
.fade-marker-list{display:flex;flex-direction:column;gap:5px}
.fade-marker{display:flex;align-items:center;gap:7px;border-top:1px solid var(--fade-line);padding-top:6px;font-size:10px;color:var(--fade-muted)}
button.fade-marker{width:100%;border-left:0;border-right:0;border-bottom:0;background:transparent;text-align:left;cursor:pointer;font-family:inherit}
button.fade-marker:hover{color:var(--fade-text)}
.fade-marker:first-child{border-top:0;padding-top:0}
.fade-marker b{font:9px var(--fade-mono);color:var(--fade-text);font-weight:500}
.fade-marker .tag{margin-left:auto;font:8.5px var(--fade-mono);color:var(--fade-faint)}
.fade-curve-empty{padding:18px 8px;text-align:center;color:var(--fade-faint);font-size:10px}
.fade-series{display:flex;align-items:center;gap:5px;padding:8px 9px;border:1px dashed var(--fade-line-2);border-radius:8px;color:var(--fade-muted);font-size:9px;flex:none;flex-wrap:wrap}
.fade-series .fade-dot{width:5px;height:5px}
.fade-series .sep{color:var(--fade-faint)}
.fade-series .more{margin-left:auto;color:var(--fade-brand);font-size:9px;border:0;background:transparent;cursor:pointer}
.fade-search{height:36px;border:1px solid var(--fade-line);border-radius:9px;background:var(--fade-surface);display:flex;align-items:center;gap:7px;padding:0 9px;flex:none;color:var(--fade-faint)}
.fade-search input{flex:1;min-width:0;border:0;background:transparent;color:var(--fade-text);font:inherit;font-size:11.5px;outline:none}
.fade-search .kbd{font-family:var(--fade-mono);font-size:8.5px;border:1px solid var(--fade-line);border-radius:4px;padding:2px 4px;color:var(--fade-faint)}
.fade-seg{display:grid;grid-template-columns:repeat(2,1fr);gap:3px;padding:3px;border-radius:9px;background:color-mix(in srgb,var(--fade-text) 4%,transparent);border:1px solid var(--fade-line);flex:none}
.fade-seg button{height:30px;border:0;border-radius:6px;background:transparent;color:var(--fade-muted);font-size:10.5px;cursor:pointer}
.fade-seg button[data-a="1"]{background:var(--fade-surface-2);color:var(--fade-text);font-weight:600;box-shadow:inset 0 0 0 1px var(--fade-line-2)}
.fade-chips{display:flex;gap:5px;flex-wrap:wrap;scrollbar-width:none;flex:none;padding-bottom:1px}
.fade-chips::-webkit-scrollbar{display:none}
.fade-chip{height:28px;padding:0 8px;border-radius:6px;border:1px solid var(--fade-line);background:transparent;color:var(--fade-muted);font-family:var(--fade-mono);font-size:9px;white-space:nowrap;display:inline-flex;align-items:center;gap:4px;cursor:pointer;flex:none}
.fade-chip[data-a="1"]{color:var(--fade-brand);border-color:color-mix(in srgb,var(--fade-brand) 40%,transparent);background:var(--fade-brand-soft)}
.fade-listmeta{display:flex;align-items:center;justify-content:space-between;color:var(--fade-faint);font-size:9px;font-family:var(--fade-mono);flex:none}
.fade-mcard{border:1px solid var(--fade-line);border-radius:10px;background:var(--fade-surface);padding:10px 10px 9px;display:flex;flex-direction:column;gap:4px;flex:none;cursor:pointer;text-align:left;font:inherit;color:inherit}
.fade-mcard:hover{background:var(--fade-surface-2);border-color:var(--fade-line-2)}
.fade-mcard-h{display:flex;align-items:center;gap:5px;font-family:var(--fade-mono);font-size:9px;color:var(--fade-faint)}
.fade-layer{font-size:8px;border-radius:3px;padding:1px 3px;border:1px solid var(--fade-line-2);color:var(--fade-muted)}
.fade-layer[data-l0="1"]{color:var(--fade-warn);border-color:color-mix(in srgb,var(--fade-warn) 32%,transparent)}
.fade-pin{display:inline-flex;align-items:center;gap:3px;color:var(--fade-brand);font-family:var(--fade-sans,sans-serif);font-size:8.5px}
.fade-mcard-t{font-size:12px;font-weight:600;line-height:1.45}
.fade-mcard-s{font-size:10.5px;color:var(--fade-muted);line-height:1.5;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.fade-mcard-f{display:flex;align-items:center;gap:5px;margin-top:1px;flex-wrap:wrap}
.fade-mini{font-size:8.5px;color:var(--fade-faint);border:1px solid var(--fade-line);border-radius:3px;padding:1px 4px;font-family:var(--fade-mono);white-space:nowrap}
.fade-mini.ok{color:var(--fade-ok);border-color:color-mix(in srgb,var(--fade-ok) 26%,transparent)}
.fade-mini.warn{color:var(--fade-warn);border-color:color-mix(in srgb,var(--fade-warn) 26%,transparent)}
.fade-finger{display:flex;gap:2px;align-items:flex-end;margin-left:auto}
.fade-finger i{width:4px;border-radius:2px;background:var(--fade-brand);opacity:.55}
.fade-finger i:nth-child(2){background:#8fb4d9}
.fade-finger i:nth-child(3){background:var(--fade-ok)}
.fade-empty{padding:24px 10px;text-align:center;color:var(--fade-muted);font-size:11.5px;line-height:1.7}
.fade-empty b{display:block;color:var(--fade-text);font-size:12px;margin-bottom:4px}
.fade-error{padding:10px;border:1px solid var(--fade-line-2);border-radius:8px;color:var(--fade-danger);background:var(--fade-surface);font-size:11px;word-break:break-word}
.fade-loading{display:flex;align-items:center;justify-content:center;gap:7px;padding:24px 8px;color:var(--fade-muted);font-size:11px}
.fade-spin{width:12px;height:12px;border:1.5px solid var(--fade-line-2);border-top-color:var(--fade-brand);border-radius:50%;animation:fade-spin .8s linear infinite}
@keyframes fade-spin{to{transform:rotate(360deg)}}
.fade-tl{display:flex;flex-direction:column}
.fade-tlgroup{display:flex;gap:8px}
.fade-tldate{width:42px;flex:none;text-align:right;padding-top:2px}
.fade-tldate b{display:block;font-family:var(--fade-mono);font-size:9px;color:var(--fade-muted);font-weight:500}
.fade-tldate span{font-family:var(--fade-mono);font-size:8px;color:var(--fade-faint)}
.fade-tlrail{width:9px;flex:none;display:flex;flex-direction:column;align-items:center}
.fade-tlrail i{width:7px;height:7px;border-radius:50%;background:var(--fade-brand);margin-top:4px;flex:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--fade-brand) 12%,transparent)}
.fade-tlrail i.warn{background:var(--fade-warn);box-shadow:0 0 0 3px color-mix(in srgb,var(--fade-warn) 12%,transparent)}
.fade-tlrail i.danger{background:var(--fade-danger);box-shadow:0 0 0 3px color-mix(in srgb,var(--fade-danger) 12%,transparent)}
.fade-tlrail .line{width:1px;flex:1;background:var(--fade-line-2);margin-top:3px}
.fade-tlbody{flex:1;min-width:0;padding:0 0 13px 2px}
.fade-tlcard{border:1px solid var(--fade-line);border-radius:9px;background:var(--fade-surface);padding:10px}
.fade-tlh{display:flex;align-items:center;gap:5px;font-family:var(--fade-mono);font-size:8.5px;color:var(--fade-faint)}
.fade-type{font-family:var(--fade-sans,sans-serif);font-size:8.5px;border-radius:3px;padding:1px 4px;color:#b9d9ff;background:var(--fade-brand-soft)}
.fade-type.forget{color:#ffb0a9;background:color-mix(in srgb,var(--fade-danger) 10%,transparent)}
.fade-type.restore,.fade-type.pin{color:#9fe3c6;background:color-mix(in srgb,var(--fade-ok) 10%,transparent)}
.fade-tlh .rev{margin-left:auto}
.fade-tlt{font-size:11px;font-weight:600;margin-top:3px;line-height:1.45}
.fade-tls{font-size:9.5px;color:var(--fade-muted);margin-top:2px;line-height:1.45}
.fade-tlf{display:flex;align-items:center;gap:4px;margin-top:5px;flex-wrap:wrap}
.fade-trace{grid-template-columns:repeat(3,minmax(0,1fr))}
.fade-source-picker{display:flex;align-items:center;gap:8px}
.fade-source-picker select{flex:1;height:34px}
.fade-sourcebox{margin-top:4px;border:1px solid var(--fade-line);border-radius:9px;background:var(--fade-surface);padding:10px}
.fade-sourcebox .excerpt{white-space:pre-wrap;word-break:break-word;font-size:11px;line-height:1.75;color:var(--fade-text);max-height:280px;overflow:auto}
.fade-sourcebox mark{background:color-mix(in srgb,var(--fade-brand) 28%,transparent);color:inherit;border-radius:2px;padding:0 1px}
.fade-stale{display:flex;gap:6px;align-items:flex-start;padding:8px;border-radius:7px;border:1px solid color-mix(in srgb,var(--fade-warn) 28%,transparent);background:color-mix(in srgb,var(--fade-warn) 8%,transparent);color:var(--fade-warn);font-size:10px;line-height:1.5}
.fade-sheet-mask{position:absolute;inset:0;background:rgba(4,6,9,.52);backdrop-filter:blur(2px);z-index:20;border-radius:12px}
.fade-sheet{position:absolute;left:0;right:0;bottom:0;max-height:90%;z-index:21;border-radius:16px 16px 0 0;background:var(--fade-bg);border-top:1px solid var(--fade-line-2);box-shadow:0 -20px 60px rgba(0,0,0,.45);display:flex;flex-direction:column;overflow:hidden}
.fade-sheet-head{flex:none;padding:9px 14px 0}
.fade-grab{width:36px;height:4px;border-radius:99px;background:var(--fade-line-2);margin:0 auto 9px}
.fade-sheet-title{display:flex;align-items:center;gap:8px}
.fade-sheet-title h2{margin:0;font-size:15px;font-weight:650}
.fade-sheet-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:12px 14px 16px;display:flex;flex-direction:column;gap:10px}
.fade-sheet-foot{flex:none;flex-wrap:wrap;border-top:1px solid var(--fade-line);padding:10px 14px 13px;display:flex;align-items:center;gap:7px}
.fade-sheet-note{font-size:9px;color:var(--fade-faint);line-height:1.45;flex:1}
.fade-field{display:flex;min-width:0;align-items:center;gap:8px}
.fade-flabel{font-size:9.5px;color:var(--fade-muted);width:46px;flex:none}
.fade-input{height:34px;flex:1;border:1px solid var(--fade-line);border-radius:7px;background:var(--fade-surface);color:var(--fade-text);font:inherit;font-size:11px;padding:0 8px;outline:none;min-width:0}
.fade-input:focus{border-color:var(--fade-brand)}
.fade-btn{height:32px;border-radius:8px;border:1px solid var(--fade-line);background:transparent;color:var(--fade-muted);font-size:10.5px;padding:0 11px;cursor:pointer;white-space:nowrap}
.fade-btn:hover{background:var(--fade-surface)}
.fade-btn[data-p="1"]{background:var(--fade-brand);border-color:var(--fade-brand);color:var(--fade-bg);font-weight:600}
.fade-btn[data-p="1"]:hover{filter:brightness(1.05)}
.fade-btn:disabled{opacity:.5;cursor:default}
.fade-stepper{display:flex;align-items:center;gap:2px;border:1px solid var(--fade-line);border-radius:7px;background:var(--fade-surface);padding:2px}
.fade-stepper button{width:30px;height:30px;border:0;border-radius:5px;background:transparent;color:var(--fade-muted);cursor:pointer;font-size:15px}
.fade-stepper button:hover{background:var(--fade-surface-2)}
.fade-stepper b{font-family:var(--fade-mono);font-size:10px;padding:0 5px;white-space:nowrap}
.fade-preset{display:flex;gap:3px;flex:1}
.fade-preset button{flex:1;height:27px;border:1px solid var(--fade-line);border-radius:6px;background:transparent;color:var(--fade-muted);font-family:var(--fade-mono);font-size:9px;cursor:pointer}
.fade-preset button[data-a="1"]{color:var(--fade-brand);border-color:color-mix(in srgb,var(--fade-brand) 40%,transparent);background:var(--fade-brand-soft)}
.fade-range{position:relative;flex:1;height:22px;display:flex;align-items:center}
.fade-range input{width:100%;accent-color:var(--fade-brand);height:22px}
.fade-range-num{font-family:var(--fade-mono);color:var(--fade-muted);min-width:52px;text-align:right;white-space:nowrap}
.fade-cast{display:flex;gap:4px;flex-wrap:wrap}
.fade-cast button{height:26px;display:inline-flex;align-items:center;gap:4px;padding:0 8px;border-radius:99px;border:1px solid var(--fade-line);color:var(--fade-muted);font-size:9px;background:transparent;cursor:pointer}
.fade-cast button[data-a="1"]{color:var(--fade-text);border-color:var(--fade-line-2);background:var(--fade-surface)}
.fade-sum{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:8px 9px;border:1px solid var(--fade-line);border-radius:9px;background:var(--fade-brand-soft);font-size:9px;color:var(--fade-muted)}
.fade-sum b{color:var(--fade-text);font-weight:600}
.fade-sum .ok{color:var(--fade-ok);font-family:var(--fade-mono)}
.fade-srow{border:1px solid var(--fade-line);border-radius:9px;background:var(--fade-surface);padding:9px}
.fade-srow-h{display:flex;align-items:center;gap:6px}
.fade-srow-h b{font-size:10.5px;font-weight:600}
.fade-srow-h .count{margin-left:auto;font-family:var(--fade-mono);font-size:8.5px;color:var(--fade-faint)}
.fade-srow-h .clip{font-size:8px;color:var(--fade-warn);border:1px solid color-mix(in srgb,var(--fade-warn) 30%,transparent);border-radius:3px;padding:1px 4px}
.fade-srow-bar{height:3px;border-radius:99px;background:color-mix(in srgb,var(--fade-text) 7%,transparent);overflow:hidden;margin-top:6px}
.fade-srow-bar i{display:block;height:3px;background:var(--fade-brand);opacity:.7}
.fade-srow-bar.warn i{background:var(--fade-warn)}
.fade-srow-body{margin-top:7px;color:var(--fade-muted);font-size:10px;line-height:1.6;white-space:pre-wrap}
.fade-srow-body em{font-style:normal;color:var(--fade-text)}
.fade-srow-body .more{color:var(--fade-warn)}
.fade-sourcemeta{display:flex;justify-content:space-between;gap:6px;color:var(--fade-faint);font-size:9px;font-family:var(--fade-mono);margin-bottom:5px}
.fade-artifact{display:flex;flex-direction:column;gap:8px}
.fade-artifact-row{display:grid;grid-template-columns:64px 1fr;gap:6px;font-size:10px}
.fade-artifact-row dt{color:var(--fade-faint);font-family:var(--fade-mono);font-size:9px;margin:0}
.fade-artifact-row dd{margin:0;color:var(--fade-text);word-break:break-word;font-size:10px}
.fade-menu{display:flex;flex-direction:column;gap:2px}
.fade-menu button{display:flex;align-items:center;gap:8px;padding:10px 8px;border:0;border-bottom:1px solid var(--fade-line);background:transparent;color:var(--fade-text);text-align:left;font-size:11px;cursor:pointer;width:100%}
.fade-menu button:hover{background:var(--fade-surface)}
.fade-menu small{color:var(--fade-faint);font-size:9px;display:block}
.fade-foot{flex:none;align-items:center;display:flex;justify-content:space-between;gap:8px;padding:7px 14px;border-top:1px solid var(--fade-line);color:var(--fade-faint);font-size:9px;font-family:var(--fade-mono)}
.fade-num{font-family:var(--fade-mono);font-variant-numeric:tabular-nums}
.fade-root :is(.fade-meta,.fade-chap,.fade-healthpill,.fade-tag,.fade-layer,.fade-mini,.fade-qsub,.fade-curve-foot,.fade-range-num,.fade-sum,.fade-sheet-note,.fade-foot,.fade-tlh,.fade-tls,.fade-scale,.fade-budget-save,.fade-listmeta,.fade-sourcemeta,.fade-srow-h .count,.fade-person-sub,.fade-artifact-row dt){font-size:11px}
.fade-root :is(.fade-issue-detail,.fade-btn,.fade-chip,.fade-link,.fade-sub,.fade-select,.fade-kicker,.fade-curve-sub,.fade-cast button,.fade-preset button,.fade-flabel,.fade-srow-h b,.fade-seg button,.fade-artifact-row dd,.fade-tlt,.fade-mcard-s,.fade-person-name){font-size:12px}
.fade-root :is(.fade-issue-title,.fade-qtop,.fade-mcard-t,.fade-search input,.fade-input,.fade-srow-body,.fade-sourcebox .excerpt){font-size:13px}
.fade-kicker{letter-spacing:.02em}
.fade-root .fade-issue-title{margin-top:4px}
.fade-root .fade-link{min-height:28px;margin-top:0}
.fade-issue .fade-link{min-height:0;margin-top:4px}
.fade-foot .fade-link{min-height:22px}
.fade-root .fade-btn{min-height:32px}
.fade-root .fade-mcard{width:100%}
.fade-sheet-title h2{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fade-sheet-title .fade-iconbtn{margin-left:auto}
.fade-sheet-title .fade-iconbtn:first-child{margin-left:0}
.fade-sheet-title .fade-meta{flex:0 1 auto;min-width:0}
.fade-field.fade-target{display:grid;grid-template-columns:46px auto 1fr 92px}
.fade-target .fade-flabel:nth-child(3){text-align:right;width:auto}
.fade-target .fade-stepper{justify-content:space-between}
.fade-cast{min-width:0}
.fade-cast button{max-width:100%;overflow:hidden}
.fade-sheet-title .fade-meta{white-space:normal}
.fade-root .fade-cfilter,.fade-root .fade-cseg button{min-height:28px;font-size:11px}
.fade-curve-foot,.fade-series,.fade-sourcemeta,.fade-mcard-f,.fade-sum,.fade-scale{flex-wrap:wrap}
.fade-root .fade-series{white-space:normal}
.fade-root .fade-srow-body{line-height:1.75;color:var(--fade-text)}
.fade-root .fade-sourcebox mark{background:color-mix(in srgb,#f7bc37 42%,transparent)}
.fade-root .fade-impact-launch{flex-direction:row;align-items:center;gap:9px;min-height:58px;font-size:12px;line-height:1.6}
.fade-impact-launch .fade-sub{display:block}
.fade-impact-launch>span:last-child,.fade-impact-launch>svg{color:var(--fade-brand)}
.fade-impact-line{display:flex;gap:7px;align-items:center;min-width:0}
.fade-impact-line b{flex:none}
.fade-impact-summary{background:var(--fade-brand-soft);border-radius:10px;padding:11px 12px;color:var(--fade-muted);font-size:12px;line-height:1.65}
.fade-impact-summary strong{display:block;font-size:15px;color:var(--fade-text);margin-bottom:3px}
.fade-impact-diff summary{color:var(--fade-brand);cursor:pointer;padding-top:7px}
.fade-impact-side{border-inline-start:2px solid var(--fade-warn);padding-left:9px;margin-top:9px;color:var(--fade-text)}
.fade-impact-side[data-new="1"]{border-color:var(--fade-brand)}
.fade-impact-groups{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
.fade-root .fade-impact-groups .fade-chip{justify-content:center;font-family:inherit;padding:0 2px;font-size:11px;height:32px}
.fade-impact-row{font-size:12px;line-height:1.6}
.fade-impact-row p{margin:6px 0;white-space:pre-wrap}
.fade-impact-row mark{background:color-mix(in srgb,var(--fade-warn) 24%,transparent);color:inherit;border-radius:2px}
.fade-impact-tag{color:var(--fade-warn);font-size:11px;flex:none}
.fade-impact-row[data-linked="1"] .fade-impact-tag{color:var(--fade-brand)}
.fade-review-tools{display:flex;align-items:center;gap:10px;min-width:0}
.fade-review-tools select{max-width:58%;flex:none}
.fade-review-tools progress{height:5px;display:block;margin-top:5px;border:0;background:var(--fade-line);border-radius:6px;width:100%;overflow:hidden;accent-color:var(--fade-brand)}
.fade-review-tools progress::-webkit-progress-bar{background:var(--fade-line)}
.fade-review-tools progress::-webkit-progress-value{background:var(--fade-brand)}
.fade-review-actions{display:grid;grid-template-columns:1.12fr 1fr .88fr;gap:4px;padding-top:9px;margin-top:9px;border-top:1px solid var(--fade-line)}
.fade-root .fade-review-actions .fade-btn{padding:0 2px;font-size:11.5px;color:var(--fade-text);min-width:0}
.fade-review-actions button[data-current="1"]{color:var(--fade-brand)!important;border-color:currentColor;background:var(--fade-brand-soft)}
.fade-review-state{color:var(--fade-brand);font-size:11px;font-weight:600}
.fade-review-state[data-state="later"]{color:var(--fade-warn)}
.fade-review-foot{min-width:0;flex:1;overflow-wrap:anywhere;font-size:11.5px;line-height:1.6;color:var(--fade-muted)}
.fade-review-foot[role="alert"]{color:var(--fade-warn)}
.fade-review-controls{display:contents;border:0;margin:0;padding:0}
.fade-sheet:has(.fade-review-controls){height:94%}
.fade-review-foot:focus{outline:none}
.fade-review-controls>*{flex-shrink:0;min-width:0;overflow-wrap:anywhere}
.fade-root .fade-foot{font-size:10.5px}
.fade-root .fade-quick .fade-qsub{white-space:normal}
.fade-root .fade-nav .fade-cta:hover{background:var(--fade-brand);color:var(--fade-bg)}
.fade-root[data-scheme="light"] .fade-nav .fade-cta:hover{color:white}
@container fade (max-width:365px){
  .fade-head,.fade-body,.fade-sheet-body,.fade-sheet-head,.fade-sheet-foot,.fade-foot{padding-left:10px;padding-right:10px}
  .fade-title-row,.fade-bookrow,.fade-sheet-title{gap:4px}
  .fade-title{font-size:14px}
  .fade-ver{display:none}
  .fade-cta{padding:0 7px}
  .fade-qbtn{padding:7px 5px}
  .fade-quick{gap:4px}
  .fade-root .fade-qtop{font-size:12px;gap:3px}
  .fade-root .fade-qsub,.fade-root .fade-chap{font-size:10.5px}
  .fade-root .fade-budget-num{font-size:18px}
  .fade-sheet-note{flex:1 0 100%}
  .fade-sheet-foot{justify-content:flex-end}
  .fade-field.fade-target{grid-template-columns:46px minmax(0,1fr)}
  .fade-target .fade-flabel:nth-child(3){text-align:left}
  .fade-sheet-title{flex-wrap:wrap}
  .fade-sheet-title .fade-meta{order:1;flex-basis:100%}
  .fade-sheet-title h2{max-width:calc(100% - 80px)}
  .fade-root .fade-series{gap:5px}
}
@container fade (min-width:560px){
  .fade-body,.fade-head,.fade-foot{padding-left:18px;padding-right:18px}
}
`

    function Styles() {
      return h('style', { 'data-novel-fade': '' }, PALETTE_CSS + CSS)
    }

    /* ════════════════════════════════════════════════════════════════════════
     * 3. Data hooks
     * ════════════════════════════════════════════════════════════════════════ */
    function useRemoteCall(fn) {
      const [state, setState] = React.useState(null)
      const seq = React.useRef(0)
      const run = React.useCallback(() => {
        const mine = ++seq.current
        setState(null)
        if (!fn) return
        Promise.resolve()
          .then(fn)
          .then((value) => {
            if (mine !== seq.current) return
            setState({ fn, phase: 'ready', data: value, error: null })
          })
          .catch((error) => {
            if (mine !== seq.current) return
            setState({ fn, phase: 'error', data: null, error: String(error?.message ?? error) })
          })
      }, [fn])
      React.useEffect(() => {
        run()
        return () => { seq.current += 1 }
      }, [run])
      // A changed selection must not paint the last result before its effect runs.
      if (state?.fn !== fn || !fn) return { phase: fn ? 'loading' : 'idle', data: null, error: null, reload: run }
      return { ...state, reload: run }
    }

    const EMPTY_OPTS = {}

    function useSessionMode(remote, sessionId, rootRef) {
      const [mode, setMode] = React.useState(null)
      const [saving, setSaving] = React.useState(false)
      const [modeError, setModeError] = React.useState('')
      const pending = React.useRef(null)
      const sync = React.useCallback(async (next) => {
        if (!remote || !sessionId || pending.current?.write) return
        const request = { write: typeof next === 'boolean' }
        pending.current = request
        if (request.write) setSaving(true)
        try {
          const value = unwrap(await (request.write ? remote.setMode(sessionId, next) : remote.status(sessionId)))
          if (pending.current !== request) return
          setModeError('')
          setMode((old) => old?.on === value.on && old?.controlled === value.controlled && old?.manualOn === value.manualOn ? old : value)
        } catch (error) {
          if (pending.current !== request) return
          setMode(null)
          setModeError(request.write ? '切换未确认，请重试或使用 /memo status 核对。' : '未能读取会话开关，请重试。')
        } finally {
          if (pending.current === request) {
            pending.current = null
            if (request.write) setSaving(false)
          }
        }
      }, [remote, sessionId])
      React.useEffect(() => {
        // Slash commands and the conductor can change the mode outside this tab.
        // Read only the mode for a visible tab, without executing a command.
        const tick = () => {
          if (pending.current || document.hidden || !rootRef.current?.getClientRects().length) return
          sync()
        }
        sync()
        const timer = setInterval(tick, 3000)
        document.addEventListener('visibilitychange', tick)
        return () => {
          pending.current = null
          clearInterval(timer)
          document.removeEventListener('visibilitychange', tick)
        }
      }, [sync, rootRef])
      return { mode, saving, sync, modeError }
    }

    function usePanel(remote, sessionId, book) {
      const call = React.useCallback(() => {
        if (!remote || !sessionId) throw new Error('会话还没准备好')
        const options = book ? { book } : EMPTY_OPTS
        return remote.panel(sessionId, options).then(unwrap)
      }, [remote, sessionId, book])
      return useRemoteCall(call)
    }

    // A refresh can change source files without changing the ledger revision.
    // Key all provenance reads to the actual snapshot and the submitted request.
    function useProvenance(remote, sessionId, snapshot, method, request) {
      const call = React.useCallback(() => {
        return remote[method](sessionId, { ...request, book: snapshot.book }).then(unwrap)
      }, [remote, sessionId, snapshot, method, request])
      const active = snapshot?.book && request && (!request.book || request.book === snapshot.book)
      return useRemoteCall(active ? call : null)
    }

    function useCharacter(remote, sessionId, book, name, enabled) {
      const call = React.useCallback(() => {
        if (!enabled || !name) return Promise.resolve(null)
        if (!remote || !sessionId) throw new Error('会话还没准备好')
        const options = { name, limit: 100 }
        if (book) options.book = book
        return remote.character(sessionId, options).then(unwrap)
      }, [remote, sessionId, book, name, enabled])
      return useRemoteCall(call)
    }

    /* ════════════════════════════════════════════════════════════════════════
     * 4. Icons + primitives
     * ════════════════════════════════════════════════════════════════════════ */
    function Icon({ name, size = 14 }) {
      const common = {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true', focusable: 'false', style: { flex: 'none', display: 'block' },
      }
      if (name === 'brand') return h('svg', common,
        h('path', { d: 'M8 4C6.2 2.7 3.7 2.4 1.5 3v9c2.1-.6 4.7-.3 6.5 1 1.8-1.3 4.4-1.6 6.5-1V3C12.3 2.4 9.8 2.7 8 4Zm0 0v9' }),
        h('path', { d: 'M4 5.7l1.7.4M4 8.1l1.1.2', opacity: .72 }))
      if (name === 'back') return h('svg', common, h('path', { d: 'M13.5 8H3m4.5-4.5L3 8l4.5 4.5' }))
      if (name === 'search') return h('svg', common, h('circle', { cx: 7, cy: 7, r: 4.2 }), h('path', { d: 'M10.2 10.2 14 14' }))
      if (name === 'spark') return h('svg', { ...common, fill: 'currentColor', stroke: 'none' },
        h('path', { d: 'M8 1.4l1.5 4.1 4.1 1.5-4.1 1.5L8 12.6 6.5 8.5 2.4 7l4.1-1.5L8 1.4z' }),
        h('path', { d: 'M13 9.4l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6.6-1.7z', opacity: .55 }))
      if (name === 'pin') return h('svg', common, h('path', { d: 'M9.7 2.2l4.1 4.1-2 .6-2.6 2.6.2 2.1-1.3 1.3-4.1-4.1 1.3-1.3 2.1.2 2.6-2.6.6-2z' }), h('path', { d: 'M6.2 9.8 2.5 13.5' }))
      if (name === 'book') return h('svg', common, h('path', { d: 'M3 12.5v-9A1.5 1.5 0 0 1 4.5 2H13v9H4.5a1.5 1.5 0 0 0 0 3H13m-1.5-3v3M6 5h4M6 7.5h2' }))
      if (name === 'timeline') return h('svg', common, h('path', { d: 'M2 6a6.1 6.1 0 1 1 .7 5M2 2v4h4M8 4.5V8l2.5 1.5' }))
      if (name === 'more') return h('svg', { ...common, fill: 'currentColor', stroke: 'none' }, h('circle', { cx: 3.2, cy: 8, r: 1.2 }), h('circle', { cx: 8, cy: 8, r: 1.2 }), h('circle', { cx: 12.8, cy: 8, r: 1.2 }))
      if (name === 'refresh') return h('svg', common, h('path', { d: 'M13 6.3A5 5 0 1 0 13.5 9' }), h('path', { d: 'M13.5 3v3.5H10' }))
      if (name === 'close') return h('svg', common, h('path', { d: 'M3.5 3.5l9 9M12.5 3.5l-9 9' }))
      if (name === 'arrow') return h('svg', common, h('path', { d: 'M3 8h10' }), h('path', { d: 'M9.5 4.5 13 8l-3.5 3.5' }))
      if (name === 'check') return h('svg', common, h('path', { d: 'M3 8.5 6.2 11.5 13 4.5' }))
      if (name === 'alert') return h('svg', common, h('path', { d: 'M8 2.5 14 13H2L8 2.5z' }), h('path', { d: 'M8 6.2v3.2' }), h('path', { d: 'M8 11.3h.01' }))
      if (name === 'chevron') return h('svg', common, h('path', { d: 'M4 6l4 4 4-4' }))
      return null
    }

    function Btn({ children, primary, onClick, disabled, title }) {
      return h('button', {
        type: 'button', className: 'fade-btn', 'data-p': primary ? '1' : '0',
        onClick, disabled, title,
      }, children)
    }

    function Chip({ active, onClick, children, title }) {
      return h('button', {
        type: 'button', className: 'fade-chip', 'aria-pressed': active, 'data-a': active ? '1' : '0', onClick, title,
      }, children)
    }

    function Tag({ tone = '', children }) {
      return h('span', { className: `fade-tag ${tone}` }, children)
    }

    function Bar({ value, tone }) {
      const v = Math.max(0, Math.min(1, Number(value) || 0))
      return h('div', { className: 'fade-bar' }, h('i', { style: { width: `${v * 100}%`, background: tone } }))
    }

    function Empty({ title, children }) {
      return h('div', { className: 'fade-empty' }, title ? h('b', null, title) : null, children)
    }

    function Loading({ label }) {
      return h('div', { className: 'fade-loading', role: 'status' }, h('span', { className: 'fade-spin' }), label ?? '读取中…')
    }

    function ErrorBox({ error, onRetry }) {
      const text = String(error ?? '')
      const staleHost = /unknown|not found|not registered|未注册|没有.*注册|invalid invocation|cannot find/i.test(text)
      return h('div', null,
        h('div', { className: 'fade-error' },
          staleHost ? '宿主还在跑旧版；重载插件后再试（插件管理器关→开，或 Ctrl+R）。' : text),
        onRetry ? h('div', { style: { marginTop: 8 } }, h(Btn, { onClick: onRetry }, '重试')) : null)
    }

    function SectionTitle({ children, aside }) {
      return h('div', { className: 'fade-sec' }, h('h3', null, children), aside ? h('span', null, aside) : null)
    }

    function Sheet({ title, subtitle, onClose, children, footer, wide }) {
      const { back, active } = React.useContext(SheetNav)
      const dialog = React.useRef(null)
      React.useLayoutEffect(() => {
        if (!active) return
        const trigger = document.activeElement
        dialog.current?.focus({ preventScroll: true })
        return () => { if (trigger?.isConnected) trigger.focus({ preventScroll: true }) }
      }, [active])
      const onKeyDown = (event) => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape') {
          event.stopPropagation()
          event.preventDefault()
          if (back) back()
          else onClose()
        } else if (event.key === 'Tab') {
          const nodes = [...dialog.current.querySelectorAll('button, input, select, [tabindex="0"]')]
            .filter(node => !node.disabled && node.getClientRects().length)
          const start = nodes[0]
          const end = nodes.at(-1)
          if (event.target === dialog.current || event.target === (event.shiftKey ? start : end)) {
            event.preventDefault()
            const target = event.shiftKey ? end : start
            target?.focus()
          }
        }
      }
      return h(React.Fragment, null,
        h('div', { className: 'fade-sheet-mask', onClick: onClose }),
        h('div', { className: 'fade-sheet', ref: dialog, tabIndex: -1, onKeyDown, role: 'dialog', 'aria-label': title, 'aria-modal': 'true', style: wide ? { maxHeight: '94%' } : undefined },
          h('div', { className: 'fade-sheet-head' },
            h('div', { className: 'fade-grab' }),
            h('div', { className: 'fade-sheet-title' },
              back ? h('button', { type: 'button', className: 'fade-iconbtn', 'aria-label': '返回上一级', title: '返回上一级 (Esc)', onClick: back }, h(Icon, { name: 'back' })) : null,
              h('h2', null, title),
              subtitle ? h('span', { className: 'fade-meta' }, subtitle) : null,
              h('div', { className: 'fade-grow' }),
              h('button', { type: 'button', className: 'fade-iconbtn', onClick: onClose, 'aria-label': '关闭' }, h(Icon, { name: 'close' })))),
          h('div', { className: 'fade-sheet-body' }, children),
          footer ? h('div', { className: 'fade-sheet-foot' }, footer) : null))
    }

    /* ════════════════════════════════════════════════════════════════════════
     * 5. Overview
     * ════════════════════════════════════════════════════════════════════════ */
    function HealthCard({ health, onAction }) {
      const [expanded, setExpanded] = React.useState(false)
      const all = Array.isArray(health?.issues) ? health.issues : []
      const issues = expanded ? all : all.slice(0, 3)
      const counts = health?.counts ?? {}
      const actionable = (counts.block ?? 0) + (counts.warn ?? 0)
      const total = actionable
      return h('section', { className: 'fade-card fade-health', tabIndex: -1 },
        h('div', { className: 'fade-card-h' },
          h('div', { className: 'fade-kicker' }, '写前检查'),
          h('div', { className: 'fade-meta' }, health?.chapter ? `第 ${health.chapter} 章` : '只读')),
        h('div', { className: 'fade-checkline' },
          h('b', { style: { color: counts.block ? 'var(--fade-danger)' : total ? 'var(--fade-warn)' : 'var(--fade-ok)' } },
            total ? `${total} 项待处理` : '检查通过'),
          counts.info ? h('span', { className: 'fade-sub' }, `${counts.info} 条提醒`) : null),
        issues.length
          ? h('div', null, issues.map((issue) => h(issue.action ? 'button' : 'div', {
            key: issue.id,
            type: issue.action ? 'button' : undefined,
            className: 'fade-issue',
            onClick: issue.action ? () => onAction(issue.action) : undefined,
          },
          h('span', { className: `fade-issue-bar ${issue.severity === 'block' ? '' : issue.severity === 'warn' ? 'warn' : 'info'}` }),
          h('div', null,
            h('div', { className: 'fade-issue-top' },
              h(Tag, { tone: issue.severity === 'block' ? 'danger' : issue.severity === 'warn' ? 'warn' : '' },
                issue.severity === 'block' ? '阻断' : issue.severity === 'warn' ? '待确认' : '提醒'),
              issue.chapter ? h('span', { className: 'fade-meta' }, `第 ${issue.chapter} 章`) : null),
            h('div', { className: 'fade-issue-title' }, issue.title),
            h('div', { className: 'fade-issue-detail' }, issue.detail),
            issue.action?.label ? h('span', { className: 'fade-link' }, issue.action.label, h(Icon, { name: 'arrow', size: 11 })) : null))))
          : h('div', { className: 'fade-sub', style: { padding: '5px 0' } }, '这一章没有发现需要处理的问题。'),
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingTop: 7, borderTop: '1px solid var(--fade-line)', marginTop: 4 } },
          h('span', { className: 'fade-sub', style: { color: 'var(--fade-faint)' } },
            h('span', { style: { color: 'var(--fade-ok)' } }, '✓ '),
            health?.passed?.length ? `检查通过 ${health.passed.length} 项` : '只读检查'),
          all.length > 3
            ? h('button', { type: 'button', className: 'fade-link', onClick: () => setExpanded((value) => !value) }, expanded ? '收起' : `展开 ${all.length} 项`)
            : null))
    }

    function BudgetCard({ snapshot }) {
      const overview = snapshot?.overview ?? {}
      const savings = overview.savings ?? {}
      const budget = overview.budget ?? {}
      const ratio = savings.rawChars ? savings.memChars / savings.rawChars : null
      const saved = savings.savedTokens
      const scope = savings.rawChars
        ? `${savings.chapterCount} 章 ${fmt(savings.rawChars)} → ${fmt(savings.memChars)} 字`
        : '还没有可统计的章'
      return h('section', { className: 'fade-card' },
        h('div', { className: 'fade-card-h' },
          h('div', { className: 'fade-kicker' }, '全书记忆开销估算'),
          h('div', { className: 'fade-meta' }, `${overview.chapters ?? 0} 章 · ${overview.cards?.active ?? 0} 张卡`)),
        h('div', { className: 'fade-budget-line' },
          h('div', { className: 'fade-budget-num', style: ratio != null && ratio > 1 ? { color: 'var(--fade-warn)' } : undefined },
            ratio == null ? '—' : (ratio > 1 ? '增加 ' : '精简 ') + Math.round(Math.abs(1 - ratio) * 100), ratio == null ? null : h('small', null, '%')),
          h('div', { className: 'fade-budget-save', style: saved < 0 ? { color: 'var(--fade-warn)' } : undefined },
            h('div', null, saved == null ? '—' : saved >= 0 ? `省 ${fmt(saved)} token` : `多耗 ${fmt(-saved)} token`),
            h('div', { style: { color: 'var(--fade-faint)' } }, `简报估算 ${fmt(budget.briefChars)} 字`))),
        ratio != null && ratio <= 1 ? h(Bar, { value: 1 - ratio }) : null,
        h('div', { className: 'fade-scale' }, h('span', null, scope), h('span', null, `预算 ${fmt(budget.budget)} 字`)))
    }

    function PeopleCard({ people, onPerson }) {
      return h('section', { className: 'fade-card', style: { paddingBottom: 8 } },
        h('div', { className: 'fade-card-h' },
          h('div', { className: 'fade-kicker' }, '最近人物'),
          h('div', { className: 'fade-meta' }, '按出场章')),
        people.length
          ? h('div', null, people.slice(0, 3).map((person) => h('button', {
            key: person.id, type: 'button', className: 'fade-person', onClick: () => onPerson(person.name),
          },
          h('div', { className: 'fade-avatar' }, (person.name ?? '?').slice(0, 1)),
          h('div', { className: 'fade-person-main' },
            h('div', { className: 'fade-person-name' }, person.name,
              h('span', { className: 'fade-mini', style: { border: 0, padding: 0 } }, person.layer ?? '')),
            h('div', { className: 'fade-person-sub' },
              `第 ${person.lastChapter ?? '?'} 章 · 出场 ${person.appearances ?? 0} 次`,
              person.relationship ? ` · ${person.relationship}` : '')),
          h('div', { className: 'fade-spark' },
            h('i', { style: { height: 5 + Math.round((person.familiarity ?? 0) * 10) } }),
            h('i', { style: { height: 4 + Math.round((person.accessibility ?? 0) * 9) } }),
            h('i', { style: { height: 3 + Math.round((person.fidelity ?? 0) * 8) } })))))
          : h(Empty, { title: '还没有人物卡' }, 'memo_digest 时会自动建。'))
    }

    function SeriesStrip({ companions, onOpen }) {
      const beat = companions?.beat
      const beatLabel = !beat ? '未加载'
        : beat.state === 'available' ? '账本已关联'
          : beat.state === 'adapted' ? '本地账本'
            : '未发现'
      const beatTone = beat?.state === 'available' ? 'var(--fade-ok)'
        : beat?.state === 'adapted' ? 'var(--fade-warn)' : 'var(--fade-faint)'
      const others = [
        ['conductor', companions?.conductor],
        ['voice', companions?.voice],
        ['fanfic', companions?.fanfic],
      ]
      const missing = others.filter(([, row]) => !row || row.state === 'unavailable').length
      const labelFor = (name, row) => {
        if (!row) return '未加载'
        if (row.state === 'available') return '可用'
        if (row.state === 'adapted') return '未适配'
        return '未发现'
      }
      const toneFor = (row) => row?.state === 'available' ? 'var(--fade-ok)'
        : row?.state === 'adapted' ? 'var(--fade-warn)'
          : row?.state === 'unknown' ? 'var(--fade-muted)' : 'var(--fade-faint)'
      return h('div', { className: 'fade-series' },
        h('i', { className: 'fade-dot', style: { color: beatTone } }),
        h('span', null, `beat ${beatLabel}`),
        h('span', { className: 'sep' }, '·'),
        missing === others.length
          ? h('span', null, `其余 ${others.length} 个未发现`)
          : others.map(([name, row], index) => h(React.Fragment, { key: name },
            index ? h('span', { className: 'sep' }, '·') : null,
            h('i', { className: 'fade-dot', style: { color: toneFor(row) } }),
            h('span', null, `${name} ${labelFor(name, row)}`))),
        h('button', { type: 'button', className: 'more', onClick: onOpen }, '协作详情'))
    }

    function miniCurvePath(layer, width = 320, height = 56) {
      const from = 1
      const to = 120
      const floor = Number(layer.floor) || 0
      const h0 = layer.h0 == null ? null : Number(layer.h0)
      const y = (value) => 4 + (1 - Math.max(0, Math.min(1, value))) * (height - 10)
      const x = (chapter) => (chapter - from) / (to - from) * width
      if (h0 == null) return `M0,${y(1)} L${width},${y(1)}`
      const points = []
      for (let index = 0; index <= 24; index += 1) {
        const chapter = from + (to - from) * (index / 24)
        const age = Math.max(0, chapter - 6)
        const R = 2 ** (-age / h0)
        points.push(`${x(chapter).toFixed(1)},${y(floor + (1 - floor) * R).toFixed(1)}`)
      }
      return `M${points.join(' L')}`
    }

    function CurveSummaryCard({ curve, onOpen }) {
      if (!curve) return null
      const layers = Array.isArray(curve.layers) ? curve.layers : []
      const pathFor = (layer) => miniCurvePath(layer)
      const legacy = curve.policy !== 'v4-basic'
      return h('button', {
        type: 'button', className: 'fade-card fade-curve-card', onClick: onOpen,
        'aria-label': '打开记忆衰退曲线',
      },
      h('div', { className: 'fade-curve-top' },
        h('div', null,
          h('div', { className: 'fade-curve-kicker' }, '记忆趋势'),
          h('div', { className: 'fade-curve-title' }, '记忆衰退曲线'),
          h('div', { className: 'fade-curve-sub' }, `第 ${curve.chapter} 章 · 可用度 A · ${curve.eligible ?? 0} 张纳入`)),
        h('div', { className: 'fade-curve-score' },
          h('b', null, curve.A == null ? '—' : Number(curve.A).toFixed(2)),
          h('span', null, '可用度中位数'))),
      h('div', { className: 'fade-curve-mini', 'aria-hidden': 'true' },
        h('svg', { viewBox: '0 0 320 56', preserveAspectRatio: 'none' },
          h('line', { x1: 0, y1: 4 + (1 - 0.15) * 46, x2: 320, y2: 4 + (1 - 0.15) * 46, stroke: 'var(--fade-danger)', strokeOpacity: .35, strokeDasharray: '3 4' }),
          layers.map((layer) => h('path', {
            key: layer.layer, d: pathFor(layer), fill: 'none', stroke: layer.color,
            strokeWidth: layer.layer === 'L2' ? 1.8 : 1.4, strokeDasharray: layer.dash || undefined,
            opacity: layer.layer === 'L0' ? .55 : .9,
          })))),
      h('div', { className: 'fade-curve-foot' },
        h('span', null, `沉没 ${curve.sunk ?? 0} / 纳入 ${curve.eligible ?? 0}`),
        h('span', null, `保护 ${curve.protected ?? 0}`),
        legacy ? h('span', { className: 'warn' }, '模型预览') : null,
        h('span', { className: 'go' }, '查看详情')))
    }

    function Overview({ snapshot, onPerson, onSearch, onSource, onProvenance, onBrief, onSeries, onHealthAction, onCurve, onImpact }) {
      const people = snapshot.people ?? []
      const recent = snapshot.rewrites?.[0]
      return h(React.Fragment, null,
        h('div', { className: 'fade-quick' },
          h('button', { type: 'button', className: 'fade-qbtn', 'data-p': '1', onClick: onSearch },
            h('div', { className: 'fade-qtop' }, h(Icon, { name: 'search', size: 12 }), '搜记忆'),
            h('div', { className: 'fade-qsub' }, `${snapshot.overview?.cards?.active ?? 0} 张卡`)),
          h('button', { type: 'button', className: 'fade-qbtn', onClick: onSource },
            h('div', { className: 'fade-qtop' }, h(Icon, { name: 'book', size: 12 }), '查原文'),
            h('div', { className: 'fade-qsub fade-source-counts' },
              h('span', null, `原文 ${snapshot.overview?.source?.chapters ?? 0} 章`),
              h('span', null, `沉淀 ${snapshot.overview?.chapters ?? 0} 章`))),
          h('button', { type: 'button', className: 'fade-qbtn', onClick: onProvenance },
            h('div', { className: 'fade-qtop' }, h(Icon, { name: 'timeline', size: 12 }), '看变更'),
            h('div', { className: 'fade-qsub' }, '时间线 · 收据'))),
        recent ? h('button', { type: 'button', className: 'fade-impact-launch fade-qbtn', onClick: () => onImpact(recent) },
          h(Icon, { name: 'timeline', size: 16 }),
          h('span', { className: 'fade-grow' }, h('b', null, '改稿影响'),
            h('span', { className: 'fade-sub' }, `第 ${recent.chapter} 章 · 检查已存后文、伏笔和记忆`)),
          h('span', null, '检查 ›')) : null,
        snapshot.health ? h(HealthCard, { health: snapshot.health, onAction: onHealthAction }) : null,
        h(PeopleCard, { people, onPerson }),
        h(CurveSummaryCard, { curve: snapshot.curve, onOpen: onCurve }),
        h(BudgetCard, { snapshot }),
        h(SeriesStrip, { companions: snapshot.companions, onOpen: onSeries }))
    }

    /* ════════════════════════════════════════════════════════════════════════
     * 6. Memory
     * ════════════════════════════════════════════════════════════════════════ */
    function CardItem({ card, onOpen }) {
      return h('button', { type: 'button', className: 'fade-mcard', onClick: () => onOpen(card) },
        h('div', { className: 'fade-mcard-h' },
          h('span', null, `第 ${card.chapter} 章`),
          h('span', { className: 'fade-layer', 'data-l0': card.layer === 'L0' ? '1' : '0' }, card.layer),
          card.pinned ? h('span', { className: 'fade-pin' }, h(Icon, { name: 'pin', size: 10 }), '作者钉住') : null),
        h('div', { className: 'fade-mcard-t' }, card.topic),
        card.gist ? h('div', { className: 'fade-mcard-s' }, card.gist) : null,
        h('div', { className: 'fade-mcard-f' },
          h('span', { className: `fade-mini ${card.permission === 'precise' ? 'ok' : card.permission === 'recall' ? 'warn' : ''}` }, card.permissionLabel),
          (card.entityNames ?? []).slice(0, 2).map((name) => h('span', { key: name, className: 'fade-mini' }, name)),
          card.placeName ? h('span', { className: 'fade-mini' }, card.placeName) : null,
          h('span', { className: 'fade-finger' },
            h('i', { style: { height: 3 + Math.round((card.familiarity ?? 0) * 6) } }),
            h('i', { style: { height: 3 + Math.round((card.accessibility ?? 0) * 6) } }),
            h('i', { style: { height: 3 + Math.round((card.fidelity ?? 0) * 6) } }))))
    }

    function PersonRow({ person, onOpen }) {
      return h('button', { type: 'button', className: 'fade-person', onClick: () => onOpen(person.name) },
        h('div', { className: 'fade-avatar' }, (person.name ?? '?').slice(0, 1)),
        h('div', { className: 'fade-person-main' },
          h('div', { className: 'fade-person-name' }, person.name,
            person.layer ? h('span', { className: 'fade-mini', style: { border: 0, padding: 0 } }, person.layer) : null),
          h('div', { className: 'fade-person-sub' },
            `第 ${person.lastChapter ?? '?'} 章 · 出场 ${person.appearances ?? 0} 次 · ${person.cards ?? 0} 张卡`,
            person.relationship ? ` · ${person.relationship}` : '')),
        h('div', { className: 'fade-spark' },
          h('i', { style: { height: 5 + Math.round((person.familiarity ?? 0) * 10) } }),
          h('i', { style: { height: 4 + Math.round((person.accessibility ?? 0) * 9) } }),
          h('i', { style: { height: 3 + Math.round((person.fidelity ?? 0) * 8) } })))
    }

    function MemoryPane({
      snapshot, cards, total, hasMore, onMore, loadingMore, people, filtering, filterError, retry, moreError, hardOnly, onClearHard,
      query, onQuery, onSearchFocus, searchRef,
      pinnedOnly, onPinned, fadedOnly, onFaded,
      view, onView, onCard, onPerson, chapterFilter, onClearChapter,
    }) {
      const fadedCount = (snapshot.overview?.cards?.distribution?.gist ?? 0) + (snapshot.overview?.cards?.distribution?.feeling ?? 0)
      const pinnedCount = snapshot.overview?.pinned ?? cards.filter((card) => card.pinned).length
      const shownPeople = people
      return h(React.Fragment, null,
        h('div', { className: 'fade-search' },
          h(Icon, { name: 'search', size: 14 }),
          h('input', {
            ref: searchRef,
            value: query,
            onChange: (event) => onQuery(event.target.value),
            placeholder: view === 'cards' ? '搜人物、事件、地点…' : '搜人物…',
            'aria-label': '搜记忆',
            onFocus: onSearchFocus,
          }),
          query
            ? h('button', { type: 'button', className: 'fade-link', style: { marginTop: 0 }, onClick: () => onQuery('') }, '清空')
            : h('span', { className: 'kbd' }, '/')),
        h('div', { className: 'fade-seg' },
          h('button', { type: 'button', 'aria-pressed': view === 'cards', 'data-a': view === 'cards' ? '1' : '0', onClick: () => onView('cards') }, `卡片 ${total}`),
          h('button', { type: 'button', 'aria-pressed': view === 'people', 'data-a': view === 'people' ? '1' : '0', onClick: () => onView('people') }, `人物 ${people.length}`)),
        view === 'cards' ? h('div', { className: 'fade-chips' },
              h(Chip, { active: !pinnedOnly && !fadedOnly && !chapterFilter && !hardOnly, onClick: () => { onPinned(false); onFaded(false); onClearChapter(); onClearHard() } }, '全部'),
              h(Chip, { active: pinnedOnly, onClick: () => { onPinned(!pinnedOnly); onFaded(false) } }, `已钉住 ${pinnedCount}`),
              h(Chip, { active: fadedOnly, onClick: () => { onFaded(!fadedOnly); onPinned(false) } }, `已褪 ${fadedCount}`),
              hardOnly ? h(Chip, { active: true, onClick: onClearHard }, '硬契约 ×') : null,
              chapterFilter ? h(Chip, { active: true, onClick: onClearChapter }, `第 ${chapterFilter} 章 ×`) : null) : null,
        filtering ? h(Loading, { label: '检索记忆…' })
          : filterError ? h(ErrorBox, { error: filterError, onRetry: retry })
          : view === 'cards' ? h(React.Fragment, null,
            h('div', { className: 'fade-listmeta' }, h('span', null, `已显示 ${cards.length} / ${total} 张`), h('span', null, '按章节从新到旧')) ,
            cards.length
              ? cards.map((card) => h(CardItem, { key: card.id, card, onOpen: onCard }))
              : h(Empty, { title: '没有匹配的记忆' }, query || pinnedOnly || fadedOnly || hardOnly || chapterFilter ? '换个关键词，或点「全部」清除分类和章节筛选。' : '先写完一章跑 memo_digest。'),
            moreError ? h('div', { className: 'fade-error', role: 'alert' }, moreError) : null,
            hasMore ? h('button', { type: 'button', className: 'fade-btn', onClick: onMore, disabled: loadingMore }, loadingMore ? '加载中…' : '加载更多') : null)
          : (shownPeople.length
            ? h('div', null, shownPeople.map((person) => h(PersonRow, { key: person.id, person, onOpen: onPerson })))
            : h(Empty, { title: '没有匹配的人物' }, '人物来自 digest 时的 entities；没有卡不等于没出场。')))
    }

    /* ════════════════════════════════════════════════════════════════════════
     * 7. Provenance
     * ════════════════════════════════════════════════════════════════════════ */
    const TIMELINE_TYPES = [
      ['all', '全部'],
      ['digest', '沉淀'],
      ['replace', '重做'],
      ['forget', '遗忘'],
      ['restore', '恢复'],
      ['pin', '钉住'],
      ['unpin', '取消钉住'],
    ]
    const TIMELINE_LABEL = { digest: '沉淀', replace: '重做', forget: '遗忘', restore: '恢复', pin: '钉住', unpin: '取消钉住' }
    const TIMELINE_TONE = { digest: '', replace: 'warn', forget: 'danger', restore: '', pin: '' }

    function TimelinePane({ data, phase, error, onRetry, filter, onFilter, onOpen, onPage, onReceipt, onImpact }) {
      if (!data) return phase === 'error' ? h(ErrorBox, { error, onRetry }) : h(Loading, { label: '读取变更记录…' })
      if (data.exists === false) return h(Empty, { title: '这本书还没有变更记录' }, '第一次 digest 后，这里会出现时间线。')
      const entries = data.entries ?? []
      return h(React.Fragment, null,
        h('div', { className: 'fade-chips' },
          TIMELINE_TYPES.map(([id, label]) => h(Chip, {
            key: id, active: filter === id, onClick: () => onFilter(id),
          }, `${label} ${data.counts?.[id] ?? 0}`))),
        h('div', { className: 'fade-listmeta' },
          h('span', null, `${data.counts?.[filter] ?? 0} 条 · 最新在前`),
          data.page?.offset > 0 ? h(Btn, { onClick: () => onPage(Math.max(0, data.page.offset - data.page.limit)) }, '上一页') : null),
        entries.length
          ? h('div', { className: 'fade-tl' }, entries.map((entry, index) => h('div', { key: entry.eventId, className: 'fade-tlgroup' },
            h('div', { className: 'fade-tldate' }, h('b', null, dayLabel(entry.at)), h('span', null, clock(entry.at))),
            h('div', { className: 'fade-tlrail' },
              h('i', { className: TIMELINE_TONE[entry.type] ?? '' }),
              index < entries.length - 1 ? h('span', { className: 'line' }) : null),
            h('div', { className: 'fade-tlbody' },
              h('div', { className: 'fade-tlcard' },
                h('div', { className: 'fade-tlh' },
                  h('span', { className: `fade-type ${entry.type}` }, TIMELINE_LABEL[entry.type] ?? entry.type),
                  entry.chapter ? h('span', null, `第 ${entry.chapter} 章`) : null,
                  entry.revision != null ? h('span', { className: 'rev' }, `rev ${entry.revision}`) : null),
                h('div', { className: 'fade-tlt' }, entry.title),
                entry.summary ? h('div', { className: 'fade-tls' }, entry.summary) : null,
                h('div', { className: 'fade-tlf' },
                  entry.type === 'replace' ? h(Btn, { onClick: () => onImpact(entry), primary: true }, '改稿影响') : null,
                  entry.chapter ? h(Btn, { onClick: () => onOpen(entry.chapter) }, '查看章节卡') : null,
                  entry.artifactId ? h(Btn, { onClick: () => onReceipt(entry.artifactId), title: entry.artifactId }, '查看收据') : null,
                  entry.cardIds?.length ? h('span', { className: 'fade-mini' }, `${entry.cardIds.length} 张卡`) : null))))))
          : h(Empty, { title: '这个筛选下没有事件' }, '换一个筛选。'),
        data.page?.hasMore ? h(Btn, { onClick: () => onPage(data.page.nextCursor) }, '下一页') : null)
    }

    function SourceResult({ result }) {
      if (!result) return null
      if (!result.ok) return h(ErrorBox, { error: result.message ?? '读取原文失败' })
      // The remote locates the match in the whole chapter, not the excerpt.
      const start = result.offset - result.excerptStart
      const end = result.endOffset - result.excerptStart
      const located = result.hits?.length && start >= 0 && end > start && end <= result.text.length
      const excerpt = located ? h(React.Fragment, null,
        result.text.slice(0, start), h('mark', null, result.text.slice(start, end)), result.text.slice(end)) : result.text
      return h('div', { className: 'fade-sourcebox' },
        result.stale === true
          ? h('div', { className: 'fade-stale' },
            h(Icon, { name: 'alert', size: 13 }),
            h('span', null, '原文已变化，当前片段与保存的版本不一致。请先核对章稿，再决定是否重新整理记忆。'))
          : null,
        !result.text ? h(Empty, { title: '没有命中' }, '换个关键词，或清空后查看章首。') : null,
        h('div', { className: 'fade-sourcemeta' },
          h('span', null, `第 ${result.chapter} 章${result.text ? ` · 位置 ${result.offset + 1}` : ''}`),
          h('span', null, result.sha256 ? `sha ${shortHash(result.sha256)}${result.stale === false ? ' · 校验通过' : ''}` : 'sha 未校验')),
        h('div', { className: 'excerpt' }, excerpt),
        h('div', { className: 'fade-scroll-note', style: { marginTop: 6, color: 'var(--fade-faint)', fontSize: 9, fontFamily: 'var(--fade-mono)' } },
          `全章 ${fmt(result.total)} 字${located ? ' · 首个命中及前后文' : result.truncated ? ' · 仅展示片段' : ''}`))
    }

    function ArtifactLookup({ input, onInput, result, busy, onLookup }) {
      const artifact = result?.artifact
      const ids = artifact?.cardIds?.length ? artifact.cardIds : artifact?.ids
      return h('section', { className: 'fade-card' },
        h('div', { className: 'fade-card-h' },
          h('div', { className: 'fade-kicker' }, '按收据 ID 回查'),
          h('div', { className: 'fade-meta' }, '只读')),
        h('div', { style: { display: 'flex', gap: 6 } },
          h('input', {
            className: 'fade-input', value: input, placeholder: 'digest:ch12:v2 / forget:… / pin:…',
            onChange: (event) => onInput(event.target.value),
            onKeyDown: (event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && !busy) onLookup(false) },
            'aria-label': 'artifactId',
          }),
          h(Btn, { onClick: () => onLookup(false), disabled: busy || !input.trim() }, busy ? '查…' : '回查'),
          h(Btn, { onClick: () => onLookup(true), disabled: busy || !input.trim(), title: '重新计算原文 sha' }, '验证')),
        result && result.found === false
          ? h('div', { className: 'fade-sub', style: { marginTop: 8 } }, result.reason === 'not-found' ? '没有这条产物；可能是 id 写错，或旧账没有收据。' : (result.message ?? '没有找到。'))
          : null,
        artifact
          ? h('dl', { className: 'fade-artifact-row', style: { marginTop: 9 } },
            h('dt', null, '类型'), h('dd', null, TIMELINE_LABEL[artifact.kind] ?? artifact.kind),
            h('dt', null, '记忆版本'), h('dd', null, artifact.revision ?? '—（旧账）'),
            h('dt', null, '摘要值'), h('dd', { className: 'fade-num' }, shortHash(artifact.hash)),
            h('dt', null, '状态'), h('dd', null, artifact.exists === false ? '已被后续版本覆盖' : '仍在'),
            h('dt', null, '收据'), h('dd', null, artifact.legacy ? '旧账，无完整收据' : '完整收据'),
            h('dt', null, '原文校验'), h('dd', null, ({ verified: '校验通过', stale: '原文已变化', unavailable: '无法校验', declared: '尚未校验' })[artifact.integrity] ?? '尚未校验'),
            ids?.length ? h('dt', null, '关联卡片') : null,
            ids?.length ? h('dd', { className: 'fade-num' }, ids.join('、')) : null)
          : null)
    }

    function ProvenancePane({
      view, onView, timeline, timelineData, timelineFilter, onTimelineFilter, onTimelineEntry, onImpact,
      sourceIndex, indexState, sourceChapter, sourceQuery, onSourceQuery, onLoadSource, onPage, onReceipt,
      sourceResult, sourceBusy, artifactInput, onArtifactInput, artifactResult, artifactBusy, onArtifact,
    }) {
      const chapters = sourceIndex?.chapters ?? []
      const target = chapters.some(item => item.chapter === sourceChapter) ? sourceChapter : chapters.at(-1)?.chapter
      return h(React.Fragment, null,
        h('div', { className: 'fade-seg fade-trace' },
          [['timeline', '时间线'], ['source', '原文'], ['receipt', '收据']].map(([id, label]) =>
            h('button', { key: id, type: 'button', 'data-a': view === id ? '1' : '0', 'aria-pressed': view === id, onClick: () => onView(id) }, label))),
        view === 'timeline'
          ? h(TimelinePane, { data: timeline, phase: timelineData.phase, error: timelineData.error, onRetry: timelineData.reload, filter: timelineFilter, onFilter: onTimelineFilter, onOpen: onTimelineEntry, onPage, onReceipt, onImpact })
          : view === 'receipt'
            ? h(ArtifactLookup, { input: artifactInput, onInput: onArtifactInput, result: artifactResult, busy: artifactBusy, onLookup: onArtifact })
            : indexState.error ? h(ErrorBox, { error: indexState.error, onRetry: indexState.reload })
            : !sourceIndex ? h(Loading, { label: '读取原文目录…' })
            : !target ? h(Empty, { title: '还没有存入原文' }, '完稿后用 memo_digest 保存，已有章节可用 memo_ingest 单独补入。')
            : h(React.Fragment, null,
              h('div', { className: 'fade-source-picker' },
                h('select', { 'aria-label': '选择原文章节', className: 'fade-select', value: target, onChange: e => onLoadSource(Number(e.target.value)) },
                  [...chapters].reverse().map(entry => h('option', { key: entry.chapter, value: entry.chapter },
                    `第 ${entry.chapter} 章 · ${entry.title || '已存原文'} · ${fmt(entry.chars)} 字`))),
                h(Btn, { onClick: () => { onSourceQuery(''); onLoadSource(target, '') } }, '看章首')),
              h('div', { className: 'fade-search' },
                h(Icon, { name: 'search', size: 14 }),
                h('input', {
                  value: sourceQuery, onChange: e => onSourceQuery(e.target.value),
                  onKeyDown: e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) onLoadSource(target) },
                  placeholder: '在所选章节里找一句…', 'aria-label': '搜原文',
                }),
                h('button', { type: 'button', className: 'fade-link', onClick: () => onLoadSource(target) }, '定位')),
              sourceBusy ? h(Loading, { label: '读原文…' })
                : sourceResult && (!sourceResult.chapter || sourceResult.chapter === target)
                  ? h(SourceResult, { result: sourceResult })
                  : h(Empty, { title: '选择章节，核对原句' }, '输入关键词后按回车定位，或点「看章首」阅读片段。')))
    }

    /* ════════════════════════════════════════════════════════════════════════
     * 8. Tab shell
     * ════════════════════════════════════════════════════════════════════════ */
    function FadeTab(props) {
      const sessionId = sessionIdOf(props?.sessionId)
      const remote = props?.remote ?? null
      const [bookPicked, setBookPicked] = React.useState(null)
      const panel = usePanel(remote, sessionId, bookPicked)
      const base = panel.data
      const harness = (() => {
        try { return window.__FADE_UI_HARNESS__ ?? null } catch { return null }
      })()
      const [tab, setTab] = React.useState(harness?.tab ?? 'overview')
      const [memoryView, setMemoryView] = React.useState(harness?.memoryView ?? 'cards')
      const [provenanceView, setProvenanceView] = React.useState(harness?.provenanceView ?? 'timeline')
      const [query, setQuery] = React.useState('')
      const [debounced, setDebounced] = React.useState('')
      const [chapterFilter, setChapterFilter] = React.useState(null)
      const [pinnedOnly, setPinnedOnly] = React.useState(false)
      const [fadedOnly, setFadedOnly] = React.useState(false)
      const [hardOnly, setHardOnly] = React.useState(false)
      const [paging, setPaging] = React.useState(null)
      const [history, setHistory] = React.useState([])
      const [sheet, setSheet] = React.useState(harness?.sheet ?? null)
      const [timelineFilter, setTimelineFilter] = React.useState('all')
      const [cursor, setCursor] = React.useState(0)
      const [sourceChapter, setSourceChapter] = React.useState(null)
      const [sourceQuery, setSourceQuery] = React.useState('')
      const [sourceRequest, setSourceRequest] = React.useState(null)
      const [artifactInput, setArtifactInput] = React.useState('')
      const [artifactRequest, setArtifactRequest] = React.useState(null)
      const [scheme, setScheme] = React.useState(detectScheme)
      const rootRef = React.useRef(null)
      const searchRef = React.useRef(null)
      const bodyRef = React.useRef(null)
      const focusSearch = React.useRef(false)
      const { mode, saving, sync, modeError } = useSessionMode(remote, sessionId, rootRef)
      const snapshot = base
      const book = base?.book
      const ready = Boolean(book && base?.exists)
      const closeSheets = () => { setHistory([]); setSheet(null) }
      const push = (next) => {
        if (sheet) setHistory(prev => [...prev, sheet])
        setSheet(next)
      }
      const back = () => {
        setSheet(history.at(-1))
        setHistory(prev => prev.slice(0, -1))
      }
      const goSearch = () => {
        setMemoryView('cards')
        if (tab === 'memory') searchRef.current?.focus()
        else { focusSearch.current = true; setTab('memory') }
      }
      const onShortcut = event => {
        if (!ready || sheet || event.defaultPrevented || event.repeat || event.nativeEvent.isComposing ||
            event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
            event.target.closest('input,textarea,select,[contenteditable=true]')) return
        if (event.key === '/') goSearch()
        else if (event.key === 'b') setSheet({ type: 'brief' })
        else return
        event.preventDefault()
        event.stopPropagation()
      }
      React.useLayoutEffect(() => {
        if (bodyRef.current) bodyRef.current.scrollTop = 0
        if (tab === 'memory' && focusSearch.current) {
          focusSearch.current = false
          searchRef.current?.focus()
        }
      }, [tab, memoryView, provenanceView, chapterFilter, cursor, timelineFilter, book])
      React.useEffect(() => {
        const refreshScheme = () => setScheme(detectScheme())
        const observer = new MutationObserver(refreshScheme)
        for (const node of [document.body, document.documentElement]) {
          observer.observe(node, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
        }
        const media = window.matchMedia('(prefers-color-scheme: dark)')
        media.addEventListener('change', refreshScheme)
        return () => { observer.disconnect(); media.removeEventListener('change', refreshScheme) }
      }, [])

      React.useEffect(() => {
        const id = setTimeout(() => setDebounced(query.trim()), 240)
        return () => clearTimeout(id)
      }, [query])

      // The book, the writing target and the health report always come from
      // the unfiltered snapshot. Only the memory list uses a filtered page.
      const filters = React.useMemo(() => {
        if (!debounced && !chapterFilter && !pinnedOnly && !fadedOnly && !hardOnly) return null
        return {
          ...(debounced && { query: debounced }),
          ...(chapterFilter && { chapter: chapterFilter }),
          ...(pinnedOnly && { pinned: true }),
          ...(fadedOnly && { permission: ['gist', 'feeling'] }),
          ...(hardOnly && { layer: 'L0' }),
        }
      }, [debounced, chapterFilter, pinnedOnly, fadedOnly, hardOnly])
      const filtered = useProvenance(remote, sessionId, base, 'panel', filters)
      const list = filters ? filtered.data : base
      const page = paging?.list === list ? paging : null
      const cards = [...(list?.cards ?? []), ...(page?.extra ?? [])]
      const totalCards = list?.pagination?.total ?? cards.length
      const hasMore = totalCards > cards.length
      const requestRef = React.useRef(null)
      React.useLayoutEffect(() => {
        requestRef.current = null
        setPaging(null)
      }, [list, query])
      const provenance = tab === 'provenance' ? base : null
      const sourceView = provenanceView === 'source' ? provenance : null
      const timelineOptions = React.useMemo(() => ({ filter: timelineFilter, cursor, limit: 50 }), [timelineFilter, cursor])
      const timeline = useProvenance(remote, sessionId, provenanceView === 'timeline' ? provenance : null, 'timeline', timelineOptions)
      const sourceIndex = useProvenance(remote, sessionId, sourceView, 'sourceIndex', EMPTY_OPTS)
      const source = useProvenance(remote, sessionId, sourceView, 'sourceSlice', sourceRequest)
      const artifact = useProvenance(remote, sessionId, provenanceView === 'receipt' ? provenance : null, 'artifact', artifactRequest)

      const switchBook = (next) => {
        if (next && next === snapshot?.book) return
        setBookPicked(next)
        setQuery('')
        setDebounced('')
        setChapterFilter(null)
        setPinnedOnly(false)
        setFadedOnly(false)
        setHardOnly(false)
        closeSheets()
        setMemoryView('cards')
        setProvenanceView('timeline')
        setCursor(0)
        setTab('overview')
        setTimelineFilter('all')
        setSourceChapter(null)
        setSourceQuery('')
        setSourceRequest(null)
        setArtifactInput('')
        setArtifactRequest(null)
      }

      const loadMore = async () => {
        if (!list || requestRef.current || query.trim() !== debounced) return
        const token = {}
        requestRef.current = token
        const extra = page?.extra ?? []
        setPaging({ list, extra, busy: true })
        try {
          const next = unwrap(await remote.panel(sessionId, { ...filters, book, offset: cards.length, limit: 60 }))
          if (requestRef.current !== token) return
          if (next.book !== book || next.revision !== list.revision || next.pagination?.total !== totalCards) {
            throw new Error('记忆已变化，请刷新后再继续。')
          }
          const seen = new Set(cards.map(card => card.id))
          const added = (next.cards ?? []).filter(card => !seen.has(card.id))
          if (!added.length) throw new Error('没有读到新卡片，请刷新。')
          setPaging({ list, extra: [...extra, ...added] })
        } catch (error) {
          if (requestRef.current === token) setPaging({ list, extra, error: String(error.message ?? error) })
        } finally {
          if (requestRef.current === token) requestRef.current = null
        }
      }

      const clearFilters = () => {
        setQuery('')
        setDebounced('')
        setChapterFilter(null)
        setPinnedOnly(false)
        setFadedOnly(false)
        setHardOnly(false)
      }

      const openPerson = (name) => {
        if (!name) return
        push({ type: 'character', name })
      }

      const openSource = (chapter, search = '') => {
        push({ type: 'source', chapter, query: search })
      }
      const openImpact = ({ chapter, version }) => setSheet({ type: 'impact', chapter, baseVersion: version - 1 })

      const loadSource = (chapter, text = sourceQuery) => {
        if (!book || !chapter) return
        setSourceChapter(chapter)
        setSourceRequest({ book, chapter, query: text.trim() })
      }

      const loadArtifact = (verify) => {
        if (!book || !artifactInput.trim()) return
        setArtifactRequest({ book, artifactId: artifactInput.trim(), verify: verify === true })
      }

      const showChapter = (chapter) => {
        clearFilters()
        setTab('memory')
        setMemoryView('cards')
        setChapterFilter(chapter)
        closeSheets()
      }
      const healthAction = (action) => {
        if (!action) return
        if (action.kind === 'brief') { setSheet({ type: 'brief', chapter: action.chapter }); return }
        if (action.layer === 'L0') { showChapter(null); setHardOnly(true); return }
        if (action.missing) { setSheet({ type: 'help', action }); return }
        if (action.kind === 'source') { openSource(action.chapter); return }
        if (action.kind === 'thread') { setSheet({ type: 'thread', action }); return }
        if (action.cardId) {
          const card = base.cards.find(item => item.id === action.cardId)
          if (card) { setSheet({ type: 'card', card }); return }
          setSheet({ type: 'lookup', cardId: action.cardId })
          return
        }
        if (action.chapter) showChapter(action.chapter)
      }

      const navTabs = [
        ['overview', '总览'],
        ['memory', '记忆'],
        ['provenance', '溯源'],
      ]
      const healthCounts = snapshot?.health?.counts ?? {}
      const healthTotal = (healthCounts.block ?? 0) + (healthCounts.warn ?? 0)

      const header = h('div', { className: 'fade-head' },
        h('div', { className: 'fade-title-row' },
          h('div', { className: 'fade-brand' }, h(Icon, { name: 'brand', size: 18 })),
          h('span', { className: 'fade-title' }, '长篇记忆'),
          mode?.controlled
            ? h('span', {
              className: 'fade-controlled', role: 'status', 'data-on': mode.on ? '1' : '0',
              title: `故事总控管理本会话，使用 /cue on 或 /cue off 切换。独立偏好为${mode.manualOn ? '开' : '关'}。`,
            }, mode.on ? '总控已开' : '总控已关')
            : mode
              ? h('button', {
                  type: 'button', className: 'fade-switch', 'data-on': mode.on ? '1' : '0',
                  role: 'switch', 'aria-checked': mode.on, disabled: saving,
                  onClick: () => sync(!mode.on),
                  'aria-label': mode.on ? '关闭褪色记忆' : '开启褪色记忆',
                  title: '仅切换本会话的记忆工具，等同 /memo on 或 off',
                }, h('span', { className: 'fade-switch-track' }), saving ? '切换中' : mode.on ? '已开启' : '已关闭')
              : h('span', { className: 'fade-switch-label' }, modeError ? '未知' : '同步中'),
          snapshot?.revision != null ? h('span', { className: 'fade-ver' }, `v${snapshot.revision}`) : null,
          h('div', { className: 'fade-grow' }),
          h('button', {
            type: 'button', className: 'fade-iconbtn', 'aria-label': '协作状态', title: '查看插件协作状态', disabled: !ready,
            onClick: () => setSheet({ type: 'companions' }),
          }, h(Icon, { name: 'more' })),
          h('button', {
            type: 'button', className: 'fade-iconbtn', 'aria-label': '刷新', title: '刷新当前书籍，保留检索条件',
            disabled: panel.phase === 'loading',
            onClick: () => {
              sync()
              if (!bookPicked && book) setBookPicked(book)
              else panel.reload()
            },
          }, h(Icon, { name: 'refresh' }))),
        modeError ? h('div', { className: 'fade-error', role: 'alert' }, modeError, h(Btn, { onClick: () => sync() }, '重试')) : null,
        ready ? h('div', { className: 'fade-bookrow' },
          snapshot && (snapshot.books?.length ?? 0) > 1
            ? h('select', {
              className: 'fade-select', value: snapshot.book ?? '', onChange: (event) => switchBook(event.target.value),
              'aria-label': '切换书',
            }, snapshot.books.map((entry) => h('option', { key: entry.book, value: entry.book }, entry.title || entry.book)))
            : h('span', { className: 'fade-book', title: snapshot.title || book }, h('b', null, snapshot.title || book)),
          snapshot?.chapter ? h('span', { className: 'fade-chap' }, `待写 第 ${snapshot.chapter} 章`) : null,
          snapshot?.health
            ? h('button', {
              type: 'button', className: 'fade-healthpill', 'data-ok': healthTotal ? '0' : '1',
              onClick: () => {
                setTab('overview')
                requestAnimationFrame(() => {
                  const health = rootRef.current?.querySelector('.fade-health')
                  health?.focus({ preventScroll: true })
                  health?.scrollIntoView({ block: 'nearest' })
                })
              },
              title: '查看写前检查',
            }, h('i', { className: 'fade-dot' }), healthTotal ? `${healthTotal} 项待查` : '通过')
            : null) : null,
        ready ? h('div', { className: 'fade-nav' },
          navTabs.map(([id, label]) => h('button', {
            key: id, type: 'button', className: 'fade-tab', 'aria-pressed': tab === id, 'data-a': tab === id ? '1' : '0',
            onClick: () => { setTab(id); bodyRef.current.scrollTop = 0 },
          }, label)),
          h('button', {
            type: 'button', className: 'fade-cta', onClick: () => setSheet({ type: 'brief' }),
            title: '生成下一章简报',
          }, h(Icon, { name: 'spark', size: 11 }), '写前简报')) : null)

      let body = null
      if (panel.phase === 'loading' && !snapshot) body = h(Loading, { label: '读取记忆…' })
      else if (panel.phase === 'error' && !snapshot) body = h(React.Fragment, null,
        h(ErrorBox, { error: panel.error, onRetry: panel.reload }),
        bookPicked ? h(Btn, { onClick: () => switchBook(null) }, '重新读取工作区书目') : null)
      else if (!snapshot) body = h(Empty, { title: '还没有数据' }, '检查当前工作区是否已 /memo on。')
      else if (snapshot.exists === false) {
        body = h('section', { className: 'fade-card fade-welcome' },
          h(Icon, { name: 'brand', size: 26 }),
          h('h2', null, '从第一章开始积累记忆'),
          h('p', null, '这里会显示当前工作区的书籍。写下一章时，可以查人物、核对原句、生成简报。'),
          h('b', null, mode?.on ? '本会话已开启记忆工具' : '先开启本会话的记忆工具'),
          h('p', null, mode?.controlled ? '由故事总控管理。用 /cue on 开启，用 /cue off 关闭。' : '顶部开关仅影响当前会话。'),
          h('b', null, '完稿后，告诉 AI'),
          h('blockquote', null, '请用 memo_digest 预览本章记忆，等我核对书名、章节和卡片后再保存。'),
          h('p', null, '保存后点右上角刷新。打开侧栏不会自动提交正文。'))
      } else if (tab === 'overview') {
        body = h(Overview, {
          snapshot,
          onPerson: openPerson,
          onSearch: goSearch,
          onSource: () => { setTab('provenance'); setProvenanceView('source') },
          onProvenance: () => { setTab('provenance'); setProvenanceView('timeline') },
          onBrief: () => setSheet({ type: 'brief' }),
          onSeries: () => setSheet({ type: 'companions' }),
          onHealthAction: healthAction,
          onImpact: openImpact,
          onCurve: () => setSheet({ type: 'curve' }),
        })
      } else if (tab === 'memory') {
        body = h(MemoryPane, {
          snapshot, cards, total: totalCards, hasMore, onMore: loadMore, loadingMore: page?.busy, moreError: page?.error,
          hardOnly, onClearHard: () => setHardOnly(false),
          filtering: query.trim() !== debounced || filtered.phase === 'loading',
          filterError: filtered.error, retry: filtered.reload, people: list?.people ?? [],
          query, onQuery: setQuery, searchRef, onSearchFocus: () => {},
          pinnedOnly, onPinned: setPinnedOnly, fadedOnly, onFaded: setFadedOnly,
          view: memoryView, onView: setMemoryView, onCard: (card) => setSheet({ type: 'card', card }),
          onPerson: openPerson, chapterFilter, onClearChapter: () => setChapterFilter(null),
        })
      } else {
        body = h(ProvenancePane, {
          view: provenanceView, onView: setProvenanceView,
          timeline: timeline.data, timelineData: timeline, timelineFilter,
          onTimelineFilter: value => { setTimelineFilter(value); setCursor(0) },
          onTimelineEntry: showChapter, onPage: setCursor,
          onImpact: openImpact,
          onReceipt: artifactId => {
            setArtifactInput(artifactId)
            setArtifactRequest({ book, artifactId, verify: false })
            setProvenanceView('receipt')
          },
          sourceIndex: sourceIndex.data, indexState: sourceIndex, sourceChapter,
          onLoadSource: loadSource,
          sourceQuery, onSourceQuery: (value) => { setSourceQuery(value); setSourceRequest(null) },
          sourceResult: source.error ? { ok: false, message: source.error } : source.data,
          sourceBusy: source.phase === 'loading',
          artifactInput, onArtifactInput: (value) => { setArtifactInput(value); setArtifactRequest(null) },
          artifactResult: artifact.error ? { found: false, message: artifact.error } : artifact.data,
          artifactBusy: artifact.phase === 'loading', onArtifact: loadArtifact,
        })
      }

      const renderSheet = item => {
        const common = { remote, sessionId, book, onClose: closeSheets }
        const openCard = card => push({ type: 'card', card })
        const cardProps = {
          sourceChapters: snapshot.overview?.source?.list ?? [],
          onLocate: card => openSource(card.chapter, card.quote || ''),
          onEntity: openPerson, onClose: closeSheets,
        }
        switch (item.type) {
          case 'impact': return h(ImpactSheet, {
            ...common, snapshot, item,
            onSource: row => push({ type: 'source', chapter: row.chapter, query: row.term, sha256: row.sha256 }),
            onCard: cardId => push({ type: 'lookup', cardId, revision: snapshot.revision }),
          })
          case 'brief': return h(BriefSheet, {
            ...common, chapter: item.chapter ?? snapshot.chapter, people: snapshot.people ?? [],
            policy: snapshot.briefPolicy ?? 'v1',
            onSources: (ids, revision) => push({ type: 'sources', ids, revision }),
          })
          case 'curve': return h(CurveSheet, {
            ...common, chapter: snapshot.chapter, scheme, onOpenChapter: showChapter,
            onOpenCard: cardId => push({ type: 'lookup', cardId }),
          })
          case 'card': return h(CardSheet, { ...cardProps, card: item.card })
          case 'lookup':
          case 'sources': return h(RelatedCards, {
            ...common, item, cardProps, onCard: openCard, revision: item.revision ?? snapshot.revision,
          })
          case 'character': return h(CharacterSheet, { ...common, name: item.name, onCard: openCard })
          case 'source': return h(SourceSheet, { ...common, chapter: item.chapter, query: item.query, sha256: item.sha256 })
          case 'companions': return h(CompanionsSheet, { companions: snapshot.companions, onClose: closeSheets })
          case 'warnings': return h(Sheet, { title: '记忆提示', onClose: closeSheets },
            snapshot.warnings.map((text, i) => h('div', { key: i, className: 'fade-card' }, text)))
          case 'thread': return h(Sheet, { title: '待处理线索', subtitle: '按来源章核对，最多展示 20 条', onClose: closeSheets },
            (item.action.items ?? [item.action]).map(thread => h('section', { key: thread.id ?? thread.threadId, className: 'fade-card' },
              h('div', { className: 'fade-sub' }, `第 ${thread.chapter} 章埋下`, thread.dueChapter ? ` · 约定第 ${thread.dueChapter} 章前处理` : ''),
              h('p', null, thread.text),
              h(Btn, { onClick: () => showChapter(thread.chapter) }, '查看章节卡'))))
          case 'help': return h(Sheet, { title: item.action.label, subtitle: `第 ${item.action.chapter} 章`, onClose: closeSheets },
            h('div', { className: 'fade-card' },
              h('b', null, `《${snapshot.title || book}》第 ${item.action.chapter} 章`),
              h('p', null, item.action.kind === 'source'
                ? '先核对当前章稿与记忆版本，再让 AI 用 memo_ingest 补存原文。补存不会重新提取记忆。'
                : '请让 AI 用 memo_digest 预览该章，确认书名、章节和事件卡后再保存。'),
              h('div', { className: 'fade-sub' }, '本面板只读。保存完成后请刷新查看。')))
          default: return null
        }
      }
      const layers = ready && sheet ? [...history, sheet] : []
      const warnings = snapshot?.warnings ?? []
      return h('div', {
        className: 'fade-root', ref: rootRef, onKeyDown: onShortcut, 'data-scheme': scheme,
      },
      h(Styles),
      h('div', { className: 'fade-content', inert: layers.length > 0 },
        header,
        h('div', { className: 'fade-body', ref: bodyRef }, body),
        h('div', { className: 'fade-foot' },
          h('span', { role: 'status' }, snapshot?.revision != null
            ? `记忆 v${snapshot.revision} · 快照 ${clock(snapshot.generatedAt)}`
            : panel.phase === 'loading' ? '读取中…' : snapshot ? '暂无记忆' : '未加载'),
          warnings.length ? h('button', { className: 'fade-link', type: 'button', onClick: () => setSheet({ type: 'warnings' }) }, `${warnings.length} 条提示`) : null,
          h('span', null, '正文只读'))),
      layers.map((item, index) => {
        const active = index === history.length
        return h('div', { key: index, hidden: !active },
          h(SheetNav.Provider, { value: { active, back: index ? back : null } }, renderSheet(item)))
      }))
    }

    function RelatedCards({ remote, sessionId, book, item, revision, cardProps, onCard, onClose }) {
      const call = React.useCallback(async () => {
        const options = item.cardId ? { cardId: item.cardId } : { cardIds: item.ids }
        const result = unwrap(await remote.panel(sessionId, { book, ...options }))
        if (result.revision !== revision) throw new Error('记忆已变化，请关闭详情并刷新。')
        const requested = new Set(item.ids ?? [item.cardId])
        return result.cards.filter(card => requested.has(card.id))
      }, [remote, sessionId, book, item, revision])
      const result = useRemoteCall(call)
      const cards = result.data ?? []
      if (item.cardId && cards[0]?.id === item.cardId) return h(CardSheet, { ...cardProps, card: cards[0] })
      return h(Sheet, { title: item.cardId ? '记忆卡' : '简报引用的记忆卡', onClose },
        result.error ? h(ErrorBox, { error: result.error, onRetry: result.reload })
          : !result.data ? h(Loading, { label: '读取记忆卡…' })
          : !cards.length || item.cardId ? h(Empty, { title: '当前记忆中没有这张卡' }, '卡片可能已被改稿替换、归档或遗忘。')
          : cards.map(card => h(CardItem, { key: card.id, card, onOpen: onCard })))
    }

    /* ════════════════════════════════════════════════════════════════════════
     * 9. Sheets
     * ════════════════════════════════════════════════════════════════════════ */
    function copyText(text) {
      const value = String(text ?? '')
      try {
        if (navigator?.clipboard?.writeText) return navigator.clipboard.writeText(value)
      } catch { /* fall through */ }
      try {
        const area = document.createElement('textarea')
        area.value = value
        area.style.cssText = 'position:fixed;left:-9999px;top:0'
        document.body.appendChild(area)
        area.select()
        let copied
        try { copied = document.execCommand('copy') } finally { area.remove() }
        if (!copied) throw new Error('复制失败')
        return Promise.resolve()
      } catch {
        return Promise.reject(new Error('复制失败'))
      }
    }

    function downloadText(filename, text) {
      try {
        const blob = new Blob([String(text ?? '')], { type: 'text/markdown;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = filename
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch (error) {
        console.error('[novel-fade] 导出失败', error)
      }
    }

    function parseBriefSections(markdown) {
      const text = String(markdown ?? '')
      const sections = []
      let current = null
      for (const line of text.split('\n')) {
        if (line.startsWith('## ')) {
          current = { title: line.slice(3).trim(), body: [] }
          sections.push(current)
        } else if (current && line.trim()) {
          current.body.push(line)
        }
      }
      return sections.map((section) => ({ title: section.title, body: section.body.join('\n') }))
    }

    function briefWarning(blocker) {
      switch (blocker.code) {
        case 'state-stale': return '人物或世界状态已过期，先核对最近一次改稿。'
        case 'canon-truncated': return `设定只列入 ${blocker.shown}/${blocker.total} 条，请核对账本。`
        case 'obligations-truncated': return `承诺与义务只列入 ${blocker.shown}/${blocker.total} 条，请核对账本。`
        case 'related-l0-over-12': return `关联硬契约有 ${blocker.count} 张，超过展示上限。请先按人物回查。`
        case 'protected-over-budget': return '关键设定和硬契约篇幅过长，建议切换交接模式。'
        case 'rules-incomplete': return '写作约束未能完整列入，请增加预算或单独核对。'
        case 'budget-below-required': return `当前为缩略预览，请将预算恢复到 ${blocker.required} 字再核对。`
        case 'over-budget': return `简报超过预算 ${blocker.chars - blocker.budget} 字，请核对不可裁剪项。`
        default: return `请核对简报提示（${blocker.code}）`
      }
    }

    function BriefSheet({ remote, sessionId, book, chapter, people, policy, onSources, onClose }) {
      const [target, setTarget] = React.useState(Math.max(1, Number(chapter) || 1))
      const [mode, setMode] = React.useState('chapter')
      const [version, setVersion] = React.useState(policy)
      const [budget, setBudget] = React.useState(1400)
      const [cast, setCast] = React.useState([])
      const [location, setLocation] = React.useState('')
      const [propsText, setPropsText] = React.useState('')
      const [state, setState] = React.useState({ phase: 'loading', data: null, error: null })
      const [openIds, setOpenIds] = React.useState(() => new Set(['hard', 'threads', 'state']))
      const [notice, setNotice] = React.useState('')
      const requestSeq = React.useRef(0)

      React.useEffect(() => {
        const next = Number(chapter)
        if (Number.isInteger(next) && next > 0) setTarget(next)
      }, [chapter])

      const castKey = cast.join('|')
      const load = React.useCallback(async () => {
        if (!remote || !sessionId) return
        const mine = ++requestSeq.current
        setState({ phase: 'loading', data: null, error: null })
        try {
          const options = {
            book, chapter: target, mode, budget, briefVersion: version,
            scene: {
              entities: cast,
              location: location.trim(),
              props: parseNames(propsText),
            },
          }
          const value = unwrap(await remote.brief(sessionId, options))
          if (mine !== requestSeq.current) return
          setState({ phase: 'ready', data: value, error: null })
        } catch (error) {
          if (mine !== requestSeq.current) return
          setState({ phase: 'error', data: null, error: String(error?.message ?? error) })
        }
      // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [remote, sessionId, book, target, mode, budget, version, castKey, location, propsText])

      React.useEffect(() => {
        setState({ phase: 'loading', data: null, error: null })
        const id = setTimeout(load, 240)
        return () => {
          clearTimeout(id)
          requestSeq.current += 1
        }
      }, [load])

      const data = state.data
      const standard = mode === 'handoff' ? 2200 : 1400
      const limit = version === 'v2' ? standard : standard + 400
      const sections = parseBriefSections(data?.markdown)
      const byTitle = new Map(sections.map((section) => [section.title, section]))
      const breakdown = (data?.breakdown ?? []).filter((section) => section.included)
      const budgetValue = Math.min(budget, limit)
      const setPreset = (value) => {
        if (value === 2200) setMode('handoff')
        setBudget(value)
      }
      const toggleCast = (name) => {
        setCast((prev) => prev.includes(name) ? prev.filter((item) => item !== name) : prev.concat(name))
      }
      const toggleSection = (id) => {
        setOpenIds((prev) => {
          const next = new Set(prev)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }
      const copy = async () => {
        try {
          await copyText(data?.markdown ?? '')
          setNotice('已复制到剪贴板')
          setTimeout(() => setNotice(''), 1800)
        } catch {
          setNotice('复制失败，请换浏览器重试')
        }
      }

      return h(Sheet, {
        title: '写前简报',
        subtitle: `第 ${target} 章 · ${version} 只读预览`,
        onClose,
        footer: h(React.Fragment, null,
          h('div', { className: 'fade-sheet-note' },
            data?.ready === false ? '存在待核对项，仅供预览。' : '预览不会改动记忆。',
            notice ? h('div', { style: { color: 'var(--fade-ok)', marginTop: 2 } }, notice) : null),
          h(Btn, { disabled: !data?.markdown, onClick: () => downloadText(`第${target}章-褪色简报.md`, data?.markdown ?? '') }, '导出 .md'),
          h(Btn, { primary: true, onClick: copy, disabled: !data?.markdown }, '复制简报')),
      },
      h('div', { className: 'fade-field fade-target' },
        h('span', { className: 'fade-flabel' }, '目标章'),
        h('div', { className: 'fade-stepper' },
          h('button', { type: 'button', onClick: () => setTarget((value) => Math.max(1, value - 1)), 'aria-label': '上一章' }, '−'),
          h('b', null, `第 ${target} 章`),
          h('button', { type: 'button', onClick: () => setTarget((value) => Math.min(9999, value + 1)), 'aria-label': '下一章' }, '＋')),
        h('span', { className: 'fade-flabel' }, '模式'),
        h('div', { className: 'fade-preset' },
          h('button', { type: 'button', 'data-a': mode === 'chapter' ? '1' : '0', onClick: () => { setMode('chapter'); setBudget(1400) } }, '本章'),
          h('button', { type: 'button', 'data-a': mode === 'handoff' ? '1' : '0', onClick: () => { setMode('handoff'); setBudget(2200) } }, '交接'))),
      h('div', { className: 'fade-field' },
        h('span', { className: 'fade-flabel' }, '版本'),
        h('div', { className: 'fade-preset' },
          [['v2', '写前核对 v2'], ['v1', '自由预算 v1']].map(([key, label]) => h('button', {
            key, type: 'button', 'data-a': version === key ? '1' : '0', 'aria-pressed': version === key,
            title: policy === key ? '本书默认版本' : '仅切换本次预览',
            onClick: () => { setVersion(key); setBudget(standard) },
          }, label)))),
      h('div', { className: 'fade-field' },
        h('span', { className: 'fade-flabel' }, '预算'),
        h('div', { className: 'fade-preset' },
          [1000, 1400, 2200].map((value) => h('button', {
            key: value, type: 'button', 'data-a': budget === value ? '1' : '0',
            onClick: () => setPreset(value),
          }, String(value))))),
      h('div', { className: 'fade-field' },
        h('span', { className: 'fade-flabel' }, '细调'),
        h('div', { className: 'fade-range' },
          h('input', {
            type: 'range', min: 300, max: limit, step: 100, value: budgetValue,
            onChange: (event) => setBudget(Number(event.target.value)),
            'aria-label': '简报预算',
          })),
        h('span', { className: 'fade-range-num' }, `${budgetValue} 字`)),
      h('div', { className: 'fade-field', style: { alignItems: 'flex-start' } },
        h('span', { className: 'fade-flabel', style: { marginTop: 4 } }, '在场'),
        h('div', { className: 'fade-cast' },
          people.slice(0, 8).map((person) => h('button', {
            key: person.id, type: 'button', 'data-a': cast.includes(person.name) ? '1' : '0',
            onClick: () => toggleCast(person.name),
          }, person.name)),
          h('span', { className: 'fade-sub', style: { alignSelf: 'center' } }, '不选则不收窄'))),
      h('div', { className: 'fade-field' },
        h('span', { className: 'fade-flabel' }, '地点'),
        h('input', {
          className: 'fade-input', 'aria-label': '地点', value: location, placeholder: '例如临江客栈',
          onChange: (event) => setLocation(event.target.value),
        })),
      h('div', { className: 'fade-field' },
        h('span', { className: 'fade-flabel' }, '道具'),
        h('input', {
          className: 'fade-input', 'aria-label': '道具', value: propsText, placeholder: '钥匙、铁护腕（用顿号分隔）',
          onChange: (event) => setPropsText(event.target.value),
        })),
      state.phase === 'error' ? h(ErrorBox, { error: state.error, onRetry: load }) : null,
      state.phase === 'loading' && !data ? h(Loading, { label: '生成简报…' }) : null,
      data
        ? h(React.Fragment, null,
          h('div', { className: 'fade-sum' },
            h('span', null,
              h('b', null, `${breakdown.length} 段`), ` · ${fmt(data.chars)} 字 · 预算 ${fmt(data.budget)}`,
              data.budgetLimit && data.budgetLimit !== data.budget ? `（上限 ${data.budgetLimit}）` : ''),
            data.sources?.l0Total ? h('span', { className: data.sources.l0Omitted ? '' : 'ok' },
              `硬契约已列入 ${data.sources.l0Included}/${data.sources.l0Total} 张`) : null),
          data.ready === false
            ? h('div', { className: 'fade-card', role: 'status' },
              h('b', { style: { color: 'var(--fade-warn)' } }, '续写前请核对'),
              data.blockers.map(item => h('div', { className: 'fade-sub', key: item.code }, briefWarning(item))))
            : data.ready === true ? h('div', { className: 'fade-sub' }, '简报检查通过。请按需核对原句。') : null,
          data.overBudget && data.ready == null
            ? h('div', { className: 'fade-stale' }, h(Icon, { name: 'alert', size: 13 }), h('span', null, `超出预算 ${fmt(data.chars - data.budget)} 字；硬契约段不会被裁，只能裁后面的段。`))
            : null,
          data.sources?.partial
            ? h('div', { className: 'fade-sub' }, '有段落被裁剪；来源只统计实际进入正文的卡。')
            : null,
          data.sources?.cardIds?.length
            ? h(Btn, { onClick: () => onSources(data.sources.cardIds, data.revision) }, `核对简报引用的 ${data.sources.cardIds.length} 张卡`) : null,
          breakdown.map((section) => {
            const body = byTitle.get(section.title)
            const open = openIds.has(section.id)
            return h('div', { key: section.id, className: 'fade-srow' },
              h('button', {
                type: 'button', style: { border: 0, background: 'transparent', padding: 0, width: '100%', cursor: 'pointer', color: 'inherit' },
                'aria-expanded': open, onClick: () => toggleSection(section.id),
              },
              h('div', { className: 'fade-srow-h' },
                h('b', null, section.title),
                section.clipped ? h('span', { className: 'clip' }, section.omitted ? `裁 ${section.omitted} 张` : '已裁') : null,
                h('span', { className: 'count' }, `${section.chars} 字`)),
              h('div', { className: `fade-srow-bar ${section.clipped ? 'warn' : ''}` },
                h('i', { style: { width: `${Math.min(100, section.budget ? (section.chars / section.budget) * 100 : 30)}%` } }))),
              open && body
                ? h('div', { className: 'fade-srow-body' }, body.body)
                : null)
          }),
          data.sources
            ? h('div', { className: 'fade-sub', style: { marginTop: 2 } },
              `涉及 ${data.sources.chapters?.length ?? 0} 章 · ${data.sources.threadIds?.length ?? 0} 条线索`)
            : null)
        : null)
    }

    function CardSheet({ card, sourceChapters, onLocate, onEntity, onClose }) {
      const cached = Array.isArray(sourceChapters) && sourceChapters.includes(card.chapter)
      return h(Sheet, {
        title: '记忆卡',
        subtitle: `第 ${card.chapter} 章 · ${card.layer}`,
        onClose,
        footer: h(React.Fragment, null,
          h('div', { className: 'fade-sheet-note' }, '面板只读；钉住/遗忘请让 agent 调 memo_pin / memo_forget。'),
          h(Btn, { primary: true, onClick: () => onLocate(card) }, card.quote ? '回查原句' : '查看章首')),
      },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
        h(Tag, { tone: card.permission === 'precise' ? 'ok' : card.permission === 'recall' ? 'warn' : '' }, card.permissionLabel),
        card.pinned ? h('span', { className: 'fade-pin' }, h(Icon, { name: 'pin', size: 11 }), '作者钉住') : null),
      h('div', { style: { fontSize: 16, fontWeight: 650, lineHeight: 1.4 } }, card.topic),
      card.gist ? h('div', { style: { fontSize: 12, lineHeight: 1.7, color: 'var(--fade-text)' } }, card.gist) : null,
      card.gist === '' && card.permission !== 'precise' && card.permission !== 'recall'
        ? h('div', { className: 'fade-sub' }, '这张卡已经褪色：只保留主题与情绪，不补细节。')
        : null,
      card.quote ? h('div', { className: 'fade-quote', style: { borderLeft: '2px solid var(--fade-line-2)', paddingLeft: 9, color: 'var(--fade-muted)', fontSize: 11, lineHeight: 1.7 } }, `锚句「${card.quote}」`) : null,
      h('dl', { className: 'fade-artifact-row', style: { marginTop: 4 } },
        h('dt', null, '三维'), h('dd', { className: 'fade-num' }, `熟 ${card.familiarity} · 可及 ${card.accessibility} · 保真 ${card.fidelity}`),
        card.entityNames?.length ? h('dt', null, '人物') : null,
        card.entityNames?.length ? h('dd', null, card.entityNames.map((name) => h('button', {
          key: name, type: 'button', className: 'fade-link', style: { marginRight: 8, marginTop: 0 }, onClick: () => onEntity?.(name),
        }, name))) : null,
        card.placeName ? h('dt', null, '地点') : null,
        card.placeName ? h('dd', null, card.placeName) : null,
        card.pinnedReason ? h('dt', null, '钉住原因') : null,
        card.pinnedReason ? h('dd', null, card.pinnedReason) : null),
      h('div', { className: 'fade-sub' }, cached ? '这一章原文已存；定位时会校验 sha。' : '当前列表中没有这章原文。可尝试读取，缺失时用 memo_ingest 补存。'))
    }

    function CurveChart({ data, mode = 'A', scheme = 'dark', onSelect = null }) {
      const lineColor = (line) => scheme === 'light'
        ? (line.colorLight ?? line.color ?? 'var(--fade-brand)')
        : (line.color ?? 'var(--fade-brand)')
      const [activeKey, setActiveKey] = React.useState(null)
      const pointRefs = React.useRef(new Map())
      const W = 360
      const H = 210
      const ML = 30
      const MR = 22
      const MT = 14
      const MB = 24
      const plotW = W - ML - MR
      const plotH = H - MT - MB
      const from = data?.meta?.window?.from ?? 1
      const to = data?.meta?.window?.to ?? 1
      const x = (chapter) => ML + ((chapter - from) / Math.max(1, to - from)) * plotW
      const y = (value) => MT + (1 - Math.max(0, Math.min(1, Number(value) || 0))) * plotH
      const showA = mode !== 'R'
      const showR = mode !== 'A'
      const grid = showA ? [0, 0.15, 0.5, 1] : [0, 0.5, 1]
      const markers = (data?.markers ?? []).filter((marker) => Number.isInteger(marker.chapter))
      const allPoints = []
      for (const line of data?.lines ?? []) {
        for (const [index, point] of line.points.entries()) {
          allPoints.push({ key: `${line.id}:${point.chapter}`, line, point, index })
        }
      }
      const movePoint = (entry, delta) => {
        const points = entry.line.points
        const next = Math.max(0, Math.min(points.length - 1, entry.index + delta))
        const target = points[next]
        if (!target) return
        setActiveKey(`${entry.line.id}:${target.chapter}`)
        pointRefs.current.get(`${entry.line.id}:${target.chapter}`)?.focus?.()
        onSelect?.(target.chapter)
      }
      const parts = []
      for (const value of grid) {
        parts.push(h('line', {
          key: `g${value}`, x1: ML, y1: y(value), x2: W - MR, y2: y(value),
          stroke: value === 0.15 ? 'var(--fade-danger)' : 'var(--fade-line)',
          strokeOpacity: value === 0.15 ? .55 : .7,
          strokeDasharray: value === 0.15 ? '3 4' : undefined,
        }))
        parts.push(h('text', {
          key: `gl${value}`, x: ML - 5, y: y(value) + 3, fill: value === 0.15 ? 'var(--fade-danger)' : 'var(--fade-faint)',
          fontSize: 8, fontFamily: 'var(--fade-mono)', textAnchor: 'end',
        }, value === 0.15 ? 'A .15' : value))
      }
      for (const chapter of [...new Set([from, Math.round((from + to) / 2), to])]) {
        parts.push(h('text', {
          key: `x${chapter}`, x: x(chapter), y: H - 6, fill: 'var(--fade-faint)',
          fontSize: 8, fontFamily: 'var(--fade-mono)', textAnchor: 'middle',
        }, chapter))
      }
      for (const marker of markers.slice(0, 120)) {
        parts.push(h('line', {
          key: `m${marker.id}`, x1: x(marker.chapter), y1: MT, x2: x(marker.chapter), y2: MT + plotH,
          stroke: marker.type === 'validTo' ? 'var(--fade-warn)' : 'var(--fade-line-2)',
          strokeOpacity: marker.type === 'validTo' ? .45 : .35,
          strokeDasharray: '2 4',
        }))
      }
      parts.push(h('line', {
        key: 'current-chapter',
        x1: x(data?.meta?.chapter ?? to), y1: MT, x2: x(data?.meta?.chapter ?? to), y2: MT + plotH,
        stroke: 'var(--fade-text)', strokeOpacity: .24, strokeDasharray: '2 4',
      }))
      for (const line of data?.lines ?? []) {
        const stroke = lineColor(line)
        const segments = line.segments?.length
          ? line.segments
          : [{ fromChapter: line.points[0]?.chapter, toChapter: line.points.at(-1)?.chapter }]
        for (const [segmentIndex, segment] of segments.entries()) {
          const points = line.points.filter((point) => point.chapter >= segment.fromChapter && point.chapter <= segment.toChapter)
          if (points.length < 2) continue
          const d = (key) => points.map((point, index) => `${index ? 'L' : 'M'}${x(point.chapter).toFixed(1)},${y(point[key]).toFixed(1)}`).join(' ')
          if (showR) parts.push(h('path', {
            key: `r${line.id}:${segmentIndex}`,
            d: d('R'), fill: 'none', stroke, strokeWidth: 1, strokeOpacity: .32,
            strokeDasharray: '2 4', strokeLinecap: 'round',
          }))
          if (showA) parts.push(h('path', {
            key: `a${line.id}:${segmentIndex}`,
            d: d('A'), fill: 'none', stroke, strokeWidth: 1.8,
            strokeDasharray: line.dash || undefined, strokeLinecap: 'round', strokeLinejoin: 'round',
          }))
        }
        if (line.points.length === 1) {
          const only = line.points[0]
          const value = mode === 'R' ? only.R : only.A
          parts.push(h('circle', {
            key: `single${line.id}`, cx: x(only.chapter), cy: y(value), r: 3.2,
            fill: stroke, stroke: 'var(--fade-bg)', strokeWidth: 1.2,
          }))
        }
      }
      const active = allPoints.some((entry) => entry.key === activeKey)
        ? activeKey
        : (allPoints[0]?.key ?? null)
      for (const entry of allPoints) {
        const { key, line, point, index } = entry
        const stroke = lineColor(line)
        const isActive = key === active
        const value = mode === 'R' ? point.R : point.A
        parts.push(h('circle', {
          key: `dot${key}`, cx: x(point.chapter), cy: y(value), r: 2.1, fill: stroke,
          stroke: 'var(--fade-bg)', strokeWidth: 0.8, pointerEvents: 'none',
        }))
        parts.push(h('circle', {
          key: `pt${key}`,
          ref: (element) => {
            if (element) pointRefs.current.set(key, element)
            else pointRefs.current.delete(key)
          },
          cx: x(point.chapter), cy: y(value), r: 9, fill: 'transparent',
          role: 'button', tabIndex: isActive ? 0 : -1,
          'aria-label': `第 ${point.chapter} 章，${line.label ?? line.layer ?? '曲线'}，可用度 ${Number(point.A).toFixed(3)}，留存 ${Number(point.R).toFixed(3)}，纳入 ${point.eligibleCount} 张`,
          onFocus: () => setActiveKey(key),
          onClick: () => { setActiveKey(key); onSelect?.(point.chapter) },
          onKeyDown: (event) => {
            if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
              event.preventDefault(); movePoint(entry, 1)
            } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
              event.preventDefault(); movePoint(entry, -1)
            } else if (event.key === 'Home') {
              event.preventDefault(); movePoint(entry, -index)
            } else if (event.key === 'End') {
              event.preventDefault(); movePoint(entry, line.points.length - 1 - index)
            } else if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault(); setActiveKey(key); onSelect?.(point.chapter)
            }
          },
        }, h('title', null, `第 ${point.chapter} 章 · A ${Number(point.A).toFixed(3)} · R ${Number(point.R).toFixed(3)}`)))
      }
      return h('svg', {
        viewBox: `0 0 ${W} ${H}`, role: 'img',
        'aria-label': `记忆衰退曲线，第 ${from} 到 ${to} 章，${mode === 'both' ? '留存与激活' : mode === 'R' ? '留存率' : '激活度'}${showA ? '，单卡沉没线 0.15' : ''}`,
      }, parts)
    }

    function CurveSheet({ remote, sessionId, book, chapter, scheme, onOpenChapter, onOpenCard, onClose }) {
      const [series, setSeries] = React.useState('cards')
      const [mode, setMode] = React.useState('A')
      const [win, setWin] = React.useState('50')
      const [layerFilter, setLayerFilter] = React.useState([])
      const [selectedChapter, setSelectedChapter] = React.useState(null)
      const [state, setState] = React.useState({ phase: 'loading', data: null, error: null })
      const seq = React.useRef(0)
      const layersKey = layerFilter.join('|')
      const load = React.useCallback(async () => {
        if (!remote || !sessionId) return
        const mine = ++seq.current
        setState({ phase: 'loading', data: null, error: null })
        try {
          const value = unwrap(await remote.curve(sessionId, {
            book, chapter, curveVersion: 2, series, mode, window: win,
            layers: layerFilter.length ? layerFilter : undefined, pointBudget: 48,
          }))
          if (mine !== seq.current) return
          setState({ phase: 'ready', data: value, error: null })
        } catch (error) {
          if (mine !== seq.current) return
          setState({ phase: 'error', data: null, error: String(error?.message ?? error) })
        }
      // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [remote, sessionId, book, chapter, series, mode, win, layersKey])
      React.useEffect(() => {
        const id = setTimeout(load, 160)
        return () => { clearTimeout(id); seq.current += 1 }
      }, [load])
      const toggleLayer = (layer) => setLayerFilter((prev) => prev.includes(layer) ? prev.filter((item) => item !== layer) : prev.concat(layer))
      const data = state.data
      const currentPoints = (data?.lines ?? []).map((line) => line.points.find((point) => point.chapter === data.meta.chapter)).filter(Boolean)
      const eligible = currentPoints.reduce((sum, point) => sum + (point.eligibleCount ?? 0), 0)
      const sunk = currentPoints.reduce((sum, point) => sum + (point.stageCounts?.sunk ?? 0), 0)
      const usedBytes = data?.meta?.budget?.usedBytes
      const budgetText = Number.isFinite(usedBytes)
        ? `主库 ${(usedBytes / (1024 * 1024)).toFixed(2)} / 3.00 MiB`
        : '主库容量未知'
      return h(Sheet, {
        wide: true, title: '记忆衰退曲线', subtitle: `第 ${data?.meta?.chapter ?? chapter} 章 · 只读 · v4 模型`, onClose,
      },
      h('div', { className: 'fade-cfilters' },
        [['cards', '卡片'], ['people', '人物'], ['chapters', '全书']].map(([id, label]) => h('button', {
          key: id, type: 'button', className: 'fade-cfilter', 'data-a': series === id ? '1' : '0',
          'aria-pressed': series === id, onClick: () => setSeries(id),
        }, label)),
        h('span', { style: { width: 4 } }),
        ['L0', 'L1', 'L2', 'L3'].map((layer) => h('button', {
          key: layer, type: 'button', className: 'fade-cfilter', 'data-a': layerFilter.includes(layer) ? '1' : '0',
          'aria-pressed': layerFilter.includes(layer), onClick: () => toggleLayer(layer),
        }, layer)),
        h('span', { style: { width: 4 } }),
        [['50', '近50'], ['100', '近100'], ['all', '全部']].map(([id, label]) => h('button', {
          key: id, type: 'button', className: 'fade-cfilter', 'data-a': win === id ? '1' : '0',
          'aria-pressed': win === id, onClick: () => setWin(id),
        }, label))),
      h('div', { className: 'fade-cseg', style: { marginTop: 7, width: 'fit-content' } },
        [['A', 'A 激活'], ['R', 'R 留存'], ['both', 'A + R']].map(([id, label]) => h('button', {
          key: id, type: 'button', 'data-a': mode === id ? '1' : '0',
          'aria-pressed': mode === id, onClick: () => setMode(id),
        }, label))),
      state.phase === 'loading' ? h(Loading, { label: '计算衰退曲线…' })
        : state.phase === 'error' ? h(ErrorBox, { error: state.error, onRetry: load })
          : !data || data.exists === false || !(data.lines ?? []).some((line) => line.points.length)
            ? h('div', { className: 'fade-curve-empty' }, '还没有可计算的卡片；先完成一章 memo_digest。')
            : h(React.Fragment, null,
              h('div', { className: 'fade-curve-hero', style: { marginTop: 9 } },
                h(CurveChart, { data, mode, scheme, onSelect: setSelectedChapter }),
                h('div', { className: 'fade-curve-note' }, `按当前记忆状态推算，不是逐章历史实测 · ${series === 'people' ? `关联 ${eligible} 次` : `纳入 ${eligible} 张`} · ${series === 'people' ? `沉没关联 ${sunk} 次` : `沉没 ${sunk} 张`} · 窗口第 ${data.meta.window.from}–${data.meta.window.to} 章 · ${budgetText}`)),
              h('div', { className: 'fade-clegend' },
                (data.legend ?? []).map((item) => {
                  const color = scheme === 'light' ? (item.colorLight ?? item.color) : item.color
                  return h('span', { key: item.id, style: { color } },
                    h('i', { style: { background: color } }), item.label)
                }),
                mode !== 'R' ? h('span', { style: { color: 'var(--fade-danger)' } },
                  h('i', { style: { background: 'var(--fade-danger)' } }), '沉没线 A .15') : null),
              h('div', { className: 'fade-sec' }, h('h3', null, '数值读数'), h('span', null, selectedChapter ? `已选第 ${selectedChapter} 章` : '点图表或按 Enter')),
              h('label', { className: 'fade-curve-note', style: { display: 'flex', alignItems: 'center', gap: 7 } },
                '章节读数',
                h('select', {
                  className: 'fade-select', value: selectedChapter ?? data.meta.chapter,
                  'aria-label': '选择曲线章节读数',
                  onChange: (event) => setSelectedChapter(Number(event.target.value)),
                }, [...new Set((data.lines ?? []).flatMap((line) => line.points.map((point) => point.chapter)))]
                  .sort((a, b) => a - b)
                  .map((chapter) => h('option', { key: chapter, value: chapter }, `第 ${chapter} 章`)))),
              h('div', { className: 'fade-marker-list' },
                (data.lines ?? []).map((line) => {
                  const target = selectedChapter ?? data.meta.chapter
                  const point = line.points.find((item) => item.chapter === target)
                    ?? (selectedChapter == null ? line.points.at(-1) : null)
                  if (!point) return null
                  return h('button', {
                    key: `read${line.id}`, type: 'button', className: 'fade-marker',
                    onClick: () => setSelectedChapter(point.chapter),
                    'aria-label': `${line.label ?? line.layer ?? '曲线'} 第 ${point.chapter} 章，可用度 ${Number(point.A).toFixed(3)}，留存 ${Number(point.R).toFixed(3)}，纳入 ${point.eligibleCount} 张`,
                  },
                  h('b', null, `第 ${point.chapter} 章`),
                  h('span', null, line.label ?? line.layer ?? '曲线'),
                  h('span', { className: 'tag' }, `A ${Number(point.A).toFixed(3)} · R ${Number(point.R).toFixed(3)} · ${point.eligibleCount} 张`))
                })),
              h('div', { className: 'fade-sec' }, h('h3', null, '边界与保护'), h('span', null, `${data.markers?.length ?? 0} 个标记`)),
              selectedChapter && onOpenChapter
                ? h('button', { type: 'button', className: 'fade-link', onClick: () => onOpenChapter(selectedChapter) },
                  `在记忆里看第 ${selectedChapter} 章 →`)
                : null,
              h('div', { className: 'fade-marker-list' },
                (data.markers ?? []).filter((marker) => marker.type !== 'sinkThreshold').slice(0, 10).map((marker) => h('button', {
                  key: marker.id, type: 'button', className: 'fade-marker',
                  onClick: () => {
                    if (marker.cardId && onOpenCard) onOpenCard(marker.cardId, marker.chapter)
                    else if (Number.isInteger(marker.chapter)) setSelectedChapter(marker.chapter)
                  },
                  'aria-label': `${marker.label}${Number.isInteger(marker.chapter) ? `，第 ${marker.chapter} 章` : ''}`,
                },
                h('b', null, Number.isInteger(marker.chapter) ? `第 ${marker.chapter} 章` : '时间未知'),
                h('span', null, marker.label),
                h('span', { className: 'tag' }, marker.layer ?? marker.type))),
                (data.warnings ?? []).map((warning) => h('div', { key: warning.code, className: 'fade-marker' },
                  h('b', null, '提示'), h('span', null, warning.code), h('span', { className: 'tag' }, warning.severity ?? 'info')))),
              h('div', { className: 'fade-curve-note', style: { marginTop: 10 } },
                '曲线为当前记忆的推算结果。点选数据查看对应章节。')))
    }

    function CharacterSheet({ remote, sessionId, book, name, onCard, onClose }) {
      const detail = useCharacter(remote, sessionId, book, name, true)
      const data = detail.data
      return h(Sheet, {
        title: name || '人物记忆',
        subtitle: '只读聚合 · 不是人物档案',
        onClose,
        footer: h('div', { className: 'fade-sheet-note' }, '不生成新事实；没有卡不等于没出场。'),
      },
      detail.phase === 'loading' ? h(Loading, { label: '聚合人物记忆…' }) : null,
      detail.phase === 'error' ? h(ErrorBox, { error: detail.error, onRetry: detail.reload }) : null,
      data && data.found === false ? h(Empty, { title: '记忆里没有这个人物' }, data.message ?? '可以先用 memo_recall 搜一下名字。') : null,
      data && data.found
        ? h(React.Fragment, null,
          h('div', { className: 'fade-card' },
            h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 8 } },
              h('div', { style: { fontSize: 18, fontWeight: 650 } }, data.entity?.name ?? data.name),
              data.entity?.relationship ? h('span', { className: 'fade-sub' }, data.entity.relationship) : null),
            data.entity?.aliases?.length
              ? h('div', { className: 'fade-sub' }, `别名：${data.entity.aliases.join('、')}`)
              : null,
            h('div', { className: 'fade-sub', style: { marginTop: 5 } },
              `出场 ${data.appearances ?? 0} 章 · ${(data.cards ?? []).length} 张卡${data.l0 ? ` · ${data.l0} 张 L0` : ''}`),
            h('div', { className: 'fade-stale', style: { marginTop: 8 } },
              h(Icon, { name: 'alert', size: 13 }),
              h('span', null, data.coverage?.note ?? '当前记忆对这个人物的覆盖不完整。'))),
          h('div', { className: 'fade-sec' }, h('h3', null, '按章记忆'), h('span', null, `${(data.cards ?? []).length} 张`)),
          (data.cards ?? []).length
            ? [...data.cards].reverse().map(card => h(CardItem, { key: card.id, card, onOpen: onCard }))
            : h(Empty, { title: '当前记忆中没有相关卡' }, '这不等于没出场；可以继续写，或补 digest。'))
        : null)
    }

    const IMPACT_GROUPS = { all: '全部', source: '后文', thread: '伏笔', memory: '记忆' }
    const IMPACT_REASON = { direct: '直接引用', indirect: '间接引用', wording: '旧措辞', changed: '改前用词', fact: '同一事实键', keyword: '关键词', legacy: '归属待核' }

    const REVIEW_STATES = { pending: '待处理', later: '稍后处理', unaffected: '确认无影响', fixed: '已修正' }

    function ImpactRow({ row, data, onSource, onCard, onMark, disabled }) {
      const origin = data.old.find(c => c.id === row.oldId) ?? data.retired.find(t => t.id === row.oldId)
      const linked = row.via != null
      const position = row.term ? row.text.indexOf(row.term) : -1
      return h('section', { className: 'fade-card fade-impact-row', 'data-linked': linked ? '1' : '0' },
        h('div', { className: 'fade-impact-line' },
          h('b', null, `第 ${row.chapter} 章`),
          h('span', { className: 'fade-grow' }, row.title),
          h('span', { className: 'fade-impact-tag' }, IMPACT_REASON[row.reason])),
        row.text ? h('p', null, position < 0 ? row.text : h(React.Fragment, null,
          row.text.slice(0, position), h('mark', null, row.term), row.text.slice(position + row.term.length))) : null,
        origin ? h('div', { className: 'fade-sub' },
          `${linked ? '引用' : '对照'} v${data.base} · ${origin.topic || origin.text}`,
          linked ? `（${row.oldId}）` : '',
          row.reason === 'indirect' ? `，经 ${row.via}` : '') : null,
        row.reason === 'fact' ? h('div', { className: 'fade-sub' }, `同一事实键「${row.term}」可能表示情节推进。`) : null,
        row.dueChapter ? h('div', { className: 'fade-sub' }, `约定第 ${row.dueChapter} 章前处理`) : null,
        row.paused ? h('div', { className: 'fade-sub' }, '来源已被替换，写前简报已暂停引用。') : null,
        row.cardId || row.sha256 || row.state !== 'pending' ? h('div', { className: 'fade-tlf' },
          row.cardId ? h(Btn, { onClick: () => onCard(row.cardId) }, '查看记忆卡') : null,
          row.sha256 ? h(Btn, { onClick: () => onSource(row) }, '定位原句') : null,
          row.state !== 'pending' ? h(React.Fragment, null,
            h('span', { className: 'fade-review-state', 'data-state': row.state }, REVIEW_STATES[row.state]),
            h(Btn, { disabled, onClick: () => onMark(row, 'pending') }, '移回待处理')) : null) : null,
        h('div', { className: 'fade-review-actions', role: 'group', 'aria-label': `处理第 ${row.chapter} 章的${row.title}` },
          ['unaffected', 'later', 'fixed'].map(state => h('button', {
            type: 'button', key: state, className: 'fade-btn', disabled: disabled || row.state === state,
            'aria-pressed': row.state === state, 'data-current': row.state === state ? '1' : '0',
            onClick: event => { if (event.detail < 2) onMark(row, state) },
          }, REVIEW_STATES[state]))))
    }

    function ImpactDiff({ data }) {
      const side = (label, cards, clues, current) => h('div', { className: 'fade-impact-side', 'data-new': current },
        h('b', null, label),
        cards.map(card => h('div', { key: card.id },
          h('span', { className: 'fade-sub' }, card.topic, ' · ', card.id),
          h('div', null, card.gist || card.quote),
          card.quote && card.quote !== card.gist ? h('div', { className: 'fade-sub' }, '「', card.quote, '」') : null)),
        clues.map((t, i) => h('div', { key: i }, '伏笔 · ', t.text)),
        !cards.length && !clues.length ? '没有可读记录' : null)
      return h('details', { className: 'fade-impact-diff' },
        h('summary', null, `对照旧版与现版 · v${data.base} → v${data.version}`),
        side('改前', data.old, data.retired, '0'),
        side('现在', data.current, data.planted, '1'))
    }

    function ImpactSheet({ remote, sessionId, book, item, snapshot, onSource, onCard, onClose }) {
      const [request, setRequest] = React.useState({ chapter: item.chapter, baseVersion: item.baseVersion, keyword: '', status: 'pending' })
      const [saved, setSaved] = React.useState(null)
      const [saving, setSaving] = React.useState(false)
      const [saveError, setSaveError] = React.useState('')
      const pending = React.useRef(false)
      const notice = React.useRef(null)
      React.useLayoutEffect(() => {
        if (!saving && (saved || saveError)) notice.current?.focus({ preventScroll: true })
      }, [saved, saveError, saving])
      const [word, setWord] = React.useState('')
      const [group, setGroup] = React.useState('all')
      const [limit, setLimit] = React.useState(8)
      const call = React.useCallback(async () => {
        const value = unwrap(await remote.impact(sessionId, { ...request, book, expectedRevision: snapshot.revision }))
        if (!value.reviews || !value.groups) throw new Error('宿主还没有加载处理进度功能，请重载插件。')
        if (value.book !== book || value.revision !== snapshot.revision || value.chapter !== request.chapter) {
          throw new Error('书稿已变化，请关闭详情并刷新。')
        }
        return value
      }, [remote, sessionId, book, request, snapshot.revision])
      const result = useRemoteCall(call)
      const data = saved?.call === call ? saved.data : result.data
      const coverage = data?.coverage
      const counts = data?.counts
      const total = counts ? counts.source + counts.thread + counts.memory : 0
      const reviews = data?.reviews
      const change = data?.change
      const rows = data?.rows.filter(row => group === 'all' || row.kind === group) ?? []
      const selectGroup = key => {
        if (key === group || pending.current) return
        if (data.page.filter === 'all' && data.groups.all <= data.page.limit) {
          setGroup(key)
          setLimit(8)
        } else choose({}, key)
      }
      const choose = (change, filter = 'all') => {
        if (pending.current) return
        setSaved(null)
        setSaveError('')
        setGroup(filter)
        setLimit(8)
        setRequest({ ...request, offset: 0, filter, ...change })
      }
      const mark = async (row, state, undo = false) => {
        if (pending.current || data.reviewError || saveError || row.state === state) return
        pending.current = true
        setSaving(true)
        try {
          const reply = unwrap(await remote.reviewImpact(sessionId, {
            ...request, book, baseVersion: data.base, expectedRevision: data.revision,
            offset: data.page.offset, reviewId: row.reviewId, expectedStamp: row.stamp, state,
          }))
          if (reply.book !== book || reply.revision !== data.revision || reply.chapter !== data.chapter
            || reply.base !== data.base || reply.change?.reviewId !== row.reviewId || reply.change?.state !== state) {
            throw new Error('处理结果与当前章节不一致，请重新读取。')
          }
          setSaved({ call, data: { ...reply, undone: undo } })
        } catch (error) {
          setSaveError(String(error?.message ?? error))
        } finally {
          pending.current = false
          setSaving(false)
        }
      }
      const chapters = snapshot.rewrites ?? []
      const versions = data?.versions ?? [request.baseVersion]
      const problem = saveError || data?.reviewError
      const footer = data ? h(React.Fragment, null,
        h('span', { className: 'fade-review-foot', tabIndex: -1, ref: notice, role: problem ? 'alert' : 'status' },
          problem || (saving ? '正在保存处理进度…' : change
            ? `${data.undone ? '已撤销 · ' : ''}第 ${change.chapter} 章 · ${change.title} · ${REVIEW_STATES[change.state]}`
            : '仅记录本书核对进度，不会改写正文或恢复简报引用。')),
        problem ? h(Btn, { onClick: () => choose({}, group) }, '重新读取')
          : !saving && change && !data.undone ? h(Btn, { onClick: () => mark(change, change.previous, true) }, '撤销') : null) : null
      return h(Sheet, { title: '改稿影响', subtitle: '正文只读', onClose, wide: true, footer },
        h('fieldset', { className: 'fade-review-controls', disabled: saving, 'aria-busy': saving },
        h('div', { className: 'fade-impact-line' },
          h('select', { className: 'fade-select fade-grow', 'aria-label': '改稿章节', value: request.chapter,
            onChange: e => {
              const next = chapters.find(c => c.chapter === Number(e.target.value))
              setWord('')
              choose({ chapter: next.chapter, baseVersion: next.version - 1, keyword: '', status: 'pending' })
            } },
            !chapters.some(c => c.chapter === request.chapter)
              ? h('option', { value: request.chapter }, `第 ${request.chapter} 章`) : null,
            chapters.map(c => h('option', { key: c.chapter, value: c.chapter }, `第 ${c.chapter} 章 · 现 v${c.version}`))),
          h('select', { className: 'fade-select', 'aria-label': '对照旧版', value: request.baseVersion,
            onChange: e => choose({ baseVersion: Number(e.target.value), status: 'pending' }) },
            versions.map(v => h('option', { key: v, value: v }, `对照 v${v}`)))),
        result.error ? h(ErrorBox, { error: result.error, onRetry: result.reload }) : null,
        !data && !result.error ? h(Loading, { label: '核对记忆和已保存的后文…' }) : null,
        data ? h(React.Fragment, null,
          h('section', { className: 'fade-impact-summary', role: 'status' },
            h('strong', null, `${counts.references} 条引用`, h('span', null, ' · '), `${total - counts.references} 条可能相关`),
            h('div', null, `涉及后文 ${counts.chapters} 章。处理进度按本次对照和检索结果统计。`),
            h(ImpactDiff, { data })),
          data.alsoReferenced.length ? h('div', { className: 'fade-tlf' },
            h('span', { className: 'fade-sub' }, '还有引用指向其他旧版'),
            data.alsoReferenced.map(v => h(Btn, { key: v, onClick: () => choose({ baseVersion: v, status: 'pending' }) }, `查看 v${v}`))) : null,
          data.commonCount ? h('div', { className: 'fade-impact-line' },
            h('span', { className: 'fade-sub fade-grow' }, `「${data.commonTerms.join('」「')}」等高频短语共 ${data.commonCount} 条`),
            h(Btn, { onClick: () => choose({ includeCommon: !request.includeCommon }) },
              request.includeCommon ? '收起高频' : '展开高频')) : null,
          h('div', { className: 'fade-sub' },
            `已查后文原文 ${coverage.checked} 章、记忆卡 ${coverage.cards} 张、线索 ${coverage.threads} 条。`,
            coverage.cachedOnly ? `其中 ${coverage.cachedOnly} 章只有缓存原文。` : '',
            !coverage.currentSource ? '改稿章原文未核实，仅按现有记忆对照。' : '',
            coverage.unavailableOld ? `${coverage.unavailableOld} 张旧卡缺少可读内容。` : ''),
          coverage.indexError || coverage.skipped.length ? h('div', { className: 'fade-stale' },
            coverage.indexError ? '原文索引不可用，未检查原文。' :
              `第 ${coverage.skipped.slice(0, 8).join('、')}${coverage.skipped.length > 8 ? ' 等' : ''} 章缺原文或版本不符，已跳过原文检查。`) : null,
          h('div', { className: 'fade-impact-line' },
            h('input', { className: 'fade-input', 'aria-label': '旧设定关键词', placeholder: '指定旧措辞，如东门', maxLength: 40, value: word,
              onChange: e => setWord(e.target.value),
              onKeyDown: e => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing && word.trim().length >= 2) choose({ keyword: word.trim() })
              } }),
            h(Btn, { onClick: () => choose({ keyword: word.trim() }), disabled: word.trim().length < 2 }, '查找')),
          data.keyword ? h('div', { className: 'fade-impact-line' },
            h('span', { className: 'fade-sub fade-grow' }, `文字匹配「${data.keyword}」，保留已有引用。`),
            h(Btn, { onClick: () => { setWord(''); choose({ keyword: '' }) } }, '自动匹配')) : null,
          total && reviews && !data.reviewError ? h('div', { className: 'fade-review-tools' },
            h('select', { className: 'fade-select', value: request.status, 'aria-label': '处理状态',
              onChange: e => choose({ status: e.target.value }) },
              Object.entries(REVIEW_STATES).map(([id, label]) => h('option', { key: id, value: id }, `${label} · ${reviews[id]}`)),
              h('option', { value: 'all' }, `全部状态 · ${total}`)),
            h('div', { className: 'fade-grow fade-sub' },
              `已处理 ${reviews.fixed + reviews.unaffected}/${total} · 稍后 ${reviews.later}`,
              h('progress', { value: reviews.fixed + reviews.unaffected, max: total, 'aria-label': '已处理' }))) : null,
          h('div', { className: 'fade-impact-groups' }, Object.entries(IMPACT_GROUPS).map(([key, label]) =>
            h(Chip, { key, active: group === key, onClick: () => selectGroup(key) },
              `${label} ${data.groups[key]}`))),
          !rows.length && total ? h('div', { className: 'fade-card' },
            h('b', null, data.groups.all ? '这个分类暂时没有匹配项' : request.status !== 'pending' ? '此状态下暂无记录'
              : reviews.later ? '待处理已清空，还有稍后处理的条目' : '当前范围已全部核对'),
            h('div', { className: 'fade-tlf' },
              reviews.pending ? h(Btn, { primary: true, onClick: () => choose({ status: 'pending' }) }, `继续处理 ${reviews.pending} 条`) : null,
              reviews.later ? h(Btn, { onClick: () => choose({ status: 'later' }) }, '查看稍后处理') : null,
              h(Btn, { onClick: () => choose({ status: 'all' }) }, '查看全部状态'))) : null,
          !total ? h(Empty, { title: data.commonCount && !request.includeCommon ? '当前范围没有其他匹配' : '当前范围未找到匹配' }, '未保存的章节和换说法的设定可能漏检。可输入旧地名、物件或台词再查。') : null,
          rows.slice(0, limit).map(row => h(ImpactRow, { key: row.reviewId, row, data, onSource, onCard, onMark: mark, disabled: !!problem })),
          rows.length > limit ? h(Btn, { onClick: () => setLimit(limit + 8) }, '显示更多') : null,
          data.page.total > data.page.limit && rows.length <= limit ? h('div', { className: 'fade-impact-line' },
            h(Btn, { onClick: () => choose({ offset: data.page.offset - data.page.limit }, group), disabled: data.page.offset === 0 }, '上一页'),
            h('span', { className: 'fade-sub fade-grow' }, `${1 + data.page.offset / data.page.limit} / ${Math.ceil(data.page.total / data.page.limit)}`),
            h(Btn, { onClick: () => choose({ offset: data.page.offset + data.page.limit }, group),
              disabled: data.page.offset + rows.length >= data.page.total }, '下一页')) : null,
          h('div', { className: 'fade-sub' }, '只检查本书已保存的版本，每章原文列一处匹配。核对后再改对应章节，重新沉淀并刷新。')) : null))
    }

    function SourceSheet({ remote, sessionId, book, chapter, query, sha256, onClose }) {
      const call = React.useCallback(async () => {
        const value = unwrap(await remote.sourceSlice(sessionId, {
          book, chapter, query: String(query ?? '').trim(),
        }))
        if (sha256 && (value.sha256 !== sha256 || value.stale !== false)) {
          throw new Error('原文版本已变化，请重新检查改稿影响。')
        }
        return value
      }, [remote, sessionId, book, chapter, query, sha256])
      const result = useRemoteCall(call)
      return h(Sheet, {
        title: `原文 · 第 ${chapter} 章`,
        subtitle: query ? '按锚句定位' : '按章读取',
        onClose,
        footer: h('div', { className: 'fade-sheet-note' }, '原文不是记忆；只用于核对，不要当摘要。'),
      },
      result.phase === 'loading' ? h(Loading, { label: '读原文…' }) : null,
      result.phase === 'error' ? h(ErrorBox, { error: result.error, onRetry: result.reload }) : null,
      result.data ? h(SourceResult, { result: result.data }) : null)
    }

    function companionReason(row) {
      if (!row) return '未加载'
      if (row.reason === 'no-service') return '当前会话没有发现服务；可能未安装、未启用或版本过旧'
      if (row.reason === 'capability-missing') return '服务在，但没有 fade 需要的能力'
      if (row.reason === 'identity-failed') return '服务在，但 identity 读取失败'
      if (row.reason === 'service-unavailable') return '服务没应答；本地账本仍可读'
      return row.reason ?? ''
    }

    function CompanionsSheet({ companions, onClose }) {
      const rows = [
        ['beat', '事件账本', companions?.beat],
        ['voice', '文风', companions?.voice],
        ['fanfic', '同人', companions?.fanfic],
        ['conductor', '编排', companions?.conductor],
      ]
      const stateLabel = (row) => {
        if (!row) return '未加载'
        if (row.state === 'available') return '可用'
        if (row.state === 'adapted') return '已适配'
        if (row.state === 'unknown') return '状态未知'
        return '未发现'
      }
      const tone = (row) => row?.state === 'available' ? 'var(--fade-ok)'
        : row?.state === 'adapted' ? 'var(--fade-warn)'
          : row?.state === 'unknown' ? 'var(--fade-muted)' : 'var(--fade-faint)'
      return h(Sheet, {
        title: '协作状态',
        subtitle: '只读探测 · 不显示安装/启用',
        onClose,
        footer: h('div', { className: 'fade-sheet-note' }, 'fade 只读兄弟账本，不写入；缺席时自动降级。'),
      },
      h('div', { className: 'fade-card' },
        h('div', { className: 'fade-sub', style: { marginBottom: 6 } }, '服务发现只能证明「能力可调用」，不能证明插件已安装或已启用。'),
        rows.map(([key, label, row]) => h('div', { key, style: { padding: '8px 0', borderTop: '1px solid var(--fade-line)' } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 7 } },
            h('i', { className: 'fade-dot', style: { color: tone(row) } }),
            h('b', { style: { fontSize: 11 } }, label),
            h('span', { className: 'fade-meta' }, key),
            h('span', { className: 'fade-grow' }),
            h('span', { className: 'fade-sub', style: { color: tone(row) } }, stateLabel(row))),
          h('div', { className: 'fade-sub', style: { marginTop: 3 } },
            row?.version ? `v${row.version}` : '版本未知',
            row?.via ? ` · via ${row.via}` : '',
            row?.file?.status ? ` · 本地账本 ${row.file.status}` : ''),
          h('div', { className: 'fade-sub', style: { color: 'var(--fade-faint)' } }, companionReason(row)),
          row?.capabilities?.length
            ? h('div', { className: 'fade-sub', style: { fontFamily: 'var(--fade-mono)', fontSize: 9, marginTop: 2 } }, row.capabilities.join(' · '))
            : null))),
      h('div', { className: 'fade-sub' }, '契约：adapter-contract v1 · service_version 1'))
    }

    /* __PART2D__ */




    /* ════════════════════════════════════════════════════════════════════════
     * 10. Plugin registration
     * ════════════════════════════════════════════════════════════════════════ */
    function FadeOpenButton({ open }) {
      const [failed, setFailed] = React.useState(false)
      const launch = async () => {
        setFailed(false)
        try { await open() } catch { setFailed(true) }
      }
      return h(React.Fragment, null,
        h('style', null, `
.novel-fade-launch{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;flex:none;height:30px;white-space:nowrap;padding:0 9px;margin-right:4px;line-height:1.3;font-family:inherit;font-size:12px;font-weight:500;border-radius:8px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);background:transparent;color:inherit;cursor:pointer;-webkit-app-region:no-drag}
.novel-fade-launch svg{color:light-dark(#286fb7,#8cbff6)}
.novel-fade-launch:hover,.novel-fade-launch:focus-visible{background:rgba(87,146,214,.13);border-color:#699bcb}
.novel-fade-launch:focus-visible{outline:2px solid #689adc;outline-offset:2px}
.novel-fade-launch:active{background:rgba(87,146,214,.23)}`),
        h('button', {
          type: 'button', className: 'novel-fade-launch', onClick: launch,
          title: failed ? '右栏打开失败，请重试或从右栏选择长篇记忆' : '打开长篇记忆侧栏，查看简报、人物与原文',
        }, h(Icon, { name: 'brand', size: 16 }), failed ? '重试打开' : '长篇记忆'))
    }

    const TAB_ID = 'dsh-novel-fade'
    const TAB_KIND = 'novel-fade'
    const TAB_TITLE = '长篇记忆'
    const SheetNav = React.createContext(null)

    return {
      inject: ['slots', 'remote'],
      async apply(ctx) {
        let remote = null
        try {
          const dispose = await ctx.remote.$mount(TYPERT_REMOTE)
          remote = ctx.get('remote.memoMode') ?? null
          if (typeof dispose === 'function') {
            ctx.effect(() => () => {
              try { dispose() } catch { /* already gone */ }
            })
          }
          if (!remote) console.error('[novel-fade] remote.memoMode 未注册')
        } catch (error) {
          console.error('[novel-fade] remote mount 失败', error)
        }

        // Everything below needs the Host right Sidebar. `ctx.inject` keeps the
        // plugin inactive (instead of throwing) in a profile without it, and
        // re-registers when the seat comes back.
        const seat = ctx.inject(['sidebarRightTabs', 'sidebarRight'], (scoped) => {
          const tabs = scoped.get('sidebarRightTabs')
          const right = scoped.get('sidebarRight')
          if (!tabs || !right) {
            console.warn('[novel-fade] 宿主右栏服务缺失，不注册页签。')
            return
          }

          scoped.effect(() => tabs.register({
            id: TAB_ID,
            kind: TAB_KIND,
            priority: 'extension',
            keepMounted: true,
            title: () => TAB_TITLE,
            guide: [{
              id: TAB_ID,
              order: 10,
              title: () => TAB_TITLE,
              description: () => '查人物与伏笔，核对原句，生成写前简报',
            }],
          }), 'novel-fade: tab type')

          scoped.effect(() => scoped.slots.inject('sidebar.right.pane.tab', () => scoped.slots.register(
            { name: 'sidebar.right.pane.tab', key: TAB_ID, inject: (sessionId) => ({ sessionId, remote }) },
            (props) => h(FadeTab, { ...props, key: sessionIdOf(props?.sessionId) }),
          )), 'novel-fade: tab body')

          scoped.effect(() => scoped.slots.inject('conversation.session.header.utilities', () => scoped.slots.register(
            {
              name: 'conversation.session.header.utilities',
              id: 'dsh-novel-fade-open',
              order: 35,
              inject: () => ({
                open: () => right.openTab(TAB_KIND),
              }),
            },
            FadeOpenButton,
          )), 'novel-fade: header button')
        })

        ctx.effect(() => () => {
          try { seat?.() } catch { /* scope already gone */ }
        })
      },
    }

  },
})
