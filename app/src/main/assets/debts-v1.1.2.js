/* Daftar AlTajer v1.1.2 - independent manual debts */
(function () {
'use strict';

if (typeof db === 'undefined' || !db || !Array.isArray(db.customers)) {
  throw new Error('Database unavailable for manual debts');
}

function ensureData() {
  if (!Array.isArray(db.manualDebts)) db.manualDebts = [];
  if (!Array.isArray(db.manualDebtPayments)) db.manualDebtPayments = [];
  if (!Array.isArray(db.payments)) db.payments = [];
  if (!db.settings || typeof db.settings !== 'object') {
    db.settings = {shopName:'', currency:'ر.ي'};
  }
}
ensureData();

const oldSave = window.save;
const oldRender = window.render;
const oldDeleteCustomer = window.deleteCustomer;
const oldDailyReport = window.dailyReport;

const round = n => Math.round((Number(n) || 0) * 100) / 100;
const escText = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[c]));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

function printDebtDocument(title, body) {
  const shop = escText(db.settings.shopName || 'دفتر التاجر');
  const html = '<!doctype html><html lang="ar" dir="rtl"><head>' +
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + escText(title) + '</title>' +
    '<style>body{font-family:Tahoma,Arial,sans-serif;padding:26px;color:#24352e;max-width:900px;margin:auto}' +
    'header{border-bottom:3px solid #c69a42;padding-bottom:14px}h1,h2{color:#103d32}' +
    '.meta{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0}' +
    'table{width:100%;border-collapse:collapse;margin:18px 0}td,th{border:1px solid #c9cec9;padding:10px;text-align:right}' +
    'th{background:#edf3ef}.total{font-size:18px;font-weight:bold;color:#103d32}' +
    '@media print{body{padding:0}}</style></head><body><header><h1>' +
    shop + '</h1><div>دفتر التاجر</div></header>' + body +
    '<p>شكراً لتعاملكم معنا</p></body></html>';

  if (window.DaftarPrint && typeof window.DaftarPrint.printHtml === 'function') {
    window.DaftarPrint.printHtml(html);
    return;
  }
  const w = window.open('', '_blank');
  if (!w) return alert('تعذرت الطباعة. استخدم تطبيق أندرويد المحدّث.');
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.onload = () => w.print();
}

const dateText = d => {
  const x = new Date(d);
  return isNaN(x.getTime()) ? String(d || '') : x.toLocaleString('ar');
};
const manualPaid = debt => round(db.manualDebtPayments
  .filter(p => p.debtId === debt.id)
  .reduce((n, p) => n + Number(p.amount || 0), 0));
const manualRemaining = debt => Math.max(0, round(Number(debt.amount) - manualPaid(debt)));

function salesDue(cid) {
  return round(db.sales.filter(s => s.customerId === cid).reduce((n, s) => {
    const allocated = db.payments.reduce((m, p) =>
      m + (Array.isArray(p.allocations)
        ? p.allocations.reduce((a, x) =>
            a + (x.saleId === s.id ? Number(x.amount || 0) : 0), 0)
        : 0), 0);
    return n + Math.max(0, round(Number(s.total || 0) -
      Number(s.paid || 0) - allocated));
  }, 0));
}

function manualDue(cid) {
  return round(db.manualDebts.filter(d => d.customerId === cid)
    .reduce((n, d) => n + manualRemaining(d), 0));
}

function customerTotal(cid) {
  return round(salesDue(cid) + manualDue(cid));
}

window.debtFor = c => customerTotal(c.id);
window.manualDebtRemaining = manualRemaining;

function persist() {
  ensureData();
  localStorage.setItem(KEY, JSON.stringify(db));
  if (typeof window.render === 'function') window.render();
}

window.save = function () {
  ensureData();
  if (typeof oldSave === 'function') oldSave();
  else persist();
};

function customerOptions() {
  return db.customers.map(c =>
    '<option value="' + escText(c.id) + '">' + escText(c.name) + '</option>'
  ).join('');
}

