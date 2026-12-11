import test from 'node:test'
import assert from 'node:assert/strict'
import {assignmentMac,checkAssignment,mayRelease} from '../gate.ts'
import {digest} from '../engine.ts'
test('assignment authenticator binds centre, content and schedule',()=>{const mac=(centre:number,hash:string,ms:number)=>assignmentMac('private-test-key',centre,42,hash,new Date(ms));const expected=mac(1,'a',100);for(const changed of [mac(2,'a',100),mac(1,'b',100),mac(1,'a',99)])assert.notEqual(changed,expected)})
test('assignment, independent centre credential and snapshot digest are mandatory',()=>{
const paper={centre:401,id:401,snapshot:'sample',hash:digest('sample'),credential:digest('credential401')};assert.equal(checkAssignment(paper,'credential401'),undefined)
assert.equal(checkAssignment(undefined,'credential401')?.status,403)
assert.equal(checkAssignment(paper,'credential402')?.status,403)
assert.equal(checkAssignment({...paper,snapshot:'modified'},'credential401')?.status,409)
})
test('trusted-time gate requires quorum and rejects a veto',()=>{const release=new Date(5000);assert.ok(mayRelease(3,0,release,5000));for(const [yes,no,now] of [[2,0,6000],[3,1,6000],[5,0,4999]])assert.equal(mayRelease(yes,no,release,now),false)})
