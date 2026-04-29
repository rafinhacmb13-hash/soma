const $ = (id) => document.getElementById(id);
const currency = (value) => new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL'
}).format(Number(value || 0));

const refs = {
  proposalNumber: $('proposalNumber'),
  proposalDate: $('proposalDate'),
  validityDays: $('validityDays'),
  sellerName: $('sellerName'),
  coverTitle: $('coverTitle'),
  clientName: $('clientName'),
  clientContact: $('clientContact'),
  clientDocument: $('clientDocument'),
  clientPhone: $('clientPhone'),
  clientEmail: $('clientEmail'),
  discountValue: $('discountValue'),
  discountType: $('discountType'),
  extraFee: $('extraFee'),
  paymentTerms: $('paymentTerms'),
  deliveryTerms: $('deliveryTerms'),
  companyEmail: $('companyEmail'),
  notes: $('notes'),
  itemsList: $('itemsList'),
  subtotalLabel: $('subtotalLabel'),
  totalLabel: $('totalLabel'),
  draftsList: $('draftsList'),
  middlePagesHost: $('middlePagesHost'),
  autosaveStatus: $('autosaveStatus'),
  page2TextScale: $('page2TextScale'),
  page2TextScaleValue: $('page2TextScaleValue'),
  appsScriptUrl: $('appsScriptUrl'),
  cloudStatus: $('cloudStatus'),
  syncCloudBtn: $('syncCloudBtn'),
  testCloudBtn: $('testCloudBtn'),
  printBtn: $('printBtn'),
  printBtnTop: $('printBtnTop'),
  emailBtn: $('emailBtn'),
  previewWrap: $('previewWrap'),
  proposalDocument: $('proposalDocument'),
  togglePreviewBtn: $('togglePreviewBtn'),
  previewCollapsedNote: $('previewCollapsedNote')
};

const storageKey = 'somadatta_modelo_padrao_drafts_v8';
const currentDraftKey = 'somadatta_modelo_padrao_current_v8';
const appsScriptUrlKey = 'somadatta_apps_script_url_v1';
const previewCollapsedKey = 'somadatta_preview_collapsed_v1';
const MAX_PAGINATION_PASSES = 260;
const PAGINATION_TOLERANCE_PX = 1;
const PRINT_READY_DELAY_MS = 180;

let autosaveTimer = null;
let hasInitialized = false;
let isSyncingCloud = false;

function safeStorageGet(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    console.warn('Falha ao ler localStorage:', error);
    return fallback;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn('Falha ao salvar localStorage:', error);
    return false;
  }
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    console.warn('Falha ao remover item do localStorage:', error);
  }
}

function setText(el, value) {
  if (el) el.textContent = value;
}

function setStatus(message) {
  setText(refs.autosaveStatus, message);
}

function setCloudStatus(message) {
  setText(refs.cloudStatus, message);
}

function clampPage2Scale(value) {
  const num = Number(value || 1);
  if (!Number.isFinite(num)) return 1;
  return Math.min(1.35, Math.max(0.85, num));
}

function applyPage2TextScale(value) {
  const scale = clampPage2Scale(value);
  if (refs.page2TextScale) refs.page2TextScale.value = scale.toFixed(2);
  if (refs.page2TextScaleValue) refs.page2TextScaleValue.textContent = `${Math.round(scale * 100)}%`;

  document.querySelectorAll('.middle-page').forEach((page) => {
    page.style.setProperty('--page2-scale', String(scale));
  });
}

function todayISO() {
  return new Date().toISOString().split('T')[0];
}

function shortDateBR(value) {
  if (!value) return '--/--/--';
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return '--/--/--';

  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);

  return `${dd}/${mm}/${yy}`;
}

function nowBR() {
  return new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

function generateNumber() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const sequence = String(Math.floor(Math.random() * 900) + 100);
  return `PROP-${year}${month}${day}-${sequence}`;
}

function ensureProposalNumber() {
  const current = refs.proposalNumber.value.trim();
  if (current) return current;
  const generated = generateNumber();
  refs.proposalNumber.value = generated;
  return generated;
}