window.addManualDebt = function () {
  ensureData();

  const customers = db.customers.slice().sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), 'ar')
  );

  if (!customers.length) {
    alert('أضف العميل أولاً من قسم العملاء.');
    return;
  }

  const overlay = document.createElement('div');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'اختيار العميل');
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.68);' +
    'display:flex;align-items:center;justify-content:center;padding:16px;';

  const panel = document.createElement('div');
  panel.style.cssText =
    'background:var(--card,#fff);color:var(--text,#222);width:100%;' +
    'max-width:430px;max-height:80vh;overflow:auto;border-radius:16px;' +
    'padding:18px;box-shadow:0 12px 45px rgba(0,0,0,.3);';

  const heading = document.createElement('h3');
  heading.textContent = 'اختر العميل لإضافة الدين';
  heading.style.cssText = 'margin:0 0 14px;text-align:center;';
  panel.appendChild(heading);

  const hint = document.createElement('p');
  hint.textContent = 'اضغط على اسم العميل مباشرة:';
  hint.style.cssText = 'text-align:center;margin:0 0 12px;';
  panel.appendChild(hint);

  const list = document.createElement('div');
  list.style.cssText = 'display:grid;gap:9px;';

  const close = () => overlay.remove();

  customers.forEach(customer => {
    const button = document.createElement('button');
    button.type = 'button';
    button.style.cssText =
      'display:flex;flex-direction:column;align-items:flex-start;' +
      'width:100%;padding:13px;border:1px solid #bbb;border-radius:11px;' +
      'background:var(--surface,#f5f5f5);color:inherit;text-align:right;' +
      'font:inherit;cursor:pointer;';

    const name = document.createElement('strong');
    name.textContent = customer.name || 'عميل بدون اسم';
    button.appendChild(name);

    if (customer.phone) {
      const phone = document.createElement('small');
      phone.textContent = customer.phone;
      phone.style.cssText = 'opacity:.7;margin-top:4px;';
      button.appendChild(phone);
    }

    button.addEventListener('click', function () {
      close();

      const raw = prompt(
        'العميل: ' + (customer.name || '') + '\nقيمة الدين اليدوي:'
      );
      if (raw === null) return;

      const value = round(raw);
      if (!Number.isFinite(value) || value <= 0) {
        alert('أدخل مبلغاً صحيحاً أكبر من صفر.');
        return;
      }

      const note = prompt('سبب الدين أو البيان:', '');
      if (note === null) return;

      db.manualDebts.push({
        id: newId(),
        customerId: customer.id,
        customerName: customer.name,
        amount: value,
        note: note.trim(),
        date: new Date().toISOString()
      });

      persist();
      alert('تم تسجيل الدين اليدوي للعميل ' +
        (customer.name || '') + ' بنجاح.');
    });

    list.appendChild(button);
  });

  panel.appendChild(list);

  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'إلغاء';
  cancel.className = 'secondary';
  cancel.style.cssText = 'width:100%;margin-top:14px;padding:11px;';
  cancel.addEventListener('click', close);
  panel.appendChild(cancel);

  overlay.addEventListener('click', function (event) {
    if (event.target === overlay) close();
  });

  overlay.appendChild(panel);
  document.body.appendChild(overlay);
};


window.payManualDebt = function (debtId) {
  const debt = db.manualDebts.find(d => d.id === debtId);
  if (!debt) return;
  const due = manualRemaining(debt);
  if (due <= 0) return alert('هذا الدين مسدد بالكامل.');
  const raw = prompt('المتبقي: ' + money(due) + '\nأدخل مبلغ التسديد:');
  if (raw === null) return;
  const value = round(raw);
  if (!Number.isFinite(value) || value <= 0 || value > due) {
    return alert('المبلغ غير صحيح أو أكبر من المتبقي.');
  }
  const note = prompt('ملاحظة التسديد (اختياري):', '') ;
  if (note === null) return;
  db.manualDebtPayments.push({
    id: newId(),
    debtId: debt.id,
    customerId: debt.customerId,
    customerName: debt.customerName,
    amount: value,
    note: note.trim(),
    date: new Date().toISOString()
  });
  persist();
  alert('تم تسجيل التسديد بنجاح.');
};

