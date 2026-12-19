<script setup lang="ts">
import { computed, ref } from 'vue'

type DemoName =
  | 'sheets'
  | 'drive'
  | 'docs'
  | 'html'
  | 'properties'
  | 'cache'
  | 'lock'
  | 'utilities'
  | 'mail'
  | 'urlfetch'

const props = withDefaults(
  defineProps<{
    demo: DemoName
    lang?: 'id' | 'en'
    caption?: string
  }>(),
  {
    lang: 'id',
    caption: ''
  }
)

const isEn = computed(() => props.lang === 'en')

// 1. SpreadsheetApp simulator
interface SheetRow {
  id: string
  item: string
  stock: number
  status: string
}
const initialRows = (): SheetRow[] => [
  { id: 'PRD-01', item: 'Keyboard 75%', stock: 12, status: isEn.value ? 'Available' : 'Tersedia' },
  { id: 'PRD-02', item: 'USB-C Hub', stock: 4, status: isEn.value ? 'Low Stock' : 'Menipis' },
  { id: 'PRD-03', item: 'Laptop Stand', stock: 9, status: isEn.value ? 'Available' : 'Tersedia' }
]
const sheetRows = ref<SheetRow[]>(initialRows())
const sheetHighlight = ref<'none' | 'all' | 'cell' | 'newrow'>('none')
const sheetLog = ref('')

function runGetValues() {
  sheetHighlight.value = 'all'
  const matrix = [
    ['ID', isEn.value ? 'Product' : 'Produk', isEn.value ? 'Stock' : 'Stok', 'Status'],
    ...sheetRows.value.map((r) => [r.id, r.item, r.stock, r.status])
  ]
  sheetLog.value = `getDataRange().getValues() => ${JSON.stringify(matrix)}`
}

function runAppendRow() {
  const nextNum = String(sheetRows.value.length + 1).padStart(2, '0')
  sheetRows.value.push({
    id: `PRD-${nextNum}`,
    item: 'Mouse Wireless',
    stock: 15,
    status: isEn.value ? 'Available' : 'Tersedia'
  })
  sheetHighlight.value = 'newrow'
  sheetLog.value = `sheet.appendRow(["PRD-${nextNum}", "Mouse Wireless", 15, "${isEn.value ? 'Available' : 'Tersedia'}"])`
}

function runSetValue() {
  if (sheetRows.value[1]) {
    sheetRows.value[1].stock = 0
    sheetRows.value[1].status = isEn.value ? 'Out of Stock' : 'Habis'
  }
  sheetHighlight.value = 'cell'
  sheetLog.value = `sheet.getRange(3, 3, 1, 2).setValues([[0, "${isEn.value ? 'Out of Stock' : 'Habis'}"]])`
}

function resetSheet() {
  sheetRows.value = initialRows()
  sheetHighlight.value = 'none'
  sheetLog.value = ''
}

// 2. DriveApp simulator
interface DriveEntry {
  id: string
  name: string
  kind: 'folder' | 'pdf' | 'sheet'
  size: string
  publicView: boolean
}
const initialDrive = (): DriveEntry[] => [
  { id: '1aBc_Folder', name: '2026-11', kind: 'folder', size: 'Folder', publicView: false },
  { id: '1xYz_Sheet', name: 'Database_Order.gsheet', kind: 'sheet', size: '48 KB', publicView: false },
  { id: '1qWe_Pdf01', name: 'invoice-001.pdf', kind: 'pdf', size: '124 KB', publicView: false }
]
const driveItems = ref<DriveEntry[]>(initialDrive())
const driveLog = ref('')

function driveCreateFolder() {
  if (!driveItems.value.some((i) => i.name === '2026-12')) {
    driveItems.value.unshift({
      id: '1mNb_Folder',
      name: '2026-12',
      kind: 'folder',
      size: 'Folder',
      publicView: false
    })
  }
  driveLog.value = 'root.createFolder("2026-12") => Folder ID: 1mNb_Folder'
}

function driveCreateFile() {
  const count = driveItems.value.filter((i) => i.kind === 'pdf').length + 1
  const num = String(count).padStart(3, '0')
  driveItems.value.push({
    id: `1pDf_${num}`,
    name: `invoice-${num}.pdf`,
    kind: 'pdf',
    size: '132 KB',
    publicView: false
  })
  driveLog.value = `folder.createFile(blob) => invoice-${num}.pdf`
}

