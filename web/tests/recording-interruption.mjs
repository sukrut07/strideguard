import {chromium} from "playwright";
import {resolve} from "node:path";
import assert from "node:assert/strict";
import {workspaceSession} from "./workspace-session.mjs";
const origin=process.env.TEST_WEB_ORIGIN||"http://localhost:3000";
assert(["localhost","127.0.0.1"].includes(new URL(origin).hostname));
const b=await chromium.launch({args:["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--disable-webgl","--use-file-for-fake-video-capture="+resolve("../data/motion.y4m")]});
try{
const p=await b.newPage();
p.setDefaultTimeout(15000);
const errors=[];
p.on("pageerror",e=>errors.push(e.name));
await p.addInitScript(()=>{
 window.tracks=[];
 window.recorders=[];
 const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
 navigator.mediaDevices.getUserMedia=async opts=>{
 const stream=await get(opts);tracks.push(...stream.getTracks());return stream;
 };
 const Recorder=window.MediaRecorder;
 window.MediaRecorder=class extends Recorder{constructor(...args){super(...args);recorders.push(this)}};
});
await workspaceSession(p);
let patient;
await p.route("**/api/patients",r=>{
 if(r.request().method()==="POST"){
  patient={...r.request().postDataJSON(),id:"10000000-0000-4000-8000-000000000001",created_at:new Date().toISOString()};
  return r.fulfill({json:patient});
 }
 return r.fulfill({json:patient?[patient]:[]});
});
const click=name=>p.getByRole("button",{name,exact:true}).first().click();
await click("Register patient");
for(const [name,value] of Object.entries({age:"72",height:"170",weight:"68",measured_on:"2026-01-01"}))await p.locator('[name="'+name+'"]:visible').first().fill(value);
for(let i=0;i<3;i++)await click("Continue");
for(const name of ["assessment_consent","supervised"])await p.locator('[name="'+name+'"]:visible').first().check();
await click("Save patient");
await click("New assessment");
await p.getByLabel(/participant consents/).check();
await p.getByLabel(/I will supervise/).check();
await click("Choose assessment");
await click("Set up TUG");
assert.equal(await p.evaluate(()=>tracks.length),0);
await click("Enable camera");
await p.getByLabel(/I confirmed the protocol/).check();
await click("Record and cue");
await p.waitForFunction(()=>recorders[0]?.state==="recording");
assert.deepEqual(await p.evaluate(()=>tracks.map(t=>t.kind).sort()),["audio","video"]);
await p.waitForTimeout(500);
await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent("pagehide")));
await p.waitForFunction(()=>tracks.every(t=>t.readyState==="ended")&&recorders[0].state==="inactive");
await p.getByRole("alert").filter({hasText:/interrupted/i}).waitFor();
await p.waitForTimeout(500);
assert.equal(await p.locator('video[src^="blob:"]').count(),0);
assert.deepEqual(errors,[]);
console.log("Recording consent, interrupted audio/video and clip disposal passed");
}finally{await b.close()}
