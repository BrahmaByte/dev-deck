import {
  buildCurl,
  buildQueryFromJson,
  byteLength,
  convertCases,
  convertData,
  decodeBase64Utf8,
  decodeJwt,
  decodeUrl,
  diffLines,
  encodeBase64Utf8,
  encodeUrl,
  explainCron,
  formatPayload,
  generateUuids,
  getTextStats,
  hashAll,
  MANUAL_RUN_THRESHOLD_BYTES,
  parseQueryInput,
  parseTimestamp,
  syncParamsToUrl,
  syncUrlToParams,
  testRegex,
  TOOLS,
  transformLines,
  type AuthType,
  type BodyType,
  type HttpMethod,
  type InputFormat,
  type KeyValue,
  type LineOp,
  type OutputFormat,
  type PayloadFormat,
  type ToolId,
} from '../domain';
import { clearNode, createClearButton, createCopyButton, el, svgIcon } from './dom';

interface VsCodeApi {
  postMessage(msg: unknown): void;
  getState(): { theme?: 'dark' | 'light'; lastTool?: ToolId } | undefined;
  setState(state: { theme?: 'dark' | 'light'; lastTool?: ToolId }): void;
}

declare global {
  interface Window {
    acquireVsCodeApi?: () => VsCodeApi;
  }
}

const vscode: VsCodeApi | null =
  typeof window.acquireVsCodeApi === 'function' ? window.acquireVsCodeApi() : null;

function copyText(text: string): void {
  if (vscode) {
    vscode.postMessage({ action: 'copy', text });
  } else if (navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(text).catch(() => undefined);
  }
}

function debounce(fn: () => void, ms = 200): () => void {
  let id: number | undefined;
  return () => {
    if (id !== undefined) window.clearTimeout(id);
    id = window.setTimeout(fn, ms);
  };
}

let currentTheme: 'dark' | 'light' =
  vscode?.getState()?.theme ??
  (document.body.classList.contains('vscode-light') ? 'light' : 'dark');

const initialToolAttr =
  (document.documentElement.dataset.initialTool as ToolId | undefined) ?? 'hub';
let currentTool: ToolId =
  initialToolAttr !== 'hub' ? initialToolAttr : (vscode?.getState()?.lastTool ?? 'hub');

let clearCurrentToolFn: (() => void) | null = null;

function saveUiPrefs(): void {
  // Persist ONLY non-sensitive UI preferences (theme + last selected tool ID)
  vscode?.setState({ theme: currentTheme, lastTool: currentTool });
}

function applyTheme(): void {
  document.documentElement.setAttribute('data-theme', currentTheme);
  saveUiPrefs();
}

function renderApp(): void {
  const root = document.getElementById('app');
  if (!root) return;
  clearNode(root);
  clearCurrentToolFn = null;

  // Left Navigation Rail
  const nav = el('nav', { class: 'nav-rail', 'aria-label': 'Dev Utils Navigation' });
  nav.append(
    el(
      'div',
      { class: 'brand' },
      svgIcon('icon-hub'),
      el('span', { class: 'brand-title' }, 'Dev Utils'),
      el('span', { class: 'brand-badge' }, 'Offline')
    )
  );

  const addNavItem = (id: ToolId, label: string, iconId: string) => {
    const btn = el(
      'button',
      {
        type: 'button',
        class: `nav-item${currentTool === id ? ' active' : ''}`,
        'data-tool': id,
        'aria-current': currentTool === id ? 'page' : undefined,
      },
      svgIcon(iconId),
      el('span', {}, label)
    );
    btn.addEventListener('click', () => navigate(id));
    nav.append(btn);
  };

  addNavItem('hub', 'Launcher Hub', 'icon-hub');
  for (const t of TOOLS) {
    addNavItem(t.id, t.shortName, t.icon);
  }

  nav.append(
    el(
      'div',
      { class: 'nav-footer' },
      svgIcon('icon-shield'),
      el('span', {}, 'In-memory only · Zero telemetry')
    )
  );

  // Main workspace
  const main = el('main', { class: 'main-area' });
  const meta = TOOLS.find((t) => t.id === currentTool);

  const themeBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-icon',
      'aria-label': currentTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
      title: currentTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
      'data-testid': 'theme-toggle',
    },
    svgIcon(currentTheme === 'dark' ? 'icon-sun' : 'icon-moon')
  );
  themeBtn.addEventListener('click', () => {
    currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme();
    renderApp();
  });

  const topActions = el('div', { class: 'top-actions' });
  const toolContainer = el('div', { class: 'stack' });

  if (currentTool === 'hub') {
    topActions.append(themeBtn);
    renderHub(toolContainer);
  } else {
    const clearBtn = createClearButton(() => clearCurrentToolFn?.());
    topActions.append(clearBtn, themeBtn);
    renderTool(currentTool, toolContainer);
  }

  const topBar = el(
    'header',
    { class: 'top-bar' },
    el(
      'div',
      {},
      el('h1', { class: 'top-title' }, meta ? meta.name : 'Work Deck Dev Utils'),
      el(
        'p',
        { class: 'top-subtitle' },
        meta
          ? meta.description
          : '100% offline, local-first developer utilities. All inputs stay in memory and clear when closed.'
      )
    ),
    topActions
  );

  main.append(topBar, toolContainer);
  root.append(nav, main);
}

function navigate(tool: ToolId): void {
  currentTool = tool;
  saveUiPrefs();
  vscode?.postMessage({ action: 'selectTool', tool });
  renderApp();
}

function renderHub(container: HTMLElement): void {
  const grid = el('div', { class: 'hub-grid' });
  for (const t of TOOLS) {
    const card = el(
      'button',
      { type: 'button', class: 'hub-card', 'data-hub-tool': t.id },
      el('div', { class: 'hub-card-head' }, svgIcon(t.icon), el('span', {}, t.name)),
      el('p', { class: 'hub-card-desc' }, t.description),
      el('span', { class: 'pill pill-info' }, t.category)
    );
    card.addEventListener('click', () => navigate(t.id));
    grid.append(card);
  }
  container.append(grid);
}

