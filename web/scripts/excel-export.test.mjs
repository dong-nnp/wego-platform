import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import ExcelJS from 'exceljs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const source = fs.readFileSync(
  new URL('../src/features/admin/lib/excel-export.ts', import.meta.url),
  'utf8',
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
    esModuleInterop: true,
  },
}).outputText;
const exportModule = { exports: {} };
const labelModule = { exports: {} };
const labelSource = fs.readFileSync(
  new URL('../src/features/admin/lib/admin-labels.ts', import.meta.url),
  'utf8',
);
const labelCode = ts.transpileModule(labelSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
vm.runInThisContext('(function(require, module, exports) {' + labelCode + '\n})')(
  require,
  labelModule,
  labelModule.exports,
);
vm.runInThisContext('(function(require, module, exports) {' + compiled + '\n})')(
  (specifier) => (specifier === './admin-labels' ? labelModule.exports : require(specifier)),
  exportModule,
  exportModule.exports,
);
const { collectExportRows, createExportWorkbook } = exportModule.exports;

test('exports all pages in order using the allowed API page size', async () => {
  const pages = [];
  const progress = [];
  const rows = await collectExportRows(
    async (page, limit) => {
      pages.push([page, limit]);
      return { data: [{ id: page }], meta: { page, limit, total: 3, totalPages: 3 } };
    },
    new AbortController().signal,
    (count, total) => progress.push([count, total]),
  );
  assert.deepEqual(rows, [{ id: 1 }, { id: 2 }, { id: 3 }]);
  assert.deepEqual(pages, [
    [1, 100],
    [2, 100],
    [3, 100],
  ]);
  assert.deepEqual(progress.at(-1), [3, 3]);
});

test('refuses oversized, incomplete or changing results and honors cancellation', async () => {
  const signal = new AbortController().signal;
  await assert.rejects(
    collectExportRows(
      async () => ({ data: [], meta: { page: 1, limit: 100, total: 10001, totalPages: 101 } }),
      signal,
      () => {},
    ),
    /10.000/,
  );
  await assert.rejects(
    collectExportRows(
      async () => ({ data: [], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } }),
      signal,
      () => {},
    ),
    /Không tải đủ/,
  );
  await assert.rejects(
    collectExportRows(
      async (page) => ({
        data: [{ id: page }],
        meta: { page, limit: 100, total: page === 1 ? 2 : 3, totalPages: 2 },
      }),
      signal,
      () => {},
    ),
    /đã thay đổi/,
  );
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(
    collectExportRows(
      async (page, limit) => {
        calls += 1;
        controller.abort();
        return { data: [], meta: { page, limit, total: 0, totalPages: 0 } };
      },
      controller.signal,
      () => {},
    ),
    { name: 'AbortError' },
  );
  assert.equal(calls, 1);
});

test('xlsx round-trip keeps Vietnamese text, numeric amounts and formula-like strings as text', async () => {
  const workbook = await createExportWorkbook(
    'Thanh toán',
    [
      { header: 'Họ tên', value: (row) => row.name },
      { header: 'Số tiền', value: (row) => row.amount, numFmt: '#,##0' },
    ],
    [
      { name: 'Nguyễn Ánh', amount: 120000 },
      { name: '=HYPERLINK("bad")', amount: 0 },
    ],
    { 'Trạng thái': 'SUCCESS' },
  );
  const bytes = await workbook.xlsx.writeBuffer();
  const restored = new ExcelJS.Workbook();
  await restored.xlsx.load(bytes);
  const sheet = restored.getWorksheet('Thanh toán');
  assert.equal(sheet.getCell('A2').value, 'Nguyễn Ánh');
  assert.equal(sheet.getCell('B2').value, 120000);
  assert.equal(sheet.getCell('A3').type, ExcelJS.ValueType.String);
  assert.equal(sheet.getCell('A3').value, '=HYPERLINK("bad")');
  assert.equal(restored.getWorksheet('Thông tin xuất').getCell('B5').value, 'Thành công');
});

test('audit display hides internal identifiers recursively and localizes status', () => {
  assert.deepEqual(
    labelModule.exports.adminDisplayData({
      id: 1,
      status: 'PENDING',
      user: { userId: 2, fullName: 'Nguyễn Ánh', role: 'ADMIN' },
      affectedReportIds: [1, 2],
    }),
    {
      'Trạng thái': 'Đang chờ',
      'Người dùng': { 'Họ tên': 'Nguyễn Ánh', 'Vai trò': 'Quản trị viên' },
    },
  );
});

test('translated status dropdown preserves API enum values', () => {
  const loadComponent = (relativePath, resolve) => {
    const source = fs.readFileSync(new URL(relativePath, import.meta.url), 'utf8');
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText;
    const loaded = { exports: {} };
    vm.runInThisContext('(function(require, module, exports) {' + compiled + '\n})')(
      resolve,
      loaded,
      loaded.exports,
    );
    return loaded.exports;
  };
  const icons = loadComponent('../src/components/admin/admin-icon.tsx', require);
  const search = loadComponent('../src/features/admin/lib/admin-search.ts', require);
  const controls = loadComponent('../src/components/admin/controls.tsx', (specifier) => {
    if (specifier === './admin-icon') return icons;
    if (specifier === '@/features/admin/lib/admin-labels') return labelModule.exports;
    if (specifier === '@/features/admin/lib/admin-search') return search;
    return require(specifier);
  });
  const html = renderToStaticMarkup(
    React.createElement(
      controls.SelectField,
      {
        value: 'PENDING',
        label: 'Trạng thái',
        onChange: () => {},
      },
      React.createElement('option', null, 'PENDING'),
      React.createElement('option', { value: 'SUCCESS' }, 'SUCCESS'),
    ),
  );
  assert.match(html, /value="PENDING"[^>]*>Đang chờ/);
  assert.match(html, /value="SUCCESS"[^>]*>Thành công/);
  assert.deepEqual(labelModule.exports.adminDisplayData({ isValid: true, userId: 1 }), {
    isValid: true,
  });
});