function parseMargin(value) {
  const raw = String(value || '').trim().replace('%', '').replace(',', '.');
  let num = Number(raw || 0);

  if (!Number.isFinite(num) || num <= 0) return 0;
  if (num > 1 && num <= 100) num /= 100;

  return num;
}

function parseNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeQty(value) {
  const qty = Math.trunc(parseNumber(value, 1));
  return qty > 0 ? qty : 1;
}

function updateItemTitles() {
  const rows = refs.itemsList.querySelectorAll('.item-editor');
  rows.forEach((row, index) => {
    const title = row.querySelector('.item-editor-title');
    if (title) title.textContent = `Item ${index + 1}`;
  });
}

function addItem(item = {}) {
  const template = $('itemTemplate');
  if (!template?.content?.firstElementChild) return;

  const row = template.content.firstElementChild.cloneNode(true);
  const descriptionInput = row.querySelector('.item-description');
  const qtyInput = row.querySelector('.item-qty');
  const costInput = row.querySelector('.item-cost');
  const marginInput = row.querySelector('.item-margin');

  descriptionInput.value = item.description || '';
  qtyInput.value = item.qty ?? 1;
  costInput.value = item.cost ?? item.price ?? 0;
  marginInput.value = item.marginText || item.margin || '0,62';

  row.querySelectorAll('input').forEach((input) => {
    if (input.readOnly) return;
    input.addEventListener('input', onFormChange);
    input.addEventListener('change', onFormChange);
  });

  row.querySelector('.remove-item').addEventListener('click', () => {
    row.remove();

    if (!refs.itemsList.children.length) addItem();

    updateItemTitles();
    updatePreview();
    scheduleAutoSave();
  });

  refs.itemsList.appendChild(row);
  updateItemTitles();
}

function getItems() {
  return Array.from(refs.itemsList.querySelectorAll('.item-editor'))
    .map((row) => {
      const description = row.querySelector('.item-description').value.trim();
      const qty = normalizeQty(row.querySelector('.item-qty').value);
      const cost = Math.max(0, parseNumber(row.querySelector('.item-cost').value, 0));
      const marginText = row.querySelector('.item-margin').value.trim();
      const margin = parseMargin(marginText);
      const price = margin > 0 ? cost / margin : cost;

      row.querySelector('.item-sale').value = currency(price);

      return {
        description,
        qty,
        cost,
        margin,
        marginText,
        price,
        total: qty * price
      };
    })
    .filter((item) => item.description);
}

function calculate() {
  const items = getItems();
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const discountInput = Math.max(0, parseNumber(refs.discountValue.value, 0));
  const discount = refs.discountType.value === 'percent'
    ? subtotal * (discountInput / 100)
    : discountInput;
  const extraFee = Math.max(0, parseNumber(refs.extraFee.value, 0));
  const total = Math.max(0, subtotal - discount + extraFee);

  return { items, subtotal, discount, extraFee, total };
}