function renderTool(tool: Exclude<ToolId, 'hub'>, container: HTMLElement): void {
  switch (tool) {
    case 'converter':
      return renderConverter(container);
    case 'curl':
      return renderCurl(container);
    case 'string':
      return renderString(container);
    case 'jwt':
      return renderJwt(container);
    case 'codec':
      return renderCodec(container);
    case 'diff':
      return renderDiff(container);
    case 'epoch':
      return renderEpoch(container);
    case 'regex':
      return renderRegex(container);
    case 'cron':
      return renderCron(container);
    case 'query':
      return renderQuery(container);
    case 'hash':
      return renderHash(container);
  }
}

/* 1. Data Converter */
function renderConverter(container: HTMLElement): void {
  const inFmt = el(
    'select',
    { class: 'inline-select', 'aria-label': 'Input format' },
    el('option', { value: 'json' }, 'JSON'),
    el('option', { value: 'yaml' }, 'YAML')
  );
  const outFmt = el(
    'select',
    { class: 'inline-select', 'aria-label': 'Output format' },
    el('option', { value: 'yaml' }, 'YAML'),
    el('option', { value: 'json' }, 'JSON'),
    el('option', { value: 'markdown' }, 'Markdown Table'),
    el('option', { value: 'csv' }, 'CSV (RFC 4180)')
  );
  const prettyCb = el('input', { type: 'checkbox', checked: true });
  const formulaCb = el('input', { type: 'checkbox', checked: true });
  const runBtn = el(
    'button',
    { type: 'button', class: 'btn btn-primary btn-sm' },
    svgIcon('icon-play'),
    el('span', {}, 'Convert')
  );

  const inputTa = el('textarea', {
    placeholder: 'Paste JSON or YAML here (max 256 KB)...',
    'data-testid': 'converter-input',
  });
  const outputPre = el('pre', { class: 'code-box', 'data-testid': 'converter-output' });
  const errorBox = el('div', { class: 'error-banner', hidden: true });

  const run = () => {
    errorBox.hidden = true;
    try {
      outputPre.textContent = convertData(inputTa.value, {
        inputFormat: inFmt.value as InputFormat,
        outputFormat: outFmt.value as OutputFormat,
        pretty: prettyCb.checked,
        neutralizeFormulas: formulaCb.checked,
      });
    } catch (err) {
      outputPre.textContent = '';
      errorBox.textContent = (err as Error).message;
      errorBox.hidden = false;
    }
  };

  const debouncedRun = debounce(() => {
    if (byteLength(inputTa.value) <= MANUAL_RUN_THRESHOLD_BYTES) {
      run();
    }
  });

  inputTa.addEventListener('input', debouncedRun);
  inFmt.addEventListener('change', run);
  outFmt.addEventListener('change', run);
  prettyCb.addEventListener('change', run);
  formulaCb.addEventListener('change', run);
  runBtn.addEventListener('click', run);

  clearCurrentToolFn = () => {
    inputTa.value = '';
    outputPre.textContent = '';
    errorBox.hidden = true;
  };

  const controls = el(
    'div',
    { class: 'card row' },
    el('span', {}, 'From:'),
    inFmt,
    el('span', {}, 'To:'),
    outFmt,
    el('label', { class: 'check-label' }, prettyCb, 'Pretty'),
    el('label', { class: 'check-label' }, formulaCb, 'Neutralize Excel formulas'),
    runBtn
  );

  const split = el(
    'div',
    { class: 'split-2' },
    el('div', { class: 'card stack' }, el('h2', { class: 'card-title' }, 'Input'), inputTa),
    el(
      'div',
      { class: 'card stack' },
      el(
        'div',
        { class: 'card-header' },
        el('h2', { class: 'card-title' }, 'Output'),
        createCopyButton(() => outputPre.textContent ?? '', copyText)
      ),
      outputPre
    )
  );

  container.append(controls, errorBox, split);
}