window.editManualDebt = function (debtId) {
  const debt = db.manualDebts.find(d => d.id === debtId);
  if (!debt) return;
  const raw = prompt('قيمة الدين الأصلية:', String(debt.amount));
  if (raw === null) return;
  const value = round(raw);
  if (!Number.isFinite(value) || value <= 0 || value < manualPaid(debt)) {
    return alert('لا يمكن جعل قيمة الدين أقل من المبلغ المسدد.');
  }
  const note = prompt('بيان الدين:', String(debt.note || ''));
  if (note === null) return;
  debt.amount = value;
  debt.note = note.trim();
  persist();
  alert('تم تعديل الدين.');
};

window.deleteManualDebt = function (debtId) {
  const debt = db.manualDebts.find(d => d.id === debtId);
  if (!debt) return;
  if (!confirm('حذف هذا الدين وجميع تسديداته المسجلة؟')) return;
  db.manualDebtPayments = db.manualDebtPayments.filter(p => p.debtId !== debtId);
  db.manualDebts = db.manualDebts.filter(d => d.id !== debtId);
  persist();
};

window.deleteManualDebtPayment = function (paymentId) {
  const payment = db.manualDebtPayments.find(p => p.id === paymentId);
  if (!payment) return;
  if (!confirm('حذف عملية التسديد؟ سيعود المبلغ إلى رصيد الدين.')) return;
  db.manualDebtPayments = db.manualDebtPayments.filter(p => p.id !== paymentId);
  persist();
};

window.manualDebtReceipt = function (paymentId) {
  const payment = db.manualDebtPayments.find(p => p.id === paymentId);
  if (!payment) return;

  const debt = db.manualDebts.find(d => d.id === payment.debtId);
  const body = `
    <h2>إيصال تسديد دين يدوي</h2>
    <div class="meta">
      <span>العميل: ${esc(payment.customerName)}</span>
      <span>التاريخ: ${esc(dateText(payment.date))}</span>
    </div>
    <p class="total">المبلغ المستلم: ${money(payment.amount)}</p>
    <p>البيان: ${esc(payment.note || '—')}</p>
    <p>المتبقي من الدين: ${money(debt ? manualRemaining(debt) : 0)}</p>
  `;

  printDebtDocument('إيصال تسديد دين', body);
};

function statementEntries(cid) {
  const entries = [];
  db.sales.filter(s => s.customerId === cid).forEach(s => {
    entries.push({date:s.date, desc:'فاتورة بيع: ' + (s.invoiceNo || s.productName),
      debit:Number(s.total) || 0, credit:0});
    if (Number(s.paid || 0) > 0) {
      entries.push({date:s.date, desc:'مدفوع عند البيع',
        debit:0, credit:Number(s.paid) || 0});
    }
  });
  db.payments.filter(p => p.customerId === cid).forEach(p => {
    entries.push({date:p.date, desc:'تحصيل فاتورة: ' + (p.note || ''),
      debit:0, credit:Number(p.amount) || 0});
  });
  db.manualDebts.filter(d => d.customerId === cid).forEach(d => {
    entries.push({date:d.date, desc:'دين يدوي: ' + (d.note || 'بدون بيان'),
      debit:Number(d.amount) || 0, credit:0});
  });
  db.manualDebtPayments.filter(p => p.customerId === cid).forEach(p => {
    entries.push({date:p.date, desc:'تسديد دين يدوي: ' + (p.note || ''),
      debit:0, credit:Number(p.amount) || 0});
  });
  entries.sort((a,b) => new Date(a.date) - new Date(b.date));
  return entries;
}

function statementText(c) {
  const lines = ['كشف حساب العميل: ' + c.name, 'الهاتف: ' + (c.phone || '—'), ''];
  let balance = 0;
  statementEntries(c.id).forEach(x => {
    balance = round(balance + x.debit - x.credit);
    lines.push(dateText(x.date) + ' | ' + x.desc +
      ' | مدين ' + money(x.debit) + ' | دائن ' + money(x.credit) +
      ' | الرصيد ' + money(balance));
  });
  lines.push('', 'ديون الفواتير: ' + money(salesDue(c.id)));
  lines.push('الديون اليدوية: ' + money(manualDue(c.id)));
  lines.push('إجمالي الرصيد المستحق: ' + money(customerTotal(c.id)));
  return lines.join('\n');
}