function driveToggleShare() {
  const target = driveItems.value.find((i) => i.kind === 'pdf')
  if (target) {
    target.publicView = !target.publicView
    driveLog.value = target.publicView
      ? `file.setSharing(ANYONE_WITH_LINK, VIEW) => https://drive.google.com/file/d/${target.id}/view`
      : 'file.setSharing(PRIVATE, NONE)'
  }
}

function resetDrive() {
  driveItems.value = initialDrive()
  driveLog.value = ''
}

// 3. DocumentApp simulator
const docStage = ref<'template' | 'replaced' | 'pdf'>('template')
const PH_NAME = '{{NAMA}}'
const PH_INV = '{{NOMOR}}'
const PH_TOTAL = '{{TOTAL}}'
const PH_DATE = '{{TANGGAL}}'

// 4. HtmlService simulator
const webName = ref('Rina Kusuma')
const webDept = ref('Finance')
const webState = ref<'idle' | 'loading' | 'done'>('idle')
const webResult = ref('')

function simulateScriptRun() {
  webState.value = 'loading'
  webResult.value = ''
  setTimeout(() => {
    webState.value = 'done'
    webResult.value = isEn.value
      ? `Saved "${webName.value || 'Guest'}" (${webDept.value}) to Google Sheets row #14!`
      : `Data "${webName.value || 'Tamu'}" (${webDept.value}) berhasil disimpan ke baris #14 Google Sheets!`
  }, 450)
}