/* 2. Visual cURL Builder */
function renderCurl(container: HTMLElement): void {
  const methods: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
  const methodSel = el(
    'select',
    { class: 'inline-select', 'aria-label': 'HTTP method' },
    ...methods.map((m) => el('option', { value: m }, m))
  );
  const urlInput = el('input', {
    type: 'text',
    placeholder: 'https://api.example.com/v1/items?limit=10',
    'data-testid': 'curl-url',
  });
  const followCb = el('input', { type: 'checkbox' });
  const includeCb = el('input', { type: 'checkbox' });

  let params: KeyValue[] = [];
  let headers: KeyValue[] = [];
  let formFields: KeyValue[] = [];

  const paramsBox = el('div', { class: 'stack' });
  const headersBox = el('div', { class: 'stack' });

  const authSel = el(
    'select',
    { class: 'inline-select', 'aria-label': 'Auth type' },
    el('option', { value: 'none' }, 'No Auth'),
    el('option', { value: 'bearer' }, 'Bearer Token'),
    el('option', { value: 'basic' }, 'Basic Auth'),
    el('option', { value: 'apikey' }, 'API Key')
  );
  let maskAuth = true;
  const authFieldsBox = el('div', { class: 'row' });
  const tokenIn = el('input', { type: 'password', placeholder: 'Bearer token' });
  const userIn = el('input', { type: 'text', placeholder: 'Username' });
  const passIn = el('input', { type: 'password', placeholder: 'Password' });
  const apiKeyHdrIn = el('input', { type: 'text', placeholder: 'X-API-Key', value: 'X-API-Key' });
  const apiKeyValIn = el('input', { type: 'password', placeholder: 'API key value' });

  const toggleMaskBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-sm',
      'aria-label': 'Toggle secret visibility',
      title: 'Show/Hide secret',
    },
    svgIcon('icon-eye'),
    el('span', {}, 'Show')
  );

  const bodySel = el(
    'select',
    { class: 'inline-select', 'aria-label': 'Body type' },
    el('option', { value: 'none' }, 'No Body'),
    el('option', { value: 'json' }, 'JSON'),
    el('option', { value: 'form' }, 'Form URL-Encoded'),
    el('option', { value: 'raw' }, 'Raw Text')
  );
  const bodyTa = el('textarea', { placeholder: '{"key": "value"}', hidden: true });
  const formBox = el('div', { class: 'stack', hidden: true });

  const bashPre = el('pre', { class: 'code-box', 'data-testid': 'curl-bash' });
  const psPre = el('pre', { class: 'code-box', 'data-testid': 'curl-ps' });
  const errorBox = el('div', { class: 'error-banner', hidden: true });

  const rebuild = () => {
    errorBox.hidden = true;
    if (!urlInput.value.trim()) {
      bashPre.textContent = '';
      psPre.textContent = '';
      return;
    }
    try {
      const out = buildCurl({
        method: methodSel.value as HttpMethod,
        url: urlInput.value,
        params,
        headers,
        auth: {
          type: authSel.value as AuthType,
          token: tokenIn.value,
          username: userIn.value,
          password: passIn.value,
          apiKeyHeader: apiKeyHdrIn.value,
          apiKeyValue: apiKeyValIn.value,
        },
        body: {
          type: bodySel.value as BodyType,
          content: bodyTa.value,
          formFields,
        },
        flags: {
          followRedirects: followCb.checked,
          includeHeaders: includeCb.checked,
        },
      });
      bashPre.textContent = out.bash;
      psPre.textContent = out.powershell;
    } catch (err) {
      bashPre.textContent = '';
      psPre.textContent = '';
      errorBox.textContent = (err as Error).message;
      errorBox.hidden = false;
    }
  };

  const renderKvList = (
    box: HTMLElement,
    list: KeyValue[],
    onChange: () => void,
    addLabel: string
  ) => {
    clearNode(box);
    list.forEach((item, idx) => {
      const kIn = el('input', { type: 'text', placeholder: 'Key', value: item.key });
      const vIn = el('input', { type: 'text', placeholder: 'Value', value: item.value });
      const delBtn = el(
        'button',
        { type: 'button', class: 'btn btn-sm', 'aria-label': 'Remove row', title: 'Remove' },
        '×'
      );
      kIn.addEventListener('input', () => {
        item.key = kIn.value;
        onChange();
      });
      vIn.addEventListener('input', () => {
        item.value = vIn.value;
        onChange();
      });
      delBtn.addEventListener('click', () => {
        list.splice(idx, 1);
        renderKvList(box, list, onChange, addLabel);
        onChange();
      });
      box.append(el('div', { class: 'kv-row' }, kIn, vIn, delBtn));
    });
    const addBtn = el(
      'button',
      { type: 'button', class: 'btn btn-sm' },
      svgIcon('icon-plus'),
      el('span', {}, addLabel)
    );
    addBtn.addEventListener('click', () => {
      list.push({ key: '', value: '', enabled: true });
      renderKvList(box, list, onChange, addLabel);
    });
    box.append(addBtn);
  };

  const syncFromParams = () => {
    urlInput.value = syncParamsToUrl(urlInput.value, params);
    rebuild();
  };

  const syncFromUrl = () => {
    const parsed = syncUrlToParams(urlInput.value);
    params = parsed.params;
    renderKvList(paramsBox, params, syncFromParams, 'Add Param');
    rebuild();
  };

  const renderAuthFields = () => {
    clearNode(authFieldsBox);
    const t = authSel.value as AuthType;
    const secretType = maskAuth ? 'password' : 'text';
    tokenIn.type = secretType;
    passIn.type = secretType;
    apiKeyValIn.type = secretType;
    if (t === 'bearer') authFieldsBox.append(tokenIn, toggleMaskBtn);
    if (t === 'basic') authFieldsBox.append(userIn, passIn, toggleMaskBtn);
    if (t === 'apikey') authFieldsBox.append(apiKeyHdrIn, apiKeyValIn, toggleMaskBtn);
    rebuild();
  };

  toggleMaskBtn.addEventListener('click', () => {
    maskAuth = !maskAuth;
    const span = toggleMaskBtn.querySelector('span');
    if (span) span.textContent = maskAuth ? 'Show' : 'Hide';
    renderAuthFields();
  });

  bodySel.addEventListener('change', () => {
    const bt = bodySel.value as BodyType;
    bodyTa.hidden = bt !== 'json' && bt !== 'raw';
    formBox.hidden = bt !== 'form';
    rebuild();
  });

  urlInput.addEventListener('input', syncFromUrl);
  methodSel.addEventListener('change', rebuild);
  followCb.addEventListener('change', rebuild);
  includeCb.addEventListener('change', rebuild);
  authSel.addEventListener('change', renderAuthFields);
  [tokenIn, userIn, passIn, apiKeyHdrIn, apiKeyValIn, bodyTa].forEach((n) =>
    n.addEventListener('input', rebuild)
  );

  renderKvList(paramsBox, params, syncFromParams, 'Add Param');
  renderKvList(headersBox, headers, rebuild, 'Add Header');
  renderKvList(formBox, formFields, rebuild, 'Add Form Field');

  clearCurrentToolFn = () => {
    methodSel.value = 'GET';
    urlInput.value = '';
    params = [];
    headers = [];
    formFields = [];
    authSel.value = 'none';
    tokenIn.value = '';
    userIn.value = '';
    passIn.value = '';
    apiKeyValIn.value = '';
    bodySel.value = 'none';
    bodyTa.value = '';
    bodyTa.hidden = true;
    formBox.hidden = true;
    followCb.checked = false;
    includeCb.checked = false;
    renderKvList(paramsBox, params, syncFromParams, 'Add Param');
    renderKvList(headersBox, headers, rebuild, 'Add Header');
    renderKvList(formBox, formFields, rebuild, 'Add Form Field');
    renderAuthFields();
    rebuild();
  };

  container.append(
    el(
      'div',
      { class: 'card stack' },
      el(
        'div',
        { class: 'row' },
        methodSel,
        el('div', { style: 'flex:1;min-width:200px' }, urlInput)
      ),
      el(
        'div',
        { class: 'row' },
        el('label', { class: 'check-label' }, followCb, '-L Follow redirects'),
        el('label', { class: 'check-label' }, includeCb, '-i Include response headers'),
        el('span', { class: 'pill pill-info' }, 'Builder only — never executes')
      )
    ),
    errorBox,
    el(
      'div',
      { class: 'split-2' },
      el(
        'div',
        { class: 'card stack' },
        el('h2', { class: 'card-title' }, 'Query Params'),
        paramsBox
      ),
      el('div', { class: 'card stack' }, el('h2', { class: 'card-title' }, 'Headers'), headersBox)
    ),
    el(
      'div',
      { class: 'split-2' },
      el(
        'div',
        { class: 'card stack' },
        el('h2', { class: 'card-title' }, 'Auth'),
        authSel,
        authFieldsBox
      ),
      el(
        'div',
        { class: 'card stack' },
        el('h2', { class: 'card-title' }, 'Body'),
        bodySel,
        bodyTa,
        formBox
      )
    ),
    el(
      'div',
      { class: 'card stack' },
      el(
        'div',
        { class: 'card-header' },
        el('h2', { class: 'card-title' }, 'Bash / Zsh (POSIX single-quoted)'),
        createCopyButton(() => bashPre.textContent ?? '', copyText)
      ),
      bashPre
    ),
    el(
      'div',
      { class: 'card stack' },
      el(
        'div',
        { class: 'card-header' },
        el('h2', { class: 'card-title' }, 'PowerShell'),
        createCopyButton(() => psPre.textContent ?? '', copyText)
      ),
      psPre
    )
  );
}