function escapeHtml(value) {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderRowsHtml(items) {
  if (!items.length) {
    return `
      <div class="table-row empty-row">
        <div>—</div>
        <div>Nenhum item preenchido</div>
        <div>${currency(0)}</div>
        <div>${currency(0)}</div>
      </div>
    `;
  }

  return items.map((item) => `
    <div class="table-row">
      <div>${item.qty}</div>
      <div>${escapeHtml(item.description)}</div>
      <div>${currency(item.price)}</div>
      <div>${currency(item.total)}</div>
    </div>
  `).join('');
}

function buildMiddlePageHtml({
  items,
  isFirst,
  isLast,
  pageNumber,
  pageCount,
  clientName,
  clientDocument,
  clientContact,
  sellerName,
  paymentTerms,
  deliveryTerms,
  notes,
  validityDays,
  proposalDate,
  total
}) {
  return `
    <article class="a4 middle-page page-break">
      <div class="page-counter">Página ${pageNumber} de ${pageCount + 2}</div>

      <div class="middle-header">
        <img src="logo_azul.png" alt="Somadatta" class="middle-logo" />
      </div>

      ${isFirst ? `
        <div class="proposal-meta-grid">
          <div>
            <span>Cliente</span>
            <strong>${escapeHtml(clientName)}</strong>
          </div>
          <div>
            <span>CNPJ/CPF</span>
            <strong>${escapeHtml(clientDocument)}</strong>
          </div>
          <div>
            <span>Contato</span>
            <strong>${escapeHtml(clientContact)}</strong>
          </div>
          <div>
            <span>Vendedor</span>
            <strong>${escapeHtml(sellerName)}</strong>
          </div>
        </div>

        <div class="intro">
          <p>Prezado(a) Cliente, agradecemos pela oportunidade de apresentar nosso orçamento.</p>
          <p>Nosso objetivo é fornecer soluções personalizadas que ajudem a sua empresa.</p>
        </div>
      ` : `
        <div class="continuation-title">Continuação da proposta • Página ${pageNumber}</div>
      `}

      <div class="table-block no-table-scroll">
        <div class="quote-table head">
          <div>QTD</div>
          <div>PRODUTO/SERVIÇO</div>
          <div>VALOR UNITÁRIO</div>
          <div>VALOR TOTAL</div>
        </div>
        ${renderRowsHtml(items)}
      </div>

      ${isLast ? `
        <div class="totals-area">
          <div class="conditions">
            <div><span>Pagamento</span><strong>${escapeHtml(paymentTerms)}</strong></div>
            <div><span>Prazo de entrega</span><strong>${escapeHtml(deliveryTerms)}</strong></div>
          </div>
          <div class="total-box">
            <span>Valor Total:</span>
            <strong>${currency(total)}</strong>
          </div>
        </div>

        <div class="note-message">
          <p>Estamos à disposição para qualquer ajuste no orçamento. Agradecemos a oportunidade e aguardamos seu retorno.</p>
          <p>${escapeHtml(notes)}</p>
        </div>

        <div class="bottom-line">
          <strong>Proposta válida por ${escapeHtml(validityDays)} dias.</strong>
          <strong>DATA: ${escapeHtml(proposalDate)}</strong>
        </div>
      ` : `
        <div class="middle-spacer"></div>
        <div class="continuation-footer">Continua na próxima página</div>
      `}
    </article>
  `;
}

function getPageContext(calc) {
  return {
    clientName: refs.clientName.value.trim() || 'Cliente não informado',
    clientDocument: refs.clientDocument.value.trim() || '—',
    clientContact: refs.clientContact.value.trim() || '—',
    sellerName: refs.sellerName.value.trim() || 'Equipe Comercial Somadatta',
    paymentTerms: refs.paymentTerms.value.trim() || 'A combinar',
    deliveryTerms: refs.deliveryTerms.value.trim() || '7 à 15 dias úteis',
    notes: refs.notes.value.trim() || 'Sem observações adicionais.',
    validityDays: refs.validityDays.value || '7',
    proposalDate: shortDateBR(refs.proposalDate.value),
    total: calc.total,
    page2Scale: clampPage2Scale(refs.page2TextScale?.value || 1)
  };
}

function chunkItemsByCapacity(items, size) {
  if (!items.length) return [[]];
  const chunks = [];

  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }

  return chunks;
}

function createInitialPageGroups(items, context) {
  if (!items.length) return [[]];

  // Coloca todos os itens inicialmente na primeira pagina do miolo.
  // O rebalanceamento abaixo mede o HTML real e move apenas o que nao couber.
  // Isso elimina o espaco branco grande entre paginas sem voltar a cortar produtos no PDF.
  return [items.slice()];
}

function renderPageGroups(groups, context) {
  const pageCount = groups.length;

  refs.middlePagesHost.innerHTML = groups.map((items, index) => buildMiddlePageHtml({
    ...context,
    items,
    isFirst: index === 0,
    isLast: index === pageCount - 1,
    pageNumber: index + 2,
    pageCount
  })).join('');

  applyPage2TextScale(context.page2Scale);
}