// 5. PropertiesService simulator
interface PropEntry {
  key: string
  val: string
  secret?: boolean
}
const propsList = ref<PropEntry[]>([
  { key: 'SHEET_ID', val: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs' },
  { key: 'DRIVE_FOLDER_ID', val: '19kLmNoPqRsTuVwXyZ0123456' },
  { key: 'APP_SECRET', val: 's3cr3t_h4sh_s4lt_2026', secret: true }
])
const revealSecret = ref(false)
const propLog = ref('')

function addSampleProp() {
  if (!propsList.value.some((p) => p.key === 'ADMIN_EMAIL')) {
    propsList.value.push({ key: 'ADMIN_EMAIL', val: 'admin@domain.com' })
  }
  propLog.value = 'props.setProperty("ADMIN_EMAIL", "admin@domain.com")'
}

function readSecretProp() {
  propLog.value = 'props.getProperty("SHEET_ID") => "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs"'
}

function resetProps() {
  propsList.value = propsList.value.filter((p) => p.key !== 'ADMIN_EMAIL')
  propLog.value = ''
}

// 6. CacheService simulator
const cacheValue = ref<string | null>('{"user":"rina@mail.com","role":"admin"}')
const cacheTtl = ref(1800)
const cacheLog = ref('')

function cachePut() {
  cacheValue.value = '{"user":"rina@mail.com","role":"admin"}'
  cacheTtl.value = 1800
  cacheLog.value = 'cache.put("sess_9f8a2c", json, 1800) => OK (TTL 30m)'
}

function cacheGet() {
  cacheLog.value = cacheValue.value
    ? `CACHE HIT => ${cacheValue.value}`
    : 'CACHE MISS => null (redirect to login)'
}

function cacheRemove() {
  cacheValue.value = null
  cacheTtl.value = 0
  cacheLog.value = 'cache.remove("sess_9f8a2c") => Session cleared'
}

// 7. LockService simulator
const lockEnabled = ref(true)
const lockState = ref<'idle' | 'done'>('idle')

// 8. Utilities simulator
const utilTab = ref<'date' | 'uuid' | 'sha256' | 'base64'>('date')
const utilSamples = computed(() => ({
  date: {
    call: 'Utilities.formatDate(new Date(), "Asia/Jakarta", "dd MMM yyyy HH:mm")',
    out: '18 Dec 2026 15:45'
  },
  uuid: {
    call: 'Utilities.getUuid()',
    out: 'f47ac10b-58cc-4372-a567-0e02b2c3d479'
  },
  sha256: {
    call: 'Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, "rahasia+salt")',
    out: '8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4'
  },
  base64: {
    call: 'Utilities.newBlob(Utilities.base64Decode(b64), "application/pdf", "bukti.pdf")',
    out: 'Blob { name: "bukti.pdf", contentType: "application/pdf", bytes: 42180 }'
  }
}))

// 9. Session & MailApp simulator
const mailQuota = ref(100)
const mailSent = ref(false)
function sendSimMail() {
  if (mailQuota.value > 0) {
    mailQuota.value -= 1
    mailSent.value = true
  }
}

// 10. UrlFetchApp simulator
const fetchMethod = ref<'GET' | 'POST'>('GET')
const fetchPreview = computed(() =>
  fetchMethod.value === 'GET'
    ? {
        url: 'https://api.example.com/v1/orders?status=paid',
        status: '200 OK',
        body: '{\n  "total": 2,\n  "data": [\n    { "id": "ORD-101", "amount": 250000 },\n    { "id": "ORD-102", "amount": 490000 }\n  ]\n}'
      }
    : {
        url: 'https://api.example.com/v1/notify',
        status: '201 Created',
        body: '{\n  "ok": true,\n  "messageId": "msg_9821",\n  "sentAt": "2026-12-18T08:45:00Z"\n}'
      }
)
</script>

<template>
  <figure class="vp-raw gas-preview">
    <div class="gp-bar">
      <div class="gp-dots" aria-hidden="true">
        <span class="gp-dot gp-dot-r" />
        <span class="gp-dot gp-dot-y" />
        <span class="gp-dot gp-dot-g" />
      </div>
      <span class="gp-title">{{ caption || (isEn ? 'Visual UI Simulation' : 'Simulasi Visual UI') }}</span>
      <span class="gp-badge">{{ demo }}</span>
    </div>

    <!-- 1. SPREADSHEETAPP -->
    <div v-if="demo === 'sheets'" class="gp-body">
      <div class="gp-toolbar">
        <button type="button" class="gp-btn gp-btn-primary" @click="runGetValues">getValues()</button>
        <button type="button" class="gp-btn" @click="runAppendRow">appendRow()</button>
        <button type="button" class="gp-btn" @click="runSetValue">setValues() C3:D3</button>
        <button type="button" class="gp-btn gp-btn-ghost" @click="resetSheet">Reset</button>
      </div>
      <div class="gp-gsheet">
        <div class="gp-gs-head">
          <span class="gp-gs-icon">S</span>
          <strong>Inventaris_Toko</strong>
          <span class="gp-gs-fx">fx</span>
          <span class="gp-gs-formula">{{ sheetLog || 'Sheet: Produk (A1:D4)' }}</span>
        </div>
        <div class="gp-table-wrap">
          <table class="gp-sheet-tbl">
            <thead>
              <tr>
                <th class="gp-row-num" />
                <th>A</th>
                <th>B</th>
                <th>C</th>
                <th>D</th>
              </tr>
            </thead>
            <tbody>
              <tr :class="{ 'is-sel': sheetHighlight === 'all' }">
                <td class="gp-row-num">1</td>
                <td><strong>ID</strong></td>
                <td><strong>{{ isEn ? 'Product' : 'Produk' }}</strong></td>
                <td><strong>{{ isEn ? 'Stock' : 'Stok' }}</strong></td>
                <td><strong>Status</strong></td>
              </tr>
              <tr
                v-for="(row, idx) in sheetRows"
                :key="row.id"
                :class="{
                  'is-sel': sheetHighlight === 'all',
                  'is-new': sheetHighlight === 'newrow' && idx === sheetRows.length - 1
                }"
              >
                <td class="gp-row-num">{{ idx + 2 }}</td>
                <td class="gp-mono">{{ row.id }}</td>
                <td>{{ row.item }}</td>
                <td class="gp-num" :class="{ 'is-cell': sheetHighlight === 'cell' && idx === 1 }">{{ row.stock }}</td>
                <td :class="{ 'is-cell': sheetHighlight === 'cell' && idx === 1 }">
                  <span class="gp-chip" :class="row.stock === 0 ? 'gp-chip-err' : row.stock <= 4 ? 'gp-chip-warn' : 'gp-chip-ok'">
                    {{ row.status }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="gp-gs-tabs">
          <span class="gp-gs-tab is-active">Produk</span>
          <span class="gp-gs-tab">Log</span>
        </div>
      </div>
    </div>

    <!-- 2. DRIVEAPP -->
    <div v-else-if="demo === 'drive'" class="gp-body">
      <div class="gp-toolbar">
        <button type="button" class="gp-btn gp-btn-primary" @click="driveCreateFolder">createFolder("2026-12")</button>
        <button type="button" class="gp-btn" @click="driveCreateFile">createFile(blob)</button>
        <button type="button" class="gp-btn" @click="driveToggleShare">setSharing()</button>
        <button type="button" class="gp-btn gp-btn-ghost" @click="resetDrive">Reset</button>
      </div>
      <div class="gp-drive-box">
        <div class="gp-drive-crumb">My Drive &gt; <strong>Arsip_Aplikasi</strong></div>
        <div class="gp-drive-grid">
          <div v-for="item in driveItems" :key="item.id" class="gp-drive-card">
            <div class="gp-drive-icon" :class="`is-${item.kind}`">
              {{ item.kind === 'folder' ? 'DIR' : item.kind === 'pdf' ? 'PDF' : 'XLS' }}
            </div>
            <div class="gp-drive-info">
              <div class="gp-drive-name">{{ item.name }}</div>
              <div class="gp-drive-meta">{{ item.size }} · <code>{{ item.id }}</code></div>
            </div>
            <span class="gp-chip" :class="item.publicView ? 'gp-chip-ok' : 'gp-chip-muted'">
              {{ item.publicView ? (isEn ? 'Link View' : 'Publik (Link)') : 'Private' }}
            </span>
          </div>
        </div>
        <div v-if="driveLog" class="gp-console">{{ driveLog }}</div>
      </div>
    </div>

    <!-- 3. DOCUMENTAPP -->
    <div v-else-if="demo === 'docs'" class="gp-body">
      <div class="gp-toolbar">
        <button type="button" class="gp-btn" :class="{ 'gp-btn-primary': docStage === 'template' }" @click="docStage = 'template'">
          1. Template Docs
        </button>
        <button type="button" class="gp-btn" :class="{ 'gp-btn-primary': docStage === 'replaced' }" @click="docStage = 'replaced'">
          2. replaceText()
        </button>
        <button type="button" class="gp-btn" :class="{ 'gp-btn-primary': docStage === 'pdf' }" @click="docStage = 'pdf'">
          3. getAs("application/pdf")
        </button>
      </div>
      <div class="gp-doc-paper" :class="{ 'is-pdf': docStage === 'pdf' }">
        <div class="gp-doc-top">
          <span class="gp-doc-badge">{{ docStage === 'pdf' ? 'PDF EXPORT READY' : 'GOOGLE DOCS' }}</span>
          <span class="gp-mono">{{ docStage === 'pdf' ? 'Invoice_INV-2026-088.pdf' : 'Template_Invoice.gdoc' }}</span>
        </div>
        <h4 class="gp-doc-h">INVOICE PEMBAYARAN</h4>
        <p class="gp-doc-line">
          {{ isEn ? 'Invoice No:' : 'Nomor:' }}
          <span :class="docStage === 'template' ? 'gp-ph' : 'gp-val'">
            {{ docStage === 'template' ? PH_INV : 'INV-2026-088' }}
          </span>
        </p>
        <p class="gp-doc-line">
          {{ isEn ? 'Customer:' : 'Kepada:' }}
          <span :class="docStage === 'template' ? 'gp-ph' : 'gp-val'">
            {{ docStage === 'template' ? PH_NAME : 'Budi Santoso' }}
          </span>
        </p>
        <p class="gp-doc-line">
          {{ isEn ? 'Date:' : 'Tanggal:' }}
          <span :class="docStage === 'template' ? 'gp-ph' : 'gp-val'">
            {{ docStage === 'template' ? PH_DATE : '18 Des 2026' }}
          </span>
        </p>
        <p class="gp-doc-line">
          Total:
          <span :class="docStage === 'template' ? 'gp-ph' : 'gp-val'">
            {{ docStage === 'template' ? PH_TOTAL : 'Rp 1.250.000' }}
          </span>
        </p>
      </div>
    </div>

    <!-- 4. HTMLSERVICE -->
    <div v-else-if="demo === 'html'" class="gp-body">
      <div class="gp-browser">
        <div class="gp-urlbar">https://script.google.com/macros/s/AKfycb.../exec</div>
        <div class="gp-web-form">
          <div class="gp-field">
            <label>{{ isEn ? 'Employee Name' : 'Nama Karyawan' }}</label>
            <input v-model="webName" type="text" class="gp-input" />
          </div>
          <div class="gp-field">
            <label>{{ isEn ? 'Department' : 'Divisi' }}</label>
            <select v-model="webDept" class="gp-input">
              <option>Finance</option>
              <option>Engineering</option>
              <option>Operations</option>
            </select>
          </div>
          <button type="button" class="gp-btn gp-btn-primary" :disabled="webState === 'loading'" @click="simulateScriptRun">
            {{
              webState === 'loading'
                ? 'google.script.run...'
                : isEn
                  ? 'Submit via google.script.run'
                  : 'Kirim lewat google.script.run'
            }}
          </button>
          <div v-if="webResult" class="gp-toast">{{ webResult }}</div>
        </div>
      </div>
    </div>

    <!-- 5. PROPERTIESSERVICE -->
    <div v-else-if="demo === 'properties'" class="gp-body">
      <div class="gp-toolbar">
        <button type="button" class="gp-btn gp-btn-primary" @click="addSampleProp">setProperty()</button>
        <button type="button" class="gp-btn" @click="readSecretProp">getProperty()</button>
        <button type="button" class="gp-btn" @click="revealSecret = !revealSecret">
          {{ revealSecret ? (isEn ? 'Mask Secret' : 'Sembunyikan Secret') : (isEn ? 'Show Secret' : 'Tampilkan Secret') }}
        </button>
        <button type="button" class="gp-btn gp-btn-ghost" @click="resetProps">Reset</button>
      </div>
      <div class="gp-kv-box">
        <div class="gp-kv-head">
          <span>Project Settings &gt; Script Properties (.env)</span>
        </div>
        <div v-for="p in propsList" :key="p.key" class="gp-kv-row">
          <code class="gp-kv-key">{{ p.key }}</code>
          <code class="gp-kv-val">{{ p.secret && !revealSecret ? '••••••••••••••••••••' : p.val }}</code>
        </div>
      </div>
      <div v-if="propLog" class="gp-console">{{ propLog }}</div>
    </div>

    <!-- 6. CACHESERVICE -->
    <div v-else-if="demo === 'cache'" class="gp-body">
      <div class="gp-toolbar">
        <button type="button" class="gp-btn gp-btn-primary" @click="cachePut">cache.put(key, val, 1800)</button>
        <button type="button" class="gp-btn" @click="cacheGet">cache.get(key)</button>
        <button type="button" class="gp-btn gp-btn-ghost" @click="cacheRemove">cache.remove(key)</button>
      </div>
      <div class="gp-cache-card">
        <div class="gp-cache-top">
          <code>key: "sess_9f8a2c"</code>
          <span class="gp-chip" :class="cacheValue ? 'gp-chip-ok' : 'gp-chip-err'">
            {{ cacheValue ? `TTL: ${cacheTtl}s` : 'EMPTY / EXPIRED' }}
          </span>
        </div>
        <div class="gp-cache-val">{{ cacheValue || 'null' }}</div>
        <div class="gp-ttl-track">
          <div class="gp-ttl-fill" :style="{ width: cacheValue ? '78%' : '0%' }" />
        </div>
      </div>
      <div v-if="cacheLog" class="gp-console">{{ cacheLog }}</div>
    </div>

    <!-- 7. LOCKSERVICE -->
    <div v-else-if="demo === 'lock'" class="gp-body">
      <div class="gp-toolbar">
        <button type="button" class="gp-btn" :class="{ 'gp-btn-primary': lockEnabled }" @click="lockEnabled = true; lockState = 'done'">
          {{ isEn ? 'With LockService (Safe)' : 'Dengan LockService (Aman)' }}
        </button>
        <button type="button" class="gp-btn" :class="{ 'gp-btn-primary': !lockEnabled }" @click="lockEnabled = false; lockState = 'done'">
          {{ isEn ? 'Without Lock (Race Condition)' : 'Tanpa Lock (Bentrok)' }}
        </button>
      </div>
      <div class="gp-lock-grid">
        <div class="gp-lock-row">
          <span class="gp-lock-user">User A</span>
          <span class="gp-lock-bar is-a">
            {{ lockEnabled ? '1. waitLock() -> write Row #10 -> releaseLock()' : 'write Row #10 (ID: INV-010)' }}
          </span>
        </div>
        <div class="gp-lock-row">
          <span class="gp-lock-user">User B</span>
          <span class="gp-lock-bar" :class="lockEnabled ? 'is-b' : 'is-err'">
            {{
              lockEnabled
                ? '2. waits 200ms -> write Row #11 -> releaseLock()'
                : 'OVERWRITES Row #10 (Duplicate INV-010!)'
            }}
          </span>
        </div>
      </div>
      <div class="gp-console">
        {{
          lockEnabled
            ? (isEn ? 'Result: 2 clean rows (#10 and #11). Zero data loss.' : 'Hasil: 2 baris rapi (#10 dan #11). Tidak ada data tertimpa.')
            : (isEn ? 'Result: User B overwrote User A because both read getLastRow() = 9 at once!' : 'Hasil: User B menimpa data User A karena keduanya membaca getLastRow() = 9 bersamaan!')
        }}
      </div>
    </div>

    <!-- 8. UTILITIES -->
    <div v-else-if="demo === 'utilities'" class="gp-body">
      <div class="gp-toolbar">
        <button type="button" class="gp-btn" :class="{ 'gp-btn-primary': utilTab === 'date' }" @click="utilTab = 'date'">formatDate()</button>
        <button type="button" class="gp-btn" :class="{ 'gp-btn-primary': utilTab === 'uuid' }" @click="utilTab = 'uuid'">getUuid()</button>
        <button type="button" class="gp-btn" :class="{ 'gp-btn-primary': utilTab === 'sha256' }" @click="utilTab = 'sha256'">SHA-256</button>
        <button type="button" class="gp-btn" :class="{ 'gp-btn-primary': utilTab === 'base64' }" @click="utilTab = 'base64'">base64 + Blob</button>
      </div>
      <div class="gp-kv-box">
        <div class="gp-kv-row">
          <span class="gp-kv-lbl">Call</span>
          <code class="gp-kv-val">{{ utilSamples[utilTab].call }}</code>
        </div>
        <div class="gp-kv-row">
          <span class="gp-kv-lbl">Output</span>
          <code class="gp-kv-out">{{ utilSamples[utilTab].out }}</code>
        </div>
      </div>
    </div>

    <!-- 9. SESSION & MAILAPP -->
    <div v-else-if="demo === 'mail'" class="gp-body">
      <div class="gp-toolbar">
        <button type="button" class="gp-btn gp-btn-primary" @click="sendSimMail">
          {{ isEn ? 'Simulate MailApp.sendEmail()' : 'Simulasikan MailApp.sendEmail()' }}
        </button>
        <span class="gp-chip gp-chip-muted">getRemainingDailyQuota(): {{ mailQuota }} / 100</span>
      </div>
      <div class="gp-mail-card">
        <div class="gp-mail-meta">
          <div><strong>From:</strong> <code>Session.getActiveUser().getEmail()</code> (admin@gmail.com)</div>
          <div><strong>To:</strong> budi@customer.com</div>
          <div><strong>Subject:</strong> Invoice #INV-2026-088</div>
        </div>
        <div class="gp-mail-body">
          <p>{{ isEn ? 'Hello Budi, attached is your latest invoice PDF.' : 'Halo Budi, terlampir invoice PDF terbaru Anda.' }}</p>
          <span class="gp-attach">PDF · Invoice_INV-2026-088.pdf (124 KB)</span>
        </div>
        <div v-if="mailSent" class="gp-toast">
          {{ isEn ? 'Email queued via MailApp! Daily quota decreased by 1.' : 'Email terkirim lewat MailApp! Kuota harian berkurang 1.' }}
        </div>
      </div>
    </div>

    <!-- 10. URLFETCHAPP -->
    <div v-else-if="demo === 'urlfetch'" class="gp-body">
      <div class="gp-toolbar">
        <button type="button" class="gp-btn" :class="{ 'gp-btn-primary': fetchMethod === 'GET' }" @click="fetchMethod = 'GET'">GET JSON</button>
        <button type="button" class="gp-btn" :class="{ 'gp-btn-primary': fetchMethod === 'POST' }" @click="fetchMethod = 'POST'">POST Webhook</button>
      </div>
      <div class="gp-http-box">
        <div class="gp-http-req">
          <span class="gp-http-method">{{ fetchMethod }}</span>
          <code class="gp-http-url">{{ fetchPreview.url }}</code>
          <span class="gp-chip gp-chip-ok">{{ fetchPreview.status }}</span>
        </div>
        <pre class="gp-http-res">{{ fetchPreview.body }}</pre>
      </div>
    </div>
  </figure>
</template>

<style scoped>
.gas-preview {
  margin: 1.25rem 0 1.75rem;
  border-radius: 12px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  overflow: hidden;
  font-family: var(--vp-font-family-base);
}

.gp-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  border-bottom: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-alt);
}