/* 3. String & Text Manipulation */
function renderString(container: HTMLElement): void {
  const inputTa = el('textarea', {
    placeholder: 'Type or paste text to transform...',
    'data-testid': 'string-input',
  });
  const statsRow = el('div', { class: 'row' });
  const casesTable = el('table', { class: 'data-table' });
  const errorBox = el('div', { class: 'error-banner', hidden: true });

  const update = () => {
    errorBox.hidden = true;
    const stats = getTextStats(inputTa.value);
    clearNode(statsRow);
    statsRow.append(
      el('span', { class: 'pill pill-info' }, `${stats.chars} chars`),
      el('span', { class: 'pill pill-info' }, `${stats.words} words`),
      el('span', { class: 'pill pill-info' }, `${stats.lines} lines`),
      el('span', { class: 'pill pill-info' }, `${stats.bytes} bytes`)
    );

    const cases = convertCases(inputTa.value);
    clearNode(casesTable);
    const tbody = el('tbody');
    for (const [label, val] of Object.entries(cases)) {
      tbody.append(
        el(
          'tr',
          {},
          el('th', {}, label),
          el('td', { style: 'font-family:var(--font-code)' }, val),
          el(
            'td',
            { style: 'width:80px' },
            createCopyButton(() => val, copyText)
          )
        )
      );
    }
    casesTable.append(tbody);
  };

  const ops: Array<[string, LineOp]> = [
    ['Trim Lines', 'trim'],
    ['Deduplicate', 'dedupe'],
    ['Sort A–Z', 'sortAsc'],
    ['Sort Z–A', 'sortDesc'],
    ['Reverse Lines', 'reverse'],
    ['JSON Escape', 'jsonEscape'],
    ['JSON Unescape', 'jsonUnescape'],
  ];

  const opRow = el('div', { class: 'row' });
  for (const [label, op] of ops) {
    const btn = el('button', { type: 'button', class: 'btn btn-sm' }, label);
    btn.addEventListener('click', () => {
      errorBox.hidden = true;
      try {
        inputTa.value = transformLines(inputTa.value, op);
        update();
      } catch (err) {
        errorBox.textContent = (err as Error).message;
        errorBox.hidden = false;
      }
    });
    opRow.append(btn);
  }

  inputTa.addEventListener('input', update);
  clearCurrentToolFn = () => {
    inputTa.value = '';
    update();
  };

  update();
  container.append(
    el('div', { class: 'card stack' }, inputTa, statsRow, opRow),
    errorBox,
    el(
      'div',
      { class: 'card stack' },
      el('h2', { class: 'card-title' }, 'Case Conversions'),
      casesTable
    )
  );
}

