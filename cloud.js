/* Public client configuration only. Never place the device token here. */
const SB_URL="https://skpneezlnoedvzvbipge.supabase.co";
const SB_KEY="sb_publishable_PIyDoNHQTGuHwhmquDk0Zw_n-6d39Gq";
const SESSION="thienAlarmCloudSession";
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let identity64=null;
let session=null,refreshing=null,cache=null,cacheAt=0,snapshotInFlight=null;
let fastMode62=false,cacheGen62=0,viewAt62=0,viewKnown63={},viewParts63={},lastInput63=Date.now();
function fastPollDelay63(){return Date.now()-lastInput63<20000?1250:2800;}
try{session=JSON.parse(sessionStorage.getItem(SESSION)||"null")}catch{}
function saveSession(data){
 session={access_token:data.access_token,refresh_token:data.refresh_token,expires_at:Date.now()+(data.expires_in||3600)*1000,email:data.user?.email||session?.email};
 sessionStorage.setItem(SESSION,JSON.stringify(session));
}
function clearSession(){identity64=null;sessionStorage.removeItem("alarmLogSession64");session=null;cache=null;cacheGen62++;snapshotInFlight=null;fastMode62=false;viewKnown63={};viewParts63={};viewAt62=0;sessionStorage.removeItem(SESSION)}
async function authCall(path,body,method="POST",access=null){
 const res=await fetch(SB_URL+"/auth/v1/"+path,{method,headers:{apikey:SB_KEY,"Content-Type":"application/json",...(access?{Authorization:"Bearer "+access}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 let data={};try{data=await res.json()}catch{}
 if(!res.ok)throw new Error(data.msg||data.message||data.error_description||"Xác thực thất bại");
 return data;
}
async function signIn(name,password){
 name=name.trim().toLowerCase();
 if(!["admin","member1","member2"].includes(name))throw new Error("Sai tài khoản hoặc mật khẩu.");
 const d=await authCall("token?grant_type=password",{email:name+"@alarm.example.com",password});
 saveSession(d);await recordAccess64().catch(()=>{});
}
async function identityFor64(force=false){
 if(!identity64||force){const r=await rpc("alarm_report_get",{});if(!Number.isInteger(r.slot))throw Error("Tài khoản chưa được cấu hình.");identity64={id:r.slot,name:session.email.split("@")[0],users:["admin","member1","member2"]}}
 return identity64;
}
async function recordAccess64(){
 const token=await getAccess();let id;try{id=JSON.parse(atob(token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).session_id}catch{}
 if(!id||sessionStorage.getItem("alarmLogSession64")===id)return;
 await rpc("alarm_access64",{});sessionStorage.setItem("alarmLogSession64",id);
}
async function resetAccounts65(target,oldPassword,newPassword){
 const token=await getAccess();
 const res=await fetch(SB_URL+"/functions/v1/alarm-admin-password65",{method:"POST",headers:{apikey:SB_KEY,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({target,oldPassword,newPassword})});
 let data;try{data=await res.json()}catch{throw Error("Không kết nối được dịch vụ tài khoản")}
 if(!res.ok||!data.ok)throw Error((data.error||"Đổi mật khẩu thất bại")+(data.updated?.length?" · Đã đổi: "+data.updated.join(", "):""));
 return data;
}
async function getAccess(){
 if(!session?.refresh_token)throw new Error("Hết phiên đăng nhập");
 if(session.expires_at>Date.now()+60000)return session.access_token;
 if(!refreshing)refreshing=authCall("token?grant_type=refresh_token",{refresh_token:session.refresh_token}).then(saveSession).catch(e=>{clearSession();throw e}).finally(()=>refreshing=null);
 await refreshing;return session.access_token;
}
function goLogin(){clearSession();location.replace("./index.html")}
async function rpc(name,body,signal){
 let token;try{token=await getAccess()}catch{goLogin();throw new Error("Hết phiên đăng nhập")}
 const res=await fetch(SB_URL+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:SB_KEY,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body),signal});
 let data;try{data=await res.json()}catch{throw new Error("Lỗi kết nối máy chủ")}
 if(res.status===401||["Account unavailable","Account not configured"].includes(data?.message)){goLogin();throw new Error("Hết phiên đăng nhập")}
 if(!res.ok)throw new Error(data.message==="ESP32 offline"?"ESP32 chưa kết nối Internet hoặc chưa ghép mã Cloud.":data.message||"Không thực hiện được yêu cầu");
 return data;
}
async function deviceRequest(path,method,args={},signal){
 const id=await rpc(["/log/settings","/log/clear"].includes(path)?"alarm_admin_command64":"alarm_submit",{p_path:path,p_method:method,p_args:args},signal);
 const started=Date.now(),deadline=started+27000;
 while(Date.now()<deadline){
  if(signal?.aborted)throw new Error("Hết thời gian chờ");
  await sleep(fastMode62&&Date.now()-started<3500?250:1000);
  const result=await rpc("alarm_result",{p_id:id},signal);
  if(result.state==="done")return {status:result.status,body:result.body};
  if(result.state==="expired")throw new Error("Thiết bị chưa nhận lệnh. Lệnh đã hết hạn.");
  if(result.state==="unknown")throw new Error("Chưa xác nhận kết quả. Kiểm tra lại trạng thái thiết bị trước khi thử lại.");
 }
 throw new Error("Thiết bị chưa xác nhận; không tự gửi lại lệnh.");
}
const grouped=new Set(["/me","/state","/alarms","/timer","/button","/wifi/status"]);
async function readSnapshot62(signal){
 // Send section hashes, receive only sections that changed, scoped to the logged-in slot.
 const gen=cacheGen62;let known={...viewKnown63},parts={...viewParts63};
 let view=await rpc("alarm_view63",{p_known:{...known,_active:Date.now()-lastInput63<20000}},signal);
 fastMode62=!!view.fast;
 if(fastMode62){
  const deadline=Date.now()+7000;
  while(!view.fresh&&Date.now()<deadline){
   await sleep(650);view=await rpc("alarm_view63",{p_known:{...known,_active:Date.now()-lastInput63<20000}},signal);
   if(!view.fast){fastMode62=false;break}
  }
  if(view.fresh&&fastMode62){
   Object.assign(parts,view.delta||{});
   const keys=["/me","/state","/timer","/button","/wifi/status","/alarms/clock","/alarms/list"];
   if(keys.some(k=>!(k in parts))){
    view=await rpc("alarm_view63",{p_known:{_active:Date.now()-lastInput63<20000}},signal);parts={...view.delta};
    if(!view.fresh||keys.some(k=>!(k in parts)))throw Error("Đang đồng bộ trạng thái ESP32");
   }
   const stamp=Date.parse(view.at)||0;
   if(gen===cacheGen62&&stamp>=viewAt62){viewKnown63=view.hashes||{};viewParts63=parts;viewAt62=stamp}
   const clock={...parts["/alarms/clock"]};
   // Advance from the time the device clock was actually received, not the last unrelated update.
   const age=Math.max(0,Math.min(30,Math.floor((Date.parse(view.serverAt)-Date.parse(view.clockAt))/1000)||0));
   if(clock.valid)clock.epoch=Number(clock.epoch)+age;
   return {"/me":parts["/me"],"/state":parts["/state"],"/timer":parts["/timer"],"/button":parts["/button"],"/wifi/status":parts["/wifi/status"],"/alarms":{clock,alarms:parts["/alarms/list"]}};
  }
  if(fastMode62)throw Error("Đang đồng bộ trạng thái ESP32. Thử lại sau.");
 }
 const r=await deviceRequest("/snapshot","GET",{},signal);
 if(r.status!==200)throw new Error(r.body);
 return JSON.parse(r.body);
}
async function getSnapshot(signal){
 if(cache&&Date.now()-cacheAt<(fastMode62?850:3500))return cache;
 if(!snapshotInFlight){
  const gen=cacheGen62;
  const task=readSnapshot62(signal).then(value=>{
   if(gen===cacheGen62){cache=value;cacheAt=Date.now()}
   return value;
  }).finally(()=>{if(snapshotInFlight===task)snapshotInFlight=null});
  snapshotInFlight=task;
 }
 return snapshotInFlight;
}
async function remoteFetch(path,opts={}){
 const method=opts.method||"GET";
 const args=Object.fromEntries(opts.body instanceof URLSearchParams?opts.body:[]);
 if(path==="/logout"){
  try{await authCall("logout",undefined,"POST",await getAccess())}finally{clearSession()}
  return new Response('{"ok":true}',{status:200});
 }
 if(path==="/password"){
  const d=await authCall("token?grant_type=password",{email:session.email,password:args.old});saveSession(d);
  await authCall("user",{password:args.password},"PUT",await getAccess());
  clearSession();return new Response('{"ok":true}',{status:200});
 }
 if(method==="GET"&&path==="/me")return new Response(JSON.stringify(await identityFor64()),{status:200,headers:{"Content-Type":"application/json"}});
 if(method==="GET"&&grouped.has(path)){
  const data=await getSnapshot(opts.signal);
  return new Response(JSON.stringify(data[path]),{status:200,headers:{"Content-Type":"application/json"}});
 }
 const r=await deviceRequest(path,method,args,opts.signal);
 if(method==="POST"){reportCache=null;cache=null;cacheAt=0;cacheGen62++;snapshotInFlight=null;}
 return new Response(r.body,{status:r.status,headers:{"Content-Type":path==="/backup"||r.status>=400?"text/plain":"application/json"}});
}

const FIRMWARE_PUBLIC_SPKI='MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAER4/Avz9aDUm+YxEiUAXwwTBNe/zUc6vKePqXhWbusA0o7HNwMTgFIZMPrVLHfH4d4n1XHCPZH9/s7FX2mqBHfg==';
/* V6.1: signed image, private Storage and server/firmware role checking. */
let reportCache=null,reportAt=0,reportPending=null;
async function getReport61(){
 if(reportCache&&Date.now()-reportAt<2000)return reportCache;
 if(!reportPending)reportPending=rpc("alarm_report_get",{}).then(r=>{reportCache=r;reportAt=Date.now();return r}).finally(()=>reportPending=null);
 return reportPending;
}
function bytesHex(bytes){return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("")}
function derToRaw(sig){
 let i=0;if(sig[i++]!==0x30||sig[i++]!==sig.length-2)throw Error("Chữ ký không hợp lệ");
 let result=new Uint8Array(64);
 for(let part=0;part<2;part++){
  if(sig[i++]!==2)throw Error("Chữ ký không hợp lệ");
  let n=sig[i++];if(n<1||n>33||i+n>sig.length)throw Error("Chữ ký không hợp lệ");
  let a=sig.slice(i,i+n);i+=n;if(a.length===33){if(a[0]!==0)throw Error("Chữ ký không hợp lệ");a=a.slice(1)}
  result.set(a,part*32+32-a.length);
 }
 if(i!==sig.length)throw Error("Chữ ký không hợp lệ");return result;
}
async function validateSignedFirmware61(file){
 if(!file||!/\.bin$/i.test(file.name)||/merged|bootloader|partitions/i.test(file.name)||file.size<=65536||file.size>1966080+120)throw Error("Chọn đúng file firmware ứng dụng .bin đã ký");
 const bytes=new Uint8Array(await file.arrayBuffer()),tr=bytes.slice(-120);
 const marker=String.fromCharCode(...tr.slice(0,4));
 if(bytes[0]!==0xe9||bytes[12]!==5||bytes[13]!==0)throw Error("Không phải firmware ứng dụng ESP32-C3. Không chọn bootloader hoặc merged.bin.");
 if(marker!=="TH61")throw Error("File chưa ký: web Internet chỉ nhận CLOUD_SIGNED.bin. File OTA.bin nạp qua web LAN.");
 const size=new DataView(tr.buffer,tr.byteOffset,tr.byteLength).getUint32(4,true),signatureLength=tr[40];
 if(size!==bytes.length-120||size>1966080||signatureLength<8||signatureLength>79)throw Error("Trailer chữ ký sai hoặc file bị cắt. Tải lại CLOUD_SIGNED.bin.");
 const image=bytes.slice(0,size),digest=new Uint8Array(await crypto.subtle.digest("SHA-256",image));
 if(bytesHex(digest)!==bytesHex(tr.slice(8,40)))throw Error("SHA-256 không khớp");
 const key=await crypto.subtle.importKey("spki",Uint8Array.from(atob(FIRMWARE_PUBLIC_SPKI),c=>c.charCodeAt(0)),{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
 if(!await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,derToRaw(tr.slice(41,41+signatureLength)),image))throw Error("Chữ ký firmware không hợp lệ");
 return {image,manifest:bytesHex(tr)};
}
async function storage61(path,method,body,contentType){
 const token=await getAccess();
 const res=await fetch(SB_URL+"/storage/v1/"+path,{method,headers:{apikey:SB_KEY,Authorization:"Bearer "+token,"Content-Type":contentType,"x-upsert":"false"},body});
 let data={};try{data=await res.json()}catch{}
 if(!res.ok)throw Error(data.message||data.error||"Lỗi kho lưu trữ firmware");
 return data;
}
async function uploadFirmware61(file,setStatus){
 const report=await getReport61();
 if(report.slot!==0)throw Error("Chỉ admin được nạp firmware");
 if(!report.online)throw Error("ESP32 chưa kết nối");
 if(!report.status?.cloudOta||!report.status?.healthy)throw Error("Hãy nạp V6.1 .bin qua web nội bộ lần đầu và chờ thiết bị tự kiểm tra");
 const {image,manifest}=await validateSignedFirmware61(file);
 setStatus("Đang tải firmware lên kho riêng tư…");
 const path="alarm-firmware/fw/"+crypto.randomUUID()+".bin";
 await storage61("object/"+path,"POST",image,"application/octet-stream");
 const signed=await storage61("object/sign/"+path,"POST",JSON.stringify({expiresIn:300}),"application/json");
 let url=signed.signedURL||signed.signedUrl;if(!url)throw Error("Không tạo được URL firmware tạm thời");
 if(url.startsWith("/object/"))url=SB_URL+"/storage/v1"+url;else if(url.startsWith("/storage/v1/"))url=SB_URL+url;
 if(!url.startsWith(SB_URL+"/storage/v1/object/sign/"+path+"?token="))throw Error("Địa chỉ firmware không hợp lệ");
 setStatus("Đang gửi lệnh xác nhận tới ESP32…");
 const r=await deviceRequest("/firmware/update","POST",{url,manifest});
 if(r.status!==202)throw Error(r.body||"Thiết bị từ chối cập nhật");
 reportCache=null;cache=null;cacheGen62++;snapshotInFlight=null;
 return r;
}
