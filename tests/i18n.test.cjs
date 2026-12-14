'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
require('../web/strings-ui.js');
require('../web/strings-editor.js');
require('../web/strings-app.js');
require('../web/catalog.js');

const read=name=>fs.readFileSync(path.join(__dirname,'..','web',name),'utf8');
const messages=new Map();
const params=s=>(s.match(/\{\d+\}/g)||[]).sort();
test('all four translations preserve the Korean message parameters and share terminology',()=>{
  for(const dict of [PetitStringsUI,PetitStringsEditor,PetitStringsApp]){
    for(const [key,translations] of Object.entries(dict)){
      if(messages.has(key))assert.deepEqual(translations,messages.get(key),key);
      messages.set(key,translations);
      assert.equal(translations.length,4,key);
      translations.forEach((value,i)=>{
        // English puts "Level" before the number, with no suffix.
        if(key==='층'&&i===0)return assert.equal(value,'');
        assert(value.trim().length,key);
        assert.deepEqual(params(value),params(key),key);
        assert.doesNotMatch(value,/[가-힣\uFFFD]/,key);
        if(i>=2)assert.doesNotMatch(value,/[ぁ-ゖァ-ヺ]/,key);
      });
    }
  }
  for(const prefix of ['Hexia','Taffeh']){
    for(const label of ['기본 지형','평탄화'])
      assert.deepEqual(messages.get(prefix+' · '+label),messages.get(label).map(v=>prefix+' · '+v));
  }
  assert.deepEqual(messages.get('방향 0°'),messages.get('방향 {0}°').map(v=>v.replace('{0}','0')));
});

test('every catalog entry including hidden items has names in all five languages',()=>{
  const rows=read('catalog.js').split('// BEGIN TABLE')[1].split('// END TABLE')[0]
    .trim().split(/\r?\n/).map(line=>JSON.parse(line.trim().replace(/,$/,'')));
  assert.equal(Object.keys(PetitItemNames).length,rows.length);
  for(const [id,en,ko] of rows){
    const item=PetitCatalog.byId(id);
    assert.equal(item.name,ko);
    assert(PetitStringsEditor[item.group],item.group);
    const translated=PetitItemNames[ko];
    assert.equal(translated?.length,3,id);
    assert([ko,en,...translated].every(name=>name.trim().length),id);
    assert.doesNotMatch([en,...translated].join(''),/[가-힣\uFFFD]/,id);
    assert.doesNotMatch(translated.slice(1).join(''),/[ぁ-ゖァ-ヺ]/,id);
  }
  assert.deepEqual(PetitItemNames['사과나무'],['リンゴの木','苹果树','蘋果樹']);
  assert.deepEqual(PetitItemNames['노트북'],['ノートパソコン','笔记本电脑','筆記型電腦']);
});