/* 4. JWT Decoder */
function renderJwt(container: HTMLElement): void {
  const notice = el('div', { class: 'notice-banner' }, 'Decoded locally — signature not verified');
  const inputTa = el('textarea', {
    placeholder: 'Paste JWT (eyJhbGci...) here...',
    style: 'min-height:96px',
    'data-testid': 'jwt-input',
  });
  const statusPill = el('span', { class: 'pill pill-info', hidden: true });
  const headerPre = el('pre', { class: 'code-box', 'data-testid': 'jwt-header' });
  const payloadPre = el('pre', { class: 'code-box', 'data-testid': 'jwt-payload' });
  const tsTable = el('table', { class: 'data-table' });
  const errorBox = el('div', { class: 'error-banner', hidden: true });

  const run = () => {
    errorBox.hidden = true;
    clearNode(tsTable);
    if (!inputTa.value.trim()) {
      statusPill.hidden = true;
      headerPre.textContent = '';
      payloadPre.textContent = '';
      return;
    }
    try {
      const res = decodeJwt(inputTa.value);
      headerPre.textContent = JSON.stringify(res.header, null, 2);
      payloadPre.textContent = JSON.stringify(res.payload, null, 2);
      statusPill.hidden = false;
      statusPill.className =
        res.status === 'active'
          ? 'pill pill-success'
          : res.status === 'expired'
            ? 'pill pill-danger'
            : 'pill pill-warn';
      statusPill.textContent =
        res.status === 'active'
          ? 'Active'
          : res.status === 'expired'
            ? 'Expired'
            : res.status === 'not-yet-valid'
              ? 'Not yet valid'
              : 'No expiry (exp)';

      if (res.timestamps.length > 0) {
        const thead = el(
          'thead',
          {},
          el(
            'tr',
            {},
            el('th', {}, 'Claim'),
            el('th', {}, 'Epoch'),
            el('th', {}, 'UTC (ISO)'),
            el('th', {}, 'Local')
          )
        );
        const tbody = el('tbody');
        for (const t of res.timestamps) {
          tbody.append(
            el(
              'tr',
              {},
              el('td', {}, t.claim),
              el('td', {}, String(t.epochSeconds)),
              el('td', {}, t.iso),
              el('td', {}, t.local)
            )
          );
        }
        tsTable.append(thead, tbody);
      }
    } catch (err) {
      statusPill.hidden = true;
      headerPre.textContent = '';
      payloadPre.textContent = '';
      errorBox.textContent = (err as Error).message;
      errorBox.hidden = false;
    }
  };

  inputTa.addEventListener('input', run);
  clearCurrentToolFn = () => {
    inputTa.value = '';
    run();
  };

  container.append(
    notice,
    el(
      'div',
      { class: 'card stack' },
      el('div', { class: 'row' }, el('h2', { class: 'card-title' }, 'JWT Token'), statusPill),
      inputTa
    ),
    errorBox,
    el(
      'div',
      { class: 'split-2' },
      el(
        'div',
        { class: 'card stack' },
        el(
          'div',
          { class: 'card-header' },
          el('h2', { class: 'card-title' }, 'Header'),
          createCopyButton(() => headerPre.textContent ?? '', copyText)
        ),
        headerPre
      ),
      el(
        'div',
        { class: 'card stack' },
        el(
          'div',
          { class: 'card-header' },
          el('h2', { class: 'card-title' }, 'Payload'),
          createCopyButton(() => payloadPre.textContent ?? '', copyText)
        ),
        payloadPre
      )
    ),
    el('div', { class: 'card stack' }, el('h2', { class: 'card-title' }, 'Timestamps'), tsTable)
  );
}

/* 5. Base64 & URL Codec */
function renderCodec(container: HTMLElement): void {
  const modeSel = el(
    'select',
    { class: 'inline-select', 'aria-label': 'Codec mode' },
    el('option', { value: 'b64-enc' }, 'Base64 Encode (Standard)'),
    el('option', { value: 'b64-dec' }, 'Base64 Decode (Standard)'),
    el('option', { value: 'b64url-enc' }, 'Base64URL Encode'),
    el('option', { value: 'b64url-dec' }, 'Base64URL Decode'),
    el('option', { value: 'url-enc' }, 'URL Encode'),
    el('option', { value: 'url-dec' }, 'URL Decode')
  );
  const swapBtn = el(
    'button',
    { type: 'button', class: 'btn btn-sm', 'aria-label': 'Swap input and output', title: 'Swap' },
    svgIcon('icon-swap'),
    el('span', {}, 'Swap')
  );
  const inputTa = el('textarea', { placeholder: 'Enter text...', 'data-testid': 'codec-input' });
  const outputPre = el('pre', { class: 'code-box', 'data-testid': 'codec-output' });
  const errorBox = el('div', { class: 'error-banner', hidden: true });

  const run = () => {
    errorBox.hidden = true;
    try {
      const v = inputTa.value;
      switch (modeSel.value) {
        case 'b64-enc':
          outputPre.textContent = encodeBase64Utf8(v, false);
          break;
        case 'b64-dec':
          outputPre.textContent = decodeBase64Utf8(v, false);
          break;
        case 'b64url-enc':
          outputPre.textContent = encodeBase64Utf8(v, true);
          break;
        case 'b64url-dec':
          outputPre.textContent = decodeBase64Utf8(v, true);
          break;
        case 'url-enc':
          outputPre.textContent = encodeUrl(v);
          break;
        case 'url-dec':
          outputPre.textContent = decodeUrl(v);
          break;
      }
    } catch (err) {
      outputPre.textContent = '';
      errorBox.textContent = (err as Error).message;
      errorBox.hidden = false;
    }
  };

  swapBtn.addEventListener('click', () => {
    const out = outputPre.textContent ?? '';
    if (!out) return;
    inputTa.value = out;
    const toggleMap: Record<string, string> = {
      'b64-enc': 'b64-dec',
      'b64-dec': 'b64-enc',
      'b64url-enc': 'b64url-dec',
      'b64url-dec': 'b64url-enc',
      'url-enc': 'url-dec',
      'url-dec': 'url-enc',
    };
    modeSel.value = toggleMap[modeSel.value] ?? modeSel.value;
    run();
  });

  inputTa.addEventListener('input', run);
  modeSel.addEventListener('change', run);
  clearCurrentToolFn = () => {
    inputTa.value = '';
    outputPre.textContent = '';
    errorBox.hidden = true;
  };

  container.append(
    el('div', { class: 'card row' }, modeSel, swapBtn),
    errorBox,
    el(
      'div',
      { class: 'split-2' },
      el('div', { class: 'card stack' }, el('h2', { class: 'card-title' }, 'Input'), inputTa),
      el(
        'div',
        { class: 'card stack' },
        el(
          'div',
          { class: 'card-header' },
          el('h2', { class: 'card-title' }, 'Output'),
          createCopyButton(() => outputPre.textContent ?? '', copyText)
        ),
        outputPre
      )
    )
  );
}

