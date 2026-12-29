const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname + '/WorkshopRegistrations.gs', 'utf8');
const payment = {id:'pay_SAMPLE123',order_id:'order_SAMPLE123',amount:300000,method:'upi',status:'captured',captured:true,currency:'INR'};
const bridal = {name:'Sample Client',email:'sample@example.com',dates:'2027-03-12, 2027-03-13',sessions:'Reception, Muhurtham',venue:'Chennai'};
const student = {name:'Sample Student',email:'student@example.com',course:'2-Day Online Live Demo Workshop'};

function fixture(options={}) {
  const rows = [[]], messages = [];
  const sheet = {
    getLastRow:()=>rows.length,
    appendRow:row=>rows.push([...row]),
    getRange(r,c,h,w) {
      return {
        getValues:()=>rows.slice(r-1,r-1+h).map(row=>row.slice(c-1,c-1+w)),
        setValues:([values])=>rows[r-1].splice(c-1,w,...values),
        createTextFinder(id) {return {matchEntireCell(){return this},matchCase(){return this},findNext:()=>rows.find(row=>row[0]===id)}}
      };
    }
  };
  const api = {
    SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush(){}},
    PropertiesService:{getScriptProperties:()=>({getProperty:()=>options.test?'rzp_test_123':'rzp_live_123'})},
    MailApp:{getRemainingDailyQuota:()=>options.quota??10,sendEmail:m=>{messages.push(m);if(options.fail)throw Error()}},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    Utilities:{formatDate:()=> '12 Jan 2027, 04:30 PM IST',newBlob:html=>({getAs:type=>({setName:name=>({name,type,html})})})}
  };
  vm.runInNewContext(source,api);
  api.studioReceiptLogo_=()=>{if(options.logoFail)throw Error();return 'data:image/png;base64,logo'};
  return {rows,messages,queue:api.queueStudioReceipt_,send:api.sendStudioReceipts,render:api.studioReceiptHtml_};
}
test('one branded attachment for a captured advance even after verification retries',()=>{
  for (const client of [student,bridal]) {
    const f=fixture();
    f.queue(payment,client); f.queue(payment,client); f.send(); f.queue(payment,client); f.send();
    assert.equal(f.messages.length,1);
    const mail=f.messages[0],pdf=mail.attachments[0];
    assert.equal(mail.to,client.email);
    assert.equal(pdf.type,'application/pdf');
    assert.equal(f.rows[1][1],'Sent');
    for(const text of ['SK Bridal Studio','data:image/png','INR 3,000.00',payment.id,payment.order_id,client.name,client.email,'Terms and conditions',
        ...(client.course?[client.course,'remaining balance']:['Chennai','Muhurtham','13/03/2027','Reception','non-refundable'])])assert.ok(pdf.html.includes(text),text);
  }
});
test('test mode, invalid recipients, exhausted quota and uncaptured payments send nothing',()=>{
  for(const opt of [{test:true},{quota:0},{email:'a@a.com,b@b.com'},{captured:false}]) {
    const f=fixture(opt);
    f.queue({...payment,...opt},{...student,...opt});f.send();assert.equal(f.messages.length,0);
  }
});
test('uncertain deliveries require review and HTML is escaped',()=>{
  const f=fixture({fail:true});f.queue(payment,{...bridal,name:'<img src=x>'});f.send();f.send();
  assert.equal(f.messages.length,1);assert.equal(f.rows[1][1],'Review');
  assert.match(f.messages[0].attachments[0].html,/&lt;img src=x&gt;/);
});
test('PDF preparation failures are retried before mail submission',()=>{
  const opts={logoFail:true},f=fixture(opts);f.queue(payment,student);f.send();
  assert.equal(f.rows[1][1],'Pending');opts.logoFail=false;f.send();assert.equal(f.messages.length,1);
});
test('receipts embed the supplied studio logo',()=>{
  const api={};
  vm.runInNewContext(source,api);
  assert.equal(api.studioReceiptLogo_(),'data:image/png;base64,'+fs.readFileSync(__dirname+'/receipt-logo.png').toString('base64'));
});
if(process.env.SK_RECEIPT_PREVIEW){
  const logo='data:image/png;base64,'+fs.readFileSync(__dirname+'/receipt-logo.png').toString('base64');
  for(const client of [student,bridal]){
    const data={...client,id:payment.id,order:payment.order_id,method:'upi',amount:client.course?50000:300000};
    const html=fixture().render(data,logo,'12 Jan 2027, 04:30 PM IST').replace('Payment receipt','Sample payment receipt');
    fs.writeFileSync(process.env.SK_RECEIPT_PREVIEW+'/'+(client.course?'Student':'Bridal')+'.html',html);
  }
}