window.shareCustomerStatement = function (cid) {
  const c = db.customers.find(x => x.id === cid);
  if (!c) return;
  const content = statementText(c);
  if (window.DaftarShare && typeof window.DaftarShare.shareText === 'function') {
    window.DaftarShare.shareText('كشف حساب ' + c.name, content);
  } else if (navigator.share) {
    navigator.share({title:'كشف حساب ' + c.name, text:content}).catch(() => {});
  } else alert(content);
};

window.customerStatement = function (cid) {
  const customer = db.customers.find(c => c.id === cid);
  if (!customer) return;

  const entries = statementEntries(cid);
  let balance = 0;

  const rows = entries.map(entry => {
    balance = round(balance + entry.debit - entry.credit);

    return `<tr>
      <td>${esc(dateText(entry.date))}</td>
      <td>${esc(entry.desc)}</td>
      <td>${money(entry.debit)}</td>
      <td>${money(entry.credit)}</td>
      <td>${money(balance)}</td>
    </tr>`;
  }).join('');

  const body = `
    <h2>كشف حساب عميل</h2>
    <div class="meta">
      <span>العميل: ${esc(customer.name)}</span>
      <span>الهاتف: ${esc(customer.phone || '—')}</span>
    </div>
    <table>
      <tr>
        <th>التاريخ</th>
        <th>البيان</th>
        <th>مدين</th>
        <th>دائن</th>
        <th>الرصيد</th>
      </tr>
      ${rows || '<tr><td colspan="5">لا توجد حركات</td></tr>'}
    </table>
    <p>ديون الفواتير: ${money(salesDue(cid))}</p>
    <p>الديون اليدوية: ${money(manualDue(cid))}</p>
    <p class="total">إجمالي الرصيد المستحق: ${money(customerTotal(cid))}</p>
  `;

  printDebtDocument('كشف حساب ' + customer.name, body);
};


function renderDebts() {
  ensureData();

  const container = document.getElementById('manualDebtList');
  if (!container) return;

  const debts = db.manualDebts.slice().sort(
    (a, b) => new Date(b.date) - new Date(a.date)
  );

  if (!debts.length) {
    container.innerHTML = '<div class="empty">لا توجد ديون يدوية مسجلة بعد.</div>';
    return;
  }

  const total = round(debts.reduce((n, d) => n + Number(d.amount || 0), 0));
  const paid = round(debts.reduce((n, d) => n + manualPaid(d), 0));
  const remaining = round(debts.reduce((n, d) => n + manualRemaining(d), 0));

  const summary =
    '<div class="grid">' +
    '<div class="stat"><small>إجمالي الديون</small><b>' + escText(money(total)) + '</b></div>' +
    '<div class="stat"><small>إجمالي المسدد</small><b>' + escText(money(paid)) + '</b></div>' +
    '<div class="stat"><small>المتبقي</small><b>' + escText(money(remaining)) + '</b></div>' +
    '</div>';

  const cards = debts.map(debt => {
    const debtPaid = manualPaid(debt);
    const due = manualRemaining(debt);
    const payments = db.manualDebtPayments
      .filter(p => p.debtId === debt.id)
      .slice()
      .sort((a, b) => new Date(b.date) - new Date(a.date));

    const paymentRows = payments.map(payment =>
      '<div class="item"><div><b>' + escText(money(payment.amount)) +
      '</b><small>' + escText(dateText(payment.date)) +
      ' · ' + escText(payment.note || 'تسديد دين') +
      '</small></div><div>' +
      '<button class="secondary" onclick="manualDebtReceipt(\'' + escText(payment.id) + '\')">الإيصال</button> ' +
      '<button class="secondary danger" onclick="deleteManualDebtPayment(\'' + escText(payment.id) + '\')">حذف التسديد</button>' +
      '</div></div>'
    ).join('');

    return '<div class="item"><div><b>' + escText(debt.customerName || 'عميل') +
      '</b><small>' + escText(debt.note || 'بدون بيان') +
      '<br>تاريخ الدين: ' + escText(dateText(debt.date)) +
      '<br>قيمة الدين: ' + escText(money(debt.amount)) +
      '<br>المسدد: ' + escText(money(debtPaid)) +
      '<br><b>المتبقي: ' + escText(money(due)) + '</b></small></div>' +
      '<div>' +
      (due > 0 ? '<button class="primary" onclick="payManualDebt(\'' + escText(debt.id) + '\')">تسديد</button> ' : '<span>مسدد بالكامل</span> ') +
      '<button class="secondary" onclick="editManualDebt(\'' + escText(debt.id) + '\')">تعديل</button> ' +
      '<button class="secondary danger" onclick="deleteManualDebt(\'' + escText(debt.id) + '\')">حذف الدين</button>' +
      '</div>' +
      (payments ? '<h4>سجل التسديدات</h4>' + (paymentRows || '<small>لا توجد تسديدات بعد.</small>') : '') +
      '</div>';
  }).join('');

  container.innerHTML = summary + cards;
}