function getMiddlePageElements() {
  return Array.from(refs.middlePagesHost.querySelectorAll('.middle-page'));
}

function pageHasOverflow(pageEl) {
  if (!pageEl) return false;
  return pageEl.scrollHeight > (pageEl.clientHeight + PAGINATION_TOLERANCE_PX);
}

function compactPageGroups(groups) {
  const nextGroups = groups.filter((group, index) => {
    if (!Array.isArray(group)) return false;
    return group.length || index === groups.length - 1;
  });

  if (!nextGroups.length) return [[]];
  return nextGroups;
}

function rebalancePageGroups(initialGroups, context) {
  let groups = initialGroups.map((group) => group.slice());

  for (let pass = 0; pass < MAX_PAGINATION_PASSES; pass += 1) {
    renderPageGroups(groups, context);
    const pages = getMiddlePageElements();
    let movedItem = false;

    for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
      const pageEl = pages[pageIndex];
      if (!pageHasOverflow(pageEl)) continue;

      const currentGroup = groups[pageIndex] || [];

      if (currentGroup.length > 1) {
        const itemToMove = currentGroup.pop();
        if (!groups[pageIndex + 1]) groups[pageIndex + 1] = [];
        groups[pageIndex + 1].unshift(itemToMove);
        groups = compactPageGroups(groups);
        movedItem = true;
        break;
      }

      // Caso extremo: uma descrição muito grande ainda não cabe na última página com rodapé.
      // Empurra as condições finais para uma página adicional e preserva o item sem corte.
      if (pageIndex === pages.length - 1 && currentGroup.length === 1) {
        groups.push([]);
        movedItem = true;
        break;
      }
    }

    if (!movedItem) break;
  }

  renderPageGroups(groups, context);
  return groups;
}

function renderMiddlePages(calc) {
  const context = getPageContext(calc);
  const initialGroups = createInitialPageGroups(calc.items, context);
  rebalancePageGroups(initialGroups, context);
}

function updatePreview() {
  const calc = calculate();

  setText(refs.subtotalLabel, currency(calc.subtotal));
  setText(refs.totalLabel, currency(calc.total));
  renderMiddlePages(calc);
}

function collectData() {
  const calc = calculate();
  const proposalNumber = ensureProposalNumber();

  return {
    proposalNumber,
    proposalDate: refs.proposalDate.value,
    validityDays: refs.validityDays.value,
    sellerName: refs.sellerName.value.trim(),
    coverTitle: refs.coverTitle.value.trim(),
    clientName: refs.clientName.value.trim(),
    clientContact: refs.clientContact.value.trim(),
    clientDocument: refs.clientDocument.value.trim(),
    clientPhone: refs.clientPhone.value.trim(),
    clientEmail: refs.clientEmail.value.trim(),
    discountValue: refs.discountValue.value,
    discountType: refs.discountType.value,
    extraFee: refs.extraFee.value,
    paymentTerms: refs.paymentTerms.value.trim(),
    deliveryTerms: refs.deliveryTerms.value.trim(),
    companyEmail: refs.companyEmail.value.trim(),
    notes: refs.notes.value.trim(),
    page2TextScale: clampPage2Scale(refs.page2TextScale?.value || 1),
    items: calc.items,
    total: calc.total,
    updatedAt: new Date().toISOString()
  };
}

