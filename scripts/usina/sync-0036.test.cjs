'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Decimal}=require('@prisma/client/runtime/library');
const {aggregate,period}=require('./sync-0036.cjs');
const month='2026-11';
const row=(value,rest={})=>({DT_COMPETENCIA:month+'-01',COD_COLIGADA:1,ENTRA_MO_USINA:1,VL_MO_USINA:value,...rest});
test('preserva ausencia e zero explicito',()=>{
  assert.equal(aggregate([],month,Decimal),null);
  assert.equal(aggregate([row(0)],month,Decimal),'0.000000');
});
test('filtra competencia, empresa e elegibilidade; soma decimal',()=>{
  assert.equal(aggregate([row('0.10'),row('0.20'),row(200,{COD_COLIGADA:2}),row(22,{ENTRA_MO_USINA:0}),row(20,{DT_COMPETENCIA:'2026-10-01'})],month,Decimal),'0.300000');
});
test('nao publica classificacao incerta ou valor ausente',()=>{
  for(const v of [row(null),row(''),row(100,{ENTRA_MO_USINA:null}),row(100,{COD_COLIGADA:null})])assert.throws(()=>aggregate([v],month,Decimal));
});
test('cobertura mensal inclui o ultimo dia do mes',()=>assert.deepEqual(period('2028-02'),['2028-02-01','2028-02-29']));