window.render = function () {
  ensureData();
  if (typeof oldRender === 'function') oldRender();
  const total = round(db.customers.reduce((n,c) => n + customerTotal(c.id), 0));
  const homeDebt = document.getElementById('debts');
  if (homeDebt) homeDebt.textContent = money(total);

  const customerList = document.getElementById('customerList');
  if (customerList) {
    const cards = db.customers.map(c =>
      '<div class="item"><div><b>' + escText(c.name) +
      '</b><small>' + escText(c.phone || 'لا يوجد رقم') +
      '<br>ديون الفواتير: ' + escText(money(salesDue(c.id))) +
      '<br>الديون اليدوية: ' + escText(money(manualDue(c.id))) +
      '<br>إجمالي المستحق: ' + escText(money(customerTotal(c.id))) +
      '</small><br><button class="secondary" onclick="addPayment(\'' + escText(c.id) +
      '\')">تحصيل دفعة فاتورة</button> <button class="secondary" onclick="customerStatement(\'' +
      escText(c.id) + '\')">كشف الحساب</button> <button class="secondary" onclick="shareCustomerStatement(\'' +
      escText(c.id) + '\')">مشاركة الكشف</button> <button class="secondary" onclick="editCustomer(\'' +
      escText(c.id) + '\')">تعديل العميل</button> <button class="secondary danger" onclick="deleteCustomer(\'' +
      escText(c.id) + '\')">حذف العميل</button></div></div>'
    ).join('');
    const payments = db.payments.slice().reverse().map(p =>
      '<div class="item"><div><b>' + escText(p.customerName) + ' — ' +
      escText(money(p.amount)) + '</b><small>' + escText(dateText(p.date)) +
      ' · ' + escText(p.note || 'بدون ملاحظة') + '</small></div><div>' +
      '<button class="secondary" onclick="paymentReceipt(\'' + escText(p.id) +
      '\')">الإيصال</button> <button class="secondary danger" onclick="deletePayment(\'' +
      escText(p.id) + '\')">حذف الدفعة</button></div></div>'
    ).join('');
    customerList.innerHTML = (cards || '<div class="empty">لا يوجد عملاء بعد.</div>') +
      '<h3 class="section-title">سجل دفعات الفواتير</h3>' +
      (payments || '<p class="notice">لا توجد دفعات مسجلة بعد.</p>');
  }
  renderDebts();
};