function fillForm(data) {
  refs.proposalNumber.value = data.proposalNumber || generateNumber();
  refs.proposalDate.value = data.proposalDate || todayISO();
  refs.validityDays.value = data.validityDays || 7;
  refs.sellerName.value = data.sellerName || 'Rafael Wenzel';
  refs.coverTitle.value = data.coverTitle || 'Proposta Comercial de Equipamento';
  refs.clientName.value = data.clientName || '';
  refs.clientContact.value = data.clientContact || '';
  refs.clientDocument.value = data.clientDocument || '';
  refs.clientPhone.value = data.clientPhone || '';
  refs.clientEmail.value = data.clientEmail || '';
  refs.discountValue.value = data.discountValue ?? 0;
  refs.discountType.value = data.discountType || 'value';
  refs.extraFee.value = data.extraFee ?? 0;
  refs.paymentTerms.value = data.paymentTerms || 'A combinar';
  refs.deliveryTerms.value = data.deliveryTerms || '7 à 15 dias úteis';
  refs.companyEmail.value = data.companyEmail || 'comercial@somadatta.com.br';
  refs.notes.value = data.notes || '';
  applyPage2TextScale(data.page2TextScale ?? 1);

  refs.itemsList.innerHTML = '';
  (Array.isArray(data.items) && data.items.length
    ? data.items
    : [{ description: '', qty: 1, cost: 0, margin: '0,62' }]
  ).forEach(addItem);

  updateItemTitles();
  updatePreview();
}

function loadDrafts() {
  return safeStorageGet(storageKey, []) || [];
}

function saveAppsScriptUrl() {
  const url = refs.appsScriptUrl.value.trim();
  safeStorageSet(appsScriptUrlKey, url);
  updateCloudModeStatus();
}

function getAppsScriptUrl() {
  return String(refs.appsScriptUrl.value || '').trim();
}

function updateCloudModeStatus() {
  const url = getAppsScriptUrl();
  if (!url) {
    setCloudStatus('Banco local ativo');
  } else if (!isSyncingCloud) {
    setCloudStatus('Apps Script configurado');
  }
}

async function fetchRemoteJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  let data;

  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(text || 'Resposta inválida do Apps Script.');
  }

  if (!response.ok || data?.ok === false) {
    throw new Error(data?.message || 'Falha na comunicação com o Apps Script.');
  }

  return data;
}

async function saveDraftRemote(data) {
  const url = getAppsScriptUrl();
  if (!url) return;

  isSyncingCloud = true;
  setCloudStatus('Salvando no Apps Script...');

  try {
    await fetchRemoteJson(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'save',
        data
      })
    });

    setCloudStatus(`Apps Script salvo às ${nowBR()}`);
  } finally {
    isSyncingCloud = false;
  }
}

async function deleteDraftRemote(proposalNumber) {
  const url = getAppsScriptUrl();
  if (!url) return;

  isSyncingCloud = true;
  setCloudStatus('Removendo do Apps Script...');

  try {
    await fetchRemoteJson(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'delete',
        proposalNumber
      })
    });

    setCloudStatus(`Apps Script atualizado às ${nowBR()}`);
  } finally {
    isSyncingCloud = false;
  }
}

function normalizeRemoteDrafts(items) {
  return (items || [])
    .map((item) => item.data || item)
    .filter((item) => item && item.proposalNumber);
}

async function syncDraftsFromRemote() {
  const url = getAppsScriptUrl();
  if (!url) {
    alert('Cole a URL do Web App do Apps Script para sincronizar.');
    return;
  }

  isSyncingCloud = true;
  setCloudStatus('Sincronizando com Apps Script...');

  try {
    const result = await fetchRemoteJson(`${url}?action=list`);
    const remoteDrafts = normalizeRemoteDrafts(result.drafts);
    safeStorageSet(storageKey, remoteDrafts);
    renderDrafts();
    setCloudStatus(`Sincronizado às ${nowBR()}`);
  } catch (error) {
    console.error(error);
    setCloudStatus('Falha na sincronização');
    alert(`Não foi possível sincronizar: ${error.message}`);
  } finally {
    isSyncingCloud = false;
  }
}

async function testCloudConnection() {
  const url = getAppsScriptUrl();
  if (!url) {
    alert('Cole a URL do Web App do Apps Script para testar.');
    return;
  }

  isSyncingCloud = true;
  setCloudStatus('Testando conexão...');

  try {
    await fetchRemoteJson(`${url}?action=ping`);
    setCloudStatus(`Conexão OK às ${nowBR()}`);
    alert('Conexão com Apps Script OK.');
  } catch (error) {
    console.error(error);
    setCloudStatus('Falha na conexão');
    alert(`Falha na conexão: ${error.message}`);
  } finally {
    isSyncingCloud = false;
  }
}