/* 6. JSON / YAML Formatter & Diff */
function renderDiff(container: HTMLElement): void {
  const fmtSel = el(
    'select',
    { class: 'inline-select', 'aria-label': 'Payload format' },
    el('option', { value: 'json' }, 'JSON'),
    el('option', { value: 'yaml' }, 'YAML')
  );
  const leftTa = el('textarea', {
    placeholder: 'Left payload (max 100 KB)...',
    'data-testid': 'diff-left',
  });
  const rightTa = el('textarea', {
    placeholder: 'Right payload (max 100 KB)...',
    'data-testid': 'diff-right',
  });
  const diffBox = el('div', { class: 'diff-view', 'data-testid': 'diff-output' });
  const summaryRow = el('div', { class: 'row' });
  const errorBox = el('div', { class: 'error-banner', hidden: true });

  const runDiff = () => {
    errorBox.hidden = true;
    clearNode(diffBox);
    clearNode(summaryRow);
    try {
      const res = diffLines(leftTa.value, rightTa.value);
      summaryRow.append(
        el('span', { class: 'pill pill-success' }, `+${res.added} added`),
        el('span', { class: 'pill pill-danger' }, `-${res.removed} removed`),
        el('span', { class: 'pill pill-info' }, `${res.unchanged} unchanged`)
      );
      for (const line of res.lines) {
        const prefix = line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' ';
        diffBox.append(
          el(
            'div',
            { class: `diff-line ${line.type}` },
            el('span', { class: 'diff-ln' }, line.leftLine ? String(line.leftLine) : ''),
            el('span', { class: 'diff-ln' }, line.rightLine ? String(line.rightLine) : ''),
            el('span', {}, prefix),
            el('span', {}, line.text)
          )
        );
      }
    } catch (err) {
      errorBox.textContent = (err as Error).message;
      errorBox.hidden = false;
    }
  };

  const applyFormat = (mode: 'pretty' | 'minify' | 'sortKeys') => {
    errorBox.hidden = true;
    try {
      const fmt = fmtSel.value as PayloadFormat;
      if (leftTa.value.trim()) leftTa.value = formatPayload(leftTa.value, fmt, mode);
      if (rightTa.value.trim()) rightTa.value = formatPayload(rightTa.value, fmt, mode);
      runDiff();
    } catch (err) {
      errorBox.textContent = (err as Error).message;
      errorBox.hidden = false;
    }
  };

  const prettyBtn = el('button', { type: 'button', class: 'btn btn-sm' }, 'Pretty Print');
  const minBtn = el('button', { type: 'button', class: 'btn btn-sm' }, 'Minify');
  const sortBtn = el('button', { type: 'button', class: 'btn btn-sm' }, 'Sort Keys');
  const diffBtn = el('button', { type: 'button', class: 'btn btn-primary btn-sm' }, 'Compare');

  prettyBtn.addEventListener('click', () => applyFormat('pretty'));
  minBtn.addEventListener('click', () => applyFormat('minify'));
  sortBtn.addEventListener('click', () => applyFormat('sortKeys'));
  diffBtn.addEventListener('click', runDiff);

  const debouncedDiff = debounce(() => {
    if (
      byteLength(leftTa.value) <= MANUAL_RUN_THRESHOLD_BYTES &&
      byteLength(rightTa.value) <= MANUAL_RUN_THRESHOLD_BYTES
    ) {
      runDiff();
    }
  });
  leftTa.addEventListener('input', debouncedDiff);
  rightTa.addEventListener('input', debouncedDiff);

  clearCurrentToolFn = () => {
    leftTa.value = '';
    rightTa.value = '';
    clearNode(diffBox);
    clearNode(summaryRow);
    errorBox.hidden = true;
  };

  container.append(
    el('div', { class: 'card row' }, fmtSel, prettyBtn, minBtn, sortBtn, diffBtn),
    errorBox,
    el(
      'div',
      { class: 'split-2' },
      el('div', { class: 'card stack' }, el('h2', { class: 'card-title' }, 'Left'), leftTa),
      el('div', { class: 'card stack' }, el('h2', { class: 'card-title' }, 'Right'), rightTa)
    ),
    el('div', { class: 'card stack' }, summaryRow, diffBox)
  );
}