window.restoreBackup = function (e) {
  const file = e && e.target && e.target.files && e.target.files[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = function () {
    try {
      const data = JSON.parse(reader.result);

      for (const key of ['products','customers','sales','purchases','expenses']) {
        if (!Array.isArray(data[key])) {
          throw new Error('Invalid backup structure');
        }
      }

      if (!confirm('سيتم استبدال البيانات الحالية بالنسخة المختارة. هل تريد المتابعة؟')) {
        return;
      }

      // نحتفظ بكل بيانات النسخة، ونضيف الحقول الجديدة عند غيابها.
      db = data;
      ensureData();

      if (!Number.isFinite(Number(db.settings.invoiceSeq))) {
        db.settings.invoiceSeq = 1;
      }

      // الحفظ يتم بعد تهيئة الحقول، لتصبح النسخة الجديدة متوافقة.
      window.save();

      alert('تمت استعادة النسخة الاحتياطية بنجاح.');
    } catch (error) {
      alert('تعذرت استعادة النسخة. تأكد من سلامة ملف النسخة الاحتياطية.');
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  reader.onerror = function () {
    alert('تعذرت قراءة ملف النسخة الاحتياطية.');
    if (e.target) e.target.value = '';
  };

  reader.readAsText(file);
};

const nav = document.querySelector('nav');
if (nav && !nav.querySelector('[data-page="manual-debts"]')) {
  const customersButton = nav.querySelector('[data-page="customers"]');
  const button = document.createElement('button');
  button.dataset.page = 'manual-debts';
  button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h6M7 17h4"/></svg>الديون';
  button.addEventListener('click', function () { showPage('manual-debts', button); });
  if (customersButton) customersButton.after(button);
  else nav.appendChild(button);
}

const main = document.querySelector('main');
if (main && !document.getElementById('manual-debts')) {
  const section = document.createElement('section');
  section.id = 'manual-debts';
  section.className = 'page';
  section.innerHTML = '<div class="topline"><h2 class="section-title">الديون اليدوية</h2>' +
    '<button class="primary" onclick="addManualDebt()">＋ إضافة دين</button></div>' +
    '<div id="manualDebtList"></div>';
  const expenses = document.getElementById('expenses');
  if (expenses) main.insertBefore(section, expenses);
  else main.appendChild(section);
}

const oldAddPayment = window.addPayment;
if (typeof oldAddPayment === 'function') {
  window.addPayment = function (cid) {
    if (salesDue(cid) <= 0) {
      return alert('لا توجد ديون فواتير لهذا العميل. استخدم قسم الديون لتسديد الديون اليدوية.');
    }
    oldAddPayment(cid);
  };
}

// حماية العميل من الحذف عند ارتباطه بديون يدوية أو تسديداتها.
window.deleteCustomer = function (cid) {
  ensureData();

  const hasDebt = db.manualDebts.some(d => d.customerId === cid);
  const hasPayment = db.manualDebtPayments.some(p => p.customerId === cid);

  if (hasDebt || hasPayment) {
    return alert('لا يمكن حذف العميل لوجود ديون يدوية أو تسديدات مرتبطة به.');
  }

  if (typeof oldDeleteCustomer === 'function') {
    oldDeleteCustomer(cid);
  }
};

// التقرير اليومي: فصل تحصيل الفواتير عن تسديد الديون اليدوية.
window.dailyReport = function () {
  ensureData();

  const now = new Date();
  const sameDay = value => {
    const d = new Date(value);
    return !isNaN(d) &&
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
  };

  const sales = db.sales.filter(x => sameDay(x.date));
  const invoicePayments = db.payments.filter(x => sameDay(x.date));
  const manualPayments = db.manualDebtPayments.filter(x => sameDay(x.date));
  const purchases = db.purchases.filter(x => sameDay(x.date));
  const expenses = db.expenses.filter(x => sameDay(x.date));

  const total = (items, key) =>
    items.reduce((sum, item) => sum + Number(item[key] || 0), 0);

  const invoiceCollections =
    total(sales, 'paid') + total(invoicePayments, 'amount');

  const manualCollections = total(manualPayments, 'amount');
  const allCollections = invoiceCollections + manualCollections;

  const salesTotal = total(sales, 'total');
  const purchasesTotal = total(purchases, 'total');
  const expensesTotal = total(expenses, 'amount');

  const profit =
    sales.reduce(
      (sum, sale) =>
        sum + Number(sale.total || 0) - Number(sale.cost || 0),
      0
    ) - expensesTotal;

  const msg =
    'تقرير اليوم\n' +
    'المبيعات: ' + money(salesTotal) + '\n' +
    'تحصيلات الفواتير: ' + money(invoiceCollections) + '\n' +
    'تسديد الديون اليدوية: ' + money(manualCollections) + '\n' +
    'إجمالي المبالغ المحصلة: ' + money(allCollections) + '\n' +
    'المشتريات: ' + money(purchasesTotal) + '\n' +
    'المصروفات: ' + money(expensesTotal) + '\n' +
    'الربح التقديري: ' + money(profit);

  alert(msg);
};

render();
})();