function persistDraft(data, silent = true) {
  const drafts = loadDrafts();
  const index = drafts.findIndex((draft) => draft.proposalNumber === data.proposalNumber);

  if (index >= 0) drafts[index] = data;
  else drafts.unshift(data);

  safeStorageSet(storageKey, drafts);
  safeStorageSet(currentDraftKey, data);
  renderDrafts();

  if (silent) {
    setStatus(`Rascunho salvo automaticamente às ${nowBR()}`);
  } else {
    setStatus(`Rascunho salvo às ${nowBR()}`);
    alert('Rascunho salvo com sucesso.');
  }

  saveDraftRemote(data).catch((error) => {
    console.error(error);
    setCloudStatus('Falha ao salvar no Apps Script');
  });
}

function saveDraft(silent = false) {
  const data = collectData();
  persistDraft(data, silent);
  updatePreview();
}

function scheduleAutoSave() {
  if (!hasInitialized) return;

  clearTimeout(autosaveTimer);
  setStatus('Salvando rascunho...');

  autosaveTimer = setTimeout(() => saveDraft(true), 700);
}

function renderDrafts() {
  const drafts = loadDrafts();
  refs.draftsList.innerHTML = '';

  if (!drafts.length) {
    refs.draftsList.innerHTML = '<div class="draft"><strong>Nenhum rascunho salvo</strong><span>O sistema salvará automaticamente o que você editar.</span></div>';
    return;
  }

  drafts.forEach((draft) => {
    const draftEl = document.createElement('div');
    draftEl.className = 'draft';

    const when = draft.updatedAt
      ? new Date(draft.updatedAt).toLocaleString('pt-BR')
      : 'sem data';

    draftEl.innerHTML = `
      <strong>${escapeHtml(draft.proposalNumber)} • ${escapeHtml(draft.clientName || 'Cliente não informado')}</strong>
      <span>Total ${currency(draft.total || 0)} • ${escapeHtml(when)}</span>
      <div class="draft-actions">
        <button data-action="load" data-id="${escapeHtml(draft.proposalNumber)}">Abrir</button>
        <button data-action="delete" data-id="${escapeHtml(draft.proposalNumber)}">Excluir</button>
      </div>
    `;

    refs.draftsList.appendChild(draftEl);
  });

  refs.draftsList.querySelectorAll('button').forEach((button) => {
    button.addEventListener('click', () => {
      const drafts = loadDrafts();
      const id = button.dataset.id;
      const action = button.dataset.action;

      if (action === 'load') {
        const found = drafts.find((draft) => draft.proposalNumber === id);

        if (found) {
          fillForm(found);
          safeStorageSet(currentDraftKey, found);
          setStatus(`Rascunho carregado às ${nowBR()}`);
        }
      }

      if (action === 'delete') {
        const nextDrafts = drafts.filter((draft) => draft.proposalNumber !== id);
        safeStorageSet(storageKey, nextDrafts);

        const current = safeStorageGet(currentDraftKey, null);
        if (current?.proposalNumber === id) safeStorageRemove(currentDraftKey);

        renderDrafts();
        setStatus('Rascunho excluído');

        deleteDraftRemote(id).catch((error) => {
          console.error(error);
          setCloudStatus('Falha ao remover do Apps Script');
        });
      }
    });
  });
}

function setPreviewCollapsed(collapsed) {
  if (!refs.previewWrap || !refs.togglePreviewBtn) return;

  refs.previewWrap.classList.toggle('preview-collapsed', collapsed);
  refs.togglePreviewBtn.textContent = collapsed ? 'Mostrar prévia' : 'Ocultar prévia';

  if (refs.previewCollapsedNote) {
    refs.previewCollapsedNote.hidden = !collapsed;
  }

  safeStorageSet(previewCollapsedKey, collapsed);
}