/* 7. Epoch & Timezone Converter */
function renderEpoch(container: HTMLElement): void {
  const input = el('input', {
    type: 'text',
    placeholder: 'Unix seconds, ms, or ISO-8601 (e.g. 1700000000)',
    'data-testid': 'epoch-input',
  });
  const nowBtn = el('button', { type: 'button', class: 'btn btn-primary btn-sm' }, 'Now');
  const summaryTable = el('table', { class: 'data-table' });
  const zonesTable = el('table', { class: 'data-table' });
  const errorBox = el('div', { class: 'error-banner', hidden: true });

  const run = () => {
    errorBox.hidden = true;
    clearNode(summaryTable);
    clearNode(zonesTable);
    if (!input.value.trim()) return;
    try {
      const res = parseTimestamp(input.value);
      const sBody = el('tbody');
      const rows: Array<[string, string]> = [
        ['Unix Seconds', String(res.epochSeconds)],
        ['Unix Milliseconds', String(res.epochMs)],
        ['ISO-8601 (UTC)', res.isoUtc],
        ['Local Time', res.local],
        ['Relative', res.relative],
      ];
      for (const [k, v] of rows) {
        sBody.append(
          el(
            'tr',
            {},
            el('th', {}, k),
            el('td', { style: 'font-family:var(--font-code)' }, v),
            el(
              'td',
              {},
              createCopyButton(() => v, copyText)
            )
          )
        );
      }
      summaryTable.append(sBody);

      const zBody = el('tbody');
      for (const z of res.zones) {
        zBody.append(
          el(
            'tr',
            {},
            el('th', {}, z.zone),
            el('td', { style: 'font-family:var(--font-code)' }, z.formatted)
          )
        );
      }
      zonesTable.append(zBody);
    } catch (err) {
      errorBox.textContent = (err as Error).message;
      errorBox.hidden = false;
    }
  };

  nowBtn.addEventListener('click', () => {
    input.value = String(Math.floor(Date.now() / 1000));
    run();
  });
  input.addEventListener('input', run);

  clearCurrentToolFn = () => {
    input.value = '';
    clearNode(summaryTable);
    clearNode(zonesTable);
    errorBox.hidden = true;
  };

  container.append(
    el('div', { class: 'card row' }, el('div', { style: 'flex:1' }, input), nowBtn),
    errorBox,
    el(
      'div',
      { class: 'card stack' },
      el('h2', { class: 'card-title' }, 'Converted'),
      summaryTable
    ),
    el(
      'div',
      { class: 'card stack' },
      el('h2', { class: 'card-title' }, 'Common IANA Timezones'),
      zonesTable
    )
  );
}

/* 8. Regex Tester */
function renderRegex(container: HTMLElement): void {
  const patIn = el('input', {
    type: 'text',
    placeholder: 'Pattern (e.g. (\\w+)@(\\w+\\.\\w+))',
    'data-testid': 'regex-pattern',
  });
  const flagsIn = el('input', {
    type: 'text',
    value: 'g',
    style: 'width:90px',
    'aria-label': 'Regex flags',
  });
  const runBtn = el('button', { type: 'button', class: 'btn btn-primary btn-sm' }, 'Run');
  const testTa = el('textarea', {
    placeholder: 'Test string (max 50 KB)...',
    'data-testid': 'regex-input',
  });
  const countPill = el('span', { class: 'pill pill-info' }, '0 matches');
  const table = el('table', { class: 'data-table', 'data-testid': 'regex-matches' });
  const errorBox = el('div', { class: 'error-banner', hidden: true });

  const run = () => {
    errorBox.hidden = true;
    clearNode(table);
    try {
      const res = testRegex(patIn.value, flagsIn.value, testTa.value);
      countPill.textContent = `${res.matches.length} match${res.matches.length === 1 ? '' : 'es'}${res.truncated ? ' (capped)' : ''}`;
      if (res.matches.length > 0) {
        table.append(
          el(
            'thead',
            {},
            el(
              'tr',
              {},
              el('th', {}, '#'),
              el('th', {}, 'Index'),
              el('th', {}, 'Match'),
              el('th', {}, 'Groups')
            )
          )
        );
        const tbody = el('tbody');
        res.matches.forEach((m, idx) => {
          tbody.append(
            el(
              'tr',
              {},
              el('td', {}, String(idx + 1)),
              el('td', {}, String(m.index)),
              el('td', { style: 'font-family:var(--font-code)' }, m.match),
              el('td', { style: 'font-family:var(--font-code)' }, m.groups.join(', '))
            )
          );
        });
        table.append(tbody);
      }
    } catch (err) {
      countPill.textContent = 'Error';
      errorBox.textContent = (err as Error).message;
      errorBox.hidden = false;
    }
  };

  const debouncedRun = debounce(run);
  patIn.addEventListener('input', debouncedRun);
  flagsIn.addEventListener('input', debouncedRun);
  testTa.addEventListener('input', debouncedRun);
  runBtn.addEventListener('click', run);

  clearCurrentToolFn = () => {
    patIn.value = '';
    testTa.value = '';
    clearNode(table);
    countPill.textContent = '0 matches';
    errorBox.hidden = true;
  };

  container.append(
    el(
      'div',
      { class: 'card row' },
      el('div', { style: 'flex:1' }, patIn),
      flagsIn,
      runBtn,
      countPill
    ),
    errorBox,
    el('div', { class: 'card stack' }, el('h2', { class: 'card-title' }, 'Test String'), testTa),
    el(
      'div',
      { class: 'card stack' },
      el('h2', { class: 'card-title' }, 'Matches & Capture Groups'),
      table
    )
  );
}

/* 9. Cron Expression Explainer */
function renderCron(container: HTMLElement): void {
  const input = el('input', {
    type: 'text',
    placeholder: '*/15 * * * *',
    value: '*/15 * * * *',
    'data-testid': 'cron-input',
  });
  const descBox = el('div', { class: 'code-box', 'data-testid': 'cron-desc' });
  const runsTable = el('table', { class: 'data-table' });
  const errorBox = el('div', { class: 'error-banner', hidden: true });

  const run = () => {
    errorBox.hidden = true;
    clearNode(runsTable);
    if (!input.value.trim()) {
      descBox.textContent = '';
      return;
    }
    try {
      const res = explainCron(input.value);
      descBox.textContent = res.description;
      runsTable.append(
        el('thead', {}, el('tr', {}, el('th', {}, '#'), el('th', {}, 'UTC'), el('th', {}, 'Local')))
      );
      const tbody = el('tbody');
      res.nextRuns.forEach((r, idx) => {
        tbody.append(
          el(
            'tr',
            {},
            el('td', {}, String(idx + 1)),
            el('td', { style: 'font-family:var(--font-code)' }, r.utc),
            el('td', {}, r.local)
          )
        );
      });
      runsTable.append(tbody);
    } catch (err) {
      descBox.textContent = '';
      errorBox.textContent = (err as Error).message;
      errorBox.hidden = false;
    }
  };

  input.addEventListener('input', run);
  clearCurrentToolFn = () => {
    input.value = '';
    descBox.textContent = '';
    clearNode(runsTable);
    errorBox.hidden = true;
  };

  run();
  container.append(
    el(
      'div',
      { class: 'card stack' },
      el('h2', { class: 'card-title' }, '5-Field Cron Expression (min hour dom month dow)'),
      input
    ),
    errorBox,
    el(
      'div',
      { class: 'card stack' },
      el('h2', { class: 'card-title' }, 'Plain-English Schedule'),
      descBox
    ),
    el(
      'div',
      { class: 'card stack' },
      el('h2', { class: 'card-title' }, 'Next 5 Run Times'),
      runsTable
    )
  );
}

