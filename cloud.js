/* Public client configuration only. Never place the device token here. */
const SB_URL="https://skpneezlnoedvzvbipge.supabase.co";
const SB_KEY="sb_publishable_PIyDoNHQTGuHwhmquDk0Zw_n-6d39Gq";
const SESSION="thienAlarmCloudSession";
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let session=null,refreshing=null,cache=null,cacheAt=0,snapshotInFlight=null;
try{session=JSON.parse(sessionStorage.getItem(SESSION)||"null")}catch{}
function saveSession(data){
 session={access_token:data.access_token,refresh_token:data.refresh_token,expires_at:Date.now()+(data.expires_in||3600)*1000,email:data.user?.email||session?.email};
 sessionStorage.setItem(SESSION,JSON.stringify(session));
}
function clearSession(){session=null;cache=null;sessionStorage.removeItem(SESSION)}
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
 saveSession(d);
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
 if(res.status===401){goLogin();throw new Error("Hết phiên đăng nhập")}
 if(!res.ok)throw new Error(data.message==="ESP32 offline"?"ESP32 chưa kết nối Internet hoặc chưa ghép mã Cloud.":data.message||"Không thực hiện được yêu cầu");
 return data;
}
async function deviceRequest(path,method,args={},signal){
 const id=await rpc("alarm_submit",{p_path:path,p_method:method,p_args:args},signal);
 const deadline=Date.now()+27000;
 while(Date.now()<deadline){
  if(signal?.aborted)throw new Error("Hết thời gian chờ");
  await sleep(1000);
  const result=await rpc("alarm_result",{p_id:id},signal);
  if(result.state==="done")return {status:result.status,body:result.body};
  if(result.state==="expired")throw new Error("Thiết bị chưa nhận lệnh. Lệnh đã hết hạn.");
  if(result.state==="unknown")throw new Error("Chưa xác nhận kết quả. Kiểm tra lại trạng thái thiết bị trước khi thử lại.");
 }
 throw new Error("Thiết bị chưa xác nhận; không tự gửi lại lệnh.");
}
const grouped=new Set(["/me","/state","/alarms","/timer","/button","/wifi/status"]);
async function getSnapshot(signal){
 if(cache&&Date.now()-cacheAt<3500)return cache;
 if(!snapshotInFlight)snapshotInFlight=deviceRequest("/snapshot","GET",{},signal).then(r=>{
  if(r.status!==200)throw new Error(r.body);
  cache=JSON.parse(r.body);cacheAt=Date.now();return cache;
 }).finally(()=>snapshotInFlight=null);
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
  const username=session?.email?.split("@")[0];
  await signIn(username,args.old);
  await authCall("user",{password:args.password},"PUT",await getAccess());
  clearSession();return new Response('{"ok":true}',{status:200});
 }
 if(method==="GET"&&grouped.has(path)){
  const data=await getSnapshot(opts.signal);
  return new Response(JSON.stringify(data[path]),{status:200,headers:{"Content-Type":"application/json"}});
 }
 const r=await deviceRequest(path,method,args,opts.signal);
 if(method==="POST"){cache=null;cacheAt=0;}
 return new Response(r.body,{status:r.status,headers:{"Content-Type":path==="/backup"||r.status>=400?"text/plain":"application/json"}});
}