function restorePreviewState() {
  const savedState = safeStorageGet(previewCollapsedKey, null);
  const defaultCollapsed = window.innerWidth <= 880;

  setPreviewCollapsed(savedState === null ? defaultCollapsed : Boolean(savedState));
}

async function waitForPrintAssets() {
  try {
    if (document.fonts?.ready) await document.fonts.ready;
  } catch (error) {
    console.warn('Fontes ainda não prontas:', error);
  }

  const images = Array.from(document.images || []);
  await Promise.all(images.map((img) => {
    if (img.complete) return Promise.resolve();
    return new Promise((resolve) => {
      img.addEventListener('load', resolve, { once: true });
      img.addEventListener('error', resolve, { once: true });
    });
  }));

  await new Promise((resolve) => setTimeout(resolve, PRINT_READY_DELAY_MS));
}

async function saveAndPrint() {
  saveDraft(true);
  updatePreview();
  setStatus(`Preparando PDF às ${nowBR()}`);

  const wasCollapsed = refs.previewWrap?.classList.contains('preview-collapsed');
  if (wasCollapsed) setPreviewCollapsed(false);

  await waitForPrintAssets();
  updatePreview();

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      window.print();
      if (wasCollapsed && window.innerWidth <= 880) {
        setTimeout(() => setPreviewCollapsed(true), 300);
      }
    });
  });
}

function openEmailClient() {
  saveDraft(true);

  const data = collectData();
  const subject = encodeURIComponent(`Proposta Comercial ${data.proposalNumber}`);
  const body = encodeURIComponent(
    `Olá${data.clientContact ? `, ${data.clientContact}` : ''}.\n\n` +
    `Segue a proposta comercial${data.clientName ? ` referente a ${data.clientName}` : ''}.\n` +
    `Valor total: ${currency(data.total)}\n\n` +
    `Atenciosamente,\n${data.sellerName || 'Rafael Wenzel'}\n${data.companyEmail || 'comercial@somadatta.com.br'}`
  );

  const mailto = `mailto:${encodeURIComponent(data.clientEmail || '')}?subject=${subject}&body=${body}`;
  window.location.href = mailto;
}

function loadSample() {
  fillForm({
    proposalNumber: generateNumber(),
    proposalDate: todayISO(),
    validityDays: 7,
    sellerName: 'Rafael Wenzel',
    coverTitle: 'Proposta Comercial de Equipamento',
    clientName: 'Cliente Exemplo LTDA',
    clientContact: 'Departamento de Compras',
    clientDocument: '00.000.000/0001-00',
    clientPhone: '(47) 99999-9999',
    clientEmail: 'compras@cliente.com.br',
    discountValue: 0,
    discountType: 'value',
    extraFee: 0,
    paymentTerms: '30/60 dias',
    deliveryTerms: '7 à 15 dias úteis',
    companyEmail: 'comercial@somadatta.com.br',
    notes: 'Instalação e configuração inclusas. Valores sujeitos à disponibilidade de estoque.',
    page2TextScale: 1,
    items: [
      { description: 'Notebook corporativo Dell Latitude', qty: 2, cost: 4200, margin: '0,62' },
      { description: 'Monitor LED 24" Full HD', qty: 2, cost: 980, margin: '0,62' },
      { description: 'Serviço de instalação e configuração', qty: 1, cost: 650, margin: '0,62' },
      { description: 'Mouse sem fio', qty: 6, cost: 75, margin: '0,62' },
      { description: 'Teclado sem fio', qty: 6, cost: 120, margin: '0,62' },
      { description: 'Licença Microsoft 365', qty: 6, cost: 380, margin: '0,62' },
      { description: 'Nobreak 1200VA', qty: 2, cost: 790, margin: '0,62' },
      { description: 'Cabo HDMI', qty: 6, cost: 18, margin: '0,62' },
      { description: 'Suporte de monitor', qty: 2, cost: 210, margin: '0,62' },
      { description: 'SSD NVMe 1TB', qty: 4, cost: 380, margin: '0,62' },
      { description: 'Memória DDR4 16GB', qty: 4, cost: 165, margin: '0,62' },
      { description: 'Serviço de migração de dados', qty: 1, cost: 850, margin: '0,62' }
    ]
  });

  scheduleAutoSave();
}