/* 10. URL Query Params ↔ JSON */
function renderQuery(container: HTMLElement): void {
  const urlIn = el('input', {
    type: 'text',
    placeholder: 'https://example.com/search?q=dev+utils&tag=a&tag=b',
    'data-testid': 'query-url',
  });
  const jsonTa = el('textarea', {
    placeholder: '{\n  "q": "dev utils"\n}',
    'data-testid': 'query-json',
  });
  const rebuiltPre = el('pre', { class: 'code-box', 'data-testid': 'query-rebuilt' });
  const errorBox = el('div', { class: 'error-banner', hidden: true });

  const fromUrl = () => {
    errorBox.hidden = true;
    const parsed = parseQueryInput(urlIn.value);
    jsonTa.value = JSON.stringify(parsed.json, null, 2);
    rebuiltPre.textContent = buildQueryFromJson(parsed.baseUrl, jsonTa.value);
  };

  const fromJson = () => {
    errorBox.hidden = true;
    try {
      const base = parseQueryInput(urlIn.value).baseUrl;
      rebuiltPre.textContent = buildQueryFromJson(base, jsonTa.value);
    } catch (err) {
      errorBox.textContent = (err as Error).message;
      errorBox.hidden = false;
    }
  };

  urlIn.addEventListener('input', fromUrl);
  jsonTa.addEventListener('input', fromJson);

  clearCurrentToolFn = () => {
    urlIn.value = '';
    jsonTa.value = '';
    rebuiltPre.textContent = '';
    errorBox.hidden = true;
  };

  container.append(
    el(
      'div',
      { class: 'card stack' },
      el('h2', { class: 'card-title' }, 'URL or Query String'),
      urlIn
    ),
    errorBox,
    el('div', { class: 'card stack' }, el('h2', { class: 'card-title' }, 'Editable JSON'), jsonTa),
    el(
      'div',
      { class: 'card stack' },
      el(
        'div',
        { class: 'card-header' },
        el('h2', { class: 'card-title' }, 'Rebuilt URL'),
        createCopyButton(() => rebuiltPre.textContent ?? '', copyText)
      ),
      rebuiltPre
    )
  );
}

/* 11. UUID v4 & Hasher */
function renderHash(container: HTMLElement): void {
  const countIn = el('input', {
    type: 'number',
    value: '5',
    min: '1',
    max: '100',
    style: 'width:84px',
    'aria-label': 'UUID count',
  });
  const genBtn = el(
    'button',
    { type: 'button', class: 'btn btn-primary btn-sm' },
    'Generate UUIDs'
  );
  const uuidPre = el('pre', { class: 'code-box', 'data-testid': 'uuid-output' });

  const hashTa = el('textarea', {
    placeholder: 'Enter text to hash with SHA-256 / SHA-384 / SHA-512...',
    style: 'min-height:96px',
    'data-testid': 'hash-input',
  });
  const hashTable = el('table', { class: 'data-table' });

  const genUuids = () => {
    uuidPre.textContent = generateUuids(Number(countIn.value) || 5).join('\n');
  };

  const runHash = async () => {
    clearNode(hashTable);
    if (!hashTa.value) return;
    const hashes = await hashAll(hashTa.value);
    const tbody = el('tbody');
    for (const [alg, hex] of Object.entries(hashes)) {
      tbody.append(
        el(
          'tr',
          {},
          el('th', { style: 'width:90px' }, alg),
          el('td', { style: 'font-family:var(--font-code)' }, hex),
          el(
            'td',
            { style: 'width:80px' },
            createCopyButton(() => hex, copyText)
          )
        )
      );
    }
    hashTable.append(tbody);
  };

  genBtn.addEventListener('click', genUuids);
  hashTa.addEventListener('input', () => void runHash());

  clearCurrentToolFn = () => {
    uuidPre.textContent = '';
    hashTa.value = '';
    clearNode(hashTable);
  };

  genUuids();
  container.append(
    el(
      'div',
      { class: 'card stack' },
      el(
        'div',
        { class: 'card-header' },
        el('h2', { class: 'card-title' }, 'UUID v4 Generator'),
        el(
          'div',
          { class: 'row' },
          countIn,
          genBtn,
          createCopyButton(() => uuidPre.textContent ?? '', copyText)
        )
      ),
      uuidPre
    ),
    el(
      'div',
      { class: 'card stack' },
      el('h2', { class: 'card-title' }, 'Web Crypto Hasher'),
      hashTa,
      hashTable
    )
  );
}

// Listen for Extension Host messages
window.addEventListener('message', (event: MessageEvent) => {
  const msg = event.data as { action?: string; tool?: ToolId } | undefined;
  if (!msg || typeof msg !== 'object') return;
  if (msg.action === 'navigate' && msg.tool) {
    currentTool = msg.tool;
    saveUiPrefs();
    renderApp();
  } else if (msg.action === 'clearAll') {
    clearCurrentToolFn?.();
  }
});

// Clear sensitive data if tab/panel becomes hidden
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearCurrentToolFn?.();
  }
});

applyTheme();
renderApp();
vscode?.postMessage({ action: 'ready' });