test('setup repairs a blank hidden queue and reports the tab link before a logo failure',()=>{
  const logs=[],headers=[];
  let hidden=true,triggers=0;
  const queue={getLastRow:()=>headers.length,appendRow:r=>headers.push(r),setFrozenRows(){},
    isSheetHidden:()=>hidden,showSheet:()=>{hidden=false},getSheetId:()=>4321};
  const sheet={getLastRow:()=>3,getRange:()=>({getValues:()=>[
    ['Verified','','','','pay_private','order_private',5],['Pending','','','','','',5]
  ]})};
  const api={console:{log:s=>logs.push(s)},MailApp:{getRemainingDailyQuota:()=>20},
    SpreadsheetApp:{flush(){},openById:()=>({getSheetByName:name=>name==='SK Payment Receipts'?queue:sheet})},
    ScriptApp:{getProjectTriggers:()=>triggers?[{getHandlerFunction:()=>'sendStudioReceipts'}]:[],
      newTrigger:()=>({timeBased(){return this},everyMinutes(){return this},create(){triggers++}})}};
  vm.runInNewContext(source,api);
  api.studioReceiptLogo_=()=>{throw Error('offline')};
  assert.throws(()=>api.setupStudioReceipts(),/offline/);
  api.studioReceiptLogo_=()=>true;
  api.setupStudioReceipts();
  assert.equal(headers.length,1);assert.equal(hidden,false);assert.equal(triggers,1);
  assert.match(logs[0],/#gid=4321/);
  assert.match(logs[1],/Verified.*No receipt queued/);
  assert.match(logs[2],/Pending.*No payment ID saved/);
  assert.ok(!logs.join('').includes('private'));
});

test('owner recovery verifies the paid workshop and leaves existing receipt states untouched',()=>{
  const p={...payment,amount:500,amount_refunded:0};
  const order={id:p.order_id,status:'paid',amount:500,currency:'INR',notes:{type:'workshop_advance',course:student.course,registration_hash:'original'}};
  const fields=['Verified','','','',p.id,p.order_id,5];
  const receiptRows=[];
  const api={LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})}};
  vm.runInNewContext(source,api);
  Object.assign(api,{
    razorpayCredentials_:()=>({keyId:'rzp_live_mock'}),
    razorpayRequest_:(path,method)=>{assert.equal(method,'get');return path==='/payments/'+p.id?p:order},
    getExistingResponseSheet_:()=>({getRange:()=>({getValues:()=>[fields]})}),
    findRegistrationRowByOrderId_:()=>3,registrationFromSheetRow_:()=>student,registrationHash_:()=>'original',
    studioReceiptSheet_:()=>({getLastRow:()=>receiptRows.length+1,getRange:()=>({getValues:()=>receiptRows})}),
    queueStudioReceipt_:(paid,to)=>{assert.equal(to,student);receiptRows.push([paid.id,'Pending'])}
  });
  const recover=()=>api.recoverWorkshopReceipt_(p.id,500);
  p.amount_refunded=100;assert.throws(recover,/refunds/);p.amount_refunded=0;
  fields[0]='Pending';assert.throws(recover,/registration row/);fields[0]='Verified';
  order.notes.registration_hash='changed';assert.throws(recover,/differs/);order.notes.registration_hash='original';
  assert.equal(receiptRows.length,0);assert.equal(recover(),'Pending');
  for(const state of ['Pending','Processing','Sent','Review']){receiptRows[0][1]=state;assert.equal(recover(),state)}
  assert.equal(receiptRows.length,1);
});