.gp-dots {
  display: flex;
  gap: 6px;
}

.gp-dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
}
.gp-dot-r { background: #ef4444; }
.gp-dot-y { background: #f59e0b; }
.gp-dot-g { background: #22c55e; }

.gp-title {
  flex: 1;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.gp-badge {
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.gp-body {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.gp-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.gp-btn {
  padding: 5px 11px;
  border-radius: 7px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}

.gp-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.gp-btn-primary {
  background: var(--vp-c-brand-2);
  border-color: var(--vp-c-brand-2);
  color: #fff;
}

.gp-btn-primary:hover {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #fff;
}

.gp-btn-ghost {
  background: transparent;
  color: var(--vp-c-text-2);
}

.gp-chip {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.gp-chip-ok { background: rgba(16, 185, 129, 0.16); color: #059669; }
.gp-chip-warn { background: rgba(245, 158, 11, 0.16); color: #b45309; }
.gp-chip-err { background: rgba(239, 68, 68, 0.16); color: #dc2626; }
.gp-chip-muted { background: var(--vp-c-default-soft); color: var(--vp-c-text-2); }

:global(.dark) .gp-chip-ok { color: #34d399; }
:global(.dark) .gp-chip-warn { color: #fbbf24; }
:global(.dark) .gp-chip-err { color: #f87171; }

.gp-mono {
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.gp-num {
  font-family: var(--vp-font-family-mono);
  text-align: right;
}

/* Google Sheets mockup */
.gp-gsheet {
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  overflow: hidden;
  background: var(--vp-c-bg);
}

.gp-gs-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-size: 12.5px;
}

.gp-gs-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 5px;
  background: #0f9d58;
  color: #fff;
  font-weight: 800;
  font-size: 12px;
}

.gp-gs-fx {
  font-style: italic;
  font-weight: 700;
  color: var(--vp-c-text-3);
  margin-left: 4px;
}

.gp-gs-formula {
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
  color: var(--vp-c-text-2);
  word-break: break-all;
}

.gp-table-wrap {
  overflow-x: auto;
}

.gp-sheet-tbl {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  margin: 0;
}

.gp-sheet-tbl th,
.gp-sheet-tbl td {
  border: 1px solid var(--vp-c-divider);
  padding: 6px 10px;
  text-align: left;
}

.gp-sheet-tbl thead th {
  background: var(--vp-c-bg-alt);
  color: var(--vp-c-text-2);
  text-align: center;
  font-weight: 600;
  font-size: 11.5px;
}

.gp-row-num {
  width: 34px;
  text-align: center !important;
  background: var(--vp-c-bg-alt);
  color: var(--vp-c-text-3);
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
}

.gp-sheet-tbl tr.is-sel td:not(.gp-row-num) {
  background: rgba(59, 130, 246, 0.1);
}

.gp-sheet-tbl tr.is-new td:not(.gp-row-num) {
  background: rgba(16, 185, 129, 0.14);
}

.gp-sheet-tbl td.is-cell {
  background: rgba(245, 158, 11, 0.18);
  outline: 2px solid #0f9d58;
  outline-offset: -2px;
}

.gp-gs-tabs {
  display: flex;
  gap: 4px;
  padding: 6px 10px 0;
  background: var(--vp-c-bg-alt);
  border-top: 1px solid var(--vp-c-divider);
}

.gp-gs-tab {
  padding: 4px 12px;
  font-size: 12px;
  color: var(--vp-c-text-2);
  border-radius: 6px 6px 0 0;
}

.gp-gs-tab.is-active {
  background: var(--vp-c-bg);
  color: #0f9d58;
  font-weight: 700;
  border: 1px solid var(--vp-c-divider);
  border-bottom-color: var(--vp-c-bg);
}

/* DriveApp mockup */
.gp-drive-box {
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.gp-drive-crumb {
  font-size: 12.5px;
  color: var(--vp-c-text-2);
}

.gp-drive-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gp-drive-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
}

.gp-drive-icon {
  width: 36px;
  height: 28px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
  font-weight: 700;
  color: #fff;
  flex-shrink: 0;
}
.gp-drive-icon.is-folder { background: #3b82f6; }
.gp-drive-icon.is-pdf { background: #dc2626; }
.gp-drive-icon.is-sheet { background: #0f9d58; }

.gp-drive-info {
  flex: 1;
  min-width: 0;
}

.gp-drive-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.gp-drive-meta {
  font-size: 11.5px;
  color: var(--vp-c-text-2);
}

/* Docs mockup */
.gp-doc-paper {
  max-width: 480px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  padding: 16px 18px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.06);
}

.gp-doc-paper.is-pdf {
  border-color: #dc2626;
}

.gp-doc-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px dashed var(--vp-c-divider);
}

.gp-doc-badge {
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 4px;
  background: rgba(59, 130, 246, 0.14);
  color: #2563eb;
}

.gp-doc-paper.is-pdf .gp-doc-badge {
  background: rgba(220, 38, 38, 0.14);
  color: #dc2626;
}

.gp-doc-h {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.gp-doc-line {
  margin: 6px 0;
  font-size: 13px;
  color: var(--vp-c-text-2);
}

.gp-ph {
  font-family: var(--vp-font-family-mono);
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(245, 158, 11, 0.2);
  color: #b45309;
  font-weight: 600;
}

:global(.dark) .gp-ph {
  color: #fbbf24;
}

.gp-val {
  font-weight: 700;
  color: var(--vp-c-text-1);
}

/* Browser / HtmlService mockup */
.gp-browser {
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  overflow: hidden;
  background: var(--vp-c-bg);
}

.gp-urlbar {
  padding: 6px 12px;
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-alt);
  border-bottom: 1px solid var(--vp-c-divider);
}

.gp-web-form {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 420px;
}

.gp-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.gp-input {
  padding: 7px 10px;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 13px;
}

.gp-toast {
  padding: 8px 10px;
  border-radius: 6px;
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
  font-size: 12.5px;
  font-weight: 600;
}

:global(.dark) .gp-toast {
  color: #34d399;
}

/* KV / Properties / Utilities */
.gp-kv-box {
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  overflow: hidden;
}

.gp-kv-head {
  padding: 7px 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-alt);
  border-bottom: 1px solid var(--vp-c-divider);
}

.gp-kv-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 8px 12px;
  border-top: 1px solid var(--vp-c-divider);
  font-size: 12.5px;
}

.gp-kv-row:first-child {
  border-top: 0;
}

.gp-kv-key {
  font-weight: 700;
  color: var(--vp-c-brand-1);
}

.gp-kv-lbl {
  font-weight: 700;
  color: var(--vp-c-text-2);
  min-width: 56px;
}

.gp-kv-val,
.gp-kv-out {
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  word-break: break-all;
}

.gp-kv-out {
  color: #059669;
  font-weight: 600;
}

:global(.dark) .gp-kv-out {
  color: #34d399;
}

/* Cache card */
.gp-cache-card {
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gp-cache-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.gp-cache-val {
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  word-break: break-all;
}

.gp-ttl-track {
  height: 6px;
  border-radius: 999px;
  background: var(--vp-c-divider);
  overflow: hidden;
}

.gp-ttl-fill {
  height: 100%;
  background: #10b981;
  transition: width 0.25s ease;
}

/* LockService visualizer */
.gp-lock-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gp-lock-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.gp-lock-user {
  width: 58px;
  font-size: 12px;
  font-weight: 700;
  color: var(--vp-c-text-2);
}

.gp-lock-bar {
  flex: 1;
  padding: 7px 10px;
  border-radius: 6px;
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  font-weight: 600;
}

.gp-lock-bar.is-a { background: rgba(59, 130, 246, 0.16); color: #1d4ed8; }
.gp-lock-bar.is-b { background: rgba(16, 185, 129, 0.16); color: #047857; }
.gp-lock-bar.is-err { background: rgba(239, 68, 68, 0.16); color: #dc2626; }

:global(.dark) .gp-lock-bar.is-a { color: #93c5fd; }
:global(.dark) .gp-lock-bar.is-b { color: #6ee7b7; }
:global(.dark) .gp-lock-bar.is-err { color: #fca5a5; }

/* MailApp mockup */
.gp-mail-card {
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  overflow: hidden;
}

.gp-mail-meta {
  padding: 10px 12px;
  font-size: 12px;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-alt);
  border-bottom: 1px solid var(--vp-c-divider);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gp-mail-body {
  padding: 12px;
  font-size: 13px;
  color: var(--vp-c-text-1);
}

.gp-mail-body p {
  margin: 0 0 10px;
}

.gp-attach {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
}

/* UrlFetchApp mockup */
.gp-http-box {
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  overflow: hidden;
  background: var(--vp-c-bg);
}

.gp-http-req {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--vp-c-bg-alt);
  border-bottom: 1px solid var(--vp-c-divider);
}

.gp-http-method {
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--vp-c-brand-2);
  color: #fff;
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  font-weight: 700;
}

.gp-http-url {
  flex: 1;
  font-size: 12px;
  word-break: break-all;
}

.gp-http-res {
  margin: 0;
  padding: 10px 12px;
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  line-height: 1.5;
  color: var(--vp-c-text-1);
  overflow-x: auto;
}

.gp-console {
  padding: 7px 10px;
  border-radius: 6px;
  background: var(--vp-c-bg-alt);
  border: 1px solid var(--vp-c-divider);
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
  color: var(--vp-c-text-2);
  word-break: break-all;
}
</style>
