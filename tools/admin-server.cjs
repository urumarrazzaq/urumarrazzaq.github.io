'use strict';
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const {promisify}=require('node:util');
const scrypt=promisify(crypto.scrypt);
const {validateContent}=require('./content-schema.cjs');
const {renderFiles,pruneGenerated}=require('./render-site.cjs');
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const types={'.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.pdf':'application/pdf','.mp4':'video/mp4','.webm':'video/webm','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'};
function fail(status,message){const e=Error(message);e.status=status;throw e;}
async function body(req,limit=1024*1024){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>limit)fail(413,'Request is too large.');chunks.push(chunk);}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail(400,'Invalid JSON request.');}}
async function atomic(file,data){await fs.mkdir(path.dirname(file),{recursive:true});const tmp=file+'.'+crypto.randomUUID()+'.tmp';try{await fs.writeFile(tmp,data,{mode:0o600});await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true}).catch(()=>{});}}
function fileType(bytes){if(bytes.length<16)return null;if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.subarray(12,16).toString()==='IHDR')return 'png';if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'jpg';if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')return 'webp';if(['GIF87a','GIF89a'].includes(bytes.subarray(0,6).toString()))return 'gif';if(bytes.subarray(0,5).toString()==='%PDF-')return 'pdf';if(bytes.subarray(4,8).toString()==='ftyp')return 'mp4';if(bytes.subarray(0,4).equals(Buffer.from([26,69,223,163])))return 'webm';return null;}
function createPortfolioServer({root=path.resolve(__dirname,'..')}={}){
 const contentFile=path.join(root,'assets/data/content.json'),privateRoot=path.join(root,'.local'),authFile=path.join(privateRoot,'admin-auth.json'),healthFile=path.join(privateRoot,'project-health.json');
 const sessions=new Map();let failures=0,blockedUntil=0,passwordBusy=false,writing=false,writingHealth=false;
 const ALLOWED_METRIC_EVENTS=new Set(['impression','open','link_click','video_play','read_complete','dwell']);
 async function readContent(){const raw=await fs.readFile(contentFile,'utf8');return {content:JSON.parse(raw),revision:digest(raw)};}
 async function readHealth(){try{const parsed=JSON.parse(await fs.readFile(healthFile,'utf8'));return parsed&&typeof parsed==='object'&&parsed.projects&&typeof parsed.projects==='object'?parsed:{projects:{},updatedAt:null};}catch(e){if(e.code==='ENOENT')return {projects:{},updatedAt:null};throw e;}}
 async function auth(){try{return JSON.parse(await fs.readFile(authFile,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
 function json(res,status,value){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));}
 const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://shared.akamai.steamstatic.com; media-src 'self' https:; frame-src https://www.youtube-nocookie.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'");
  try{
   if(!req.headers.host)fail(400,'Missing Host header.');
   const url=new URL(req.url,`http://${req.headers.host}`),route=decodeURIComponent(url.pathname);
   if(!route.startsWith('/admin')&&!route.startsWith('/api/'))res.setHeader('Content-Security-Policy',res.getHeader('Content-Security-Policy').replace("script-src 'self';","script-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://s.ytimg.com;"));
   if(route.startsWith('/api/')){
    res.setHeader('Cache-Control','no-store');
    const rawCookie=(req.headers.cookie||'').match(/(?:^|;\s*)portfolio_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    const key=rawCookie?digest(rawCookie):null;let session=key?sessions.get(key):null;
    if(session&&session.expires<Date.now()){sessions.delete(key);session=null;}
    const isPublicMetricBeacon=route==='/api/metrics'&&req.method==='POST';
    if(req.method!=='GET'){
     const allowedOrigins=[`http://${req.headers.host}`,`https://${req.headers.host}`];
     if(isPublicMetricBeacon){
      const originOk=!req.headers.origin||allowedOrigins.includes(req.headers.origin);
      const refererOk=!req.headers.referer||allowedOrigins.some(o=>req.headers.referer.startsWith(o+'/'));
      if(!originOk||!refererOk)fail(403,'Invalid telemetry origin.');
     }else{
      if(!allowedOrigins.includes(req.headers.origin)||req.headers['x-portfolio-request']!=='1')fail(403,'This request must originate from the local dashboard.');
      if(session&&req.headers['x-csrf-token']!==session.csrf)fail(403,'Your session token is missing. Sign in again.');
     }
    }
    if(isPublicMetricBeacon){
     const payload=await body(req,16384);
     if(!payload||typeof payload!=='object'||Array.isArray(payload))fail(400,'Invalid telemetry payload.');
     const projectId=typeof payload.projectId==='string'?payload.projectId.trim():'';
     const event=typeof payload.event==='string'?payload.event.trim():'';
     if(!/^[a-zA-Z0-9_-]{1,100}$/.test(projectId)||!ALLOWED_METRIC_EVENTS.has(event))fail(400,'Unsupported telemetry event.');
     let dwellMs=0;
     if(event==='dwell'){
      dwellMs=Number(payload.dwellMs);
      if(!Number.isFinite(dwellMs)||dwellMs<0||dwellMs>3600000)fail(400,'Invalid dwell duration.');
      dwellMs=Math.round(dwellMs);
     }
     const {content}=await readContent();
     if(!Array.isArray(content.projects)||!content.projects.some(p=>p.id===projectId))fail(404,'Unknown project.');
     while(writingHealth)await new Promise(r=>setTimeout(r,10));
     writingHealth=true;
     try{
      const health=await readHealth();
      const prev=Object.hasOwn(health.projects,projectId)?health.projects[projectId]:{};
      const next={
       impressions:Number(prev.impressions||0),
       opens:Number(prev.opens||0),
       linkClicks:Number(prev.linkClicks||0),
       videoPlays:Number(prev.videoPlays||0),
       readCompletions:Number(prev.readCompletions||0),
       totalDwellMs:Number(prev.totalDwellMs||0),
       dwellSessions:Number(prev.dwellSessions||0),
       lastEventAt:new Date().toISOString()
      };
      if(event==='impression')next.impressions+=1;
      if(event==='open')next.opens+=1;
      if(event==='link_click')next.linkClicks+=1;
      if(event==='video_play')next.videoPlays+=1;
      if(event==='read_complete')next.readCompletions+=1;
      if(event==='dwell'&&dwellMs>=300){next.totalDwellMs+=dwellMs;next.dwellSessions+=1;}
      health.projects[projectId]=next;
      health.updatedAt=next.lastEventAt;
      await atomic(healthFile,JSON.stringify(health,null,2)+'\n');
     }finally{writingHealth=false;}
     return json(res,202,{ok:true});
    }
    if(route==='/api/session'&&req.method==='GET')return json(res,200,{authenticated:!!session,setupRequired:!(await auth()),csrf:session?.csrf});
    if(route==='/api/setup'&&req.method==='POST'){
     if(passwordBusy)fail(409,'Password setup is already in progress.');passwordBusy=true;
     try{if(await auth())fail(409,'A password is already configured.');const {password}=await body(req,4096);if(typeof password!=='string'||password.length<12||password.length>256)fail(400,'Choose a password between 12 and 256 characters.');const salt=crypto.randomBytes(32).toString('hex');const hash=(await scrypt(password,salt,64)).toString('hex');await atomic(authFile,JSON.stringify({salt,hash})+'\n');return json(res,201,{ok:true});}finally{passwordBusy=false;}
    }
    if(route==='/api/login'&&req.method==='POST'){
     if(Date.now()<blockedUntil)fail(429,'Too many attempts. Try again in ten minutes.');
     const saved=await auth();if(!saved)fail(409,'Set up a password first.');const {password}=await body(req,4096);
     if(typeof password!=='string'||password.length>256)fail(400,'Enter a valid password.');
     const actual=await scrypt(password,saved.salt,64),expected=Buffer.from(saved.hash,'hex');
     if(!crypto.timingSafeEqual(actual,expected)){failures++;if(failures>=8){blockedUntil=Date.now()+600000;failures=0;}fail(401,'Incorrect password.');}
     failures=0;const token=crypto.randomBytes(32).toString('hex'),csrf=crypto.randomBytes(32).toString('hex');
     for(const [k,s]of sessions)if(s.expires<Date.now())sessions.delete(k);
     if(sessions.size>=20)sessions.delete(sessions.keys().next().value);
     sessions.set(digest(token),{csrf,expires:Date.now()+4*60*60*1000});
     const isHttps=req.headers['x-forwarded-proto']==='https'||req.socket.encrypted;
     const sameSite=isHttps?'SameSite=None; Secure':'SameSite=Strict';
     res.setHeader('Set-Cookie',`portfolio_session=${token}; HttpOnly; ${sameSite}; Path=/api; Max-Age=14400`);return json(res,200,{ok:true,csrf});
    }
    if(!session)fail(401,'Please sign in to manage your portfolio.');
    if(route==='/api/logout'&&req.method==='POST'){sessions.delete(key);const isHttps=req.headers['x-forwarded-proto']==='https'||req.socket.encrypted;const sameSite=isHttps?'SameSite=None; Secure':'SameSite=Strict';res.setHeader('Set-Cookie',`portfolio_session=; HttpOnly; ${sameSite}; Path=/api; Max-Age=0`);return json(res,200,{ok:true});}
    if(route==='/api/content'&&req.method==='GET')return json(res,200,await readContent());
    if(route==='/api/metrics'&&req.method==='GET'){
     const [{content},health]=await Promise.all([readContent(),readHealth()]);
     const rows=(content.projects||[]).map((p,index)=>{
      const raw=Object.hasOwn(health.projects,p.id)?health.projects[p.id]:{};
      const impressions=Number(raw.impressions||0);
      const opens=Number(raw.opens||0);
      const linkClicks=Number(raw.linkClicks||0);
      const videoPlays=Number(raw.videoPlays||0);
      const readCompletions=Number(raw.readCompletions||0);
      const totalDwellMs=Number(raw.totalDwellMs||0);
      const dwellSessions=Number(raw.dwellSessions||0);
      const avgDwellMs=dwellSessions>0?Math.round(totalDwellMs/dwellSessions):0;
      const ctrBase=Math.max(impressions,opens);
      const linkCtrPct=ctrBase>0?Math.min(100,Number(((linkClicks/ctrBase)*100).toFixed(1))):0;
      return {index,id:p.id,title:p.title,category:p.category,image:p.image,badge:p.badge||'',hasVideo:!!p.video,hasExternalLink:!!p.link,baselineViews:Number(p.views||0),baselineEngagement:Number(p.engagement||0),impressions,opens,linkClicks,ctrBase,linkCtrPct,videoPlays,readCompletions,totalDwellMs,dwellSessions,avgDwellMs,lastEventAt:raw.lastEventAt||null};
     });
     const totalImpressions=rows.reduce((s,r)=>s+r.impressions,0);
     const totalOpens=rows.reduce((s,r)=>s+r.opens,0);
     const totalLinkClicks=rows.reduce((s,r)=>s+r.linkClicks,0);
     const totalDwellMs=rows.reduce((s,r)=>s+r.totalDwellMs,0);
     const totalDwellSessions=rows.reduce((s,r)=>s+r.dwellSessions,0);
     const totalCtrBase=rows.reduce((s,r)=>s+r.ctrBase,0);
     const summary={
      totalProjects:rows.length,
      trackedProjects:rows.filter(r=>r.impressions>0||r.opens>0||r.linkClicks>0||r.dwellSessions>0).length,
      totalImpressions,
      totalOpens,
      totalLinkClicks,
      avgDwellMs:totalDwellSessions>0?Math.round(totalDwellMs/totalDwellSessions):0,
      overallCtrPct:totalCtrBase>0?Math.min(100,Number(((totalLinkClicks/totalCtrBase)*100).toFixed(1))):0,
      updatedAt:health.updatedAt||null
     };
     return json(res,200,{projects:rows,summary});
    }
    if(route==='/api/metrics'&&req.method==='DELETE'){
     while(writingHealth)await new Promise(r=>setTimeout(r,10));
     writingHealth=true;
     try{await atomic(healthFile,JSON.stringify({projects:{},updatedAt:new Date().toISOString()},null,2)+'\n');}finally{writingHealth=false;}
     return json(res,200,{ok:true});
    }
    if(route==='/api/content'&&req.method==='PUT'){
     const submitted=await body(req,3*1024*1024);if(writing)fail(409,'A save is already in progress. Please try again.');writing=true;
     try{
      const previous=await readContent();if(submitted.revision!==previous.revision)fail(409,'Content has changed since you opened it. Reload the dashboard before saving.');
      let content;try{content=validateContent(submitted.content);}catch(e){fail(400,e.message);}
      const prevSite=previous.content?.site||{};
      const prevTheme=(prevSite.theme||'dark').toLowerCase();
      const prevPreset=(prevSite.themePreset||'vermilion').toLowerCase();
      const prevVersion=Number.isInteger(Number(prevSite.themeVersion))&&Number(prevSite.themeVersion)>=1?Number(prevSite.themeVersion):1;
      if(content.site.theme!==prevTheme||content.site.themePreset!==prevPreset){
       content.site.themeVersion=Math.max(prevVersion+1,content.site.themeVersion);
      }else{
       content.site.themeVersion=Math.max(prevVersion,content.site.themeVersion);
      }
      const files=[content.profile.image,content.profile.resume,...(content.profile.backgroundPoster?[content.profile.backgroundPoster]:[]),...content.fabListings.map(item=>item.image).filter(Boolean),...content.projects.flatMap(p=>[...(p.image.startsWith('assets/')?[p.image]:[]),...(p.video.startsWith('assets/')?[p.video]:[])])];
      for(const file of new Set(files)){try{const real=await fs.realpath(path.join(root,file));if(!real.startsWith(root+path.sep)||!(await fs.stat(real)).isFile())throw Error();}catch{fail(400,`File not found in this repository: ${file}. Upload it or choose an existing file before saving.`);}}
      const raw=JSON.stringify(content,null,2)+'\n',pages=renderFiles(content);
      await atomic(path.join(privateRoot,'backups',`${Date.now()}-${crypto.randomUUID()}.json`),JSON.stringify(previous.content,null,2)+'\n');
      await atomic(contentFile,raw);
      for(const [name,html] of Object.entries(pages))await atomic(path.join(root,name),html);
      await pruneGenerated(root,pages);
      return json(res,200,{ok:true,revision:digest(raw),site:content.site});
     }finally{writing=false;}
    }
    if(route==='/api/upload'&&req.method==='POST'){
     const upload=await body(req,35*1024*1024);if(typeof upload.data!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(upload.data))fail(400,'Invalid upload data.');
     const bytes=Buffer.from(upload.data,'base64');if(bytes.length>25*1024*1024)fail(413,'Files must be 25 MB or smaller.');
     const type=fileType(bytes);if(!type)fail(400,'Upload a PNG, JPEG, WebP, GIF, PDF, MP4, or WebM file. SVG and executable uploads are not supported.');
     const relative=`assets/uploads/${crypto.randomUUID()}.${type}`;await atomic(path.join(root,relative),bytes);return json(res,201,{path:relative,type,size:bytes.length});
    }
    fail(404,'Unknown dashboard endpoint.');
   }
   if(!['GET','HEAD'].includes(req.method))fail(405,'Method not allowed.');
   if(route==='/admin'){res.writeHead(302,{Location:'/admin/'}).end();return;}
   let relative=route==='/'?'index.html':route==='/admin/'?'admin/index.html':route.replace(/^\//,'');
   if(relative.split('/').some(s=>s.startsWith('.')||s==='..')||!(/^(index|one-page|home|about|portfolio|services|fab|hire|contact|3d-lab|wrapped)\.html$/.test(relative)||/^(work-[a-zA-Z0-9_-]+\.html|robots\.txt|sitemap\.xml)$/.test(relative)||/^(admin\/(index\.html|admin\.css|admin\.js)|assets\/(css|js|img|uploads|data|vendor)\/.+|resume\/.+\.pdf)$/.test(relative)))fail(404,'File not found.');
   const filename=path.resolve(root,relative);if(!filename.startsWith(root+path.sep))fail(404,'File not found.');
   const real=await fs.realpath(filename);if(!real.startsWith(root+path.sep)||real.includes(path.sep+'.local'+path.sep))fail(404,'File not found.');
   const stat=await fs.stat(real);if(!stat.isFile())fail(404,'File not found.');
   res.setHeader('Content-Type',types[path.extname(real).toLowerCase()]||'application/octet-stream');res.setHeader('Cache-Control','no-cache');
   // Range requests make locally uploaded videos seekable.
   const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
   if(range){const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),stat.size-1):stat.size-1;if(start>end||start>=stat.size){res.writeHead(416,{'Content-Range':`bytes */${stat.size}`}).end();return;}const handle=await fs.open(real);try{const bytes=Buffer.alloc(end-start+1);await handle.read(bytes,0,bytes.length,start);res.writeHead(206,{'Content-Range':`bytes ${start}-${end}/${stat.size}`,'Content-Length':bytes.length,'Accept-Ranges':'bytes'});res.end(req.method==='HEAD'?undefined:bytes);}finally{await handle.close();}return;}
   res.setHeader('Content-Length',stat.size);res.setHeader('Accept-Ranges','bytes');res.end(req.method==='HEAD'?undefined:await fs.readFile(real));
  }catch(e){if(res.headersSent){res.destroy();return;}json(res,e.status||(e.code==='ENOENT'?404:500),{error:e.status?e.message:e.code==='ENOENT'?'File not found.':'The local server could not complete the request.'});}
 });
 server.requestTimeout=30000;server.headersTimeout=10000;
 return server;
}
module.exports={createPortfolioServer};
if(require.main===module){const port=Number(process.env.PORT||3000);const server=createPortfolioServer();server.listen(port,'0.0.0.0',()=>{console.log(`Portfolio: http://0.0.0.0:${server.address().port}/`);console.log(`Local dashboard: http://0.0.0.0:${server.address().port}/admin/`);console.log('Create your password in the dashboard on first launch. Saves stay local; nothing is committed or pushed.');});server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port is in use. Set PORT to another local port.':e.message);process.exitCode=1;});}