function newProposal() {
  fillForm({
    proposalNumber: generateNumber(),
    proposalDate: todayISO(),
    validityDays: 7,
    sellerName: 'Rafael Wenzel',
    coverTitle: 'Proposta Comercial de Equipamento',
    paymentTerms: 'A combinar',
    deliveryTerms: '7 à 15 dias úteis',
    companyEmail: 'comercial@somadatta.com.br',
    page2TextScale: 1,
    items: [{ description: '', qty: 1, cost: 0, margin: '0,62' }]
  });

  scheduleAutoSave();
}

function focusLastItem() {
  const rows = refs.itemsList.querySelectorAll('.item-editor');
  rows[rows.length - 1]?.querySelector('.item-description')?.focus();
}

function onFormChange() {
  updatePreview();
  scheduleAutoSave();
}

function bind() {
  document.querySelectorAll('input, textarea, select').forEach((input) => {
    input.addEventListener('input', onFormChange);
    input.addEventListener('change', onFormChange);
  });

  refs.appsScriptUrl?.addEventListener('input', saveAppsScriptUrl);
  refs.testCloudBtn?.addEventListener('click', testCloudConnection);
  refs.syncCloudBtn?.addEventListener('click', syncDraftsFromRemote);

  $('addItemBtn').addEventListener('click', () => {
    addItem();
    updatePreview();
    scheduleAutoSave();
    focusLastItem();
  });

  $('sampleBtn').addEventListener('click', loadSample);
  $('newBtn').addEventListener('click', newProposal);
  $('saveBtn').addEventListener('click', () => saveDraft(false));
  refs.printBtn?.addEventListener('click', saveAndPrint);
  refs.printBtnTop?.addEventListener('click', saveAndPrint);
  refs.emailBtn?.addEventListener('click', openEmailClient);

  refs.page2TextScale?.addEventListener('input', () => {
    applyPage2TextScale(refs.page2TextScale.value);
    updatePreview();
    scheduleAutoSave();
  });

  $('textScaleDownBtn')?.addEventListener('click', () => {
    const next = clampPage2Scale((Number(refs.page2TextScale?.value || 1) - 0.05).toFixed(2));
    applyPage2TextScale(next);
    updatePreview();
    scheduleAutoSave();
  });

  $('textScaleUpBtn')?.addEventListener('click', () => {
    const next = clampPage2Scale((Number(refs.page2TextScale?.value || 1) + 0.05).toFixed(2));
    applyPage2TextScale(next);
    updatePreview();
    scheduleAutoSave();
  });

  refs.togglePreviewBtn?.addEventListener('click', () => {
    const isCollapsed = refs.previewWrap?.classList.contains('preview-collapsed');
    setPreviewCollapsed(!isCollapsed);
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 880 && refs.previewWrap?.classList.contains('preview-collapsed')) {
      setPreviewCollapsed(false);
    }

    updatePreview();
  });

  window.addEventListener('beforeprint', updatePreview);
}

async function init() {
  bind();

  refs.appsScriptUrl.value = safeStorageGet(appsScriptUrlKey, '') || '';
  updateCloudModeStatus();
  restorePreviewState();

  hasInitialized = true;

  const current = safeStorageGet(currentDraftKey, null);

  if (current) {
    try {
      fillForm(current);
      setStatus(`Rascunho restaurado às ${nowBR()}`);
    } catch (error) {
      console.warn('Falha ao restaurar rascunho atual:', error);
      newProposal();
    }
  } else {
    newProposal();
  }

  renderDrafts();
  saveDraft(true);

  if (getAppsScriptUrl()) {
    syncDraftsFromRemote().catch((error) => {
      console.warn('Falha ao sincronizar no carregamento:', error);
    });
  }
}

init();
