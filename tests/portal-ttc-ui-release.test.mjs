import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('compact idea filters and title/responsible grouping',()=>{
 const page=read('src/pages/IdeasPage.tsx');
 assert.match(page,/role="search"\s+className="mb-5 flex flex-wrap items-center/);
 assert.match(page,/field\('subject', labels.subject, true\)\}\s+\{responsible\}/);
 assert.doesNotMatch(page,/<p>Fikir sahibi<\/p>/);
});
test('catalog actions are visible and modal-based, including authorized creation',()=>{
 const c=read('src/components/ideas/IdeaCatalog.tsx');
 assert.match(c,/modal\.showModal\(\)/); assert.match(c,/\+ Ürün ekle/); assert.match(c,/\+ Akademi çalışması ekle/); assert.match(c,/<Eye size=/); assert.match(c,/<Pencil size=/); assert.match(c,/<Trash2 size=/); assert.doesNotMatch(c,/opacity-0 group-hover/);
});
test('ice blue has opaque table and dialog surfaces',()=>{
 const css=read('src/index.css'); assert.match(css,/iceBlue.*\.member-table-surface\s*\{ background: var\(--bg-secondary\)/); assert.match(css,/iceBlue.*\.member-table-pagination/); assert.match(css,/iceBlue.*\.member-dialog\s*\{ background: var\(--bg-secondary\)/);
});
